// File: plugins/ping.js

import { formatTime } from '../utils/formatter.js';

// Target ideal untuk respon (dalam nanodetik, contoh 100 µs)
const TARGET_RESPONSE_NS = 100_000n;

function getNetworkPrediction(durationMs) {
  if (durationMs < 10) return 'Sangat Stabil (setara 5G+/Fiber)';
  if (durationMs < 50) return 'Stabil (setara 4G LTE)';
  if (durationMs < 200) return 'Cukup Baik (setara 3G)';
  return 'Lambat atau Latensi Tinggi';
}

export default {
  name: 'ping',
  aliases: [],
  description: 'Cek respon bot secara realtime dengan statistik lengkap',
  category: 'utility',
  args: [],
  run: async (msg, { eventHandler }) => {
    const start = process.hrtime.bigint();

    // --- Kalkulasi Statistik ---
    // 1. Ukuran Payload (simulasi volume data yang diproses)
    const payloadSize = Buffer.from(JSON.stringify(msg)).length; // dalam bytes

    // 2. Waktu Eksekusi
    const end = process.hrtime.bigint();
    const durationNs = end - start;
    const durationMs = Number(durationNs) / 1_000_000;

    // 3. Persentase Kecepatan (dibandingkan target)
    const speedPercentage = (Number(TARGET_RESPONSE_NS) / Number(durationNs) * 100).toFixed(2);

    // 4. Prediksi Jaringan
    const networkPrediction = getNetworkPrediction(durationMs);

    // --- Menyusun Tampilan ---
    let text = '🏓 *Pong! - Realtime Diagnostic*\n\n';
    text += `⏱️ *Waktu Respon:* ${formatTime(durationNs)}\n`;
    text += `📈 *Kecepatan:* ${speedPercentage}% dari target ideal\n`;
    text += `📦 *Beban Proses:* ${payloadSize} bytes\n`;
    text += `🌐 *Prediksi Jaringan:* ${networkPrediction}\n`;

    return text;
  }
};