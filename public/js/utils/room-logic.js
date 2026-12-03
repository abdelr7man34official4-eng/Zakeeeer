// منطق الغرف: دوال نقية
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 حرفاً بلا حروف ملتبسة
export const CODE_LENGTH = 8;

export function generateCode(random = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  return Array.from(random(CODE_LENGTH), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}
export const normalizeCode = (value) => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const isValidCode = (code) => /^[A-Z2-9]{8}$/.test(code);
export const formatCode = (code) => `${code.slice(0, 4)}-${code.slice(4)}`;

const ms = (t) => (t == null ? null : (t.toMillis?.() ?? Number(t)));
export const millisOf = ms;

/** حالة الجلسة المشتركة بساعة السيرفر: waiting | running | finished */
export function roomTiming(room, now) {
  const start = ms(room.startedAt);
  const total = room.durationMinutes * 60;
  if (room.status === "ended") {
    const end = start == null ? null : Math.min(ms(room.endedAt) ?? start + total * 1000, start + total * 1000);
    return { phase: "finished", start, end, ran: end == null ? 0 : Math.max(0, Math.floor((end - start) / 1000)), remaining: 0, ratio: 1 };
  }
  if (start == null) return { phase: "waiting", start: null, end: null, ran: 0, remaining: total, ratio: 0 };
  const end = start + total * 1000;
  if (now >= end) return { phase: "finished", start, end, ran: total, remaining: 0, ratio: 1 };
  const ran = Math.min(Math.max(Math.floor((now - start) / 1000), 0), total);
  return { phase: "running", start, end, ran, remaining: Math.min(Math.ceil((end - now) / 1000), total), ratio: ran / total };
}
