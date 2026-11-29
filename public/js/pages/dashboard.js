import { h } from "../ui/dom.js";
import { pageHead, bookcase } from "../ui/components.js";
import { watchStudy } from "../core/study-data.js";
import { sortMissions, dueLabel, todayString } from "../utils/mission-logic.js";
import { watchSessionData } from "../core/session-data.js";
import { sumStudy, sessionsOfDay, formatDuration } from "../utils/timer-logic.js";
import { errorMessage } from "../utils/errors.js";

export function dashboardPage({ state, onCleanup }) {
  const { user, profile, settings } = state;
  const next = h("div", {}, h("p", { class: "muted" }, "جارٍ التحميل…"));

  onCleanup(watchStudy(user.uid, (data) => {
    if (data.status === "loading") return;
    if (data.status === "error") { next.replaceChildren(h("p", { class: "notice notice-danger" }, errorMessage(data.error))); return; }
    const today = todayString();
    const pending = sortMissions(data.missions.filter((m) => m.status !== "done"), "priority", today);
    next.replaceChildren(
      h("p", {}, `مهام غير مكتملة: ${pending.length} · مكتملة: ${data.missions.length - pending.length}`),
      h("ul", { class: "next-list" }, pending.slice(0, 3).map((m) =>
        h("li", {}, h("strong", {}, m.title), h("span", { class: "muted" }, dueLabel(m, today))))),
      h("a", { class: "btn btn-primary", href: "#/missions" }, pending.length ? "كل المهام" : "أضف مهمة"));
  }));

  const today = h("div", {}, h("p", { class: "muted" }, "جارٍ التحميل…"));
  onCleanup(watchSessionData(user.uid, (data) => {
    if (data.status === "loading") return;
    if (data.status === "error") { today.replaceChildren(h("p", { class: "notice notice-danger" }, errorMessage(data.error))); return; }
    const seconds = sumStudy(sessionsOfDay(data.sessions));
    const goal = settings.dailyGoalMinutes * 60;
    today.replaceChildren(...[
      data.timer && h("p", { class: "notice" }, `لديك جلسة جارية: ${data.timer.missionTitle}`),
      h("p", {}, `${formatDuration(seconds)} من ${settings.dailyGoalMinutes} دقيقة`),
      h("progress", { max: goal, value: Math.min(seconds, goal), "aria-label": "تقدم الهدف اليومي" }),
      seconds >= goal && h("p", {}, "حققت هدفك اليوم 🎯"),
      h("div", { class: "actions" },
        h("a", { class: "btn btn-primary", href: "#/study" }, data.timer ? "العودة للجلسة" : "ابدأ المذاكرة"),
        h("a", { class: "btn btn-ghost", href: "#/settings" }, "تعديل الهدف")),
    ].filter(Boolean));
  }));

  return h("div", {},
    pageHead(`أهلاً، ${profile.displayName}`, "ما الذي ستنجزه اليوم؟"),
    h("div", { class: "split" },
      h("div", { class: "stack" },
        h("section", { class: "card" }, h("h2", {}, "التالي في قائمتك"), next),
        h("section", { class: "card" }, h("h2", {}, "مكتبتك"),
          bookcase({ books: 0, shelves: 1, locked: 2, label: "مكتبة فارغة برف مفتوح ورفين مقفلين" }),
          h("p", { class: "muted", style: "margin-top:1rem" }, "ستتحول المهام المكتملة إلى كتب عند تفعيل المكتبة في المرحلة 4."))),
      h("div", { class: "stack" },
        h("section", { class: "card" }, h("h2", {}, "هدفك اليومي"), today),
        h("section", { class: "card" }, h("h2", {}, "ملفك"),
          h("p", { class: "muted" }, profile.major ? "يمكنك تعديل ملفك في أي وقت." : "أضف جامعتك وتخصصك."),
          h("a", { class: "btn btn-ghost", href: "#/profile" }, "فتح ملفي")))));
}
