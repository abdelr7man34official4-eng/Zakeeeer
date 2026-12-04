import { getFirebase } from "../firebase/init.js";
import { isValidPhoto } from "../utils/photo-logic.js";
import { generateCode } from "../utils/room-logic.js";

const fail = (code) => Object.assign(new Error(code), { code });
const est = { serverTimestamps: "estimate" };

async function paths(code, uid) {
  const { db, fs } = await getFirebase();
  return {
    db, fs,
    room: fs.doc(db, "studyRooms", code),
    member: (id = uid) => fs.doc(db, "studyRooms", code, "members", id),
    mine: uid && fs.doc(db, "users", uid, "myRooms", code),
  };
}

/** معاملة واحدة: الغرفة والمضيف وقائمة غرفي معاً. الكود هو معرف المستند فلا يتكرر. */
/** بيانات العضو في الغرفة. الصورة تُنسخ من الملف إن وُجدت وصحّت */
const memberData = (profile, now) => ({
  displayName: profile.displayName, avatar: profile.avatar, status: "studying", joinedAt: now,
  ...(isValidPhoto(profile.photo) ? { photo: profile.photo } : {}),
});

export async function createRoom(uid, profile, { name, durationMinutes, maxMembers }) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode();
    const { db, fs, room, member, mine } = await paths(code, uid);
    try {
      await fs.runTransaction(db, async (tx) => {
        if ((await tx.get(room)).exists()) throw fail("room/code-taken");
        const now = fs.serverTimestamp();
        tx.set(room, { name, ownerId: uid, ownerName: profile.displayName, durationMinutes, maxMembers, memberCount: 1, status: "waiting", startedAt: null, endedAt: null, createdAt: now });
        tx.set(member(), memberData(profile, now));
        tx.set(mine, { name, createdAt: now });
      });
      return code;
    } catch (error) {
      if (error.code !== "room/code-taken") throw error;
    }
  }
  throw fail("room/code-taken");
}

export async function checkRoom(uid, code) {
  const { fs, room, member } = await paths(code, uid);
  const [r, m] = await Promise.all([fs.getDoc(room), fs.getDoc(member())]);
  return { room: r.exists() ? r.data() : null, isMember: m.exists() };
}

/** المعاملة تحفظ العدد الأقصى حتى لو انضم عدة أشخاص معاً */
export async function joinRoom(uid, profile, code) {
  const { db, fs, room, member, mine } = await paths(code, uid);
  await fs.runTransaction(db, async (tx) => {
    const r = await tx.get(room);
    if (!r.exists()) throw fail("room/not-found");
    const [m, listed] = [await tx.get(member()), await tx.get(mine)];
    const data = r.data();
    const now = fs.serverTimestamp();
    if (!m.exists()) {
      if (data.status === "ended") throw fail("room/ended");
      if (data.memberCount >= data.maxMembers) throw fail("room/full");
      tx.set(member(), memberData(profile, now));
      tx.update(room, { memberCount: data.memberCount + 1 });
    }
    if (!listed.exists()) tx.set(mine, { name: data.name, createdAt: now });
  });
}

/** المضيف لا يغادر غرفة جارية: ينهيها أولاً */
export async function leaveRoom(uid, code) {
  const { db, fs, room, member, mine } = await paths(code, uid);
  await fs.runTransaction(db, async (tx) => {
    const r = await tx.get(room);
    const m = await tx.get(member());
    const listed = await tx.get(mine);
    const data = r.exists() ? r.data() : null;
    if (data && m.exists()) {
      if (data.ownerId === uid) {
        if (data.status !== "ended") throw fail("room/owner-active");
      } else {
        tx.delete(member());
        tx.update(room, { memberCount: Math.max(data.memberCount - 1, 0) });
      }
    }
    if (listed.exists()) tx.delete(mine);
  });
}

export async function watchRoom(code, { onRoom, onMembers, onMessages, onError }) {
  const { db, fs } = await getFirebase();
  const opts = {};
  const list = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data(est) }));
  const stops = [
    fs.onSnapshot(fs.doc(db, "studyRooms", code), opts, (s) => onRoom(s.exists() ? s.data(est) : null), onError),
    fs.onSnapshot(fs.collection(db, "studyRooms", code, "members"), opts, (s) => onMembers(list(s)), onError),
    fs.onSnapshot(fs.query(fs.collection(db, "studyRooms", code, "messages"), fs.orderBy("createdAt"), fs.limitToLast(60)), opts, (s) => onMessages(list(s)), onError),
  ];
  return () => stops.forEach((stop) => stop());
}

export async function watchMyRooms(uid, onChange, onError) {
  const { db, fs } = await getFirebase();
  return fs.onSnapshot(fs.collection(db, "users", uid, "myRooms"), {}, (s) => onChange(s.docs.map((d) => ({ id: d.id, ...d.data(est) }))), onError);
}

export async function startRoom(code) {
  const { fs, room } = await paths(code);
  await fs.updateDoc(room, { status: "running", startedAt: fs.serverTimestamp() });
}

export async function endRoom(code) {
  const { fs, room } = await paths(code);
  await fs.updateDoc(room, { status: "ended", endedAt: fs.serverTimestamp() });
}

export async function setMemberStatus(uid, code, status) {
  const { fs, member } = await paths(code, uid);
  await fs.updateDoc(member(), { status });
}

export async function sendMessage(uid, code, name, text) {
  const { db, fs } = await paths(code, uid);
  const col = fs.collection(db, "studyRooms", code, "messages");
  await fs.setDoc(fs.doc(col), { uid, name, text, createdAt: fs.serverTimestamp() });
}
