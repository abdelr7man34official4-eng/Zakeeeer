// المخطط وقوائم المهام: مستند واحد لكل سنة (planner/2027) ومستند للقوائم (planner/todos).
// الكتابة دائماً setDoc بدمج (merge) فيُحفظ فقط ما تغيّر، وتعمل بدون إنترنت وتُرفع لاحقاً.
import { getFirebase } from "../firebase/init.js";
import { buildPatch, REMOVE } from "../utils/planner-logic.js";

export const TODOS_DOC = "todos";

function withDeletes(node, deleteField) {
  if (node === REMOVE) return deleteField();
  if (node && typeof node === "object" && !Array.isArray(node)) {
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, withDeletes(v, deleteField)]));
  }
  return node;
}

export async function watchPlannerDoc(uid, docId, emit, fail) {
  const { db, fs } = await getFirebase();
  return fs.onSnapshot(fs.doc(db, "users", uid, "planner", docId), { includeMetadataChanges: true }, (snap) => {
    // أول لقطة فارغة من الذاكرة المحلية لا تعني أن مستندك فارغ: ننتظر السيرفر طالما أنت متصل
    if (!snap.exists() && snap.metadata.fromCache && navigator.onLine) return;
    emit({ doc: snap.data() ?? {}, syncing: snap.metadata.hasPendingWrites });
  }, fail);
}

/** ops: [{path:[...], value}] أو [{path:[...], remove:true}] */
export async function savePlanner(uid, docId, ops) {
  const { db, fs } = await getFirebase();
  const patch = withDeletes(buildPatch(ops), fs.deleteField);
  return fs.setDoc(fs.doc(db, "users", uid, "planner", docId), patch, { merge: true });
}
