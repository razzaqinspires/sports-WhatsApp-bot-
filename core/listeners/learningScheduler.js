// File: core/listeners/learningScheduler.js

import { getCaches } from '../../utils/database.js';
import cron from 'node-cron';

/**
 * Menginisialisasi scheduler untuk mengirim pengingat belajar harian.
 * @param {object} sock - Instance socket Baileys.
 * @param {object} logger - Instance logger.
 */
export function initializeLearningScheduler(sock, logger) {
  logger.info('Mengaktifkan Penjadwal Pengingat Belajar...');

  // Jadwalkan untuk berjalan setiap hari jam 06:00 pagi Waktu Indonesia Barat
  cron.schedule('0 6 * * *', async () => {
    logger.info('[Scheduler] Menjalankan tugas pengiriman pengingat belajar...');
    const { userCache } = getCaches();

    for (const [userId, userData] of userCache.entries()) {
      // Lewati jika pengguna belum punya profil atau data belajar
      if (!userData.profile.name || !userData.learning) continue;

      // Cari topik belajar yang sedang aktif (belum selesai)
      const activeTopics = Object.keys(userData.learning).filter(topic => 
        userData.learning[topic].chapters && !userData.learning[topic].completed
      );

      // Jika ada topik yang aktif, kirim pengingat
      if (activeTopics.length > 0) {
        const userJid = `${userId}@s.whatsapp.net`;
        const topic = activeTopics[0]; // Ambil topik aktif pertama sebagai pengingat
        const progress = userData.learning[topic].current;

        let text = `🌤️ *Selamat Pagi, ${userData.profile.name}!* \n\n`;
        text += `Jangan lupa lanjutkan progres belajarmu hari ini.\n\n`;
        text += `*Topik Terakhir:* ${topic}\n`;
        text += `*Progres:* Bab ${progress.chapterIndex + 1}, Halaman ${progress.pageIndex + 1}\n\n`;
        text += "Ketik `jadwal` untuk melanjutkan. Semangat! 💪";

        try {
          await sock.sendMessage(userJid, { text });
        } catch (error) {
          logger.error({ err: error }, `Gagal mengirim pengingat belajar ke ${userJid}`);
        }
      }
    }
  }, {
    timezone: "Asia/Jakarta"
  });
}