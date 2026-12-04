import { getFirebase } from "../firebase/init.js";
import { pairId, requestId, scoreId } from "../utils/social-logic.js";

const fail = (code) => Object.assign(new Error(code), { code });
const est = { serverTimestamps: "estimate" };
const list = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data(est) }));

// ذاكرة قصيرة للملفات حتى لا نعيد قراءتها في كل رسم
const cache = new Map();
const TTL = 60000;
export const clearProfileCache = () => cache.clear();

/** يرجع Map من المعرف إلى الملف العام (أو null إن لم يوجد) */
export async function loadProfiles(uids) {
  const { db, fs } = await getFirebase();
  const out = new Map();
  await Promise.all([...new Set(uids)].map(async (uid) => {
    const hit = cache.get(uid);
    if (hit && Date.now() - hit.at < TTL) { out.set(uid, hit.data); return; }
    const snap = await fs.getDoc(fs.doc(db, "profiles", uid));
    const data = snap.exists() ? snap.data() : null;
    cache.set(uid, { at: Date.now(), data });
    out.set(uid, data);
  }));
  return out;
}

/** بحث بداية الاسم فقط (الاسم يُحفظ بحروف صغيرة في nameLower) */
export async function searchProfiles(term, myUid) {
  const { db, fs } = await getFirebase();
  const q = fs.query(fs.collection(db, "profiles"), fs.where("nameLower", ">=", term), fs.where("nameLower", "<=", `${term}`), fs.limit(20));
  const snap = await fs.getDocs(q);
  return snap.docs.filter((d) => d.id !== myUid).map((d) => ({ id: d.id, ...d.data() }));
}

/** الأصدقاء والطلبات الواردة والصادرة، محدّثة لحظياً */
export async function watchFriends(uid, onChange, onError) {
  const { db, fs } = await getFirebase();
  const data = {};
  const emit = () => {
    if (data.friendships && data.incoming && data.outgoing) {
      const friends = data.friendships.map((f) => ({ uid: f.users.find((u) => u !== uid), since: f.createdAt })).filter((f) => f.uid);
      onChange({ friends, incoming: data.incoming.map((r) => ({ id: r.id, uid: r.from, at: r.createdAt })), outgoing: data.outgoing.map((r) => ({ id: r.id, uid: r.to, at: r.createdAt })) });
    }
  };
  const watch = (name, q) => fs.onSnapshot(q, {}, (snap) => { data[name] = list(snap); emit(); }, onError);
  const stops = [
    watch("friendships", fs.query(fs.collection(db, "friendships"), fs.where("users", "array-contains", uid))),
    watch("incoming", fs.query(fs.collection(db, "friendRequests"), fs.where("to", "==", uid))),
    watch("outgoing", fs.query(fs.collection(db, "friendRequests"), fs.where("from", "==", uid))),
  ];
  return () => stops.forEach((stop) => stop());
}

export async function sendRequest(uid, toUid) {
  if (uid === toUid) throw fail("friend/self");
  const { db, fs } = await getFirebase();
  await fs.setDoc(fs.doc(db, "friendRequests", requestId(uid, toUid)), { from: uid, to: toUid, createdAt: fs.serverTimestamp() });
}

/** القبول دفعة واحدة: ينشئ الصداقة ويحذف الطلب معاً */
export async function acceptRequest(uid, fromUid) {
  const { db, fs } = await getFirebase();
  const request = fs.doc(db, "friendRequests", requestId(fromUid, uid));
  const batch = fs.writeBatch(db);
  batch.set(fs.doc(db, "friendships", pairId(uid, fromUid)), { users: [uid, fromUid].sort(), createdAt: fs.serverTimestamp() });
  batch.delete(request);
  await batch.commit();
}

export async function deleteRequest(id) {
  const { db, fs } = await getFirebase();
  await fs.deleteDoc(fs.doc(db, "friendRequests", id));
}

export async function removeFriend(uid, otherUid) {
  const { db, fs } = await getFirebase();
  await fs.deleteDoc(fs.doc(db, "friendships", pairId(uid, otherUid)));
}

/** ما يراه الصديق: ملخص التقدم والمكتبة والأوسمة. القواعد تسمح للأصدقاء فقط. */
export async function loadFriendView(friendUid) {
  const { db, fs } = await getFirebase();
  const read = async (ref) => { const s = await fs.getDoc(ref); return s.exists() ? s.data(est) : null; };
  const [profile, summary, look, books, achievements] = await Promise.all([
    read(fs.doc(db, "profiles", friendUid)),
    read(fs.doc(db, "users", friendUid, "progress", "summary")),
    read(fs.doc(db, "libraries", friendUid)),
    fs.getDocs(fs.collection(db, "libraries", friendUid, "books")),
    fs.getDocs(fs.collection(db, "users", friendUid, "achievements")),
  ]);
  return { profile, summary, look, books: list(books), achievements: list(achievements) };
}

/** نقاط عدة أشخاص في فترة واحدة. من لا مستند له يعتبر صفراً. */
export async function loadScores(uids, period) {
  const { db, fs } = await getFirebase();
  const out = new Map();
  await Promise.all([...new Set(uids)].map(async (uid) => {
    const snap = await fs.getDoc(fs.doc(db, "scores", scoreId(period, uid)));
    out.set(uid, snap.exists() ? { points: snap.data().points, missions: snap.data().missions } : { points: 0, missions: 0 });
  }));
  return out;
}
