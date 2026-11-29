import { h } from "../ui/dom.js";
import { pageHead, field, bindForm, stat } from "../ui/components.js";
import { openDialog } from "../ui/dialog.js";
import { runWrite } from "../ui/write.js";
import { libraryRoom, shelves } from "../ui/library-view.js";
import { watchLibraryData, retryLibraryData } from "../core/library-data.js";
import { watchStudy } from "../core/study-data.js";
import { watchSessionData } from "../core/session-data.js";
import { watchProgressData } from "../core/progress-data.js";
import { shopDialog } from "./shop.js";
import { saveLook } from "../services/library.service.js";
import { WOODS, WALLS, DECOR, effectiveLook, byCompletion, nextUnlock, isOpen } from "../utils/library-logic.js";
import { normalize } from "../utils/mission-logic.js";
import { formatDuration, sumStudy } from "../utils/timer-logic.js";
import { errorMessage } from "../utils/errors.js";

const filters = { search: "", subjectId: "all", bySubject: false };

// الكتب التي شاهدها الطالب، لتتحرك الجديدة فقط
const seenKey = (uid) => `zakker:seen:${uid}`;
function readSeen(uid) { try { return new Set(JSON.parse(localStorage.getItem(seenKey(uid))) || []); } catch { return new Set(); } }
function saveSeen(uid, ids) { try { localStorage.setItem(seenKey(uid), JSON.stringify(ids)); } catch { /* التخزين غير متاح */ } }

export function libraryPage({ state, onCleanup }) {
  const uid = state.user.uid;
  const seen = readSeen(uid);
  const fresh = new Set();
  let library;
  let missions = [];
  let sessions = null;
  let signature = "";
  let settle;
  let progress = { summary: null, achievements: [] };
  const owned = () => progress.summary?.owned ?? [];

  const summary = h("div", { class: "grid summary durations" });
  const hint = h("p", { class: "muted" });
  const view = h("div", { class: "stack" });
  const customize = h("button", { class: "btn btn-primary", type: "button", disabled: true, onClick: () => customizeDialog() }, "تخصيص المكتبة");

  const shop = h("button", { class: "btn btn-ghost", type: "button", disabled: true,
    onClick: () => shopDialog(uid, () => library.books.length, (fn) => watchProgressData(uid, fn)) }, "متجر النقاط");

  const search = h("input", { type: "search", placeholder: "ابحث عن كتاب…", "aria-label": "بحث عن كتاب", value: filters.search, onInput: (e) => { filters.search = e.target.value; draw(); } });
  const subjectFilter = h("select", { "aria-label": "تصنيف المادة", onChange: (e) => { filters.subjectId = e.target.value; draw(); } });
  const bySubject = h("input", { type: "checkbox", checked: filters.bySubject, onChange: (e) => { filters.bySubject = e.target.checked; draw(); } });

  function openBook(book) {
    const mission = missions.find((m) => m.id === book.id);
    const date = book.completedAt?.toDate?.() ?? new Date(book.completedAt);
    openDialog(book.title, () => h("div", {},
      h("p", {}, `المادة: ${book.subjectName || "بدون مادة"}`),
      h("p", {}, `أُنجزت في: ${new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "long" }).format(date)}`),
      sessions && h("p", {}, `وقت مذاكرتها المسجل: ${formatDuration(sumStudy(sessions.filter((s) => s.missionId === book.id)))}`),
      mission?.description && h("p", { class: "muted" }, mission.description)));
  }

  function customizeDialog() {
    const count = library.books.length;
    const look = effectiveLook(library.look, count, owned());
    openDialog("تخصيص المكتبة", (close) => {
      const choice = (name, label, map, value) => field({
        name, label, value,
        control: { tag: "select", children: Object.entries(map).map(([key, item]) => {
          const open = isOpen(name, map, key, count, owned());
          return h("option", { value: key, disabled: !open }, open ? item.name : `${item.name} (${item.at} كتب أو من المتجر)`);
        }) },
      });
      const wood = choice("wood", "خشب الخزانة", WOODS, look.wood);
      const wall = choice("wall", "لون الجدار", WALLS, look.wall);
      const boxes = Object.entries(DECOR).map(([key, item]) => {
        const open = isOpen("decor", DECOR, key, count, owned());
        const input = h("input", { type: "checkbox", value: key, checked: look.decor.includes(key), disabled: !open });
        return h("label", { class: `check${open ? "" : " muted"}` }, input, open ? item.name : `${item.name} — ${item.at} كتب أو من المتجر`);
      });
      const form = h("form", {}, wood.el, wall.el, h("h3", {}, "الديكور والأثاث"), boxes,
        h("button", { class: "btn btn-primary btn-block", type: "submit" }, "حفظ"));
      bindForm(form, [], async () => {
        const decor = [...form.querySelectorAll("input[type=checkbox]:checked")].map((i) => i.value);
        runWrite(saveLook(uid, { wood: wood.input.value, wall: wall.input.value, decor }), "حُفظ شكل مكتبتك.");
        close();
      }, () => {});
      return form;
    });
  }

  function draw() {
    if (!library) return;
    customize.disabled = library.status !== "ready";
    shop.disabled = library.status !== "ready" || !progress.summary;
    if (library.status === "loading") {
      signature = "";
      view.replaceChildren(h("div", { class: "loader", role: "status" }, h("span", { class: "spinner" }), navigator.onLine ? "جارٍ فتح مكتبتك…" : "في انتظار الاتصال بالإنترنت…"));
      return;
    }
    if (library.status === "error") {
      signature = "";
      view.replaceChildren(h("section", { class: "card soon" }, h("h2", {}, "تعذر فتح المكتبة"), h("p", {}, errorMessage(library.error)),
        h("button", { class: "btn btn-primary", type: "button", onClick: () => retryLibraryData(uid) }, "إعادة المحاولة")));
      return;
    }
    const books = byCompletion(library.books);
    summary.replaceChildren(
      stat("كتب مكتملة", books.length),
      stat("ساعات المذاكرة", sessions ? formatDuration(sumStudy(sessions)) : "…"),
      stat("مواد", new Set(books.map((b) => b.subjectId)).size));
    const next = nextUnlock(books.length);
    hint.textContent = !books.length ? "أكمل أول مهمة ليظهر أول كتاب على رفّك."
      : next ? `القادم: ${next.name} عند ${next.at} كتب (باقي ${next.at - books.length}).` : "فتحت كل عناصر المكتبة. رائع!";

    const subjects = [...new Map(books.map((b) => [b.subjectId, b.subjectName || "بدون مادة"]))];
    if (!subjects.some(([id]) => id === filters.subjectId)) filters.subjectId = "all";
    subjectFilter.replaceChildren(h("option", { value: "all" }, "كل المواد"), ...subjects.map(([id, name]) => h("option", { value: id }, name)));
    subjectFilter.value = filters.subjectId;

    const key = JSON.stringify([books, library.look, filters, owned(), progress.achievements.map((a) => a.id)]);
    if (key === signature) return; // يمنع قطع الأنيميشن عند وصول تحديثات متكررة
    signature = key;
    books.forEach((b) => { if (!seen.has(b.id)) fresh.add(b.id); });
    saveSeen(uid, books.map((b) => b.id));
    books.forEach((b) => seen.add(b.id));

    const words = normalize(filters.search).split(" ").filter(Boolean);
    const matched = books.filter((b) => (filters.subjectId === "all" || b.subjectId === filters.subjectId)
      && words.every((w) => normalize(`${b.title} ${b.subjectName}`).includes(w)));
    const options = { fresh, onOpen: openBook, owned: owned(), achievements: progress.achievements };
    const look = effectiveLook(library.look, books.length, owned());
    const cabinet = (title, list) => h("section", { class: "stack" }, h("h2", {}, `${title} (${list.length})`),
      h("div", { class: "room plain", "data-wood": look.wood }, h("div", { class: "bookcase" }, shelves(list, options))));

    if (books.length && !matched.length) view.replaceChildren(h("section", { class: "card soon" }, h("h2", {}, "لا يوجد كتاب مطابق"), h("p", { class: "muted" }, "غيّر البحث أو المادة.")));
    else if (filters.bySubject && books.length) {
      view.replaceChildren(...subjects.map(([id, name]) => [name, matched.filter((b) => b.subjectId === id)])
        .filter(([, list]) => list.length).map(([name, list]) => cabinet(name, list)));
    } else if (words.length || filters.subjectId !== "all") view.replaceChildren(cabinet("نتائج", matched));
    else view.replaceChildren(libraryRoom(books, library.look, options));
    // نبقي علامة «جديد» قليلاً حتى لا تقطع إعادة الرسم حركة الكتاب
    if (fresh.size) { clearTimeout(settle); settle = setTimeout(() => fresh.clear(), 3500); }
  }

  onCleanup(watchStudy(uid, (data) => { missions = data.missions; }));
  onCleanup(watchSessionData(uid, (data) => { sessions = data.status === "ready" ? data.sessions : null; draw(); }));
  onCleanup(watchLibraryData(uid, (data) => { library = data; draw(); }));

  onCleanup(() => clearTimeout(settle));
  onCleanup(watchProgressData(uid, (data) => { progress = data; draw(); }));

  return h("div", {},
    pageHead("مكتبتي", "كل محاضرة تنهيها تصبح كتاباً هنا. اضغط على أي كتاب لتفاصيله."),
    h("div", { class: "actions toolbar" }, customize, shop, h("a", { class: "btn btn-ghost", href: "#/missions" }, "مهامي")),
    summary, hint,
    h("div", { class: "card filters field toolbar" }, search, subjectFilter, h("label", { class: "check" }, bySubject, "رف لكل مادة")),
    view);
}
