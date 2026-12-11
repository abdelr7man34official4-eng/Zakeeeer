// شريط صغير يظهر عند انقطاع الإنترنت، ليعرف الطالب أن التطبيق ما زال يعمل ويحفظ ما يفعله.
import { h } from "./dom.js";

export function mountNetStatus() {
  const pill = h("div", { class: "net-pill", role: "status", "aria-live": "polite", hidden: true });
  document.body.append(pill);
  let timer;
  function paint(flash) {
    clearTimeout(timer);
    if (!navigator.onLine) {
      pill.textContent = "أنت بدون إنترنت. التطبيق شغّال، وكل شيء بيتحفظ ويتسجل لما النت يرجع.";
      pill.classList.remove("is-back");
      pill.hidden = false;
    } else if (flash) {
      pill.textContent = "رجع الاتصال ✓";
      pill.classList.add("is-back");
      pill.hidden = false;
      timer = setTimeout(() => { pill.hidden = true; }, 2500);
    } else pill.hidden = true;
  }
  window.addEventListener("offline", () => paint(false));
  window.addEventListener("online", () => paint(true));
  paint(false);
}
