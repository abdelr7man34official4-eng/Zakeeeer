import { h } from "../ui/dom.js";
import { openDialog, confirmDialog } from "../ui/dialog.js";
import { toast } from "../ui/toast.js";
import { buyItem } from "../services/progress.service.js";
import { PRICES } from "../utils/xp-logic.js";
import { WOODS, WALLS, DECOR, isOpen } from "../utils/library-logic.js";
import { errorMessage } from "../utils/errors.js";

const ITEMS = [
  { id: "showcase", name: "رف عرض الإنجازات" },
  ...[["decor", DECOR, ""], ["wood", WOODS, "خشب "], ["wall", WALLS, "جدار "]].flatMap(([kind, map, prefix]) =>
    Object.entries(map).filter(([, v]) => v.at > 0).map(([key, v]) => ({ id: `${kind}-${key}`, name: prefix + v.name, kind, map, key }))),
];

export function shopDialog(uid, getBooks, subscribeProgress) {
  let unsubscribe = () => {};
  openDialog("متجر المكتبة", () => {
    const box = h("div", {});
    let signature = "";
    unsubscribe = subscribeProgress(({ summary }) => {
      if (!summary) return;
      const key = JSON.stringify([summary.xp, summary.spent, summary.owned]);
      if (key === signature) return;
      signature = key;
      const balance = summary.xp - summary.spent;
      box.replaceChildren(
        h("p", { class: "notice" }, `رصيدك: ${balance} نقطة`),
        h("ul", { class: "next-list" }, ITEMS.map((item) => {
          const bought = summary.owned.includes(item.id);
          const free = item.kind && isOpen(item.kind, item.map, item.key, getBooks());
          const price = PRICES[item.id];
          const buy = h("button", {
            class: "btn btn-ghost btn-small", type: "button", disabled: balance < price,
            onClick: () => confirmDialog("تأكيد الشراء", `شراء «${item.name}» مقابل ${price} نقطة؟ لا يمكن التراجع.`, "شراء", async () => {
              buy.disabled = true;
              try { await buyItem(uid, item.id); toast("تم الشراء. فعّله من «تخصيص المكتبة»."); }
              catch (error) { console.error(error); toast(errorMessage(error), "error"); buy.disabled = false; }
            }),
          }, `${price} نقطة`);
          return h("li", { "data-item": item.id }, h("span", {}, item.name),
            bought ? h("span", { class: "badge" }, "تملكه") : free ? h("span", { class: "badge" }, "مفتوح بكتبك") : buy);
        })));
    });
    return box;
  }, () => unsubscribe());
}
