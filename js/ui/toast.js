import { h } from "./dom.js";
export function toast(message, type = "info") {
  const el = h("div", { class: `toast toast-${type}` }, message);
  const box = document.getElementById("toasts");
  // النافذة المنبثقة تعلو الصفحة، فنضع التنبيه داخلها إن كانت مفتوحة
  const dialog = [...document.querySelectorAll("dialog[open]")].pop();
  if (dialog) { el.classList.add("toast-inline"); dialog.prepend(el); } else box.append(el);
  setTimeout(() => el.remove(), 4500);
}
