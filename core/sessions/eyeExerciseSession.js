// File: core/sessions/eyeExerciseSession.js

import { setTimeout as wait } from 'node:timers/promises';

/**
 * Fungsi utama untuk memulai dan memandu sesi latihan otot mata.
 * @param {object} msg - Objek pesan dari pengguna.
 * @param {object} eventHandler - Instance EventHandler.
 */
export async function startEyeExerciseSession(msg, eventHandler) {
  const { sock, sessionManager } = eventHandler;
  const userJid = msg.sender;

  await sock.sendMessage(userJid, { text: "👁️ *Sesi Latihan Otot Mata Dimulai*\n\nSiapkan diri Anda dalam posisi yang nyaman dan ikuti instruksi saya. Sesi akan berlangsung sekitar 2-3 menit." });
  await wait(5000); // Jeda 5 detik

  // Latihan 1: Palming
  await sock.sendMessage(userJid, { text: "*Latihan 1: Palming (30 detik)*\n\nGosok kedua telapak tangan Anda hingga hangat, lalu tutup mata Anda dengan lembut menggunakan telapak tangan tanpa menekan bola mata. Rasakan kehangatan dan kegelapan." });
  await wait(30000); // Jeda 30 detik
  await sock.sendMessage(userJid, { text: "Selesai. Buka mata Anda perlahan." });
  await wait(3000);

  // Latihan 2: Fokus Jauh-Dekat
  await sock.sendMessage(userJid, { text: "*Latihan 2: Fokus Jauh-Dekat (5 siklus)*\n\nPilih satu objek dekat (misal: ibu jari Anda) dan satu objek jauh (misal: jendela). Fokus pada objek dekat selama 10 detik, lalu alihkan fokus ke objek jauh selama 10 detik." });
  for (let i = 1; i <= 5; i++) {
    await wait(10000);
    await sock.sendMessage(userJid, { text: `Fokus ke objek *jauh*... (Siklus ${i})` });
    await wait(10000);
    if (i < 5) {
      await sock.sendMessage(userJid, { text: `Fokus ke objek *dekat*... (Siklus ${i})` });
    }
  }
  await sock.sendMessage(userJid, { text: "Selesai. Istirahatkan mata Anda." });
  await wait(3000);

  // Latihan 3: Aturan 20-20-20
  await sock.sendMessage(userJid, { text: "*Latihan 3: Aturan 20-20-20 (20 detik)*\n\nSekarang, cari sebuah objek yang berjarak sekitar 20 kaki (6 meter) dari Anda. Tatap objek tersebut selama 20 detik untuk merelaksasi otot mata Anda." });
  await wait(20000);

  // Sesi Selesai
  await sock.sendMessage(userJid, { text: "✅ *Sesi Latihan Mata Selesai!*\n\nLakukan ini secara rutin untuk menjaga kesehatan mata Anda, terutama jika sering menatap layar. Sampai jumpa di sesi berikutnya!" });
}