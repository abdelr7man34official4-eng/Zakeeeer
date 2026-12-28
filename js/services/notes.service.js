// مذكرات الذكاء الاصطناعي في Firestore: users/{uid}/notes/{id}
import { getFirebase } from "../firebase/init.js";

export async function watchNotes(uid, emit, fail) {
  const { db, fs } = await getFirebase();
  const q = fs.query(fs.collection(db, "users", uid, "notes"), fs.orderBy("createdAt", "desc"), fs.limit(100));
  return fs.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
    if (snap.empty && snap.metadata.fromCache && navigator.onLine) return;
    emit({ notes: snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })) });
  }, fail);
}

/** يحفظ مذكرة جديدة ويرجع معرّفها */
export async function saveNote(uid, { title, md }) {
  const { db, fs } = await getFirebase();
  const ref = fs.doc(fs.collection(db, "users", uid, "notes"));
  await fs.setDoc(ref, { title: title.slice(0, 120), md: md.slice(0, 120000), createdAt: fs.serverTimestamp() });
  return ref.id;
}

/** يحفظ بنك الأسئلة مع المذكرة (JSON). الحد 150 ألف حرف، فنحتفظ بأحدث الأسئلة لو زاد */
export async function saveQuiz(uid, id, questions) {
  const { db, fs } = await getFirebase();
  let list = questions;
  let json = JSON.stringify(list);
  while (json.length > 150000 && list.length > 1) { list = list.slice(Math.ceil(list.length * 0.1)); json = JSON.stringify(list); }
  await fs.updateDoc(fs.doc(db, "users", uid, "notes", id), { quiz: json, updatedAt: fs.serverTimestamp() });
  return list;
}

export async function deleteNote(uid, id) {
  const { db, fs } = await getFirebase();
  await fs.deleteDoc(fs.doc(db, "users", uid, "notes", id));
}

export function parseQuiz(note) {
  try { const v = JSON.parse(note?.quiz ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
