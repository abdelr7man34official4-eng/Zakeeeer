// قراءة ملفات المحاضرة في المتصفح: الصور تُصغَّر، وملفات PDF يُستخرج نصها (وإن كانت ممسوحة ضوئياً تُحوَّل صفحاتها لصور).
import { LIMITS } from "./ai-logic.js";

const PDF_BASE = new URL("../vendor/pdfjs/", import.meta.url).href;
const fail = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });

export const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
export const isImage = (f) => /^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name);

/** أبعاد الصورة بعد التصغير بحيث لا يزيد الأكبر عن max */
export function fitSize(w, h, max = 1600) {
  const k = Math.min(1, max / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

function decode(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(fail("photo/decode")); };
    img.src = url;
  });
}

/** صورة → JPEG مصغّر (data URL) */
export async function imageToDataUrl(file, max = 1600, quality = 0.82) {
  if (file.size > LIMITS.maxImageMb * 1048576) throw fail("photo/big");
  const img = await decode(file);
  const [w, h] = fitSize(img.naturalWidth, img.naturalHeight, max);
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

let pdfLib = null;
async function loadPdf() {
  if (!pdfLib) {
    pdfLib = await import(`${PDF_BASE}pdf.min.mjs`);
    pdfLib.GlobalWorkerOptions.workerSrc = `${PDF_BASE}pdf.worker.min.mjs`;
  }
  return pdfLib;
}

/** صفحة قليلة النص (أقل من thin حرفاً) غالباً صورة أو شريحة: نقرؤها كصورة بدل نصها */
export const isThinPage = (chars, thin = LIMITS.thinPage) => chars < thin;
export const looksScanned = (chars, pages) => chars < Math.max(60, pages * 80);

/** ينظّم عناصر النص في صفحة PDF إلى أسطر */
export function pageText(items) {
  let out = "", lastY = null;
  for (const it of items) {
    if (!("str" in it)) continue;
    const y = it.transform?.[5];
    if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2) out += "\n";
    else if (out && !out.endsWith(" ") && !out.endsWith("\n")) out += " ";
    out += it.str; lastY = y ?? lastY;
    if (it.hasEOL) out += "\n";
  }
  return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** يدمج صفحات النص المتجاورة في قطعة نص واحدة ويترك صفحات الصور قطعاً منفصلة بنفس ترتيب الملف */
export function toPieces(pages) {
  const out = [];
  for (const p of pages) {
    if (p.image) out.push({ image: p.image });
    else if (p.text) { const last = out.at(-1); if (last?.text !== undefined) last.text += "\n\n" + p.text; else out.push({ text: p.text }); }
  }
  return out;
}

/** PDF → {pieces, pages, imagePages, scanned}. الصفحات النصية تُقرأ نصاً، والصفحات التي كلها صور (أو شرائح) تُحوَّل لصور وتُقرأ بالنموذج */
export async function readPdf(file, onProgress) {
  if (file.size > LIMITS.maxPdfMb * 1048576) throw fail("pdf/big");
  const lib = await loadPdf();
  let doc;
  try { doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, useSystemFonts: false }).promise; } catch { throw fail("pdf/decode"); }
  const total = doc.numPages;
  const pages = [];
  for (let p = 1; p <= total; p++) {
    onProgress?.(p, total);
    const page = await doc.getPage(p);
    pages.push({ n: p, page, text: pageText((await page.getTextContent()).items) });
  }
  const chars = pages.reduce((s, x) => s + x.text.length, 0);
  const allThin = looksScanned(chars, total);
  let budget = LIMITS.maxImages, skipped = 0, imagePages = 0;
  const out = [];
  for (const x of pages) {
    if (!(allThin || isThinPage(x.text.length))) { out.push({ text: x.text }); continue; }
    if (budget <= 0) { skipped++; if (x.text) out.push({ text: x.text }); continue; }
    budget--; imagePages++;
    onProgress?.(x.n, total, "render");
    const base = x.page.getViewport({ scale: 1 });
    const [w, h] = fitSize(base.width * 1.5, base.height * 1.5, 1600);
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
    await x.page.render({ canvasContext: canvas.getContext("2d"), viewport: x.page.getViewport({ scale: w / base.width }) }).promise;
    out.push({ image: canvas.toDataURL("image/jpeg", 0.8) });
  }
  return { pieces: toPieces(out), pages: total, imagePages, skipped, scanned: allThin };
}

/** كل الملفات → {pieces, notes[]} بنفس ترتيب الرفع، مع تطبيق الحدود */
export async function readFiles(files, onProgress) {
  const pieces = [], notes = [];
  let images = 0;
  for (const f of files) {
    if (isPdf(f)) {
      const r = await readPdf(f, (i, n, mode) => onProgress?.(`${mode === "render" ? "تجهيز صفحات الصور في" : "قراءة"} ${f.name} (${i}/${n})`));
      pieces.push(...r.pieces);
      if (r.imagePages) notes.push(`«${f.name}»: ${r.imagePages} صفحة صور هنقرأ ما فيها${r.scanned ? " (الملف كله ممسوح ضوئياً)" : ""}.`);
      if (r.skipped) notes.push(`«${f.name}»: تجاوزنا ${r.skipped} صفحة صور زيادة عن الحد (${LIMITS.maxImages}).`);
      images += r.imagePages;
    } else if (isImage(f)) {
      if (images >= LIMITS.maxImages) { notes.push(`تجاوزنا «${f.name}»: الحد ${LIMITS.maxImages} صورة.`); continue; }
      onProgress?.(`تجهيز الصورة ${f.name}`);
      pieces.push({ image: await imageToDataUrl(f) }); images++;
    } else throw fail("file/type", { name: f.name });
  }
  return { pieces, notes };
}
