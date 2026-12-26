// المخطط: صفحة «اليوم» (الغلاف، العادات، الماء، المزاج، أهم 3 مهام، جدول اليوم، النوم، المكتبة)
import { h } from "../ui/dom.js";
import { toast } from "../ui/toast.js";
import { currentParam } from "../core/router.js";
import { plannerPage, promptDialog } from "../ui/planner/kit.js";
import { sceneSvg, glassSvg, dialSvg } from "../ui/planner/art.js";
import {
  PLANNER_YEAR, isKey, clampToYear, addDays, formatDay, sceneFor, greeting, orderedHabits, habitGoal, habitStep,
  habitValue, habitDone, streak, topList, dayXp, totalXp, levelOf, XP_HABIT, MOODS, waterGoal, listOf, bookProgress, keyInYear,
} from "../utils/planner-logic.js";

const MAX_TOP = 3;

export const plannerTodayPage = (props) => plannerPage(props, "/planner", today);

function today({ doc, save, name, today: realToday }) {
  const asked = currentParam("d");
  const key = clampToYear(isKey(asked) ? asked : realToday);
  const day = doc.days?.[key] ?? {};
  const habits = doc.habits ?? {};
  const isToday = key === realToday;
  const set = (field, value) => save([{ path: ["days", key, ...[].concat(field)], value }]);
  const clear = (field) => save([{ path: ["days", key, ...[].concat(field)], remove: true }]);
  const hour = new Date().getHours();
  const scene = isToday ? sceneFor(hour) : "day";
  const xp = totalXp(doc.days, habits);
  const list = orderedHabits(habits);
  const doneCount = list.filter((x) => habitDone(x, day, x.id)).length;
  const bestStreak = Math.max(0, ...list.map((x) => streak(x, x.id, doc.days, realToday)));

  const hero = h("header", { class: "pl-hero" }, sceneSvg(scene),
    h("div", { class: "pl-hero-text" },
      h("h1", {}, `${isToday ? greeting(hour) : "يوم"}${name ? "، " + name.split(" ")[0] : ""}`),
      h("p", {}, `${formatDay(key)} ${PLANNER_YEAR}${list.length ? ` · ${doneCount} من ${list.length} عادات` : ""}`)),
    h("div", { class: "pl-chips", "aria-label": "تقدمك" },
      h("span", { class: "pl-chip" }, `🔥 ${bestStreak} يوم`),
      h("span", { class: "pl-chip" }, `⭐ مستوى ${levelOf(xp)}`),
      h("span", { class: "pl-chip" }, `${dayXp(day, habits)} نقطة اليوم`)));

  const prev = addDays(key, -1), next = addDays(key, 1);
  const nav = h("div", { class: "pl-daynav" },
    keyInYear(prev) ? h("a", { class: "btn btn-ghost", href: `#/planner?d=${prev}`, "aria-label": "اليوم السابق" }, "‹") : h("span", { class: "pl-daynav-gap" }),
    h("strong", {}, isToday ? "اليوم" : formatDay(key)),
    keyInYear(next) ? h("a", { class: "btn btn-ghost", href: `#/planner?d=${next}`, "aria-label": "اليوم التالي" }, "›") : h("span", { class: "pl-daynav-gap" }),
    !isToday && h("a", { class: "btn btn-ghost", href: "#/planner" }, "ارجع لليوم"));

  // الترتيب: العادات بعرض الصفحة، ثم عمود «ما أفعله» (أهم ٣، الجدول، القراءة) وبجانبه عمود «حالتي» (الماء، المزاج، النوم)
  // على الهاتف يصير عموداً واحداً بنفس تسلسل الأرقام data-o
  return [hero, nav, h("div", { class: "pl-layout" },
    habitsCard(),
    h("div", { class: "pl-col" }, topCard(), scheduleCard(), libraryCard()),
    h("div", { class: "pl-col" }, waterCard(), moodCard(), sleepCard()))];

  // ---------- العادات ----------
  function habitsCard() {
    const tiles = list.map((x) => {
      const value = habitValue(day, x.id), goal = habitGoal(x), done = habitDone(x, day, x.id), count = x.kind === "count";
      const run = streak(x, x.id, doc.days, realToday);
      const press = () => {
        if (count) {
          const nextValue = value + habitStep(x);
          set(["habits", x.id], nextValue);
          if (nextValue >= goal && value < goal) toast(`+${XP_HABIT} نقاط ✨ خلّصت «${x.name}»`);
        } else if (done) clear(["habits", x.id]);
        else { set(["habits", x.id], 1); toast(`+${XP_HABIT} نقاط ✨ خلّصت «${x.name}»`); }
      };
      return h("div", { class: `pl-tile t-${x.color || "sand"}${done ? " is-done" : ""}` },
        h("button", { class: "pl-tile-main", type: "button", "aria-pressed": count ? null : String(done), onClick: press, "aria-label": `${x.name}${count ? `: ${value} من ${goal}` : done ? ": تمت" : ""}` },
          h("span", { class: "pl-emoji", "aria-hidden": "true" }, done ? "✓" : x.emoji || "•"),
          h("span", { class: "pl-tile-name" }, x.name),
          h("span", { class: "pl-tile-sub" }, count ? `${value} / ${goal}` : done ? "تمت" : "لسه"),
          count && h("span", { class: "pl-tile-bar", "aria-hidden": "true" }, h("i", { style: `width:${Math.min(100, (value / goal) * 100)}%` }))),
        run > 0 && h("span", { class: "pl-streak", title: "أيام متتالية" }, `🔥${run}`),
        count && value > 0 && h("button", { class: "pl-minus", type: "button", "aria-label": `تقليل ${x.name}`, onClick: () => { const n = value - habitStep(x); if (n > 0) set(["habits", x.id], n); else clear(["habits", x.id]); } }, "−"));
    });
    return h("section", { class: "pl-card pl-wide", "data-o": "1" },
      h("div", { class: "pl-card-head" }, h("h2", {}, "العادات"), h("a", { class: "btn-link", href: "#/planner/habits" }, list.length ? "إدارة" : "أضف عاداتك")),
      list.length ? h("div", { class: "pl-tiles" }, tiles)
        : h("p", { class: "pl-empty" }, "مفيش عادات لسه. أضف عادة أو اثنتين وهتظهر هنا كل يوم.", h("a", { class: "btn btn-primary", href: "#/planner/habits" }, "ابدأ بإضافة عادة")));
  }

  // ---------- الماء ----------
  function waterCard() {
    const goal = waterGoal(doc), n = Number(day.water) || 0;
    return h("section", { class: "pl-card pl-water", "data-o": "4" },
      h("div", { class: "pl-card-head" }, h("h2", {}, "ماء"), h("span", { class: "muted" }, `${n} من ${goal} أكواب`)),
      glassSvg(n / goal),
      h("div", { class: "actions center" },
        h("button", { class: "btn btn-primary", type: "button", onClick: () => { set("water", n + 1); if (n + 1 === goal) toast(`+${XP_HABIT} نقاط ✨ خلّصت ماء اليوم`); } }, "اشرب كوب"),
        n > 0 && h("button", { class: "btn btn-ghost", type: "button", "aria-label": "تقليل كوب", onClick: () => (n > 1 ? set("water", n - 1) : clear("water")) }, "−")),
      h("button", { class: "btn-link", type: "button", onClick: () => promptDialog("هدف الماء", [{ name: "goal", label: "عدد الأكواب في اليوم", type: "number", value: goal, min: 1, max: 30, required: true }], "حفظ",
        ({ goal: g }) => save([{ path: ["settings", "water"], value: Math.min(30, Math.max(1, Math.round(g))) }])) }, "تغيير الهدف"));
  }

  // ---------- المزاج ----------
  function moodCard() {
    return h("section", { class: "pl-card", "data-o": "5" },
      h("div", { class: "pl-card-head" }, h("h2", {}, "حاسس بإيه؟"), day.mood && h("span", { class: "muted" }, MOODS[day.mood - 1][1])),
      h("div", { class: "pl-moods", role: "group", "aria-label": "مزاج اليوم" }, MOODS.map(([emoji, label], i) =>
        h("button", { class: "pl-mood", type: "button", "aria-pressed": String(day.mood === i + 1), "aria-label": label, onClick: () => (day.mood === i + 1 ? clear("mood") : set("mood", i + 1)) }, emoji))));
  }

  // ---------- أهم 3 ----------
  function topCard() {
    const items = topList(day);
    const firstOpen = items.find((t) => !t.d)?.id;
    const input = h("input", { class: "pl-input", type: "text", maxlength: "80", placeholder: "اكتب أهم مهمة النهارده…", "aria-label": "مهمة جديدة", "data-keep": "top", autocomplete: "off" });
    const form = h("form", { class: "pl-add", novalidate: true }, input, h("button", { class: "btn btn-ghost", type: "submit" }, "أضف"));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const t = input.value.trim().replace(/\s+/g, " ");
      if (!t) return;
      const id = Math.random().toString(36).slice(2, 10);
      set(["top", id], { t, d: false, o: Date.now() });
    });
    return h("section", { class: "pl-card", "data-o": "2" },
      h("div", { class: "pl-card-head" }, h("h2", {}, "أهم ٣ النهارده"), h("span", { class: "muted" }, items.length ? `${items.filter((t) => t.d).length} خلصت` : "")),
      h("ul", { class: "pl-top" }, items.map((t) =>
        h("li", { class: `${t.d ? "is-done" : ""}${t.id === firstOpen ? " is-first" : ""}` },
          h("button", { class: "pl-check", type: "button", role: "checkbox", "aria-checked": String(Boolean(t.d)), "aria-label": t.t, onClick: () => { set(["top", t.id, "d"], !t.d); if (!t.d) toast("+5 نقاط ✨"); } }, t.d ? "✓" : ""),
          h("span", {}, t.t),
          h("button", { class: "pl-x", type: "button", "aria-label": `حذف ${t.t}`, onClick: () => clear(["top", t.id]) }, "×")))),
      items.length < MAX_TOP ? form : h("p", { class: "muted small" }, "تلات مهام كفاية. خلّصهم الأول."));
  }

  // ---------- جدول اليوم ----------
  function scheduleCard() {
    const events = listOf(day.events).sort((a, b) => String(a.time).localeCompare(String(b.time)));
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const add = () => promptDialog("موعد جديد", [
      { name: "time", label: "الساعة", type: "time", value: "09:00", required: true },
      { name: "t", label: "الموعد", required: true, max: 60, placeholder: "مثلاً: محاضرة فارماكولوجي" },
    ], "أضف", ({ time, t }) => set(["events", Math.random().toString(36).slice(2, 10)], { time, t, d: false, o: Date.now() }));
    return h("section", { class: "pl-card pl-sched", "data-o": "3" },
      h("div", { class: "pl-card-head" }, h("h2", {}, "جدول اليوم"), h("button", { class: "btn-link", type: "button", onClick: add }, "+ موعد")),
      isToday && h("div", { class: "pl-daybar", "aria-hidden": "true" }, h("i", { style: `inset-inline-start:${(nowMin / 1440) * 100}%` }, "☀")),
      events.length ? h("ul", { class: "pl-events" }, events.map((e) => {
        const [hh, mm] = String(e.time).split(":").map(Number);
        const passed = isToday && hh * 60 + mm < nowMin;
        return h("li", { class: `${e.d ? "is-done" : ""}${passed && !e.d ? " is-passed" : ""}` },
          h("time", {}, e.time), h("button", { class: "pl-ev", type: "button", "aria-pressed": String(Boolean(e.d)), onClick: () => set(["events", e.id, "d"], !e.d) }, e.t),
          h("button", { class: "pl-x", type: "button", "aria-label": `حذف ${e.t}`, onClick: () => clear(["events", e.id]) }, "×"));
      })) : h("p", { class: "pl-empty small" }, "اليوم فاضي. أضف محاضرة أو موعد."));
  }

  // ---------- النوم ----------
  function sleepCard() {
    const hrs = Number(day.sleep) || 0;
    const step = (d) => { const n = Math.max(0, Math.min(14, hrs + d)); n ? set("sleep", n) : clear("sleep"); };
    return h("section", { class: "pl-card pl-sleep", "data-o": "6" },
      h("div", { class: "pl-card-head" }, h("h2", {}, "نوم الليلة اللي فاتت")),
      dialSvg(hrs, 8),
      h("div", { class: "actions center" },
        h("button", { class: "btn btn-ghost", type: "button", "aria-label": "نص ساعة أقل", onClick: () => step(-0.5) }, "−"),
        h("button", { class: "btn btn-ghost", type: "button", "aria-label": "نص ساعة أكتر", onClick: () => step(0.5) }, "+")));
  }

  // ---------- المكتبة ----------
  function libraryCard() {
    const reading = listOf(doc.books).filter((b) => (b.read || 0) < (b.pages || 1)).slice(0, 4);
    return h("section", { class: "pl-card pl-shelf", "data-o": "7" },
      h("div", { class: "pl-card-head" }, h("h2", {}, "بقرأ إيه"), h("a", { class: "btn-link", href: "#/planner/goals" }, "كل الكتب")),
      reading.length ? h("div", { class: "pl-books" }, reading.map((b, i) =>
        h("div", { class: "pl-book" }, h("span", { class: "pl-spine", style: `--c:${["#2f5d8a", "#b5574a", "#d9a441", "#4f8f6e"][i % 4]}` }, b.title.slice(0, 14)),
          h("span", { class: "pl-book-meta" }, `${Math.round(bookProgress(b) * 100)}٪`))))
        : h("p", { class: "pl-empty small" }, "ضيف كتاب تقرأه وهيظهر هنا على الرف."),
      h("div", { class: "pl-plank", "aria-hidden": "true" }));
  }
}
