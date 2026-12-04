export function currentPath() {
  return location.hash.replace(/^#/, "").split("?")[0] || "/";
}
export function currentParam(name) {
  return new URLSearchParams(location.hash.split("?")[1] || "").get(name);
}
export function navigate(path) {
  if (location.hash.replace(/^#/, "") === path) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = path;
}
/** يقرر أين يذهب الزائر حسب حالة الدخول (دالة نقية قابلة للاختبار) */
export function resolveRoute(routes, path, status) {
  const route = routes[path];
  if (!route) return { redirect: null, route: null };
  if (route.access === "private" && status === "guest") return { redirect: "/login", route };
  if (route.access === "guest" && status === "ready") return { redirect: "/dashboard", route };
  return { redirect: null, route };
}
