// منطق ورقة المواد: دوال نقية.
const millis = (t) => (t && typeof t.toMillis === "function" ? t.toMillis() : 0);

/** ترتيب الكتابة: الأقدم أولاً، وغير المؤكد بعد ذلك */
export function orderSubjects(subjects) {
  return [...subjects].sort((a, b) => {
    const ta = millis(a.createdAt) || Infinity, tb = millis(b.createdAt) || Infinity;
    return ta === tb ? a.name.localeCompare(b.name, "ar") : ta - tb;
  });
}

export function paperProgress(subjects) {
  const total = subjects.length;
  const done = subjects.filter((s) => s.done === true).length;
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** عدد مهام المادة المكتملة والكلي */
export function missionCounts(missions, subjectId) {
  const mine = missions.filter((m) => m.subjectId === subjectId);
  return { total: mine.length, done: mine.filter((m) => m.status === "done").length };
}

export const MAX_SUBJECTS = 60;
