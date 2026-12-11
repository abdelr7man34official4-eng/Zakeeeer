import { getFirebase } from "../firebase/init.js";
import { totals, MIN_SESSION } from "../utils/timer-logic.js";
import { isOfflineError, withTimeout } from "../utils/net.js";
import { makeLocalTimer, adoptServerTimer, changeLocalState, toRecord } from "../utils/offline-logic.js";
import { getLocalTimer, setLocalTimer, clearLocalTimer, getPending, addPending, removePending } from "../core/local-timer.js";

// الفرق بين ساعة السيرفر وساعة الجهاز. نحفظه على الجهاز لنستخدم آخر قيمة معروفة عند انقطاع الإنترنت.
const OFFSET_KEY = "zakker:clock-offset";
function loadOffset() {
  try { const n = Number(localStorage.getItem(OFFSET_KEY)); return Number.isFinite(n) && localStorage.getItem(OFFSET_KEY) !== null ? n : null; } catch { return null; }
}
let offset = loadOffset();
export const serverNow = () => Date.now() + (offset ?? 0);

const fail = (code) => Object.assign(new Error(code), { code });

async function context(uid) {
  const { db, fs } = await getFirebase();
  return {
    db, fs,
    active: fs.doc(db, "users", uid, "timer", "active"),
    clock: fs.doc(db, "users", uid, "timer", "clock"),
    session: (id) => fs.doc(db, "users", uid, "studySessions", id),
    newId: () => fs.doc(fs.collection(db, "users", uid, "studySessions")).id,
  };
}

/**
 * يقيس ساعة السيرفر. نطرح لحظة وصول الرد، فيكون التقدير أقل من الحقيقة قليلاً
 * ولا يتجاوزها أبداً، فلا ترفض القواعد الوقت المحسوب.
 */
export async function syncClock(uid) {
  const { fs, clock } = await context(uid);
  await fs.setDoc(clock, { at: fs.serverTimestamp() });
  const received = Date.now();
  const snap = await fs.getDocFromServer(clock);
  offset = snap.data().at.toMillis() - received;
  try { localStorage.setItem(OFFSET_KEY, String(offset)); } catch { /* التخزين غير متاح */ }
}

export async function watchSessions(uid, onChange, onError) {
  const { db, fs } = await getFirebase();
  // قياس الساعة يحتاج السيرفر؛ بدون إنترنت نستخدم آخر قياس محفوظ
  if (navigator.onLine) {
    try { await withTimeout(syncClock(uid), 10000); } catch (error) { if (!isOfflineError(error)) throw error; }
  }
  const data = {};
  const confirmed = {};
  const settled = (snap) => !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
  const emit = () => { if ("sessions" in data && "timer" in data) onChange({ ...data, confirmed: Boolean(confirmed.sessions) }); };
  const options = { includeMetadataChanges: true };
  const stops = [
    fs.onSnapshot(fs.collection(db, "users", uid, "studySessions"), options, (snap) => {
      if (!data.sessions && snap.metadata.fromCache && snap.empty && navigator.onLine) return;
      data.sessions = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      confirmed.sessions = settled(snap);
      emit();
    }, onError),
    fs.onSnapshot(fs.doc(db, "users", uid, "timer", "active"), options, (snap) => {
      if (data.timer === undefined && snap.metadata.fromCache && !snap.exists() && navigator.onLine) return;
      data.timer = snap.exists() ? snap.data({ serverTimestamps: "estimate" }) : null;
      confirmed.timer = settled(snap);
      emit();
    }, onError),
  ];
  return () => stops.forEach((stop) => stop());
}

/** إن رُفضت العملية فقد تكون ساعة الجهاز تغيرت: نعيد القياس ونحاول مرة واحدة */
async function withClock(uid, action) {
  try { return await action(); }
  catch (error) {
    if (error.code !== "permission-denied") throw error;
    await syncClock(uid);
    return action();
  }
}

/** المعاملة تضمن وجود جلسة جارية واحدة فقط مهما تعددت الأجهزة */
export async function startSession(uid, mission, id) {
  const { db, fs, active, newId } = await context(uid);
  const sessionId = id || newId();
  await fs.runTransaction(db, async (tx) => {
    if ((await tx.get(active)).exists()) throw fail("study/active-exists");
    const now = fs.serverTimestamp();
    tx.set(active, {
      sessionId, missionId: mission.id, missionTitle: mission.title, subjectId: mission.subjectId,
      state: "running", startedAt: now, segmentStartedAt: now, studySeconds: 0, breakSeconds: 0,
    });
  });
  // نحدّث قياس الساعة عند كل بداية: هو الأساس الذي يتحقق منه السيرفر لو انقطع الإنترنت وأنت تذاكر
  syncClock(uid).catch(() => {});
}

/** state: running | paused | break */
export async function changeState(uid, sessionId, state) {
  const { db, fs, active } = await context(uid);
  await withClock(uid, () => fs.runTransaction(db, async (tx) => {
    const timer = (await tx.get(active)).data();
    if (!timer || timer.sessionId !== sessionId) throw fail("study/gone");
    if (timer.state === state) return;
    const { study, rest } = totals(timer, serverNow());
    tx.update(active, { state, studySeconds: study, breakSeconds: rest, segmentStartedAt: fs.serverTimestamp() });
  }));
}

/** حفظ السجل وحذف المؤقت معاً، ومعرف الجلسة ثابت فلا تتكرر */
export async function endSession(uid, sessionId) {
  const { db, fs, active, session } = await context(uid);
  return withClock(uid, () => fs.runTransaction(db, async (tx) => {
    const timer = (await tx.get(active)).data();
    if (!timer || timer.sessionId !== sessionId) throw fail("study/gone");
    const { study, rest } = totals(timer, serverNow());
    if (study < MIN_SESSION) throw fail("study/too-short");
    const record = {
      missionId: timer.missionId, missionTitle: timer.missionTitle, subjectId: timer.subjectId,
      studySeconds: study, breakSeconds: rest, startedAt: timer.startedAt, endedAt: fs.serverTimestamp(),
    };
    tx.set(session(sessionId), record);
    tx.delete(active);
    return record;
  }));
}

export async function discardSession(uid, sessionId) {
  const { db, fs, active } = await context(uid);
  await fs.runTransaction(db, async (tx) => {
    const timer = (await tx.get(active)).data();
    if (timer?.sessionId === sessionId) tx.delete(active);
  });
}

// ===================== المذاكرة بدون إنترنت =====================
// المؤقت المحلي يُحفظ على الجهاز، وعند انتهاء الجلسة تُحفظ في قائمة انتظار وتُرفع أول ما يعود الإنترنت.

/** يبدأ جلسة: على السيرفر إن أمكن، وإلا محلياً على الجهاز */
export async function startAny(uid, mission) {
  const { newId } = await context(uid);
  const sessionId = newId();
  if (navigator.onLine) {
    try { await startSession(uid, mission, sessionId); return; }
    catch (error) { if (!isOfflineError(error)) throw error; }
  }
  setLocalTimer(uid, makeLocalTimer({ sessionId, mission, now: serverNow() }));
}

/** يغيّر حالة المؤقت (يعمل). لو انقطع الإنترنت نكمل العد محلياً من نفس النقطة */
export async function changeAny(uid, timer, state) {
  if (!timer.local) {
    if (navigator.onLine) {
      try { await changeState(uid, timer.sessionId, state); return; }
      catch (error) { if (!isOfflineError(error)) throw error; }
    }
    timer = adoptServerTimer(timer);
  }
  setLocalTimer(uid, changeLocalState(timer, state, serverNow()));
}

/** ينهي الجلسة ويحفظها. يرجع ملخصاً بنفس شكل endSession */
export async function endAny(uid, timer) {
  if (!timer.local) {
    if (navigator.onLine) {
      try { return await endSession(uid, timer.sessionId); }
      catch (error) { if (!isOfflineError(error)) throw error; }
    }
    timer = adoptServerTimer(timer);
  }
  const record = toRecord(timer, serverNow());
  addPending(uid, { sessionId: timer.sessionId, ...record });
  clearLocalTimer(uid);
  if (navigator.onLine) syncPending(uid).catch(() => {});
  return record;
}

export async function discardAny(uid, timer) {
  if (!timer.local) {
    if (navigator.onLine) {
      try { await discardSession(uid, timer.sessionId); return; }
      catch (error) { if (!isOfflineError(error)) throw error; }
    }
  }
  clearLocalTimer(uid);
  // قد يكون للجلسة مؤقت على السيرفر، فنحذفه عند أول اتصال
  addPending(uid, { sessionId: timer.sessionId, discard: true });
  if (navigator.onLine) syncPending(uid).catch(() => {});
}

let syncing = false;

/**
 * يرفع الجلسات المنتهية بدون إنترنت. يرجع {sent, left, denied}.
 * denied = رفض السيرفر (غالباً لأن قواعد Firestore الجديدة لم تُنشر بعد)، وتبقى الجلسة محفوظة على جهازك.
 */
export async function syncPending(uid) {
  const result = { sent: 0, left: 0, denied: false };
  if (syncing || !navigator.onLine) { result.left = getPending(uid).length; return result; }
  syncing = true;
  try {
    const { db, fs, active, session } = await context(uid);
    for (const entry of getPending(uid)) {
      try {
        const current = await withTimeout(fs.getDoc(active), 12000);
        const mine = current.exists() && current.data().sessionId === entry.sessionId;
        if (entry.discard) {
          if (mine) await withTimeout(fs.deleteDoc(active), 12000);
          removePending(uid, entry.sessionId);
          continue;
        }
        const done = await withTimeout(fs.getDoc(session(entry.sessionId)), 12000);
        if (!done.exists()) {
          const batch = fs.writeBatch(db);
          batch.set(session(entry.sessionId), {
            missionId: entry.missionId, missionTitle: entry.missionTitle, subjectId: entry.subjectId,
            studySeconds: entry.studySeconds, breakSeconds: entry.breakSeconds,
            startedAt: fs.Timestamp.fromMillis(entry.startedAt), endedAt: fs.serverTimestamp(), offline: true,
          });
          if (mine) batch.delete(active);
          await withTimeout(batch.commit(), 20000);
        } else if (mine) await withTimeout(fs.deleteDoc(active), 12000);
        removePending(uid, entry.sessionId);
        result.sent++;
      } catch (error) {
        console.error(error);
        if (error?.code === "permission-denied") result.denied = true;
        if (isOfflineError(error)) break; // الاتصال ضعيف: نحاول لاحقاً
      }
    }
  } finally { syncing = false; }
  result.left = getPending(uid).length;
  return result;
}
