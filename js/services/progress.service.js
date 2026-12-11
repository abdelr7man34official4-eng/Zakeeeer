import { getFirebase } from "../firebase/init.js";
import { ZERO_SUMMARY, PRICES, applyReward, rewardId } from "../utils/xp-logic.js";
import { weekId, monthId, scoreId, nearBoundary } from "../utils/social-logic.js";
import { serverNow } from "./study.service.js";
import { isOfflineError, withTimeout } from "../utils/net.js";

const fail = (code) => Object.assign(new Error(code), { code });

async function context(uid) {
  const { db, fs } = await getFirebase();
  return {
    db, fs,
    summary: fs.doc(db, "users", uid, "progress", "summary"),
    reward: (id) => fs.doc(db, "users", uid, "rewards", id),
  };
}

export async function watchProgress(uid, onChange, onError) {
  const { db, fs, summary } = await context(uid);
  // إنشاء الملخص لأول مرة يحتاج السيرفر؛ بدون إنترنت نقرأ النسخة المحفوظة على الجهاز
  if (navigator.onLine) {
    try {
      await withTimeout(fs.runTransaction(db, async (tx) => {
        if (!(await tx.get(summary)).exists()) tx.set(summary, { ...ZERO_SUMMARY, owned: [], updatedAt: fs.serverTimestamp() });
      }), 12000);
    } catch (error) { if (!isOfflineError(error)) throw error; }
  }
  const data = {};
  const confirmed = {};
  const emit = () => {
    if (data.summary && data.rewards && data.achievements) onChange({ ...data, confirmed: Object.values(confirmed).every(Boolean) });
  };
  const watch = (name, ref, read) => fs.onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
    if (!data[name] && snap.metadata.fromCache && navigator.onLine) return; // بدون إنترنت لن يصل رد السيرفر، فنعرض المحفوظ
    data[name] = read(snap);
    confirmed[name] = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
    emit();
  }, onError);
  const list = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
  const stops = [
    watch("summary", summary, (snap) => snap.data({ serverTimestamps: "estimate" })),
    watch("rewards", fs.collection(db, "users", uid, "rewards"), list),
    watch("achievements", fs.collection(db, "users", uid, "achievements"), list),
  ];
  return () => stops.forEach((stop) => stop());
}

/**
 * معاملة واحدة: المكافأة + الرصيد + نقاط الأسبوع ونقاط الشهر. المعرف الثابت يمنع التكرار.
 * نقاط الفترة = مجموع قيم المكافآت (مهام + دقائق مذاكرة + استمرار + هدف يومي)، فلا تعتمد على ساعات المؤقت وحدها.
 */
export async function claimReward(uid, action, goalMinutes) {
  const { db, fs, summary, reward } = await context(uid);
  const id = rewardId(action);
  const now = serverNow();
  // قرب بداية أسبوع أو شهر: القواعد تحسب الفترة بوقت السيرفر، فننتظر ثواني بدل المخاطرة بالرفض
  if (nearBoundary(now)) throw Object.assign(new Error("boundary"), { code: "unavailable" });
  const periods = [weekId(now), monthId(now)];
  const score = (period) => fs.doc(db, "scores", scoreId(period, uid));
  return fs.runTransaction(db, async (tx) => {
    const current = (await tx.get(summary)).data();
    if ((await tx.get(reward(id))).exists()) return null;
    const previous = await Promise.all(periods.map(async (p) => { const s = await tx.get(score(p)); return s.exists() ? s.data() : { points: 0, missions: 0 }; }));
    const result = applyReward(current, action, goalMinutes);
    if (!result) return null;
    tx.set(reward(id), { type: action.type, sourceId: action.sourceId, amount: result.amount, createdAt: fs.serverTimestamp() });
    tx.update(summary, { ...result.change, updatedAt: fs.serverTimestamp() });
    periods.forEach((period, i) => tx.set(score(period), {
      uid, period, points: previous[i].points + result.amount, missions: previous[i].missions + (action.type === "mission" ? 1 : 0),
      lastReward: id, updatedAt: fs.serverTimestamp(),
    }));
    return { amount: result.amount, before: current.xp, after: result.change.xp };
  });
}

export async function unlockAchievement(uid, id) {
  const { db, fs } = await getFirebase();
  const ref = fs.doc(db, "users", uid, "achievements", id);
  return fs.runTransaction(db, async (tx) => {
    if ((await tx.get(ref)).exists()) return false;
    tx.set(ref, { unlockedAt: fs.serverTimestamp() });
    return true;
  });
}

export async function buyItem(uid, item) {
  const { db, fs, summary } = await context(uid);
  await fs.runTransaction(db, async (tx) => {
    const current = (await tx.get(summary)).data();
    if (current.owned.includes(item)) throw fail("shop/owned");
    if (current.xp - current.spent < PRICES[item]) throw fail("shop/poor");
    tx.update(summary, { owned: [...current.owned, item], spent: current.spent + PRICES[item], updatedAt: fs.serverTimestamp() });
  });
}
