// الصق هنا إعدادات تطبيق الويب من:
// Firebase Console ← Project settings ← General ← Your apps ← SDK setup (Config)
// هذه القيم ليست سرية، والحماية تتم بقواعد Firestore.
// تحذير: لا تضع هنا أبداً ملف Service Account أو أي مفتاح إداري.
export const firebaseConfig = {
  apiKey: "AIzaSyAXY5CaBqgA8vDVyVA99zkqtjNYQjTes20",
  authDomain: "zakker-94751.firebaseapp.com",
  projectId: "zakker-94751",
  appId: "1:324321577386:web:470840026c7d0aca7dc3d3",
};

export const isConfigured = !Object.values(firebaseConfig).some((v) => !v || v.includes("PUT_YOUR"));
