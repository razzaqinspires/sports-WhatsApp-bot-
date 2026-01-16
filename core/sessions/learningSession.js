// File: core/sessions/learningSession.js

import { getUser, saveUser } from '../../utils/database.js';
import { getAiResponse } from '../../utils/aiHelper.js';
import { startEyeExerciseSession } from './eyeExerciseSession.js'; // Impor sesi latihan mata

// --- FUNGSI-FUNGSI HELPER UNTUK MODUL BELAJAR ---

/**
 * Menampilkan halaman materi dan membuat sesi untuk navigasi.
 * @param {object} msg - Objek pesan dari pengguna.
 * @param {object} eventHandler - Instance EventHandler.
 * @param {string} topic - Topik yang sedang dibaca.
 */
async function displayPage(msg, eventHandler, topic) {
  const userId = msg.sender.split('@')[0];
  const userData = getUser(userId);
  const material = userData.learning[topic];

  if (!material || !material.chapters || material.chapters.length === 0) {
    return eventHandler.connection.sock.sendMessage(msg.sender, { text: "Maaf, terjadi kesalahan saat memuat materi." });
  }

  const { chapterIndex, pageIndex } = material.current;
  const chapter = material.chapters[chapterIndex];
  const pageContent = chapter.pages[pageIndex];
  const totalPages = chapter.pages.length;

  let text = `*Topik: ${topic}*\n`;
  text += `*Bab ${chapterIndex + 1}: ${chapter.title}*\n\n`;
  text += `${pageContent}\n\n`;
  text += `---\n📄 *Halaman ${pageIndex + 1} dari ${totalPages}*\n\n`;
  text += "Balas pesan ini dengan:\n`lanjut` - Halaman berikutnya\n`kembali` - Halaman sebelumnya\n`hafalkan` - Dapatkan rangkuman";

  await eventHandler.connection.sock.sendMessage(msg.sender, { text });

  // Membuat sesi baru untuk pesan materi ini
  const pageNavigationHandler = async (replyMsg, handlerEvent) => {
    const reply = replyMsg.body.toLowerCase().trim();
    const currentUserData = getUser(userId);
    const currentMaterial = currentUserData.learning[topic];
    let newPageIndex = currentMaterial.current.pageIndex;

    if (reply === 'lanjut' || reply === 'next') {
      if (newPageIndex < totalPages - 1) {
        newPageIndex++;
      } else {
        await handlerEvent.connection.sock.sendMessage(msg.sender, { text: "Anda sudah di halaman terakhir bab ini." });
        return displayPage(replyMsg, handlerEvent, topic); // Tampilkan ulang & buat sesi baru
      }
    } else if (reply === 'kembali' || reply === 'prev') {
      if (newPageIndex > 0) {
        newPageIndex--;
      } else {
        await handlerEvent.connection.sock.sendMessage(msg.sender, { text: "Anda sudah di halaman pertama." });
        return displayPage(replyMsg, handlerEvent, topic);
      }
    } else if (reply === 'hafalkan') {
        const summaryPrompt = `Buat rangkuman dialog interaktif dari teks berikut untuk mempermudah hafalan:\n\n${pageContent}`;
        const summary = await getAiResponse([{ role: 'user', content: summaryPrompt }]);
        await handlerEvent.connection.sock.sendMessage(msg.sender, {text: `*Metode Hafalan Cerdas:*\n\n${summary || 'Gagal membuat rangkuman saat ini.'}`});
        return displayPage(replyMsg, handlerEvent, topic); 
    } else {
        await handlerEvent.connection.sock.sendMessage(msg.sender, {text: "Perintah tidak valid. Balas dengan 'lanjut', 'kembali', atau 'hafalkan'."});
        return displayPage(replyMsg, handlerEvent, topic);
    }

    currentUserData.learning[topic].current.pageIndex = newPageIndex;
    saveUser(userId, currentUserData);
    await displayPage(replyMsg, handlerEvent, topic);
  };

  eventHandler.sessionManager.createSession(msg.sender, 'page_navigation', pageNavigationHandler, 600000); // Timeout 10 menit
}

/**
 * Memulai alur pemilihan topik dan pembuatan materi.
 */
async function startLearningFlow(msg, eventHandler) {
  const DEFAULT_TOPICS = ['Fisika Kuantum', 'Sejarah Kerajaan Majapahit', 'Dasar-Dasar Machine Learning', 'Teknik Menulis Kreatif'];
  let text = '📚 *Pilih Topik Pembelajaran*\n\n';
  text += 'Silakan balas pesan ini dengan nomor topik yang ingin Anda pelajari:\n\n';
  DEFAULT_TOPICS.forEach((topic, index) => {
    text += `${index + 1}. ${topic}\n`;
  });

  await eventHandler.connection.sock.sendMessage(msg.sender, { text });

  const topicSelectionHandler = async (replyMsg, handlerEvent) => {
    const choice = parseInt(replyMsg.body.trim()) - 1;
    if (isNaN(choice) || choice < 0 || choice >= DEFAULT_TOPICS.length) {
      await handlerEvent.connection.sock.sendMessage(msg.sender, { text: "Pilihan tidak valid. Silakan coba lagi dengan mengetik `jadwal`." });
      return;
    }

    const selectedTopic = DEFAULT_TOPICS[choice];
    const userId = msg.sender.split('@')[0];
    const userData = getUser(userId);

    if (!userData.learning[selectedTopic]) {
      await handlerEvent.connection.sock.sendMessage(msg.sender, { text: `Baik, saya akan siapkan materi baru untuk topik "${selectedTopic}". Ini mungkin butuh beberapa saat...` });
      
      const chaptersPrompt = `Buat daftar 5 judul bab utama untuk topik "${selectedTopic}". Jawab HANYA dengan daftar bernomor (contoh: 1. Judul Bab Satu).`;
      const chapterListText = await getAiResponse([{ role: 'user', content: chaptersPrompt }]);
      if (!chapterListText) return handlerEvent.connection.sock.sendMessage(msg.sender, { text: `❌ Gagal membuat materi untuk topik ${selectedTopic}.` });
      
      const chapterTitles = chapterListText.split('\n').map(line => line.replace(/^\d+\.\s*/, ''));
      const chapters = [];

      for (const title of chapterTitles) {
        const pages = [];
        // Generate 3 halaman per bab untuk efisiensi
        for (let i = 1; i <= 3; i++) {
          const pagePrompt = `Tulis konten detail dan lengkap untuk halaman ${i} dari 3 pada bab "${title}" dalam topik "${selectedTopic}". Jelaskan secara mendalam.`;
          const pageContent = await getAiResponse([{ role: 'user', content: pagePrompt }], 'llama-3.1-70b-versatile');
          pages.push(pageContent || `Konten untuk halaman ${i} tidak tersedia saat ini.`);
        }
        chapters.push({ title, pages });
      }
      
      userData.learning[selectedTopic] = {
        chapters,
        current: { chapterIndex: 0, pageIndex: 0 },
        completed: false
      };
      saveUser(userId, userData);
    }
    
    await displayPage(replyMsg, handlerEvent, selectedTopic);
  };

  eventHandler.sessionManager.createSession(msg.sender, 'topic_selection', topicSelectionHandler);
}


/**
 * Fungsi utama yang dipanggil oleh plugin 'jadwal' untuk menampilkan hub.
 */
export async function startLearningHub(msg, eventHandler) {
    let text = '🗓️ *Hub Jadwal & Aktivitas*\n\n';
    text += 'Pilih aktivitas yang ingin Anda mulai dengan membalas pesan ini dengan nomornya:\n\n';
    text += '1. 📚 Materi Belajar Interaktif\n';
    text += '2. 🏋️ Jadwal Olahraga Cerdas\n';
    text += '3. 👁️ Latihan Otot Mata\n';

    await eventHandler.connection.sock.sendMessage(msg.sender, { text });

    const hubSelectionHandler = async (replyMsg, handlerEvent) => {
        const choice = replyMsg.body.trim();
        switch (choice) {
            case '1':
                await startLearningFlow(replyMsg, handlerEvent);
                break;
            case '2':
                await handlerEvent.connection.sock.sendMessage(msg.sender, { text: "Fitur olahraga dapat diakses melalui perintah `workout`." });
                break;
            case '3':
                await startEyeExerciseSession(replyMsg, handlerEvent);
                break;
            default:
                await handlerEvent.connection.sock.sendMessage(msg.sender, { text: '❌ Pilihan tidak valid.' });
                break;
        }
    };
    eventHandler.sessionManager.createSession(msg.sender, 'jadwal_hub_selection', hubSelectionHandler);
}

/**
 * Mereset progres belajar untuk topik tertentu.
 */
export async function resetLearningProgress(msg, eventHandler) {
    const topicName = msg.body.trim().split(/\s+/).slice(2).join(' ');
    if (!topicName) {
        return eventHandler.connection.sock.sendMessage(msg.sender, { text: '❌ Gunakan format: `jadwal ulang <nama topik>`'});
    }

    const userId = msg.sender.split('@')[0];
    const userData = getUser(userId);
    let foundTopicKey = null;

    // Cari topik tanpa mempedulikan huruf besar/kecil
    for (const key in userData.learning) {
        if (key.toLowerCase() === topicName.toLowerCase()) {
            foundTopicKey = key;
            break;
        }
    }

    if (!foundTopicKey) {
        return eventHandler.connection.sock.sendMessage(msg.sender, { text: `❌ Topik *${topicName}* belum pernah dibuat.`});
    }

    userData.learning[foundTopicKey].current = { chapterIndex: 0, pageIndex: 0 };
    userData.learning[foundTopicKey].completed = false;
    saveUser(userId, userData);

    await eventHandler.connection.sock.sendMessage(msg.sender, { text: `🔄 Progres untuk topik *${foundTopicKey}* berhasil di-reset.` });
    
    await displayPage(msg, eventHandler, foundTopicKey);
}