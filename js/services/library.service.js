import { getFirebase } from "../firebase/init.js";
import { DEFAULT_LOOK } from "../utils/library-logic.js";

export async function watchLibrary(uid, onChange, onError) {
  const { db, fs } = await getFirebase();
  const data = {};
  const emit = () => { if (data.books && data.look) onChange({ books: data.books, look: data.look, confirmed: data.confirmed }); };
  const options = { includeMetadataChanges: true };
  const stops = [
    fs.onSnapshot(fs.collection(db, "libraries", uid, "books"), options, (snap) => {
      if (!data.books && snap.metadata.fromCache && snap.empty && navigator.onLine) return;
      data.books = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      data.confirmed = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
      emit();
    }, onError),
    fs.onSnapshot(fs.doc(db, "libraries", uid), options, (snap) => {
      if (!data.look && snap.metadata.fromCache && !snap.exists() && navigator.onLine) return;
      data.look = snap.exists() ? snap.data({ serverTimestamps: "estimate" }) : DEFAULT_LOOK;
      emit();
    }, onError),
  ];
  return () => stops.forEach((stop) => stop());
}

/** معرف الكتاب هو معرف المهمة، فلا يمكن أن يتكرر كتاب لنفس المحاضرة */
export async function applyBookChanges(uid, changes) {
  const { db, fs } = await getFirebase();
  const ref = (id) => fs.doc(db, "libraries", uid, "books", id);
  // دفعات صغيرة لأن قواعد Firestore تحدد عدد المستندات التي تفحصها في الدفعة
  for (let i = 0; i < changes.length; i += 10) {
    const batch = fs.writeBatch(db);
    for (const change of changes.slice(i, i + 10)) {
      if (change.data) batch.set(ref(change.id), change.data);
      else batch.delete(ref(change.id));
    }
    await batch.commit();
  }
}

export async function saveLook(uid, { wood, wall, decor }) {
  const { db, fs } = await getFirebase();
  await fs.setDoc(fs.doc(db, "libraries", uid), { wood, wall, decor, updatedAt: fs.serverTimestamp() });
}
