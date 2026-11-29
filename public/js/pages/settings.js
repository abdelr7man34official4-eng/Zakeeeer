import { h } from "../ui/dom.js";
import { pageHead, field, bindForm } from "../ui/components.js";
import { toast } from "../ui/toast.js";
import { saveSettings } from "../services/user.service.js";
import { resetPassword } from "../services/auth.service.js";
import { validators } from "../utils/validators.js";
import { errorMessage } from "../utils/errors.js";
import { setState } from "../core/store.js";
import { applyPrefs } from "../core/theme.js";

export function settingsPage({ state }) {
  const { user, settings } = state;
  const theme = field({
    name: "theme", label: "المظهر", value: settings.theme,
    control: { tag: "select", children: [["system", "حسب الجهاز"], ["light", "فاتح"], ["dark", "داكن"]].map(([v, t]) => h("option", { value: v }, t)) },
  });
  const goal = field({ name: "goal", label: "الهدف اليومي بالدقائق", type: "number", min: 15, max: 720, step: 1, inputmode: "numeric", value: settings.dailyGoalMinutes, validate: validators.goal });
  const motion = h("input", { type: "checkbox", id: "motion", checked: settings.reduceMotion });
  const form = h("form", { class: "card" }, h("h2", {}, "تفضيلاتك"), theme.el, goal.el,
    h("label", { class: "check" }, motion, "تقليل الحركة والأنيميشن"),
    h("button", { class: "btn btn-primary", type: "submit" }, "حفظ الإعدادات"));

  bindForm(form, [theme, goal], async () => {
    const next = { theme: theme.input.value, dailyGoalMinutes: Number(goal.input.value), reduceMotion: motion.checked };
    await saveSettings(user.uid, next);
    applyPrefs(next);
    toast("تم حفظ الإعدادات.");
    setState({ settings: next });
  }, (error) => toast(errorMessage(error), "error"));

  const reset = h("button", {
    class: "btn btn-ghost", type: "button",
    onClick: async () => {
      reset.disabled = true;
      try { await resetPassword(user.email); toast("أرسلنا رابط تغيير كلمة المرور إلى بريدك."); }
      catch (error) { toast(errorMessage(error), "error"); reset.disabled = false; }
    },
  }, "إرسال رابط تغيير كلمة المرور");

  return h("div", {}, pageHead("الإعدادات", "اضبط ذاكر على طريقتك."),
    h("div", { class: "stack" }, form, h("section", { class: "card" }, h("h2", {}, "الأمان"), reset)));
}
