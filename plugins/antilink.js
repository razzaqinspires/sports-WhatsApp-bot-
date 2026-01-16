// File: plugins/antilink.js

import { getGroup, saveGroup } from '../utils/database.js';
import { resolveJid } from '../utils/jidResolver.js';

const LINK_REGEX = /https?:\/\/[^\s]+/gi;

// default whitelist contoh
const defaultWhitelist = [
  'https://chat.whatsapp.com', // link undangan WA
  'https://youtube.com'
];

// simpan pelanggaran user (in-memory cache)
// kalau mau lebih kuat, bisa disimpan di database userData.profile.violations
const strikes = new Map();

export default {
  name: 'antilink',
  useWorker: false,
  description: 'Mengaktifkan/menonaktifkan anti-link di grup (khusus admin)',
  category: 'group',
  args: ['on/off', 'allow <url>', 'remove <url>', 'list'],

  run: async (msg, { eventHandler }) => {
    const sock = eventHandler.connection.sock;

    if (!msg.is.group) return 'Perintah ini hanya bisa digunakan di dalam grup.';

    const groupData = getGroup(msg.from) || { participants: {}, settings: {} };
    groupData.settings = groupData.settings || {};
    groupData.settings.whitelistLinks = groupData.settings.whitelistLinks || [...defaultWhitelist];

    const senderNorm = await resolveJid(msg.sender, sock, msg.from);
    const senderRec = groupData.participants[senderNorm] || groupData.participants[msg.sender];

    // cek apakah sender admin atau superadmin
    const isAdmin = senderRec?.admin === 'admin' || senderRec?.admin === 'superadmin';
    const isOwnerBot = process.env.OWNER_NUMBER && senderNorm.includes(process.env.OWNER_NUMBER);

    const args = (msg.body || '').trim().split(/\s+/);
    const option = args[1]?.toLowerCase();

    // --- command setting antilink ---
    if (args.length >= 2 && (option === 'on' || option === 'off')) {
      if (!isAdmin && !isOwnerBot) return 'Hanya admin grup yang bisa menggunakan perintah ini.';
      const isEnabled = option === 'on';
      if (groupData.settings.antilink === isEnabled) {
        return `Fitur anti-link sudah dalam kondisi *${option}*.`;
      }
      groupData.settings.antilink = isEnabled;
      saveGroup(msg.from, groupData);
      return `✅ Fitur anti-link berhasil diatur ke *${option}*.`;
    }

    // --- command whitelist links ---
    if (args[1] === 'allow' && args[2]) {
      if (!isAdmin && !isOwnerBot) return 'Hanya admin grup yang bisa mengubah whitelist tautan.';
      const url = args.slice(2).join(' ');
      if (groupData.settings.whitelistLinks.includes(url)) {
        return `Tautan sudah ada di whitelist:\n${url}`;
      }
      groupData.settings.whitelistLinks.push(url);
      saveGroup(msg.from, groupData);
      return `✅ Tautan berhasil ditambahkan ke whitelist:\n${url}`;
    }

    if (args[1] === 'remove' && args[2]) {
      if (!isAdmin && !isOwnerBot) return 'Hanya admin grup yang bisa mengubah whitelist tautan.';
      const url = args.slice(2).join(' ');
      groupData.settings.whitelistLinks = groupData.settings.whitelistLinks.filter(x => x !== url);
      saveGroup(msg.from, groupData);
      return `✅ Tautan berhasil dihapus dari whitelist:\n${url}`;
    }

    if (args[1] === 'list') {
      return `📋 *Daftar Tautan Whitelist:*\n${groupData.settings.whitelistLinks.map((l, i) => `${i + 1}. ${l}`).join('\n')}`;
    }

    return "Gunakan format:\n- `antilink on|off`\n- `antilink allow <url>`\n- `antilink remove <url>`\n- `antilink list`";
  },

  /**
   * Hook ini dipanggil di EventHandler saat ada pesan masuk (kalau fitur aktif)
   */
  async checkMessage(msg, { eventHandler }) {
    const sock = eventHandler.connection.sock;

    if (!msg.is.group) return;
    const groupData = getGroup(msg.from);
    if (!groupData?.settings?.antilink) return;

    const senderNorm = await resolveJid(msg.sender, sock, msg.from);
    const senderRec = groupData.participants[senderNorm] || groupData.participants[msg.sender];

    const isAdmin = senderRec?.admin === 'admin' || senderRec?.admin === 'superadmin';
    const isOwnerBot = process.env.OWNER_NUMBER && senderNorm.includes(process.env.OWNER_NUMBER);

    // admin, superadmin, dan owner bot bebas kirim link
    if (isAdmin || isOwnerBot) return;

    const matches = msg.body?.match(LINK_REGEX) || [];
    if (!matches.length) return;

    // cek whitelist
    const whitelist = groupData.settings.whitelistLinks || [];
    const forbiddenLinks = matches.filter(link => !whitelist.some(wl => link.startsWith(wl)));
    if (!forbiddenLinks.length) return; // semua link di whitelist

    // --- user melanggar ---
    const userStrikes = strikes.get(senderNorm) || 0;
    const newStrikes = userStrikes + 1;
    strikes.set(senderNorm, newStrikes);

    // hapus pesan
    await sock.sendMessage(msg.from, { delete: msg.key });

    if (newStrikes < 5) {
      await sock.sendMessage(msg.from, { text: `⚠️ @${senderNorm.split('@')[0]} mengirim tautan terlarang.\nPelanggaran ${newStrikes}/5`, mentions: [senderNorm] });
    } else {
      await sock.sendMessage(msg.from, { text: `⛔ @${senderNorm.split('@')[0]} telah mencapai 5/5 pelanggaran dan akan dikeluarkan.`, mentions: [senderNorm] });
      try {
        await sock.groupParticipantsUpdate(msg.from, [senderNorm], 'remove');
      } catch (e) {
        console.error('Gagal keluarkan anggota:', e);
      }
      strikes.delete(senderNorm);
    }
  }
};