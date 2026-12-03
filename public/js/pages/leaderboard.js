import { h, fill } from "../ui/dom.js";
import { pageHead, field, bindForm, avatar } from "../ui/components.js";
import { openDialog, confirmDialog } from "../ui/dialog.js";
import { runWrite } from "../ui/write.js";
import { toast } from "../ui/toast.js";
import { UNKNOWN } from "../ui/people.js";
import { watchFriendsData, watchChallengesData, retryChallengesData } from "../core/friends-data.js";
import { loadProfiles, loadScores } from "../services/friends.service.js";
import { createChallenge, acceptChallenge, leaveChallenge, deleteChallenge } from "../services/challenges.service.js";
import { serverNow } from "../services/study.service.js";
import {
  periodId, periodLabel, periodPhase, nextPeriod, rankEntries, challengeStandings, challengeWinners, MAX_CHALLENGE_PEOPLE,
} from "../utils/social-logic.js";
import { validators } from "../utils/validators.js";
import { errorMessage } from "../utils/errors.js";

const view = { kind: "week" }; // يتذكر التبويب أثناء التنقل
const PHASE = { upcoming: "لم يبدأ", running: "جارٍ", ended: "انتهى" };
const ORDER = { running: 0, upcoming: 1, ended: 2 };

export function leaderboardPage({ state, onCleanup }) {
  const uid = state.user.uid;
  let alive = true;
  let friends = null;
  let challenges = null;
  let rankToken = 0;
  let challengeToken = 0;
  const profiles = new Map([[uid, state.profile]]);
  onCleanup(() => { alive = false; });
  const nameOf = (id) => (profiles.get(id) ?? UNKNOWN);
  const fail = (error) => toast(errorMessage(error), "error");
  const online = () => { if (navigator.onLine) return true; toast("هذه العملية تحتاج إلى اتصال بالإنترنت.", "error"); return false; };

  async function remember(ids) {
    const missing = ids.filter((id) => !profiles.has(id));
    if (missing.length) (await loadProfiles(missing)).forEach((p, id) => profiles.set(id, p));
  }

  // ===== الترتيب =====
  const rankBox = h("section", { class: "card" });
  const tabs = h("div", { class: "tabs", role: "group", "aria-label": "فترة الترتيب" },
    [["week", "هذا الأسبوع"], ["month", "هذا الشهر"]].map(([kind, label]) =>
      h("button", { type: "button", "data-kind": kind, onClick: () => { view.kind = kind; markTabs(); loadRank(); } }, label)));
  function markTabs() { tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.kind === view.kind))); }
  markTabs();
  const refresh = h("button", { class: "btn btn-ghost btn-small", type: "button", onClick: () => { loadRank(); loadChallenges(); } }, "تحديث");

  async function loadRank() {
    if (!friends) return;
    const mine = ++rankToken;
    const period = periodId(view.kind, serverNow());
    const ids = [uid, ...friends.friends.map((f) => f.uid)];
    if (!rankBox.querySelector(".rank-list")) fill(rankBox, h("div", { class: "loader", role: "status" }, h("span", { class: "spinner" }), "جارٍ حساب الترتيب…"));
    try {
      const [scores] = await Promise.all([loadScores(ids, period), remember(ids)]);
      if (!alive || mine !== rankToken) return;
      const ranked = rankEntries(ids.map((id) => ({ uid: id, name: nameOf(id).displayName, ...scores.get(id) })));
      fill(rankBox, 
        h("p", { class: "muted" }, `${view.kind === "week" ? "الأسبوع" : "الشهر"}: ${periodLabel(period)}`),
        h("ol", { class: "rank-list" }, ranked.map((e) => h("li", { class: `rank-row${e.uid === uid ? " me" : ""}`, "data-rank": e.rank },
          h("span", { class: "rank-no" }, String(e.rank)), avatar(nameOf(e.uid)),
          h("div", { class: "person-info" }, h("strong", {}, nameOf(e.uid).displayName), e.uid === uid && h("span", { class: "muted small" }, "أنت")),
          h("div", { class: "rank-score" }, h("strong", {}, String(e.points)), h("span", { class: "muted small" }, `نقطة · ${e.missions} محاضرة`))))),
        friends.friends.length ? null : h("p", { class: "notice" }, "ترتيبك وحدك الآن. ", h("a", { href: "#/friends" }, "أضف أصدقاءك"), " لتتنافسوا معاً."),
        h("details", {}, h("summary", {}, "كيف تُحسب النقاط؟"),
          h("p", { class: "muted" }, "نقاط الفترة هي مجموع المكافآت التي حصلت عليها فيها: 10 نقاط لكل محاضرة مكتملة (حتى 5 يومياً)، ونقطة لكل دقيقة مذاكرة، ومكافأة أيام الاستمرار، ومكافأة الهدف اليومي. لذلك لا يتفوق بساعات المؤقت وحدها. الأسبوع يبدأ يوم السبت، والتوقيت توقيت القاهرة (UTC+2).")));
    } catch (error) {
      console.error(error);
      if (alive && mine === rankToken) fill(rankBox, h("p", { class: "notice notice-danger" }, errorMessage(error)),
        h("button", { class: "btn btn-primary", type: "button", onClick: loadRank }, "إعادة المحاولة"));
    }
  }

  // ===== التحديات =====
  const challengeBox = h("div", { class: "stack" }, h("p", { class: "muted" }, "جارٍ التحميل…"));
  const newButton = h("button", { class: "btn btn-primary", type: "button", disabled: true, onClick: () => createDialog() }, "+ تحدٍ جديد");

  async function loadChallenges() {
    if (!challenges) return;
    const mine = ++challengeToken;
    const list = challenges.challenges;
    if (!list.length) { fill(challengeBox, h("section", { class: "card soon" }, h("p", { class: "muted" }, "لا توجد تحديات. أنشئ تحدياً مع أصدقائك لتتنافسوا على نقاط الأسبوع أو الشهر."))); return; }
    try {
      const [rows] = await Promise.all([
        Promise.all(list.map(async (c) => ({ c, scores: await loadScores(c.members, c.period) }))),
        remember([...new Set(list.flatMap((c) => c.participants))]),
      ]);
      if (!alive || mine !== challengeToken) return;
      const now = serverNow();
      rows.sort((a, b) => ORDER[periodPhase(a.c.period, now)] - ORDER[periodPhase(b.c.period, now)] || b.c.period.localeCompare(a.c.period) || a.c.title.localeCompare(b.c.title, "ar"));
      fill(challengeBox, ...rows.map(({ c, scores }) => card(c, scores, now)));
    } catch (error) {
      console.error(error);
      if (alive && mine === challengeToken) fill(challengeBox, h("p", { class: "notice notice-danger" }, errorMessage(error)));
    }
  }

  function card(c, scores, now) {
    const phase = periodPhase(c.period, now);
    const { ranked, pending } = challengeStandings(c, scores, new Map([...profiles].map(([id, p]) => [id, p ?? UNKNOWN])));
    const winners = challengeWinners(ranked, phase);
    const invited = !c.members.includes(uid);
    const actions = invited
      ? [h("button", { class: "btn btn-primary btn-small", type: "button", onClick: () => online() && runWrite(acceptChallenge(uid, c.id), "انضممت إلى التحدي.") }, "قبول التحدي"),
        h("button", { class: "btn btn-ghost btn-small", type: "button", onClick: () => online() && runWrite(leaveChallenge(uid, c.id), "رفضت التحدي.") }, "رفض")]
      : c.creatorId === uid
        ? [h("button", { class: "btn btn-ghost btn-small", type: "button", onClick: () => confirmDialog("حذف التحدي", "سيُحذف التحدي لجميع المشاركين.", "حذف", () => online() && runWrite(deleteChallenge(c.id), "حُذف التحدي.")) }, "حذف التحدي")]
        : [h("button", { class: "btn btn-ghost btn-small", type: "button", onClick: () => confirmDialog("الانسحاب", "ستخرج من هذا التحدي.", "انسحاب", () => online() && runWrite(leaveChallenge(uid, c.id), "انسحبت من التحدي.")) }, "انسحاب")];
    return h("section", { class: "card challenge", "data-phase": phase },
      h("div", { class: "challenge-head" }, h("h3", {}, c.title), h("span", { class: `badge${phase === "running" ? "" : " state-break"}` }, PHASE[phase])),
      h("p", { class: "muted small" }, `${periodLabel(c.period)} · أنشأه ${nameOf(c.creatorId).displayName}`),
      invited ? h("p", { class: "notice" }, "دُعيت إلى هذا التحدي. اقبل لتظهر نتيجتك.") : h("ol", { class: "rank-list" }, ranked.map((e) =>
        h("li", { class: `rank-row${e.uid === uid ? " me" : ""}`, "data-rank": e.rank },
          h("span", { class: "rank-no" }, String(e.rank)), avatar(nameOf(e.uid)),
          h("div", { class: "person-info" }, h("strong", {}, nameOf(e.uid).displayName), e.uid === uid && h("span", { class: "muted small" }, "أنت")),
          h("div", { class: "rank-score" }, h("strong", {}, String(e.points)), h("span", { class: "muted small" }, "نقطة"))))),
      winners.length ? h("p", { class: "winner" }, `🏆 ${winners.length > 1 ? "الفائزون" : "الفائز"}: ${winners.map((w) => nameOf(w.uid).displayName).join("، ")}`) : null,
      pending.length && !invited ? h("p", { class: "muted small" }, `بانتظار الرد: ${pending.map((id) => nameOf(id).displayName).join("، ")}`) : null,
      h("div", { class: "actions" }, actions));
  }

  async function createDialog() {
    if (!online()) return;
    const list = friends?.friends ?? [];
    if (!list.length) { openDialog("تحدٍ جديد", () => h("div", {}, h("p", {}, "التحديات بين الأصدقاء. أضف صديقاً أولاً."), h("a", { class: "btn btn-primary", href: "#/friends" }, "الأصدقاء"))); return; }
    try { await remember(list.map((f) => f.uid)); } catch (error) { fail(error); return; }
    const now = serverNow();
    const options = [[periodId("week", now), "هذا الأسبوع"], [nextPeriod(periodId("week", now)), "الأسبوع القادم"], [periodId("month", now), "هذا الشهر"], [nextPeriod(periodId("month", now)), "الشهر القادم"]];
    openDialog("تحدٍ جديد", (close) => {
      const title = field({ name: "challengeTitle", label: "اسم التحدي", maxlength: 60, validate: validators.challengeTitle });
      const period = field({
        name: "period", label: "الفترة", value: options[0][0],
        control: { tag: "select", children: options.map(([id, label]) => h("option", { value: id }, `${label} (${periodLabel(id)})`)) },
      });
      const boxes = list.map((f) => h("label", { class: "check" }, h("input", { type: "checkbox", value: f.uid }), nameOf(f.uid).displayName));
      const form = h("form", {}, title.el, period.el, h("h3", {}, `ادعُ أصدقاءك (حتى ${MAX_CHALLENGE_PEOPLE - 1})`), boxes,
        h("p", { class: "muted small" }, "تُحسب النقاط من أول الفترة حتى لو أنشأت التحدي في منتصفها. اختر «القادم» لبداية متساوية للجميع."),
        h("button", { class: "btn btn-primary btn-block", type: "submit" }, "إنشاء التحدي"));
      bindForm(form, [title], async () => {
        const chosen = [...form.querySelectorAll("input[type=checkbox]:checked")].map((i) => i.value);
        if (!chosen.length) throw Object.assign(new Error("few"), { code: "challenge/few" });
        if (chosen.length > MAX_CHALLENGE_PEOPLE - 1) throw Object.assign(new Error("many"), { code: "challenge/many" });
        await createChallenge(uid, { title: title.input.value.trim(), period: period.input.value, friends: chosen });
        toast("أُنشئ التحدي وأُرسلت الدعوات.");
        close();
      }, fail);
      return form;
    });
  }

  onCleanup(watchFriendsData(uid, (data) => {
    if (data.status === "loading") return;
    if (data.status === "error") { fill(rankBox, h("p", { class: "notice notice-danger" }, errorMessage(data.error))); return; }
    const same = friends && friends.friends.map((f) => f.uid).sort().join() === data.friends.map((f) => f.uid).sort().join();
    friends = data;
    newButton.disabled = false;
    if (!same) loadRank();
  }));
  onCleanup(watchChallengesData(uid, (data) => {
    if (data.status === "loading") return;
    if (data.status === "error") { fill(challengeBox, h("section", { class: "card soon" }, h("p", {}, errorMessage(data.error)), h("button", { class: "btn btn-primary", type: "button", onClick: () => retryChallengesData(uid) }, "إعادة المحاولة"))); return; }
    challenges = data;
    loadChallenges();
  }));

  return h("div", {},
    pageHead("المتصدرون", "رتّب نفسك بين أصدقائك بنقاط الأسبوع والشهر، وتحدَّهم."),
    h("div", { class: "actions toolbar" }, tabs, refresh),
    rankBox,
    h("div", { class: "section-head" }, h("h2", {}, "تحدياتي"), newButton),
    challengeBox);
}
