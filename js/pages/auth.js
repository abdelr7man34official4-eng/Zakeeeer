import { h } from "../ui/dom.js";
import { brand, field, bindForm } from "../ui/components.js";
import { siteFooter } from "../ui/social.js";
import { toast } from "../ui/toast.js";
import { login, register, resetPassword } from "../services/auth.service.js";
import { validators } from "../utils/validators.js";
import { errorMessage } from "../utils/errors.js";
import { isConfigured } from "../config/firebase-config.js";

function authLayout(mode, form) {
  const tab = (path, label) => h("a", { href: `#${path}`, "aria-current": mode === path ? "page" : null }, label);
  return h("div", {},
    h("main", { class: "auth-wrap", id: "main", tabindex: "-1" },
      h("div", { class: "auth-logo" }, brand("#/", { animate: true })),
      h("div", { class: "card" },
        h("nav", { class: "tabs" }, tab("/login", "تسجيل الدخول"), tab("/register", "حساب جديد")),
        !isConfigured && h("p", { class: "notice notice-danger" }, "Firebase غير مربوط بعد، لذلك التسجيل متوقف. اتبع خطوات ملف README."),
        form)),
    h("div", { class: "container" }, siteFooter()));
}

const submit = (label) => h("button", { class: "btn btn-primary btn-block", type: "submit", disabled: !isConfigured }, label);
const errorBox = () => h("p", { class: "notice notice-danger", role: "alert", hidden: true });
const show = (box) => (error) => { box.textContent = errorMessage(error); box.hidden = false; };

export function loginPage() {
  const email = field({ name: "email", label: "البريد الإلكتروني", type: "email", autocomplete: "email", dir: "ltr", validate: validators.email });
  const password = field({ name: "password", label: "كلمة المرور", type: "password", autocomplete: "current-password", dir: "ltr", validate: validators.password });
  const box = errorBox();
  const reset = h("button", {
    class: "btn-link", type: "button", disabled: !isConfigured,
    onClick: async () => {
      box.hidden = true;
      if (!email.check()) { email.input.focus(); return; }
      reset.disabled = true;
      try {
        await resetPassword(email.input.value.trim());
        toast("إن كان البريد مسجلاً فستصلك رسالة لإعادة التعيين.");
      } catch (error) { show(box)(error); }
      finally { reset.disabled = false; }
    },
  }, "نسيت كلمة المرور؟");
  const form = h("form", {}, h("h1", {}, "أهلاً بعودتك"), box, email.el, password.el, submit("دخول"), reset);
  bindForm(form, [email, password], async () => {
    box.hidden = true;
    await login(email.input.value.trim(), password.input.value);
  }, show(box));
  return authLayout("/login", form);
}

export function registerPage() {
  const name = field({ name: "name", label: "اسمك", autocomplete: "name", maxlength: 40, validate: validators.name, hint: "سيظهر لزملائك لاحقاً." });
  const email = field({ name: "email", label: "البريد الإلكتروني", type: "email", autocomplete: "email", dir: "ltr", validate: validators.email });
  const password = field({ name: "password", label: "كلمة المرور", type: "password", autocomplete: "new-password", dir: "ltr", validate: validators.newPassword, hint: "8 خانات على الأقل، بها حرف ورقم." });
  const confirm = field({ name: "confirm", label: "تأكيد كلمة المرور", type: "password", autocomplete: "new-password", dir: "ltr", validate: (v) => (v && v === password.input.value ? "" : "كلمتا المرور غير متطابقتين.") });
  const box = errorBox();
  const form = h("form", {}, h("h1", {}, "ابدأ مكتبتك"), box, name.el, email.el, password.el, confirm.el, submit("إنشاء الحساب"));
  bindForm(form, [name, email, password, confirm], async () => {
    box.hidden = true;
    await register(name.input.value.trim(), email.input.value.trim(), password.input.value);
  }, show(box));
  return authLayout("/register", form);
}
