// الأسئلة: إعداد (نوع/عدد/وقت) ← توليد ← امتحان ← نتيجة. زر 💡 جنب أي سؤال غلط يشرح الإجابة الصح من المحاضرة.
import { h, fill } from "../ui/dom.js";
import { confirmDialog } from "../ui/dialog.js";
import { toast } from "../ui/toast.js";
import { loadingBox } from "../ui/skeleton.js";
import { watchNotes, retryNotes } from "../core/notes-data.js";
import { getJob, startJob, subscribeJob, clearJob, cancelJob } from "../core/jobs.js";
import { saveQuiz, parseQuiz } from "../services/notes.service.js";
import { generateQuestions, aiMessage } from "../services/ai.service.js";
import { currentParam } from "../core/router.js";
import { errorMessage } from "../utils/errors.js";
import { LIMITS, splitKinds, pickFromBank, prepareExam, examResult, gradeQuestion, defaultMinutes, formatClock } from "../utils/ai-logic.js";

// حالة الامتحان تُحفظ خارج الصفحة: لو أعاد التطبيق رسم الصفحة لأي سبب لا تضيع إجاباتك
const memory = new Map();

const KINDS = [["mcq", "اختيار من متعدد"], ["written", "كتابي"], ["mixed", "الاتنين"]];
const LETTERS = ["أ", "ب", "ج", "د", "هـ", "و"];

export function aiQuizPage({ state, onCleanup }) {
  const uid = state.user.uid, id = currentParam("id");
  const root = h("div", { class: "ai-quiz" }, loadingBox("جارٍ فتح الأسئلة…"));
  let note = null, loaded = false;
  const saved = memory.get(id) ?? {};
  let cfg = saved.cfg ?? { kind: "mcq", count: 10, timed: false, minutes: null };
  let phase = saved.phase ?? "setup";           // setup | generating | exam | results
  let exam = saved.exam ?? null, answers = saved.answers ?? [], idx = saved.idx ?? 0, startedAt = saved.startedAt ?? 0, deadline = saved.deadline ?? 0, finishedAt = saved.finishedAt ?? 0, filter = saved.filter ?? "all";
  let detach = null, ticker = null, clockEl = null, err = "";
  const JOB = `quiz:${id}`;
  const persist = () => memory.set(id, { cfg, phase, exam, answers, idx, startedAt, deadline, finishedAt, filter });

  const busyInput = () => root.contains(document.activeElement) && ["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName);
  const minutes = () => cfg.minutes ?? defaultMinutes(splitKinds(cfg.kind, cfg.count).mcq, splitKinds(cfg.kind, cfg.count).written);

  onCleanup(() => { detach?.(); clearInterval(ticker); });
  const pending = getJob(JOB);
  if (pending) {
    if (pending.status === "running") { phase = "generating"; queueMicrotask(() => track(pending)); }
    else { clearJob(JOB); if (pending.status === "done") queueMicrotask(() => finishGeneration(pending.result)); else if (pending.error?.code !== "ai/aborted") { phase = "setup"; err = aiMessage(pending.error); } }
  } else if (phase === "generating") phase = "setup";
  if (phase === "exam" && deadline && Date.now() >= deadline) { phase = "results"; finishedAt = finishedAt || deadline; }

  onCleanup(watchNotes(uid, (data) => {
    if (data.status === "loading") return;
    if (data.status === "error") { fill(root, h("p", { class: "notice notice-danger" }, errorMessage(data.error)), h("button", { class: "btn btn-primary", type: "button", onClick: () => retryNotes(uid) }, "إعادة المحاولة")); return; }
    note = data.notes.find((n) => n.id === id) ?? null;
    const first = !loaded; loaded = true;
    if (first || (phase === "setup" && !busyInput())) draw();
  }));

  function draw() {
    const y = window.scrollY, same = root.dataset.phase === phase;
    root.dataset.phase = phase;
    persist();
    paint();
    if (same) window.scrollTo(0, y);
  }

  function paint() {
    clearInterval(ticker); clockEl = null;
    if (!note) { fill(root, h("p", { class: "notice" }, "المذكرة دي مش موجودة."), h("a", { class: "btn btn-primary", href: "#/ai" }, "كل مذكراتي")); return; }
    if (phase === "setup") return fill(root, setupView());
    if (phase === "generating") return fill(root, generatingView());
    if (phase === "exam") return fill(root, examView());
    fill(root, resultView());
  }

  // ---------------- الإعداد ----------------
  function setupView() {
    const bank = parseQuiz(note), bm = bank.filter((q) => q.type === "mcq").length, bw = bank.length - bm;
    const kindBtns = h("div", { class: "tabs ai-kinds", role: "radiogroup", "aria-label": "نوع الأسئلة" }, KINDS.map(([k, label]) =>
      h("button", { type: "button", role: "radio", "aria-checked": String(cfg.kind === k), "aria-pressed": String(cfg.kind === k), onClick: () => { cfg.kind = k; cfg.minutes = null; draw(); } }, label)));
    const count = h("input", { id: "q-count", type: "number", min: "1", max: String(LIMITS.maxQuestions), value: String(cfg.count), inputmode: "numeric" });
    count.addEventListener("change", () => { cfg.count = Math.min(LIMITS.maxQuestions, Math.max(1, Math.round(Number(count.value) || 1))); cfg.minutes = null; draw(); });
    const presets = h("div", { class: "ai-presets" }, [5, 10, 20, 30, 50].map((n) => h("button", { class: "pl-suggest", type: "button", "aria-pressed": String(cfg.count === n), onClick: () => { cfg.count = n; cfg.minutes = null; draw(); } }, String(n))));
    const timed = h("input", { id: "q-timed", type: "checkbox" }); timed.checked = cfg.timed;
    timed.addEventListener("change", () => { cfg.timed = timed.checked; draw(); });
    const mins = h("input", { id: "q-mins", type: "number", min: "1", max: "300", value: String(minutes()), inputmode: "numeric" });
    mins.addEventListener("change", () => { cfg.minutes = Math.min(300, Math.max(1, Math.round(Number(mins.value) || 1))); });
    const need = splitKinds(cfg.kind, cfg.count), { missing } = pickFromBank(bank, need.mcq, need.written);
    const toMake = missing.mcq + missing.written;
    return [
      h("div", { class: "ai-bar no-print" }, h("a", { class: "btn btn-ghost", href: `#/ai/note?id=${id}` }, "‹ المذكرة")),
      h("section", { class: "card ai-card" },
        h("h1", {}, "اختبر نفسك"), h("p", { class: "muted" }, note.title),
        h("div", { class: "field" }, h("span", { class: "label" }, "نوع الأسئلة"), kindBtns),
        h("div", { class: "field" }, h("label", { for: "q-count" }, `عدد الأسئلة (من 1 إلى ${LIMITS.maxQuestions})`), count, presets),
        h("div", { class: "field ai-check" }, timed, h("label", { for: "q-timed" }, "امتحان بوقت محدد (بدون تصحيح فوري)")),
        cfg.timed && h("div", { class: "field" }, h("label", { for: "q-mins" }, "المدة بالدقايق"), mins),
        h("p", { class: "muted small" }, cfg.timed ? "التصحيح والشرح بيظهروا في آخر الامتحان." : "تدريب بدون وقت: كل سؤال بتعرف نتيجته فوراً، وتدوس 💡 لو غلطت."),
        bank.length ? h("p", { class: "muted small" }, `عندك ${bank.length} سؤال محفوظ (${bm} اختيار، ${bw} كتابي). ${toMake ? `هنولّد ${toMake} سؤال جديد.` : "مش محتاجين نولّد حاجة جديدة."}`) : h("p", { class: "muted small" }, `هنولّد ${toMake} سؤال من المذكرة، وبتتحفظ لتعيد بيها بدون انتظار.`),
        err && h("p", { class: "error", role: "alert" }, err),
        h("div", { class: "actions" }, h("button", { class: "btn btn-primary", type: "button", onClick: start }, "ابدأ"))),
    ];
  }

  // ---------------- التوليد ----------------
  function generatingView() {
    const p = getJob(JOB)?.progress ?? { label: "بنبدأ…", i: 0, n: 1 };
    return [h("section", { class: "card ai-card", role: "status", "aria-live": "polite" },
      h("h2", {}, "بنجهّز أسئلتك…"), h("p", { class: "muted" }, `${p.label} (الدفعات بتتولّد بالتوازي عشان تخلص أسرع)`),
      h("div", { class: "pl-bar", "aria-hidden": "true" }, h("i", { style: `width:${Math.max(6, Math.round((p.i / Math.max(1, p.n)) * 100))}%` })),
      h("button", { class: "btn btn-ghost", type: "button", onClick: () => cancelJob(JOB) }, "إلغاء"))];
  }

  function track(job) {
    detach?.();
    detach = subscribeJob(job, (j) => {
      if (j.status === "running") { if (phase === "generating") draw(); return; }
      detach?.(); detach = null; clearJob(JOB);
      if (j.status === "done") { finishGeneration(j.result); return; }
      phase = "setup"; err = j.error?.code === "ai/aborted" ? "" : aiMessage(j.error); draw();
    });
  }

  function finishGeneration(bank) {
    const need = splitKinds(cfg.kind, cfg.count);
    const { picked, missing } = pickFromBank(bank, need.mcq, need.written);
    const chosen = [...picked.mcq, ...picked.written];
    if (!chosen.length) { phase = "setup"; err = "تعذّر تجهيز أسئلة كفاية. جرّب عدداً أقل."; draw(); return; }
    if (missing.mcq + missing.written > 0) toast(`جهّزنا ${chosen.length} سؤال (أقل من المطلوب).`);
    begin(chosen);
  }

  function start() {
    err = "";
    const need = splitKinds(cfg.kind, cfg.count);
    const bank = parseQuiz(note);
    const { picked, missing } = pickFromBank(bank, need.mcq, need.written);
    if (missing.mcq + missing.written === 0) { begin([...picked.mcq, ...picked.written]); return; }
    phase = "generating";
    const job = startJob(JOB, async ({ signal, report }) => {
      const made = await generateQuestions({ md: note.md, need: missing, existing: bank }, { signal, onStep: report });
      const all = [...bank, ...made];
      try { await saveQuiz(uid, id, all); } catch (e) { console.error(e); }       // لا يعطّل بدء الامتحان
      return all;
    });
    track(job); draw();
  }

  function begin(questions) {
    exam = prepareExam(questions); answers = exam.map(() => null); idx = 0; filter = "all";
    startedAt = Date.now(); finishedAt = 0;
    deadline = cfg.timed ? startedAt + minutes() * 60000 : 0;
    phase = "exam"; draw();
  }

  // ---------------- الامتحان ----------------
  function practice() { return !cfg.timed; }
  function answered(i) { return exam[i].type === "mcq" ? answers[i]?.choice != null : answers[i]?.submitted === true || (answers[i]?.text ?? "").trim().length > 0; }

  function tick() {
    if (!clockEl) return;
    const left = Math.round((deadline - Date.now()) / 1000);
    clockEl.textContent = formatClock(left); clockEl.classList.toggle("is-low", left <= 60);
    if (left <= 0) finish(true);
  }

  function finish(auto = false) {
    if (phase !== "exam") return;
    finishedAt = Date.now(); phase = "results"; clearInterval(ticker);
    if (auto) toast("خلص الوقت. اتسلّمت إجاباتك.");
    draw();
  }

  function bulb(q, a, key) {
    const open = h("div", { class: "bulb-panel", hidden: true, id: `bulb-${key}` },
      h("strong", {}, q.type === "mcq" ? `الإجابة الصحيحة: ${LETTERS[q.answer]}) ${q.options[q.answer]}` : "الإجابة النموذجية:"),
      q.type === "written" && h("p", {}, q.model),
      q.type === "written" && a?.checked && h("ul", { class: "ai-miss" }, q.points.map((p, i) => (a.checked[i] ? null : h("li", {}, `ناقص: ${p}`))).filter(Boolean)),
      h("p", {}, q.explain));
    const btn = h("button", { class: "bulb", type: "button", "aria-expanded": "false", "aria-controls": `bulb-${key}`, "aria-label": "اشرح لي الإجابة الصحيحة", title: "ليه الإجابة التانية صح؟",
      onClick: () => { const show = open.hidden; open.hidden = !show; btn.setAttribute("aria-expanded", String(show)); btn.classList.toggle("is-on", show); } }, "💡");
    return [btn, open];
  }

  function questionCard(i, { review = false } = {}) {
    const q = exam[i], a = answers[i];
    const g = gradeQuestion(q, a);
    const showFeedback = review || (practice() && answered(i));
    const wrong = showFeedback && g.status === "wrong";
    const light = wrong ? bulb(q, a, `${i}${review ? "r" : ""}`) : null;     // [الزر، لوحة الشرح]
    const head = h("div", { class: "q-head" }, h("span", { class: "q-n" }, String(i + 1)), h("p", { class: "q-text" }, q.q),
      showFeedback && h("span", { class: `q-mark ${g.status}`, role: "img", "aria-label": g.status === "right" ? "صح" : g.status === "wrong" ? "غلط" : "بدون إجابة" }, g.status === "right" ? "✓" : g.status === "wrong" ? "✗" : "–"),
      light && light[0]);
    const panel = light && light[1];
    let body;
    if (q.type === "mcq") {
      const locked = showFeedback;
      body = h("div", { class: "q-options", role: "radiogroup", "aria-label": `خيارات السؤال ${i + 1}` }, q.options.map((o, k) => {
        const chosen = a?.choice === k, right = locked && k === q.answer, bad = locked && chosen && k !== q.answer;
        return h("button", { class: `q-opt${chosen ? " is-chosen" : ""}${right ? " is-right" : ""}${bad ? " is-bad" : ""}`, type: "button", role: "radio", "aria-checked": String(chosen), disabled: locked && review,
          onClick: () => { if (locked) return; answers[i] = { choice: k }; draw(); } }, h("span", { class: "q-letter" }, LETTERS[k]), h("span", {}, o));
      }));
    } else {
      const ta = h("textarea", { class: "q-written", rows: "5", maxlength: "1500", placeholder: "اكتب إجابتك…", "aria-label": `إجابة السؤال ${i + 1}`, disabled: review || answers[i]?.submitted });
      ta.value = a?.text ?? ""; ta.addEventListener("input", () => { answers[i] = { ...(answers[i] ?? {}), text: ta.value }; });
      body = [ta];
      const revealed = review || a?.submitted;
      if (!practice() && !review) body.push(h("p", { class: "muted small" }, "هتقارن إجابتك بالنموذج في آخر الامتحان."));
      if (practice() && !review && !a?.submitted) body.push(h("button", { class: "btn btn-primary", type: "button", onClick: () => { answers[i] = { ...(answers[i] ?? {}), submitted: true, checked: q.points.map(() => false) }; draw(); } }, "اعرض الإجابة النموذجية"));
      if (revealed) {
        const cur = answers[i]?.checked ?? q.points.map(() => false);
        body.push(h("div", { class: "q-model" }, h("strong", {}, "الإجابة النموذجية"), h("p", {}, q.model), h("strong", {}, "علّم النقاط اللي غطّتها إجابتك:"),
          h("ul", { class: "q-points" }, q.points.map((p, k) => { const cb = h("input", { type: "checkbox", id: `pt-${i}-${k}${review ? "r" : ""}` }); cb.checked = Boolean(cur[k]);
            cb.addEventListener("change", () => { const next = [...(answers[i]?.checked ?? q.points.map(() => false))]; next[k] = cb.checked; answers[i] = { ...(answers[i] ?? {}), submitted: true, checked: next }; draw(); });
            return h("li", {}, cb, h("label", { for: cb.id }, p)); }))));
      }
    }
    return h("article", { class: `q-card${showFeedback ? " is-shown" : ""}`, "data-status": showFeedback ? g.status : "open" }, head, panel, body);
  }

  function examView() {
    const done = exam.filter((_, i) => answered(i)).length;
    clockEl = cfg.timed ? h("span", { class: "q-clock", role: "timer", "aria-label": "الوقت المتبقي" }, formatClock((deadline - Date.now()) / 1000)) : null;
    if (cfg.timed) { clearInterval(ticker); ticker = setInterval(tick, 500); }
    const map = h("div", { class: "q-map", "aria-label": "خريطة الأسئلة" }, exam.map((_, i) => h("button", { type: "button", class: `${i === idx ? "is-cur" : ""}${answered(i) ? " is-done" : ""}`, "aria-label": `السؤال ${i + 1}`, "aria-current": i === idx ? "true" : null, onClick: () => { idx = i; draw(); } }, String(i + 1))));
    const finishNow = () => (done < exam.length
      ? confirmDialog("إنهاء الامتحان", `لسه ${exam.length - done} سؤال من غير إجابة. تنهي كده؟`, "إنهاء", () => finish())
      : finish());
    return [
      h("div", { class: "q-top" }, h("strong", {}, `${done} من ${exam.length}`), clockEl, h("button", { class: "btn btn-ghost", type: "button", onClick: finishNow }, "إنهاء")),
      h("div", { class: "pl-bar", "aria-hidden": "true" }, h("i", { style: `width:${(done / exam.length) * 100}%` })),
      map, questionCard(idx),
      h("div", { class: "actions q-nav" },
        h("button", { class: "btn btn-ghost", type: "button", disabled: idx === 0, onClick: () => { idx--; draw(); } }, "السابق"),
        idx < exam.length - 1 ? h("button", { class: "btn btn-primary", type: "button", onClick: () => { idx++; draw(); } }, "التالي") : h("button", { class: "btn btn-primary", type: "button", onClick: finishNow }, "إنهاء وعرض النتيجة")),
    ];
  }

  // ---------------- النتيجة ----------------
  function resultView() {
    const r = examResult(exam, answers);
    const secs = Math.round((finishedAt - startedAt) / 1000);
    const list = r.items.map((it, i) => ({ it, i })).filter(({ it }) => filter === "all" || (filter === "wrong" ? it.status !== "right" : it.status === "right"));
    const tab = (k, label) => h("button", { type: "button", "aria-pressed": String(filter === k), onClick: () => { filter = k; draw(); } }, label);
    const needReview = r.items.some((x) => x.q.type === "written");
    return [
      h("section", { class: "card ai-card q-result" },
        h("h1", {}, r.percent >= 85 ? "ممتاز! 🎉" : r.percent >= 60 ? "كويس، كمّل 👏" : "محتاج مراجعة، وده طبيعي 💪"),
        h("div", { class: "q-score", role: "img", "aria-label": `النتيجة ${r.percent}%` }, h("strong", {}, `${r.percent}%`), h("span", { class: "muted" }, `${Number.isInteger(r.got) ? r.got : r.got.toFixed(1)} من ${r.total}`)),
        h("p", { class: "muted" }, `صح ${r.right} · غلط ${r.wrong} · بدون إجابة ${r.skipped} · الوقت ${formatClock(secs)}`),
        needReview && h("p", { class: "muted small" }, "الأسئلة الكتابية: علّم النقاط اللي غطّتها إجابتك في المراجعة تحت، والنتيجة بتتحدّث."),
        h("div", { class: "actions" },
          h("button", { class: "btn btn-primary", type: "button", onClick: () => { begin(exam.map((q) => q)); } }, "أعد نفس الأسئلة"),
          h("button", { class: "btn btn-ghost", type: "button", onClick: () => { phase = "setup"; err = ""; exam = null; answers = []; draw(); } }, "اختبار جديد"),
          h("a", { class: "btn btn-ghost", href: `#/ai/note?id=${id}` }, "ارجع للمذكرة"))),
      h("div", { class: "tabs q-filter" }, tab("all", "الكل"), tab("wrong", `الأخطاء (${r.wrong + r.skipped})`), tab("right", `الصح (${r.right})`)),
      h("div", { class: "q-review" }, list.length ? list.map(({ i }) => questionCard(i, { review: true })) : h("p", { class: "pl-empty" }, "مفيش أسئلة هنا.")),
    ];
  }

  return root;
}
