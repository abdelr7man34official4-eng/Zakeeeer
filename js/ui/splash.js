// شاشة البداية: يظهر شعار ذاكر بحركته الكاملة أول ما يُفتح التطبيق ثم تختفي بنعومة.
import { logo } from "./logo.js";

const SHOW_MS = 2300;   // مدة الحركة (الحروف ثم الزخارف تقفز في أماكنها)
const FADE_MS = 500;

export function showSplash() {
  const box = document.getElementById("splash");
  if (!box) return;
  const reduce = document.documentElement.dataset.motion === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mark = logo({ animate: true });
  mark.classList.add("logo-splash");
  box.replaceChildren(mark);
  box.classList.add("is-on");
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    box.classList.add("is-out");
    setTimeout(() => box.remove(), FADE_MS + 50);
  }
  box.addEventListener("click", close);            // اضغط لتخطي الحركة
  setTimeout(close, reduce ? 600 : SHOW_MS);
}
