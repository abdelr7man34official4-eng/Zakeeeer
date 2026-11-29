import { h } from "../ui/dom.js";
import { pageHead, stat } from "../ui/components.js";
import { barChart } from "../ui/chart.js";
import { watchStudy, retryStudy } from "../core/study-data.js";
import { watchSessionData, retrySessionData } from "../core/session-data.js";
import { watchProgressData } from "../core/progress-data.js";
import { dailyStudy, weeklyStudy, topSubject, weeklyRate } from "../utils/stats-logic.js";
import { sumStudy, formatDuration } from "../utils/timer-logic.js";
import { currentStreak } from "../utils/xp-logic.js";
import { errorMessage } from "../utils/errors.js";

const short = (seconds) => (seconds >= 3600 ? `${(seconds / 3600).toFixed(1)}س` : `${Math.floor(seconds / 60)}د`);
const dayName = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "numeric" });
const dayMonth = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "numeric" });

export function statsPage({ state, onCleanup }) {
  const uid = state.user.uid;
  let study;
  let log;
  let progress;
  let signature = "";
  const view = h("div", { class: "stack" });

  function draw() {
    if (!study || !log) return;
    const error = study.error || log.error;
    if (error) {
      signature = "";
      view.replaceChildren(h("section", { class: "card soon" }, h("p", {}, errorMessage(error)),
        h("button", { class: "btn btn-primary", type: "button", onClick: () => { if (study.error) retryStudy(uid); if (log.error) retrySessionData(uid); } }, "إعادة المحاولة")));
      return;
    }
    if (study.status === "loading" || log.status === "loading") {
      signature = "";
      view.replaceChildren(h("div", { class: "loader", role: "status" }, h("span", { class: "spinner" }), "جارٍ حساب إحصائياتك…"));
      return;
    }
    const summary = progress?.summary;
    const key = JSON.stringify([study.missions, study.subjects, log.sessions, summary]);
    if (key === signature) return;
    signature = key;
    const { missions, subjects } = study;
    const { sessions } = log;
    const done = missions.filter((m) => m.status === "done").length;
    const pending = missions.length - done;
    const weeks = weeklyStudy(sessions, missions, 4);
    const [previous, current] = weeks.slice(-2);
    const diff = current.seconds - previous.seconds;
    const top = topSubject(sessions, subjects);

    view.replaceChildren(
      h("div", { class: "grid" },
        stat("إجمالي المذاكرة", formatDuration(sumStudy(sessions))),
        stat("محاضرات مكتملة", done),
        stat("مهام متبقية", pending),
        stat("أيام الاستمرارية", summary ? currentStreak(summary) : "…"),
        stat("أكثر مادة مذاكرة", top ? top.name : "—"),
        stat("معدل الإنجاز الأسبوعي", `${weeklyRate(current.done, pending)}%`)),
      h("p", { class: "muted" }, `هذا الأسبوع أنجزت ${current.done} من المحاضرات. المعدل = المنجز في آخر 7 أيام ÷ (المنجز فيها + المتبقي). الاستمرارية تحسب الأيام التي فيها جلسة 5 دقائق فأكثر.`),
      barChart({
        title: "وقت المذاكرة في آخر 7 أيام", format: formatDuration,
        items: dailyStudy(sessions, 7).map((d) => ({ value: d.seconds, short: short(d.seconds), label: dayMonth.format(d.date), full: dayName.format(d.date) })),
      }),
      h("p", { class: "notice" }, !current.seconds && !previous.seconds ? "ابدأ جلسة لتظهر المقارنة بين الأسابيع."
        : diff === 0 ? "ذاكرت هذا الأسبوع مثل الأسبوع السابق."
        : `ذاكرت هذا الأسبوع ${diff > 0 ? "أكثر" : "أقل"} من السابق بمقدار ${formatDuration(Math.abs(diff))}.`),
      barChart({
        title: "مقارنة آخر 4 أسابيع", format: formatDuration,
        items: weeks.map((w, i) => ({ value: w.seconds, short: short(w.seconds), label: i === 3 ? "الحالي" : `من ${dayMonth.format(w.start)}`, full: `من ${dayMonth.format(w.start)} إلى ${dayMonth.format(w.end)} (${w.done} محاضرات)` })),
      }));
  }

  onCleanup(watchStudy(uid, (data) => { study = data; draw(); }));
  onCleanup(watchSessionData(uid, (data) => { log = data; draw(); }));
  onCleanup(watchProgressData(uid, (data) => { progress = data; draw(); }));

  return h("div", {}, pageHead("الإحصائيات", "تقدمك الدراسي بالأرقام."), view);
}
