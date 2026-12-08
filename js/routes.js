// كل صفحة تُحمَّل عند أول زيارة فقط (تحميل كسول). skeleton = شكل هيكل التحميل.
const lazy = (file, name) => () => import(`./pages/${file}.js`).then((m) => m[name]);

export const routes = {
  "/": { title: "الرئيسية", access: "public", load: lazy("landing", "landingPage"), skeleton: "landing" },
  "/install": { title: "تنزيل التطبيق", access: "public", load: lazy("install", "installPage"), skeleton: "form" },
  "/login": { title: "تسجيل الدخول", access: "guest", load: lazy("auth", "loginPage"), skeleton: "auth" },
  "/register": { title: "حساب جديد", access: "guest", load: lazy("auth", "registerPage"), skeleton: "auth" },
  "/dashboard": { title: "لوحتي", access: "private", load: lazy("dashboard", "dashboardPage"), skeleton: "cards" },
  "/missions": { title: "مهامي", access: "private", load: lazy("missions", "missionsPage"), skeleton: "list" },
  "/paper": { title: "ورقة المواد", access: "private", load: lazy("paper", "paperPage"), skeleton: "form" },
  "/study": { title: "مذاكرة فردية", access: "private", load: lazy("study", "studyPage"), skeleton: "study" },
  "/library": { title: "مكتبتي", access: "private", load: lazy("library", "libraryPage"), skeleton: "cards" },
  "/stats": { title: "الإحصائيات", access: "private", load: lazy("stats", "statsPage"), skeleton: "cards" },
  "/rooms": { title: "غرف المذاكرة", access: "private", load: lazy("rooms", "roomsPage"), skeleton: "split" },
  "/friends": { title: "الأصدقاء", access: "private", load: lazy("friends", "friendsPage"), skeleton: "split" },
  "/leaderboard": { title: "المتصدرون", access: "private", load: lazy("leaderboard", "leaderboardPage"), skeleton: "list" },
  "/profile": { title: "ملفي", access: "private", load: lazy("profile", "profilePage"), skeleton: "form" },
  "/settings": { title: "الإعدادات", access: "private", load: lazy("settings", "settingsPage"), skeleton: "form" },
};
