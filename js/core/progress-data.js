import { watchProgress, claimReward, unlockAchievement } from "../services/progress.service.js";
import { createLiveStore } from "./live-store.js";
import { watchStudy } from "./study-data.js";
import { watchSessionData } from "./session-data.js";
import { state, subscribe } from "./store.js";
import { nextReward, newAchievements, rewardId, levelInfo, ACHIEVEMENTS } from "../utils/xp-logic.js";
import { toast } from "../ui/toast.js";

const store = createLiveStore(watchProgress, { summary: null, rewards: [], achievements: [], confirmed: false });
export const { watch: watchProgressData, retry: retryProgressData } = store;

let stops = [];

export function stopRewards() {
  stops.splice(0).forEach((stop) => stop());
  store.reset();
}

/** يمنح المكافآت المستحقة واحدة واحدة من البيانات المؤكدة */
export function startRewards(uid) {
  stopRewards();
  let study;
  let log;
  let progress;
  let busy = false;
  let again = false;
  let active = true;
  let stopped = false;
  let gained = 0;
  let level = null;
  const skip = new Set(); // ما رفضه السيرفر لا نعيد طلبه

  async function run() {
    if (busy) { again = true; return; }
    if (!active || !study?.confirmed || !log?.confirmed || !progress?.confirmed || !state.settings) return;
    const goalMinutes = state.settings.dailyGoalMinutes;
    const action = nextReward({
      summary: progress.summary, rewarded: new Set(progress.rewards.map((r) => r.id)),
      missions: study.missions, sessions: log.sessions, goalMinutes, skip,
    });
    const achievement = action ? null : newAchievements(progress.summary, new Set(progress.achievements.map((a) => a.id))).find((id) => !skip.has(id));
    if (!action && !achievement) {
      if (gained) toast(`⭐ حصلت على ${gained} نقطة.`);
      if (level && levelInfo(progress.summary.xp).level > level) toast(`🎉 وصلت إلى المستوى ${levelInfo(progress.summary.xp).level}!`);
      gained = 0;
      level = levelInfo(progress.summary.xp).level;
      return;
    }
    level ??= levelInfo(progress.summary.xp).level;
    busy = true;
    try {
      if (action) gained += (await claimReward(uid, action, goalMinutes))?.amount ?? 0;
      else if (await unlockAchievement(uid, achievement)) toast(`🏅 إنجاز جديد: ${ACHIEVEMENTS[achievement].name}`);
    } catch (error) {
      console.error(error);
      if (error.code === "permission-denied") skip.add(action ? rewardId(action) : achievement);
      else active = false; // خطأ اتصال: نتوقف حتى تصل بيانات جديدة
    } finally {
      busy = false;
      if (!active && !stopped) setTimeout(() => { if (!stopped) { active = true; run(); } }, 15000);
      else if (again) { again = false; run(); }
    }
  }

  stops = [
    watchStudy(uid, (data) => { study = data; run(); }),
    watchSessionData(uid, (data) => { log = data; run(); }),
    store.watch(uid, (data) => { progress = data; run(); }),
    subscribe(() => run()),
    () => { active = false; stopped = true; },
  ];
}
