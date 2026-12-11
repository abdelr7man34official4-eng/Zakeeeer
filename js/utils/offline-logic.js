// منطق المذاكرة بدون إنترنت: دوال نقية (لا تلمس الشبكة ولا التخزين).
// المؤقت المحلي يستخدم نفس حدود المؤقت العادي (90 دقيقة متواصلة، 6 ساعات للجلسة، دقيقة كحد أدنى).
import { totals, MIN_SESSION } from "./timer-logic.js";

export const FREE_ID = "free";            // معرف المذاكرة الحرة (بدون محاضرة)
export const FREE_TITLE = "مذاكرة حرة";

const millis = (t) => t?.toMillis?.() ?? Number(t);

/** مهمة وهمية للمذاكرة الحرة، بنفس شكل المهمة حتى يمر بها نفس مسار البدء */
export function freeMission({ title = "", subjectId = "" } = {}) {
  const clean = String(title).trim().slice(0, 60);
  return { id: FREE_ID, title: clean || FREE_TITLE, subjectId: subjectId || FREE_ID };
}

export function makeLocalTimer({ sessionId, mission, now }) {
  return {
    sessionId, missionId: mission.id, missionTitle: mission.title, subjectId: mission.subjectId,
    state: "running", startedAt: now, segmentStartedAt: now, studySeconds: 0, breakSeconds: 0, local: true,
  };
}

/** يحوّل مؤقتاً جاء من السيرفر إلى مؤقت محلي بنفس المعرف والأرقام، ليكمل العد بدون إنترنت */
export function adoptServerTimer(timer) {
  if (timer.local) return timer;
  return {
    sessionId: timer.sessionId, missionId: timer.missionId, missionTitle: timer.missionTitle, subjectId: timer.subjectId,
    state: timer.state, startedAt: millis(timer.startedAt), segmentStartedAt: millis(timer.segmentStartedAt),
    studySeconds: timer.studySeconds, breakSeconds: timer.breakSeconds, local: true, adopted: true,
  };
}

/** نفس منطق changeState في السيرفر: نثبّت ما تراكم حتى الآن ثم نبدأ مقطعاً جديداً */
export function changeLocalState(timer, state, now) {
  if (timer.state === state) return timer;
  const { study, rest } = totals(timer, now);
  return { ...timer, state, studySeconds: study, breakSeconds: rest, segmentStartedAt: now };
}

/** سجل الجلسة المنتهية. يرمي study/too-short إن كانت المذاكرة أقل من دقيقة */
export function toRecord(timer, now) {
  const { study, rest } = totals(timer, now);
  if (study < MIN_SESSION) throw Object.assign(new Error("study/too-short"), { code: "study/too-short" });
  return {
    missionId: timer.missionId, missionTitle: timer.missionTitle, subjectId: timer.subjectId,
    studySeconds: study, breakSeconds: rest, startedAt: millis(timer.startedAt),
  };
}
