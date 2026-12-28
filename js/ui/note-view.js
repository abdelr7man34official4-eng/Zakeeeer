// يعرض المذكرة بشكل خط يد على ورقة مسطّرة. يبني العناصر بـ textContent فقط، فلا يمكن حقن HTML من نص المحاضرة.
import { h } from "./dom.js";
import { parseNote, parseInline } from "../utils/ai-logic.js";

const PENS = ["pen-yellow", "pen-pink", "pen-mint", "pen-blue"];

function inline(text) {
  return parseInline(text).map((p) => {
    if (!p.k) return p.t;
    const tag = { b: "strong", h: "mark", i: "em", c: "code" }[p.k];
    return h(tag, { class: p.k === "h" ? "hn-hl" : null }, p.t);
  });
}

function list(block) {
  const ordered = block.type === "ol";
  return h(ordered ? "ol" : "ul", { class: `hn-list${ordered ? " hn-ol" : ""}` }, block.items.map((it) => {
    const li = h("li", { class: `lv${it.level}${it.todo !== null ? " hn-todo" : ""}${it.todo ? " is-done" : ""}` });
    if (it.todo !== null) li.append(h("span", { class: "hn-box", "aria-hidden": "true" }, it.todo ? "✓" : ""));
    li.append(...inline(it.text));
    return li;
  }));
}

export function renderNote(md) {
  let pen = 0, quote = 0;
  const kids = parseNote(md).map((b) => {
    switch (b.type) {
      case "h": {
        const tag = `h${Math.min(4, b.level + 1)}`;   // # يصير h2 داخل الصفحة (العنوان الرئيسي للصفحة h1 منفصل)
        return h(tag, { class: `hn-h hn-h${b.level}${b.level === 2 ? " " + PENS[pen++ % PENS.length] : ""}` }, inline(b.text));
      }
      case "p": return h("p", { class: "hn-p" }, inline(b.text));
      case "ul": case "ol": return list(b);
      case "quote": return h("aside", { class: `hn-call hn-${b.kind}${quote++ % 2 ? " flip" : ""}`, role: "note" }, inline(b.text));
      case "hr": return h("hr", { class: "hn-hr" });
      case "table":
        return h("div", { class: "hn-table-wrap", tabindex: "0", role: "region", "aria-label": "جدول" },
          h("table", { class: "hn-table" },
            h("thead", {}, h("tr", {}, b.head.map((c) => h("th", { scope: "col" }, inline(c))))),
            h("tbody", {}, b.rows.map((r) => h("tr", {}, r.map((c) => h("td", {}, inline(c))))))));
      default: return null;
    }
  }).filter(Boolean);
  return h("article", { class: "hn", dir: "auto" }, kids);
}
