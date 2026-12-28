// عرض مذكرة محفوظة بخط اليد + طباعة/PDF + نسخ + حذف + الانتقال للأسئلة
import { h } from "../ui/dom.js";
import { confirmDialog } from "../ui/dialog.js";
import { toast } from "../ui/toast.js";
import { loadingBox } from "../ui/skeleton.js";
import { renderNote } from "../ui/note-view.js";
import { watchNotes, retryNotes } from "../core/notes-data.js";
import { deleteNote, parseQuiz } from "../services/notes.service.js";
import { currentParam, navigate } from "../core/router.js";
import { errorMessage } from "../utils/errors.js";

export function aiNotePage({ state, onCleanup }) {
  const uid = state.user.uid, id = currentParam("id");
  const root = h("div", { class: "ai-note" }, loadingBox("جارٍ فتح المذكرة…"));
  onCleanup(watchNotes(uid, (data) => {
    if (data.status === "loading") return;
    if (data.status === "error") {
      root.replaceChildren(h("p", { class: "notice notice-danger" }, errorMessage(data.error)), h("button", { class: "btn btn-primary", type: "button", onClick: () => retryNotes(uid) }, "إعادة المحاولة"));
      return;
    }
    const note = data.notes.find((n) => n.id === id);
    if (!note) { root.replaceChildren(h("p", { class: "notice" }, "المذكرة دي مش موجودة."), h("a", { class: "btn btn-primary", href: "#/ai" }, "كل مذكراتي")); return; }
    const bank = parseQuiz(note).length;
    root.replaceChildren(
      h("div", { class: "ai-bar no-print" },
        h("a", { class: "btn btn-ghost", href: "#/ai" }, "‹ مذكراتي"),
        h("a", { class: "btn btn-primary", href: `#/ai/quiz?id=${id}` }, bank ? `اختبرني (${bank} سؤال محفوظ)` : "اعمل أسئلة على المحاضرة"),
        h("button", { class: "btn btn-ghost", type: "button", onClick: () => window.print() }, "طباعة / حفظ PDF"),
        h("button", { class: "btn btn-ghost", type: "button", onClick: async () => { try { await navigator.clipboard.writeText(note.md); toast("اتنسخ نص المذكرة."); } catch { toast("تعذّر النسخ.", "error"); } } }, "نسخ النص"),
        h("button", { class: "btn-link ai-del", type: "button", onClick: () => confirmDialog("حذف المذكرة", `تحذف «${note.title}» وأسئلتها؟`, "حذف", async () => { try { await deleteNote(uid, id); navigate("/ai"); } catch (error) { toast(errorMessage(error), "error"); } }) }, "حذف")),
      h("div", { class: "paper-sheet" }, h("h1", { class: "hn-title" }, note.title), renderNote(note.md)));
  }));
  return root;
}
