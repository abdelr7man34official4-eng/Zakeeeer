// نفس شرط boot.js: الهاتف (أو الجهاز اللمسي الصغير) يأخذ نسخة الهاتف، وغيره نسخة الكمبيوتر
export const mobileQuery = window.matchMedia("(max-width: 860px), (pointer: coarse) and (max-width: 1100px)");
export const isMobile = () => mobileQuery.matches;
