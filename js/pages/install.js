import { h } from "../ui/dom.js";
import { icon } from "../ui/icons.js";
import { brand } from "../ui/components.js";
import { siteFooter } from "../ui/social.js";
import { toast } from "../ui/toast.js";
import { APK_URL } from "../config/links.js";
import { canPromptInstall, isInstalled, onInstallChange, promptInstall, platform } from "../core/install.js";

const step = (n, iconName, title, text) =>
  h("li", { class: "step" },
    h("span", { class: "step-n", "aria-hidden": "true" }, String(n)),
    h("span", { class: "step-ic", "aria-hidden": "true" }, icon(iconName, 22)),
    h("div", {}, h("strong", {}, title), h("p", { class: "muted" }, text)));

export function installPage({ onCleanup }) {
  const where = platform();
  let tab = where.ios ? "ios" : "android";

  const tabs = h("div", { class: "tabs install-tabs", role: "tablist", "aria-label": "نوع الهاتف" });
  const panel = h("div", { class: "install-panel", role: "tabpanel" });
  const notice = h("div", {});

  function iosPanel() {
    return h("div", { class: "card install-card" },
      h("h2", {}, "على الآيفون (من Safari)"),
      h("p", { class: "muted" }, "آبل مش بتسمح بتنزيل ملفات تطبيقات من النت، فبنضيف ذاكر للشاشة الرئيسية وبيشتغل زي أي تطبيق وبشاشة كاملة."),
      h("ol", { class: "steps" },
        step(1, "phone", "افتح الموقع من Safari", "لازم يكون Safari. لو فاتحه من إنستجرام أو فيسبوك أو كروم، اضغط ⋯ واختار «فتح في Safari»."),
        step(2, "share", "اضغط زر المشاركة", "المربع اللي فيه سهم لفوق، في الشريط اللي تحت في Safari (وأحياناً فوق)."),
        step(3, "addHome", "اختار «إضافة إلى الشاشة الرئيسية»", "مرّر القائمة لتحت لحد ما تلاقيها (Add to Home Screen)."),
        step(4, "check", "اضغط «إضافة»", "هيظهر أيقونة ذاكر على شاشتك، وافتحها من هناك في أي وقت.")));
  }

  function androidPanel() {
    const installBtn = h("button", { class: "btn btn-primary btn-install", type: "button" }, icon("download", 20), "تنزيل التطبيق");
    const state = h("p", { class: "muted install-state", "aria-live": "polite" });
    function paint() {
      const done = isInstalled();
      installBtn.hidden = done;
      state.textContent = done ? "التطبيق مثبّت عندك بالفعل ✓"
        : canPromptInstall() ? "اضغط تنزيل وهيتثبت على موبايلك فوراً."
        : "لو الزر مثبّتش من أول ضغطة، اتبع الخطوات اللي تحت.";
    }
    installBtn.addEventListener("click", async () => {
      const result = await promptInstall();
      if (result === "accepted") toast("اتثبّت ذاكر على موبايلك.");
      else if (result === "unavailable") toast("المتصفح مش مفعّل التثبيت التلقائي هنا. اتبع الخطوات اللي تحت.", "error");
      paint();
    });
    onCleanup(onInstallChange(paint));
    paint();
    return h("div", { class: "card install-card" },
      h("h2", {}, "على الأندرويد"),
      h("p", { class: "muted" }, "بيتثبّت كتطبيق حقيقي بأيقونته على الشاشة الرئيسية وبيفتح بشاشة كاملة، من غير متجر."),
      h("div", { class: "actions" }, installBtn,
        APK_URL ? h("a", { class: "btn btn-ghost", href: APK_URL, download: "" }, icon("download", 20), "تنزيل ملف APK") : null),
      state,
      h("h3", {}, "لو ماظهرش التثبيت مباشرة"),
      h("ol", { class: "steps" },
        step(1, "phone", "افتح الموقع من Chrome", "من خارج إنستجرام وفيسبوك: اضغط ⋮ واختار «فتح في Chrome»."),
        step(2, "more", "اضغط ⋮ (القائمة)", "فوق على اليمين في Chrome."),
        step(3, "addHome", "اختار «تثبيت التطبيق»", "أو «إضافة إلى الشاشة الرئيسية» حسب نسخة المتصفح."),
        step(4, "check", "أكّد التثبيت", "هتلاقي أيقونة ذاكر في قائمة تطبيقاتك.")));
  }

  function draw() {
    tabs.replaceChildren(...[["android", "أندرويد"], ["ios", "آيفون"]].map(([id, label]) => {
      const el = h("button", { type: "button", role: "tab", class: "tab", "aria-selected": String(tab === id), onClick: () => { tab = id; draw(); } }, label);
      return el;
    }));
    panel.replaceChildren(tab === "ios" ? iosPanel() : androidPanel());
  }
  draw();

  if (where.inApp) {
    notice.append(h("p", { class: "notice notice-danger", role: "note" },
      "إنت فاتح الرابط من جوه تطبيق (إنستجرام أو فيسبوك). التثبيت مش هيشتغل من هنا: افتح الرابط في Safari (آيفون) أو Chrome (أندرويد)."));
  }

  return h("div", {},
    h("header", { class: "container topbar" }, brand("#/", { animate: false }),
      h("nav", { class: "actions" }, h("a", { class: "btn btn-ghost", href: "#/" }, "الرئيسية"))),
    h("main", { class: "container install", id: "main", tabindex: "-1" },
      h("section", { class: "install-hero" },
        h("h1", {}, "نزّل ذاكر على موبايلك"),
        h("p", { class: "muted" }, "أيقونة على شاشتك، بيفتح بشاشة كاملة وبسرعة، وحسابك ومكتبتك زي ما هي.")),
      notice, tabs, panel,
      h("p", { class: "muted install-note" }, "ذاكر محتاج إنترنت عشان الحسابات والغرف والمزامنة. التثبيت بيسرّع الفتح وبيحفظ ملفات التطبيق نفسها.")),
    h("div", { class: "container" }, siteFooter()));
}
