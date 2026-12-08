// نقطة حمراء تنبّه بوجود طلبات صداقة واردة. متابعة واحدة تبدأ بعد تسجيل الدخول وتتوقف عند الخروج.
import { watchFriendsData } from "./friends-data.js";

let stop = null;
let count = 0;
const NAME = "friends";

export const friendRequestCount = () => count;

/** تحديث كل نقاط الإشعار الظاهرة حالياً دون إعادة رسم الصفحة */
function paint() {
  document.querySelectorAll(`[data-badge="${NAME}"]`).forEach((el) => { el.hidden = count === 0; });
}

export function startBadges(uid) {
  stopBadges();
  stop = watchFriendsData(uid, (data) => {
    if (data.status !== "ready") return;
    const next = data.incoming.length;
    if (next === count) return;
    count = next;
    paint();
  });
}

export function stopBadges() {
  stop?.();
  stop = null;
  count = 0;
  paint();
}
