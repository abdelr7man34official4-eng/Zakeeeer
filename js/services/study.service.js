import { getFirebase } from "../firebase/init.js";
import { totals, MIN_SESSION } from "../utils/timer-logic.js";

let offset = null; // الفرق بين ساعة السيرفر وساعة الجهاز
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
}

export async function watchSessions(uid, onChange, onError) {
  const { db, fs } = await getFirebase();
  await syncClock(uid);
  const data = {};
  const confirmed = {};
  const settled = (snap) => !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
  const emit = () => { if ("sessions" in data && "timer" in data) onChange({ ...data, confirmed: Boolean(confirmed.sessions) }); };
  const options = { includeMetadataChanges: true };
  const stops = [
    fs.onSnapshot(fs.collection(db, "users", uid, "studySessions"), options, (snap) => {
      if (!data.sessions && snap.metadata.fromCache && snap.empty) return;
      data.sessions = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      confirmed.sessions = settled(snap);
      emit();
    }, onError),
    fs.onSnapshot(fs.doc(db, "users", uid, "timer", "active"), options, (snap) => {
      if (data.timer === undefined && snap.metadata.fromCache && !snap.exists()) return;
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
export async function startSession(uid, mission) {
  const { db, fs, active, newId } = await context(uid);
  const sessionId = newId();
  await fs.runTransaction(db, async (tx) => {
    if ((await tx.get(active)).exists()) throw fail("study/active-exists");
    const now = fs.serverTimestamp();
    tx.set(active, {
      sessionId, missionId: mission.id, missionTitle: mission.title, subjectId: mission.subjectId,
      state: "running", startedAt: now, segmentStartedAt: now, studySeconds: 0, breakSeconds: 0,
    });
  });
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
