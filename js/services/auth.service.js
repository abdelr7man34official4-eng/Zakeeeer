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

export async function login(email, password) {
  const { auth, authMod } = await getFirebase();
  pendingName = "";
  await authMod.signInWithEmailAndPassword(auth, email, password);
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
