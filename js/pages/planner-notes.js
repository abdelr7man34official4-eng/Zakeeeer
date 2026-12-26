import { h } from "../ui/dom.js";
import { confirmDialog } from "../ui/dialog.js";
import { plannerPage, promptDialog } from "../ui/planner/kit.js";
import { listOf, newId, TILE_COLORS } from "../utils/planner-logic.js";

const MAX_NOTES = 60;

export const plannerNotesPage = (props) => plannerPage(props, "/planner/notes", ({ doc, save }) => {
  const notes = listOf(doc.notes).reverse();
  const edit = (n) => promptDialog(n ? "تعديل الملاحظة" : "ملاحظة جديدة", [
    { name: "text", label: "الملاحظة", type: "textarea", value: n?.text, required: true, max: 400, placeholder: "جملة عجبتك، فكرة، حاجة عايز تفتكرها…" },
    { name: "color", label: "اللون", options: TILE_COLORS.map((c, i) => [c, ["خوخي", "سماوي", "نعناعي", "بنفسجي", "أصفر", "وردي", "رملي"][i]]), value: n?.color ?? "butter" },
  ], "حفظ", (v) => save(n ? [{ path: ["notes", n.id, "text"], value: v.text }, { path: ["notes", n.id, "color"], value: v.color }]
    : [{ path: ["notes", newId()], value: { ...v, o: Date.now() } }]));
  return [
    h("div", { class: "pl-card-head" }, h("h2", {}, "أشياء تستحق الاحتفاظ"), h("button", { class: "btn btn-primary", type: "button", disabled: notes.length >= MAX_NOTES, onClick: () => edit() }, "+ ملاحظة")),
    notes.length ? h("div", { class: "pl-notes" }, notes.map((n) =>
      h("article", { class: `pl-note t-${n.color || "butter"}` },
        h("button", { class: "pl-note-text", type: "button", "aria-label": "تعديل الملاحظة", onClick: () => edit(n) }, n.text),
        h("button", { class: "pl-x", type: "button", "aria-label": "حذف الملاحظة", onClick: () => confirmDialog("حذف الملاحظة", "تحذف الملاحظة دي؟", "حذف", () => save([{ path: ["notes", n.id], remove: true }])) }, "×"))))
      : h("p", { class: "pl-empty" }, "هنا تحط الحاجات اللي مش عايز تضيعها: اقتباس، فكرة، نصيحة من دكتور."),
  ];
});
