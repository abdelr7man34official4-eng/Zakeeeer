import { h } from "../ui/dom.js";
import { plannerPage, promptDialog } from "../ui/planner/kit.js";
import { workoutsOf, workoutMinutes, weekKeys, AR_WEEKDAYS_SHORT, WORKOUT_TYPES, newId, formatDay } from "../utils/planner-logic.js";

export const plannerFitnessPage = (props) => plannerPage(props, "/planner/fitness", ({ doc, save, today }) => {
  const days = doc.days ?? {};
  const week = weekKeys(today);
  const minutes = week.map((k) => workoutMinutes(days[k]));
  const peak = Math.max(30, ...minutes);
  const month = Object.entries(days).filter(([k]) => k.slice(0, 7) === today.slice(0, 7)).reduce((s, [, d]) => s + workoutMinutes(d), 0);
  const sessions = Object.entries(days).reduce((s, [, d]) => s + workoutsOf(d).length, 0);

  const add = () => promptDialog("تمرين جديد", [
    { name: "type", label: "النوع", options: WORKOUT_TYPES.map((t) => [t, t]), value: "يوغا" },
    { name: "min", label: "المدة بالدقايق", type: "number", min: 1, max: 600, value: 30, required: true },
    { name: "note", label: "ملاحظة (اختياري)", max: 60 },
  ], "سجّل", ({ type, min, note }) => save([{ path: ["days", today, "work", newId()], value: { type, min: Math.round(min), note, o: Date.now() } }]));

  const todays = workoutsOf(days[today]);
  return [
    h("div", { class: "pl-card-head" }, h("h2", {}, "نشاطك البدني"), h("button", { class: "btn btn-primary", type: "button", onClick: add }, "+ سجّل تمرين")),
    h("div", { class: "pl-stats" },
      h("div", { class: "pl-card pl-stat" }, h("strong", {}, `${minutes.reduce((a, b) => a + b, 0)} د`), h("span", { class: "muted" }, "هذا الأسبوع")),
      h("div", { class: "pl-card pl-stat" }, h("strong", {}, `${month} د`), h("span", { class: "muted" }, "هذا الشهر")),
      h("div", { class: "pl-card pl-stat" }, h("strong", {}, `${sessions}`), h("span", { class: "muted" }, "تمرين في السنة"))),
    h("section", { class: "pl-card" }, h("h2", {}, "الأسبوع"),
      h("div", { class: "pl-weekbars", role: "img", "aria-label": `دقائق التمرين: ${minutes.join("، ")}` }, week.map((k, i) =>
        h("div", { class: `pl-wbar${k === today ? " is-today" : ""}` }, h("span", { class: "muted small" }, minutes[i] ? String(minutes[i]) : ""), h("i", { style: `height:${(minutes[i] / peak) * 100}%` }), h("span", { class: "small" }, AR_WEEKDAYS_SHORT[i]))))),
    h("section", { class: "pl-card" }, h("h2", {}, `تمارين ${formatDay(today)}`),
      todays.length ? h("ul", { class: "pl-steps" }, todays.map((w) => h("li", {}, h("span", {}, `${w.type} · ${w.min} دقيقة${w.note ? " · " + w.note : ""}`),
        h("button", { class: "pl-x", type: "button", "aria-label": "حذف التمرين", onClick: () => save([{ path: ["days", today, "work", w.id], remove: true }]) }, "×"))))
        : h("p", { class: "pl-empty small" }, "لسه مسجلتش تمرين النهارده. حتى ١٠ دقايق يوغا بتفرق.")),
  ];
});
