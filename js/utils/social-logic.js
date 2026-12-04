// منطق الأصدقاء والترتيب والتحديات: دوال نقية.
// معادلات المعرفات والفترات هنا مطبقة حرفياً في firestore.rules.
const DAY = 86400000;
const OFFSET = 2 * 3600000; // يوم ذاكر بتوقيت القاهرة (UTC+2)
export const MAX_FRIENDS = 50;
export const MAX_CHALLENGE_PEOPLE = 8;

/** معرف الصداقة واحد للطرفين مهما كان الترتيب */
export const pairId = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
export const requestId = (from, to) => `${from}_${to}`;

const dayOf = (ms) => Math.floor((ms + OFFSET) / DAY);
/** الأسبوع يبدأ السبت. 1970-01-03 (اليوم 2) كان سبتاً. */
export const weekOf = (ms) => Math.floor((dayOf(ms) - 2) / 7);
export const weekId = (ms) => `w${weekOf(ms)}`;
export function monthId(ms) {
  const d = new Date(ms + OFFSET);
  return `m${d.getUTCFullYear() * 100 + d.getUTCMonth() + 1}`;
}
export const periodId = (kind, ms) => (kind === "week" ? weekId(ms) : monthId(ms));
export const scoreId = (period, uid) => `${period}_${uid}`;
export const isPeriodId = (id) => /^[wm][0-9]{3,6}$/.test(String(id));

/** بداية الفترة ونهايتها (النهاية غير مشمولة) بالملي ثانية */
export function periodRange(id) {
  if (id[0] === "w") {
    const w = Number(id.slice(1));
    return { kind: "week", start: (w * 7 + 2) * DAY - OFFSET, end: (w * 7 + 9) * DAY - OFFSET };
  }
  const n = Number(id.slice(1));
  const [y, m] = [Math.floor(n / 100), n % 100];
  return { kind: "month", start: Date.UTC(y, m - 1, 1) - OFFSET, end: Date.UTC(y, m, 1) - OFFSET };
}

export function nextPeriod(id) {
  if (id[0] === "w") return `w${Number(id.slice(1)) + 1}`;
  const n = Number(id.slice(1));
  return n % 100 === 12 ? `m${n + 89}` : `m${n + 1}`;
}

export function periodPhase(id, now) {
  const { start, end } = periodRange(id);
  return now < start ? "upcoming" : now >= end ? "ended" : "running";
}

const fmt = (opts) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: "UTC", ...opts });
export function periodLabel(id) {
  const { kind, start, end } = periodRange(id);
  if (kind === "month") return fmt({ month: "long", year: "numeric" }).format(start + OFFSET);
  const day = fmt({ day: "numeric", month: "long" });
  return `${day.format(start + OFFSET)} – ${day.format(end - DAY + OFFSET)}`;
}

/** قريب من حد أسبوع أو شهر؟ نؤجل الكتابة حتى لا يختلف حساب العميل عن السيرفر */
export function nearBoundary(now, margin = 60000) {
  return weekId(now - margin) !== weekId(now + margin) || monthId(now - margin) !== monthId(now + margin);
}

export const normalizeSearch = (raw) => String(raw || "").trim().replace(/\s+/g, " ").toLowerCase();
export const validSearch = (term) => term.length >= 2 && term.length <= 40;

const pts = (e) => e.points ?? 0;
const mis = (e) => e.missions ?? 0;
/** ترتيب بالنقاط ثم المهام. المتساوون في الاثنين يتشاركون المركز. */
export function rankEntries(entries) {
  const sorted = [...entries].sort((a, b) => pts(b) - pts(a) || mis(b) - mis(a) || String(a.name ?? a.uid).localeCompare(String(b.name ?? b.uid), "ar"));
  let rank = 0;
  return sorted.map((e, i) => {
    if (i === 0 || pts(e) !== pts(sorted[i - 1]) || mis(e) !== mis(sorted[i - 1])) rank = i + 1;
    return { ...e, points: pts(e), missions: mis(e), rank };
  });
}

/** نتيجة تحدٍ: المقبولون فقط يتنافسون، والمدعوون يظهرون منفصلين */
export function challengeStandings(challenge, scores, names = new Map()) {
  const entry = (uid) => ({ uid, name: names.get(uid)?.displayName ?? "", ...(scores.get(uid) ?? {}) });
  const ranked = rankEntries(challenge.members.map(entry));
  const pending = challenge.participants.filter((uid) => !challenge.members.includes(uid));
  return { ranked, pending };
}

export function challengeWinners(ranked, phase) {
  return phase === "ended" && ranked.length && ranked[0].points > 0 ? ranked.filter((e) => e.rank === 1) : [];
}
