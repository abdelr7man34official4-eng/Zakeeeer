import { getFirebase } from "../firebase/init.js";
import { PHOTO_MAX_CHARS, PHOTO_SIZES, PHOTO_QUALITIES, PHOTO_INPUT_MAX_BYTES, PHOTO_INPUT_TYPES, isValidPhoto } from "../utils/photo-logic.js";

const fail = (code) => Object.assign(new Error(code), { code });

async function decode(file) {
  try {
    if (window.createImageBitmap) return await createImageBitmap(file);
  } catch { /* نجرب الطريقة البديلة */ }
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(fail("photo/decode"));
    reader.readAsDataURL(file);
  });
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(fail("photo/decode"));
    img.src = url;
  });
}

/** يقص الصورة مربعة من المنتصف ويصغّرها حتى تدخل في الحد المسموح */
export async function fileToPhoto(file) {
  if (!PHOTO_INPUT_TYPES.includes(file.type)) throw fail("photo/type");
  if (file.size > PHOTO_INPUT_MAX_BYTES) throw fail("photo/big");
  const image = await decode(file);
  const side = Math.min(image.width, image.height);
  if (!side) throw fail("photo/decode");
  const sx = (image.width - side) / 2;
  const sy = (image.height - side) / 2;
  for (const size of PHOTO_SIZES) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; // الشفافية تصبح بيضاء لأن الناتج JPEG
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, sx, sy, side, side, 0, 0, size, size);
    for (const quality of PHOTO_QUALITIES) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= PHOTO_MAX_CHARS && isValidPhoto(data)) return data;
    }
  }
  throw fail("photo/big");
}

/** يحفظ الصورة في الملف العام، أو يحذفها إن كانت القيمة null */
export async function savePhoto(uid, photo) {
  const { db, fs } = await getFirebase();
  await fs.updateDoc(fs.doc(db, "profiles", uid), { photo: photo ?? fs.deleteField(), updatedAt: fs.serverTimestamp() });
}
