// File: plugins/share.js

import { getUser, saveUser } from '../utils/database.js';

export default {
  name: 'share',
  aliases: ['broadcast'],
  useWorker: false,
  description: 'Atur preferensi berbagi hasil workout ke grup komunitas.',
  category: 'settings',
  args: ['on', 'off'],

  run: async (msg, { eventHandler }) => {
    const userId = msg.sender.split('@')[0];
    const userData = getUser(userId);

    const arg = msg.body.split(' ')[1]?.toLowerCase();

    if (!arg) {
      const status = userData.profile.shareWorkout ? '✅ Aktif' : '❌ Nonaktif';
      let text = `📢 *Preferensi Share Workout*\n\n`;
      text += `Fitur ini akan otomatis membagikan ringkasan latihan Anda ke grup komunitas.\n\n`;
      text += `Status saat ini: *${status}*\n\n`;
      text += `Gunakan:\n- \`share on\` untuk mengaktifkan\n- \`share off\` untuk menonaktifkan`;
      return text;
    }

    if (arg === 'on') {
      userData.profile.shareWorkout = true;
      saveUser(userId, userData);
      return '✅ Berbagi hasil workout ke grup *diaktifkan*.';
    }

    if (arg === 'off') {
      userData.profile.shareWorkout = false;
      saveUser(userId, userData);
      return '❌ Berbagi hasil workout ke grup *dimatikan*.';
    }

    return '❌ Format salah. Gunakan `share on` atau `share off`.';
  }
};