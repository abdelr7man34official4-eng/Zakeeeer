import { h } from "../ui/dom.js";
import { icon } from "../ui/icons.js";
import { pageHead, stat } from "../ui/components.js";
import { confirmDialog } from "../ui/dialog.js";
import { runWrite } from "../ui/write.js";
import { watchStudy, retryStudy } from "../core/study-data.js";
import { setMissionDone, deleteMission } from "../services/missions.service.js";
import { errorMessage } from "../utils/errors.js";
import { DIFFICULTY, UNITS, isUrgent, isOverdue, dueLabel, filterMissions, sortMissions, todayString } from "../utils/mission-logic.js";
import { missionDialog, subjectsDialog } from "./mission-forms.js";

// تبقى الفلاتر محفوظة أثناء التنقل بين الصفحات
const filters = { search: "", status: "pending", subjectId: "all", sort: "priority", group: false };

export function missionsPage({ state, onCleanup }) {
  const uid = state.user.uid;
  let data;
  const getData = () => data;
  const summary = h("div", { class: "grid summary" });
  const list = h("div", { class: "stack", "aria-live": "polite" });
  const sync = h("p", { class: "muted", hidden: true }, "جارٍ المزامنة… أبقِ الصفحة مفتوحة.");

  const addButton = h("button", { class: "btn btn-primary", type: "button", disabled: true, onClick: () => missionDialog(uid, getData) }, "+ مهمة جديدة");
  const subjectsButton = h("button", {
    class: "btn btn-ghost", type: "button", disabled: true,
    onClick: () => subjectsDialog(uid, getData, (fn) => watchStudy(uid, fn)),
  }, "إدارة المواد");

  const search = h("input", { type: "search", placeholder: "ابحث عن محاضرة…", "aria-label": "بحث", value: filters.search, onInput: (e) => { filters.search = e.target.value; draw(); } });
  const choice = (key, label, entries) => h("select", { "aria-label": label, value: filters[key], onChange: (e) => { filters[key] = e.target.value; draw(); } },
    entries.map(([value, text]) => h("option", { value }, text)));
  const status = choice("status", "الحالة", [["pending", "غير المكتملة"], ["urgent", "العاجلة"], ["done", "المكتملة"], ["all", "كل المهام"]]);
  const sort = choice("sort", "الترتيب", [["priority", "حسب الأولوية"], ["due", "حسب تاريخ الانتهاء"], ["newest", "الأحدث إضافة"]]);
  const subjectFilter = h("select", { "aria-label": "المادة", onChange: (e) => { filters.subjectId = e.target.value; draw(); } });
  const group = h("input", { type: "checkbox", checked: filters.group, onChange: (e) => { filters.group = e.target.checked; draw(); } });

  function card(m, subject, today) {
    const done = m.status === "done";
    const urgent = isUrgent(m, today);
    const chip = (text, extra = "") => text && h("span", { class: `badge ${extra}` }, text);
    return h("article", { class: `card mission${done ? " is-done" : ""}${urgent ? " is-urgent" : ""}`, "data-color": subject?.color ?? "ink" },
      h("button", {
        class: "tick", type: "button", "aria-pressed": String(done), "aria-label": done ? `إلغاء إكمال ${m.title}` : `تحديد ${m.title} كمكتملة`,
        onClick: (event) => {
          const button = event.currentTarget;
          const save = () => runWrite(setMissionDone(uid, m.id, !done), done ? "أعيدت المهمة إلى غير المكتملة." : "أحسنت! اكتملت المهمة.");
          button.disabled = true;
          if (done) { save(); return; }
          // نعرض الاحتفال أولاً لأن البطاقة قد تختفي من القائمة بعد الحفظ
          button.textContent = "✓";
          button.setAttribute("aria-pressed", "true");
          button.closest(".mission").classList.add("celebrate");
          setTimeout(save, 700);
        },
      }, done ? "✓" : ""),
      h("div", { class: "mission-body" },
        h("h3", {}, m.title),
        h("div", { class: "chips" },
          chip(subject?.name ?? "بدون مادة", "chip-subject"),
          urgent && chip(isOverdue(m, today) ? "متأخرة" : "عاجلة", "chip-urgent"),
          chip(isOverdue(m, today) ? `الموعد: ${m.dueDate}` : dueLabel(m, today)),
          chip(`${m.estimatedMinutes} دقيقة`),
          m.unitType !== "none" && chip(`${UNITS[m.unitType]}: ${m.unitCount}`),
          chip(DIFFICULTY[m.difficulty]),
          m.priority === "high" && chip("أولوية عالية")),
        m.description && h("p", { class: "muted" }, m.description),
        h("div", { class: "actions" },
          !done && h("a", { class: "btn btn-primary btn-small", href: `#/study?mission=${encodeURIComponent(m.id)}` }, "ابدأ المذاكرة"),
          h("button", { class: "btn-link", type: "button", onClick: () => missionDialog(uid, getData, m) }, "تعديل"),
          h("button", {
            class: "btn-link danger", type: "button",
            onClick: () => confirmDialog("حذف المهمة", `هل تريد حذف «${m.title}»؟ ${done ? "سيُزال كتابها من مكتبتك. " : ""}لا يمكن التراجع.`, "حذف", () => runWrite(deleteMission(uid, m.id), "حُذفت المهمة.")),
          }, "حذف"))));
  }

  const emptyState = (title, text, action) => h("section", { class: "card soon" }, icon("missions", 44), h("h2", {}, title), h("p", { class: "muted" }, text), action);

  function draw() {
    if (!data) return;
    const ready = data.status === "ready";
    addButton.disabled = subjectsButton.disabled = !ready;
    sync.hidden = !data.syncing;
    if (data.status === "loading") {
      list.replaceChildren(h("div", { class: "loader", role: "status" }, h("span", { class: "spinner" }), navigator.onLine ? "جارٍ تحميل مهامك…" : "لا يوجد اتصال. ستظهر مهامك عند عودة الإنترنت."));
      return;
    }
    if (data.status === "error") {
      summary.replaceChildren();
      list.replaceChildren(emptyState("تعذر تحميل المهام", errorMessage(data.error),
        h("button", { class: "btn btn-primary", type: "button", onClick: () => retryStudy(uid) }, "إعادة المحاولة")));
      return;
    }
    const today = todayString();
    const { missions, subjects } = data;
    const done = missions.filter((m) => m.status === "done").length;
    summary.replaceChildren(stat("غير مكتملة", missions.length - done), stat("عاجلة", missions.filter((m) => isUrgent(m, today)).length), stat("مكتملة", done));

    const sorted = [...subjects].sort((a, b) => a.name.localeCompare(b.name, "ar"));
    if (filters.subjectId !== "all" && filters.subjectId !== "none" && !subjects.some((s) => s.id === filters.subjectId)) filters.subjectId = "all";
    subjectFilter.replaceChildren(...[["all", "كل المواد"], ...sorted.map((s) => [s.id, s.name]), ["none", "بدون مادة"]].map(([value, text]) => h("option", { value }, text)));
    subjectFilter.value = filters.subjectId;

    const visible = sortMissions(filterMissions(missions, filters, subjects, today), filters.sort, today);
    const byId = new Map(subjects.map((s) => [s.id, s]));
    const cards = (items) => items.map((m) => card(m, byId.get(m.subjectId), today));

    if (!missions.length) {
      list.replaceChildren(emptyState("لا توجد مهام بعد", "أضف أول محاضرة تريد مذاكرتها.",
        h("button", { class: "btn btn-primary", type: "button", onClick: () => missionDialog(uid, getData) }, "أضف أول مهمة")));
    } else if (!visible.length) {
      list.replaceChildren(emptyState("لا توجد نتائج", "غيّر البحث أو الفلاتر.", h("button", {
        class: "btn btn-ghost", type: "button",
        onClick: () => { Object.assign(filters, { search: "", status: "all", subjectId: "all" }); search.value = ""; status.value = "all"; draw(); },
      }, "عرض كل المهام")));
    } else if (filters.group) {
      const groups = [...sorted, { id: null, name: "بدون مادة" }].map((s) => [s.name, visible.filter((m) => (byId.has(m.subjectId) ? m.subjectId : null) === s.id)]);
      list.replaceChildren(...groups.filter(([, items]) => items.length).map(([name, items]) =>
        h("section", { class: "stack" }, h("h2", {}, `${name} (${items.length})`), cards(items))));
    } else list.replaceChildren(...cards(visible));
  }

  onCleanup(watchStudy(uid, (next) => { data = next; draw(); }));

  return h("div", {},
    pageHead("مهامي", "نظّم محاضراتك وابدأ بالأهم."),
    h("div", { class: "actions toolbar" }, addButton, subjectsButton),
    summary,
    h("div", { class: "card filters field" }, search, status, subjectFilter, sort, h("label", { class: "check" }, group, "تجميع حسب المادة")),
    sync, list);
}
