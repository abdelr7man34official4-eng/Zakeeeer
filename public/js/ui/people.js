import { h } from "./dom.js";
import { avatar } from "./components.js";

export const UNKNOWN = Object.freeze({ displayName: "طالب غير متاح", avatar: "ink", university: "", major: "" });

/** وصف قصير للطالب: الجامعة والتخصص إن وُجدا */
export const subline = (p) => [p.university, p.major].filter(Boolean).join(" · ");

/** سطر طالب: صورة واسم ووصف وأزرار. كل النصوص عبر textContent. */
export function personRow(profile, ...actions) {
  const p = profile ?? UNKNOWN;
  return h("li", { class: "person" }, avatar(p),
    h("div", { class: "person-info" }, h("strong", {}, p.displayName), subline(p) && h("span", { class: "muted small" }, subline(p))),
    actions.length ? h("div", { class: "actions person-actions" }, actions) : null);
}
