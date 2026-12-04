import { h } from "./dom.js";

const bar = (cls = "") => h("span", { class: `sk sk-line ${cls}` });
const card = (cls = "") => h("span", { class: `card sk sk-card ${cls}` });
const head = () => [h("span", { class: "sk sk-title" }), h("span", { class: "sk sk-sub" })];
const row = () => h("div", { class: "card sk-row" }, h("span", { class: "sk sk-circle" }), h("div", { class: "sk-grow" }, bar("w50"), bar("w90")));

/** تخطيط تقريبي لكل نوع صفحة، يظهر أثناء تحميل الكود والبيانات */
const LAYOUTS = {
  cards: () => [...head(), h("div", { class: "grid" }, card(), card(), card()), card("tall")],
  list: () => [...head(), card(), row(), row(), row(), row()],
  split: () => [...head(), h("div", { class: "split" }, h("div", { class: "skeleton" }, card("tall"), card()), h("div", { class: "skeleton" }, card("tall")))],
  study: () => [...head(), card("tall"), h("div", { class: "grid" }, card(), card())],
  form: () => [...head(), card("tall"), card("tall")],
  auth: () => [h("span", { class: "sk sk-title" }), card("tall")],
  landing: () => [h("span", { class: "sk sk-title", style: "height:54px;width:min(520px,90%)" }), h("span", { class: "sk sk-sub" }), h("div", { class: "grid" }, card(), card(), card())],
};

/** هيكل صفحة كاملة (يوضع داخل الإطار العام أو وحده) */
export const pageSkeleton = (kind = "cards") =>
  h("div", { class: "skeleton", role: "status", "aria-label": "جارٍ التحميل" }, (LAYOUTS[kind] ?? LAYOUTS.cards)());

/** حالة تحميل داخل صفحة: أشرطة متحركة بدل دوّارة، مع نص لقارئات الشاشة */
export const loadingBox = (text = "جارٍ التحميل…", visible = false) =>
  h("div", { class: "skeleton", role: "status" }, h("span", { class: visible ? "notice" : "sr-only" }, text), row(), row(), row());
