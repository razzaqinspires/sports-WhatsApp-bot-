// File: core/sessions/workoutSession.js

import { getUser, saveUser } from '../../utils/database.js';
import { formatDuration } from '../../utils/formatter.js';
import { generateCalisthenicsRoutine, generateWeeklyPlan } from '../../utils/workoutPlanner.js';

const REST_TIMERS = new Map();

// --- FUNGSI HELPER YANG DISEMPURNAKAN ---
async function send(eventHandler, userJid, messageObject) {
  try {
    await eventHandler.connection.sock.sendMessage(userJid, messageObject);
  } catch (error) {
    eventHandler.logger.error({ err: error }, `Gagal mengirim pesan ke ${userJid}`);
  }
}

function updatePersonalBests(userData, summary) {
  const pb = userData.workout.personalBests || {};
  if (summary.type.toLowerCase().includes('lari')) {
    if (!pb.longestRun || summary.details.duration > pb.longestRun.duration) {
      pb.longestRun = { duration: summary.details.duration, date: summary.date };
    }
  }
  userData.workout.personalBests = pb;
}

// --- LOGIKA SESI INTI ---

async function startGuidedRunningSession(msg, eventHandler, workoutGoal) {
  const userId = msg.sender.split('@')[0];
  let userData = getUser(userId);

  userData.workout.currentSession = { type: 'Lari', startTime: 0, totalTime: 0, status: 'ready', goal: workoutGoal };
  saveUser(userId, userData);

  let text = `🏃 *Sesi Lari Siap Dimulai*\n\n`;
  text += `Latihan: *${workoutGoal.type || 'Lari Bebas'}*\n`;
  text += `Target: *${workoutGoal.duration ? workoutGoal.duration + ' menit' : 'Tanpa target'}*\n\n`;
  text += 'Balas pesan ini dengan `start` untuk mulai.';
  await send(eventHandler, msg.sender, { text });

  const runningHandler = async (replyMsg, handlerEvent) => {
    const command = (replyMsg.body || '').trim().toLowerCase();
    let ud = getUser(userId);
    let run = ud.workout.currentSession;

    if (!run || run.type !== 'Lari') return;

    switch (command) {
      case 'start':
        if (run.status !== 'ready') return await send(handlerEvent, replyMsg.sender, { text: '⚠️ Sesi sudah berjalan.' });
        run.status = 'running';
        run.startTime = Date.now();
        saveUser(userId, ud);
        await send(handlerEvent, replyMsg.sender, { text: '🏁 *Lari Dimulai!* Balas `pause` atau `stop`.' });
        break;
      
      case 'pause':
        if (run.status !== 'running') return await send(handlerEvent, replyMsg.sender, { text: '⚠️ Kamu tidak sedang berlari.' });
        run.totalTime += Date.now() - run.startTime;
        run.status = 'paused';
        saveUser(userId, ud);
        await send(handlerEvent, replyMsg.sender, { text: `⏸️ *Lari Dijeda.* Total: *${formatDuration(run.totalTime)}*.\nBalas 'lanjut' atau 'stop'.` });
        break;
        
      case 'lanjut':
        if (run.status !== 'paused') return await send(handlerEvent, replyMsg.sender, { text: '⚠️ Tidak dalam kondisi jeda.' });
        run.status = 'running';
        run.startTime = Date.now();
        saveUser(userId, ud);
        await send(handlerEvent, replyMsg.sender, { text: '▶️ *Lari Dilanjutkan!*' });
        break;

      case 'stop':
        if (run.status === 'running') run.totalTime += Date.now() - run.startTime;
        if (!run.totalTime || run.totalTime < 10000) {
          ud.workout.currentSession = null;
          saveUser(userId, ud);
          return await send(handlerEvent, replyMsg.sender, { text: '⚠️ Durasi terlalu singkat, sesi tidak disimpan.' });
        }
        const summary = {
          date: new Date().toISOString(),
          type: run.goal?.type || 'Lari',
          details: { duration: run.totalTime, targetDuration: (run.goal?.duration ? run.goal.duration * 60000 : null) }
        };
        ud.workout.history.push(summary);
        updatePersonalBests(ud, summary);
        ud.workout.currentSession = null;
        saveUser(userId, ud);
        const percent = summary.details.targetDuration ? Math.round((summary.details.duration / summary.details.targetDuration) * 100) : null;
        let finalText = `🎉 *Sesi Selesai: ${summary.type}*\n\n`;
        finalText += `• Total Durasi: *${formatDuration(summary.details.duration)}*\n`;
        if (summary.details.targetDuration) finalText += `• Pencapaian: *${percent}%* dari target\n`;
        await send(handlerEvent, replyMsg.sender, { text: finalText });
        return;

      default:
        await send(handlerEvent, replyMsg.sender, { text: '❌ Perintah tidak valid. Gunakan `start`, `pause`, `lanjut`, atau `stop`.' });
        break;
    }
    handlerEvent.sessionManager.createSession(msg.sender, 'workout_running', runningHandler);
  };
  eventHandler.sessionManager.createSession(msg.sender, 'workout_running', runningHandler);
}

async function startCalisthenicsSession(msg, eventHandler) {
  const userJid = msg.sender;
  const userId = userJid.split('@')[0];
  let userData = getUser(userId);

  await send(eventHandler, userJid, '🏋️ Mempersiapkan sesi kalistenik baru dari AI...');
  const routinePlan = await generateCalisthenicsRoutine();
  if (!routinePlan) return send(eventHandler, userJid, '❌ Gagal membuat rencana latihan saat ini.');

  userData.workout.currentSession = {
    type: 'Kalistenik', startTime: Date.now(), routine: routinePlan.routine,
    currentExerciseIndex: 0, currentSet: 1, status: 'ready'
  };
  saveUser(userId, userData);

  const exercise = userData.workout.currentSession.routine[0];
  let initialText = `*Sesi Kalistenik Siap Dimulai*\n\nLatihan pertama: *${exercise.exercise}*\nTarget: *${exercise.sets} set x ${exercise.reps} repetisi*\n\nBalas \`mulai\` untuk memulai set pertama.`;
  await send(eventHandler, userJid, initialText);

  const calisHandler = async (replyMsg, handlerEvent) => {
    const cmd = (replyMsg.body || '').trim().toLowerCase();
    let ud = getUser(userId);
    let session = ud.workout.currentSession;
    if (!session || session.type !== 'Kalistenik') return;
    
    const currentExercise = session.routine[session.currentExerciseIndex];

    if (cmd === 'mulai' || cmd === 'lanjut') {
      if (session.status === 'exercising') return send(eventHandler, replyMsg.sender, '⚠️ Anda sedang dalam set. Balas `selesai` jika sudah.');
      session.status = 'exercising';
      saveUser(userId, ud);
      await send(eventHandler, replyMsg.sender, `🔁 *Latihan:* ${currentExercise.exercise}\n*Set ${session.currentSet}/${currentExercise.sets}* — Target: ${currentExercise.reps}.\n\nSetelah selesai, balas \`selesai\`.`);
    
    } else if (cmd === 'selesai') {
      if (session.status !== 'exercising') return send(eventHandler, replyMsg.sender, '⚠️ Mulai set dulu dengan `mulai` atau `lanjut`.');

      if (session.currentSet < currentExercise.sets) {
        session.currentSet++;
        session.status = 'resting';
        saveUser(userId, ud);
        const restMsg = `✅ Set ${session.currentSet - 1} selesai! Istirahat selama ${currentExercise.rest} detik.\n\nSaya akan ingatkan jika sudah selesai. Balas 'lanjut' jika siap lebih awal.`;
        await send(eventHandler, replyMsg.sender, restMsg);
        setTimeout(() => send(eventHandler, userJid, `⏱️ Waktu istirahat selesai! Siap untuk Set ${session.currentSet}? Balas \`lanjut\`.`), currentExercise.rest * 1000);
      } else {
        session.currentExerciseIndex++;
        if (session.currentExerciseIndex < session.routine.length) {
          session.currentSet = 1;
          session.status = 'ready';
          saveUser(userId, ud);
          const nextExercise = session.routine[session.currentExerciseIndex];
          await send(eventHandler, replyMsg.sender, `🔥 Kerja bagus! Latihan *${currentExercise.exercise}* selesai.\n\nLatihan berikutnya: *${nextExercise.exercise}*\nTarget: *${nextExercise.sets} set x ${nextExercise.reps} reps*\n\nBalas 'mulai'.`);
        } else {
          const duration = Date.now() - session.startTime;
          const summary = { date: new Date().toISOString(), type: 'Kalistenik', details: { routine: session.routine, duration } };
          ud.workout.history.push(summary);
          ud.workout.currentSession = null;
          saveUser(userId, ud); // Pastikan save dulu

          // PANGGIL FUNGSI SHARE DI SINI
          await maybeShareToGroup(handlerEvent, ud, summary);

          await send(eventHandler, replyMsg.sender, `🎉 *Sesi Kalistenik Selesai!*\n\nTotal durasi: *${formatDuration(duration)}*.\nData tersimpan di profil.`);
          return;
        }
      }
    } else if (cmd === 'batal') {
        ud.workout.currentSession = null;
        saveUser(userId, ud);
        await send(eventHandler, replyMsg.sender, '🚫 Sesi kalistenik dibatalkan.');
        return;
    } else {
      await send(eventHandler, replyMsg.sender, '❌ Perintah tidak valid. Gunakan `mulai`, `selesai`, `lanjut`, atau `batal`.');
    }

    if (ud.workout.currentSession) {
      handlerEvent.sessionManager.createSession(msg.sender, 'calisthenics_session', calisHandler);
    }
  };

  eventHandler.sessionManager.createSession(msg.sender, 'calisthenics_session', calisHandler);
}

export async function stopActiveSession(msg, eventHandler) {
    const userId = msg.sender.split('@')[0];
    const userData = getUser(userId);
    const session = userData.workout.currentSession;
    if (!session) return await send(eventHandler, msg.sender, { text: '⚠️ Tidak ada sesi latihan aktif untuk dihentikan.' });

    if (session.type === 'Lari') {
        if (session.status === 'running') {
            session.totalTime += Date.now() - session.startTime;
        }
        const summary = { date: new Date().toISOString(), type: session.goal?.type || 'Lari', details: { duration: session.totalTime } };
        if(summary.details.duration > 10000) userData.workout.history.push(summary);
    }
    
    userData.workout.currentSession = null;
    saveUser(userId, userData);
    await send(eventHandler, msg.sender, { text: `🚫 Sesi *${session.type}* telah dihentikan.` });
}

export async function showPersonalBests(msg, eventHandler) {
  const userId = msg.sender.split('@')[0];
  const userData = getUser(userId);
  const pb = userData.workout.personalBests || {};
  let txt = '🏆 *Personal Bests*\n\n';
  if (pb.longestRun) {
    txt += `• 🏃 Lari Terlama: *${formatDuration(pb.longestRun.duration)}*\n   (${new Date(pb.longestRun.date).toLocaleDateString('id-ID')})\n`;
  }
  if (!pb.longestRun) txt += 'Belum ada data. Mulai latihan dulu! 💪';
  await send(eventHandler, msg.sender, { text: txt });
}

export async function startWorkoutHub(msg, eventHandler) {
    const userId = msg.sender.split('@')[0];
    const userData = getUser(userId);
    const activeSession = userData.workout.currentSession;

    if (activeSession) {
        let text = `⚠️ Anda memiliki sesi *${activeSession.type}* yang aktif. Status: *${activeSession.status.toUpperCase()}*.\n\n`;
        text += "Gunakan perintah yang sesuai (`lanjut`, `stop`, `selesai`, dll.) atau ketik `workout stop` untuk membatalkan paksa.";
        return await send(eventHandler, msg.sender, { text });
    }

    let text = '🏋️ *Hub Olahraga*\n\nPilih aktivitas:\n';
    text += '1. 🏃 Mulai Latihan Hari Ini (Sesuai Jadwal AI)\n';
    text += '2. 💪 Mulai Latihan Kalistenik (Rutin Baru dari AI)\n';
    text += '3. 🏆 Lihat Rekor Pribadi (Personal Bests)\n\n';
    text += 'Balas dengan nomor pilihan Anda.';
    await send(eventHandler, msg.sender, { text });

    const hubHandler = async (reply, handlerEvent) => {
        const choice = (reply.body || '').trim();
        const currentData = getUser(userId);
        switch (choice) {
            case '1':
                const plan = currentData.workout.weeklyPlan;
                const todayWorkout = plan?.days?.[plan.currentDay];
                await startGuidedRunningSession(reply, handlerEvent, todayWorkout || { type: 'Lari Bebas', duration: 0, description: 'Lari tanpa target.' });
                break;
            case '2':
                await startCalisthenicsSession(reply, handlerEvent);
                break;
            case '3':
                await showPersonalBests(reply, handlerEvent);
                break;
            default:
                await send(handlerEvent, reply.sender, { text: 'Pilihan tidak valid.' });
                break;
        }
    };
    eventHandler.sessionManager.createSession(msg.sender, 'workout_hub_selection', hubHandler);
}

async function maybeShareToGroup(eventHandler, userData, summary) {
  if (!userData.profile.shareWorkout) return; // Hentikan jika user tidak mau berbagi

  const groupId = process.env.WORKOUT_GROUP_ID; // Ambil ID grup dari .env
  if (!groupId) {
    console.warn('WORKOUT_GROUP_ID belum diatur di .env. Fitur share tidak akan berjalan.');
    return;
  }

  let text = `🏆 *Laporan Latihan dari ${userData.profile.name}* 🏆\n\n`;
  text += `Dia baru saja menyelesaikan latihan *${summary.type}*!\n\n`;
  text += `⏱️ Durasi: *${formatDuration(summary.details.duration)}*\n`;
  
  if (summary.details.targetDuration) {
    const percent = Math.round((summary.details.duration / summary.details.targetDuration) * 100);
    text += `🎯 Pencapaian: *${percent}%* dari target\n`;
  }

  text += `\nBeri dia semangat! 🔥`;

  await send(eventHandler, groupId, { text });
}
