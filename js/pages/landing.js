import { h } from "../ui/dom.js";
import { brand, bookcase } from "../ui/components.js";
import { siteFooter } from "../ui/social.js";

const STEPS = [
  ["أضف محاضراتك", "اكتب مواد الترم ومحاضراتها ومواعيدها."],
  ["ذاكر بالمؤقت", "ابدأ جلسة وسيسجل ذاكر وقت مذاكرتك الفعلي، حتى بدون إنترنت."],
  ["شاهد مكتبتك تكبر", "كل محاضرة تنهيها تصبح كتاباً على رفّك."],
];
const EXTRAS = ["غرف مذاكرة مع زملائك بكود دعوة", "أصدقاء وترتيب أسبوعي", "إحصائيات تُظهر التزامك يوماً بيوم"];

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
      h("section", { class: "section" }, h("h2", {}, "كيف يعمل"),
        h("ol", { class: "steps" }, STEPS.map(([title, text], i) =>
          h("li", { class: "step" }, h("span", { class: "step-n", "aria-hidden": "true" }, String(i + 1)), h("div", {}, h("h3", {}, title), h("p", { class: "muted" }, text)))))),
      h("section", { class: "section" }, h("h2", {}, "ومعها"),
        h("ul", { class: "extras" }, EXTRAS.map((t) => h("li", {}, t)))),
      !signedIn && h("section", { class: "section cta" }, h("h2", {}, "جاهز تبدأ؟"),
        h("p", { class: "muted" }, "حساب مجاني، يأخذ أقل من دقيقة."),
        h("a", { class: "btn btn-primary", href: "#/register" }, "ابدأ مكتبتك"))),
    h("div", { class: "container" }, siteFooter()));
}
