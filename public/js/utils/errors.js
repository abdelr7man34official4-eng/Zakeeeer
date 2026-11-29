const MESSAGES = {
  "app/not-configured": "لم يتم ربط Firebase بعد. راجع ملف README.",
  "auth/email-already-in-use": "هذا البريد مسجل بالفعل. جرّب تسجيل الدخول.",
  "auth/invalid-credential": "البريد أو كلمة المرور غير صحيحة.",
  "auth/invalid-email": "البريد الإلكتروني غير صالح.",
  "auth/weak-password": "كلمة المرور ضعيفة.",
  "auth/password-does-not-meet-requirements": "كلمة المرور لا تطابق شروط المشروع.",
  "auth/too-many-requests": "محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.",
  "auth/network-request-failed": "تعذر الاتصال. تحقق من الإنترنت.",
  "auth/user-disabled": "هذا الحساب موقوف.",
  "auth/operation-not-allowed": "فعّل طريقة Email/Password من Firebase Console.",
  "auth/configuration-not-found": "لم تُفعّل خدمة Authentication في Firebase Console بعد.",
  "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "مفتاح apiKey في ملف الإعدادات غير صحيح.",
  "shop/owned": "تملك هذا العنصر بالفعل.",
  "shop/poor": "رصيدك لا يكفي.",
  "study/active-exists": "لديك جلسة جارية بالفعل. أنهها أولاً.",
  "study/gone": "تغيرت هذه الجلسة من جهاز أو نافذة أخرى.",
  "study/too-short": "لا تُسجل جلسة أقل من دقيقة مذاكرة.",
  "permission-denied": "رُفض الوصول. تأكد من نشر قواعد Firestore.",
  "not-found": "قاعدة بيانات Firestore غير موجودة. أنشئها من Firebase Console.",
  unavailable: "الخدمة غير متاحة الآن. تحقق من الإنترنت.",
};
export function errorMessage(error) {
  return MESSAGES[error?.code] || "حدث خطأ غير متوقع. أعد المحاولة.";
}
