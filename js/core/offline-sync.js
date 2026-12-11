// يرفع جلسات المذاكرة التي انتهت بدون إنترنت، في أي صفحة: عند الدخول، وعند عودة الإنترنت، وكل دقيقة تقريباً.
import { syncPending } from "../services/study.service.js";
import { getPending } from "./local-timer.js";
import { toast } from "../ui/toast.js";

let stop = null;

export function stopOfflineSync() { stop?.(); stop = null; }

export function startOfflineSync(uid) {
  stopOfflineSync();
  let warned = false;
  let live = true;

  async function run() {
    if (!live || !navigator.onLine || !getPending(uid).length) return;
    try {
      const { sent, denied } = await syncPending(uid);
      if (!live) return;
      if (sent) toast(sent === 1 ? "✅ اتسجلت جلسة المذاكرة اللي ذاكرتها بدون نت." : `✅ اتسجلت ${sent} جلسات ذاكرتها بدون نت.`);
      if (denied && !warned) {
        warned = true;
        toast("جلستك محفوظة على جهازك لكن السيرفر رفضها. انشر ملف firestore.rules الجديد من Firebase Console.", "error");
      }
    } catch (error) { console.error(error); }
  }

  const timer = setInterval(run, 60000);
  window.addEventListener("online", run);
  run();
  stop = () => { live = false; clearInterval(timer); window.removeEventListener("online", run); };
}
