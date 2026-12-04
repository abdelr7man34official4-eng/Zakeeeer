const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validators = {
  name: (v) => (v.trim().length < 2 || v.trim().length > 40 ? "الاسم يجب أن يكون من 2 إلى 40 حرفاً." : ""),
  email: (v) => (EMAIL.test(v.trim()) ? "" : "اكتب بريداً إلكترونياً صحيحاً."),
  newPassword: (v) => (v.length < 8 || !/\p{L}/u.test(v) || !/\d/.test(v) ? "كلمة المرور 8 خانات على الأقل وتحتوي على حرف ورقم." : ""),
  password: (v) => (v ? "" : "اكتب كلمة المرور."),
  maxText: (max) => (v) => (v.trim().length > max ? `الحد الأقصى ${max} حرفاً.` : ""),
  title: (v) => (v.trim().length < 1 || v.trim().length > 100 ? "اكتب اسم المحاضرة (حتى 100 حرف)." : ""),
  subjectName: (v) => (v.trim().length < 1 || v.trim().length > 40 ? "اكتب اسم المادة (حتى 40 حرفاً)." : ""),
  intRange: (min, max) => (v) => (/^\d+$/.test(String(v).trim()) && Number(v) >= min && Number(v) <= max ? "" : `اكتب رقماً صحيحاً من ${min} إلى ${max}.`),
  roomName: (v) => (v.trim().length < 2 || v.trim().length > 40 ? "اسم الغرفة من 2 إلى 40 حرفاً." : ""),
  challengeTitle: (v) => (v.trim().length < 2 || v.trim().length > 60 ? "اسم التحدي من 2 إلى 60 حرفاً." : ""),
  goal: (v) => (Number.isInteger(Number(v)) && v >= 15 && v <= 720 ? "" : "اختر رقماً صحيحاً من 15 إلى 720 دقيقة."),
};
