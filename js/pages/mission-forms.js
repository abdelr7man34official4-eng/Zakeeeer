import { h } from "../ui/dom.js";
import { field, bindForm } from "../ui/components.js";
import { openDialog, confirmDialog } from "../ui/dialog.js";
import { runWrite } from "../ui/write.js";
import { toast } from "../ui/toast.js";
import { addMission, updateMission, addSubject, updateSubject, deleteSubject } from "../services/missions.service.js";
import { validators } from "../utils/validators.js";
import { errorMessage } from "../utils/errors.js";
import { DIFFICULTY, UNITS, isValidDate, normalize } from "../utils/mission-logic.js";
import { AVATARS as COLORS } from "../services/user.service.js";

export const COLOR_NAMES = { sage: "أخضر", ocean: "أزرق", sand: "رملي", rose: "وردي", plum: "بنفسجي", ink: "كحلي" };
const options = (map) => Object.entries(map).map(([value, label]) => h("option", { value }, label));
const select = (name, label, map, value, extra = {}) =>
  field({ name, label, value, control: { tag: "select", children: options(map) }, ...extra });
const duplicate = (subjects, name, exceptId) => subjects.some((s) => s.id !== exceptId && normalize(s.name) === normalize(name));
const nextColor = (subjects) => COLORS[subjects.length % COLORS.length];

/** نافذة إضافة أو تعديل مهمة */
export function missionDialog(uid, getData, mission) {
  openDialog(mission ? "تعديل المهمة" : "مهمة جديدة", (close) => {
    const { subjects } = getData();
    const known = subjects.some((s) => s.id === mission?.subjectId);
    const title = field({ name: "title", label: "اسم المحاضرة", value: mission?.title, maxlength: 100, validate: validators.title, autofocus: true });
    const subject = select("subject", "المادة",
      { ...Object.fromEntries(subjects.map((s) => [s.id, s.name])), new: "+ مادة جديدة" },
      known ? mission.subjectId : (subjects[0]?.id ?? "new"));
    const newName = field({
      name: "newSubject", label: "اسم المادة الجديدة", maxlength: 40,
      validate: (v) => (subject.input.value !== "new" ? "" : validators.subjectName(v) || (duplicate(getData().subjects, v) ? "هذه المادة موجودة بالفعل، اخترها من القائمة." : "")),
    });
    const description = field({ name: "description", label: "وصف المهمة (اختياري)", control: { tag: "textarea" }, value: mission?.description, maxlength: 500, validate: validators.maxText(500) });
    const minutes = field({ name: "minutes", label: "الوقت المتوقع بالدقائق", type: "number", min: 5, max: 600, inputmode: "numeric", value: mission?.estimatedMinutes ?? 60, validate: validators.intRange(5, 600) });
    const unitType = select("unitType", "صفحات أو أسئلة", UNITS, mission?.unitType ?? "none");
    const unitCount = field({
      name: "unitCount", label: "العدد", type: "number", min: 1, max: 2000, inputmode: "numeric", value: mission?.unitCount || "",
      validate: (v) => (unitType.input.value === "none" ? "" : validators.intRange(1, 2000)(v)),
    });
    const difficulty = select("difficulty", "مستوى الصعوبة", DIFFICULTY, mission?.difficulty ?? "medium");
    const due = field({
      name: "due", label: "تاريخ الانتهاء (اختياري)", type: "date", value: mission?.dueDate,
      validate: (v) => (due.input.validity.badInput || (v && !isValidDate(v)) ? "اكتب تاريخاً صحيحاً." : ""),
    });
    const high = h("input", { type: "checkbox", checked: mission?.priority === "high" });

    const sync = () => {
      newName.el.hidden = subject.input.value !== "new";
      unitCount.el.hidden = unitType.input.value === "none";
    };
    subject.input.addEventListener("change", sync);
    unitType.input.addEventListener("change", sync);
    sync();

    const form = h("form", {}, title.el, subject.el, newName.el, description.el,
      h("div", { class: "form-row" }, minutes.el, difficulty.el),
      h("div", { class: "form-row" }, unitType.el, unitCount.el),
      due.el,
      h("label", { class: "check" }, high, "مهمة ذات أولوية عالية"),
      h("button", { class: "btn btn-primary btn-block", type: "submit" }, mission ? "حفظ التعديل" : "إضافة المهمة"));

    bindForm(form, [title, subject, newName, description, minutes, unitCount, due], async () => {
      let subjectId = subject.input.value;
      if (subjectId === "new") {
        const created = await addSubject(uid, { name: newName.input.value.trim(), color: nextColor(getData().subjects) });
        subjectId = created.id;
        runWrite(created.saved);
      }
      const type = unitType.input.value;
      const data = {
        title: title.input.value.trim(), subjectId, description: description.input.value.trim(),
        estimatedMinutes: Number(minutes.input.value), unitType: type,
        unitCount: type === "none" ? 0 : Number(unitCount.input.value),
        difficulty: difficulty.input.value, priority: high.checked ? "high" : "normal", dueDate: due.input.value,
      };
      runWrite(mission ? updateMission(uid, mission.id, data) : addMission(uid, data), mission ? "تم حفظ التعديل." : "أضيفت المهمة.");
      close();
    }, (error) => toast(errorMessage(error), "error"));
    return form;
  });
}

/** نافذة إدارة المواد: إضافة وتعديل وحذف */
export function subjectsDialog(uid, getData, subscribeData) {
  let unsubscribe = () => {};
  openDialog("موادي", () => {
    const list = h("div", {});
    const row = (subject) => {
      const name = field({
        name: `s-${subject?.id ?? "new"}`, label: subject ? "اسم المادة" : "مادة جديدة", value: subject?.name, maxlength: 40,
        validate: (v) => validators.subjectName(v) || (duplicate(getData().subjects, v, subject?.id) ? "هذه المادة موجودة بالفعل." : ""),
      });
      const color = select(`c-${subject?.id ?? "new"}`, "اللون", COLOR_NAMES, subject?.color ?? nextColor(getData().subjects));
      const count = subject ? getData().missions.filter((m) => m.subjectId === subject.id).length : 0;
      const remove = subject && h("button", {
        class: "btn-link", type: "button",
        onClick: () => {
          if (count) { toast(`لا يمكن الحذف: بالمادة ${count} من المهام. انقلها أو احذفها أولاً.`, "error"); return; }
          confirmDialog("حذف المادة", `هل تريد حذف «${subject.name}»؟`, "حذف", () => runWrite(deleteSubject(uid, subject.id), "حُذفت المادة."));
        },
      }, "حذف");
      const form = h("form", { class: "subject-row" }, name.el, color.el,
        h("div", { class: "actions" }, h("button", { class: "btn btn-ghost", type: "submit" }, subject ? "حفظ" : "إضافة"), remove,
          subject && h("span", { class: "muted" }, `المهام: ${count}`)));
      bindForm(form, [name], async () => {
        const data = { name: name.input.value.trim(), color: color.input.value };
        if (subject) runWrite(updateSubject(uid, subject.id, data), "حُفظت المادة.");
        else {
          runWrite((await addSubject(uid, data)).saved, "أضيفت المادة.");
          form.reset();
        }
      }, (error) => toast(errorMessage(error), "error"));
      return form;
    };
    const addRow = row();
    let signature = "";
    unsubscribe = subscribeData(({ subjects, missions }) => {
      // لا نعيد الرسم إلا عند تغير المواد حتى لا يضيع ما يكتبه الطالب
      const next = JSON.stringify(subjects.map((s) => [s.id, s.name, s.color, missions.filter((m) => m.subjectId === s.id).length]));
      if (next === signature) return;
      signature = next;
      list.replaceChildren(...[...subjects].sort((a, b) => a.name.localeCompare(b.name, "ar")).map(row));
    });
    return h("div", {}, addRow, list);
  }, () => unsubscribe());
}
