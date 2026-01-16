// utils/getName.js
import { jidDecode, jidNormalizedUser } from '@whiskeysockets/baileys';
import { resolveJid } from './jidResolver.js';

/**
 * Ambil nama user dari JID
 *
 * @param {string} rawJid - JID target
 * @param {object} sock - instance Baileys socket
 * @param {object} [options]
 * @param {string} [options.pushName] - optional pushName dari message event
 * @param {string} [options.groupId] - optional group id (jika konteksnya grup)
 * @returns {Promise<string>} - nama terbaik yang bisa ditampilkan
 */
export async function getName(rawJid, sock, options = {}) {
  if (!rawJid) return '';

  const { pushName, groupId } = options;
  let name = '';

  // 1. kalau ada pushName langsung pakai
  if (pushName) return pushName;

  // 2. resolve JID normal (supaya tidak LID)
  const jid = await resolveJid(rawJid, sock, groupId);

  // 3. cek contact di sock.contacts
  const contacts = sock.contacts || (sock.store && sock.store.contacts) || {};
  const contact = contacts[jid] || contacts[rawJid];
  if (contact) {
    name = contact.name || contact.verifiedName || contact.notify;
    if (name) return name;
  }

  // 4. kalau dari grup metadata (kalau groupId diberikan)
  if (groupId) {
    try {
      const gm = await sock.groupMetadata(groupId);
      const p = gm.participants.find(p => p.id === rawJid || p.id === jid);
      if (p) {
        name = p.name || p.notify;
        if (name) return name;
      }
    } catch (e) {
      // ignore
    }
  }

  // 5. fallback → ambil nomor dari JID
  const decoded = jidDecode(jid) || {};
  if (decoded.user) return decoded.user;

  return jid; // kalau benar2 gagal
}