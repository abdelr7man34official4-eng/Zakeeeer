import { h } from "./dom.js";

/** نافذة منبثقة باستخدام عنصر dialog الأصلي (يدعم Esc وحبس التركيز) */
export function openDialog(title, build, onClose) {
  const dialog = h("dialog", { class: "dialog", "aria-label": title });
  const close = () => dialog.close();
  dialog.addEventListener("close", () => { onClose?.(); dialog.remove(); });
  dialog.append(h("div", { class: "dialog-head" }, h("h2", {}, title),
    h("button", { class: "btn-link", type: "button", onClick: close }, "إغلاق")), build(close));
  document.body.append(dialog);
  dialog.showModal();
  return close;
}

export function confirmDialog(title, text, confirmLabel, onConfirm) {
  return openDialog(title, (close) => h("div", {}, h("p", {}, text),
    h("div", { class: "actions" },
      h("button", { class: "btn btn-danger", type: "button", onClick: () => { close(); onConfirm(); } }, confirmLabel),
      h("button", { class: "btn btn-ghost", type: "button", autofocus: true, onClick: close }, "تراجع"))));
}
