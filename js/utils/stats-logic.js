// حسابات الإحصائيات: دوال نقية
const millis = (t) => t?.toMillis?.() ?? Number(t);
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

/** ثواني المذاكرة لكل يوم من آخر days يوماً، الأقدم أولاً */
export function dailyStudy(sessions, days, now = new Date()) {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(startOfDay(now), i - days + 1);
    const seconds = sessions.filter((s) => new Date(millis(s.endedAt)).toDateString() === date.toDateString()).reduce((sum, s) => sum + s.studySeconds, 0);
    return { date, seconds };
  });
}

/** أسابيع متتالية من 7 أيام تنتهي باليوم، الأقدم أولاً */
export function weeklyStudy(sessions, missions, weeks, now = new Date()) {
  return Array.from({ length: weeks }, (_, i) => {
    const end = addDays(startOfDay(now), 1 - (weeks - 1 - i) * 7);
    const start = addDays(end, -7);
    const inside = (t) => millis(t) >= start.getTime() && millis(t) < end.getTime();
    return {
      start, end: addDays(end, -1),
      seconds: sessions.filter((s) => inside(s.endedAt)).reduce((sum, s) => sum + s.studySeconds, 0),
      done: missions.filter((m) => m.status === "done" && m.completedAt && inside(m.completedAt)).length,
    };
  });
}

export function topSubject(sessions, subjects) {
  const totals = new Map();
  sessions.forEach((s) => totals.set(s.subjectId, (totals.get(s.subjectId) || 0) + s.studySeconds));
  const best = [...totals].sort((a, b) => b[1] - a[1])[0];
  return best ? { name: best[0] === "free" ? "مذاكرة حرة" : (subjects.find((s) => s.id === best[0])?.name ?? "مادة محذوفة"), seconds: best[1] } : null;
}

/** نسبة ما أُنجز هذا الأسبوع من (المنجز هذا الأسبوع + المتبقي) */
export function weeklyRate(done, pending) {
  return done + pending ? Math.round((done / (done + pending)) * 100) : 0;
}
