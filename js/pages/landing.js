import { h } from "../ui/dom.js";
import { brand, bookcase } from "../ui/components.js";
import { siteFooter } from "../ui/social.js";

const FEATURES = [
  ["مهامك بترتيبك", "أضف محاضراتك ومواعيدها ورتّب أولوياتك.", null],
  ["جلسات تركيز", "مؤقت يسجل وقت مذاكرتك الفعلي واستراحاتك.", null],
  ["مكتبة تكبر معك", "كل محاضرة تنهيها تصبح كتاباً على رفّك.", null],
  ["مذاكرة مع زملائك", "غرف بكود دعوة ومؤقت مشترك ورسائل.", null],
  ["أصدقاء وتحديات", "زر مكتبات أصدقائك وتنافسوا في ترتيب الأسبوع.", null],
];

export function landingPage({ state }) {
  const signedIn = state.status === "ready";
  return h("div", {},
    h("header", { class: "container topbar" }, brand("#/", { animate: true }),
      h("nav", { class: "actions" }, signedIn
        ? h("a", { class: "btn btn-primary", href: "#/dashboard" }, "لوحتي")
        : [h("a", { class: "btn btn-ghost", href: "#/login" }, "تسجيل الدخول"), h("a", { class: "btn btn-primary", href: "#/register" }, "حساب جديد")])),
    h("main", { class: "container", id: "main", tabindex: "-1" },
      h("section", { class: "hero" },
        h("div", {},
          h("h1", {}, "كل محاضرة تذاكرها تترك أثراً تراه"),
          h("p", { class: "muted" }, "ذاكر يساعدك على تنظيم مذاكرتك والاستمرار عليها، ويحوّل إنجازك إلى مكتبة شخصية تنمو كتاباً بعد كتاب."),
          h("div", { class: "actions" },
            h("a", { class: "btn btn-primary", href: signedIn ? "#/dashboard" : "#/register" }, signedIn ? "اذهب إلى لوحتي" : "ابدأ مكتبتك"))),
        bookcase({ books: 13, shelves: 2, locked: 1, animate: true, label: "رسم توضيحي لمكتبة تمتلئ بالكتب" })),
      h("section", { class: "section" }, h("h2", {}, "ما الذي نبنيه"),
        h("div", { class: "grid" }, FEATURES.map(([title, text, phase]) =>
          h("article", { class: "card" }, h("h3", {}, title), h("p", { class: "muted" }, text), h("span", { class: "badge" }, phase ? `قريباً · ${phase}` : "متاح الآن")))))),
    h("div", { class: "container" }, siteFooter()));
}
