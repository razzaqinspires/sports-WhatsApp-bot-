// File: plugins/workout.js

import { 
  startWorkoutHub, 
  stopActiveSession,
  showPersonalBests
} from '../core/sessions/workoutSession.js';

export default {
  name: 'workout',
  aliases: ['olahraga'],
  useWorker: false,
  description: 'Membuka hub untuk memulai dan mengelola sesi olahraga cerdas.',
  category: 'health',
  args: ['(opsional: stop, pb)'],

  run: async (msg, { eventHandler }) => {
    // Ambil sub-perintah (kata kedua), jika ada.
    const subCommand = (msg.body || '').trim().split(/\s+/)[1]?.toLowerCase();

    // Logika router berdasarkan sub-perintah
    switch (subCommand) {
      case 'stop':
      case 'selesai':
      case 'batal':
        // Jika pengguna mengetik "workout stop", panggil fungsi untuk menghentikan sesi.
        return await stopActiveSession(msg, eventHandler);

      case 'pb':
      case 'best':
      case 'rekor':
        // Jika pengguna mengetik "workout pb", panggil fungsi untuk menampilkan rekor.
        return await showPersonalBests(msg, eventHandler);

      default:
        // Jika tidak ada sub-perintah (hanya "workout"), tampilkan hub utama.
        return await startWorkoutHub(msg, eventHandler);
    }
  }
};