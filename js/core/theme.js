const KEY = "zakker:prefs";
const media = window.matchMedia("(prefers-color-scheme: dark)");
let current = read();

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { theme: "system", reduceMotion: false }; }
  catch { return { theme: "system", reduceMotion: false }; }
}
function paint() {
  const root = document.documentElement;
  root.dataset.theme = current.theme === "system" ? (media.matches ? "dark" : "light") : current.theme;
  root.dataset.motion = current.reduceMotion ? "reduce" : "full";
}
export function applyPrefs({ theme, reduceMotion } = current) {
  current = { theme, reduceMotion };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* التخزين غير متاح */ }
  paint();
}
export function getPrefs() { return { ...current }; }
media.addEventListener("change", paint);
paint();
