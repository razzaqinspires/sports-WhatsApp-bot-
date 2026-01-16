// File: utils/aiHelper.js

import OpenAI from 'openai';

/**
 * Fungsi terpusat untuk berinteraksi dengan model AI.
 * @param {Array<object>} messages - Array pesan dalam format OpenAI.
 * @param {string} model - Nama model yang akan digunakan.
 * @param {boolean} isJson - Apakah output harus dalam format JSON.
 * @returns {Promise<string|null>} - Respon dari AI atau null jika gagal.
 */
export async function getAiResponse(messages, model = 'llama-3.1-8b-instant', isJson = false) {
  const aiClient = new OpenAI({
    apiKey: process.env.GROQ_API_KEY,
    baseURL: 'https://api.groq.com/openai/v1'
  });

  try {
    const response = await aiClient.chat.completions.create({
      model,
      messages,
      temperature: 0.8,
      response_format: isJson ? { type: 'json_object' } : { type: 'text' }
    });
    return response.choices[0].message.content;
  } catch (error) {
    console.error("AI Response Error:", error);
    return null;
  }
}