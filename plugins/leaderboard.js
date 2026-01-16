// File: plugins/leaderboard.js (Versi Tampilan Cerdas)

import os from 'os';
import { formatTime } from '../utils/formatter.js';

export default {
  name: 'leaderboard',
  aliases: ['top', 'stats'],
  useWorker: false,
  description: 'Menampilkan leaderboard command berdasarkan hits dan kecepatan nyata.',
  category: 'utility',
  args: [],
  run: async (msg, { eventHandler }) => {
    const arr = [];
    // Ambil data statistik dari cache yang selalu terupdate
    for (const [name, stats] of eventHandler.commandStats.entries()) {
      const avgNs = stats.hits > 0 ? stats.totalTimeNs / BigInt(stats.hits) : 0n;
      arr.push({ name, hits: stats.hits, avgNs });
    }

    const hitTerbanyak = [...arr].sort((a, b) => b.hits - a.hits).slice(0, 5);
    const tercepat = [...arr].filter(c => c.hits > 0).sort((a, b) => Number(a.avgNs - b.avgNs))[0];

    let text = '🏆 *Leaderboard Performa Nyata*\n_Berdasarkan penggunaan aktual_\n\n';
    
    // Urutkan berdasarkan yang paling sering digunakan
    arr.sort((a, b) => b.hits - a.hits);
    
    arr.forEach(c => {
      // --- LOGIKA TAMPILAN CERDAS ---
      const avgText = c.hits > 0 ? `avg ${formatTime(c.avgNs)}` : `(belum pernah digunakan)`;
      text += `• *${c.name}*: ${c.hits} hit, ${avgText}\n`;
    });

    text += '\n*📈 5 Perintah Terpopuler:*\n';
    hitTerbanyak.forEach(c => text += `  ◦ ${c.name} (${c.hits} hit)\n`);

    if (tercepat) {
      text += `\n*⚡ Perintah Tercepat (Rata-rata):*\n`;
      text += `  ◦ ${tercepat.name} → ${formatTime(tercepat.avgNs)}\n`;
    }

    const numCPUs = Math.max(1, os.cpus().length);
    text += `\n*Spec Server:* CPU ${numCPUs} core, RAM ${Math.round(os.totalmem() / 1024 / 1024)} MB`;
    
    return text;
  }
};