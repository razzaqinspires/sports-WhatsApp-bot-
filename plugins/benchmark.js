// File: plugins/benchmark.js (Versi Sederhana & Benar)

import { formatTime } from '../utils/formatter.js';

export default {
  name: 'benchmark',
  useWorker: false,
  aliases: ['bench'],
  description: 'Menjalankan benchmark murni semua command tanpa memicu respon.',
  category: 'utility',
  run: async (msg, { eventHandler }) => {
    const mockEventHandler = {
      ...eventHandler,
      connection: {
        sock: { sendMessage: async () => ({ key: { id: 'benchmark-mock-id' } }) },
      },
      sessionManager: {
        createSession: () => {},
        findAndExecuteSession: async () => false
      }
    };

    const commands = eventHandler.pluginManager.getCommandList();
    const results = [];
    const commandsToTest = commands.filter(cmd => cmd.name !== 'benchmark');

    for (const cmd of commandsToTest) {
      const start = process.hrtime.bigint();
      try {
        await cmd.run(msg, { eventHandler: mockEventHandler });
      } catch (e) {
        console.error(`Error saat benchmark '${cmd.name}':`, e);
      }
      const end = process.hrtime.bigint();
      results.push({ name: cmd.name, timeNs: end - start });
    }

    results.sort((a, b) => Number(a.timeNs - b.timeNs));
    
    let text = '⚡ *Hasil Benchmark Murni (Dry Run)*\n_Mengukur waktu eksekusi tanpa mengirim pesan_\n\n';
    results.forEach(r => {
      text += `• *${r.name}* → ${formatTime(r.timeNs)}\n`;
    });

    // Kembalikan hasilnya sebagai string, jangan kirim pesan dari sini.
    return text;
  }
};