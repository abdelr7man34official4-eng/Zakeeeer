import { h } from "./dom.js";
import { icon } from "./icons.js";
import { logo } from "./logo.js";
import { isValidPhoto } from "../utils/photo-logic.js";

export const brand = (href = "#/", { animate = false } = {}) =>
  h("a", { class: "brand", href, "aria-label": "ذاكر" }, logo({ animate }));

export const pageHead = (title, subtitle) =>
  h("header", { class: "page-head" }, h("h1", {}, title), h("p", { class: "muted" }, subtitle));

/** صورة رمزية: صورة الطالب إن وُجدت وصحّت، وإلا أول حرف من اسمه بلون مختار */
export const avatar = (profile, extra = "", props = {}) => {
  const photo = isValidPhoto(profile.photo) ? profile.photo : null;
  return h(props.href ? "a" : "span", { class: `avatar ${extra}${photo ? " has-photo" : ""}`, "data-color": profile.avatar, ...props },
    photo ? h("img", { src: photo, alt: "", decoding: "async" }) : Array.from(profile.displayName)[0]);
};

export const stat = (label, value) =>
  h("div", { class: "card stat" }, h("span", { class: "muted" }, label), h("strong", {}, String(value)));

const COLORS = ["#2c5580", "#4f7d68", "#d9984a", "#a9555f", "#71548a", "#5c8fa8"];

/** رسم مكتبة: books = عدد الكتب، shelves = رفوف مفتوحة، locked = رفوف مقفلة */
export function bookcase({ books = 0, shelves = 1, locked = 1, animate = false, label }) {
  const perShelf = 8;
  let n = 0;
  const rows = Array.from({ length: shelves }, () => {
    const items = [];
    while (items.length < perShelf && n < books) {
      items.push(h("span", {
        class: `book${animate ? " drop" : ""}`,
        style: `--c:${COLORS[n % COLORS.length]};--h:${62 + ((n * 17) % 30)}px;--d:${n * 0.07}s`,
      }));
      n++;
    }
    return h("div", { class: "shelf" }, items, h("span", { class: "plant" }));
  });
  for (let i = 0; i < locked; i++) rows.push(h("div", { class: "shelf shelf-locked" }, icon("lock", 18), "رف مقفل"));
  return h("div", { class: "bookcase", role: "img", "aria-label": label }, rows);
}

/** زر العين: يُظهر كلمة المرور ويُخفيها ليراجع الطالب ما كتبه */
function withEye(input) {
  const button = h("button", { class: "eye", type: "button", "aria-pressed": "false", "aria-label": "إظهار كلمة المرور", title: "إظهار كلمة المرور" }, icon("eye", 20));
  button.addEventListener("click", () => {
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    button.setAttribute("aria-pressed", String(visible));
    const label = visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور";
    button.setAttribute("aria-label", label);
    button.title = label;
    button.replaceChildren(icon(visible ? "eyeOff" : "eye", 20));
    input.focus({ preventScroll: true });
  });
  return h("div", { class: "pw-wrap" }, input, button);
}

/** حقل نموذج مع رسالة خطأ مرتبطة به */
export function field({ name, label, type = "text", hint, validate, control, ...props }) {
  const id = `f-${name}`;
  const input = control
    ? h(control.tag, { id, name, ...props }, control.children || [])
    : h("input", { id, name, type, ...props });
  const isPassword = !control && type === "password";
  if (control && props.value != null) input.value = props.value;
  const error = h("span", { class: "error", id: `${id}-error`, role: "alert" });
  input.setAttribute("aria-describedby", error.id);
  const el = h("div", { class: "field" }, h("label", { for: id }, label), isPassword ? withEye(input) : input, hint && h("span", { class: "hint" }, hint), error);
  return {
    el, input,
    check() {
      const message = validate ? validate(input.value) : "";
      error.textContent = message;
      input.setAttribute("aria-invalid", String(Boolean(message)));
      return !message;
    },
  };
}

/** يربط النموذج: تحقق، منع الإرسال المزدوج، وعرض الخطأ */
export function bindForm(form, fields, onValid, onError) {
  form.noValidate = true;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const results = fields.map((f) => f.check());
    if (results.includes(false)) { fields[results.indexOf(false)].input.focus(); return; }
    const button = form.querySelector('[type="submit"]');
    if (button.disabled) return;
    const text = button.textContent;
    button.disabled = true;
    button.textContent = "لحظة…";
    try { await onValid(); }
    catch (error) { console.error(error); onError(error); }
    finally { button.disabled = false; button.textContent = text; }
  });
}
