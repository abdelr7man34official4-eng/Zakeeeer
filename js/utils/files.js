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

/** مجموع حروف النص مقابل عدد الصفحات: أقل من 80 حرفاً للصفحة يعني غالباً ملف ممسوح ضوئياً */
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

/** PDF → {text, images, pages}. onProgress(قراءة صفحة i من n) */
export async function readPdf(file, onProgress) {
  if (file.size > LIMITS.maxPdfMb * 1048576) throw fail("pdf/big");
  const lib = await loadPdf();
  let doc;
  try { doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, useSystemFonts: false }).promise; } catch { throw fail("pdf/decode"); }
  const pages = doc.numPages;
  const texts = [];
  for (let p = 1; p <= pages; p++) {
    onProgress?.(p, pages);
    const page = await doc.getPage(p);
    texts.push(pageText((await page.getTextContent()).items));
  }
  const text = texts.join("\n\n").trim();
  if (!looksScanned(text.length, pages)) return { text, images: [], pages };
  // ممسوح ضوئياً: نحوّل أول الصفحات لصور لتقرأها النموذج
  const images = [];
  for (let p = 1; p <= Math.min(pages, LIMITS.maxImages); p++) {
    onProgress?.(p, Math.min(pages, LIMITS.maxImages), "render");
    const page = await doc.getPage(p), base = page.getViewport({ scale: 1 });
    const [w, h] = fitSize(base.width * 1.5, base.height * 1.5, 1600);
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
    await page.render({ canvasContext: canvas.getContext("2d"), viewport: page.getViewport({ scale: w / base.width }) }).promise;
    images.push(canvas.toDataURL("image/jpeg", 0.8));
  }
  return { text: "", images, pages, scanned: true, truncated: pages > LIMITS.maxImages };
}

/** كل الملفات → {text, images, notes[]} مع تطبيق الحدود */
export async function readFiles(files, onProgress) {
  let text = "", images = [];
  const notes = [];
  for (const f of files) {
    if (isPdf(f)) {
      const r = await readPdf(f, (i, n, mode) => onProgress?.(`${mode === "render" ? "تجهيز" : "قراءة"} ${f.name} (${i}/${n})`));
      text += (text ? "\n\n" : "") + r.text; images.push(...r.images);
      if (r.scanned) notes.push(`«${f.name}» ملف ممسوح ضوئياً، فقرأناه كصور${r.truncated ? ` (أول ${LIMITS.maxImages} صفحة فقط)` : ""}.`);
    } else if (isImage(f)) {
      onProgress?.(`تجهيز الصورة ${f.name}`);
      images.push(await imageToDataUrl(f));
    } else throw fail("file/type", { name: f.name });
  }
  if (images.length > LIMITS.maxImages) { notes.push(`اخترنا أول ${LIMITS.maxImages} صورة فقط.`); images = images.slice(0, LIMITS.maxImages); }
  return { text, images, notes };
}
