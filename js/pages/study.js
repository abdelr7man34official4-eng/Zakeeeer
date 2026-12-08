import { h } from "../ui/dom.js";
import { loadingBox } from "../ui/skeleton.js";
import { icon } from "../ui/icons.js";
import { pageHead, stat } from "../ui/components.js";
import { confirmDialog } from "../ui/dialog.js";
import { toast } from "../ui/toast.js";
import { runWrite } from "../ui/write.js";
import { watchStudy, retryStudy } from "../core/study-data.js";
import { watchSessionData, retrySessionData } from "../core/session-data.js";
import { startSession, changeState, endSession, discardSession, serverNow } from "../services/study.service.js";
import { setMissionDone } from "../services/missions.service.js";
import { sortMissions } from "../utils/mission-logic.js";
import { totals, formatClock, formatDuration, sumStudy, sessionsOfDay, newestFirst, MIN_SESSION } from "../utils/timer-logic.js";
import { errorMessage } from "../utils/errors.js";
import { currentParam } from "../core/router.js";

const STATE = { running: "تذاكر الآن", paused: "متوقف مؤقتاً", break: "استراحة" };

let kept = null;

export function studyPage({ state, onCleanup }) {
  const uid = state.user.uid;
  let study;
  let log;
  // ملخص الجلسة يبقى لدقيقتين حتى لو أُعيد رسم الصفحة (مثلاً بعد تحديث النقاط)
  let summary = kept && Date.now() - kept.at < 120000 ? kept.value : null;
  let selected = currentParam("mission");
  let signature = "";
  let busy = false;
  let shown = 10;
  let clock = null; // عناصر الأرقام التي تتحدث كل ثانية

  const stage = h("section", { class: "card focus" });
  const history = h("div", { class: "stack" });

  /** ينفذ عملية على المؤقت مع منع الضغط المزدوج */
  async function act(action) {
    if (busy) return;
    if (!navigator.onLine) { toast("تحتاج إلى اتصال بالإنترنت للتحكم في المؤقت.", "error"); return; }
    busy = true;
    stage.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    try { await action(); }
    catch (error) { console.error(error); toast(errorMessage(error), "error"); }
    finally { busy = false; signature = ""; draw(); }
  }

  const button = (label, onClick, style = "btn-ghost") => h("button", { class: `btn ${style}`, type: "button", disabled: busy, onClick }, label);

  function finish(timer) {
    const discard = () => confirmDialog("إلغاء الجلسة", "لن يُحفظ أي وقت من هذه الجلسة.", "إلغاء الجلسة", () => act(() => discardSession(uid, timer.sessionId)));
    if (totals(timer, serverNow()).study < MIN_SESSION) {
      toast("لا تُسجل جلسة أقل من دقيقة مذاكرة.");
      discard();
      return;
    }
    confirmDialog("إنهاء الجلسة", "سيُحفظ وقت مذاكرتك في السجل.", "إنهاء وحفظ", () => act(async () => {
      summary = { ...(await endSession(uid, timer.sessionId)), sessionId: timer.sessionId };
      kept = { value: summary, at: Date.now() };
      toast("حُفظت جلستك.");
    }));
  }

  function timerView(timer) {
    const time = h("div", { class: "clock", role: "timer", dir: "ltr" });
    const rest = h("p", { class: "muted" });
    const warning = h("p", { class: "notice", hidden: true }, "توقف العد: بلغت الحد الأقصى للوقت المتواصل (90 دقيقة) أو للجلسة (6 ساعات). أوقف مؤقتاً ثم استكمل، أو أنهِ الجلسة.");
    clock = { time, rest, warning };
    const to = (next) => () => act(() => changeState(uid, timer.sessionId, next));
    return [
      h("span", { class: `badge state-${timer.state}` }, STATE[timer.state]),
      h("h2", {}, timer.missionTitle),
      time, rest, warning,
      h("div", { class: "actions center" },
        timer.state === "running"
          ? [button("إيقاف مؤقت", to("paused"), "btn-primary"), button("خذ استراحة", to("break"))]
          : [button("استكمال المذاكرة", to("running"), "btn-primary"), timer.state === "paused" && button("خذ استراحة", to("break"))],
        button("إنهاء الجلسة", () => finish(timer))),
      h("p", { class: "muted small" }, "يستمر العد حتى لو أغلقت الصفحة، بحد أقصى 90 دقيقة متواصلة."),
    ];
  }

  function summaryView() {
    const mission = study.missions.find((m) => m.id === summary.missionId);
    return [
      icon("timer", 48), h("h2", {}, "أحسنت، انتهت الجلسة"), h("p", {}, summary.missionTitle),
      h("p", {}, `مذاكرة: ${formatDuration(summary.studySeconds)} · استراحة: ${formatDuration(summary.breakSeconds)}`),
      h("div", { class: "actions center" },
        mission?.status === "pending" && button("أنهيت المحاضرة", () => {
          runWrite(setMissionDone(uid, mission.id, true), "اكتملت المهمة.");
        }, "btn-primary"),
        button("جلسة جديدة", () => { summary = null; kept = null; signature = ""; draw(); })),
    ];
  }

  function pickerView() {
    const pending = sortMissions(study.missions.filter((m) => m.status !== "done"), "priority");
    if (!pending.length) {
      return [icon("missions", 44), h("h2", {}, "لا توجد مهمة للمذاكرة"), h("p", { class: "muted" }, "أضف محاضرة أولاً."),
        h("a", { class: "btn btn-primary", href: "#/missions" }, "إلى مهامي")];
    }
    if (!pending.some((m) => m.id === selected)) selected = pending[0].id;
    const select = h("select", { id: "study-mission", value: selected, onChange: (e) => { selected = e.target.value; signature = ""; draw(); } },
      pending.map((m) => h("option", { value: m.id }, m.title)));
    const mission = pending.find((m) => m.id === selected);
    const done = sumStudy(log.sessions.filter((s) => s.missionId === mission.id));
    return [
      icon("timer", 48),
      h("div", { class: "field picker" }, h("label", { for: "study-mission" }, "اختر المحاضرة"), select),
      h("p", { class: "muted" }, `الوقت المتوقع: ${mission.estimatedMinutes} دقيقة · ذاكرت منها: ${formatDuration(done)}`),
      button("ابدأ المذاكرة", () => act(() => startSession(uid, mission)), "btn-primary"),
    ];
  }

  function tick() {
    if (!clock || !log?.timer) return;
    const t = totals(log.timer, serverNow());
    const resting = log.timer.state === "break";
    clock.time.textContent = formatClock(resting ? t.segment : t.study);
    clock.rest.textContent = resting ? `وقت مذاكرتك: ${formatClock(t.study)}` : `الاستراحات: ${formatDuration(t.rest)}`;
    clock.warning.hidden = !t.capped;
  }

  function drawHistory() {
    const sessions = newestFirst(log.sessions);
    const date = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short" });
    history.replaceChildren(
      h("div", { class: "grid summary durations" },
        stat("اليوم", formatDuration(sumStudy(sessionsOfDay(sessions)))),
        stat("الإجمالي", formatDuration(sumStudy(sessions))),
        stat("الجلسات", sessions.length)),
      h("section", { class: "card" }, h("h2", {}, "سجل المذاكرة"),
        sessions.length
          ? h("ul", { class: "next-list" }, sessions.slice(0, shown).map((s) => h("li", {},
            h("span", {}, h("strong", {}, s.missionTitle), h("br"), h("span", { class: "muted small" }, date.format(s.endedAt?.toDate?.() ?? new Date(s.endedAt)))),
            h("span", {}, formatDuration(s.studySeconds)))))
          : h("p", { class: "muted" }, "ستظهر جلساتك هنا بعد إنهاء أول جلسة."),
        sessions.length > shown && h("button", { class: "btn btn-ghost", type: "button", onClick: () => { shown += 20; drawHistory(); } }, "عرض المزيد")));
  }

  function draw() {
    if (!study || !log) return;
    const error = study.error || log.error;
    if (error) {
      signature = ""; clock = null; history.replaceChildren();
      stage.replaceChildren(h("h2", {}, "تعذر تحميل المذاكرة"), h("p", {}, errorMessage(error)),
        h("button", { class: "btn btn-primary", type: "button", onClick: () => { if (study.error) retryStudy(uid); if (log.error) retrySessionData(uid); } }, "إعادة المحاولة"));
      return;
    }
    if (study.status === "loading" || log.status === "loading") {
      signature = ""; clock = null;
      stage.replaceChildren(loadingBox(navigator.onLine ? "جارٍ التحميل…" : "في انتظار الاتصال بالإنترنت…", !navigator.onLine));
      return;
    }
    // نعيد بناء الأزرار فقط عند تغير الحالة حتى لا يضيع التركيز
    // قد يصل خبر حذف المؤقت بعد انتهاء الحفظ، فنتجاهل مؤقت الجلسة المحفوظة
    const t = log.timer?.sessionId === summary?.sessionId ? null : log.timer;
    const next = t ? `t:${t.sessionId}:${t.state}`
      : summary ? `s:${study.missions.find((m) => m.id === summary.missionId)?.status}`
      : `p:${selected}:${JSON.stringify(study.missions)}:${log.sessions.length}`;
    if (next !== signature) {
      signature = next;
      if (t) { summary = null; kept = null; }
      else clock = null;
      stage.replaceChildren(...(t ? timerView(t) : summary ? summaryView() : pickerView()).filter(Boolean));
    }
    tick();
    drawHistory();
  }

  onCleanup(watchStudy(uid, (data) => { study = data; draw(); }));
  onCleanup(watchSessionData(uid, (data) => { log = data; draw(); }));
  const interval = setInterval(tick, 500);
  onCleanup(() => clearInterval(interval));

  return h("div", {}, pageHead("مذاكرة فردية", "ركّز على محاضرة واحدة، ونحن نحسب الوقت."), h("div", { class: "stack" }, stage, history));
}
