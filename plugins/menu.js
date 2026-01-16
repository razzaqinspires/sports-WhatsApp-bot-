// File: plugins/menu.js (Versi Modern)

import { getUser } from '../utils/database.js';
import { formatTime } from '../utils/formatter.js';

/**
 * Menghitung waktu mundur ke jadwal berikutnya.
 * @returns {string} - String format waktu mundur (jam, menit, detik).
 */
function getNextScheduleCountdown() {
  const now = new Date();
  const nextSchedule = new Date();
  
  // Set jadwal berikutnya ke jam 5 pagi WIB
  nextSchedule.setHours(5, 0, 0, 0);
  
  // Jika sekarang sudah lewat jam 5 pagi, set jadwal ke hari esok
  if (now > nextSchedule) {
    nextSchedule.setDate(now.getDate() + 1);
  }
  
  const diff = nextSchedule.getTime() - now.getTime();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  
  return `${hours} jam ${minutes} menit ${seconds} detik`;
}


export default {
  name: 'menu',
  aliases: ['help'],
  useWorker: false,
  description: 'Menampilkan menu utama yang modern dan personal',
  category: 'general',
  run: async (msg, { eventHandler }) => {
    const userId = msg.sender.split('@')[0];
    const userData = getUser(userId);
    const userName = userData.profile.name || `Pengguna ${userId.slice(-4)}`;

    const pluginManager = eventHandler.pluginManager;
    const commands = pluginManager.getCommandList();
    
    // Header
    let text = `Halo, @${userId}! ✨\n`;
    text += `Selamat datang di *Asisten Cerdas 6G-GO*.\n\n`;
    
    // Info Dinamis
    text += `🗓️ *Jadwal Belajar Berikutnya:* \n`;
    text += `   └─ Dalam ${getNextScheduleCountdown()}\n\n`;

    // Daftar Perintah
    text += '╭─「 *Daftar Perintah* 」\n';
    commands.forEach(cmd => {
      const args = cmd.args?.length ? ` _${cmd.args.join(' ')}_` : '';
      text += `│ • *${cmd.name}*${args}\n`;
    });
    text += '╰─';

    // Kirim pesan dengan mention
    await eventHandler.connection.sock.sendMessage(msg.from, {
      text,
      mentions: [msg.sender]
    });

    // Return null atau string kosong karena kita sudah mengirim pesan secara manual
    return null; 
  }
};