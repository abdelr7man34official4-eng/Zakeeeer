import { h } from "./dom.js";
import { watchProgressData, retryProgressData } from "../core/progress-data.js";
import { levelInfo, currentStreak, ACHIEVEMENTS, millis } from "../utils/xp-logic.js";
import { errorMessage } from "../utils/errors.js";

const KINDS = { mission: "إكمال محاضرة", session: "جلسة مذاكرة", goal: "الهدف اليومي" };

/** بطاقة المستوى، ومع details تعرض الإنجازات وآخر المكافآت */
export function progressSection(uid, onCleanup, { details = false } = {}) {
  const box = h("div", { class: "stack" }, h("section", { class: "card" }, h("p", { class: "muted" }, "جارٍ تحميل نقاطك…")));
  onCleanup(watchProgressData(uid, (data) => {
    if (data.status === "loading") return;
    if (data.status === "error") {
      box.replaceChildren(h("section", { class: "card" }, h("p", { class: "notice notice-danger" }, errorMessage(data.error)),
        h("button", { class: "btn btn-ghost", type: "button", onClick: () => retryProgressData(uid) }, "إعادة المحاولة")));
      return;
    }
    const { summary, achievements, rewards } = data;
    const { level, into, size } = levelInfo(summary.xp);
    const unlocked = new Set(achievements.map((a) => a.id));
    box.replaceChildren(...[
      h("section", { class: "card level" },
        h("h2", {}, `المستوى ${level}`),
        h("progress", { max: size, value: into, "aria-label": "التقدم نحو المستوى التالي" }),
        h("p", { class: "muted" }, `${into} من ${size} نقطة للمستوى ${level + 1}`),
        h("p", {}, `⭐ الرصيد: ${summary.xp - summary.spent} · 🔥 الاستمرارية: ${currentStreak(summary)} يوم`)),
      details && h("section", { class: "card" }, h("h2", {}, `إنجازاتك (${unlocked.size} من ${Object.keys(ACHIEVEMENTS).length})`),
        h("div", { class: "achievements" }, Object.entries(ACHIEVEMENTS).map(([id, a]) =>
          h("div", { class: `achievement${unlocked.has(id) ? " unlocked" : ""}` }, h("strong", {}, `${unlocked.has(id) ? "🏅" : "🔒"} ${a.name}`), h("span", {}, a.text))))),
      details && h("section", { class: "card" }, h("h2", {}, "آخر المكافآت"),
        rewards.length
          ? h("ul", { class: "next-list" }, [...rewards].sort((a, b) => millis(b.createdAt) - millis(a.createdAt)).slice(0, 8)
            .map((r) => h("li", {}, h("span", {}, KINDS[r.type]), h("strong", { dir: "ltr" }, `+${r.amount}`))))
          : h("p", { class: "muted" }, "أكمل مهمة أو جلسة (5 دقائق فأكثر) لتحصل على أول مكافأة.")),
    ].filter(Boolean));
  }));
  return box;
}
