// Service Worker: يخلّي ذاكر يعمل بدون إنترنت.
// - عند أول تثبيت نحفظ كل ملفات الموقع + مكتبة Firebase + الخطوط على الجهاز.
// - عند الفتح: نجرّب الشبكة أولاً (فتظهر التحديثات فور نشرها)، وإن انقطعت أو تأخرت نستخدم النسخة المحفوظة.
// - مهم: عند إضافة ملف جديد للمشروع ضعه في قائمة LOCAL، وغيّر رقم CACHE (v3، v4…) مع كل نشر كبير.
const CACHE = "zakker-v8";
const FIREBASE_VERSION = "13.5.0"; // لازم يطابق VERSION في js/firebase/init.js
const FIREBASE_BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/`;
const FIREBASE_ENTRY = ["firebase-app.js", "firebase-auth.js", "firebase-firestore.js"];
const FONTS_CSS = "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600&family=Reem+Kufi:wght@500;700&family=Playpen+Sans+Arabic:wght@400;600&display=swap";
const NETWORK_WAIT = 3500; // لو الشبكة بطيئة أكثر من كذا والنسخة المحفوظة موجودة نستخدمها فوراً

const LOCAL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "assets/apple-touch-icon.png",
  "assets/favicon.svg",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/icon-maskable-512.png",
  "assets/logo-dark.png",
  "assets/logo-dark.svg",
  "assets/logo-light.png",
  "assets/logo-light.svg",
  "assets/logo-mono.svg",
  "assets/logo.svg",
  "css/base.css",
  "css/components.css",
  "css/cord.css",
  "css/desktop.css",
  "css/footer.css",
  "css/koi.css",
  "css/launch.css",
  "css/layout.css",
  "css/logo.css",
  "css/mobile.css",
  "css/notes.css",
  "css/pages.css",
  "css/paper.css",
  "css/planner.css",
  "css/tokens.css",
  "js/boot.js",
  "js/config/firebase-config.js",
  "js/config/links.js",
  "js/core/badges.js",
  "js/core/friends-data.js",
  "js/core/install.js",
  "js/core/jobs.js",
  "js/core/library-data.js",
  "js/core/live-store.js",
  "js/core/local-timer.js",
  "js/core/notes-data.js",
  "js/core/offline-sync.js",
  "js/core/planner-data.js",
  "js/core/progress-data.js",
  "js/core/router.js",
  "js/core/session-data.js",
  "js/core/store.js",
  "js/core/study-data.js",
  "js/core/theme.js",
  "js/firebase/init.js",
  "js/main.js",
  "js/pages/ai-note.js",
  "js/pages/ai-quiz.js",
  "js/pages/ai.js",
  "js/pages/auth.js",
  "js/pages/dashboard.js",
  "js/pages/friend.js",
  "js/pages/friends.js",
  "js/pages/install.js",
  "js/pages/landing.js",
  "js/pages/leaderboard.js",
  "js/pages/library.js",
  "js/pages/mission-forms.js",
  "js/pages/missions.js",
  "js/pages/paper.js",
  "js/pages/planner-fitness.js",
  "js/pages/planner-forest.js",
  "js/pages/planner-goals.js",
  "js/pages/planner-habits.js",
  "js/pages/planner-notes.js",
  "js/pages/planner-trips.js",
  "js/pages/planner-year.js",
  "js/pages/planner.js",
  "js/pages/profile.js",
  "js/pages/room.js",
  "js/pages/rooms.js",
  "js/pages/settings.js",
  "js/pages/shop.js",
  "js/pages/stats.js",
  "js/pages/study.js",
  "js/routes.js",
  "js/services/ai.service.js",
  "js/services/auth.service.js",
  "js/services/challenges.service.js",
  "js/services/friends.service.js",
  "js/services/library.service.js",
  "js/services/missions.service.js",
  "js/services/notes.service.js",
  "js/services/photo.service.js",
  "js/services/planner.service.js",
  "js/services/progress.service.js",
  "js/services/rooms.service.js",
  "js/services/study.service.js",
  "js/services/user.service.js",
  "js/ui/chart.js",
  "js/ui/components.js",
  "js/ui/device.js",
  "js/ui/dialog.js",
  "js/ui/dom.js",
  "js/ui/icons.js",
  "js/ui/koi.js",
  "js/ui/library-view.js",
  "js/ui/logo.js",
  "js/ui/net-status.js",
  "js/ui/note-view.js",
  "js/ui/people.js",
  "js/ui/planner/art.js",
  "js/ui/planner/kit.js",
  "js/ui/pond.js",
  "js/ui/progress-view.js",
  "js/ui/pull-cord.js",
  "js/ui/shell.js",
  "js/ui/skeleton.js",
  "js/ui/social.js",
  "js/ui/splash.js",
  "js/ui/toast.js",
  "js/ui/transition.js",
  "js/ui/write.js",
  "js/utils/ai-logic.js",
  "js/utils/errors.js",
  "js/utils/files.js",
  "js/utils/library-logic.js",
  "js/utils/mission-logic.js",
  "js/utils/net.js",
  "js/utils/offline-logic.js",
  "js/utils/paper-logic.js",
  "js/utils/photo-logic.js",
  "js/utils/planner-logic.js",
  "js/utils/room-logic.js",
  "js/utils/social-logic.js",
  "js/utils/stats-logic.js",
  "js/utils/timer-logic.js",
  "js/utils/validators.js",
  "js/utils/xp-logic.js"
];

const here = (path) => new URL(path, self.registration.scope).href;

async function remember(cache, url) {
  const response = await fetch(new Request(url, { cache: "reload" }));
  if (response.ok) await cache.put(url, response);
  return response.ok;
}

/** يحفظ ملف Firebase وكل ملف يستورده (Firebase مقسوم لعدة ملفات) */
async function rememberModules(cache, url, seen = new Set()) {
  if (seen.has(url)) return;
  seen.add(url);
  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) return;
  await cache.put(url, response.clone());
  const code = await response.text();
  for (const match of code.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+\.js)["']/g)) {
    const next = new URL(match[1], url).href;
    if (next.startsWith(FIREBASE_BASE)) await rememberModules(cache, next, seen);
  }
}

/** الخط: ملف الـ CSS ثم ملفات الخط التي يشير إليها */
async function rememberFonts(cache) {
  const response = await fetch(FONTS_CSS, { mode: "cors" });
  if (!response.ok) return;
  await cache.put(FONTS_CSS, response.clone());
  const css = await response.text();
  const urls = [...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
  await Promise.all(urls.map((u) => fetch(u, { mode: "cors" }).then((r) => r.ok && cache.put(u, r)).catch(() => {})));
}

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(LOCAL.map((path) => remember(cache, here(path)).catch(() => false)));
  await Promise.all([
    ...FIREBASE_ENTRY.map((file) => rememberModules(cache, FIREBASE_BASE + file).catch(() => {})),
    rememberFonts(cache).catch(() => {}),
  ]);
}

self.addEventListener("install", (event) => event.waitUntil(precache().then(() => self.skipWaiting())));

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// الصفحة تطلب تجديد النسخة المحفوظة من وقت لآخر (وهي متصلة)
self.addEventListener("message", (event) => {
  if (event.data === "refresh") event.waitUntil(precache().catch(() => {}));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const navigate = request.mode === "navigate";
  const cached = (await cache.match(request, { ignoreSearch: navigate }))
    || (navigate ? (await cache.match(here("index.html"))) || (await cache.match(here("./"))) : undefined);
  const network = fetch(request).then((response) => {
    if (response.ok && response.type === "basic") cache.put(request, response.clone()).catch(() => {});
    return response;
  });
  network.catch(() => {});
  if (!cached) return network.catch(() => Response.error());
  const wait = new Promise((resolve) => setTimeout(() => resolve(cached), NETWORK_WAIT));
  return Promise.race([network, wait]).catch(() => cached);
}

/** ملفات Firebase والخطوط: نادراً تتغير، فنقدم المحفوظ أولاً */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (response.ok || response.type === "opaque") cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch { return Response.error(); }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) { event.respondWith(networkFirst(request)); return; }
  const cacheable = url.href.startsWith(FIREBASE_BASE) || url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (cacheable) event.respondWith(cacheFirst(request));
  // أي شيء آخر (طلبات قاعدة البيانات والدخول) يمر كما هو
});
