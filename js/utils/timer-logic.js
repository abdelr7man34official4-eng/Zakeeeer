// حساب الوقت: دوال نقية. نفس الحدود مطبقة في firestore.rules
export const MAX_SEGMENT = 90 * 60;   // أقصى وقت متواصل يُحتسب دون تفاعل
export const MAX_SESSION = 6 * 3600;  // أقصى مدة مذاكرة في الجلسة
export const MIN_SESSION = 60;        // أقل مدة تُسجَّل

const millis = (t) => t?.toMillis?.() ?? Number(t);

export function segmentSeconds(timer, now) {
  const seconds = Math.floor((now - millis(timer.segmentStartedAt)) / 1000);
  return Math.min(Math.max(seconds || 0, 0), MAX_SEGMENT);
}

/** إجمالي المذاكرة والاستراحة حتى اللحظة now (بتوقيت السيرفر) */
export function totals(timer, now) {
  const extra = segmentSeconds(timer, now);
  const add = (base, active) => Math.min(base + (active ? extra : 0), MAX_SESSION);
  return {
    study: add(timer.studySeconds, timer.state === "running"),
    rest: add(timer.breakSeconds, timer.state === "break"),
    segment: extra,
    capped: timer.state === "running" && (extra >= MAX_SEGMENT || timer.studySeconds + extra >= MAX_SESSION),
  };
}

export function formatClock(seconds) {
  const two = (n) => String(n).padStart(2, "0");
  return `${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
}

export function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes} دقيقة`;
  return `${hours} ساعة${minutes % 60 ? ` و${minutes % 60} دقيقة` : ""}`;
}

export const sumStudy = (sessions) => sessions.reduce((sum, s) => sum + s.studySeconds, 0);

/** جلسات انتهت في نفس اليوم المحلي */
export function sessionsOfDay(sessions, now = new Date()) {
  const day = now.toDateString();
  return sessions.filter((s) => new Date(millis(s.endedAt)).toDateString() === day);
}

export const newestFirst = (sessions) => [...sessions].sort((a, b) => millis(b.endedAt) - millis(a.endedAt));
