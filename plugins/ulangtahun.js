// File: plugins/ulangtahun.js

import { getUser, saveUser } from '../utils/database.js';

// --- Helper Functions ---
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
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) {
    age--;
  }
  const nextBirthday = new Date(now.getFullYear(), dob.getMonth(), dob.getDate());
  if (nextBirthday < now) nextBirthday.setFullYear(now.getFullYear() + 1);
  const diffDays = Math.ceil((nextBirthday - now) / (1000 * 60 * 60 * 24));
  const zodiac = getZodiac(dob.getDate() + 1, dob.getMonth() + 1);
  return { age, countdown: diffDays, zodiac };
}

export default {
  name: 'ulangtahun',
  aliases: ['ultah', 'birthday'],
  description: 'Cek informasi dan atur detail ulang tahun Anda.',
  category: 'general',
  useWorker: false,

  run: async (msg, { eventHandler }) => {
    const { sock, sessionManager } = eventHandler;
    const userId = msg.sender.split('@')[0];
    let userData = getUser(userId);

    // --- ALUR 1: ONBOARDING JIKA TANGGAL LAHIR BELUM DIATUR ---
    if (!userData.profile.birthdate) {
      const askText = "🎂 Kapan tanggal lahir Anda?\n\nBalas pesan ini dengan format `YYYY-MM-DD` (contoh: 2000-05-20)";
      await sock.sendMessage(msg.sender, { text: askText });

      const birthdateSetupHandler = async (replyMsg, handlerEvent) => {
        const dob = replyMsg.body.trim();
        if (isNaN(Date.parse(dob)) || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
          await handlerEvent.connection.sock.sendMessage(replyMsg.sender, { text: "❌ Format tanggal salah. Silakan coba lagi dengan mengetik `ulangtahun`." });
          return;
        }
        userData = getUser(userId);
        userData.profile.birthdate = dob;
        saveUser(userId, userData);
        await handlerEvent.connection.sock.sendMessage(replyMsg.sender, { text: `✅ Tanggal lahir berhasil disimpan!` });
        // Panggil kembali perintah ini untuk menampilkan hasilnya
        await (await import('./ulangtahun.js')).default.run(replyMsg, { eventHandler: handlerEvent });
      };
      
      sessionManager.createSession(msg.sender, 'setup_birthday', birthdateSetupHandler);
      return;
    }

    // --- ALUR 2: DASBOR AKSI JIKA TANGGAL LAHIR SUDAH ADA ---
    const { age, countdown, zodiac } = getAgeAndCountdown(userData.profile.birthdate);
    let text = `🎂 *Info Ulang Tahun Anda*\n\n`;
    text += `📅 Tanggal Lahir: ${userData.profile.birthdate}\n`;
    if (age !== null) text += `👤 Usia: ${age} tahun\n`;
    if (countdown !== null) text += `⏳ Menuju Ulang Tahun: ${countdown} hari lagi\n`;
    if (zodiac) text += `♈ Zodiak: ${zodiac}\n`;
    
    if (userData.profile.birthdayNotify === undefined) {
      text += '\nApakah Anda ingin diingatkan saat hari ulang tahun tiba? Balas `notif ya` atau `notif tidak`.';
    } else {
      text += `🔔 Pengingat: ${userData.profile.birthdayNotify ? '✅ Aktif' : '❌ Nonaktif'}\n`;
    }

    text += '\n*Aksi Cepat (balas pesan ini):*\n';
    text += '`ganti YYYY-MM-DD` - Ubah tanggal lahir\n';
    text += `\`notif ${userData.profile.birthdayNotify ? 'tidak' : 'ya'}\` - Ubah preferensi pengingat`;

    await sock.sendMessage(msg.sender, { text });

    const birthdayActionHandler = async (replyMsg, handlerEvent) => {
      const [command, value] = replyMsg.body.trim().toLowerCase().split(' ');
      userData = getUser(userId);
      let confirmationText = '';

      if (command === 'ganti' && value) {
        if (isNaN(Date.parse(value)) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          confirmationText = '❌ Format tanggal untuk `ganti` salah. Gunakan YYYY-MM-DD.';
        } else {
          userData.profile.birthdate = value;
          confirmationText = `✅ Tanggal lahir berhasil diubah ke ${value}.`;
        }
      } else if (command === 'notif' && (value === 'ya' || value === 'tidak')) {
        userData.profile.birthdayNotify = (value === 'ya');
        confirmationText = `✅ Preferensi pengingat diatur ke: *${value.toUpperCase()}*`;
      } else {
        confirmationText = '❌ Perintah aksi tidak valid. Balas dengan `ganti` atau `notif`.';
      }

      saveUser(userId, userData);
      await handlerEvent.connection.sock.sendMessage(replyMsg.sender, { text: confirmationText });
    };

    sessionManager.createSession(msg.sender, 'action_birthday', birthdayActionHandler);
  },
};