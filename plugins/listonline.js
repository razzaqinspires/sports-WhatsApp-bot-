// File: plugins/listonline.js
import { getGroup, saveGroup, getUser } from '../utils/database.js';
import { formatTimeAgo } from '../utils/formatter.js';
import { jidDecode } from '@whiskeysockets/baileys';

function decodeJid(msg, p) {
  const decoded = msg.is.group ? jidDecode(p) : msg.sender;
  return decoded?.server === 's.whatsapp.net'
    ? `${decoded.user}@s.whatsapp.net`
    : msg.sender;
}

export default {
  name: 'listonline',
  aliases: ['aktif'],
  useWorker: false,
  description: 'Daftar aktivitas anggota grup (real-time atau cache), termasuk statistik pesan.',
  category: 'group',
  args: ['now', 'admin', 'stats'],

  run: async (msg, { eventHandler }) => {
    const sock = eventHandler.connection.sock;

    try {
      if (!msg.is?.group) {
        await sock.sendMessage(msg.sender, { text: '❌ Perintah ini hanya bisa digunakan di dalam grup.' });
        return;
      }

      const body = (msg.body || '').trim();
      const parts = body.split(/\s+/).slice(1);
      const isNow = parts.includes('now');
      const isAdminOnly = parts.includes('admin');
      const isStats = parts.includes('stats');

      // === MODE REAL-TIME ===
      if (isNow) {
        const groupMeta = await sock.groupMetadata(msg.from);
        const participants = groupMeta.participants || [];
        const onlineList = [];

        for (const p of participants) {
          if (isAdminOnly && !p.admin) continue;
          const normJid = decodeJid(msg, p.id);

          try {
            await sock.presenceSubscribe(normJid);
            const presenceObj = sock.presence?.[normJid] || {};
            const presence = presenceObj.lastKnownPresence || presenceObj.presence || 'unavailable';
            if (['available', 'composing', 'recording'].includes(presence)) {
              const uid = normJid.split('@')[0];
              const user = getUser(uid) || { profile: {} };
              onlineList.push(user.profile?.name || `~${uid}`);
            }
          } catch {
            continue;
          }
        }

        let text = isAdminOnly ? '*🟢 Admin Online Sekarang:*\n\n' : '*🟢 Anggota Online Sekarang:*\n\n';
        text += onlineList.length
          ? onlineList.map((n, i) => `${i + 1}. ${n}`).join('\n')
          : '_Tidak ada yang sedang online._';

        await sock.sendMessage(msg.from, { text });
        return;
      }

      // === MODE CACHE / STATS ===
      let groupData = getGroup(msg.from) || { participants: {} };

      // normalisasi participant keys
      const normalized = {};
      for (const rawKey of Object.keys(groupData.participants || {})) {
        const norm = decodeJid(msg, rawKey);
        normalized[norm] = groupData.participants[rawKey];
      }
      groupData.participants = normalized;
      try { saveGroup(msg.from, groupData); } catch {}

      let participantJIDs = Object.keys(groupData.participants || {});
      if (!participantJIDs.length) {
        await sock.sendMessage(msg.from, { text: '⏳ Cache anggota kosong, mengambil data terbaru...' });
        const groupMeta = await sock.groupMetadata(msg.from);
        for (const p of groupMeta.participants || []) {
          const norm = decodeJid(msg, p.id);
          groupData.participants[norm] = { admin: !!p.admin };
        }
        try { saveGroup(msg.from, groupData); } catch {}
        participantJIDs = Object.keys(groupData.participants);
      }

      // bangun daftar aktivitas
      const activityList = participantJIDs.map(jid => {
        const uid = jid.split('@')[0];
        const user = getUser(uid) || { profile: {} };
        return {
          jid,
          uid,
          name: user.profile?.name || `~${uid}`,
          lastActive: user.profile?.lastActive || 0,
          admin: !!groupData.participants[jid]?.admin,
          msgCount: user.stats?.messages?.[msg.from] || 0 // asumsi database simpan hitungan per grup
        };
      }).filter(u => (isAdminOnly ? u.admin : true));

      let text;

      if (isStats) {
        // === Mode statistik pesan ===
        const totalMsgs = activityList.reduce((sum, u) => sum + u.msgCount, 0);
        text = '*📈 Statistik Aktivitas Pesan Grup*\n\n';
        if (totalMsgs === 0) {
          text += '❌ Belum ada data pesan.';
        } else {
          activityList.sort((a, b) => b.msgCount - a.msgCount);
          activityList.forEach((u, i) => {
            const percent = ((u.msgCount / totalMsgs) * 100).toFixed(1);
            text += `${i + 1}. *${u.name}*\n   └─ Pesan: ${u.msgCount} (${percent}%)\n`;
          });
        }
      } else {
        // === Mode default: berdasarkan lastActive ===
        activityList.sort((a, b) => b.lastActive - a.lastActive);
        text = isAdminOnly
          ? `*👑 Daftar Aktivitas Admin Grup*\n_Berdasarkan pesan terakhir_\n\n`
          : `*👥 Daftar Aktivitas Anggota Grup*\n_Berdasarkan pesan terakhir_\n\n`;

        if (!activityList.length) {
          text += '❌ Tidak ada data aktivitas.';
        } else {
          activityList.forEach((u, i) => {
            const aktifText = u.lastActive > 0 ? formatTimeAgo(u.lastActive) : 'Belum ada aktivitas';
            text += `${i + 1}. *${u.name}*\n   └─ Aktif: ${aktifText}\n`;
          });
        }
      }

      await sock.sendMessage(msg.from, { text });

    } catch (err) {
      console.error('[LISTONLINE ERROR]', err);
      const dest = msg.from || msg.sender;
      await sock.sendMessage(dest, { text: '⚠️ Gagal mengambil daftar aktivitas. Coba lagi nanti.' });
    }
  }
};