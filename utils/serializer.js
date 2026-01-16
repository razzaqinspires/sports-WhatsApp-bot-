// File: utils/serializer.js

import { jidDecode } from '@whiskeysockets/baileys'

const senderCache = new Map();

/**
 * Mengubah objek pesan mentah dari Baileys menjadi format yang lebih bersih dan berguna.
 * @param {object} m - Objek pesan mentah dari Baileys.
 * @param {object} sock - Instance socket Baileys.
 * @returns {Promise<object>} - Objek pesan yang sudah diserialisasi.
 */
export async function Serialize(m, sock) {
  if (!m) return;
  if (m.key) {
    m.key = m.key;
    m.from = m.key.remoteJid;
    m.id = m.key.id;

    const rawSender = m.key.participant || m.from;
    if (!senderCache.has(rawSender)) senderCache.set(rawSender, jidDecode(rawSender) || jidDecode(m.from));
    const decoded = senderCache.get(rawSender);

    m.sender = decoded?.server === 's.whatsapp.net'
      ? `${decoded.user}@s.whatsapp.net`
      : m.from;
    m.is = {
      group: decoded?.server === 'g.us' || m.from.endsWith('@g.us')
    }
  }

  if (m.message) {
    m.message = m.message;
    m.timestamp = typeof m.messageTimestamp === 'number'
      ? m.messageTimestamp
      : (m.messageTimestamp?.low || m.messageTimestamp?.high) || Math.floor(Date.now() / 1000);
    m.type = Object.keys(m.message)[0];
    
    const getText = (m) =>
      m.conversation
      || m.extendedTextMessage?.text
      || m.imageMessage?.caption
      || m.videoMessage?.caption
      || m.stickerMessage?.text
      || '';

    m.body = getText(m.message);

    // --- Logika Penting untuk Mendeteksi Reply ---
    const contextInfo = m.message?.contextInfo;
    if (contextInfo?.quotedMessage) {
      const quotedM = {
        key: {
          remoteJid: m.from,
          id: contextInfo.stanzaId,
          participant: contextInfo.participant,
          fromMe: false
        },
        message: contextInfo.quotedMessage
      };
      m.quoted = await Promise.allSettled([serialize(quotedM, sock)]).then(r => r[0].value);
    }
  }

  return m;
}