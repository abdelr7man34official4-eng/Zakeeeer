// منطق المهام: دوال نقية بدون واجهة أو قاعدة بيانات
export const DIFFICULTY = { easy: "سهلة", medium: "متوسطة", hard: "صعبة" };
export const UNITS = { none: "لا يوجد", pages: "صفحات", questions: "أسئلة" };
export const URGENT_DAYS = 2;

/** تاريخ اليوم المحلي بصيغة YYYY-MM-DD */
export function todayString(now = new Date()) {
  const two = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function isValidDate(value) {
  if (!/^20\d\d-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export function daysUntil(due, today = todayString()) {
  if (!due) return null;
  return Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

export function isOverdue(m, today) {
  const days = daysUntil(m.dueDate, today);
  return m.status !== "done" && days !== null && days < 0;
}

/** العاجلة: غير مكتملة، وحددها الطالب كمهمة أو بقي على موعدها يومان فأقل */
export function isUrgent(m, today) {
  if (m.status === "done") return false;
  const days = daysUntil(m.dueDate, today);
  return m.priority === "high" || (days !== null && days <= URGENT_DAYS);
}

export function dueLabel(m, today) {
  const days = daysUntil(m.dueDate, today);
  if (days === null) return "";
  if (m.status === "done") return `الموعد: ${m.dueDate}`;
  if (days < 0) return `متأخرة (${m.dueDate})`;
  if (days === 0) return "موعدها اليوم";
  if (days === 1) return "موعدها غداً";
  if (days === 2) return "بعد يومين";
  return days <= 10 ? `بعد ${days} أيام` : `الموعد: ${m.dueDate}`;
}

/** توحيد النص العربي حتى ينجح البحث رغم الهمزات والتشكيل */
export function normalize(text) {
  return String(text || "").toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\s+/g, " ").trim();
}

const time = (t) => t?.toMillis?.() ?? Number(t) ?? 0;
const dueKey = (m) => m.dueDate || "9999-99-99";
const newest = (a, b) => time(b.createdAt) - time(a.createdAt);

export function sortMissions(list, sort, today = todayString()) {
  const rank = (m) => (m.status === "done" ? 4 : isOverdue(m, today) ? 0 : isUrgent(m, today) ? 1 : m.priority === "high" ? 2 : 3);
  const compare = {
    priority: (a, b) => rank(a) - rank(b) || dueKey(a).localeCompare(dueKey(b)) || newest(a, b),
    due: (a, b) => dueKey(a).localeCompare(dueKey(b)) || newest(a, b),
    newest,
  }[sort];
  return [...list].sort(compare);
}

export function filterMissions(list, { search = "", status = "all", subjectId = "all" }, subjects, today = todayString()) {
  const names = new Map(subjects.map((s) => [s.id, s.name]));
  const words = normalize(search).split(" ").filter(Boolean);
  return list.filter((m) => {
    if (status === "pending" && m.status === "done") return false;
    if (status === "done" && m.status !== "done") return false;
    if (status === "urgent" && !isUrgent(m, today)) return false;
    if (subjectId === "none" && names.has(m.subjectId)) return false;
    if (subjectId !== "all" && subjectId !== "none" && m.subjectId !== subjectId) return false;
    const haystack = normalize(`${m.title} ${names.get(m.subjectId) || ""} ${m.description}`);
    return words.every((w) => haystack.includes(w));
  });
}
