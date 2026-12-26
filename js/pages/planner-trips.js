import { h } from "../ui/dom.js";
import { confirmDialog } from "../ui/dialog.js";
import { plannerPage, promptDialog } from "../ui/planner/kit.js";
import { listOf, newId, daysUntil, parseKey, AR_MONTHS, stepsProgress } from "../utils/planner-logic.js";

const fmt = (key) => { if (!key) return ""; const d = parseKey(key); return `${d.getDate()} ${AR_MONTHS[d.getMonth()]}`; };

export const plannerTripsPage = (props) => plannerPage(props, "/planner/trips", ({ doc, save, today }) => {
  const trips = listOf(doc.trips).sort((a, b) => String(a.from || "9999").localeCompare(String(b.from || "9999")));
  const add = () => promptDialog("رحلة جديدة", [
    { name: "title", label: "اسم الرحلة", required: true, max: 50, placeholder: "مثلاً: إسكندرية مع الشلة" },
    { name: "place", label: "المكان", max: 40 },
    { name: "from", label: "تبدأ", type: "date", min: "2027-01-01", max: "2027-12-31" },
    { name: "to", label: "تنتهي", type: "date", min: "2027-01-01", max: "2027-12-31" },
  ], "أضف", (v) => save([{ path: ["trips", newId()], value: { ...v, o: Date.now(), todo: {} } }]));
  const addItem = (t) => promptDialog("بند", [{ name: "t", label: "حجز أو شنطة", required: true, max: 60, placeholder: "حجز الفندق، شاحن، جواز…" }], "أضف",
    ({ t: text }) => save([{ path: ["trips", t.id, "todo", newId()], value: { t: text, d: false, o: Date.now() } }]));

  return [
    h("div", { class: "pl-card-head" }, h("h2", {}, "رحلات 2027"), h("button", { class: "btn btn-primary", type: "button", onClick: add }, "+ رحلة")),
    trips.length ? h("div", { class: "pl-cols" }, trips.map((t) => {
      const left = t.from ? daysUntil(t.from, today) : null;
      const items = listOf(t.todo), pct = Math.round(stepsProgress(t.todo) * 100);
      return h("article", { class: "pl-card" },
        h("div", { class: "pl-card-head" }, h("h3", {}, t.title),
          left != null && h("span", { class: "pl-pill" }, left > 0 ? `بعد ${left} يوم` : left === 0 ? "النهارده" : "عدّت")),
        h("p", { class: "muted small" }, [t.place, t.from && `${fmt(t.from)}${t.to ? " ← " + fmt(t.to) : ""}`].filter(Boolean).join(" · ")),
        items.length > 0 && h("div", { class: "pl-bar", role: "progressbar", "aria-valuenow": String(pct), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "جاهزية الرحلة" }, h("i", { style: `width:${pct}%` })),
        h("ul", { class: "pl-steps" }, items.map((i) => h("li", { class: i.d ? "is-done" : "" },
          h("button", { class: "pl-check", type: "button", role: "checkbox", "aria-checked": String(Boolean(i.d)), "aria-label": i.t, onClick: () => save([{ path: ["trips", t.id, "todo", i.id, "d"], value: !i.d }]) }, i.d ? "✓" : ""),
          h("span", {}, i.t), h("button", { class: "pl-x", type: "button", "aria-label": `حذف ${i.t}`, onClick: () => save([{ path: ["trips", t.id, "todo", i.id], remove: true }]) }, "×")))),
        h("div", { class: "actions" }, h("button", { class: "btn btn-ghost", type: "button", onClick: () => addItem(t) }, "+ بند"),
          h("button", { class: "btn-link", type: "button", onClick: () => confirmDialog("حذف الرحلة", `تحذف «${t.title}»؟`, "حذف", () => save([{ path: ["trips", t.id], remove: true }])) }, "حذف الرحلة")));
    })) : h("p", { class: "pl-empty" }, "مفيش رحلات. أضف رحلة وجهّز قايمة الحجوزات والشنطة."),
  ];
});
