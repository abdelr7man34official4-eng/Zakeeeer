import { getFirebase } from "../firebase/init.js";

const est = { serverTimestamps: "estimate" };

export async function watchChallenges(uid, onChange, onError) {
  const { db, fs } = await getFirebase();
  return fs.onSnapshot(fs.query(fs.collection(db, "challenges"), fs.where("participants", "array-contains", uid)), {},
    (snap) => onChange({ challenges: snap.docs.map((d) => ({ id: d.id, ...d.data(est) })) }), onError);
}

export async function createChallenge(uid, { title, period, friends }) {
  const { db, fs } = await getFirebase();
  const ref = fs.doc(fs.collection(db, "challenges"));
  await fs.setDoc(ref, { title, creatorId: uid, period, participants: [uid, ...friends], members: [uid], createdAt: fs.serverTimestamp() });
  return ref.id;
}

/** معاملة: القبول والرفض يغيران قوائم المشاركين فقط */
async function change(id, make) {
  const { db, fs } = await getFirebase();
  const ref = fs.doc(db, "challenges", id);
  await fs.runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw Object.assign(new Error("gone"), { code: "not-found" });
    const patch = make(snap.data());
    if (patch) tx.update(ref, patch);
  });
}
export const acceptChallenge = (uid, id) => change(id, (c) => (c.members.includes(uid) ? null : { members: [...c.members, uid] }));
export const leaveChallenge = (uid, id) => change(id, (c) => ({ participants: c.participants.filter((u) => u !== uid), members: c.members.filter((u) => u !== uid) }));

export async function deleteChallenge(id) {
  const { db, fs } = await getFirebase();
  await fs.deleteDoc(fs.doc(db, "challenges", id));
}
