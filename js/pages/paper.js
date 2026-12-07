import { h } from "../ui/dom.js";
import { loadingBox } from "../ui/skeleton.js";
import { confirmDialog } from "../ui/dialog.js";
import { runWrite } from "../ui/write.js";
import { toast } from "../ui/toast.js";
import { watchStudy, retryStudy } from "../core/study-data.js";
import { addSubject, setSubjectDone, deleteSubject } from "../services/missions.service.js";
import { validators } from "../utils/validators.js";
import { normalize } from "../utils/mission-logic.js";
import { orderSubjects, paperProgress, missionCounts, MAX_SUBJECTS } from "../utils/paper-logic.js";
import { errorMessage } from "../utils/errors.js";
import { AVATARS as COLORS } from "../services/user.service.js";

// مربع مرسوم باليد وعلامة صح تُرسم بالقلم عند الضغط (المحتوى ثابت من الكود)
const BOX = '<svg class="box-svg" viewBox="0 0 26 26" aria-hidden="true"><path class="frame" d="M4 5.2C9 4.2 15.500 4.700 21.600 4.300 22 9.500 21.500 15.500 21.800 21.400 15.500 21.900 9 21.300 4.400 21.700 3.900 16 4.400 10.500 4 5.200Z"/><path class="tick" pathLength="1" d="M6.500 13.500 11 18.500 23 3.800"/></svg>';
const svg = () => { const t = document.createElement("template"); t.innerHTML = BOX; return t.content.firstChild; };

export function paperPage({ state, onCleanup }) {
  const uid = state.user.uid;
  let data = null;
  const rows = new Map();

  const heading = h("h1", { class: "paper-title" }, "موادي");
  const counter = h("p", { class: "paper-count", "aria-live": "polite" });
  const bar = h("span", { class: "paper-bar-fill" });
  const lines = h("ul", { class: "paper-lines" });
  const status = h("div", { class: "paper-status", hidden: true });

  const input = h("input", { class: "paper-input", name: "subject", maxlength: 40, placeholder: "اكتب مادة جديدة…", "aria-label": "اسم المادة الجديدة", autocomplete: "off", disabled: true });
  const error = h("span", { class: "paper-error", role: "alert" });
  const addForm = h("form", { class: "paper-add", novalidate: true },
    input, h("button", { class: "paper-add-btn", type: "submit", disabled: true, "aria-label": "إضافة المادة" }, "إضافة"));
  addForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = input.value.trim().replace(/\s+/g, " ");
    const problem = validators.subjectName(name)
      || (data.subjects.some((s) => normalize(s.name) === normalize(name)) ? "المادة دي مكتوبة بالفعل." : "")
      || (data.subjects.length >= MAX_SUBJECTS ? `الورقة اتملت (${MAX_SUBJECTS} مادة).` : "");
    error.textContent = problem;
    if (problem) { input.focus(); return; }
    input.value = "";
    try {
      const created = await addSubject(uid, { name, color: COLORS[data.subjects.length % COLORS.length] });
      runWrite(created.saved);
    } catch (e) { console.error(e); toast(errorMessage(e), "error"); }
    input.focus();
  });
  input.addEventListener("input", () => { error.textContent = ""; });

  function makeRow(subject) {
    const box = h("button", { class: "paper-box", type: "button", role: "checkbox", "aria-checked": "false" }, svg());
    const text = h("span", { class: "paper-text" });
    const meta = h("span", { class: "paper-meta" });
    const remove = h("button", { class: "paper-del", type: "button" }, "×");
    const li = h("li", { class: "paper-row", "data-color": subject.color }, box, h("span", { class: "paper-label" }, text, meta), remove);
    box.addEventListener("click", () => {
      const next = box.getAttribute("aria-checked") !== "true";
      apply(entry, next); // يظهر فوراً دون انتظار السيرفر
      runWrite(setSubjectDone(uid, entry.id, next));
    });
    remove.addEventListener("click", () => {
      const current = entry.subject;
      const { total } = missionCounts(data.missions, current.id);
      if (total) { toast(`مش هينفع تمسحها: فيها ${total} من المهام. انقلها أو امسحها الأول.`, "error"); return; }
      confirmDialog("مسح المادة", `تمسح «${current.name}» من الورقة؟`, "مسح", () => runWrite(deleteSubject(uid, current.id), "اتمسحت المادة."));
    });
    const entry = { id: subject.id, li, box, text, meta, remove, subject };
    return entry;
  }

  function apply(entry, done) {
    entry.box.setAttribute("aria-checked", String(done));
    entry.li.classList.toggle("is-done", done);
    entry.box.setAttribute("aria-label", `${entry.subject.name}: ${done ? "خلّصتها" : "لسه"}`);
  }

  function paint() {
    if (!data) return;
    const ready = data.status === "ready";
    input.disabled = !ready;
    addForm.querySelector("button").disabled = !ready;
    if (data.status === "loading") {
      status.hidden = false;
      status.replaceChildren(loadingBox(navigator.onLine ? "جارٍ تحميل موادك…" : "لا يوجد اتصال. ستظهر موادك عند عودة الإنترنت.", !navigator.onLine));
      return;
    }
    if (data.status === "error") {
      status.hidden = false;
      status.replaceChildren(h("p", { class: "notice notice-danger" }, errorMessage(data.error)),
        h("button", { class: "btn btn-primary", type: "button", onClick: () => retryStudy(uid) }, "إعادة المحاولة"));
      return;
    }
    status.hidden = true;
    const ordered = orderSubjects(data.subjects);
    const keep = new Set(ordered.map((s) => s.id));
    for (const [id, entry] of rows) if (!keep.has(id)) { entry.li.remove(); rows.delete(id); }
    ordered.forEach((subject) => {
      let entry = rows.get(subject.id);
      if (!entry) { entry = makeRow(subject); rows.set(subject.id, entry); }
      entry.subject = subject;
      entry.text.textContent = subject.name;
      const counts = missionCounts(data.missions, subject.id);
      entry.meta.textContent = counts.total ? `${counts.done}/${counts.total} مهام` : "";
      entry.remove.setAttribute("aria-label", `مسح ${subject.name}`);
      apply(entry, subject.done === true);
      lines.append(entry.li); // يحفظ الترتيب دون إعادة بناء الصفوف
    });
    const { total, done, percent } = paperProgress(ordered);
    counter.textContent = total ? (done === total ? `خلّصت كل المواد (${total}) 🎉` : `خلّصت ${done} من ${total}`) : "اكتب أول مادة في السطر اللي تحت";
    bar.style.width = `${percent}%`;
  }

  onCleanup(watchStudy(uid, (next) => { data = next; paint(); }));
  paint();

  return h("div", { class: "paper-page" },
    h("div", { class: "paper" },
      h("div", { class: "paper-head" }, heading, counter, h("div", { class: "paper-bar", "aria-hidden": "true" }, bar)),
      status, lines, addForm, error),
    h("p", { class: "muted paper-note" }, "علّم على المادة لما تخلّص مذاكرتها. المواد هي نفسها اللي بتختارها في المهام، ومن «إدارة المواد» في صفحة مهامي تقدر تغيّر اسمها أو لونها."));
}
