import { getFirebase } from "../firebase/init.js";
import { isOfflineError, withTimeout } from "../utils/net.js";

export const DEFAULT_SETTINGS = Object.freeze({ theme: "system", reduceMotion: false, dailyGoalMinutes: 60 });
export const AVATARS = ["sage", "ocean", "sand", "rose", "plum", "ink"];

function safeName(name, email) {
  const n = (name || "").trim() || (email || "").split("@")[0];
  return n.length >= 2 ? n.slice(0, 40) : "طالب ذاكر";
}

/** ينشئ مستندي المستخدم إن لم يوجدا. المعاملة تمنع الإنشاء المكرر. */
export async function ensureUserDocs(user, preferredName) {
  // بدون إنترنت لا نستطيع الإنشاء (يحتاج السيرفر)؛ المستندان موجودان أصلاً من أول دخول
  if (!navigator.onLine) return;
  const { db, fs } = await getFirebase();
  const userRef = fs.doc(db, "users", user.uid);
  const profileRef = fs.doc(db, "profiles", user.uid);
  try {
    await withTimeout(fs.runTransaction(db, async (tx) => {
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
    }), 12000);
  } catch (error) {
    // ضعف الشبكة: نكمل بالنسخة المحفوظة بدل أن نمنعك من فتح التطبيق
    if (!isOfflineError(error) || !readSaved(user.uid)) throw error;
  }
}

// نسخة من الإعدادات والملف الشخصي على الجهاز، تُستخدم فقط إذا تعذّر الوصول للسيرفر والذاكرة المحلية
const savedKey = (uid) => `zakker:user:${uid}`;
function readSaved(uid) {
  try { return JSON.parse(localStorage.getItem(savedKey(uid))); } catch { return null; }
}
function save(uid, data) {
  try { localStorage.setItem(savedKey(uid), JSON.stringify(data)); } catch { /* التخزين غير متاح */ }
}

export async function loadUserData(uid) {
  try {
    const { db, fs } = await getFirebase();
    const both = Promise.all([fs.getDoc(fs.doc(db, "users", uid)), fs.getDoc(fs.doc(db, "profiles", uid))]);
    // مع وجود نسخة محفوظة لا ننتظر الشبكة الضعيفة طويلاً
    const [u, p] = await (readSaved(uid) ? withTimeout(both, 8000) : both);
    if (!p.exists()) throw Object.assign(new Error("profile missing"), { code: "unavailable" });
    const data = { settings: { ...DEFAULT_SETTINGS, ...u.data()?.settings }, profile: p.data() };
    save(uid, data);
    return data;
  } catch (error) {
    const saved = readSaved(uid);
    if (saved?.profile && isOfflineError(error)) return { settings: { ...DEFAULT_SETTINGS, ...saved.settings }, profile: saved.profile };
    throw error;
  }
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
