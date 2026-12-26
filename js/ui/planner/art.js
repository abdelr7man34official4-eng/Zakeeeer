// رسومات المخطط (SVG). النصوص هنا ثابتة من الكود، والمتغيرات أرقام محسوبة فقط، فلا حقن لمحتوى المستخدم.
let uid = 0;
const nextId = (p) => `${p}${++uid}`;

function make(markup) {
  const t = document.createElement("template");
  t.innerHTML = markup.trim();
  return t.content.firstChild;
}

const SKY = {
  dawn: ["#f6c9b8", "#f9e2c4", "#cfe3ee"],
  day: ["#7cc0ec", "#bfe3f5", "#e6f4f2"],
  dusk: ["#5d5b9e", "#d98a8a", "#f4c392"],
  night: ["#101c3d", "#25396b", "#4a5f93"],
};
const HILL = {
  dawn: ["#9ccfa4", "#6fb38a"], day: ["#8fd19b", "#5fb27a"], dusk: ["#5c8f86", "#3f6f6c"], night: ["#27495a", "#1b3544"],
};

/** مشهد الغلاف: سماء حسب الوقت وتلال وأزهار. يتغير مع الفجر والنهار والغروب والليل */
export function sceneSvg(scene) {
  const g = nextId("sky");
  const [a, b, c] = SKY[scene];
  const [far, near] = HILL[scene];
  const night = scene === "night";
  const sunX = { dawn: 780, day: 560, dusk: 250, night: 800 }[scene];
  const sunY = { dawn: 112, day: 62, dusk: 124, night: 62 }[scene];
  const body = night
    ? `<circle cx="${sunX}" cy="${sunY}" r="26" fill="#f4efd8"/><circle cx="${sunX + 12}" cy="${sunY - 7}" r="23" fill="#1a2a53"/>`
    : `<circle cx="${sunX}" cy="${sunY}" r="${scene === "day" ? 30 : 38}" fill="${scene === "day" ? "#ffe27a" : "#ffd9a0"}" opacity=".95"/>`;
  const stars = night ? Array.from({ length: 26 }, (_, i) => `<circle class="star" style="animation-delay:${(i % 7) * .4}s" cx="${(i * 197) % 960 + 20}" cy="${(i * 83) % 120 + 14}" r="${i % 3 ? 1.2 : 1.8}" fill="#fff"/>`).join("") : "";
  const clouds = night ? "" : `<g fill="#fff" opacity="${scene === "day" ? .85 : .55}"><ellipse cx="190" cy="62" rx="46" ry="13"/><ellipse cx="220" cy="54" rx="30" ry="12"/><ellipse cx="700" cy="96" rx="52" ry="14"/><ellipse cx="730" cy="86" rx="32" ry="12"/></g>`;
  const flowers = ["#e46d86", "#f3b04a", "#a77fd0", "#e46d86", "#f3b04a", "#7fb6e6"].map((col, i) => {
    const x = 90 + i * 165, y = 205 + (i % 2) * 8;
    return `<g><path d="M${x} ${y}v22" stroke="#3e8a5e" stroke-width="2.4" fill="none"/><circle cx="${x}" cy="${y}" r="5.5" fill="${col}"/><circle cx="${x}" cy="${y}" r="2" fill="#fff6c9"/></g>`;
  }).join("");
  const fireflies = night ? Array.from({ length: 7 }, (_, i) => `<circle class="ff" style="animation-delay:${i * .7}s" cx="${120 + i * 130}" cy="${150 + (i % 3) * 22}" r="2.6" fill="#ffe27a"/>`).join("") : "";
  const house = `<g transform="translate(${scene === "dusk" ? 620 : 150} 150)"><rect width="26" height="20" y="0" fill="${night ? "#2c3f56" : "#f1e3cd"}"/><path d="M-4 0L13 -14L30 0Z" fill="#b5574a"/><rect x="10" y="8" width="7" height="12" fill="${night ? "#ffd27a" : "#a3744b"}"/></g>`;
  return make(`<svg class="scene-svg" viewBox="0 0 1000 240" preserveAspectRatio="xMidYMid slice" role="img" aria-label="مشهد يتغير مع وقت اليوم">
    <defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs>
    <rect width="1000" height="240" fill="url(#${g})"/>${stars}${body}${clouds}
    <path d="M0 170Q150 120 320 160T640 150T1000 140V240H0Z" fill="${far}"/>
    <path d="M0 200Q200 160 420 192T800 180T1000 190V240H0Z" fill="${near}"/>${house}${flowers}${fireflies}</svg>`);
}

/** كوب الماء: fraction من 0 إلى 1 */
export function glassSvg(fraction) {
  const f = Math.max(0, Math.min(1, fraction));
  const top = 150 - f * 96;
  const id = nextId("gl");
  return make(`<svg class="glass-svg" viewBox="0 0 120 170" role="img" aria-label="مستوى الماء ${Math.round(f * 100)}%">
    <defs><clipPath id="${id}"><path d="M24 40H96L88 154Q87 160 80 160H40Q33 160 32 154Z"/></clipPath></defs>
    <g clip-path="url(#${id})"><rect x="0" y="${top}" width="120" height="${170 - top}" fill="#6db3e6" opacity=".85" class="water"/>
    <path d="M0 ${top}q15 -8 30 0t30 0t30 0t30 0" fill="none" stroke="#a9d6f5" stroke-width="3" class="wave"/></g>
    <path d="M24 40H96L88 154Q87 160 80 160H40Q33 160 32 154Z" fill="none" stroke="#7f9bb4" stroke-width="3" stroke-linejoin="round"/></svg>`);
}

/** قرص النوم: hours من goal */
export function dialSvg(hours, goal = 8) {
  const f = Math.max(0, Math.min(1, hours / goal));
  const r = 52, c = 2 * Math.PI * r;
  return make(`<svg class="dial-svg" viewBox="0 0 140 140" role="img" aria-label="نوم ${hours} ساعة من ${goal}">
    <circle cx="70" cy="70" r="${r}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="12"/>
    <circle cx="70" cy="70" r="${r}" fill="none" stroke="#b9a7ff" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 70 70)"/>
    <text x="70" y="76" text-anchor="middle" font-size="26" font-weight="700" fill="#fff">${hours}</text>
    <text x="70" y="96" text-anchor="middle" font-size="11" fill="#d9d2ff">ساعة</text></svg>`);
}

/** عجلة التوازن: values = {key: 0..1|null} */
export function donutSvg(values, colors) {
  const entries = Object.entries(values);
  const r = 44, c = 2 * Math.PI * r, gap = 6;
  const seg = c / entries.length;
  const parts = entries.map(([k, v], i) => {
    const len = Math.max(0, seg - gap);
    const fill = (v ?? 0) * len;
    const rot = -90 + (i * 360) / entries.length;
    return `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${colors[k]}" opacity=".22" stroke-width="13" stroke-dasharray="${len.toFixed(1)} ${c.toFixed(1)}" transform="rotate(${rot} 60 60)"/>
      <circle cx="60" cy="60" r="${r}" fill="none" stroke="${colors[k]}" stroke-width="13" stroke-linecap="butt" stroke-dasharray="${fill.toFixed(1)} ${c.toFixed(1)}" transform="rotate(${rot} 60 60)"/>`;
  }).join("");
  const valid = entries.map(([, v]) => v).filter((v) => v != null);
  const avg = valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 100) : 0;
  return make(`<svg class="donut-svg" viewBox="0 0 120 120" role="img" aria-label="توازن الحياة ${avg}%">${parts}<text x="60" y="66" text-anchor="middle" font-size="22" font-weight="700" fill="currentColor">${avg}%</text></svg>`);
}

/** شجرة الشهر: stage من 0 (بذرة) إلى 5 (شجرة مزهرة) */
export function treeSvg(stage) {
  const trunkH = [0, 18, 38, 58, 74, 84][stage];
  const grass = `<ellipse cx="100" cy="176" rx="82" ry="12" fill="#8cc99a"/>`;
  if (stage === 0) {
    return make(`<svg class="tree-svg" viewBox="0 0 200 190" role="img" aria-label="بذرة">${grass}<ellipse cx="100" cy="168" rx="16" ry="7" fill="#8b6a4c"/><circle cx="100" cy="164" r="4" fill="#c9a36f"/></svg>`);
  }
  const top = 172 - trunkH;
  const leafCount = [0, 1, 3, 6, 9, 11][stage];
  const spots = [[100, top - 4, 30], [74, top + 10, 24], [126, top + 10, 24], [88, top - 24, 24], [114, top - 24, 24], [60, top + 24, 18], [140, top + 24, 18], [100, top - 40, 20], [78, top - 8, 20], [122, top - 8, 20], [100, top + 14, 22]];
  const scale = [0, .38, .7, .88, 1, 1][stage];
  const leaves = spots.slice(0, leafCount).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${(r * scale).toFixed(1)}" fill="${stage === 5 ? "#8fcf9d" : "#6fb787"}"/>`).join("");
  const blossoms = stage === 5 ? spots.slice(0, 11).map(([x, y], i) => `<circle cx="${x + (i % 3) * 6 - 6}" cy="${y + (i % 2) * 8 - 4}" r="4.5" fill="#f4a7be"/>`).join("") : "";
  return make(`<svg class="tree-svg" viewBox="0 0 200 190" role="img" aria-label="شجرة المرحلة ${stage}">${grass}
    <path d="M94 174L97 ${top}h6L106 174Z" fill="#8b6a4c"/>${leaves}${blossoms}</svg>`);
}
