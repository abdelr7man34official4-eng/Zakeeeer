import { landingPage } from "./pages/landing.js";
import { loginPage, registerPage } from "./pages/auth.js";
import { dashboardPage } from "./pages/dashboard.js";
import { missionsPage } from "./pages/missions.js";
import { studyPage } from "./pages/study.js";
import { profilePage } from "./pages/profile.js";
import { settingsPage } from "./pages/settings.js";
import { placeholderPage, PAGES } from "./pages/placeholder.js";

export const routes = {
  "/": { title: "الرئيسية", access: "public", page: landingPage },
  "/login": { title: "تسجيل الدخول", access: "guest", page: loginPage },
  "/register": { title: "حساب جديد", access: "guest", page: registerPage },
  "/dashboard": { title: "لوحتي", access: "private", page: dashboardPage },
  "/missions": { title: "مهامي", access: "private", page: missionsPage },
  "/study": { title: "مذاكرة فردية", access: "private", page: studyPage },
  "/profile": { title: "ملفي", access: "private", page: profilePage },
  "/settings": { title: "الإعدادات", access: "private", page: settingsPage },
  ...Object.fromEntries(Object.entries(PAGES).map(([path, [title]]) => [path, { title, access: "private", page: placeholderPage }])),
};
