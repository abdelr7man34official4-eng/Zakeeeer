// التحقق من رمز الدخول (Firebase ID token) داخل الـ Worker بدون أي مكتبة: توقيع RS256 مقابل مفاتيح Google العامة.
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let cache = { keys: null, until: 0 };

const b64 = (s) => { const t = s.replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); };
const json = (s) => JSON.parse(new TextDecoder().decode(b64(s)));

async function keys(fetcher) {
  if (cache.keys && cache.until > Date.now()) return cache.keys;
  const res = await fetcher(JWKS_URL);
  if (!res.ok) throw Object.assign(new Error("jwks"), { code: "auth" });
  const data = await res.json();
  const age = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "")?.[1] ?? 3600);
  cache = { keys: data.keys ?? [], until: Date.now() + Math.min(age, 21600) * 1000 };
  return cache.keys;
}
export const resetKeyCache = () => { cache = { keys: null, until: 0 }; };

/** يرجع uid لو الرمز سليم، وإلا يرمي {code:"auth"} */
export async function verifyFirebaseToken(token, projectId, fetcher = fetch, now = Date.now()) {
  const bad = (m) => Object.assign(new Error(m), { code: "auth" });
  const parts = String(token ?? "").split(".");
  if (parts.length !== 3) throw bad("format");
  let header, claims;
  try { header = json(parts[0]); claims = json(parts[1]); } catch { throw bad("decode"); }
  if (header.alg !== "RS256" || !header.kid) throw bad("alg");
  const sec = Math.floor(now / 1000);
  if (claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}`) throw bad("claims");
  if (!claims.sub || typeof claims.sub !== "string" || claims.sub.length > 128) throw bad("sub");
  if (!(claims.exp > sec) || claims.iat > sec + 300 || (claims.auth_time && claims.auth_time > sec + 300)) throw bad("time");
  const jwk = (await keys(fetcher)).find((k) => k.kid === header.kid);
  if (!jwk) throw bad("kid");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) throw bad("signature");
  return claims.sub;
}
