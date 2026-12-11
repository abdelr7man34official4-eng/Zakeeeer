// تخزين محلي (localStorage) للمؤقت الذي يعمل بدون إنترنت وللجلسات المنتهية التي تنتظر الرفع.
// المفاتيح مرتبطة بمعرف المستخدم حتى لا تختلط حسابات نفس الجهاز.
const key = (uid, name) => `zakker:${name}:${uid}`;

function read(k, fallback) {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
}
function write(k, value) {
  try {
    if (value == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(value));
    return true;
  } catch { return false; }
}
const notify = () => window.dispatchEvent(new Event("zakker:offline"));

export const getLocalTimer = (uid) => read(key(uid, "timer"), null);
export function setLocalTimer(uid, timer) {
  const ok = write(key(uid, "timer"), timer);
  notify();
  if (!ok) throw Object.assign(new Error("storage"), { code: "study/storage" });
}
export function clearLocalTimer(uid) { write(key(uid, "timer"), null); notify(); }

/** جلسات منتهية بانتظار الرفع. العنصر إما سجل جلسة أو {sessionId, discard:true} لحذف مؤقت السيرفر فقط */
export const getPending = (uid) => read(key(uid, "pending"), []);
export function addPending(uid, entry) {
  const list = getPending(uid).filter((e) => e.sessionId !== entry.sessionId);
  const ok = write(key(uid, "pending"), [...list, entry]);
  notify();
  if (!ok) throw Object.assign(new Error("storage"), { code: "study/storage" });
}
export function removePending(uid, sessionId) {
  write(key(uid, "pending"), getPending(uid).filter((e) => e.sessionId !== sessionId));
  notify();
}
export const isPending = (uid, sessionId) => getPending(uid).some((e) => e.sessionId === sessionId);
export const pendingSessions = (uid) => getPending(uid).filter((e) => !e.discard);
