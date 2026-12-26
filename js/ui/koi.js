// لافتة بركة الكوي: سمك يسبح ويلحق مؤشرك (أو إصبعك)، فوقها التحية.
import { h } from "./dom.js";
import { mountPond } from "./pond.js";

export function koiBanner(title, sub, onCleanup) {
  const reduced = document.documentElement.dataset.motion === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = h("canvas", { class: "koi-canvas", role: "img", "aria-label": "بركة كوي: الأسماك تتبع مؤشرك أو إصبعك" });
  const el = h("header", { class: "koi" }, canvas, h("div", { class: "koi-text" }, h("h1", {}, title), h("p", {}, sub)));
  const pond = mountPond(canvas, el, { reduced });
  onCleanup(() => pond.destroy());
  return el;
}
