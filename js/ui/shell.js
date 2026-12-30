import { h } from "./dom.js";
import { icon } from "./icons.js";
import { brand, avatar } from "./components.js";
import { toast } from "./toast.js";
import { logout } from "../services/auth.service.js";
import { errorMessage } from "../utils/errors.js";
import { navigate } from "../core/router.js";
import { isMobile } from "./device.js";
import { siteFooter } from "./social.js";
import { isInstalled } from "../core/install.js";
import { friendRequestCount } from "../core/badges.js";

export const NAV = [
  ["/dashboard", "الرئيسية", "home"],
  ["/planner", "مخطط 2027", "plan"],
  ["/missions", "مهامي", "missions"],
  ["/study", "مذاكرة فردية", "timer"],
  ["/library", "مكتبتي", "library"],
  ["/ai", "لخّص محاضرتك", "ai"],
  ["/paper", "قوائم المهام", "paper"],
  ["/rooms", "غرف المذاكرة", "rooms"],
  ["/friends", "الأصدقاء", "friends"],
  ["/leaderboard", "المتصدرون", "trophy"],
  ["/stats", "الإحصائيات", "chart"],
  ["/profile", "ملفي", "user"],
  ["/settings", "الإعدادات", "settings"],
];

/** نقطة حمراء صغيرة؛ تظهر وتختفي من badges.js عبر الخاصية data-badge */
const dot = (name = "friends") =>
  h("span", { class: "nav-dot", "data-badge": name, hidden: friendRequestCount() === 0 }, h("span", { class: "sr-only" }, "عندك طلب صداقة جديد"));

// علامة «جديد» على ميزة لخّص محاضرتك لمدة شهرين من إطلاقها (29 ديسمبر 2026)، وتختفي تلقائياً بعد 28 فبراير 2027
const NEW_UNTIL = new Date(2027, 1, 28, 23, 59, 59).getTime();
const isNew = (path) => path === "/ai" && Date.now() <= NEW_UNTIL;

const link = ([path, label, name], active) =>
  h("a", { class: `nav-link${path === "/ai" ? " nav-ai" : ""}`, href: `#${path}`, "aria-current": path === active ? "page" : null },
    h("span", { class: "nav-ic" }, icon(name), path === "/friends" ? dot() : null), h("span", { class: "nav-label" }, label),
    isNew(path) ? h("span", { class: "new-badge" }, h("span", { class: "visually-hidden" }, "ميزة "), "NEW") : null);

async function doLogout() {
  try { await logout(); navigate("/"); }
  catch (error) { toast(errorMessage(error), "error"); }
}

/** رابط التنزيل المتحرك: يختفي لو التطبيق مثبّت عند المستخدم بالفعل */
const installLink = () => isInstalled() ? null
  : h("a", { class: "nav-link nav-install", href: "#/install" }, h("span", { class: "dl-badge", "aria-hidden": "true" }, icon("dl", 20)), h("span", {}, "نزّل التطبيق"));

const logoutButton = () => h("button", { class: "btn btn-ghost logout", type: "button", onClick: doLogout }, icon("logout", 18), "تسجيل الخروج");

/** إطار التطبيق: نسخة الكمبيوتر بقائمة جانبية، ونسخة الهاتف بشريط سفلي عائم. profile قد يكون null أثناء التحميل. */
export function appShell(content, active, profile) {
  const me = profile ? avatar(profile, "", { href: "#/profile", "aria-label": "ملفي" }) : h("span", { class: "sk sk-circle" });
  if (!isMobile()) {
    return h("div", { class: "shell desktop" },
      h("nav", { class: "card sidebar", "aria-label": "التنقل الرئيسي" }, brand("#/dashboard"), NAV.map((n) => link(n, active)), installLink(), logoutButton()),
      h("main", { class: "main", id: "main", tabindex: "-1" }, content, siteFooter()));
  }
  const sheet = h("div", { class: "card more-sheet", id: "more", hidden: true }, NAV.slice(4).map((n) => link(n, active)), installLink(), logoutButton());
  const more = h("button", {
    class: "nav-link", type: "button", "aria-expanded": "false", "aria-controls": "more",
    onClick: () => { sheet.hidden = !sheet.hidden; more.setAttribute("aria-expanded", String(!sheet.hidden)); },
  }, h("span", { class: "nav-ic" }, icon("more"), dot()), h("span", {}, "المزيد"));
  return h("div", { class: "shell mobile" },
    h("div", { class: "mobile-head" }, brand("#/dashboard"), me),
    h("main", { class: "main", id: "main", tabindex: "-1" }, content, siteFooter()),
    h("nav", { class: "card tabbar", "aria-label": "تنقل الهاتف" }, NAV.slice(0, 4).map((n) => link(n, active)), more),
    sheet);
}
