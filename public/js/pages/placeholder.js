import { h } from "../ui/dom.js";
import { pageHead } from "../ui/components.js";
import { icon } from "../ui/icons.js";

/** صفحات المراحل القادمة: وصف صريح بدون أزرار أو بيانات وهمية */
export const PAGES = {};

export function placeholderPage({ path }) {
  const [title, name, phase, items] = PAGES[path];
  return h("div", {},
    pageHead(title, "هذه الصفحة لم تُفعّل بعد."),
    h("section", { class: "card soon" }, icon(name, 52),
      h("p", {}, h("span", { class: "badge" }, `تأتي في المرحلة ${phase}`)),
      h("ul", {}, items.map((t) => h("li", {}, t))),
      h("p", {}, h("a", { class: "btn btn-ghost", href: "#/dashboard" }, "العودة إلى الرئيسية"))));
}
