// منطق المكتبة: دوال نقية
export const PER_SHELF = 8;

// at = عدد الكتب اللازم لفتح العنصر
export const WOODS = { oak: { name: "بلوط", at: 0 }, walnut: { name: "جوز", at: 5 }, white: { name: "أبيض", at: 10 }, navy: { name: "كحلي", at: 18 } };
export const WALLS = { cream: { name: "كريمي", at: 0 }, sage: { name: "أخضر هادئ", at: 4 }, sky: { name: "سماوي", at: 9 }, night: { name: "ليلي", at: 14 } };
export const DECOR = {
  plant: { name: "نبتة", at: 0 }, lamp: { name: "مصباح", at: 3 }, clock: { name: "ساعة حائط", at: 6 },
  rug: { name: "سجادة", at: 8 }, chair: { name: "كرسي قراءة", at: 12 }, globe: { name: "مجسم أرضي", at: 16 }, frame: { name: "لوحة", at: 22 },
};
export const DEFAULT_LOOK = Object.freeze({ wood: "oak", wall: "cream", decor: ["plant"] });

/** يستبعد أي اختيار غير معروف أو لم يُفتح بعد */
export const isOpen = (kind, map, key, books, owned = []) => Boolean(map[key]) && (books >= map[key].at || owned.includes(`${kind}-${key}`));

/** يفتح العنصر بعدد الكتب أو بشرائه بالنقاط */
export function effectiveLook(look, books, owned = []) {
  return {
    wood: isOpen("wood", WOODS, look?.wood, books, owned) ? look.wood : "oak",
    wall: isOpen("wall", WALLS, look?.wall, books, owned) ? look.wall : "cream",
    decor: (look?.decor ?? DEFAULT_LOOK.decor).filter((key) => isOpen("decor", DECOR, key, books, owned)),
  };
}

/** الرفوف المفتوحة: يبقى دائماً مكان فارغ للكتاب القادم */
export function shelfInfo(books) {
  const open = Math.floor(books / PER_SHELF) + 1;
  return { open, remaining: open * PER_SHELF - books };
}

/** أقرب عنصر لم يُفتح بعد */
export function nextUnlock(books) {
  return [...Object.values(DECOR), ...Object.values(WOODS).map((v) => ({ ...v, name: `خشب ${v.name}` })), ...Object.values(WALLS).map((v) => ({ ...v, name: `جدار ${v.name}` }))]
    .filter((item) => item.at > books).sort((a, b) => a.at - b.at)[0] ?? null;
}

const millis = (t) => t?.toMillis?.() ?? Number(t) ?? 0;
export const byCompletion = (books) => [...books].sort((a, b) => millis(a.completedAt) - millis(b.completedAt) || a.id.localeCompare(b.id));

/** يقارن المهام المكتملة بالكتب ويحدد المطلوب إضافته أو تحديثه أو إزالته */
export function planSync(missions, subjects, books) {
  const names = new Map(subjects.map((s) => [s.id, s]));
  const existing = new Map(books.map((b) => [b.id, b]));
  const set = [];
  const done = new Set();
  for (const m of missions) {
    if (m.status !== "done" || !m.completedAt) continue;
    done.add(m.id);
    const subject = names.get(m.subjectId);
    const data = { title: m.title, subjectId: m.subjectId, subjectName: subject?.name ?? "", color: subject?.color ?? "ink", completedAt: m.completedAt };
    const old = existing.get(m.id);
    const same = old && ["title", "subjectId", "subjectName", "color"].every((k) => old[k] === data[k]) && millis(old.completedAt) === millis(data.completedAt);
    if (!same) set.push({ id: m.id, data, isNew: !old });
  }
  return { set, remove: books.filter((b) => !done.has(b.id)).map((b) => b.id) };
}
