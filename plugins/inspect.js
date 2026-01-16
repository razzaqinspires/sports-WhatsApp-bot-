// File: plugins/inspect.js
import { inspect as utilInspect } from 'util';
import fs from 'fs/promises';
import path from 'path';
import { getUrlInfo } from '@whiskeysockets/baileys';

const INSPECTION_DIR = path.resolve('./database/inspection');

function deepInspect(obj, name = 'module', visited = new Set(), depth = 0) {
  if (depth > 5) return '[Depth Limit Exceeded]\n';
  if (obj === null) return 'null\n';
  if (visited.has(obj)) return '[Circular Reference]\n';

  const indent = '  '.repeat(depth);
  const type = typeof obj;
  let output = `${indent}${name} (${type}):\n`;

  if (type === 'object') {
    visited.add(obj);
    for (const key of Object.getOwnPropertyNames(obj)) {
      try {
        const prop = obj[key];
        const propType = typeof prop;
        if (propType === 'function') {
          output += `${indent}  - ${key} (function)\n`;
        } else if (propType === 'object' && prop !== null) {
          output += deepInspect(prop, key, visited, depth + 1);
        } else {
          output += `${indent}  - ${key}: ${utilInspect(prop, { depth: 0 })}\n`;
        }
      } catch {
        output += `${indent}  - ${key}: [Cannot Read Property]\n`;
      }
    }
    visited.delete(obj);
  } else if (type === 'function') {
    output = `${indent}${name} (function):\n${indent}  ${obj
      .toString()
      .split('\n')
      .join(`\n${indent}  `)}\n`;
  } else {
    output = `${indent}${name}: ${utilInspect(obj)}\n`;
  }

  return output;
}

export default {
  name: 'inspect',
  useWorker: true,
  description: 'Menginspeksi modul Node.js atau entitas WhatsApp (grup/channel) via URL.',
  category: 'utility',
  args: ['--module <nama_modul>', '--url <whatsapp_url>'],

  run: async (msg, { eventHandler }) => {
    const sock = eventHandler.connection.sock;
    const args = msg.body.split(/\s+/).slice(1);

    if (!args.length) {
      await sock.sendMessage(msg.from, {
        text: '❌ Format salah.\nGunakan salah satu:\n- `inspect --module fs`\n- `inspect --module { LRUCache } | lru-cache`\n- `inspect --url <whatsapp_url>`'
      });
      return;
    }

    try {
      if (args[0] === '--module') {
        // === MODE MODULE ===
        const moduleSpec = args.slice(1).join(' ').trim();
        if (!moduleSpec.includes('|')) {
          await sock.sendMessage(msg.from, {
            text: '⚠️ Format salah. Gunakan: `inspect { exportName } | module_name`'
          });
          return;
        }

        const [importPart, modulePart] = moduleSpec.split('|').map(s => s.trim());
        const importedModule = await import(modulePart);

        let target;
        let inspectionTitle = `Inspection of '${modulePart}'`;

        if (importPart.startsWith('{') && importPart.endsWith('}')) {
          const exportName = importPart.replace(/[{}]/g, '').trim();
          if (!importedModule[exportName]) {
            await sock.sendMessage(msg.from, {
              text: `❌ Export '${exportName}' tidak ditemukan di modul '${modulePart}'.`
            });
            return;
          }
          target = importedModule[exportName];
          inspectionTitle += ` -> { ${exportName} }`;
        } else {
          target = importedModule;
        }

        const inspectionResult = deepInspect(target);
        await fs.mkdir(INSPECTION_DIR, { recursive: true });
        const timestamp = new Date().toISOString().replace(/:/g, '-');
        const fileName = `[${timestamp}]_${modulePart.replace(/[@/]/g, '_')}.txt`;
        const filePath = path.join(INSPECTION_DIR, fileName);

        await fs.writeFile(filePath, `${inspectionTitle}\n\n${inspectionResult}`);
        await sock.sendMessage(msg.from, { text: `✅ Inspeksi selesai.\nHasil disimpan di:\n\`${filePath}\`` });
        return;
      }

      if (args[0] === '--url') {
        // === MODE URL ===
        const url = args[1];
        if (!url) {
          await sock.sendMessage(msg.from, { text: '❌ Harap sertakan URL WhatsApp.' });
          return;
        }

        const info = await getUrlInfo(url, { fetchOpts: {}, logger: console, sock });
        let text = `*🔍 Inspect URL WhatsApp:*\n${url}\n\n`;

        if (info.groupInvite) {
          text += `👥 *Grup Ditemukan*\n`;
          text += `• Nama: ${info.groupInvite.subject || '-'}\n`;
          text += `• ID Grup: ${info.groupInvite.id}\n`;
          text += `• Anggota: ${info.groupInvite.size}\n`;
          text += `• Dibuat: ${new Date(info.groupInvite.creation * 1000).toLocaleString()}\n`;
        } else if (info.directInvite) {
          text += `👤 *Undangan Langsung*\nID: ${info.directInvite}\n`;
        } else if (info.channel) {
          text += `📢 *Channel WhatsApp*\n`;
          text += `• Nama: ${info.channel.name || '-'}\n`;
          text += `• ID: ${info.channel.id}\n`;
          text += `• Deskripsi: ${info.channel.description || '-'}\n`;
        } else {
          text += `⚠️ Tidak ada data khusus (mungkin bukan URL WhatsApp valid).`;
        }

        await sock.sendMessage(msg.from, { text });
        return;
      }

      // === Unknown flag ===
      await sock.sendMessage(msg.from, {
        text: '❌ Flag tidak dikenal. Gunakan `--module` atau `--url`.'
      });
    } catch (error) {
      console.error('Inspect Error:', error);
      await sock.sendMessage(msg.from, {
        text: `❌ Gagal inspeksi.\nError: ${error.message}`
      });
    }
  }
};