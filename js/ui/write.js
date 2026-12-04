import { toast } from "./toast.js";
import { errorMessage } from "../utils/errors.js";

/** ينفذ كتابة دون تجميد الواجهة: التغيير يظهر فوراً، والنتيجة تُعلن عند رد السيرفر */
export function runWrite(promise, success) {
  if (!navigator.onLine) toast("أنت غير متصل. أبقِ الصفحة مفتوحة حتى تتم المزامنة.");
  promise.then(() => success && toast(success)).catch((error) => {
    console.error(error);
    toast(error?.code === "not-found" ? "هذا العنصر لم يعد موجوداً." : errorMessage(error), "error");
  });
}
