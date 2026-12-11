import { h, fill } from "../ui/dom.js";
import { loadingBox } from "../ui/skeleton.js";
import { icon } from "../ui/icons.js";
import { pageHead, stat } from "../ui/components.js";
import { confirmDialog } from "../ui/dialog.js";
import { toast } from "../ui/toast.js";
import { runWrite } from "../ui/write.js";
import { watchStudy, retryStudy } from "../core/study-data.js";
import { watchSessionData, retrySessionData } from "../core/session-data.js";
import { startAny, changeAny, endAny, discardAny, syncPending, serverNow } from "../services/study.service.js";
import { getLocalTimer, isPending, pendingSessions } from "../core/local-timer.js";
import { freeMission } from "../utils/offline-logic.js";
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
  let current = null; // المؤقت المعروض الآن (من السيرفر أو المحلي)
  let mode = null;    // "mission" أو "free"
  let freeTitle = "";
  let freeSubject = "";

  const stage = h("section", { class: "card focus" });
  const history = h("div", { class: "stack" });

  /** ينفذ عملية على المؤقت مع منع الضغط المزدوج */
  async function act(action) {
    if (busy) return;
    busy = true;
    stage.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    try { await action(); }
    catch (error) { console.error(error); toast(errorMessage(error), "error"); }
    finally { busy = false; signature = ""; draw(); }
  }

  const button = (label, onClick, style = "btn-ghost") => h("button", { class: `btn ${style}`, type: "button", disabled: busy, onClick }, label);

  function finish(timer) {
    const discard = () => confirmDialog("إلغاء الجلسة", "لن يُحفظ أي وقت من هذه الجلسة.", "إلغاء الجلسة", () => act(() => discardAny(uid, timer)));
    if (totals(timer, serverNow()).study < MIN_SESSION) {
      toast("لا تُسجل جلسة أقل من دقيقة مذاكرة.");
      discard();
      return;
    }
    confirmDialog("إنهاء الجلسة", "سيُحفظ وقت مذاكرتك في السجل.", "إنهاء وحفظ", () => act(async () => {
      summary = { ...(await endAny(uid, timer)), sessionId: timer.sessionId };
      kept = { value: summary, at: Date.now() };
      toast(isPending(uid, timer.sessionId) ? "حُفظت جلستك على جهازك، وهتتسجل أول ما النت يرجع." : "حُفظت جلستك.");
    }));
  }

  function timerView(timer) {
    const time = h("div", { class: "clock", role: "timer", dir: "ltr" });
    const rest = h("p", { class: "muted" });
    const warning = h("p", { class: "notice", hidden: true }, "توقف العد: بلغت الحد الأقصى للوقت المتواصل (90 دقيقة) أو للجلسة (6 ساعات). أوقف مؤقتاً ثم استكمل، أو أنهِ الجلسة.");
    clock = { time, rest, warning };
    const to = (next) => () => act(() => changeAny(uid, timer, next));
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
      timer.local && h("p", { class: "notice" }, "الجلسة محفوظة على جهازك، وهتتسجل في حسابك أول ما النت يرجع."),
    ];
  }

  function summaryView() {
    const mission = study.missions.find((m) => m.id === summary.missionId);
    return [
      icon("timer", 48), h("h2", {}, "أحسنت، انتهت الجلسة"), h("p", {}, summary.missionTitle),
      h("p", {}, `مذاكرة: ${formatDuration(summary.studySeconds)} · استراحة: ${formatDuration(summary.breakSeconds)}`),
      isPending(uid, summary.sessionId) && h("p", { class: "notice" }, "الجلسة محفوظة على جهازك، وهتتسجل في حسابك ونقاطك أول ما النت يرجع."),
      h("div", { class: "actions center" },
        mission?.status === "pending" && button("أنهيت المحاضرة", () => {
          runWrite(setMissionDone(uid, mission.id, true), "اكتملت المهمة.");
        }, "btn-primary"),
        button("جلسة جديدة", () => { summary = null; kept = null; signature = ""; draw(); })),
    ];
  }

  function pickerView() {
    const pending = sortMissions(study.missions.filter((m) => m.status !== "done"), "priority");
    if (!mode) mode = pending.length ? "mission" : "free";
    if (mode === "mission" && !pending.length) mode = "free";
    const tab = (value, label) => h("button", {
      type: "button", "aria-pressed": String(mode === value),
      onClick: () => { mode = value; signature = ""; draw(); },
    }, label);
    const tabs = h("div", { class: "tabs picker" }, tab("mission", "محاضرة محددة"), tab("free", "مذاكرة حرة"));

    if (mode === "free") {
      const subjects = [...study.subjects].sort((a, b) => a.name.localeCompare(b.name, "ar"));
      if (freeSubject && !subjects.some((s) => s.id === freeSubject)) freeSubject = "";
      const title = h("input", { id: "free-title", type: "text", maxlength: "60", placeholder: "مثلاً: مراجعة فارما (اختياري)", value: freeTitle, onInput: (e) => { freeTitle = e.target.value; } });
      const subject = h("select", { id: "free-subject", value: freeSubject, onChange: (e) => { freeSubject = e.target.value; } },
        h("option", { value: "" }, "بدون مادة"), subjects.map((s) => h("option", { value: s.id }, s.name)));
      subject.value = freeSubject;
      return [
        icon("timer", 48), tabs,
        h("div", { class: "field picker" }, h("label", { for: "free-title" }, "بتذاكر إيه؟"), title),
        h("div", { class: "field picker" }, h("label", { for: "free-subject" }, "المادة"), subject),
        h("p", { class: "muted" }, "من غير وقت محدد ولا محاضرة: ابدأ، وقت ما تخلّص اضغط إنهاء، والوقت بيتحسب في نقاطك وإحصائياتك."),
        button("ابدأ مذاكرة حرة", () => act(() => startAny(uid, freeMission({ title: freeTitle, subjectId: freeSubject }))), "btn-primary"),
      ];
    }

    if (!pending.some((m) => m.id === selected)) selected = pending[0].id;
    const select = h("select", { id: "study-mission", value: selected, onChange: (e) => { selected = e.target.value; signature = ""; draw(); } },
      pending.map((m) => h("option", { value: m.id }, m.title)));
    const mission = pending.find((m) => m.id === selected);
    const done = sumStudy(log.sessions.filter((s) => s.missionId === mission.id));
    return [
      icon("timer", 48), tabs,
      h("div", { class: "field picker" }, h("label", { for: "study-mission" }, "اختر المحاضرة"), select),
      h("p", { class: "muted" }, `الوقت المتوقع: ${mission.estimatedMinutes} دقيقة · ذاكرت منها: ${formatDuration(done)}`),
      button("ابدأ المذاكرة", () => act(() => startAny(uid, mission)), "btn-primary"),
    ];
  }

  function tick() {
    if (!clock || !current) return;
    const t = totals(current, serverNow());
    const resting = current.state === "break";
    clock.time.textContent = formatClock(resting ? t.segment : t.study);
    clock.rest.textContent = resting ? `وقت مذاكرتك: ${formatClock(t.study)}` : `الاستراحات: ${formatDuration(t.rest)}`;
    clock.warning.hidden = !t.capped;
  }

  function drawHistory() {
    const sessions = newestFirst(log.sessions);
    const date = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short" });
    const waiting = pendingSessions(uid);
    fill(history,
      waiting.length > 0 && h("section", { class: "card" }, h("h2", {}, "بانتظار الرفع"),
        h("p", { class: "muted" }, "جلسات ذاكرتها بدون إنترنت، وهتتسجل في حسابك أول ما النت يرجع."),
        h("ul", { class: "next-list" }, waiting.map((w) => h("li", {}, h("strong", {}, w.missionTitle), h("span", {}, formatDuration(w.studySeconds)))))),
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
    // المؤقت المحلي (بدون إنترنت) له الأولوية. وقد يصل خبر حذف المؤقت بعد انتهاء الحفظ، فنتجاهل مؤقت الجلسة المحفوظة
    const server = log.timer && log.timer.sessionId !== summary?.sessionId && !isPending(uid, log.timer.sessionId) ? log.timer : null;
    const t = getLocalTimer(uid) ?? server;
    current = t;
    const next = t ? `t:${t.sessionId}:${t.state}:${t.local ? "L" : "S"}`
      : summary ? `s:${study.missions.find((m) => m.id === summary.missionId)?.status}:${isPending(uid, summary.sessionId)}`
      : `p:${mode}:${selected}:${JSON.stringify(study.missions)}:${log.sessions.length}`;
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
  // أي تغيير في المؤقت المحلي أو في قائمة الانتظار أو في حالة الاتصال يعيد الرسم
  const refresh = () => { signature = ""; draw(); };
  window.addEventListener("zakker:offline", refresh);
  window.addEventListener("online", refresh);
  window.addEventListener("offline", refresh);
  onCleanup(() => { window.removeEventListener("zakker:offline", refresh); window.removeEventListener("online", refresh); window.removeEventListener("offline", refresh); });
  syncPending(uid).catch(() => {});

  return h("div", {}, pageHead("مذاكرة فردية", "ركّز على محاضرة واحدة، ونحن نحسب الوقت."), h("div", { class: "stack" }, stage, history));
}
