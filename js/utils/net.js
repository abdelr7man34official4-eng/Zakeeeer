// أدوات الشبكة: تمييز أخطاء "لا يوجد اتصال" ومهلة زمنية حتى لا تعلّق الواجهة أثناء ضعف الإنترنت.
const OFFLINE_CODES = new Set(["unavailable", "deadline-exceeded", "auth/network-request-failed", "app/timeout"]);

export function isOfflineError(error) {
  if (!navigator.onLine) return true;
  return OFFLINE_CODES.has(error?.code) || /offline|network|timed? ?out/i.test(String(error?.message || ""));
}

/** يرفض بعد ms مللي ثانية. العملية الأصلية تكمل في الخلفية ولا تُلغى. */
export function withTimeout(promise, ms = 10000) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("timeout"), { code: "app/timeout" })), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
