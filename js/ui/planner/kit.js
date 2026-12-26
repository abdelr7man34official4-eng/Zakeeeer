// أدوات مشتركة لصفحات المخطط: شريط التنقل، هيكل الصفحة المرتبط بالبيانات، ونافذة الإدخال.
import { h, fill } from "../dom.js";
import { openDialog } from "../dialog.js";
import { toast } from "../toast.js";
import { loadingBox } from "../skeleton.js";
import { errorMessage } from "../../utils/errors.js";
import { watchYear, retryYear, saveYear } from "../../core/planner-data.js";
import { dateKey, clampToYear } from "../../utils/planner-logic.js";

export const TABS = [
  ["/planner", "اليوم"], ["/planner/habits", "العادات"], ["/planner/goals", "الأهداف والقراءة"], ["/planner/year", "السنة"],
  ["/planner/forest", "الحديقة"], ["/planner/fitness", "الرياضة"], ["/planner/trips", "السفر"], ["/planner/notes", "ملاحظات"],
];

export const plannerTabs = (active) =>
  h("nav", { class: "pl-tabs", "aria-label": "أقسام المخطط" },
    TABS.map(([path, label]) => h("a", { href: `#${path}`, "aria-current": path === active ? "page" : null }, label)));

/**
 * هيكل صفحة مخطط: شريط الأقسام ثم المحتوى، ويُعاد رسمه كلما تغيرت البيانات.
 * build({doc, uid, today, name, save}) يرجع عناصر. يحافظ على التركيز في الحقول التي عليها data-keep.
 */
export function plannerPage({ state, onCleanup }, active, build, { header } = {}) {
  const uid = state.user.uid;
  const body = h("div", { class: "pl-body" }, loadingBox("جارٍ فتح مخططك…"));
  const ctx = (doc) => ({
    doc, uid, name: state.profile?.displayName ?? "", today: clampToYear(dateKey()), // قبل 2027 نعرض 1 يناير ليعمل المخطط من الآن
    save: (ops) => saveYear(uid, ops).catch((error) => { console.error(error); toast(errorMessage(error), "error"); }),
  });
  onCleanup(watchYear(uid, (data) => {
    if (data.status === "loading") return;
    const keep = document.activeElement?.dataset?.keep;
    if (data.status === "error") {
      fill(body, h("p", { class: "notice notice-danger" }, errorMessage(data.error)),
        h("button", { class: "btn btn-primary", type: "button", onClick: () => retryYear(uid) }, "إعادة المحاولة"));
      return;
    }
    fill(body, build(ctx(data.doc)));
    if (keep) body.querySelector(`[data-keep="${keep}"]`)?.focus();
  }));
  return h("div", { class: "pl" }, header?.(), plannerTabs(active), body);
}

/** نافذة إدخال: fields = [{name,label,type,value,options,placeholder,required,max,min,step}] */
export function promptDialog(title, fields, submitLabel, onSubmit) {
  return openDialog(title, (close) => {
    const inputs = fields.map((f) => {
      const id = `pd-${f.name}`;
      const control = f.options
        ? h("select", { id, name: f.name }, f.options.map(([v, l]) => h("option", { value: v }, l)))
        : f.type === "textarea"
          ? h("textarea", { id, name: f.name, rows: "4", maxlength: f.max ?? 400, placeholder: f.placeholder })
          : h("input", { id, name: f.name, type: f.type ?? "text", maxlength: f.type === "text" || !f.type ? (f.max ?? 80) : null, min: f.min, max: f.type === "number" ? f.max : null, step: f.step, placeholder: f.placeholder, autocomplete: "off" });
      if (f.value != null) control.value = f.value;
      return { f, control, el: h("div", { class: "field" }, h("label", { for: id }, f.label), control) };
    });
    const error = h("p", { class: "error", role: "alert" });
    const form = h("form", { novalidate: true }, inputs.map((i) => i.el), error,
      h("div", { class: "actions" }, h("button", { class: "btn btn-primary", type: "submit" }, submitLabel),
        h("button", { class: "btn btn-ghost", type: "button", onClick: close }, "إلغاء")));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = {};
      for (const { f, control } of inputs) {
        const raw = control.value.trim();
        if (f.required && !raw) { error.textContent = `اكتب ${f.label}.`; control.focus(); return; }
        values[f.name] = f.type === "number" ? (raw === "" ? null : Number(raw)) : raw;
        if (f.type === "number" && raw !== "" && !Number.isFinite(values[f.name])) { error.textContent = `${f.label}: اكتب رقماً.`; control.focus(); return; }
      }
      close();
      onSubmit(values);
    });
    queueMicrotask(() => inputs[0]?.control.focus());
    return form;
  });
}

/** مجموعة أزرار اختيار (ألوان/أنواع) تتحدث فوراً داخل نافذة */
export const iconBtn = (label, onClick, extra = {}) => h("button", { class: "pl-ic", type: "button", "aria-label": label, title: label, onClick, ...extra });
