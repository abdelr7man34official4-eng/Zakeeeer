// صورة البروفايل تُحفظ مضغوطة داخل مستند الملف (التخزين السحابي يحتاج خطة مدفوعة).
export const PHOTO_MAX_CHARS = 16000; // نفس الحد في firestore.rules
export const PHOTO_SIZES = [192, 160, 128, 96];
export const PHOTO_QUALITIES = [0.82, 0.7, 0.58, 0.45];
export const PHOTO_INPUT_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_INPUT_TYPES = ["image/jpeg", "image/png", "image/webp"];

const PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
/** لا نعرض أي نص على أنه صورة قبل التحقق منه، حتى لو جاء من قاعدة البيانات */
export const isValidPhoto = (value) => typeof value === "string" && value.length <= PHOTO_MAX_CHARS && PATTERN.test(value);
