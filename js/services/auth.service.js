import { getFirebase } from "../firebase/init.js";

// الاسم المكتوب في نموذج التسجيل، لأن حدث تغيّر الحالة يسبق حفظ الاسم
let pendingName = "";
export const takePendingName = () => pendingName;

export async function watchAuth(callback) {
  const { auth, authMod } = await getFirebase();
  return authMod.onAuthStateChanged(auth, callback);
}

export async function register(name, email, password) {
  const { auth, authMod } = await getFirebase();
  pendingName = name;
  try {
    const { user } = await authMod.createUserWithEmailAndPassword(auth, email, password);
    await authMod.updateProfile(user, { displayName: name });
  } catch (error) {
    pendingName = "";
    throw error;
  }
}

// تهدئة محاولات الدخول الخاطئة من نفس الجهاز (طبقة إضافية فوق حماية Firebase من التخمين)
const FAILS = "zakker:login-fails";
function readFails() { try { return JSON.parse(localStorage.getItem(FAILS)) || { n: 0, until: 0 }; } catch { return { n: 0, until: 0 }; } }
function writeFails(v) { try { v ? localStorage.setItem(FAILS, JSON.stringify(v)) : localStorage.removeItem(FAILS); } catch { /* غير متاح */ } }

export async function login(email, password) {
  const fails = readFails();
  if (fails.until > Date.now()) throw Object.assign(new Error("throttled"), { code: "auth/too-many-requests" });
  const { auth, authMod } = await getFirebase();
  pendingName = "";
  try {
    await authMod.signInWithEmailAndPassword(auth, email, password);
    writeFails(null);
  } catch (error) {
    if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-login-credentials"].includes(error?.code)) {
      const n = fails.n + 1;
      // بعد 5 محاولات خاطئة: انتظار 30 ثانية يتضاعف حتى 5 دقائق
      writeFails({ n, until: n >= 5 ? Date.now() + Math.min(300000, 30000 * 2 ** (n - 5)) : 0 });
    }
    throw error;
  }
}

export async function logout() {
  const { auth, authMod } = await getFirebase();
  pendingName = "";
  await authMod.signOut(auth);
}

export async function resetPassword(email) {
  const { auth, authMod } = await getFirebase();
  await authMod.sendPasswordResetEmail(auth, email);
}
