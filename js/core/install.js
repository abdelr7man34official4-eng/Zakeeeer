// يلتقط حدث "تثبيت التطبيق" مبكراً (المتصفح يطلقه قبل فتح صفحة التنزيل) ويحتفظ به.
let deferred = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

window.addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); deferred = event; emit(); });
window.addEventListener("appinstalled", () => { deferred = null; emit(); });

export const canPromptInstall = () => Boolean(deferred);
export const isInstalled = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const onInstallChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** يعرض نافذة التثبيت. يرجع "accepted" أو "dismissed" أو "unavailable" */
export async function promptInstall() {
  if (!deferred) return "unavailable";
  const event = deferred;
  deferred = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  emit();
  return outcome;
}

export function platform() {
  const ua = navigator.userAgent || "";
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|Snapchat|TikTok/i.test(ua);
  return { ios, android, inApp };
}
