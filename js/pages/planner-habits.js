import { h } from "../ui/dom.js";
import { confirmDialog } from "../ui/dialog.js";
import { plannerPage, promptDialog } from "../ui/planner/kit.js";
import { orderedHabits, streak, bestStreak, AREAS, TILE_COLORS, SUGGESTED_HABITS, newId, habitGoal } from "../utils/planner-logic.js";

const COLOR_NAMES = { peach: "خوخي", sky: "سماوي", mint: "نعناعي", lilac: "بنفسجي", butter: "أصفر", rose: "وردي", sand: "رملي" };
const MAX_HABITS = 14;

export const plannerHabitsPage = (props) => plannerPage(props, "/planner/habits", ({ doc, save, today }) => {
  const list = orderedHabits(doc.habits);
  const have = new Set(list.map((x) => x.name));

  const form = (title, initial, onDone) => promptDialog(title, [
    { name: "name", label: "اسم العادة", value: initial.name, required: true, max: 40, placeholder: "مثلاً: مراجعة محاضرة" },
    { name: "emoji", label: "رمز (اختياري)", value: initial.emoji ?? "", max: 4, placeholder: "📖" },
    { name: "color", label: "اللون", options: TILE_COLORS.map((c) => [c, COLOR_NAMES[c]]), value: initial.color ?? "sky" },
    { name: "area", label: "المجال", options: Object.entries(AREAS), value: initial.area ?? "mind" },
    { name: "kind", label: "النوع", options: [["check", "مرة واحدة في اليوم"], ["count", "عدّاد له هدف"]], value: initial.kind ?? "check" },
    { name: "goal", label: "الهدف اليومي (للعدّاد)", type: "number", min: 1, max: 100000, value: initial.goal ?? 1 },
  ], "حفظ", (v) => onDone({ ...v, goal: v.kind === "count" ? Math.max(1, Math.round(v.goal || 1)) : 1 }));

  const add = () => {
    if (list.length >= MAX_HABITS) return;
    form("عادة جديدة", {}, (v) => save([{ path: ["habits", newId()], value: { ...v, order: list.length } }]));
  };

  return [
    h("div", { class: "pl-card-head" }, h("h2", {}, `عاداتك (${list.length})`),
      h("button", { class: "btn btn-primary", type: "button", disabled: list.length >= MAX_HABITS, onClick: add }, "+ عادة جديدة")),
    list.length ? h("ul", { class: "pl-manage" }, list.map((x) =>
      h("li", { class: `pl-card t-${x.color || "sand"}` },
        h("span", { class: "pl-emoji", "aria-hidden": "true" }, x.emoji || "•"),
        h("div", { class: "pl-manage-main" }, h("strong", {}, x.name),
          h("span", { class: "muted small" }, `${AREAS[x.area] ?? "الإنجاز"} · ${x.kind === "count" ? `هدف ${habitGoal(x)}` : "يومياً"} · 🔥 ${streak(x, x.id, doc.days, today)} · أفضل ${bestStreak(x, x.id, doc.days)}`)),
        h("button", { class: "btn btn-ghost", type: "button", onClick: () => form("تعديل العادة", x, (v) => save(Object.entries(v).map(([k, value]) => ({ path: ["habits", x.id, k], value })))) }, "تعديل"),
        h("button", { class: "btn btn-ghost", type: "button", "aria-label": `حذف ${x.name}`, onClick: () => confirmDialog("حذف العادة", `تحذف «${x.name}»؟ سجل أيامها القديمة يفضل محفوظ لكن مش هيتحسب.`, "حذف", () => save([{ path: ["habits", x.id], remove: true }])) }, "حذف"))))
      : h("p", { class: "pl-empty" }, "ابدأ بعادتين أو تلاتة بسيطة. الأفضل تبدأ صغير."),
    h("section", { class: "pl-card" }, h("h2", {}, "عادات مقترحة"),
      h("div", { class: "pl-chips-row" }, SUGGESTED_HABITS.filter((s) => !have.has(s.name)).map((s) =>
        h("button", { class: "pl-suggest", type: "button", disabled: list.length >= MAX_HABITS, onClick: () => save([{ path: ["habits", newId()], value: { ...s, order: list.length } }]) }, `${s.emoji} ${s.name}`)))),
  ];
});
