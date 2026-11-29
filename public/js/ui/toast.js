import { h } from "./dom.js";
export function toast(message, type = "info") {
  const el = h("div", { class: `toast toast-${type}` }, message);
  document.getElementById("toasts").append(el);
  setTimeout(() => el.remove(), 4500);
}
