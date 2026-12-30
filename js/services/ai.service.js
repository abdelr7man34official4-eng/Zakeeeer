// الاتصال بخادم الذكاء الاصطناعي (/api/ai) وتشغيل خطوات التلخيص وتوليد الأسئلة.
import { getFirebase } from "../firebase/init.js";
import { LIMITS, planBatches, splitKinds, parseJsonArray, normalizeQuestions, noteTitle, buildUnits, runPool, splitTables } from "../utils/ai-logic.js";

export const AI_ENDPOINT = "/api/ai";

const fail = (code, message = code) => Object.assign(new Error(message), { code: `ai/${code}` });

/** يرسل مهمة ويقرأ الرد المتدفق. يرجع النص الكامل، ويستدعي onText(النص حتى الآن) أثناء الكتابة */
export async function callAI(body, { onText, signal } = {}) {
  if (!navigator.onLine) throw fail("offline");
  const { auth } = await getFirebase();
  const user = auth.currentUser;
  if (!user) throw fail("auth");
  const token = await user.getIdToken();
  let res;
  try {
    res = await fetch(AI_ENDPOINT, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal });
  } catch (error) { if (error?.name === "AbortError") throw fail("aborted"); throw fail("offline"); }
  if (!res.ok) {
    // 404 = الموقع غير مخدوم من الـ Worker (مثلاً GitHub Pages)، 405 مثله
    if (res.status === 404 || res.status === 405) throw fail("no-backend");
    const data = await res.json().catch(() => ({}));
    throw fail(data.error ?? "unavailable");
  }
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = "", text = "";
  for (;;) {
    let chunkRes;
    try { chunkRes = await reader.read(); } catch (error) { throw fail(error?.name === "AbortError" ? "aborted" : "offline"); }
    if (chunkRes.done) break;
    buf += dec.decode(chunkRes.value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const line = buf.slice(0, i).replace(/^data:\s?/, ""); buf = buf.slice(i + 2);
      if (!line) continue;
      let ev; try { ev = JSON.parse(line); } catch { continue; }
      if (ev.error) throw fail(ev.error);
      if (ev.t) { text += ev.t; onText?.(text); }
    }
  }
  if (!text.trim()) throw fail("empty");
  return text;
}

/** يحاول مرة ثانية لو ردّ النموذج برد غير صالح */
async function withRetry(fn, tries = 2) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); }
    catch (error) { last = error; if (!["ai/bad-json", "ai/empty", "ai/unavailable"].includes(error.code)) throw error; }
  }
  throw last;
}

/**
 * المحاضرة → مذكرة، بالتوازي: تُقسَّم لأجزاء قصيرة (نص أو مجموعات صور) وتُلخَّص 3 أجزاء في نفس الوقت،
 * وكل جزء يرجع مذكرته وجداوله، فتُجمع الجداول في نهاية المذكرة.
 * input: {title, text(مُلصق), pieces:[{text}|{image}], lang}
 * onStep({label, pct, chars}) لعرض التقدم. يرجع {title, md}
 */
export async function summarizeLecture(input, { onStep, signal } = {}) {
  const lang = input.lang || "mix";
  const units = buildUnits(input.text, input.pieces ?? []);
  if (!units.length || (!units.some((u) => u.kind === "images") && units.reduce((n, u) => n + u.text.length, 0) < 20)) throw fail("short");
  const n = units.length;
  const done = new Array(n).fill(0);                 // تقدم كل وحدة من 0 إلى 1
  const chars = new Array(n).fill(0);
  const report = (label) => onStep?.({ label, pct: Math.round((done.reduce((a, b) => a + b, 0) / n) * 100), chars: chars.reduce((a, b) => a + b, 0) });
  const mark = (i, frac, c) => { done[i] = Math.max(done[i], frac); if (c) chars[i] = c; };

  const tasks = units.map((u, i) => async () => {
    let text = u.text;
    if (u.kind === "images") {
      report(`قراءة صفحات الصور (${i + 1} من ${n})`);
      text = await withRetry(() => callAI({ task: "extract", images: u.images, lang }, { signal, onText: (t) => { mark(i, Math.min(0.45, t.length / 9000), 0); report(`قراءة صفحات الصور (${i + 1} من ${n})`); } }));
      if ((text ?? "").trim().length < 20) { done[i] = 1; return { notes: "", tables: "" }; }
    }
    const label = n > 1 ? `تلخيص الجزء ${i + 1} من ${n}` : "كتابة المذكرة";
    report(label);
    const body = { task: "summarize", text, title: input.title, lang, part: n > 1 ? { i: i + 1, n } : undefined };
    const reply = await withRetry(() => callAI(body, { signal, onText: (t) => { mark(i, (u.kind === "images" ? 0.45 : 0) + Math.min(u.kind === "images" ? 0.5 : 0.95, t.length / 9000), t.length); report(label); } }));
    done[i] = 1; report(label);
    return splitTables(reply);
  });
  const results = await runPool(tasks, LIMITS.parallel);

  let notes = results.map((r) => r.notes).filter(Boolean).join("\n\n");
  if (notes.length < 20) throw fail("short");
  const heading = (input.title || "").trim();
  if (!/^#\s/m.test(notes)) notes = `# ${heading || "المحاضرة"}\n\n${notes}`;
  let tables = results.map((r) => r.tables).filter(Boolean).join("\n\n");
  if (!tables) {                                    // لو لم ينتج النموذج جداول مع الأجزاء نطلبها دفعة واحدة
    report("بناء جداول المراجعة");
    try { tables = splitTables(await withRetry(() => callAI({ task: "tables", md: notes.slice(0, 70000), lang }, { signal }))).notes.replace(/^\s*##\s*📊[^\n]*\n?/m, "").trim(); }
    catch (error) { if (error.code === "ai/aborted" || error.code === "ai/quota") throw error; }
  }
  const md = tables ? `${notes}\n\n## 📊 جداول المراجعة السريعة\n\n${tables}` : notes;
  return { title: heading || noteTitle(md), md };
}

/**
 * يولّد الأسئلة الناقصة: دفعات صغيرة (6) بالتوازي، كل دفعة تركّز على جزء من المذكرة حتى لا تتكرر الأسئلة.
 * need = {mcq, written}. يرجع الأسئلة المُطبَّعة بدون تكرار (قد تكون أقل من المطلوب لو رفض النموذج بعضها).
 */
export async function generateQuestions({ md, need, existing = [], lang = "mix" }, { onStep, signal } = {}) {
  const batches = planBatches(need.mcq, need.written, LIMITS.batch);
  const n = batches.length;
  let finished = 0;
  const ask = (b, focus) => withRetry(async () => {
    const raw = await callAI({ task: "quiz", md: md.slice(0, 70000), mcq: b.mcq, written: b.written, lang, focus, avoid: existing.slice(-40).map((q) => q.q.slice(0, 80)) }, { signal });
    let list;
    try { list = parseJsonArray(raw); } catch (error) { console.warn("رد الأسئلة غير صالح:", raw.slice(0, 400)); throw error; }
    if (!list.length) throw fail("bad-json");
    return list;
  });
  onStep?.({ label: `توليد ${need.mcq + need.written} سؤال…`, i: 0, n, done: 0 });
  const raws = await runPool(batches.map((b, k) => async () => {
    const out = await ask(b, n > 1 ? { i: k + 1, n } : undefined);
    finished++; onStep?.({ label: `توليد الأسئلة (${finished} من ${n})`, i: finished, n, done: 0 });
    return out;
  }), LIMITS.parallel);

  // نجمّع بالترتيب مع إزالة المكرر وقصّ كل نوع على المطلوب
  const all = [...existing], made = [];
  let m = need.mcq, w = need.written;
  for (const raw of raws) for (const q of normalizeQuestions(raw, all)) {
    if (q.type === "mcq" && m > 0) { m--; made.push(q); all.push(q); }
    else if (q.type === "written" && w > 0) { w--; made.push(q); all.push(q); }
  }
  // لو نقص شيء (تكرار أو أسئلة مرفوضة) نحاول مرة واحدة إضافية للباقي
  if ((m > 0 || w > 0) && made.length < need.mcq + need.written) {
    onStep?.({ label: "نكمّل الأسئلة الناقصة…", i: n, n, done: made.length });
    try {
      const extra = await ask({ mcq: Math.min(m, LIMITS.batch), written: Math.min(w, LIMITS.batch - Math.min(m, LIMITS.batch)) }, undefined);
      for (const q of normalizeQuestions(extra, all)) {
        if (q.type === "mcq" && m > 0) { m--; made.push(q); all.push(q); } else if (q.type === "written" && w > 0) { w--; made.push(q); all.push(q); }
      }
    } catch (error) { if (error.code === "ai/aborted" || error.code === "ai/quota") throw error; }
  }
  if (!made.length) throw fail("bad-json");
  onStep?.({ label: "جاهز", i: n, n, done: made.length });
  return made;
}

export { splitKinds };

/** رسالة عربية لخطأ الذكاء الاصطناعي */
export function aiMessage(error) {
  const map = {
    "ai/offline": "الميزة دي محتاجة إنترنت. اتأكد من الاتصال وجرّب تاني.",
    "ai/auth": "سجّل الدخول من جديد وجرّب تاني.",
    "ai/rate": "طلبات كتير في وقت قصير. استنى كام دقيقة وجرّب تاني.",
    "ai/quota": "خلص الحد اليومي المجاني للذكاء الاصطناعي. جرّب بكرة، أو فعّل مزوّداً بمفتاح (التفاصيل في الـ README).",
    "ai/plan": "الموديل المختار محتاج اشتراك Workers Paid. غيّر المتغير AI_MODEL لموديل مجاني (التفاصيل في الـ README).",
    "ai/config": "الذكاء الاصطناعي لسه مش مفعّل على الموقع. راجع خطوات التفعيل في الـ README.",
    "ai/no-backend": "الميزة دي بتشتغل على رابط Cloudflare بس (zaker.z-r.workers.dev) بعد تفعيل الخادم.",
    "ai/bad": "الملف أو النص مش مقبول. جرّب ملفاً أصغر أو نصاً أوضح.",
    "ai/big": "الملف كبير جداً. قسّمه أو ارفع صفحات أقل.",
    "ai/image": "تعذّرت قراءة الصور. جرّب صوراً أوضح أو ألصق النص.",
    "ai/short": "المحتوى قصير جداً للتلخيص. أضف نصاً أو صفحات أكتر.",
    "ai/empty": "رجّع النموذج رداً فاضياً. جرّب تاني.",
    "ai/bad-json": "النموذج رجّع أسئلة مش مظبوطة. اضغط إعادة المحاولة أو قلّل العدد.",
    "ai/aborted": "اتلغت العملية.",
    "ai/unavailable": "خدمة الذكاء الاصطناعي مش متاحة دلوقتي. جرّب بعد شوية.",
  };
  return map[error?.code] ?? "حصلت مشكلة غير متوقعة. جرّب تاني.";
}
