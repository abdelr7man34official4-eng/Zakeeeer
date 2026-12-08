import { h } from "./dom.js";
import { icon } from "./icons.js";
import { OWNER, CONTACT } from "../config/links.js";

const waHref = () => `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(CONTACT.whatsappText)}`;

/** أيقونات صغيرة تفتح واتساب (المحادثة مباشرة) وإنستجرام وفيسبوك في تبويب جديد */
export function socialLinks() {
  const item = (name, label, href) =>
    h("a", { class: `social social-${name}`, href, target: "_blank", rel: "noopener noreferrer", "aria-label": label, title: label }, icon(name, 18));
  return h("div", { class: "socials" },
    item("whatsapp", "راسلني على واتساب", waHref()),
    item("instagram", "حسابي على إنستجرام", CONTACT.instagram),
    item("facebook", "صفحتي على فيسبوك", CONTACT.facebook));
}

/** تذييل الموقع: اسم صاحب الموقع + التواصل + رابط التنزيل */
export function siteFooter() {
  return h("footer", { class: "site-footer" },
    h("p", { class: "site-credit" }, "تصميم وتطوير ", h("bdi", { class: "owner" }, OWNER)),
    socialLinks(),
    h("a", { class: "footer-link", href: "#/install" }, icon("download", 16), "تنزيل التطبيق"));
}
