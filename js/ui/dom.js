/** منشئ عناصر آمن: النصوص تضاف كنص دائماً، فلا حقن HTML */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === false || value == null) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "class") el.className = value;
    else if (key === "style") el.style.cssText = value;
    else if (key === "value") el.value = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  if ((tag === "select" || tag === "progress") && props?.value != null) el.value = props.value;
  return el;
}

/** يستبدل محتوى عنصر. replaceChildren الأصلية تحول null وfalse إلى نص، لذلك نصفيها هنا. */
export function fill(el, ...children) {
  el.replaceChildren(...children.flat().filter((c) => c != null && c !== false));
}
