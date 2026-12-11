import { getFirebase } from "../firebase/init.js";

/** متابعة حية للمهام والمواد. ترجع دالة لإيقاف المتابعة. */
export async function watchStudyData(uid, onChange, onError) {
  const { db, fs } = await getFirebase();
  const data = {};
  const pending = {};
  const confirmed = {};
  const stops = ["missions", "subjects"].map((name) =>
    fs.onSnapshot(fs.collection(db, "users", uid, name), { includeMetadataChanges: true }, (snap) => {
      // نتجاهل أول نتيجة فارغة من الذاكرة قبل وصول رد السيرفر
      if (!data[name] && snap.metadata.fromCache && snap.empty && !snap.metadata.hasPendingWrites && navigator.onLine) return;
      data[name] = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      pending[name] = snap.metadata.hasPendingWrites;
      confirmed[name] = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
      if (data.missions && data.subjects) {
        onChange({ ...data, syncing: pending.missions || pending.subjects, confirmed: confirmed.missions && confirmed.subjects });
      }
    }, onError));
  return () => stops.forEach((stop) => stop());
}

async function context(uid, name) {
  const { db, fs } = await getFirebase();
  return { db, fs, col: fs.collection(db, "users", uid, name), ref: (id) => fs.doc(db, "users", uid, name, id) };
}

export async function addSubject(uid, { name, color }) {
  const { fs, col } = await context(uid, "subjects");
  const ref = fs.doc(col);
  const now = fs.serverTimestamp();
  // لا ننتظر رد السيرفر: المعرف جاهز فوراً، والكتابة تتم بالترتيب
  const saved = fs.setDoc(ref, { name, color, createdAt: now, updatedAt: now });
  return { id: ref.id, saved };
}

export async function updateSubject(uid, id, data) {
  const { fs, ref } = await context(uid, "subjects");
  await fs.updateDoc(ref(id), { ...data, updatedAt: fs.serverTimestamp() });
}

/** علامة "خلّصت مذاكرة المادة" على ورقة المواد */
export async function setSubjectDone(uid, id, done) {
  const { fs, ref } = await context(uid, "subjects");
  await fs.updateDoc(ref(id), { done: Boolean(done), updatedAt: fs.serverTimestamp() });
}

export async function deleteSubject(uid, id) {
  const { fs, ref } = await context(uid, "subjects");
  await fs.deleteDoc(ref(id));
}

export async function addMission(uid, data) {
  const { fs, col } = await context(uid, "missions");
  const now = fs.serverTimestamp();
  await fs.setDoc(fs.doc(col), { ...data, status: "pending", completedAt: null, createdAt: now, updatedAt: now });
}

export async function updateMission(uid, id, data) {
  const { fs, ref } = await context(uid, "missions");
  await fs.updateDoc(ref(id), { ...data, updatedAt: fs.serverTimestamp() });
}

export async function setMissionDone(uid, id, done) {
  const { fs, ref } = await context(uid, "missions");
  await fs.updateDoc(ref(id), {
    status: done ? "done" : "pending",
    completedAt: done ? fs.serverTimestamp() : null,
    updatedAt: fs.serverTimestamp(),
  });
}

export async function deleteMission(uid, id) {
  const { fs, ref } = await context(uid, "missions");
  await fs.deleteDoc(ref(id));
}
