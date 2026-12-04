// منطق النقاط: دوال نقية. كل رقم هنا مطبق أيضاً في firestore.rules
export const MISSION_XP = 10;
export const MISSIONS_PER_DAY = 5;
export const MIN_REWARD_SECONDS = 5 * 60;
const DAY_OFFSET = 2 * 3600000; // يوم ذاكر بتوقيت القاهرة (UTC+2)

export const PRICES = {
  "decor-lamp": 60, "decor-clock": 120, "decor-rug": 160, "decor-chair": 250, "decor-globe": 320, "decor-frame": 450,
  "wood-walnut": 100, "wood-white": 200, "wood-navy": 350,
  "wall-sage": 80, "wall-sky": 180, "wall-night": 280,
  showcase: 150,
};

export const ACHIEVEMENTS = {
  first_session: { name: "البداية", text: "أول جلسة مذاكرة", field: "sessions", at: 1 },
  sessions10: { name: "مثابر", text: "10 جلسات", field: "sessions", at: 10 },
  hours10: { name: "عشر ساعات", text: "10 ساعات مذاكرة", field: "studySeconds", at: 36000 },
  hours50: { name: "خمسون ساعة", text: "50 ساعة مذاكرة", field: "studySeconds", at: 180000 },
  first_mission: { name: "أول إنجاز", text: "أول محاضرة مكافأة", field: "missions", at: 1 },
  missions10: { name: "جامع الكتب", text: "10 محاضرات", field: "missions", at: 10 },
  missions25: { name: "أمين المكتبة", text: "25 محاضرة", field: "missions", at: 25 },
  streak3: { name: "ثلاثة أيام", text: "3 أيام متتالية", field: "bestStreak", at: 3 },
  streak7: { name: "أسبوع كامل", text: "7 أيام متتالية", field: "bestStreak", at: 7 },
  streak30: { name: "شهر كامل", text: "30 يوماً متتالياً", field: "bestStreak", at: 30 },
  xp1000: { name: "ألف نقطة", text: "اجمع 1000 نقطة", field: "xp", at: 1000 },
};

export const ZERO_SUMMARY = Object.freeze({
  xp: 0, spent: 0, owned: [], missions: 0, sessions: 0, studySeconds: 0, missionDay: 0, missionsToday: 0,
  studyDay: 0, dayStudy: 0, streak: 0, bestStreak: 0, goalDay: 0, lastReward: "",
});

export const millis = (t) => t?.toMillis?.() ?? Number(t);
export const dayNumber = (time) => Math.floor((millis(time) + DAY_OFFSET) / 86400000);

/** المستوى n يحتاج 50·n·(n−1) نقطة: 0، 100، 300، 600… */
export const levelStart = (level) => 50 * level * (level - 1);
export function levelInfo(xp) {
  let level = 1;
  while (xp >= levelStart(level + 1)) level++;
  return { level, into: xp - levelStart(level), size: levelStart(level + 1) - levelStart(level) };
}

export const currentStreak = (summary, now = Date.now()) => (summary && summary.studyDay >= dayNumber(now) - 1 ? summary.streak : 0);
export const goalBonus = (goalMinutes) => Math.min(Math.floor(goalMinutes / 2), 60);
export const rewardId = (action) => `${action.type}_${action.sourceId}`;

/** يحسب أثر مكافأة على الملخص. يرجع null إن لم تكن مستحقة. */
export function applyReward(summary, action, goalMinutes) {
  const { type, source } = action;
  let amount;
  let change;
  if (type === "mission") {
    const day = dayNumber(source.completedAt);
    if (source.status !== "done" || day < summary.missionDay) return null;
    const count = day === summary.missionDay ? summary.missionsToday + 1 : 1;
    if (count > MISSIONS_PER_DAY) return null;
    amount = MISSION_XP;
    change = { missionDay: day, missionsToday: count, missions: summary.missions + 1 };
  } else if (type === "session") {
    const seconds = source.studySeconds;
    if (seconds < MIN_REWARD_SECONDS) return null;
    const day = dayNumber(source.endedAt);
    const fresh = day >= summary.studyDay;
    const newDay = day > summary.studyDay;
    const streak = !newDay ? summary.streak : day === summary.studyDay + 1 ? summary.streak + 1 : 1;
    const bonus = newDay && streak >= 2 ? 5 * Math.min(streak, 7) : 0;
    amount = Math.floor(seconds / 60) + bonus;
    change = {
      studyDay: fresh ? day : summary.studyDay,
      dayStudy: !fresh ? summary.dayStudy : newDay ? seconds : summary.dayStudy + seconds,
      streak, bestStreak: Math.max(summary.bestStreak, streak),
      sessions: summary.sessions + 1, studySeconds: summary.studySeconds + seconds,
    };
  } else {
    if (Number(action.sourceId) !== summary.studyDay || summary.goalDay >= summary.studyDay || summary.dayStudy < goalMinutes * 60) return null;
    amount = goalBonus(goalMinutes);
    change = { goalDay: summary.studyDay };
  }
  return { amount, change: { ...change, xp: summary.xp + amount, lastReward: rewardId(action) } };
}

/** المكافأة التالية المستحقة، بالترتيب الزمني */
export function nextReward({ summary, rewarded, missions, sessions, goalMinutes, skip = new Set() }) {
  const usable = (action) => !rewarded.has(rewardId(action)) && !skip.has(rewardId(action)) && applyReward(summary, action, goalMinutes);
  const goal = { type: "goal", sourceId: String(summary.studyDay) };
  if (summary.studyDay && usable(goal)) return goal;
  return [
    ...sessions.map((s) => ({ type: "session", sourceId: s.id, source: s, time: millis(s.endedAt) })),
    ...missions.filter((m) => m.status === "done" && m.completedAt).map((m) => ({ type: "mission", sourceId: m.id, source: m, time: millis(m.completedAt) })),
  ].sort((a, b) => a.time - b.time).find(usable) ?? null;
}

export const newAchievements = (summary, unlocked) =>
  Object.keys(ACHIEVEMENTS).filter((id) => !unlocked.has(id) && summary[ACHIEVEMENTS[id].field] >= ACHIEVEMENTS[id].at);
