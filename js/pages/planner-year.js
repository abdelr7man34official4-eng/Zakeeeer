import { h } from "../ui/dom.js";
import { plannerPage } from "../ui/planner/kit.js";
import { donutSvg } from "../ui/planner/art.js";
import {
  PLANNER_YEAR, AR_MONTHS, AR_WEEKDAYS_SHORT, AREAS, monthGrid, dayScore, heatLevel, totalXp, levelOf, balance, moodAverage, sleepAverage,
  orderedHabits, bestStreak, dayOfYear, daysInYear, habitDone, MOODS,
} from "../utils/planner-logic.js";

const AREA_COLORS = { body: "#e0866b", mind: "#5c8fa8", soul: "#9a7fc4", work: "#d9a441" };

export const plannerYearPage = (props) => plannerPage(props, "/planner/year", ({ doc, today }) => {
  const days = doc.days ?? {}, habits = doc.habits ?? {};
  const xp = totalXp(days, habits);
  const list = orderedHabits(habits);
  const checkins = Object.values(days).reduce((n, d) => n + list.filter((x) => habitDone(x, d, x.id)).length, 0);
  const best = Math.max(0, ...list.map((x) => bestStreak(x, x.id, days)));
  const mood = moodAverage(days), sleep = sleepAverage(days);
  const bal = balance(days, habits, today);
  const elapsed = Math.min(daysInYear(), Math.max(0, dayOfYear(today > `${PLANNER_YEAR}-12-31` ? `${PLANNER_YEAR}-12-31` : today < `${PLANNER_YEAR}-01-01` ? `${PLANNER_YEAR}-01-01` : today)));

  const stat = (label, value) => h("div", { class: "pl-card pl-stat" }, h("strong", {}, value), h("span", { class: "muted" }, label));
  return [
    h("div", { class: "pl-stats" },
      stat("نقاط السنة", `${xp}`), stat("المستوى", `${levelOf(xp)}`), stat("مرات إنجاز العادات", `${checkins}`),
      stat("أطول سلسلة", `${best} يوم`), stat("متوسط المزاج", mood ? `${MOODS[Math.round(mood) - 1][0]} ${mood.toFixed(1)}` : "—"), stat("متوسط النوم", sleep ? `${sleep.toFixed(1)} ساعة` : "—")),
    h("section", { class: "pl-card" },
      h("div", { class: "pl-card-head" }, h("h2", {}, `سنة ${PLANNER_YEAR}`), h("span", { class: "muted" }, `يوم ${elapsed} من ${daysInYear()}`)),
      h("div", { class: "pl-bar", role: "progressbar", "aria-valuenow": String(elapsed), "aria-valuemin": "0", "aria-valuemax": String(daysInYear()), "aria-label": "تقدم السنة" }, h("i", { style: `width:${(elapsed / daysInYear()) * 100}%` })),
      h("div", { class: "pl-months" }, AR_MONTHS.map((name, m) => {
        const g = monthGrid(PLANNER_YEAR, m);
        return h("div", { class: "pl-month" }, h("h3", {}, name),
          h("div", { class: "pl-mgrid", role: "grid", "aria-label": name },
            AR_WEEKDAYS_SHORT.map((d) => h("span", { class: "pl-wd", "aria-hidden": "true" }, d)),
            Array.from({ length: g.offset }, () => h("span", { "aria-hidden": "true" })),
            g.days.map((key) => {
              const lvl = heatLevel(dayScore(days[key], habits));
              return h("a", { class: `pl-day l${lvl}${key === today ? " is-today" : ""}`, href: `#/planner?d=${key}`, "aria-label": `${key}${lvl ? `، مستوى إنجاز ${lvl} من 4` : ""}` }, String(Number(key.slice(8))));
            })));
      })),
      h("div", { class: "pl-legend muted small" }, "أقل", [0, 1, 2, 3, 4].map((l) => h("i", { class: `pl-day l${l}` })), "أكتر")),
    h("section", { class: "pl-card pl-balance" },
      h("h2", {}, "توازن الحياة (آخر ٣٠ يوم)"),
      h("div", { class: "pl-balance-body" }, donutSvg(bal, AREA_COLORS),
        h("ul", { class: "pl-legend-list" }, Object.entries(AREAS).map(([k, label]) =>
          h("li", {}, h("i", { style: `background:${AREA_COLORS[k]}` }), label, h("strong", {}, bal[k] == null ? "بدون عادات" : `${Math.round(bal[k] * 100)}٪`))))),
      h("p", { class: "muted small" }, "كل مجال بيتحسب من عاداتك المربوطة بيه. لو مجال فاضي، اربط بيه عادة.")),
  ];
});
