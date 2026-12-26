import { h } from "../ui/dom.js";
import { plannerPage } from "../ui/planner/kit.js";
import { treeSvg } from "../ui/planner/art.js";
import { PLANNER_YEAR, AR_MONTHS, monthPoints, treeStage, TREE_STEPS } from "../utils/planner-logic.js";

const STAGE_NAMES = ["بذرة", "برعم", "شتلة", "شجرة صغيرة", "شجرة كبيرة", "شجرة مزهرة"];

export const plannerForestPage = (props) => plannerPage(props, "/planner/forest", ({ doc, today }) => {
  const month = today.startsWith(`${PLANNER_YEAR}-`) ? Number(today.slice(5, 7)) - 1 : -1;
  const trees = AR_MONTHS.map((name, m) => {
    const points = monthPoints(doc.days, doc.habits, PLANNER_YEAR, m), stage = treeStage(points);
    return { name, m, points, stage };
  });
  const bloomed = trees.filter((t) => t.stage === 5).length;
  return [
    h("div", { class: "pl-card-head" }, h("h2", {}, "حديقة 2027"), h("span", { class: "muted" }, `${bloomed} من 12 أشجار أزهرت`)),
    h("p", { class: "muted" }, `كل شهر له شجرة. كل عادة تخلّصها بتدّيها ١٠ نقاط، وكل مهمة من أهم ٣ بـ ٥، وتسجيل المزاج بـ ٥. الشجرة بتزهر عند ${TREE_STEPS.at(-1)} نقطة في الشهر.`),
    h("div", { class: "pl-forest" }, trees.map((t) =>
      h("figure", { class: `pl-treecard${t.m === month ? " is-now" : ""}` }, treeSvg(t.stage),
        h("figcaption", {}, h("strong", {}, t.name), h("span", { class: "muted small" }, `${STAGE_NAMES[t.stage]} · ${t.points} نقطة`))))),
  ];
});
