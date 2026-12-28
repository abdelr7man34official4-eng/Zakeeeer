// «لخّص محاضرتك»: رفع صور/PDF أو لصق نص ← مذكرة بخط اليد، ثم أسئلة. وسجل مذكراتك المحفوظة.
import { h, fill } from "../ui/dom.js";
import { pageHead } from "../ui/components.js";
import { confirmDialog } from "../ui/dialog.js";
import { toast } from "../ui/toast.js";
import { loadingBox } from "../ui/skeleton.js";
import { watchNotes, retryNotes } from "../core/notes-data.js";
import { deleteNote, saveNote, parseQuiz } from "../services/notes.service.js";
import { summarizeLecture, aiMessage } from "../services/ai.service.js";
import { readFiles, isPdf, isImage } from "../utils/files.js";
import { navigate } from "../core/router.js";
import { LIMITS } from "../utils/ai-logic.js";
import { errorMessage } from "../utils/errors.js";

const MAX_FILES = 20;
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} م.ب` : `${Math.max(1, Math.round(n / 1024))} ك.ب`);
const date = new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "long", year: "numeric" });

export function aiPage({ state, onCleanup }) {
  const uid = state.user.uid;
  let files = [], abort = null, busy = false;

  const input = h("input", { id: "ai-files", class: "visually-hidden", type: "file", multiple: true, accept: "image/jpeg,image/png,image/webp,application/pdf" });
  const chips = h("ul", { class: "ai-files", "aria-label": "الملفات المختارة" });
  const text = h("textarea", { id: "ai-text", rows: "6", maxlength: String(LIMITS.maxText), placeholder: "أو الصق نص المحاضرة هنا…" });
  const title = h("input", { id: "ai-title", type: "text", maxlength: "100", placeholder: "اسم المحاضرة (اختياري)", autocomplete: "off" });
  const lang = h("select", { id: "ai-lang" },
    h("option", { value: "mix" }, "عربي مبسّط + المصطلحات بالإنجليزي"), h("option", { value: "keep" }, "بنفس لغة المحاضرة"), h("option", { value: "ar" }, "عربي مع ترجمة المصطلحات"));
  const error = h("p", { class: "error", role: "alert" });
  const progress = h("div", { class: "ai-progress", role: "status", "aria-live": "polite", hidden: true });
  const history = h("div", { class: "ai-history" }, loadingBox("جارٍ تحميل مذكراتك…"));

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
    fill(chips, files.map((f, i) => h("li", {}, h("span", { class: "ai-file-name" }, f.name), h("span", { class: "muted small" }, kb(f.size)),
      h("button", { class: "pl-x", type: "button", "aria-label": `إزالة ${f.name}`, onClick: () => { files.splice(i, 1); drawChips(); } }, "×"))));
  }
  input.addEventListener("change", () => { addFiles([...input.files]); input.value = ""; });
  const drop = h("label", { class: "ai-drop", for: "ai-files" }, h("strong", {}, "اضغط لرفع المحاضرة"), h("span", { class: "muted" }, `صور (JPG/PNG/WebP) أو PDF، حتى ${LIMITS.maxPdfMb} م.ب للملف`));
  for (const ev of ["dragenter", "dragover"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("is-over"); });
  for (const ev of ["dragleave", "drop"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("is-over"); });
  drop.addEventListener("drop", (e) => addFiles([...(e.dataTransfer?.files ?? [])]));

  const buttons = [];
  function lock(on) { busy = on; buttons.forEach((b) => { b.disabled = on; }); input.disabled = on; }
  function paint(label, chars, i, n) {
    const pct = n ? Math.min(100, Math.round(((i + (chars ? Math.min(0.95, chars / 6000) : 0)) / n) * 100)) : 0;
    fill(progress, h("strong", {}, label), h("div", { class: "pl-bar", "aria-hidden": "true" }, h("i", { style: `width:${pct}%` })),
      chars ? h("span", { class: "muted small" }, `${chars.toLocaleString("ar-EG")} حرف اتكتب…`) : null,
      h("button", { class: "btn btn-ghost", type: "button", onClick: () => abort?.abort() }, "إلغاء"));
  }

  async function run(next) {
    if (busy) return;
    error.textContent = "";
    const raw = text.value.trim();
    if (!files.length && raw.length < 200) { error.textContent = "ارفع ملفاً أو الصق نص المحاضرة (200 حرف على الأقل)."; return; }
    lock(true); abort = new AbortController(); progress.hidden = false; paint("تجهيز الملفات…", 0, 0, 1);
    try {
      const read = await readFiles(files, (label) => paint(label, 0, 0, 1));
      read.notes.forEach((n) => toast(n));
      const result = await summarizeLecture({ title: title.value.trim(), text: [raw, read.text].filter(Boolean).join("\n\n"), images: read.images, lang: lang.value },
        { signal: abort.signal, onStep: (s) => paint(s.label, s.chars, s.i, s.n) });
      paint("حفظ المذكرة…", 0, 1, 1);
      const id = await saveNote(uid, result);
      toast("المذكرة جاهزة ✨");
      navigate(next === "quiz" ? `/ai/quiz?id=${id}` : `/ai/note?id=${id}`);
    } catch (e) {
      const m = e.code?.startsWith("ai/") ? aiMessage(e) : errorMessage(e);
      if (e.code !== "ai/aborted") error.textContent = m; else toast(m);
      progress.hidden = true; lock(false);
    }
  }
  const go = h("button", { class: "btn btn-primary", type: "button", onClick: () => run("note") }, "لخّص كمذكرة");
  const goQuiz = h("button", { class: "btn btn-ghost", type: "button", onClick: () => run("quiz") }, "لخّص وجهّز أسئلة");
  buttons.push(go, goQuiz);
  onCleanup(() => abort?.abort());

  onCleanup(watchNotes(uid, (data) => {
    if (data.status === "loading") return;
    if (data.status === "error") { fill(history, h("p", { class: "notice notice-danger" }, errorMessage(data.error)), h("button", { class: "btn btn-ghost", type: "button", onClick: () => retryNotes(uid) }, "إعادة المحاولة")); return; }
    fill(history, data.notes.length ? h("ul", { class: "ai-list" }, data.notes.map((n) => {
      const bank = parseQuiz(n).length, when = n.createdAt?.toDate?.();
      return h("li", { class: "card" },
        h("a", { class: "ai-item", href: `#/ai/note?id=${n.id}` }, h("strong", {}, n.title), h("span", { class: "muted small" }, [when && date.format(when), bank && `${bank} سؤال محفوظ`].filter(Boolean).join(" · "))),
        h("a", { class: "btn btn-ghost", href: `#/ai/quiz?id=${n.id}` }, "أسئلة"),
        h("button", { class: "pl-x", type: "button", "aria-label": `حذف ${n.title}`, onClick: () => confirmDialog("حذف المذكرة", `تحذف «${n.title}»؟`, "حذف", () => deleteNote(uid, n.id).catch((e) => toast(errorMessage(e), "error"))) }, "×"));
    })) : h("p", { class: "pl-empty" }, "لسه مفيش مذكرات. ارفع أول محاضرة من فوق."));
  }));

  return h("div", { class: "ai-page" },
    pageHead("لخّص محاضرتك", "ارفع المحاضرة صوراً أو PDF أو الصق نصها، وهتتحول لمذكرة بخط اليد، وبعدين اختبر نفسك عليها."),
    h("section", { class: "card ai-card" },
      drop, chips,
      h("div", { class: "field" }, h("label", { for: "ai-text" }, "نص المحاضرة"), text),
      h("div", { class: "ai-two" }, h("div", { class: "field" }, h("label", { for: "ai-title" }, "الاسم"), title), h("div", { class: "field" }, h("label", { for: "ai-lang" }, "لغة المذكرة"), lang)),
      error, progress,
      h("div", { class: "actions" }, go, goQuiz),
      h("p", { class: "muted small" }, "الذكاء الاصطناعي ممكن يغلط أو يفوّت تفصيلة، فراجع المذكرة مع المحاضرة الأصلية قبل الامتحان. ملفاتك بتتقرا على جهازك، والنص بس هو اللي بيتبعت للتلخيص ولا بيتخزّن غير المذكرة الناتجة.")),
    h("h2", { class: "ai-h2" }, "مذكراتي"), history);
}
