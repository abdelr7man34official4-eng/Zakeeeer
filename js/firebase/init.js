import { firebaseConfig, isConfigured } from "../config/firebase-config.js";

const VERSION = "13.3.0";
const CDN = `https://www.gstatic.com/firebasejs/${VERSION}`;
let ready;

/**
 * قاعدة البيانات مع تخزين دائم على الجهاز (IndexedDB): تفتح بياناتك بدون إنترنت،
 * والتعديلات التي تتم بدون اتصال تُحفظ وتُرفع تلقائياً عند عودة الإنترنت.
 * إن لم يدعم المتصفح ذلك (مثل بعض أوضاع التصفح الخاص) نرجع للوضع العادي.
 */
function openDatabase(app, fs) {
  try {
    if (fs.initializeFirestore && fs.persistentLocalCache && fs.persistentMultipleTabManager) {
      return fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
    }
  } catch (error) { console.warn("التخزين الدائم غير متاح، سنستخدم الذاكرة فقط.", error); }
  return fs.getFirestore(app);
}

/** يحمّل Firebase مرة واحدة وعند الحاجة فقط */
export function getFirebase() {
  if (!isConfigured) return Promise.reject(Object.assign(new Error("not configured"), { code: "app/not-configured" }));
  ready ??= Promise.all([
    import(`${CDN}/firebase-app.js`),
    import(`${CDN}/firebase-auth.js`),
    import(`${CDN}/firebase-firestore.js`),
  ]).then(([appMod, authMod, fs]) => {
    const app = appMod.initializeApp(firebaseConfig);
    const auth = authMod.getAuth(app);
    auth.languageCode = "ar";
    return { auth, db: openDatabase(app, fs), authMod, fs };
  });
  return ready;
}
