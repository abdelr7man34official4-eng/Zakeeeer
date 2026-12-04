import { firebaseConfig, isConfigured } from "../config/firebase-config.js";

const VERSION = "13.3.0";
const CDN = `https://www.gstatic.com/firebasejs/${VERSION}`;
let ready;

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
    return { auth, db: fs.getFirestore(app), authMod, fs };
  });
  return ready;
}
