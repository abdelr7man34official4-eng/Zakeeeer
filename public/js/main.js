import { h } from "./ui/dom.js";
import { appShell } from "./ui/shell.js";
import { state, setState, subscribe } from "./core/store.js";
import { currentPath, navigate, resolveRoute } from "./core/router.js";
import { applyPrefs } from "./core/theme.js";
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

const root = document.getElementById("app");

const message = (title, text, ...actions) =>
  h("main", { class: "auth-wrap", id: "main", style: "padding-top:3rem" },
    h("div", { class: "card soon" }, h("h1", {}, title), h("p", {}, text), h("div", { class: "actions", style: "justify-content:center" }, actions)));

let cleanups = [];

function render() {
  cleanups.splice(0).forEach((fn) => fn());
  const path = currentPath();
  const { redirect, route } = resolveRoute(routes, path, state.status);
  if (!route) {
    root.replaceChildren(message("الصفحة غير موجودة", "تحقق من الرابط.", h("a", { class: "btn btn-primary", href: "#/" }, "الصفحة الرئيسية")));
    return;
  }
  if (route.access !== "public" && state.status === "loading") {
    root.replaceChildren(h("div", { class: "loader", role: "status" }, h("span", { class: "spinner" }), "جارٍ التحميل…"));
    return;
  }
  if (state.status === "error" && route.access !== "public") {
    root.replaceChildren(message("تعذر تحميل بياناتك", errorMessage(state.error),
      h("button", { class: "btn btn-primary", type: "button", onClick: () => location.reload() }, "إعادة المحاولة"),
      h("a", { class: "btn btn-ghost", href: "#/" }, "الصفحة الرئيسية")));
    return;
  }
  if (redirect) { navigate(redirect); return; }
  const view = route.page({ state, path, onCleanup: (fn) => cleanups.push(fn) });
  root.replaceChildren(route.access === "private" ? appShell(view, path, state.profile) : view);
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
        resetSocialData();
        resetStudyData();
        resetSessionData();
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
render();
startAuth();
