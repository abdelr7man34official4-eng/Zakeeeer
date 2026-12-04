import { h } from "../ui/dom.js";
import { pageHead, field, bindForm } from "../ui/components.js";
import { toast } from "../ui/toast.js";
import { createRoom, joinRoom, watchMyRooms } from "../services/rooms.service.js";
import { checkRoom } from "../services/rooms.service.js";
import { validators } from "../utils/validators.js";
import { errorMessage } from "../utils/errors.js";
import { normalizeCode, isValidCode, formatCode, millisOf } from "../utils/room-logic.js";
import { currentParam, navigate } from "../core/router.js";
import { roomPage } from "./room.js";

export function roomsPage({ state, onCleanup }) {
  const raw = currentParam("code");
  if (raw !== null) return roomPage({ state, onCleanup, code: normalizeCode(raw) });

  const uid = state.user.uid;
  const profile = state.profile;
  const offline = () => { if (!navigator.onLine) throw Object.assign(new Error("offline"), { code: "auth/network-request-failed" }); };

  const name = field({ name: "roomName", label: "اسم الغرفة", maxlength: 40, validate: validators.roomName });
  const duration = field({ name: "duration", label: "مدة الجلسة بالدقائق", type: "number", min: 15, max: 240, step: 1, inputmode: "numeric", value: 60, validate: validators.intRange(15, 240), hint: "من 15 إلى 240 دقيقة." });
  const max = field({ name: "maxMembers", label: "أقصى عدد للمشاركين", type: "number", min: 2, max: 20, step: 1, inputmode: "numeric", value: 5, validate: validators.intRange(2, 20) });
  const createForm = h("form", {}, name.el, duration.el, max.el, h("button", { class: "btn btn-primary btn-block", type: "submit" }, "إنشاء الغرفة"));
  bindForm(createForm, [name, duration, max], async () => {
    offline();
    const code = await createRoom(uid, profile, { name: name.input.value.trim(), durationMinutes: Number(duration.input.value), maxMembers: Number(max.input.value) });
    toast("أُنشئت الغرفة. شارك الكود مع زملائك.");
    navigate(`/rooms?code=${code}`);
  }, (error) => toast(errorMessage(error), "error"));

  const codeField = field({
    name: "joinCode", label: "كود الغرفة", dir: "ltr", maxlength: 9, autocomplete: "off", autocapitalize: "characters", placeholder: "ABCD-EFGH",
    validate: (v) => (isValidCode(normalizeCode(v)) ? "" : "اكتب كود الغرفة: 8 حروف وأرقام."),
  });
  const joinForm = h("form", {}, codeField.el, h("button", { class: "btn btn-primary btn-block", type: "submit" }, "انضمام"));
  bindForm(joinForm, [codeField], async () => {
    offline();
    const code = normalizeCode(codeField.input.value);
    const info = await checkRoom(uid, code);
    if (!info.room) throw Object.assign(new Error("nf"), { code: "room/not-found" });
    if (!info.isMember) await joinRoom(uid, profile, code);
    navigate(`/rooms?code=${code}`);
  }, (error) => toast(errorMessage(error), "error"));

  const mine = h("section", { class: "card" }, h("h2", {}, "غرفي"), h("p", { class: "muted" }, "جارٍ التحميل…"));
  watchMyRooms(uid, (rooms) => {
    const sorted = [...rooms].sort((a, b) => (millisOf(b.createdAt) ?? 0) - (millisOf(a.createdAt) ?? 0));
    mine.replaceChildren(h("h2", {}, "غرفي"), sorted.length
      ? h("ul", { class: "next-list" }, sorted.map((r) => h("li", {}, h("span", {}, h("strong", {}, r.name), h("br"), h("span", { class: "muted small", dir: "ltr" }, formatCode(r.id))),
        h("a", { class: "btn btn-ghost btn-small", href: `#/rooms?code=${r.id}` }, "فتح"))))
      : h("p", { class: "muted" }, "لم تنضم إلى أي غرفة بعد."));
  }, (error) => { console.error(error); mine.replaceChildren(h("h2", {}, "غرفي"), h("p", { class: "notice notice-danger" }, errorMessage(error))); })
    .then((stop) => onCleanup(stop)).catch(() => {});

  return h("div", {}, pageHead("غرف المذاكرة", "ذاكر مع زملائك بمؤقت مشترك."),
    h("div", { class: "split" },
      h("div", { class: "stack" },
        h("section", { class: "card" }, h("h2", {}, "إنشاء غرفة"), createForm),
        h("section", { class: "card" }, h("h2", {}, "الانضمام إلى غرفة"), joinForm)),
      mine));
}
