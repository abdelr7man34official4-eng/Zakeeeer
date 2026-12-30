// منطق ميزة «لخّص محاضرتك»: دوال نقية (قراءة الماركداون، تقسيم النص، الأسئلة، التصحيح). لا شبكة ولا صفحة.

// ---------- حدود ----------
export const LIMITS = { maxText: 90000, maxImages: 16, maxPdfMb: 15, maxImageMb: 12, imagesPerCall: 4, partChars: 8000, batch: 6, maxQuestions: 50, parallel: 3, thinPage: 120 };

// ---------- ماركداون مبسّط (الذي نطلبه من النموذج) ----------
/** inline: **غامق** ==تظليل== *مائل* `كود` → [{t, k}] حيث k واحد من b,h,i,c أو null */
export function parseInline(text) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|==[^=]+==|`[^`]+`|(?<![*\w])\*[^*\s][^*]*\*(?![*\w]))/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ t: text.slice(last, m.index), k: null });
    const tok = m[0];
    if (tok.startsWith("**")) out.push({ t: tok.slice(2, -2), k: "b" });
    else if (tok.startsWith("==")) out.push({ t: tok.slice(2, -2), k: "h" });
    else if (tok.startsWith("`")) out.push({ t: tok.slice(1, -1), k: "c" });
    else out.push({ t: tok.slice(1, -1), k: "i" });
    last = m.index + tok.length;
  }
  if (last < text.length) out.push({ t: text.slice(last), k: null });
  return out;
}

const splitRow = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
const isSep = (line) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

/** blocks: {type:"h", level, text} | p | ul | ol | quote | table | hr | todo */
export function parseNote(md) {
  const lines = String(md ?? "").replace(/\r/g, "").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = /^(#{1,4})\s+(.*)$/.exec(line))) { blocks.push({ type: "h", level: m[1].length, text: m[2].trim() }); i++; continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { blocks.push({ type: "hr" }); i++; continue; }
    if (line.includes("|") && i + 1 < lines.length && isSep(lines[i + 1])) {
      const head = splitRow(line); i += 2; const rows = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) { rows.push(splitRow(lines[i])); i++; }
      blocks.push({ type: "table", head, rows: rows.map((r) => Array.from({ length: head.length }, (_, c) => r[c] ?? "")) });
      continue;
    }
    if (/^\s*>/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) { buf.push(lines[i].replace(/^\s*>\s?/, "")); i++; }
      const text = buf.join(" ").trim();
      const kind = /^(⚠️|⚠|❗)/.test(text) ? "warn" : /^(📌|🔖)/.test(text) ? "remember" : /^(💡|✨)/.test(text) ? "tip" : "note";
      blocks.push({ type: "quote", kind, text });
      continue;
    }
    if (/^\s*[-*•]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*([-*•])\s+/.test(lines[i])) {
        const raw = lines[i].replace(/^\s*[-*•]\s+/, "");
        const level = Math.min(2, Math.floor((lines[i].match(/^\s*/)[0].length) / 2));
        const todo = /^\[( |x|X)\]\s+/.exec(raw);
        items.push({ text: todo ? raw.slice(todo[0].length) : raw, level, todo: todo ? todo[1].toLowerCase() === "x" : null });
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { items.push({ text: lines[i].replace(/^\s*\d+[.)]\s+/, ""), level: 0, todo: null }); i++; }
      blocks.push({ type: "ol", items });
      continue;
    }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*>|\s*[-*•]\s|\s*\d+[.)]\s|\s*(-{3,}|\*{3,})\s*$)/.test(lines[i]) && !(lines[i].includes("|") && isSep(lines[i + 1] ?? ""))) { buf.push(lines[i].trim()); i++; }
    if (buf.length) blocks.push({ type: "p", text: buf.join(" ") });
    else i++;
  }
  return blocks;
}

/** عنوان المذكرة: أول # */
export function noteTitle(md, fallback = "محاضرة بدون عنوان") {
  const m = /^#\s+(.+)$/m.exec(String(md ?? ""));
  return (m ? m[1].replace(/[*=`]/g, "").trim() : fallback).slice(0, 120) || fallback;
}

// ---------- تقسيم النص ----------
/** يقسّم النص الطويل عند حدود الفقرات إلى أجزاء لا تتجاوز max حرفاً (جزء واحد على الأقل) */
export function splitText(text, max = LIMITS.partChars) {
  const clean = String(text ?? "").replace(/\r/g, "").trim();
  if (clean.length <= max) return clean ? [clean] : [];
  const parts = [];
  let cur = "";
  const push = () => { if (cur.trim()) parts.push(cur.trim()); cur = ""; };
  for (const para of clean.split(/\n{2,}|\n/)) {
    if (para.length > max) {
      push();
      for (let k = 0; k < para.length; k += max) parts.push(para.slice(k, k + max));
      continue;
    }
    if ((cur + "\n" + para).length > max) push();
    cur += (cur ? "\n" : "") + para;
  }
  push();
  return parts;
}

export const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

// ---------- الأسئلة ----------
/** خطة الدفعات: كل دفعة لا تزيد عن size سؤالاً، مع توزيع mcq والكتابي */
export function planBatches(mcq, written, size = LIMITS.batch) {
  const out = [];
  let m = mcq, w = written;
  while (m + w > 0) {
    const takeM = Math.min(m, size), takeW = Math.min(w, size - takeM);
    out.push({ mcq: takeM, written: takeW });
    m -= takeM; w -= takeW;
  }
  return out;
}
/** عدد الأسئلة من كل نوع حسب النوع المختار */
export function splitKinds(kind, count) {
  if (kind === "mcq") return { mcq: count, written: 0 };
  if (kind === "written") return { mcq: 0, written: count };
  const mcq = Math.round(count * 0.6);
  return { mcq, written: count - mcq };
}

/** كائنات {…} كاملة من نص قد يكون مقطوعاً أو فيه أخطاء، مع احترام النصوص بين علامات الاقتباس */
export function salvageObjects(s) {
  const out = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; continue; }
    if (c === "{") { if (depth === 0) start = i; depth++; }
    else if (c === "}" && depth > 0) { depth--; if (depth === 0 && start >= 0) { try { out.push(JSON.parse(s.slice(start, i + 1).replace(/,\s*([\]}])/g, "$1"))); } catch { /* نتجاوز الكائن التالف */ } start = -1; } }
  }
  return out;
}

/** يستخرج مصفوفة JSON من رد النموذج حتى لو أحاطها بكلام أو بعلامات ``` أو قُطعت في آخرها */
export function parseJsonArray(text) {
  const s = String(text ?? "");
  const a = s.indexOf("["), b = s.lastIndexOf("]");
  if (a >= 0 && b > a) {
    const body = s.slice(a, b + 1).replace(/[\u201C\u201D]/g, '"');
    for (const candidate of [body, body.replace(/,\s*([\]}])/g, "$1")]) {
      try { const v = JSON.parse(candidate); if (Array.isArray(v)) return v; } catch { /* نجرب الإصلاح */ }
    }
  }
  const objs = salvageObjects(a >= 0 ? s.slice(a + 1) : s);
  if (objs.length) return objs;
  throw Object.assign(new Error("bad json"), { code: "ai/bad-json" });
}

const str = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : typeof v === "number" ? String(v) : "");
const keyOf = (q) => q.replace(/[\s\u064B-\u065F؟?.,،:;!"'()\-]/g, "").toLowerCase();
const LABEL = /^[\(\[]?([A-Fa-f]|[أبجدهو])[\)\]\.:\-]\s+/;
const LETTER = { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, "أ": 0, "ب": 1, "ج": 2, "د": 3, "ه": 4, "هـ": 4, "و": 5 };

/** رقم الإجابة الصحيحة من صيغ يخرجها النموذج أحياناً: رقم (من 0 أو من 1)، حرف، أو نص الخيار نفسه */
export function answerIndex(r, options) {
  const raw = r.answer ?? r.correct ?? r.correct_answer ?? r.correctAnswer ?? r.answer_index ?? r.answerIndex ?? r.correct_option;
  const n = options.length;
  const num = (v) => (v >= 0 && v < n ? v : v === n ? v - 1 : -1);
  if (typeof raw === "number" && Number.isInteger(raw)) return num(raw);
  if (typeof raw === "string") {
    const t = raw.trim();
    if (/^\d+$/.test(t)) return num(Number(t));
    const letter = t.replace(/[\s\)\.:]/g, "").toLowerCase();
    if (letter.length <= 2 && letter in LETTER && LETTER[letter] < n) return LETTER[letter];
    const hit = options.findIndex((o) => keyOf(o) === keyOf(t.replace(LABEL, "")));
    if (hit >= 0) return hit;
  }
  return -1;
}

/** يتحقق من الأسئلة ويحوّلها لشكل ثابت (متسامح مع اختلاف أسماء الحقول)، ويحذف التالف والمكرر */
export function normalizeQuestions(raw, existing = []) {
  const seen = new Set(existing.map((q) => keyOf(q.q)));
  const out = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!r || typeof r !== "object") continue;
    const q = str(r.q ?? r.question ?? r.text, 400), explain = str(r.explain ?? r.explanation ?? r.rationale, 900);
    if (!q || seen.has(keyOf(q))) continue;
    const kind = String(r.type ?? "").toLowerCase();
    const rawOpts = r.options ?? r.choices ?? r.answers;
    if (kind.startsWith("written") || kind === "essay" || kind === "short" || (!rawOpts && (r.points || r.model))) {
      const points = (Array.isArray(r.points) ? r.points : typeof r.points === "string" ? r.points.split(/[\n؛;]+/) : []).map((p) => str(p, 200)).filter(Boolean).slice(0, 6);
      const model = str(r.model ?? r.model_answer ?? r.answer, 900);
      if (points.length < 1 || !model) continue;
      out.push({ type: "written", q, points, model, explain: explain || model });
    } else {
      const options = (Array.isArray(rawOpts) ? rawOpts : []).map((o) => str(typeof o === "object" && o ? (o.text ?? o.label ?? "") : o, 220).replace(LABEL, "")).filter(Boolean);
      if (options.length < 3 || options.length > 6 || new Set(options.map(keyOf)).size !== options.length) continue;
      const answer = answerIndex(r, options);
      if (answer < 0) continue;
      out.push({ type: "mcq", q, options, answer, explain: explain || "الإجابة الصحيحة موضحة في نص المحاضرة." });
    }
    seen.add(keyOf(q));
  }
  return out;
}

export function shuffle(list, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** يختار من بنك الأسئلة المحفوظ ما يكفي، ويرجع أيضاً ما ينقص ليُولَّد */
export function pickFromBank(bank, mcq, written, rand = Math.random) {
  const m = shuffle(bank.filter((q) => q.type === "mcq"), rand), w = shuffle(bank.filter((q) => q.type === "written"), rand);
  return { picked: { mcq: m.slice(0, mcq), written: w.slice(0, written) }, missing: { mcq: Math.max(0, mcq - m.length), written: Math.max(0, written - w.length) } };
}

/** يجهّز الامتحان: يخلط ترتيب الأسئلة وترتيب خيارات كل سؤال مع تتبّع الإجابة الصحيحة */
export function prepareExam(questions, rand = Math.random) {
  return shuffle(questions, rand).map((q) => {
    if (q.type !== "mcq") return { ...q };
    const order = shuffle(q.options.map((_, i) => i), rand);
    return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
  });
}

/** نتيجة سؤال: mcq → صح/خطأ/لم يُجَب. كتابي → نسبة النقاط التي علّمها الطالب */
export function gradeQuestion(q, a) {
  if (q.type === "mcq") {
    if (a == null || a.choice == null) return { status: "skipped", score: 0 };
    return a.choice === q.answer ? { status: "right", score: 1 } : { status: "wrong", score: 0 };
  }
  if (!a) return { status: "skipped", score: 0 };
  if (!a.checked) return (a.text ?? "").trim() ? { status: "wrong", score: 0 } : { status: "skipped", score: 0 };   // كتب إجابة ولم يقارنها بالنموذج بعد
  const hit = a.checked.filter(Boolean).length, score = q.points.length ? hit / q.points.length : 0;
  return { status: score >= 0.999 ? "right" : "wrong", score };
}

export function examResult(questions, answers) {
  const items = questions.map((q, i) => ({ q, a: answers[i], ...gradeQuestion(q, answers[i]) }));
  const total = items.length, got = items.reduce((s, x) => s + x.score, 0);
  return { items, total, got, percent: total ? Math.round((got / total) * 100) : 0, right: items.filter((x) => x.status === "right").length, wrong: items.filter((x) => x.status === "wrong").length, skipped: items.filter((x) => x.status === "skipped").length };
}

/** الوقت الافتراضي بالدقائق: دقيقة لكل اختيار من متعدد، و3 دقائق لكل سؤال كتابي */
export const defaultMinutes = (mcq, written) => Math.max(1, mcq * 1 + written * 3);
export function formatClock(sec) {
  const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h ? h + ":" : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// ---------- التلخيص بالتوازي ----------
/** يشغّل المهام بحد أقصى limit في نفس الوقت، ويرجع النتائج بنفس الترتيب. أول خطأ يوقف الباقي */
export async function runPool(tasks, limit = LIMITS.parallel) {
  const results = new Array(tasks.length);
  let next = 0, failed = null;
  async function worker() {
    while (!failed) {
      const i = next++;
      if (i >= tasks.length) return;
      try { results[i] = await tasks[i](i); } catch (error) { failed = failed ?? error; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  if (failed) throw failed;
  return results;
}

/** قطع المحاضرة بترتيبها: نص (يُقسَّم لأجزاء قصيرة) أو صور (مجموعات). pieces = [{text}|{image}] */
export function buildUnits(pasted, pieces, { partChars = LIMITS.partChars, perCall = LIMITS.imagesPerCall } = {}) {
  const units = [];
  const all = [...(pasted?.trim() ? [{ text: pasted.trim() }] : []), ...pieces];
  let text = "", images = [];
  const flushText = () => { for (const part of splitText(text, partChars)) units.push({ kind: "text", text: part }); text = ""; };
  const flushImages = () => { for (const group of chunk(images, perCall)) units.push({ kind: "images", images: group }); images = []; };
  for (const p of all) {
    if (p.image) { flushText(); images.push(p.image); }
    else if (p.text) { flushImages(); text += (text ? "\n\n" : "") + p.text; }
  }
  flushText(); flushImages();
  return units;
}

export const TABLES_MARK = "@@TABLES@@";
/** يفصل ردّ الجزء إلى مذكرة وجداول عند علامة @@TABLES@@ (لو غابت العلامة فكله مذكرة) */
export function splitTables(text) {
  const s = String(text ?? "").replace(/^\s*```(?:markdown|md)?\s*\n/i, "").replace(/\n```\s*$/i, "");
  const i = s.indexOf(TABLES_MARK);
  if (i < 0) return { notes: s.trim(), tables: "" };
  return { notes: s.slice(0, i).trim(), tables: s.slice(i + TABLES_MARK.length).replace(/^\s*##\s*📊[^\n]*\n?/m, "").trim() };
}
