// File: plugins/profile.js

import { getUser, saveUser } from '../utils/database.js';
import { formatDuration } from '../utils/formatter.js';

// --- HELPER FUNCTIONS (DARI KODE ANDA, SUDAH SANGAT BAIK) ---
function progressBar(percent, size = 10) {
  const filled = Math.round((percent / 100) * size);
  const empty = size - filled;
  return `[${'█'.repeat(filled)}${'░'.repeat(empty)}] ${percent}%`;
}
function progressEmoji(percent, completed) {
  if (completed) return '✅';
  if (percent < 30) return '🔴';
  if (percent < 70) return '🟡';
  if (percent < 100) return '🟢';
  return '✅';
}
function getZodiac(day, month) {
  const zodiacSigns = [
    { name: "Capricorn", start: [12, 22] }, { name: "Aquarius", start: [1, 20] },
    { name: "Pisces", start: [2, 19] },    { name: "Aries", start: [3, 21] },
    { name: "Taurus", start: [4, 20] },    { name: "Gemini", start: [5, 21] },
    { name: "Cancer", start: [6, 21] },    { name: "Leo", start: [7, 23] },
    { name: "Virgo", start: [8, 23] },    { name: "Libra", start: [9, 23] },
    { name: "Scorpio", start: [10, 23] },  { name: "Sagittarius", start: [11, 22] }
  ];
  let currentSign = zodiacSigns[zodiacSigns.length - 1];
  for (const sign of zodiacSigns) {
      if (month < sign.start[0] || (month === sign.start[0] && day < sign.start[1])) {
          break;
      }
      currentSign = sign;
  }
  return currentSign.name;
}
function getAgeAndCountdown(dobStr) {
  const dob = new Date(dobStr);
  if (isNaN(dob)) return { age: null, countdown: null, zodiac: null };
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  const nextBirthday = new Date(now.getFullYear(), dob.getMonth(), dob.getDate());
  if (nextBirthday < now) nextBirthday.setFullYear(now.getFullYear() + 1);
  const diffDays = Math.ceil((nextBirthday - now) / (1000 * 60 * 60 * 24));
  const zodiac = getZodiac(dob.getDate() + 1, dob.getMonth() + 1);
  return { age, countdown: diffDays, zodiac };
}

// --- FUNGSI ONBOARDING PERCAKAPAN BARU ---
async function startOnboarding(msg, eventHandler) {
  const { sock, sessionManager } = eventHandler;
  const userId = msg.sender.split('@')[0];
  const userData = getUser(userId);
  const profile = userData.profile;

  if (!profile.name) {
    await sock.sendMessage(msg.sender, { text: "👋 Selamat datang! Siapa nama panggilan Anda?" });
    return sessionManager.createSession(msg.sender, 'ask_name', async (replyMsg, h) => {
      profile.name = replyMsg.body.trim();
      saveUser(userId, userData);
      await startOnboarding(replyMsg, h); // Lanjut ke pertanyaan berikutnya
    });
  }
  if (!profile.weight) {
    await sock.sendMessage(msg.sender, { text: `Oke, ${profile.name}! Berapa berat badan Anda (kg)? (contoh: 70)` });
    return sessionManager.createSession(msg.sender, 'ask_weight', async (replyMsg, h) => {
      const weight = parseFloat(replyMsg.body.trim());
      if (isNaN(weight) || weight <= 0) {
        await h.connection.sock.sendMessage(msg.sender, { text: "Format salah. Masukkan angka saja." });
        return startOnboarding(replyMsg, h); // Ulangi pertanyaan
      }
      profile.weight = weight;
      saveUser(userId, userData);
      await startOnboarding(replyMsg, h);
    });
  }
  if (!profile.height) {
    await sock.sendMessage(msg.sender, { text: `Tercatat. Berapa tinggi badan Anda (cm)? (contoh: 175)` });
    return sessionManager.createSession(msg.sender, 'ask_height', async (replyMsg, h) => {
      const height = parseFloat(replyMsg.body.trim());
      if (isNaN(height) || height <= 0) {
        await h.connection.sock.sendMessage(msg.sender, { text: "Format salah. Masukkan angka saja." });
        return startOnboarding(replyMsg, h);
      }
      profile.height = height;
      saveUser(userId, userData);
      await startOnboarding(replyMsg, h);
    });
  }
  if (!profile.birthdate) {
    await sock.sendMessage(msg.sender, { text: `Terakhir, kapan tanggal lahir Anda?\n(Format: YYYY-MM-DD, contoh: 2000-05-20)` });
    return sessionManager.createSession(msg.sender, 'ask_birthdate', async (replyMsg, h) => {
      const dob = replyMsg.body.trim();
      if (isNaN(Date.parse(dob)) || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
        await h.connection.sock.sendMessage(msg.sender, { text: "Format tanggal salah. Pastikan YYYY-MM-DD." });
        return startOnboarding(replyMsg, h);
      }
      profile.birthdate = dob;
      saveUser(userId, userData);
      await startOnboarding(replyMsg, h);
    });
  }

  await sock.sendMessage(msg.sender, { text: "✅ Terima kasih! Profil Anda sekarang sudah lengkap." });
  await (await import('./profile.js')).default.run(msg, { eventHandler });
}

export default {
  name: 'profile',
  aliases: ['me'],
  useWorker: false,
  description: 'Menampilkan dasbor profil lengkap Anda.',
  category: 'general',
  run: async (msg, { eventHandler }) => {
    const userId = msg.sender.split('@')[0];
    const userData = getUser(userId);
    const profile = userData.profile;

    if (!profile.name || !profile.weight || !profile.height || !profile.birthdate) {
      return startOnboarding(msg, eventHandler);
    }

    // === DASBOR PROFIL LENGKAP ===
    let profileText = `👤 *Dasbor Pribadi - ${profile.name}*\n\n`;
    profileText += `⚖️ Berat: ${profile.weight} kg\n`;
    profileText += `📏 Tinggi: ${profile.height} cm\n`;

    if (profile.birthdate) {
      const { age, countdown, zodiac } = getAgeAndCountdown(profile.birthdate);
      if (age !== null) profileText += `🎂 Usia: ${age} tahun\n`;
      if (countdown !== null) profileText += `⏳ Ulang tahun dalam: ${countdown} hari\n`;
      if (zodiac) profileText += `♈ Zodiak: ${zodiac}\n`;
    }

    // === Progres Belajar ===
    const learning = userData.learning || {};
    profileText += '\n📚 *Progres Belajar:*\n';
    const topics = Object.keys(learning);
    if (topics.length > 0) {
      for (const topic of topics) {
        const data = learning[topic];
        if (!data?.chapters) continue;
        const totalPages = data.chapters.reduce((s, c) => s + (c.pages?.length || 0), 0);
        const pagesRead = data.chapters.slice(0, data.current.chapterIndex).reduce((s, c) => s + (c.pages?.length || 0), 0) + data.current.pageIndex;
        const percent = totalPages ? Math.round((pagesRead / totalPages) * 100) : 0;
        const status = data.completed ? 'Selesai' : `Bab ${data.current.chapterIndex + 1}, Hal ${data.current.pageIndex + 1}`;
        profileText += `  ◦ *${topic}* ${progressEmoji(percent, data.completed)}\n    ${progressBar(percent)} ${status}\n`;
      }
    } else {
      profileText += '_Belum ada materi dipelajari. Ketik `jadwal` untuk mulai._\n';
    }

    // === Rencana & Riwayat Latihan ===
    const plan = userData.workout?.weeklyPlan;
    profileText += '\n🗓️ *Rencana Latihan Minggu Ini:*\n';
    if (plan?.days?.length && plan.currentDay < plan.days.length) {
      plan.days.forEach((day, i) => {
        const status = i < plan.currentDay ? '✅' : (i === plan.currentDay ? '▶️' : '⏹️');
        profileText += `  ${status} Hari ${day.day}: ${day.type} (${day.duration} min)\n`;
      });
    } else {
      profileText += '_Belum ada rencana latihan._\n';
    }

    const history = (userData.workout?.history || []).slice(-5).reverse();
    profileText += '\n⏱️ *Riwayat Latihan Terakhir:*\n';
    if (history.length) {
      history.forEach(h => {
        const date = new Date(h.date).toLocaleDateString('id-ID');
        if (h.type.toLowerCase().includes('lari')) {
          profileText += `  ◦ ${date}: *${h.type}* - ${formatDuration(h.details.duration)}\n`;
        } else if (h.type === 'Kalistenik') {
          profileText += `  ◦ ${date}: *${h.type}* - ${h.details.routine.length} latihan\n`;
        }
      });
    } else {
      profileText += '_Belum ada riwayat latihan._\n';
    }

    // === Aksi Cepat ===
    profileText += '\n*Aksi Cepat (balas pesan ini):*\n';
    profileText += '`selesai {nama_topik}` - Tandai topik sebagai hafal.';

    const sentMsg = await eventHandler.connection.sock.sendMessage(msg.sender, { text: profileText });

    // === Handler Aksi Cepat ===
    eventHandler.sessionManager.createSession(msg.sender, 'profile_actions', async (replyMsg) => {
      const [cmd, ...rest] = replyMsg.body.trim().split(' ');
      const topicName = rest.join(' ').toLowerCase();

      if (cmd.toLowerCase() !== 'selesai' || !topicName) {
        await replyMsg.reply("❌ Format salah. Gunakan: `selesai {nama_topik}`");
        return;
      }

      const freshUserData = getUser(userId);
      let found = false;
      for (const key in freshUserData.learning) {
        if (key.toLowerCase() === topicName) {
          freshUserData.learning[key].completed = true;
          found = true;
          break;
        }
      }

      if (found) {
        saveUser(userId, freshUserData);
        await replyMsg.reply(`✅ Topik *"${topicName}"* ditandai selesai!`);
      } else {
        await replyMsg.reply(`❌ Topik *"${topicName}"* tidak ditemukan.`);
      }
    });
  }
};