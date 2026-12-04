import { getFirebase } from "../firebase/init.js";

export const DEFAULT_SETTINGS = Object.freeze({ theme: "system", reduceMotion: false, dailyGoalMinutes: 60 });
export const AVATARS = ["sage", "ocean", "sand", "rose", "plum", "ink"];

function safeName(name, email) {
  const n = (name || "").trim() || (email || "").split("@")[0];
  return n.length >= 2 ? n.slice(0, 40) : "طالب ذاكر";
}

/** ينشئ مستندي المستخدم إن لم يوجدا. المعاملة تمنع الإنشاء المكرر. */
export async function ensureUserDocs(user, preferredName) {
  const { db, fs } = await getFirebase();
  const userRef = fs.doc(db, "users", user.uid);
  const profileRef = fs.doc(db, "profiles", user.uid);
  await fs.runTransaction(db, async (tx) => {
    const [u, p] = [await tx.get(userRef), await tx.get(profileRef)];
    const now = fs.serverTimestamp();
    if (!u.exists()) {
      tx.set(userRef, { email: user.email, settings: { ...DEFAULT_SETTINGS }, createdAt: now, updatedAt: now });
    }
    if (!p.exists()) {
      const displayName = safeName(preferredName || user.displayName, user.email);
      tx.set(profileRef, {
        displayName, nameLower: displayName.toLowerCase(), university: "", major: "", bio: "",
        avatar: "sage", createdAt: now, updatedAt: now,
      });
    }
  });
}

export async function loadUserData(uid) {
  const { db, fs } = await getFirebase();
  const [u, p] = await Promise.all([fs.getDoc(fs.doc(db, "users", uid)), fs.getDoc(fs.doc(db, "profiles", uid))]);
  return { settings: { ...DEFAULT_SETTINGS, ...u.data()?.settings }, profile: p.data() };
}

export async function saveProfile(uid, data) {
  const { db, fs } = await getFirebase();
  await fs.updateDoc(fs.doc(db, "profiles", uid), {
    ...data, nameLower: data.displayName.toLowerCase(), updatedAt: fs.serverTimestamp(),
  });
}

export async function saveSettings(uid, settings) {
  const { db, fs } = await getFirebase();
  await fs.updateDoc(fs.doc(db, "users", uid), { settings, updatedAt: fs.serverTimestamp() });
}
