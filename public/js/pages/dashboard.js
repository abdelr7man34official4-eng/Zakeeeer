import { h } from "../ui/dom.js";
import { pageHead, bookcase } from "../ui/components.js";

export function dashboardPage({ state }) {
  const { profile, settings } = state;
  return h("div", {},
    pageHead(`أهلاً، ${profile.displayName}`, "مكتبتك في بدايتها، وهذا أجمل وقت."),
    h("div", { class: "split" },
      h("section", { class: "card" }, h("h2", {}, "مكتبتك"),
        bookcase({ books: 0, shelves: 1, locked: 2, label: "مكتبة فارغة برف مفتوح ورفين مقفلين" }),
        h("p", { class: "muted", style: "margin-top:1rem" }, "ستظهر كتبك هنا عندما نفعّل المهام والمكتبة في المرحلتين 2 و4.")),
      h("div", { class: "stack" },
        h("section", { class: "card" }, h("h2", {}, "هدفك اليومي"),
          h("p", {}, `${settings.dailyGoalMinutes} دقيقة مذاكرة`),
          h("a", { class: "btn btn-ghost", href: "#/settings" }, "تعديل الهدف")),
        h("section", { class: "card" }, h("h2", {}, "أكمل ملفك"),
          h("p", { class: "muted" }, profile.major ? "ملفك يحتوي على تخصصك. يمكنك تعديله في أي وقت." : "أضف جامعتك وتخصصك."),
          h("a", { class: "btn btn-primary", href: "#/profile" }, "فتح ملفي")))));
}
