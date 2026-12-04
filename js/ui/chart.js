import { h } from "./dom.js";

/** رسم أعمدة لسلسلة واحدة، مع تلميح لكل عمود وجدول بديل */
export function barChart({ title, items, format }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  const peak = items.findIndex((i) => i.value === max);
  const readout = h("p", { class: "muted readout", "aria-live": "polite" }, "المس أي عمود لرؤية قيمته.");
  const show = (item) => () => { readout.textContent = `${item.full}: ${format(item.value)}`; };
  return h("section", { class: "card" }, h("h2", {}, title),
    h("div", { class: "chart" }, items.map((item, i) => h("button", {
      class: "column", type: "button", title: `${item.full}: ${format(item.value)}`, "aria-label": `${item.full}: ${format(item.value)}`,
      onClick: show(item), onMouseenter: show(item), onFocus: show(item),
    },
      h("span", { class: "plot" },
        // نكتب قيمة أعلى عمود وآخر عمود فقط
        h("span", { class: "value" }, item.value && (i === peak || i === items.length - 1) ? item.short : ""),
        h("span", { class: "bar", style: `height:${item.value ? Math.max((item.value / max) * 100, 3) : 0}%` })),
      h("span", { class: "tick-label" }, item.label)))),
    readout,
    h("details", {}, h("summary", {}, "عرض كجدول"),
      h("table", {}, h("tbody", {}, items.map((item) => h("tr", {}, h("th", { scope: "row" }, item.full), h("td", {}, format(item.value))))))));
}
