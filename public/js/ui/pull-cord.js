// حبل أباجورة لتبديل الوضع الداكن: اسحبه لتحت وسيبه فيرجع بنابض.
import { applyPrefs, getPrefs } from "../core/theme.js";
import { state } from "../core/store.js";
import { saveSettings } from "../services/user.service.js";

const REST = 74;        // طول الحبل وهو ساكن (px)
const THRESHOLD = 28;   // أقل سحب يعتبر "شدّة"
const MAX_PULL = 70;

const isDark = () => document.documentElement.dataset.theme === "dark";
const reduced = () => document.documentElement.dataset.motion === "reduce";

function toggle() {
  const prefs = getPrefs();
  const next = isDark() ? "light" : "dark";
  const apply = () => applyPrefs({ theme: next, reduceMotion: prefs.reduceMotion });
  if (document.startViewTransition && !reduced()) document.startViewTransition(apply);
  else apply();
  // نحفظ الاختيار في الإعدادات لو المستخدم داخل (لو فشل، الاختيار يفضل محفوظ على الجهاز)
  const user = state.user, s = state.settings;
  if (user && s) {
    const merged = { ...s, theme: next };
    saveSettings(user.uid, merged).then(() => { state.settings = merged; }).catch(() => {});
  }
}

export function mountPullCord() {
  if (document.querySelector(".cord")) return;
  const line = document.createElement("span");
  line.className = "cord-line";
  line.setAttribute("aria-hidden", "true");
  const bead = document.createElement("button");
  bead.type = "button";
  bead.className = "cord-bead";
  bead.setAttribute("role", "switch");
  bead.setAttribute("aria-label", "الوضع الداكن");
  const wrap = document.createElement("div");
  wrap.className = "cord";
  wrap.append(line, bead);
  document.body.append(wrap);

  let pull = 0, vel = 0, raf = 0, dragging = false, startY = 0, startX = 0, sway = 0;

  const draw = () => {
    wrap.style.setProperty("--pull", `${pull.toFixed(1)}px`);
    wrap.style.setProperty("--sway", `${sway.toFixed(2)}deg`);
  };
  const sync = () => bead.setAttribute("aria-checked", String(isDark()));
  sync();
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  function spring(kick = 0) {
    cancelAnimationFrame(raf);
    if (reduced()) { pull = 0; vel = 0; sway = 0; draw(); return; }
    vel += kick;
    let t = performance.now();
    const step = (now) => {
      const dt = Math.min(0.032, (now - t) / 1000); t = now;
      const force = -240 * pull - 13 * vel;           // نابض + احتكاك
      vel += force * dt; pull += vel * dt;
      sway = Math.max(-6, Math.min(6, -vel * 0.012));
      draw();
      if (Math.abs(pull) < 0.2 && Math.abs(vel) < 2) { pull = 0; vel = 0; sway = 0; draw(); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  bead.addEventListener("pointerdown", (e) => {
    dragging = true; startY = e.clientY; startX = e.clientX;
    cancelAnimationFrame(raf);
    bead.setPointerCapture(e.pointerId);
    wrap.classList.add("is-held");
  });
  bead.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dy = e.clientY - startY;
    // مقاومة مطاطية: كل ما تسحب أكتر بيتقل
    pull = dy <= 0 ? dy * 0.15 : MAX_PULL * (1 - Math.exp(-dy / MAX_PULL));
    sway = Math.max(-8, Math.min(8, (e.clientX - startX) * -0.05));
    draw();
  });
  const release = (e) => {
    if (!dragging) return;
    dragging = false;
    wrap.classList.remove("is-held");
    const fired = pull >= THRESHOLD || (e.type === "pointerup" && Math.abs(e.clientY - startY) < 4 && Math.abs(e.clientX - startX) < 4);
    if (e.type === "pointerup" && fired) {
      toggle();
      try { navigator.vibrate?.(12); } catch { /* مش مدعوم */ }
    }
    spring(fired ? 140 : 0);
  };
  bead.addEventListener("pointerup", release);
  bead.addEventListener("pointercancel", release);
  bead.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault(); toggle(); spring(260);
    }
  });
  bead.addEventListener("click", (e) => { if (e.detail === 0) { /* لوحة مفاتيح معالجة فوق */ } });
}
