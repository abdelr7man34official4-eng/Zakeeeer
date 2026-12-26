// منطق المخطط السنوي: دوال نقية (تواريخ، عادات، نقاط، مشاهد، أشجار). لا تلمس الشبكة ولا الصفحة.
export const PLANNER_YEAR = 2027;

export const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const AR_WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
export const AR_WEEKDAYS_SHORT = ["ح", "ن", "ث", "ر", "خ", "ج", "س"];

/** مجالات الحياة لعجلة التوازن */
export const AREAS = { body: "الجسم", mind: "العقل", soul: "الروح", work: "الإنجاز" };

const pad = (n) => String(n).padStart(2, "0");
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
export const isKey = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && dateKey(parseKey(s)) === s;
export const addDays = (key, n) => { const d = parseKey(key); d.setDate(d.getDate() + n); return dateKey(d); };
export const keyInYear = (key, year = PLANNER_YEAR) => String(key).startsWith(`${year}-`);
export const daysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
export const dayOfYear = (key) => { const d = parseKey(key); return Math.round((d - new Date(d.getFullYear(), 0, 1)) / 864e5) + 1; };
export const daysInYear = (year = PLANNER_YEAR) => (new Date(year, 11, 31) - new Date(year, 0, 0)) / 864e5;

/** اليوم المعروض: لو كنا خارج السنة نعرض أقرب يوم داخلها (قبلها: 1 يناير، بعدها: 31 ديسمبر) */
export function clampToYear(key, year = PLANNER_YEAR) {
  if (key < `${year}-01-01`) return `${year}-01-01`;
  if (key > `${year}-12-31`) return `${year}-12-31`;
  return key;
}

export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  return { month, offset: first.getDay(), days: Array.from({ length: daysInMonth(year, month) }, (_, i) => `${year}-${pad(month + 1)}-${pad(i + 1)}`) };
}

export function formatDay(key) {
  const d = parseKey(key);
  return `${AR_WEEKDAYS[d.getDay()]} ${d.getDate()} ${AR_MONTHS[d.getMonth()]}`;
}

// ---------- المشهد والتحية ----------
export function sceneFor(hour) {
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "dusk";
  return "night";
}
export function greeting(hour) {
  if (hour >= 5 && hour < 12) return "صباح الخير";
  if (hour >= 12 && hour < 17) return "نهارك سعيد";
  if (hour >= 17 && hour < 21) return "مساء الخير";
  return "ليلة هادئة";
}

// ---------- العادات ----------
/** العادة: {name, emoji, color, area, kind: "check"|"count", goal} */
export const habitGoal = (habit) => (habit.kind === "count" ? Math.max(1, Number(habit.goal) || 1) : 1);
/** مقدار الضغطة الواحدة على عادة عدّادة: كوب واحد لهدف صغير، وخطوة أكبر لهدف كبير (خطوات المشي مثلاً) */
export const habitStep = (habit) => { const g = habitGoal(habit); return g <= 12 ? 1 : Math.max(1, Math.round(g / 80) * 10); };
export const habitValue = (day, id) => Number(day?.habits?.[id]) || 0;
export const habitDone = (habit, day, id) => habitValue(day, id) >= habitGoal(habit);

export function orderedHabits(habits = {}) {
  return Object.entries(habits).map(([id, h]) => ({ id, ...h })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(String(b.name), "ar"));
}

/** سلسلة الأيام المتتالية: لو لم تنجز اليوم بعد لا تنكسر السلسلة، نحسب من أمس */
export function streak(habit, id, days = {}, today) {
  let key = today;
  if (!habitDone(habit, days[key], id)) key = addDays(key, -1);
  let n = 0;
  while (habitDone(habit, days[key], id) && n < 400) { n++; key = addDays(key, -1); }
  return n;
}
export function bestStreak(habit, id, days = {}) {
  const keys = Object.keys(days).filter((k) => habitDone(habit, days[k], id)).sort();
  let best = 0, run = 0, prev = null;
  for (const k of keys) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; best = Math.max(best, run); prev = k; }
  return best;
}

export const XP_HABIT = 10, XP_TOP = 5, XP_MOOD = 5;
export function topList(day) {
  return Object.entries(day?.top ?? {}).map(([id, t]) => ({ id, ...t })).sort((a, b) => (a.o ?? 0) - (b.o ?? 0));
}
/** نقاط اليوم: عادة منجزة 10، أولوية منجزة 5، تسجيل المزاج 5 */
export function dayXp(day, habits = {}) {
  if (!day) return 0;
  let xp = 0;
  for (const [id, h] of Object.entries(habits)) if (habitDone(h, day, id)) xp += XP_HABIT;
  xp += topList(day).filter((t) => t.d).length * XP_TOP;
  if (day.mood) xp += XP_MOOD;
  return xp;
}
export const totalXp = (days = {}, habits = {}) => Object.values(days).reduce((sum, d) => sum + dayXp(d, habits), 0);
export const levelOf = (xp) => Math.floor(xp / 200) + 1;

/** نسبة إنجاز اليوم من 0 إلى 1 (من العادات) */
export function dayScore(day, habits = {}) {
  const ids = Object.keys(habits);
  if (!ids.length) return 0;
  return ids.filter((id) => habitDone(habits[id], day, id)).length / ids.length;
}
/** مستوى اللون في خريطة السنة من 0 إلى 4 */
export const heatLevel = (score) => (score <= 0 ? 0 : score < 0.34 ? 1 : score < 0.67 ? 2 : score < 1 ? 3 : 4);

// ---------- الشجرة الشهرية ----------
export const TREE_STEPS = [1, 60, 200, 450, 800];   // نقاط الدخول لكل مرحلة (0 بذرة … 5 شجرة مزهرة)
export function monthPoints(days = {}, habits = {}, year, month) {
  const prefix = `${year}-${pad(month + 1)}-`;
  return Object.entries(days).filter(([k]) => k.startsWith(prefix)).reduce((s, [, d]) => s + dayXp(d, habits), 0);
}
export function treeStage(points) {
  let stage = 0;
  TREE_STEPS.forEach((min, i) => { if (points >= min) stage = i + 1; });
  return stage;
}

// ---------- توازن الحياة ----------
/** نسبة الإنجاز لكل مجال خلال آخر days يوم */
export function balance(days = {}, habits = {}, today, span = 30) {
  const out = {};
  for (const area of Object.keys(AREAS)) {
    const ids = Object.keys(habits).filter((id) => (habits[id].area || "work") === area);
    if (!ids.length) { out[area] = null; continue; }
    let done = 0;
    for (let i = 0; i < span; i++) { const day = days[addDays(today, -i)]; done += ids.filter((id) => habitDone(habits[id], day, id)).length; }
    out[area] = done / (ids.length * span);
  }
  return out;
}

// ---------- ملخصات ----------
export const average = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
export const moodAverage = (days = {}) => average(Object.values(days).map((d) => d.mood).filter(Boolean));
export const sleepAverage = (days = {}) => average(Object.values(days).map((d) => d.sleep).filter((n) => n > 0));
export const waterGoal = (doc) => Math.max(1, Number(doc?.settings?.water) || 8);

export function listOf(map = {}) {
  return Object.entries(map).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.o ?? 0) - (b.o ?? 0));
}
export function stepsProgress(steps = {}) {
  const list = Object.values(steps);
  return list.length ? list.filter((s) => s.d).length / list.length : 0;
}
export const bookProgress = (b) => (b.pages > 0 ? Math.min(1, (b.read || 0) / b.pages) : 0);

// ---------- النشاط البدني ----------
export function workoutsOf(day) { return listOf(day?.work); }
export const workoutMinutes = (day) => workoutsOf(day).reduce((s, w) => s + (Number(w.min) || 0), 0);
export function weekKeys(today) {
  const d = parseKey(today);
  const start = addDays(today, -d.getDay());           // الأسبوع يبدأ الأحد
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

// ---------- الرحلات ----------
export const daysUntil = (key, today) => Math.round((parseKey(key) - parseKey(today)) / 864e5);

// ---------- تحويل التعديلات إلى كائن دمج لـ Firestore ----------
export const REMOVE = { remove: true };
/** ops: [{path:[...], value}] أو [{path:[...], remove:true}] → كائن متداخل مناسب لـ setDoc(merge) */
export function buildPatch(ops) {
  const root = {};
  for (const op of ops) {
    let node = root;
    op.path.slice(0, -1).forEach((k) => { node = node[k] ??= {}; });
    node[op.path.at(-1)] = op.remove ? REMOVE : op.value;
  }
  return root;
}

export const newId = () => {
  const a = new Uint8Array(6);
  (globalThis.crypto?.getRandomValues ? globalThis.crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); }));
  return Array.from(a, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 10);
};

/** عادات مقترحة تضيفها بضغطة واحدة */
export const SUGGESTED_HABITS = [
  { name: "رياضة", emoji: "🏃", color: "peach", area: "body", kind: "check", goal: 1 },
  { name: "نوم مبكر", emoji: "🌙", color: "lilac", area: "body", kind: "check", goal: 1 },
  { name: "قراءة ١٥ دقيقة", emoji: "📖", color: "butter", area: "mind", kind: "check", goal: 1 },
  { name: "مراجعة محاضرة", emoji: "🧠", color: "mint", area: "mind", kind: "check", goal: 1 },
  { name: "تأمل أو دعاء", emoji: "🌿", color: "rose", area: "soul", kind: "check", goal: 1 },
  { name: "ساعة بدون موبايل", emoji: "📵", color: "sand", area: "soul", kind: "check", goal: 1 },
  { name: "خطوات المشي", emoji: "👟", color: "mint", area: "body", kind: "count", goal: 6000 },
];
export const TILE_COLORS = ["peach", "sky", "mint", "lilac", "butter", "rose", "sand"];
export const MOODS = [["😞", "تعبان"], ["😕", "مش أحسن حاجة"], ["😐", "عادي"], ["🙂", "كويس"], ["😄", "ممتاز"]];
export const WORKOUT_TYPES = ["يوغا", "جري", "جيم", "مشي", "سباحة", "دراجة", "كرة", "أخرى"];
