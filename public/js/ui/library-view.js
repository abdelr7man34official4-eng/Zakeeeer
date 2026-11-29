import { h } from "./dom.js";
import { icon } from "./icons.js";
import { PER_SHELF, shelfInfo, effectiveLook } from "../utils/library-logic.js";
import { ACHIEVEMENTS } from "../utils/xp-logic.js";

// رسومات ثابتة بسيطة (من الكود وليست من المستخدم)
const ART = {
  plant: '<path d="M20 44c0-12-10-14-12-22 10 0 13 8 12 14C19 22 24 12 34 10c1 12-6 20-12 22v12z" fill="#4f7d68"/><path d="M10 42h22l-4 20H14z" fill="#d9984a"/>',
  lamp: '<path d="M12 26 18 8h14l6 18z" fill="#e6b566"/><path d="M23 26h4v30h-4z" fill="#2f4260"/><rect x="13" y="55" width="24" height="7" rx="3" fill="#2f4260"/>',
  clock: '<circle cx="25" cy="30" r="21" fill="#fffdf7" stroke="#2c5580" stroke-width="5"/><path d="M25 17v14l10 6" fill="none" stroke="#1f3046" stroke-width="3" stroke-linecap="round"/>',
  chair: '<path d="M10 14q0-8 8-8h14q8 0 8 8v26H10z" fill="#5c8fa8"/><rect x="3" y="32" width="44" height="18" rx="8" fill="#2c6d8f"/><path d="M9 50h5v12H9zM36 50h5v12h-5z" fill="#5a4231"/>',
  globe: '<circle cx="25" cy="27" r="19" fill="#5c8fa8"/><path d="M13 20c6-8 14-6 13 0s-9 3-8 10-8 2-5-10M31 30c7-3 11 1 6 8s-8-2-6-8" fill="#8fb8a2"/><path d="M25 46v10M13 60h24" stroke="#8d6846" stroke-width="5" stroke-linecap="round"/>',
  frame: '<rect x="4" y="12" width="42" height="34" rx="3" fill="#fffdf7" stroke="#8d6846" stroke-width="5"/><circle cx="34" cy="22" r="5" fill="#d9984a"/><path d="m8 42 13-17 9 11 5-5 8 11z" fill="#4f7d68"/>',
};
function art(name) {
  const t = document.createElement("template");
  t.innerHTML = `<svg class="decor decor-${name}" viewBox="0 0 50 64" width="58" height="74" aria-hidden="true">${ART[name]}</svg>`;
  return t.content.firstChild;
}

export function bookSpine(book, { fresh, delay = 0, onOpen }) {
  const height = 80 + ([...book.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 22);
  return h(onOpen ? "button" : "span", {
    class: `spine${fresh ? " fresh" : ""}`, "data-color": book.color, type: onOpen ? "button" : null,
    style: `--h:${height}px;--d:${delay}s`, title: book.title,
    "aria-label": onOpen ? `كتاب ${book.title}${book.subjectName ? `، ${book.subjectName}` : ""}` : null,
    onClick: onOpen && (() => onOpen(book)),
  }, h("span", {}, book.title));
}

export function shelves(books, { fresh = new Set(), onOpen, rows = 1 } = {}) {
  let animated = 0;
  const count = Math.max(rows, Math.ceil(books.length / PER_SHELF));
  return Array.from({ length: count }, (_, i) =>
    h("div", { class: "shelf shelf-books" }, books.slice(i * PER_SHELF, (i + 1) * PER_SHELF).map((b) =>
      bookSpine(b, { onOpen, fresh: fresh.has(b.id), delay: fresh.has(b.id) ? Math.min(animated++ * 0.12, 2.4) : 0 }))));
}

/** الغرفة كاملة: جدار وديكور وخزانة برفوف مفتوحة ورف مقفل */
export function libraryRoom(books, look, { fresh, onOpen, maxShelves, owned = [], achievements = [] } = {}) {
  const { wood, wall, decor } = effectiveLook(look, books.length, owned);
  // رف العرض يُشترى بالنقاط ويعرض أوسمة الإنجازات
  const showcase = owned.includes("showcase") && !maxShelves && h("div", { class: "shelf showcase" },
    achievements.length
      ? achievements.filter((a) => ACHIEVEMENTS[a.id]).map((a) => h("span", { class: "medal", title: ACHIEVEMENTS[a.id].text }, ACHIEVEMENTS[a.id].name))
      : h("span", {}, "ستظهر أوسمتك هنا"));
  const { open, remaining } = shelfInfo(books.length);
  let rows = shelves(books, { fresh, onOpen, rows: open });
  if (maxShelves) rows = rows.slice(-maxShelves);
  const pick = (...names) => names.filter((n) => decor.includes(n)).map(art);
  return h("div", { class: "room", "data-wall": wall, "data-wood": wood },
    h("div", { class: "room-top" }, pick("lamp", "clock", "frame", "globe")),
    h("div", { class: "bookcase" }, showcase, rows,
      !maxShelves && h("div", { class: "shelf shelf-locked" }, icon("lock", 18), `الرف التالي يفتح بعد ${remaining} من الكتب`)),
    h("div", { class: `room-floor${decor.includes("rug") ? " has-rug" : ""}` }, pick("chair", "plant")));
}
