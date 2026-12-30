// Worker «ذاكر»: يخدم الموقع كما هو، ويضيف /api/ai (للمستخدمين المسجلين فقط) لتلخيص المحاضرات وتوليد الأسئلة.
import { verifyFirebaseToken } from "./auth.js";
import { buildTask } from "./prompts.js";
import { pickProvider, claudeChunks, workersChunks } from "./providers.js";

const PROJECT_ID = "zakker-94751";           // نفس projectId في js/config/firebase-config.js
const MAX_BODY = 12 * 1024 * 1024;
const WINDOW_MS = 10 * 60 * 1000, MAX_IN_WINDOW = 60;   // 60 طلباً كل 10 دقائق للمستخدم (لكل نسخة تشغيل). التلخيص والأسئلة يعملان بالتوازي فيستهلكان عدة طلبات
const hits = new Map();

const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });

function limited(uid, now = Date.now()) {
  const list = (hits.get(uid) ?? []).filter((t) => now - t < WINDOW_MS);
  list.push(now); hits.set(uid, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return list.length > MAX_IN_WINDOW;
}

export async function handleAI(request, env, fetcher = fetch, ctx = null) {
  if (request.method !== "POST") return reply({ error: "method" }, 405);
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return reply({ error: "origin" }, 403);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return reply({ error: "big" }, 413);

  let uid;
  try { uid = await verifyFirebaseToken((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), env.FIREBASE_PROJECT_ID || PROJECT_ID, fetcher); }
  catch { return reply({ error: "auth" }, 401); }
  if (limited(uid)) return reply({ error: "rate" }, 429);

  let task;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return reply({ error: "big" }, 413);
    task = buildTask(JSON.parse(text));
  } catch (error) { return reply({ error: error?.code === "bad" ? "bad" : "bad" }, 400); }

  const provider = pickProvider(env);
  if (!provider) return reply({ error: "config" }, 503);

  const enc = new TextEncoder();
  const stream = new TransformStream();
  const writer = stream.writable.getWriter();
  const send = (obj) => writer.write(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
  const job = (async () => {
    try {
      for await (const t of (provider === "claude" ? claudeChunks(env, task, fetcher) : workersChunks(env, task))) await send({ t });
      await send({ done: true, provider });
    } catch (error) { await send({ error: error?.code && /^[a-z]+$/.test(error.code) ? error.code : "unavailable" }); }
    finally { await writer.close().catch(() => {}); }
  })();
  ctx?.waitUntil?.(job);   // يبقي العملية حيّة حتى ينتهي البث كاملاً
  return new Response(stream.readable, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no", "x-content-type-options": "nosniff" } });
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/ai") return handleAI(request, env, fetch, ctx);
    if (pathname.startsWith("/api/")) return reply({ error: "not-found" }, 404);
    return env.ASSETS.fetch(request);
  },
};
