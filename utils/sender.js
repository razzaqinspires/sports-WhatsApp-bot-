// File: utils/sender.js

/**
 * Fungsi pengiriman pesan yang tangguh dengan batas waktu.
 * @param {object} sock - Instance socket Baileys.
 * @param {string} jid - JID tujuan.
 * @param {object} message - Objek pesan yang akan dikirim.
 * @param {number} timeoutMs - Batas waktu dalam milidetik (default 10 detik).
 * @returns {Promise<void>}
 */
export function sendWithTimeout(sock, jid, message, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Pengiriman pesan ke ${jid} timeout setelah ${timeoutMs}ms`));
    }, timeoutMs);

    sock.sendMessage(jid, message)
      .then((result) => {
        clearTimeout(timer);
        resolve(result);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}