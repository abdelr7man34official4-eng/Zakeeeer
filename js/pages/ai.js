// «لخّص محاضرتك»: ارفع صور/PDF أو الصق نصاً ← مذكرة بخط اليد، ثم أسئلة. وسجل مذكراتك المحفوظة.
import { h, fill } from "../ui/dom.js";
import { pageHead } from "../ui/components.js";
import { confirmDialog } from "../ui/dialog.js";
import { toast } from "../ui/toast.js";
import { loadingBox } from "../ui/skeleton.js";
import { watchNotes, retryNotes } from "../core/notes-data.js";
import { getJob, startJob, subscribeJob, clearJob, cancelJob } from "../core/jobs.js";
import { deleteNote, saveNote, parseQuiz } from "../services/notes.service.js";
import { summarizeLecture, aiMessage } from "../services/ai.service.js";
import { readFiles, isPdf, isImage } from "../utils/files.js";
import { navigate } from "../core/router.js";
import { LIMITS } from "../utils/ai-logic.js";
import { errorMessage } from "../utils/errors.js";

const MAX_FILES = 20;
const JOB = "summary";
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} م.ب` : `${Math.max(1, Math.round(n / 1024))} ك.ب`);
const date = new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "long", year: "numeric" });
const SPARK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path class="sp1" d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path class="sp2" d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/></svg>';
const sparkle = () => { const t = document.createElement("template"); t.innerHTML = SPARK; return t.content.firstChild; };

export function aiPage({ state, onCleanup }) {
  const uid = state.user.uid;
  let files = [];

  // الحقل الحقيقي لاختيار الملفات داخل عنصر label فيفتح بالضغط على أي مكان في الصندوق (كمبيوتر وموبايل)
  const input = h("input", { class: "visually-hidden", type: "file", multiple: true, accept: "image/jpeg,image/png,image/webp,application/pdf,.pdf", "aria-label": "اختر ملفات المحاضرة" });
  const chips = h("ul", { class: "ai-files", "aria-label": "الملفات المختارة" });
  const text = h("textarea", { id: "ai-text", rows: "5", maxlength: String(LIMITS.maxText), placeholder: "الصق نص المحاضرة هنا…" });
  const title = h("input", { id: "ai-title", type: "text", maxlength: "100", placeholder: "مثلاً: Beta blockers", autocomplete: "off" });
  const lang = h("select", { id: "ai-lang" },
    h("option", { value: "mix" }, "عربي مبسّط + المصطلحات بالإنجليزي"), h("option", { value: "keep" }, "بنفس لغة المحاضرة"), h("option", { value: "ar" }, "عربي مع ترجمة المصطلحات"));
  const error = h("p", { class: "error", role: "alert" });
  const progress = h("div", { class: "ai-progress", role: "status", "aria-live": "polite", hidden: true });
  const history = h("div", { class: "ai-history" }, loadingBox("جارٍ تحميل مذكراتك…"));
  const go = h("button", { class: "btn btn-primary ai-go", type: "button" }, "لخّص كمذكرة");
  const goQuiz = h("button", { class: "btn btn-ghost", type: "button" }, "لخّص وجهّز أسئلة");

  function addFiles(list) {
    error.textContent = "";
    for (const f of list) {
      if (!isPdf(f) && !isImage(f)) { error.textContent = `«${f.name}» مش مدعوم. ارفع صور (JPG/PNG/WebP) أو PDF.`; continue; }
      if (files.length >= MAX_FILES) { error.textContent = `الحد ${MAX_FILES} ملف.`; break; }
      if (!files.some((x) => x.name === f.name && x.size === f.size)) files.push(f);
    }
    drawChips();
  }
  function drawChips() {
    fill(chips, files.map((f, i) => h("li", {}, h("span", { class: "ai-file-icon", "aria-hidden": "true" }, isPdf(f) ? "PDF" : "IMG"), h("span", { class: "ai-file-name" }, f.name), h("span", { class: "muted small" }, kb(f.size)),
      h("button", { class: "pl-x", type: "button", "aria-label": `إزالة ${f.name}`, onClick: () => { files.splice(i, 1); drawChips(); } }, "×"))));
  }
  input.addEventListener("change", () => { addFiles([...input.files]); input.value = ""; });
  const drop = h("label", { class: "ai-drop" }, input, h("span", { class: "ai-drop-ic", "aria-hidden": "true" }, "⬆"), h("strong", {}, "اضغط هنا لرفع المحاضرة"),
    h("span", { class: "muted" }, `صور (JPG / PNG / WebP) أو PDF، حتى ${LIMITS.maxPdfMb} م.ب للملف. تقدر ترفع أكتر من ملف.`));
  for (const ev of ["dragenter", "dragover"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("is-over"); });
  for (const ev of ["dragleave", "drop"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("is-over"); });
  drop.addEventListener("drop", (e) => addFiles([...(e.dataTransfer?.files ?? [])]));

  // ---------- المهمة (تستمر حتى لو الصفحة اتعاد رسمها) ----------
  let detach = null;
  function lock(on) { [go, goQuiz, input, text, title, lang].forEach((el) => { el.disabled = on; }); drop.classList.toggle("is-disabled", on); }
  function paint(job) {
    const p = job.progress ?? { label: "جارٍ التجهيز…", pct: 0 };
    fill(progress, h("strong", {}, p.label), h("div", { class: "pl-bar", role: "progressbar", "aria-valuenow": String(p.pct ?? 0), "aria-valuemin": "0", "aria-valuemax": "100" }, h("i", { style: `width:${Math.max(4, p.pct ?? 0)}%` })),
      p.chars ? h("span", { class: "muted small" }, `${p.chars.toLocaleString("ar-EG")} حرف اتكتب… (الأجزاء بتتلخّص بالتوازي عشان تخلص أسرع)`) : null,
      h("button", { class: "btn btn-ghost", type: "button", onClick: () => cancelJob(JOB) }, "إلغاء"));
  }
  function attach(job) {
    detach?.(); lock(true); progress.hidden = false; paint(job);
    detach = subscribeJob(job, (j) => {
      if (j.status === "running") { paint(j); return; }
      detach?.(); detach = null; progress.hidden = true; lock(false); clearJob(JOB);
      if (j.status === "done") navigate(j.result.next === "quiz" ? `/ai/quiz?id=${j.result.id}` : `/ai/note?id=${j.result.id}`);
      else if (j.error?.code !== "ai/aborted") error.textContent = j.error?.code?.startsWith?.("ai/") ? aiMessage(j.error) : errorMessage(j.error);
      else toast("اتلغت العملية.");
    });
  }
  onCleanup(() => { detach?.(); });

  function run(next) {
    if (getJob(JOB)?.status === "running") return;
    error.textContent = "";
    const raw = text.value.trim();
    if (!files.length && raw.length < 200) { error.textContent = "ارفع ملفاً أو الصق نص المحاضرة (200 حرف على الأقل)."; return; }
    const opts = { title: title.value.trim(), lang: lang.value, pasted: raw }, picked = [...files];
    attach(startJob(JOB, async ({ signal, report }) => {
      report({ label: "تجهيز الملفات…", pct: 0 });
      const read = await readFiles(picked, (label) => report({ label, pct: 0 }));
      read.notes.forEach((n) => toast(n));
      const result = await summarizeLecture({ title: opts.title, text: opts.pasted, pieces: read.pieces, lang: opts.lang }, { signal, onStep: report });
      report({ label: "حفظ المذكرة…", pct: 100 });
      const id = await saveNote(uid, result);
      toast(`✨ مذكرة «${result.title}» جاهزة`);
      return { id, next };
    }));
  }
  go.addEventListener("click", () => run("note"));
  goQuiz.addEventListener("click", () => run("quiz"));

  const existing = getJob(JOB);
  if (existing) {
    if (existing.status === "running") attach(existing);
    else { clearJob(JOB); if (existing.status === "done") queueMicrotask(() => navigate(existing.result.next === "quiz" ? `/ai/quiz?id=${existing.result.id}` : `/ai/note?id=${existing.result.id}`)); else if (existing.error?.code !== "ai/aborted") error.textContent = existing.error?.code?.startsWith?.("ai/") ? aiMessage(existing.error) : errorMessage(existing.error); }
  }

  onCleanup(watchNotes(uid, (data) => {
    if (data.status === "loading") return;
    if (data.status === "error") { fill(history, h("p", { class: "notice notice-danger" }, errorMessage(data.error)), h("button", { class: "btn btn-ghost", type: "button", onClick: () => retryNotes(uid) }, "إعادة المحاولة")); return; }
    fill(history, data.notes.length ? h("ul", { class: "ai-list" }, data.notes.map((n) => {
      const bank = parseQuiz(n).length, when = n.createdAt?.toDate?.();
      return h("li", { class: "card" },
        h("a", { class: "ai-item", href: `#/ai/note?id=${n.id}` }, h("strong", {}, n.title), h("span", { class: "muted small" }, [when && date.format(when), bank && `${bank} سؤال محفوظ`].filter(Boolean).join(" · "))),
        h("a", { class: "btn btn-ghost", href: `#/ai/quiz?id=${n.id}` }, "أسئلة"),
        h("button", { class: "pl-x", type: "button", "aria-label": `حذف ${n.title}`, onClick: () => confirmDialog("حذف المذكرة", `تحذف «${n.title}»؟`, "حذف", () => deleteNote(uid, n.id).catch((e) => toast(errorMessage(e), "error"))) }, "×"));
    })) : h("p", { class: "pl-empty" }, "لسه مفيش مذكرات. ابدأ بأول محاضرة من فوق."));
  }));

  const step = (n, label, ...body) => h("section", { class: "ai-step" }, h("div", { class: "ai-step-head" }, h("span", { class: "ai-step-n", "aria-hidden": "true" }, String(n)), h("h2", {}, label)), ...body);
  return h("div", { class: "ai-page" },
    h("div", { class: "ai-hero" }, h("span", { class: "ai-hero-ic ai-sparkle", "aria-hidden": "true" }, sparkle()), pageHead("لخّص محاضرتك", "ارفع المحاضرة وهتتحول لمذكرة بخط اليد بجداول في آخرها، وبعدين اختبر نفسك عليها.")),
    h("div", { class: "ai-how", "aria-label": "الخطوات" }, h("span", {}, "١. ارفع"), h("span", {}, "٢. لخّص"), h("span", {}, "٣. اختبر نفسك")),
    h("div", { class: "card ai-steps" },
      step(1, "ارفع المحاضرة", drop, chips, h("p", { class: "ai-or" }, "أو"), h("div", { class: "field" }, h("label", { class: "visually-hidden", for: "ai-text" }, "نص المحاضرة"), text)),
      step(2, "اختياراتك", h("div", { class: "ai-two" }, h("div", { class: "field" }, h("label", { for: "ai-title" }, "اسم المحاضرة (اختياري)"), title), h("div", { class: "field" }, h("label", { for: "ai-lang" }, "لغة المذكرة"), lang))),
      step(3, "ابدأ", error, progress, h("div", { class: "actions ai-actions" }, go, goQuiz),
        h("p", { class: "muted small" }, "الذكاء الاصطناعي ممكن يغلط أو يفوّت تفصيلة، فراجع المذكرة مع المحاضرة الأصلية، خصوصاً الجرعات والأرقام. ملفاتك بتتقرا على جهازك، والنص بس هو اللي بيتبعت للتلخيص، وبيتخزّن في حسابك المذكرة الناتجة فقط."))),
    h("h2", { class: "ai-h2" }, "مذكراتي"), history);
}
