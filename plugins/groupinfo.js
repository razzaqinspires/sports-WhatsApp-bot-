// File: plugins/groupinfo.js
import { getGroup, getUser } from '../utils/database.js';
import { formatTimeAgo } from '../utils/formatter.js';
import { resolveJid } from '../utils/jidResolver.js';

export default {
  name: 'groupinfo',
  aliases: ['infogc'],
  useWorker: false,
  description: 'Menampilkan informasi detail grup dari cache.',
  category: 'group',
  args: ['full', '--top <N>', '--inactive <N>'],

  run: async (msg, { eventHandler }) => {
    if (!msg.is.group) return 'Perintah ini hanya bisa digunakan di dalam grup.';

    const sock = eventHandler.connection.sock;
    const groupData =
      getGroup(msg.from) || { participants: {}, left_participants: {}, settings: {} };
    const groupMeta = await sock.groupMetadata(msg.from);

    const subject = groupMeta.subject;
    const totalParticipants = groupMeta.participants.length;

    // --- Resolve semua JID sekaligus ---
    const resolvedJids = await Promise.all(
      groupMeta.participants.map(p => resolveJid(p.id, sock, msg.from))
    );

    // --- Admins ---
    const admins = groupMeta.participants
      .filter(p => p.admin)
      .map((p, i) => resolvedJids[i].split('@')[0]);

    const totalLeft = groupData.left_participants
      ? Object.keys(groupData.left_participants).length
      : 0;

    // --- Hitung aktivitas anggota ---
    const now = Date.now();
    let activeCount = 0;

    const activityList = groupMeta.participants.map((p, i) => {
      const resolved = resolvedJids[i];
      const uid = resolved.split('@')[0];

      const user = getUser(uid) || { profile: {} };
      const lastActive = user.profile?.lastActive || 0;
      if (lastActive > now - 7 * 24 * 60 * 60 * 1000) activeCount++;

      return {
        jid: resolved,
        name: user.profile?.name || `${uid}`,
        lastActive
      };
    });

    const activePercent = totalParticipants
      ? ((activeCount / totalParticipants) * 100).toFixed(1)
      : 0;

    // --- Parsing args ---
    const args = (msg.body || '').trim().split(/\s+/).slice(1);

    // argumen top
    const topArgIndex = args.indexOf('--top');
    let topN = 5;
    if (topArgIndex !== -1 && args[topArgIndex + 1]) {
      const parsed = parseInt(args[topArgIndex + 1], 10);
      if (!isNaN(parsed) && parsed > 0) topN = parsed;
    }

    // argumen inactive
    const inactiveArgIndex = args.indexOf('--inactive');
    let inactiveN = null;
    if (inactiveArgIndex !== -1 && args[inactiveArgIndex + 1]) {
      const parsed = parseInt(args[inactiveArgIndex + 1], 10);
      if (!isNaN(parsed) && parsed > 0) inactiveN = parsed;
    }

    // --- Urutkan aktivitas ---
    const activityListDesc = [...activityList].sort((a, b) => b.lastActive - a.lastActive); // terbaru
    const activityListAsc = [...activityList].sort((a, b) => a.lastActive - b.lastActive); // lama
    const topList = activityListDesc.slice(0, topN);
    const inactiveList = inactiveN ? activityListAsc.slice(0, inactiveN) : [];

    // --- Format teks ---
    let text = `*📊 Informasi Grup: ${subject}*\n\n`;
    text += `👥 *Total Anggota Aktif:* ${totalParticipants} orang\n`;
    text += `🚪 *Total Anggota Keluar:* ${totalLeft} orang (tercatat)\n`;
    text += `🛡️ *Total Admin:* ${admins.length} orang\n`;
    text += `🧑‍💻 *Admin Grup:*\n${admins.map(a => `◦ @${a}`).join('\n')}\n\n`;

    text += `⚡ *Aktivitas Grup:*\n`;
    text += `◦ ${activePercent}% anggota aktif (7 hari terakhir)\n\n`;

    // --- Top aktif ---
    text += `🏆 *Top ${topN} Anggota Aktif:*\n`;
    if (topList.length) {
      topList.forEach((u, i) => {
        text += `${i + 1}. *${u.name}* — ${
          u.lastActive ? formatTimeAgo(u.lastActive) : '❌ Belum aktif'
        }\n`;
      });
    } else {
      text += '_Belum ada data aktivitas._\n';
    }

    // --- Inactive list ---
    if (inactiveN) {
      text += `\n👻 *Top ${inactiveN} Anggota Paling Lama Tidak Aktif:*\n`;
      inactiveList.forEach((u, i) => {
        text += `${i + 1}. *${u.name}* — ${
          u.lastActive ? formatTimeAgo(u.lastActive) : '❌ Belum aktif sama sekali'
        }\n`;
      });
    }

    text += `\n🤖 *Pengaturan Bot:*\n`;
    text += `◦ Anti-Link: ${groupData.settings?.antilink ? '✅ Aktif' : '❌ Tidak Aktif'}\n`;

    // --- Mode full ---
    if (args.includes('full')) {
      text += `\n📋 *Daftar Semua Anggota:*\n`;
      activityList.forEach((u, i) => {
        text += `${i + 1}. *${u.name}* — ${
          u.lastActive ? formatTimeAgo(u.lastActive) : '❌ Belum aktif'
        }\n`;
      });
    }

    await sock.sendMessage(msg.from, {
      text,
      mentions: activityList.map(u => u.jid)
    });

    return null;
  }
};