import { h } from "./ui/dom.js";
import { appShell, NAV } from "./ui/shell.js";
import { slideDirection, captureLeaving, playSlide } from "./ui/transition.js";
import { pageSkeleton } from "./ui/skeleton.js";
import { mobileQuery } from "./ui/device.js";
import { state, setState, subscribe } from "./core/store.js";
import { currentPath, navigate, resolveRoute } from "./core/router.js";
import { applyPrefs } from "./core/theme.js";
import { mountPullCord } from "./ui/pull-cord.js";
import { showSplash } from "./ui/splash.js";
import { mountNetStatus } from "./ui/net-status.js";
import { startOfflineSync, stopOfflineSync } from "./core/offline-sync.js";
import { resetPlannerData } from "./core/planner-data.js";
import { resetNotes } from "./core/notes-data.js";
import "./core/install.js";
import { watchAuth, takePendingName } from "./services/auth.service.js";
import { ensureUserDocs, loadUserData } from "./services/user.service.js";
import { isConfigured } from "./config/firebase-config.js";
import { errorMessage } from "./utils/errors.js";
import { routes } from "./routes.js";
import { resetStudyData } from "./core/study-data.js";
import { resetSessionData } from "./core/session-data.js";
import { startRewards, stopRewards } from "./core/progress-data.js";
import { startLibrary, stopLibrary } from "./core/library-data.js";
import { resetSocialData } from "./core/friends-data.js";
import { startBadges, stopBadges } from "./core/badges.js";

const root = document.getElementById("app");
showSplash(); // أنيميشن الشعار عند فتح التطبيق

const message = (title, text, ...actions) =>
  h("main", { class: "auth-wrap", id: "main", style: "padding-top:3rem" },
    h("div", { class: "card soon" }, h("h1", {}, title), h("p", {}, text), h("div", { class: "actions", style: "justify-content:center" }, actions)));

let cleanups = [];
let renderToken = 0;
const loaded = new Map(); // مسار الصفحة -> دالة الرسم بعد تحميل الكود

const framed = (route, content) => (route.access === "private" ? appShell(content, route.nav ?? currentPath(), state.profile) : h("div", { class: "container" }, content));

const TABS = NAV.map((n) => n[0]);
let shownPath = null;   // آخر صفحة ظهرت
let leaving = null;     // لقطة الصفحة المغادِرة حتى يدخل محتوى الصفحة الجديدة

async function render() {
  cleanups.splice(0).forEach((fn) => fn());
  const token = ++renderToken;
  const path = currentPath();
  if (path !== shownPath && !leaving) leaving = captureLeaving(root, slideDirection(shownPath, path, TABS));
  if (path === shownPath) leaving = null;
  const { redirect, route } = resolveRoute(routes, path, state.status);
  if (!route) {
    root.replaceChildren(message("الصفحة غير موجودة", "تحقق من الرابط.", h("a", { class: "btn btn-primary", href: "#/" }, "الصفحة الرئيسية")));
    return;
  }
  if (route.access !== "public" && state.status === "loading") {
    root.replaceChildren(framed(route, pageSkeleton(route.skeleton)));
    return;
  }
  if (state.status === "error" && route.access !== "public") {
    root.replaceChildren(message("تعذر تحميل بياناتك", errorMessage(state.error),
      h("button", { class: "btn btn-primary", type: "button", onClick: () => location.reload() }, "إعادة المحاولة"),
      h("a", { class: "btn btn-ghost", href: "#/" }, "الصفحة الرئيسية")));
    return;
  }
  if (redirect) { navigate(redirect); return; }
  if (!loaded.has(path)) {
    // نعرض تخطيط الصفحة فوراً حتى يصل كودها
    root.replaceChildren(framed(route, pageSkeleton(route.skeleton)));
    try { loaded.set(path, await route.load()); }
    catch (error) {
      console.error(error);
      if (token !== renderToken) return;
      root.replaceChildren(message("تعذر تحميل الصفحة", "تأكد من اتصالك بالإنترنت ثم أعد المحاولة.",
        h("button", { class: "btn btn-primary", type: "button", onClick: () => render() }, "إعادة المحاولة")));
      return;
    }
    if (token !== renderToken) return; // تغيرت الصفحة أثناء التحميل
  }
  const view = loaded.get(path)({ state, path, onCleanup: (fn) => cleanups.push(fn) });
  root.replaceChildren(route.access === "private" ? appShell(view, route.nav ?? path, state.profile) : view);
  playSlide(root, leaving);
  leaving = null;
  shownPath = path;
  document.title = `${route.title} | ذاكر`;
}

async function startAuth() {
  if (!isConfigured) { setState({ status: "guest" }); return; }
  let latest = 0;
  try {
    await watchAuth(async (user) => {
      const ticket = ++latest; // يتجاهل النتائج القديمة إذا تغير المستخدم أثناء التحميل
      if (!user) {
        stopRewards();
        stopLibrary();
        stopBadges();
        stopOfflineSync();
        resetSocialData();
        resetStudyData();
        resetSessionData();
        resetPlannerData();
        resetNotes();
        setState({ status: "guest", user: null, profile: null, settings: null, error: null });
        return;
      }
      setState({ status: "loading", user });
      try {
        await ensureUserDocs(user, takePendingName());
        const data = await loadUserData(user.uid);
        if (ticket !== latest) return;
        applyPrefs(data.settings);
        startLibrary(user.uid);
        setState({ status: "ready", ...data, error: null });
        startRewards(user.uid);
        startBadges(user.uid);
        startOfflineSync(user.uid);
      } catch (error) {
        console.error(error);
        if (ticket === latest) setState({ status: "error", error });
      }
    });
  } catch (error) {
    console.error(error);
    setState({ status: "error", error: { code: "unavailable" } });
  }
}

subscribe(render);
mobileQuery.addEventListener("change", () => render()); // تبديل النسخة عند تدوير الجهاز أو تغيير حجم النافذة
window.addEventListener("hashchange", () => {
  document.querySelectorAll("dialog").forEach((d) => d.close());
  render();
  window.scrollTo(0, 0);
  document.getElementById("main")?.focus({ preventScroll: true });
});
document.querySelector(".skip-link").addEventListener("click", (e) => {
  e.preventDefault();
  document.getElementById("main")?.focus();
});
mountPullCord();
mountNetStatus();
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").then(refreshOfflineCopy).catch(() => {}));
}

/** نجدد النسخة المحفوظة للعمل بدون إنترنت (مرة كل 12 ساعة تقريباً) حتى لا تتأخر عن آخر تحديث */
function refreshOfflineCopy(registration) {
  try {
    const last = Number(localStorage.getItem("zakker:sw-refresh")) || 0;
    if (!navigator.onLine || Date.now() - last < 12 * 3600 * 1000) return;
    localStorage.setItem("zakker:sw-refresh", String(Date.now()));
    navigator.serviceWorker.ready.then((ready) => (ready.active || registration.active)?.postMessage("refresh"));
  } catch { /* التخزين غير متاح */ }
}
render();
startAuth();
