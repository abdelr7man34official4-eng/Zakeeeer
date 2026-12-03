import { h, fill } from "../ui/dom.js";
import { pageHead, field, bindForm } from "../ui/components.js";
import { personRow } from "../ui/people.js";
import { confirmDialog } from "../ui/dialog.js";
import { runWrite } from "../ui/write.js";
import { toast } from "../ui/toast.js";
import { watchFriendsData, retryFriendsData } from "../core/friends-data.js";
import { loadProfiles, searchProfiles, sendRequest, acceptRequest, deleteRequest, removeFriend } from "../services/friends.service.js";
import { normalizeSearch, validSearch, MAX_FRIENDS } from "../utils/social-logic.js";
import { errorMessage } from "../utils/errors.js";
import { currentParam } from "../core/router.js";
import { friendPage } from "./friend.js";

export function friendsPage({ state, onCleanup }) {
  const target = currentParam("u");
  if (target !== null) return friendPage({ state, onCleanup, friendUid: target });

  const uid = state.user.uid;
  let alive = true;
  let data = null;
  let results = null; // نتائج البحث الأخيرة
  const profiles = new Map();
  onCleanup(() => { alive = false; });

  const fail = (error) => toast(errorMessage(error), "error");
  const guard = (fn) => () => { if (!navigator.onLine) { toast("هذه العملية تحتاج إلى اتصال بالإنترنت.", "error"); return; } fn(); };

  const friendsBox = h("section", { class: "card" });
  const requestsBox = h("section", { class: "card" });
  const resultsBox = h("div", {});

  const isFriend = (id) => data.friends.some((f) => f.uid === id);
  const outgoing = (id) => data.outgoing.find((r) => r.uid === id);
  const incoming = (id) => data.incoming.find((r) => r.uid === id);

  function add(id) {
    if (data.friends.length >= MAX_FRIENDS) { fail({ code: "friend/limit" }); return; }
    runWrite(sendRequest(uid, id), "أُرسل طلب الصداقة.");
  }
  const accept = (id) => {
    if (data.friends.length >= MAX_FRIENDS) { fail({ code: "friend/limit" }); return; }
    runWrite(acceptRequest(uid, id), "أصبحتما صديقين.");
  };

  function actionsFor(id) {
    if (isFriend(id)) return [h("a", { class: "btn btn-ghost btn-small", href: `#/friends?u=${encodeURIComponent(id)}` }, "زيارة المكتبة")];
    if (incoming(id)) return [h("button", { class: "btn btn-primary btn-small", type: "button", onClick: guard(() => accept(id)) }, "قبول الطلب")];
    if (outgoing(id)) return [h("span", { class: "badge" }, "أُرسل الطلب")];
    return [h("button", { class: "btn btn-primary btn-small", type: "button", onClick: guard(() => add(id)) }, "إضافة صديق")];
  }

  function drawResults() {
    if (!results) { fill(resultsBox); return; }
    fill(resultsBox, results.length
      ? h("ul", { class: "next-list people" }, results.map((p) => personRow(p, ...actionsFor(p.id))))
      : h("p", { class: "muted" }, "لا يوجد طالب بهذا الاسم. جرّب بداية الاسم كما كُتب في ملفه."));
  }

  function draw() {
    if (!data) return;
    drawResults();
    const sorted = [...data.friends].sort((a, b) => (profiles.get(a.uid)?.displayName ?? "").localeCompare(profiles.get(b.uid)?.displayName ?? "", "ar"));
    fill(friendsBox, h("h2", {}, `أصدقائي (${data.friends.length})`),
      sorted.length
        ? h("ul", { class: "next-list people" }, sorted.map((f) => personRow(profiles.get(f.uid),
          h("a", { class: "btn btn-ghost btn-small", href: `#/friends?u=${encodeURIComponent(f.uid)}` }, "زيارة المكتبة"),
          h("button", {
            class: "btn btn-ghost btn-small", type: "button",
            onClick: () => confirmDialog("إزالة صديق", `ستُزال ${profiles.get(f.uid)?.displayName ?? "هذا الطالب"} من أصدقائك، ولن يرى أي منكما مكتبة الآخر.`, "إزالة",
              guard(() => runWrite(removeFriend(uid, f.uid), "أُزيل من أصدقائك."))),
          }, "إزالة"))))
        : h("p", { class: "muted" }, "لا أصدقاء بعد. ابحث عن زملائك بالاسم وأرسل لهم طلباً."));

    const pending = data.incoming.length + data.outgoing.length;
    fill(requestsBox, h("h2", {}, "الطلبات"),
      !pending && h("p", { class: "muted" }, "لا توجد طلبات معلقة."),
      data.incoming.length ? h("h3", {}, `واردة (${data.incoming.length})`) : null,
      data.incoming.length ? h("ul", { class: "next-list people" }, data.incoming.map((r) => personRow(profiles.get(r.uid),
        h("button", { class: "btn btn-primary btn-small", type: "button", onClick: guard(() => accept(r.uid)) }, "قبول"),
        h("button", { class: "btn btn-ghost btn-small", type: "button", onClick: guard(() => runWrite(deleteRequest(r.id), "رُفض الطلب.")) }, "رفض")))) : null,
      data.outgoing.length ? h("h3", {}, `أرسلتها (${data.outgoing.length})`) : null,
      data.outgoing.length ? h("ul", { class: "next-list people" }, data.outgoing.map((r) => personRow(profiles.get(r.uid),
        h("button", { class: "btn btn-ghost btn-small", type: "button", onClick: guard(() => runWrite(deleteRequest(r.id), "أُلغي الطلب.")) }, "إلغاء")))) : null);
  }

  // نحمل ملفات من لا نعرف اسمه بعد، ثم نرسم
  async function sync() {
    const missing = [...data.friends, ...data.incoming, ...data.outgoing].map((x) => x.uid).filter((id) => !profiles.has(id));
    if (missing.length) {
      try { (await loadProfiles(missing)).forEach((p, id) => profiles.set(id, p)); }
      catch (error) { console.error(error); }
      if (!alive) return;
    }
    draw();
  }

  const query = field({ name: "search", label: "ابحث عن زميل بالاسم", maxlength: 40, autocomplete: "off", placeholder: "ابدأ بكتابة الاسم…", validate: (v) => (validSearch(normalizeSearch(v)) ? "" : "اكتب حرفين على الأقل من بداية الاسم.") });
  const form = h("form", {}, query.el, h("button", { class: "btn btn-primary btn-block", type: "submit" }, "بحث"));
  bindForm(form, [query], async () => {
    if (!navigator.onLine) throw Object.assign(new Error("offline"), { code: "auth/network-request-failed" });
    const found = await searchProfiles(normalizeSearch(query.input.value), uid);
    found.forEach((p) => profiles.set(p.id, p));
    results = found;
    draw();
  }, fail);

  const status = h("div", { class: "loader", role: "status" }, h("span", { class: "spinner" }), "جارٍ تحميل أصدقائك…");
  const content = h("div", { class: "split" },
    h("div", { class: "stack" }, h("section", { class: "card" }, h("h2", {}, "إضافة صديق"), form, resultsBox), requestsBox),
    friendsBox);
  const body = h("div", {}, status);

  onCleanup(watchFriendsData(uid, (next) => {
    if (next.status === "loading") return;
    if (next.status === "error") {
      fill(body, h("section", { class: "card soon" }, h("h2", {}, "تعذر تحميل الأصدقاء"), h("p", {}, errorMessage(next.error)),
        h("button", { class: "btn btn-primary", type: "button", onClick: () => retryFriendsData(uid) }, "إعادة المحاولة")));
      return;
    }
    data = next;
    if (!body.contains(content)) fill(body, content);
    sync();
  }));

  return h("div", {}, pageHead("الأصدقاء", "أضف زملاءك لتزوروا مكتبات بعض وتتنافسوا في ترتيب الأسبوع."), body);
}
