import { h } from "../ui/dom.js";
import { pageHead } from "../ui/components.js";
import { icon } from "../ui/icons.js";

/** صفحات المراحل القادمة: وصف صريح بدون أزرار أو بيانات وهمية */
export const PAGES = {
  "/missions": ["مهامي", "missions", 2, ["إضافة المحاضرات وتعديلها وحذفها", "التصنيف حسب المادة", "البحث والترتيب وتمييز العاجل"]],
  "/study": ["مذاكرة فردية", "timer", 3, ["مؤقت بإيقاف واستكمال", "استراحات", "سجل بجلساتك"]],
  "/library": ["مكتبتي", "library", 4, ["كتاب لكل محاضرة مكتملة", "رفوف وديكورات", "بحث وتصنيف"]],
  "/rooms": ["غرف المذاكرة", "rooms", 6, ["إنشاء غرفة والانضمام بكود", "مؤقت مشترك", "رسائل وملخص إنجاز"]],
  "/friends": ["الأصدقاء", "friends", 7, ["البحث وطلبات الصداقة", "زيارة المكتبات", "تحديات مذاكرة"]],
  "/leaderboard": ["المتصدرون", "trophy", 7, ["ترتيب أسبوعي وشهري", "يحسب المهام المكتملة مع ساعات المذاكرة"]],
  "/stats": ["الإحصائيات", "chart", 5, ["ساعات المذاكرة ورسومها البيانية", "معدل الإنجاز وأيام الاستمرارية", "مقارنة الأسابيع"]],
};

export function placeholderPage({ path }) {
  const [title, name, phase, items] = PAGES[path];
  return h("div", {},
    pageHead(title, "هذه الصفحة لم تُفعّل بعد."),
    h("section", { class: "card soon" }, icon(name, 52),
      h("p", {}, h("span", { class: "badge" }, `تأتي في المرحلة ${phase}`)),
      h("ul", {}, items.map((t) => h("li", {}, t))),
      h("p", {}, h("a", { class: "btn btn-ghost", href: "#/dashboard" }, "العودة إلى الرئيسية"))));
}
