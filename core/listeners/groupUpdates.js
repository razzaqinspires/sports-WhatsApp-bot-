// File: core/listeners/groupUpdates.js

import { getGroup, saveGroup, getUser, saveUser } from '../../utils/database.js';

/**
 * Menginisialisasi semua listener yang berhubungan dengan update grup.
 * @param {object} sock - Instance socket Baileys.
 */
export function initializeGroupUpdateListeners(sock) {
  console.log('Mengaktifkan pendengar update grup real-time...');

  // Listener untuk saat partisipan grup berubah (masuk, keluar, dll)
  sock.ev.on('group-participants.update', async (event) => {
    const { id, participants, action } = event;
    console.log(`[Group Update] Aksi '${action}' oleh ${participants[0]} di grup ${id}`);

    const groupData = getGroup(id);

    // Update seluruh daftar partisipan untuk memastikan sinkron
    groupMeta.participants.forEach(p => {
        groupData.participants[p.id] = { admin: p.admin };
    });

    switch (action) {
      case 'add':
        participants.forEach(pId => {
          if (!groupData.participants[pId]) {
            groupData.participants[pId] = { addedAt: Date.now() };
            // Juga buat profil user baru jika belum ada di database
            const userData = getUser(pId.split('@')[0]);
            saveUser(pId.split('@')[0], userData);
          }
        });
        break;
      case 'remove':
        participants.forEach(pId => {
          if (groupData.participants[pId]) {
            delete groupData.participants[pId];
            groupData.left_participants[pId] = { leftAt: Date.now() }; // <-- CATAT MEREKA DI SINI
          }
        });
        break;
    }

    saveGroup(id, groupData);
  });

  // Listener untuk saat metadata grup berubah (nama, deskripsi)
  sock.ev.on('groups.update', async (updates) => {
    for (const update of updates) {
      const { id, subject, desc } = update;
      console.log(`[Group Update] Metadata grup ${id} diperbarui.`);
      const groupData = getGroup(id);

      if (subject) groupData.subject = subject;
      if (desc) groupData.desc = desc;

      saveGroup(id, groupData);
    }
  });
}