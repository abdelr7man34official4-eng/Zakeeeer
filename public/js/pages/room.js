import { h } from "../ui/dom.js";
import { icon } from "../ui/icons.js";
import { avatar, stat } from "../ui/components.js";
import { confirmDialog } from "../ui/dialog.js";
import { toast } from "../ui/toast.js";
import { checkRoom, joinRoom, leaveRoom, watchRoom, startRoom, endRoom, setMemberStatus, sendMessage } from "../services/rooms.service.js";
import { serverNow, syncClock } from "../services/study.service.js";
import { roomTiming, isValidCode, formatCode, millisOf } from "../utils/room-logic.js";
import { formatClock, formatDuration } from "../utils/timer-logic.js";
import { errorMessage } from "../utils/errors.js";
import { navigate } from "../core/router.js";

const clockFormat = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { hour: "numeric", minute: "2-digit" });
const at = (ms) => clockFormat.format(new Date(ms));
const MEMBER_STATE = { studying: "يذاكر الآن", break: "في استراحة" };
const PHASE_LABEL = { waiting: "بانتظار البدء", running: "الجلسة جارية", finished: "انتهت الجلسة" };

export function roomPage({ state, onCleanup, code }) {
  const uid = state.user.uid;
  const profile = state.profile;
  let alive = true;
  let stopLive = () => {};
  let tickId;
  onCleanup(() => { alive = false; stopLive(); clearInterval(tickId); });

  const body = h("div", { class: "stack" }, h("div", { class: "loader", role: "status" }, h("span", { class: "spinner" }), "جارٍ فتح الغرفة…"));
  const back = h("a", { class: "btn btn-ghost", href: "#/rooms" }, "كل الغرف");
  const failView = (title, text) => body.replaceChildren(h("section", { class: "card soon" }, h("h2", {}, title), h("p", { class: "muted" }, text), back));

  function joinPrompt(room) {
    const full = room.memberCount >= room.maxMembers;
    const ended = room.status === "ended";
    const join = h("button", {
      class: "btn btn-primary", type: "button", disabled: full || ended,
      onClick: async () => {
        join.disabled = true;
        try { await joinRoom(uid, profile, code); if (alive) live(); }
        catch (error) { console.error(error); toast(errorMessage(error), "error"); join.disabled = false; }
      },
    }, "انضم إلى الغرفة");
    body.replaceChildren(h("section", { class: "card soon" }, h("h2", {}, room.name),
      h("p", {}, `المضيف: ${room.ownerName}`),
      h("p", { class: "muted" }, `${room.memberCount} من ${room.maxMembers} مشاركين · مدة الجلسة ${formatDuration(room.durationMinutes * 60)}`),
      ended && h("p", { class: "notice" }, "انتهت جلسة هذه الغرفة."), full && !ended && h("p", { class: "notice" }, "الغرفة ممتلئة."),
      h("div", { class: "actions center" }, join, back)));
  }

  function live() {
    let room = null;
    let members = [];
    let messages = [];
    let timerSig = "";
    let membersSig = "";
    let shownPhase = null;
    let endTried = false;
    let firstChat = true;
    let busy = false;
    let clock = null;

    const head = h("div", { class: "room-head" });
    const timerBox = h("section", { class: "card focus" });
    const summaryBox = h("section", { class: "card", hidden: true });
    const membersBox = h("section", { class: "card" });
    const chatList = h("div", { class: "chat-list", role: "log", "aria-live": "polite" });
    const input = h("input", { type: "text", maxlength: 300, placeholder: "اكتب رسالة…", "aria-label": "رسالة", autocomplete: "off" });
    const sendButton = h("button", { class: "btn btn-primary", type: "submit" }, "إرسال");
    const chatNote = h("p", { class: "muted small", hidden: true }, "انتهت الجلسة، فأُغلقت المحادثة.");
    const form = h("form", { class: "chat-form" }, input, sendButton);

    const me = () => members.find((m) => m.id === uid);
    const owner = () => room?.ownerId === uid;

    async function act(action) {
      if (busy) return;
      if (!navigator.onLine) { toast("تحتاج إلى اتصال بالإنترنت.", "error"); return; }
      busy = true;
      try { await action(); }
      catch (error) { console.error(error); toast(errorMessage(error), "error"); }
      finally { busy = false; }
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text || sendButton.disabled) return;
      if (!navigator.onLine) { toast("تحتاج إلى اتصال بالإنترنت.", "error"); return; }
      sendButton.disabled = true;
      try { await sendMessage(uid, code, me()?.displayName ?? profile.displayName, text); input.value = ""; }
      catch (error) { console.error(error); toast(errorMessage(error), "error"); }
      finally { sendButton.disabled = room?.status === "ended"; input.focus(); }
    });

    const copy = async () => {
      try { await navigator.clipboard.writeText(code); toast("نُسخ الكود. شاركه مع زملائك."); }
      catch { toast(`الكود: ${code}`); }
    };

    function drawHead(t) {
      head.replaceChildren(h("h1", {}, room.name), h("span", { class: "badge" }, PHASE_LABEL[t.phase]),
        h("span", { class: "code-chip" }, formatCode(code), h("button", { class: "btn-link", type: "button", onClick: copy }, "نسخ")));
    }

    function drawTimer(t) {
      const mine = me();
      const sig = [t.phase, mine?.status, owner()].join();
      shownPhase = t.phase;
      if (sig !== timerSig) {
        timerSig = sig;
        clock = null;
        const end = () => confirmDialog("إنهاء الجلسة", "ستنتهي الجلسة للجميع الآن.", "إنهاء للجميع", () => act(() => endRoom(code)));
        if (t.phase === "waiting") {
          timerBox.replaceChildren(icon("timer", 48), h("h2", {}, "بانتظار بدء الجلسة"),
            h("p", { class: "muted" }, `مدة الجلسة: ${formatDuration(room.durationMinutes * 60)}`),
            owner()
              ? h("div", { class: "actions center" },
                h("button", { class: "btn btn-primary", type: "button", onClick: () => act(() => startRoom(code)) }, "ابدأ الجلسة"),
                h("button", { class: "btn btn-ghost", type: "button", onClick: () => confirmDialog("إغلاق الغرفة", "ستُغلق الغرفة قبل أن تبدأ.", "إغلاق", () => act(() => endRoom(code))) }, "إغلاق الغرفة"))
              : h("p", {}, "سيبدأ المضيف الجلسة، ويبدأ العدّ لجميع المشاركين معاً."));
        } else if (t.phase === "running") {
          const time = h("div", { class: "clock", role: "timer", dir: "ltr" });
          const bar = h("progress", { max: 100, value: 0, "aria-label": "تقدم الجلسة" });
          clock = { time, bar };
          const onBreak = mine?.status === "break";
          timerBox.replaceChildren(
            h("span", { class: `badge${onBreak ? " state-break" : ""}` }, onBreak ? "أنت في استراحة" : "أنت تذاكر"),
            h("h2", {}, "الوقت المتبقي"), time, bar,
            h("p", { class: "muted" }, `بدأت ${at(t.start)} · تنتهي ${at(t.end)}`),
            h("div", { class: "actions center" },
              h("button", { class: "btn btn-primary", type: "button", onClick: () => act(() => setMemberStatus(uid, code, onBreak ? "studying" : "break")) }, onBreak ? "عدت للمذاكرة" : "خذ استراحة"),
              owner() && h("button", { class: "btn btn-ghost", type: "button", onClick: end }, "إنهاء الجلسة للجميع")));
        } else {
          timerBox.replaceChildren(icon("timer", 48), h("h2", {}, "انتهت الجلسة"), h("p", { class: "muted" }, "ملخص الإنجاز في البطاقة التالية."));
        }
      }
      tickClock(t);
    }

    function tickClock(t) {
      if (clock) { clock.time.textContent = formatClock(t.remaining); clock.bar.value = Math.round(t.ratio * 100); }
      // انتهى الوقت: يغلق أي مشارك الغرفة، والقواعد تتحقق من الوقت فعلاً
      if (t.phase === "finished" && room.status !== "ended" && !endTried) {
        endTried = true;
        endRoom(code).catch(() => {});
      }
    }

    function drawSummary(t) {
      summaryBox.hidden = t.phase !== "finished";
      if (summaryBox.hidden) return;
      summaryBox.replaceChildren(h("h2", {}, "ملخص الجلسة"),
        ...(t.start == null
          ? [h("p", { class: "muted" }, "أُغلقت الغرفة قبل بدء الجلسة.")]
          : [h("div", { class: "grid summary durations" }, stat("مدة الجلسة", formatDuration(t.ran)), stat("المشاركون", members.length),
            stat("الوقت", `${at(t.start)} - ${at(t.end)}`)),
          h("ul", { class: "next-list" }, members.map((m) => h("li", {}, h("span", {}, m.displayName), h("span", { class: "muted" }, "حضر الجلسة")))),
          h("p", { class: "muted small" }, "يظهر هنا من بقي في الغرفة حتى النهاية.")]));
    }

    function drawMembers(t) {
      const sig = JSON.stringify([members.map((m) => [m.id, m.displayName, m.avatar, m.status]), t.phase, owner(), room.maxMembers]);
      if (sig === membersSig) return;
      membersSig = sig;
      const sorted = [...members].sort((a, b) => (b.id === room.ownerId) - (a.id === room.ownerId) || (millisOf(a.joinedAt) ?? 0) - (millisOf(b.joinedAt) ?? 0));
      const label = (m) => (t.phase === "waiting" ? "في الانتظار" : t.phase === "running" ? MEMBER_STATE[m.status] : "حضر الجلسة");
      const leave = owner()
        ? t.phase === "finished" && h("button", { class: "btn btn-ghost", type: "button", onClick: () => act(async () => { await leaveRoom(uid, code); navigate("/rooms"); }) }, "إزالة من غرفي")
        : h("button", {
          class: "btn btn-ghost", type: "button",
          onClick: () => confirmDialog("مغادرة الغرفة", "ستخرج من الغرفة ولن تظهر في ملخصها.", "مغادرة", () => act(async () => { await leaveRoom(uid, code); navigate("/rooms"); })),
        }, "مغادرة الغرفة");
      membersBox.replaceChildren(h("h2", {}, `المشاركون (${members.length} من ${room.maxMembers})`),
        h("div", {}, sorted.map((m) => h("div", { class: "member" }, avatar(m),
          h("div", {}, h("strong", {}, m.displayName), m.id === room.ownerId && h("span", { class: "badge" }, "المضيف"), m.id === uid && h("span", { class: "muted" }, " (أنت)"),
            h("br"), h("span", { class: "muted small" }, label(m)))))),
        ...(leave ? [h("div", { class: "actions", style: "margin-top:1rem" }, leave)] : []));
    }

    function drawChat() {
      const near = chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 60;
      const sorted = [...messages].sort((a, b) => (millisOf(a.createdAt) ?? 0) - (millisOf(b.createdAt) ?? 0));
      chatList.replaceChildren(...(sorted.length ? sorted.map((m) => h("div", { class: `msg${m.uid === uid ? " mine" : ""}` },
        h("strong", {}, m.name), " ", h("span", { class: "muted small" }, millisOf(m.createdAt) ? at(millisOf(m.createdAt)) : ""), h("p", {}, m.text)))
        : [h("p", { class: "muted" }, "لا توجد رسائل بعد. ابدأ المحادثة!")]));
      if (near || firstChat) chatList.scrollTop = chatList.scrollHeight;
      firstChat = false;
      const open = room?.status !== "ended";
      input.disabled = !open;
      sendButton.disabled = !open;
      chatNote.hidden = open;
    }

    function draw() {
      if (!room) return;
      const t = roomTiming(room, serverNow());
      drawHead(t); drawTimer(t); drawSummary(t); drawMembers(t); drawChat();
    }

    const fatal = (error) => { console.error(error); if (alive) failView("تعذر تحديث الغرفة", errorMessage(error)); };

    body.replaceChildren(head, h("div", { class: "room-grid" },
      h("div", { class: "stack" }, timerBox, summaryBox),
      h("div", { class: "stack" }, membersBox, h("section", { class: "card" }, h("h2", {}, "المحادثة"), chatList, form, chatNote))));

    watchRoom(code, {
      onRoom: (data) => { if (!data) { fatal({ code: "room/not-found" }); return; } room = data; draw(); },
      onMembers: (list) => { members = list; draw(); },
      onMessages: (list) => { messages = list; if (room) drawChat(); },
      onError: fatal,
    }).then((stop) => { if (alive) stopLive = stop; else stop(); }).catch(fatal);

    tickId = setInterval(() => {
      if (!room) return;
      const t = roomTiming(room, serverNow());
      if (t.phase !== shownPhase) draw(); else tickClock(t);
    }, 500);
  }

  (async () => {
    if (!isValidCode(code)) { failView("كود غير صحيح", "كود الغرفة 8 حروف وأرقام."); return; }
    if (!navigator.onLine) { failView("لا يوجد اتصال", "الغرف تحتاج إلى اتصال بالإنترنت."); return; }
    try {
      await syncClock(uid).catch(() => {});
      const info = await checkRoom(uid, code);
      if (!alive) return;
      if (!info.room) failView("الغرفة غير موجودة", "تأكد من الكود.");
      else if (info.isMember) live();
      else joinPrompt(info.room);
    } catch (error) { console.error(error); if (alive) failView("تعذر فتح الغرفة", errorMessage(error)); }
  })();

  return h("div", {}, body);
}
