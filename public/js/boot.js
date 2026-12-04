// يعمل قبل أي رسم: يحدد نوع الجهاز والمظهر ونوع هيكل التحميل حتى لا يظهر وميض أو تغير في التخطيط.
(function () {
  var root = document.documentElement;
  var mobile = window.matchMedia("(max-width: 860px), (pointer: coarse) and (max-width: 1100px)");
  function device() { root.setAttribute("data-device", mobile.matches ? "mobile" : "desktop"); }
  device();
  if (mobile.addEventListener) mobile.addEventListener("change", device);
  var path = (location.hash.replace(/^#/, "").split("?")[0]) || "/";
  root.setAttribute("data-boot", ["/", "/login", "/register"].indexOf(path) >= 0 ? "public" : "app");
  try {
    var prefs = JSON.parse(localStorage.getItem("zakker:prefs"));
    var dark = prefs && prefs.theme === "dark" || (!prefs || prefs.theme === "system") && window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.setAttribute("data-theme", dark ? "dark" : "light");
  } catch (e) { /* التخزين غير متاح */ }
  // منع تكبير الصفحة بالقرص على iOS (لا يحترم user-scalable)
  ["gesturestart", "gesturechange", "gestureend"].forEach(function (name) {
    document.addEventListener(name, function (e) { if (root.getAttribute("data-device") === "mobile") e.preventDefault(); });
  });
})();
