import { h } from "../ui/dom.js";
import { confirmDialog } from "../ui/dialog.js";
import { plannerPage, promptDialog } from "../ui/planner/kit.js";
import { AREAS, listOf, stepsProgress, bookProgress, newId } from "../utils/planner-logic.js";

const SPINES = ["#2f5d8a", "#b5574a", "#d9a441", "#4f8f6e", "#71548a", "#5c8fa8"];

export const plannerGoalsPage = (props) => plannerPage(props, "/planner/goals", ({ doc, save }) => {
  const goals = listOf(doc.goals), books = listOf(doc.books);

  const addGoal = () => promptDialog("هدف 2027", [
    { name: "title", label: "الهدف", required: true, max: 80, placeholder: "مثلاً: أخلّص الترم الأول بتقدير جيد جداً" },
    { name: "area", label: "المجال", options: Object.entries(AREAS), value: "work" },
  ], "أضف", (v) => save([{ path: ["goals", newId()], value: { ...v, o: Date.now(), steps: {} } }]));

  const addStep = (g) => promptDialog("خطوة", [{ name: "t", label: "الخطوة", required: true, max: 80 }], "أضف",
    ({ t }) => save([{ path: ["goals", g.id, "steps", newId()], value: { t, d: false, o: Date.now() } }]));

  const addBook = (b) => promptDialog(b ? "تحديث الكتاب" : "كتاب جديد", [
    { name: "title", label: "اسم الكتاب", value: b?.title, required: true, max: 60 },
    { name: "author", label: "المؤلف (اختياري)", value: b?.author, max: 40 },
    { name: "pages", label: "عدد الصفحات", type: "number", min: 1, max: 5000, value: b?.pages, required: true },
    { name: "read", label: "قرأت لحد صفحة", type: "number", min: 0, max: 5000, value: b?.read ?? 0 },
  ], "حفظ", (v) => {
    const pages = Math.max(1, Math.round(v.pages)), read = Math.min(pages, Math.max(0, Math.round(v.read || 0)));
    const value = { ...v, pages, read, author: v.author || "" };
    save(b ? Object.entries(value).map(([k, x]) => ({ path: ["books", b.id, k], value: x })) : [{ path: ["books", newId()], value: { ...value, o: Date.now() } }]);
  });

  return [
    h("div", { class: "pl-card-head" }, h("h2", {}, "أهدافك"), h("button", { class: "btn btn-primary", type: "button", onClick: addGoal }, "+ هدف")),
    goals.length ? h("div", { class: "pl-cols" }, goals.map((g) => {
      const steps = listOf(g.steps), pct = Math.round(stepsProgress(g.steps) * 100);
      return h("article", { class: "pl-card" },
        h("div", { class: "pl-card-head" }, h("h3", {}, g.title), h("span", { class: "pl-pill" }, AREAS[g.area] ?? "")),
        h("div", { class: "pl-bar", role: "progressbar", "aria-valuenow": String(pct), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": `تقدم ${g.title}` }, h("i", { style: `width:${pct}%` })),
        h("ul", { class: "pl-steps" }, steps.map((s) => h("li", { class: s.d ? "is-done" : "" },
          h("button", { class: "pl-check", type: "button", role: "checkbox", "aria-checked": String(Boolean(s.d)), "aria-label": s.t, onClick: () => save([{ path: ["goals", g.id, "steps", s.id, "d"], value: !s.d }]) }, s.d ? "✓" : ""),
          h("span", {}, s.t), h("button", { class: "pl-x", type: "button", "aria-label": `حذف ${s.t}`, onClick: () => save([{ path: ["goals", g.id, "steps", s.id], remove: true }]) }, "×")))),
        h("div", { class: "actions" }, h("button", { class: "btn btn-ghost", type: "button", onClick: () => addStep(g) }, "+ خطوة"),
          h("button", { class: "btn-link", type: "button", onClick: () => confirmDialog("حذف الهدف", `تحذف «${g.title}»؟`, "حذف", () => save([{ path: ["goals", g.id], remove: true }])) }, "حذف الهدف")));
    })) : h("p", { class: "pl-empty" }, "اكتب هدفين أو تلاتة لسنة 2027، وقسّم كل هدف لخطوات صغيرة."),

    h("div", { class: "pl-card-head" }, h("h2", {}, "قراءتي"), h("button", { class: "btn btn-primary", type: "button", onClick: () => addBook() }, "+ كتاب")),
    books.length ? h("div", { class: "pl-card pl-shelf" }, h("div", { class: "pl-books big" }, books.map((b, i) =>
      h("button", { class: "pl-book", type: "button", onClick: () => addBook(b), "aria-label": `${b.title}: ${b.read} من ${b.pages} صفحة. اضغط للتحديث` },
        h("span", { class: "pl-spine", style: `--c:${SPINES[i % SPINES.length]}` }, b.title.slice(0, 18)),
        h("span", { class: "pl-book-meta" }, bookProgress(b) >= 1 ? "خلصه ✓" : `${b.read}/${b.pages}`)))),
      h("div", { class: "pl-plank", "aria-hidden": "true" }),
      h("p", { class: "muted small" }, `خلّصت ${books.filter((b) => bookProgress(b) >= 1).length} من ${books.length} كتب`))
      : h("p", { class: "pl-empty" }, "ضيف الكتاب اللي بتقرأه وحدّث الصفحة اللي وصلتلها."),
  ];
});
