// الاتصال بخادم الذكاء الاصطناعي (/api/ai) وتشغيل خطوات التلخيص وتوليد الأسئلة.
import { getFirebase } from "../firebase/init.js";
import { LIMITS, splitText, chunk, planBatches, splitKinds, parseJsonArray, normalizeQuestions, noteTitle } from "../utils/ai-logic.js";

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

const stripFences = (s) => s.replace(/^\s*```(?:markdown|md)?\s*\n/i, "").replace(/\n```\s*$/i, "").trim();

/**
 * المحاضرة → مذكرة. input: {title, text, images:[dataURL], lang}
 * onStep({step, label, i, n, chars}) يُستدعى لعرض التقدم. يرجع {title, md}
 */
export async function summarizeLecture(input, { onStep, signal } = {}) {
  const lang = input.lang || "mix";
  const images = input.images ?? [];
  let text = (input.text ?? "").trim();
  const step = (s) => onStep?.(s);

  const groups = chunk(images, LIMITS.imagesPerCall);
  const pieces = [];
  for (let g = 0; g < groups.length; g++) {
    step({ step: "extract", label: `قراءة الصفحات (${g + 1} من ${groups.length})`, i: g, n: groups.length });
    pieces.push(await withRetry(() => callAI({ task: "extract", images: groups[g], lang }, { signal, onText: (t) => step({ step: "extract", label: `قراءة الصفحات (${g + 1} من ${groups.length})`, chars: t.length, i: g, n: groups.length }) })));
  }
  text = [text, ...pieces].filter(Boolean).join("\n\n");
  if (text.length < 20) throw fail("short");
  if (text.length > LIMITS.maxText) text = text.slice(0, LIMITS.maxText);

  const parts = splitText(text, LIMITS.partChars);
  const mds = [];
  for (let p = 0; p < parts.length; p++) {
    const label = parts.length > 1 ? `تلخيص الجزء ${p + 1} من ${parts.length}` : "كتابة المذكرة";
    step({ step: "summarize", label, i: p, n: parts.length });
    const body = { task: "summarize", text: parts[p], title: input.title, lang, part: parts.length > 1 ? { i: p + 1, n: parts.length } : undefined };
    mds.push(stripFences(await withRetry(() => callAI(body, { signal, onText: (t) => step({ step: "summarize", label, chars: t.length, i: p, n: parts.length }) }))));
  }
  const notes = mds.join("\n\n");

  step({ step: "tables", label: "بناء جداول المراجعة", i: 0, n: 1 });
  let tables = "";
  try {
    tables = stripFences(await withRetry(() => callAI({ task: "tables", md: notes.slice(0, 70000), lang }, { signal, onText: (t) => step({ step: "tables", label: "بناء جداول المراجعة", chars: t.length, i: 0, n: 1 }) })));
  } catch (error) {
    if (error.code === "ai/aborted" || error.code === "ai/quota") throw error;   // لا نُفقد المذكرة بسبب الجداول فقط
  }
  const md = tables ? `${notes}\n\n${tables}` : notes;
  const title = (input.title || "").trim() || noteTitle(md);
  return { title, md };
}

/**
 * يولّد أسئلة ناقصة على دفعات (10 كحد أقصى للدفعة). need = {mcq, written}. يرجع الأسئلة المُطبَّعة بدون تكرار.
 */
export async function generateQuestions({ md, need, existing = [], lang = "mix" }, { onStep, signal } = {}) {
  const batches = planBatches(need.mcq, need.written, LIMITS.batch);
  const all = [...existing];
  const made = [];
  for (let b = 0; b < batches.length; b++) {
    const want = batches[b].mcq + batches[b].written;
    onStep?.({ label: `توليد الأسئلة (${b + 1} من ${batches.length})`, i: b, n: batches.length, done: made.length });
    const got = await withRetry(async () => {
      const raw = await callAI({ task: "quiz", md: md.slice(0, 70000), mcq: batches[b].mcq, written: batches[b].written, lang, avoid: all.slice(-60).map((q) => q.q.slice(0, 80)) }, { signal });
      const fresh = normalizeQuestions(parseJsonArray(raw), all);
      if (!fresh.length) throw fail("bad-json");
      return fresh;
    });
    // لا نقبل أكثر من المطلوب من كل نوع
    let m = batches[b].mcq, w = batches[b].written;
    for (const q of got) { if (q.type === "mcq" && m > 0) { m--; made.push(q); all.push(q); } else if (q.type === "written" && w > 0) { w--; made.push(q); all.push(q); } }
    if (made.length === 0 && want > 0 && b === batches.length - 1) throw fail("bad-json");
  }
  onStep?.({ label: "جاهز", i: batches.length, n: batches.length, done: made.length });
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
    "ai/bad-json": "تعذّر توليد أسئلة سليمة. جرّب تاني أو قلّل العدد.",
    "ai/aborted": "اتلغت العملية.",
    "ai/unavailable": "خدمة الذكاء الاصطناعي مش متاحة دلوقتي. جرّب بعد شوية.",
  };
  return map[error?.code] ?? "حصلت مشكلة غير متوقعة. جرّب تاني.";
}
