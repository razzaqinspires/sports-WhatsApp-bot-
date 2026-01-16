// File: utils/workoutPlanner.js

import OpenAI from 'openai';
import { getUser, saveUser } from './database.js';

async function getAiResponse(prompt) {
  const aiClient = new OpenAI({
    apiKey: process.env.GROQ_API_KEY, // Pastikan Anda menggunakan API Key yang valid
    baseURL: 'https://api.groq.com/openai/v1'
  });
  try {
    const response = await aiClient.chat.completions.create({
      model: 'llama-3.1-8b-instant',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.8,
      response_format: { type: 'json_object' } // Memaksa output menjadi format JSON
    });
    return response.choices[0].message.content;
  } catch (error) {
    console.error("AI Response Error:", error);
    return null;
  }
}

/**
 * Menganalisis riwayat lari dan membuat rencana latihan mingguan baru menggunakan AI.
 * @param {string} userId - ID Pengguna.
 */
export async function generateWeeklyPlan(userId) {
  const userData = getUser(userId);
  const history = userData.workout.history.slice(-10); // Ambil 10 lari terakhir

  const prompt = `
    Anda adalah seorang pelatih lari AI. Berdasarkan riwayat lari seorang pengguna, buatkan jadwal latihan untuk 5 hari ke depan dengan progresi yang masuk akal.
    Riwayat lari (durasi dalam milidetik): ${JSON.stringify(history)}
    Profil pengguna (berat/tinggi): ${JSON.stringify(userData.profile)}

    Aturan:
    1.  Buat jadwal untuk 5 hari: 2 hari lari ringan (Easy Run), 1 hari lari tempo (Threshold Run), 1 hari lari interval (Interval), dan 1 hari lari panjang (Long Run). Atur urutannya secara logis (misal: jangan Long Run setelah Interval).
    2.  Durasi dalam satuan "menit". Sesuaikan durasi secara progresif berdasarkan riwayat. Jika riwayat kosong, mulai dari pemula (20-30 menit).
    3.  Berikan deskripsi singkat dan memotivasi untuk setiap tipe lari.
    4.  Output harus dalam format JSON yang valid dan tidak mengandung markdown apapun:
        {
          "plan": [
            { "day": 1, "type": "Easy Run", "duration": 25, "description": "Lari santai untuk pemulihan dan membangun dasar aerobik." },
            { "day": 2, "type": "Interval", "duration": 20, "description": "Pemanasan 5 menit, lalu 5x (lari cepat 1 menit, jalan/jogging 2 menit), pendinginan 5 menit untuk meningkatkan kecepatan." },
            { "day": 3, "type": "Easy Run", "duration": 30, "description": "Lari dengan kecepatan di mana Anda masih bisa berbicara dengan nyaman." },
            { "day": 4, "type": "Threshold Run", "duration": 25, "description": "Pemanasan 5 menit, lari di kecepatan 'nyaman tapi menantang' selama 15 menit, pendinginan 5 menit." },
            { "day": 5, "type": "Long Run", "duration": 45, "description": "Lari jarak jauh dengan kecepatan lambat untuk membangun daya tahan mental dan fisik." }
          ],
          "summary": "Rencana minggu ini fokus pada peningkatan daya tahan dan kecepatan tempo Anda."
        }
  `;

  try {
    const aiResultJson = await getAiResponse(prompt);
    if (!aiResultJson) throw new Error("AI tidak memberikan respon.");
    
    const newPlan = JSON.parse(aiResultJson);

    userData.workout.weeklyPlan = {
      generatedAt: Date.now(),
      summary: newPlan.summary,
      days: newPlan.plan,
      currentDay: 0 // Mulai dari hari pertama
    };
    saveUser(userId, userData);
    console.log(`Rencana latihan baru berhasil dibuat untuk user ${userId}`);
  } catch (error) {
    console.error(`Gagal membuat rencana latihan untuk user ${userId}:`, error);
  }
}

export async function generateCalisthenicsRoutine() {
  const prompt = `
    Anda adalah seorang pelatih kebugaran AI. Buatkan program latihan kalistenik tingkat pemula untuk seluruh tubuh.
    
    Aturan:
    1.  Terdiri dari 3 sampai 4 latihan yang berbeda.
    2.  Setiap latihan memiliki target repetisi (reps) dan jumlah set.
    3.  Sertakan waktu istirahat (rest) dalam detik antar set.
    4.  Output harus dalam format JSON yang valid dan tidak mengandung markdown apapun:
        {
          "routine": [
            { "exercise": "Push Up", "sets": 3, "reps": 10, "rest": 60 },
            { "exercise": "Bodyweight Squat", "sets": 3, "reps": 15, "rest": 60 },
            { "exercise": "Plank", "sets": 3, "reps": "30 detik", "rest": 45 }
          ],
          "summary": "Rutin ini dirancang untuk membangun kekuatan dasar pada dada, kaki, dan inti tubuh."
        }
  `;

  try {
    const aiResultJson = await getAiResponse(prompt);
    if (!aiResultJson) throw new Error("AI tidak memberikan respon.");
    return JSON.parse(aiResultJson);
  } catch (error) {
    console.error(`Gagal membuat rutin kalistenik:`, error);
    return null;
  }
}
