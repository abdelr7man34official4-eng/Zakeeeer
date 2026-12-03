import { h, fill } from "../ui/dom.js";
import { pageHead, avatar, stat } from "../ui/components.js";
import { confirmDialog } from "../ui/dialog.js";
import { runWrite } from "../ui/write.js";
import { libraryRoom } from "../ui/library-view.js";
import { subline } from "../ui/people.js";
import { watchFriendsData } from "../core/friends-data.js";
import { loadFriendView, removeFriend } from "../services/friends.service.js";
import { byCompletion } from "../utils/library-logic.js";
import { levelInfo, currentStreak, ZERO_SUMMARY } from "../utils/xp-logic.js";
import { formatDuration } from "../utils/timer-logic.js";
import { errorMessage } from "../utils/errors.js";
import { navigate } from "../core/router.js";

/** زيارة مكتبة صديق: للقراءة فقط، وتظهر للأصدقاء المقبولين فقط */
export function friendPage({ state, onCleanup, friendUid }) {
  const uid = state.user.uid;
  let alive = true;
  let loaded = false;
  onCleanup(() => { alive = false; });
  const body = h("div", {}, h("div", { class: "loader", role: "status" }, h("span", { class: "spinner" }), "جارٍ فتح المكتبة…"));
  const back = h("a", { class: "btn btn-ghost", href: "#/friends" }, "العودة إلى الأصدقاء");
  const failView = (title, text) => fill(body, h("section", { class: "card soon" }, h("h2", {}, title), h("p", {}, text), h("p", {}, back)));

  async function open() {
    if (!navigator.onLine) { failView("لا يوجد اتصال", "زيارة المكتبات تحتاج إلى اتصال بالإنترنت."); return; }
    try {
      const view = await loadFriendView(friendUid);
      if (!alive) return;
      if (!view.profile) { failView("الطالب غير موجود", "تعذر العثور على هذا الملف."); return; }
      const summary = view.summary ?? ZERO_SUMMARY;
      const level = levelInfo(summary.xp).level;
      const books = byCompletion(view.books);
      const achievements = view.achievements.map((a) => ({ id: a.id, unlockedAt: a.unlockedAt }));
      fill(body, 
        h("div", { class: "profile-head" }, avatar(view.profile, "avatar-lg"),
          h("div", {}, h("h2", {}, view.profile.displayName), subline(view.profile) && h("p", { class: "muted" }, subline(view.profile)),
            view.profile.bio && h("p", {}, view.profile.bio))),
        h("div", { class: "grid summary durations" },
          stat("المستوى", level), stat("أيام متتالية", currentStreak(summary)), stat("وقت المذاكرة", formatDuration(summary.studySeconds)),
          stat("محاضرات مكتملة", summary.missions), stat("الكتب", books.length)),
        h("section", { class: "stack" }, h("h2", {}, `مكتبة ${view.profile.displayName}`),
          libraryRoom(books, view.look, { owned: summary.owned ?? [], achievements })),
        h("div", { class: "actions" }, back,
          h("button", {
            class: "btn btn-ghost", type: "button",
            onClick: () => confirmDialog("إزالة صديق", `ستُزال ${view.profile.displayName} من أصدقائك.`, "إزالة",
              () => { runWrite(removeFriend(uid, friendUid), "أُزيل من أصدقائك."); navigate("/friends"); }),
          }, "إزالة من أصدقائي")));
    } catch (error) {
      console.error(error);
      if (alive) failView("تعذر فتح المكتبة", error.code === "permission-denied" ? "هذا الطالب ليس في أصدقائك، أو لم تُنشر قواعد Firestore الجديدة." : errorMessage(error));
    }
  }

  // نتأكد من الصداقة أولاً بقائمة أصدقائك الحية
  onCleanup(watchFriendsData(uid, (data) => {
    if (loaded || data.status === "loading") return;
    if (data.status === "error") { loaded = true; failView("تعذر تحميل الأصدقاء", errorMessage(data.error)); return; }
    loaded = true;
    if (!data.friends.some((f) => f.uid === friendUid)) { failView("ليس في أصدقائك", "تظهر المكتبات للأصدقاء المقبولين فقط."); return; }
    open();
  }));

  return h("div", {}, pageHead("مكتبة صديق", "للعرض فقط. لا يظهر لك أي شيء من مهامه أو بريده."), body);
}
