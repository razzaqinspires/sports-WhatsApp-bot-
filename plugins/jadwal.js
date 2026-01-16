// File: plugins/jadwal.js

import { startLearningHub, resetLearningProgress } from '../core/sessions/learningSession.js';

export default {
  name: 'jadwal',
  useWorker: false,
  description: 'Hub jadwal belajar & aktivitas produktif.',
  category: 'productivity',
  args: ['(opsional: ulang <topik>)'],

  run: async (msg, { eventHandler }) => {
    const subCommand = (msg.body || '').trim().split(/\s+/)[1];

    if (subCommand && subCommand.toLowerCase() === 'ulang') {
      // Jika ada sub-perintah 'ulang', panggil fungsi reset
      return await resetLearningProgress(msg, eventHandler);
    } else {
      // Jika tidak, tampilkan hub utama
      return await startLearningHub(msg, eventHandler);
    }
  }
};