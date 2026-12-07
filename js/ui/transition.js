// انتقال انزلاقي بين الصفحات المتجاورة: القديم يخرج والجديد يدخل من جهة ترتيبه.
import { isMobile } from "./device.js";

const AUTH = ["/login", "/register"];
const DISTANCE = 36;
const reduced = () => document.documentElement.dataset.motion === "reduce";

/** +1 = الصفحة الجديدة تدخل من اليسار (الصفحة التالية في الترتيب RTL)، -1 = من اليمين، 0 = بلا انزلاق */
export function slideDirection(prev, next, tabs) {
  if (!prev || prev === next) return 0;
  const orders = isMobile() ? [AUTH, tabs] : [AUTH];
  for (const order of orders) {
    const a = order.indexOf(prev), b = order.indexOf(next);
    if (a >= 0 && b >= 0) return b > a ? 1 : -1;
  }
  return 0;
}

const targetOf = (root) =>
  root.querySelector(".auth-wrap .card form") || (isMobile() ? root.querySelector(".shell.mobile .main") : null);

/** لقطة من المحتوى الذي سيغادر، تؤخذ قبل استبداله */
export function captureLeaving(root, dir) {
  if (!dir || reduced()) return null;
  const el = targetOf(root);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  const clone = el.cloneNode(true);
  clone.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
  clone.removeAttribute("id");
  return { clone, rect, dir, at: performance.now() };
}

/** تشغيل الدخول، وخروج اللقطة القديمة إن لم يتأخر التحميل */
export function playSlide(root, leaving) {
  if (!leaving || reduced()) return false;
  const el = targetOf(root);
  if (!el || !el.animate) return false;
  const dx = -leaving.dir * DISTANCE;
  const ease = "cubic-bezier(.22,1,.36,1)";
  el.animate([{ transform: `translateX(${dx}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 380, easing: ease });
  if (performance.now() - leaving.at < 200) {
    const { clone, rect } = leaving;
    Object.assign(clone.style, {
      position: "fixed", top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px`,
      margin: "0", pointerEvents: "none", zIndex: "30", overflow: "hidden",
    });
    clone.setAttribute("aria-hidden", "true");
    clone.inert = true;
    document.body.append(clone);
    const out = clone.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${-dx}px)`, opacity: 0 }], { duration: 260, easing: "ease-in", fill: "forwards" });
    out.onfinish = out.oncancel = () => clone.remove();
  }
  return true;
}
