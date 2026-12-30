// حبل أباجورة لتبديل الوضع الداكن: اسحبه لتحت وسيبه فيرجع بنابض.
import { applyPrefs, getPrefs } from "../core/theme.js";
import { state } from "../core/store.js";
import { saveSettings } from "../services/user.service.js";

// مقبض الحبل على شكل كمثرى من الرخام المصقول (كما في الصورة المرجعية): رخام أسود مخضر بعروق بيضاء يظهر في الوضع الفاتح، وأبيض مزرق يظهر في الوضع الداكن.
// الرسم ثابت من الكود (لا يدخل فيه أي محتوى من المستخدم).
const PEAR = "M9 2H31Q33 2 33 4.5V8Q33 10 31 10.5Q27 11.5 27 15Q27 19 31 25Q38 36 37 48Q36 66 20 67Q4 66 3 48Q2 36 9 25Q13 19 13 15Q13 11.5 9 10.5Q7 10 7 8V4.5Q7 2 9 2Z";
const MARBLE = {
  light: {
    id: "ml", stops: ["#f7f9fd", "#d9e1ef", "#b9c6dc"], vein: "#8fa3c4", veinOp: .55, edge: "#5d6f93",
    veins: ["M6 30Q16 34 22 28T36 36", "M10 40Q15 38 19 43", "M28 46Q31 50 27 55", "M5 46Q14 44 20 50T37 52", "M12 58Q20 54 30 60", "M25 20Q22 30 28 40T24 62", "M4 38Q10 41 15 38"],
  },
  dark: {
    id: "md", stops: ["#26403a", "#10201d", "#1c2d31"], vein: "#f2f6f3", veinOp: .6, edge: "#000",
    veins: ["M5 34Q14 30 20 38T36 34", "M8 52Q18 46 22 56T34 50", "M27 18Q23 28 30 36T21 62", "M4 44Q9 41 12 47", "M18 22Q16 26 20 28", "M14 60Q22 57 29 63", "M30 30Q25 36 26 44", "M9 38Q13 36 15 41Q19 44 17 50", "M31 54Q27 58 22 57", "M20 31Q24 33 28 31"],
  },
};
export function marbleMarkup(kind) {
  const m = MARBLE[kind];
  const veins = m.veins.map((d, i) => `<path d="${d}" fill="none" stroke="${m.vein}" stroke-opacity="${(m.veinOp * (1 - i * 0.08)).toFixed(2)}" stroke-width="${i % 3 === 0 ? 0.95 : 0.5}" stroke-linecap="round"/>`).join("");
  return `<svg class="marble marble-${kind}" viewBox="0 0 40 70" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${m.id}-b" x1="0" y1="0" x2="1" y2="0.4"><stop offset="0" stop-color="${m.stops[0]}"/><stop offset=".55" stop-color="${m.stops[1]}"/><stop offset="1" stop-color="${m.stops[2]}"/></linearGradient>
      <radialGradient id="${m.id}-s" cx=".36" cy=".5" r=".75"><stop offset=".55" stop-color="${m.edge}" stop-opacity="0"/><stop offset="1" stop-color="${m.edge}" stop-opacity=".42"/></radialGradient>
      <clipPath id="${m.id}-c"><path d="${PEAR}"/></clipPath>
    </defs>
    <path d="${PEAR}" fill="url(#${m.id}-b)"/>
    <g clip-path="url(#${m.id}-c)">${kind === "light" ? `<ellipse cx="24" cy="44" rx="9" ry="14" fill="#8fa3c4" opacity=".16"/><ellipse cx="14" cy="56" rx="8" ry="6" fill="#8fa3c4" opacity=".14"/>` : ""}${veins}<rect width="40" height="70" fill="url(#${m.id}-s)"/>
      <ellipse cx="13.5" cy="43" rx="2.6" ry="12.5" fill="#fff" opacity="${kind === "dark" ? .28 : .6}" transform="rotate(8 13.5 43)"/>
      <rect x="8" y="3" width="24" height="2" rx="1" fill="#fff" opacity="${kind === "dark" ? .2 : .55}"/>
      <path d="M7 9.5H33" stroke="${m.edge}" stroke-opacity=".28" stroke-width="1"/></g>
    <path d="${PEAR}" fill="none" stroke="${m.edge}" stroke-opacity=".35" stroke-width=".7"/>
  </svg>`;
}
function marbleNode(kind) { const t = document.createElement("template"); t.innerHTML = marbleMarkup(kind).trim(); return t.content.firstChild; }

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
  bead.append(marbleNode("light"), marbleNode("dark"));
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
