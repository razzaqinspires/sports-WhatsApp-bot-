// File: plugins/db.js

import { archiveOldData } from '../utils/database.js';

export default {
  name: 'db',
  useWorker: true, // Proses arsip bisa memakan waktu, lempar ke worker
  description: 'Perintah administrasi database (khusus owner).',
  category: 'owner',
  args: [],
  run: async (msg, { eventHandler }) => {
    // Ambil nomor owner dari environment variables
    const ownerNumber = process.env.OWNER_NUMBER;
    if (!ownerNumber) {
      return 'Nomor owner belum diatur di file .env.';
    }

    // Cek apakah pengirim adalah owner
    if (!msg.sender.startsWith(ownerNumber)) {
      return 'Anda tidak memiliki izin untuk menggunakan perintah ini.';
    }

    const args = msg.body.split(' ');
    const subCommand = args[1];

    if (subCommand === 'archive') {
      try {
        await msg.reply('⏳ Memulai proses pengarsipan data lama... Ini mungkin butuh beberapa saat.');
        const stats = await archiveOldData();
        
        let report = '✅ Proses pengarsipan selesai.\n\n';
        report += '*Laporan Arsip:*\n';
        report += `  - File Arsip: \`${stats.archivePath}\`\n`;
        report += `  - Total Pengguna Diarsipkan: ${stats.usersArchived}\n`;
        report += `  - Total Grup Diarsipkan: ${stats.groupsArchived}\n`;
        report += `  - Ukuran File Setelah Kompresi: ${(stats.archiveSize / 1024).toFixed(2)} KB\n\n`;
        report += 'Database utama telah dirampingkan.';

        return report;
      } catch (error) {
        console.error("Gagal melakukan arsip:", error);
        return `❌ Terjadi kesalahan saat melakukan pengarsipan:\n\n${error.message}`;
      }
    }

    // Menu bantuan untuk perintah 'db'
    let helpText = '*Perintah Administrasi Database*\n\n';
    helpText += 'Gunakan perintah berikut:\n';
    helpText += '`db archive` - Mengarsipkan pengguna & grup yang tidak aktif lebih dari 6 bulan dan membersihkan database utama.';
    return helpText;
  }
};