// قوائم المهام: صفحة فاضية بزر + . كل قائمة تُفتح كورقة مسطّرة، ولكل بند مربع فارغ بجانبه تعلّم عليه.
import { h } from "../ui/dom.js";
import { confirmDialog } from "../ui/dialog.js";
import { toast } from "../ui/toast.js";
import { loadingBox } from "../ui/skeleton.js";
import { promptDialog } from "../ui/planner/kit.js";
import { watchTodos, retryTodos, saveTodos } from "../core/planner-data.js";
import { currentParam, navigate } from "../core/router.js";
import { listOf, newId } from "../utils/planner-logic.js";
import { errorMessage } from "../utils/errors.js";

export const MAX_LISTS = 30, MAX_ITEMS = 100;

// مربع مرسوم باليد وعلامة صح تُرسم بالقلم عند الضغط (المحتوى ثابت من الكود)
const BOX = '<svg class="box-svg" viewBox="0 0 26 26" aria-hidden="true"><path class="frame" d="M4 5.2C9 4.2 15.500 4.700 21.600 4.300 22 9.500 21.500 15.500 21.800 21.400 15.500 21.900 9 21.300 4.400 21.700 3.900 16 4.400 10.500 4 5.200Z"/><path class="tick" pathLength="1" d="M6.500 13.500 11 18.500 23 3.800"/></svg>';
const boxSvg = () => { const t = document.createElement("template"); t.innerHTML = BOX; return t.content.firstChild; };

export function listStats(list) {
  const items = Object.values(list.items ?? {});
  return { total: items.length, done: items.filter((i) => i.d).length };
}

export function paperPage({ state, onCleanup }) {
  const uid = state.user.uid;
  const root = h("div", { class: "paper-page todo" }, loadingBox("جارٍ فتح قوائمك…"));
  let count = 0; // عدد القوائم الحالي، للتحقق من الحد الأقصى
  const listCount = () => count;
  const save = (ops) => saveTodos(uid, ops).catch((error) => { console.error(error); toast(errorMessage(error), "error"); });

  onCleanup(watchTodos(uid, (data) => {
    if (data.status === "loading") return;
    const keep = document.activeElement?.dataset?.keep;
    if (data.status === "error") {
      root.replaceChildren(h("p", { class: "notice notice-danger" }, errorMessage(data.error)),
        h("button", { class: "btn btn-primary", type: "button", onClick: () => retryTodos(uid) }, "إعادة المحاولة"));
      return;
    }
    const lists = listOf(data.doc.lists);
    const id = currentParam("l");
    const open = id && lists.find((l) => l.id === id);
    root.replaceChildren(open ? paperView(open) : hub(lists, Boolean(id)));
    if (keep) root.querySelector(`[data-keep="${keep}"]`)?.focus();
  }));
  return root;

  function newList() {
    if (listCount() >= MAX_LISTS) { toast(`وصلت للحد (${MAX_LISTS} قائمة).`, "error"); return; }
    promptDialog("قائمة جديدة", [{ name: "title", label: "اسم القائمة", required: true, max: 40, placeholder: "مثلاً: تجهيزات الامتحان" }], "افتح القائمة", ({ title }) => {
      const lid = newId();
      save([{ path: ["lists", lid], value: { title, o: Date.now(), items: {} } }]);
      navigate(`/paper?l=${lid}`);
    });
  }
  function hub(lists, missing) {
    count = lists.length;
    const plus = (cls) => h("button", { class: `todo-plus ${cls}`, type: "button", onClick: newList, "aria-label": "قائمة جديدة" }, h("span", { "aria-hidden": "true" }, "+"), h("span", { class: "todo-plus-label" }, "قائمة جديدة"));
    if (!lists.length) {
      return h("div", { class: "todo-empty" }, missing && h("p", { class: "notice" }, "القائمة دي مش موجودة."),
        h("h1", {}, "قوايمي"), plus("big"), h("p", { class: "muted" }, "الصفحة فاضية. اضغط + وابدأ أول قائمة: مذاكرة، مشتريات، تجهيزات، أي حاجة."));
    }
    return h("div", {}, h("div", { class: "todo-head" }, h("h1", {}, "قوايمي"), h("span", { class: "muted" }, `${lists.length} قوائم`)),
      h("div", { class: "todo-grid" }, lists.map((l) => {
        const { total, done } = listStats(l);
        return h("a", { class: `todo-card${total && done === total ? " is-complete" : ""}`, href: `#/paper?l=${l.id}` },
          h("strong", {}, l.title), h("span", { class: "muted" }, total ? `${done} من ${total}` : "فاضية"),
          h("span", { class: "todo-meter", "aria-hidden": "true" }, h("i", { style: `width:${total ? (done / total) * 100 : 0}%` })));
      }), plus("card")));
  }

  function paperView(list) {
    const items = listOf(list.items);
    const { total, done } = listStats(list);
    const path = (...p) => ["lists", list.id, ...p];
    const input = h("input", { class: "paper-input", name: "item", maxlength: 80, placeholder: "اكتب مهمة جديدة…", "aria-label": "مهمة جديدة", autocomplete: "off", "data-keep": "item" });
    const form = h("form", { class: "paper-add", novalidate: true }, input, h("button", { class: "paper-add-btn", type: "submit" }, "إضافة"));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const t = input.value.trim().replace(/\s+/g, " ");
      if (!t) { input.focus(); return; }
      if (items.length >= MAX_ITEMS) { toast(`القائمة اتملت (${MAX_ITEMS} بند).`, "error"); return; }
      save([{ path: path("items", newId()), value: { t, d: false, o: Date.now() } }]);
    });

    const rows = items.map((item) => {
      const box = h("button", { class: "paper-box", type: "button", role: "checkbox", "aria-checked": String(Boolean(item.d)), "aria-label": item.t, onClick: () => save([{ path: path("items", item.id, "d"), value: !item.d }]) }, boxSvg());
      return h("li", { class: `paper-row${item.d ? " is-done" : ""}`, "data-color": "ink" }, box,
        h("span", { class: "paper-label" }, h("span", { class: "paper-text" }, item.t)),
        h("button", { class: "paper-del", type: "button", "aria-label": `حذف ${item.t}`, onClick: () => save([{ path: path("items", item.id), remove: true }]) }, "×"));
    });

    const rename = () => promptDialog("اسم القائمة", [{ name: "title", label: "الاسم", value: list.title, required: true, max: 40 }], "حفظ", ({ title }) => save([{ path: path("title"), value: title }]));
    return h("div", {},
      h("div", { class: "todo-bar" }, h("a", { class: "btn btn-ghost", href: "#/paper" }, "‹ كل القوايم"),
        h("button", { class: "btn-link", type: "button", onClick: rename }, "تغيير الاسم"),
        h("button", { class: "btn-link", type: "button", onClick: () => confirmDialog("حذف القائمة", `تحذف «${list.title}» وكل بنودها؟`, "حذف", () => { save([{ path: path(), remove: true }]); navigate("/paper"); }) }, "حذف القائمة")),
      h("div", { class: "paper" },
        h("div", { class: "paper-head" }, h("h1", { class: "paper-title" }, list.title),
          h("p", { class: "paper-count", "aria-live": "polite" }, total ? (done === total ? `خلّصت كل البنود (${total}) 🎉` : `خلّصت ${done} من ${total}`) : "اكتب أول مهمة في السطر اللي تحت"),
          h("div", { class: "paper-bar", "aria-hidden": "true" }, h("span", { class: "paper-bar-fill", style: `width:${total ? (done / total) * 100 : 0}%` }))),
        h("ul", { class: "paper-lines" }, rows), form));
  }
}
