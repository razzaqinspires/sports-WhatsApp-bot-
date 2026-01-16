// utils/jidResolver.js
import { jidDecode, jidNormalizedUser, areJidsSameUser } from '@whiskeysockets/baileys';

/**
 * Resolve JID:
 * - jika bukan LID -> return normalized JID (biasanya user@s.whatsapp.net)
 * - jika LID -> coba cari mapping lewat sock.contacts / sock.store / groupMetadata
 * - fallback -> return rawLid (Baileys bisa mengirim ke LID pada banyak kasus)
 *
 * @param {string} rawJid - JID yang masuk (bisa '12345@lid' atau '62812...@s.whatsapp.net')
 * @param {object} sock - instance Baileys socket
 * @param {string} [groupId] - optional, id grup jika pesan dari grup (dipakai untuk cek metadata)
 * @returns {Promise<string>} - resolved JID (biasanya phone@ s.whatsapp.net) atau original
 */
export async function resolveJid(rawJid, sock, groupId) {
  if (!rawJid) return rawJid;
  try {
    const decoded = jidDecode(rawJid);
    if (!decoded) return rawJid;

    // kalau bukan lid, kembalikan bentuk normal (normalisasi kecil)
    if (decoded.server !== 'lid') {
      return jidNormalizedUser(rawJid); // helper Baileys
    }

    // --- decoded.server === 'lid' --- try multiple lookups

    // 1) cek sock.contacts (umum ada di banyak setup)
    const contacts = sock.contacts || (sock.store && sock.store.contacts) || {};
    const contact = contacts[rawJid] || contacts[decoded.user] || contacts[`${decoded.user}@s.whatsapp.net`];
    if (contact) {
      // Baileys Contact interface kadang punya phoneNumber / id / lid
      if (contact.phoneNumber) return `${contact.phoneNumber}@s.whatsapp.net`;
      if (contact.id && contact.id.endsWith('@s.whatsapp.net')) return contact.id;
      if (contact.lid && contact.lid === rawJid && contact.phoneNumber) return `${contact.phoneNumber}@s.whatsapp.net`;
    }

    // 2) scan contacts store (fallback): cari contact yang punya lid or phoneNumber
    for (const k of Object.keys(contacts)) {
      const c = contacts[k];
      if (!c) continue;
      if (c.lid === rawJid && c.phoneNumber) return `${c.phoneNumber}@s.whatsapp.net`;
      if (c.id === rawJid && c.phoneNumber) return `${c.phoneNumber}@s.whatsapp.net`;
    }

    // 3) cek groupMetadata participants (jika groupId diberikan)
    if (groupId) {
      try {
        const gm = await sock.groupMetadata(groupId);
        for (const p of gm.participants || []) {
          // p.id bisa berupa PN atau LID
          if (areJidsSameUser(p.id, rawJid) || p.id === rawJid) {
            if (p.id && p.id.endsWith('@s.whatsapp.net')) return p.id;
            // beberapa metadata field custom (tidak resmi) kadang menyertakan pn fields
            if (p.s_o_pn) return p.s_o_pn; // experimental: lihat beberapa raw metadata di issue
            if (p.phoneNumber) return `${p.phoneNumber}@s.whatsapp.net`;
          }
        }
      } catch (e) {
        // ignore metadata error
      }
    }

    // 4) fallback: return original LID (Baileys modern biasanya tetap bisa mengirim ke LID)
    return rawJid;

  } catch (err) {
    // kalau error, jangan crash — kembalikan raw
    return rawJid;
  }
}