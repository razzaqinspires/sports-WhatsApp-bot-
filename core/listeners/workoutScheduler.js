// File: core/listeners/workoutScheduler.js

import { getCaches, saveUser } from '../../utils/database.js';
import { generateWeeklyPlan } from '../../utils/workoutPlanner.js';
import cron from 'node-cron';

/**
 * Menginisialisasi scheduler untuk membuat rencana latihan & mengirim notifikasi.
 * @param {object} sock - Instance socket Baileys.
 */
export function initializeWorkoutScheduler(sock) {
  console.log('Mengaktifkan Penjadwal Latihan Cerdas...');

  // Jadwal 1: Berjalan setiap hari jam 1 pagi untuk membuat rencana jika diperlukan
  cron.schedule('0 1 * * *', async () => {
    console.log('[Scheduler] Menjalankan tugas pengecekan rencana latihan...');
    const { userCache } = getCaches();
    
    for (const [userId, userData] of userCache.entries()) {
      if (!userData.profile.name) continue; // Hanya untuk user terdaftar

      const plan = userData.workout.weeklyPlan;
      const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;
      if (!plan || (Date.now() - plan.generatedAt > FIVE_DAYS_MS)) {
        console.log(`Membuat rencana baru untuk ${userId}...`);
        await generateWeeklyPlan(userId);
      }
    }
  }, { timezone: "Asia/Jakarta" });

  // Jadwal 2: Berjalan setiap hari jam 5 pagi untuk mengirim notifikasi
  cron.schedule('0 5 * * *', async () => {
    console.log('[Scheduler] Mengirim notifikasi latihan pagi...');
    const { userCache } = getCaches();

    for (const [userId, userData] of userCache.entries()) {
      const plan = userData.workout.weeklyPlan;
      
      if (plan && plan.currentDay < plan.days.length) {
        const todayWorkout = plan.days[plan.currentDay];
        const userJid = `${userId}@s.whatsapp.net`;
        
        let text = `🔔 *Waktunya Olahraga Pagi, ${userData.profile.name}!* 🔔\n\n`;
        text += `Menu latihan Anda untuk hari ini:\n\n`;
        text += `*Tipe:* ${todayWorkout.type}\n`;
        text += `*Target Durasi:* ${todayWorkout.duration} menit\n`;
        text += `*Deskripsi:* _${todayWorkout.description}_\n\n`;
        text += "Ketik `workout` untuk memulai sesi pelacakan. Semangat! 🔥";

        try {
          await sock.sendMessage(userJid, { text });
          // Maju ke hari berikutnya untuk jadwal besok
          userData.workout.weeklyPlan.currentDay++;
          saveUser(userId, userData);
        } catch (error) {
          console.error(`Gagal mengirim notifikasi latihan ke ${userJid}`, error);
        }
      }
    }
  }, { timezone: "Asia/Jakarta" });
}