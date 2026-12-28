// مزوّدا الذكاء الاصطناعي: Claude (لو وُضع مفتاح سري) أو Workers AI (مجاني ضمن حد يومي). كلاهما يرجع قطع نص متتابعة.

export const DEFAULT_WORKERS_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
export const DEFAULT_CLAUDE_MODEL = "claude-sonnet-5-6";

export function pickProvider(env) {
  const want = env.AI_PROVIDER;
  if (want === "workers-ai" && env.AI) return "workers-ai";
  if ((want === "claude" || !want) && env.ANTHROPIC_API_KEY) return "claude";
  if (env.AI) return "workers-ai";
  return null;
}

/** يحوّل أخطاء المزود لرموز يفهمها التطبيق */
export function mapStatus(status, detail = "") {
  if (status === 429 || /3036|neurons|quota|rate/i.test(detail)) return "quota";
  if (status === 403 && /5035|paid|upgrade/i.test(detail)) return "plan";
  if (status === 401 || status === 403) return "config";
  if (status === 400 && /image|vision/i.test(detail)) return "image";
  return "unavailable";
}

async function* lines(stream) {
  const reader = stream.getReader(), dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) { yield buf.slice(0, i).replace(/\r$/, ""); buf = buf.slice(i + 1); }
  }
  if (buf.trim()) yield buf;
}

/** Claude: SSE من واجهة Anthropic */
export async function* claudeChunks(env, task, fetcher = fetch) {
  const content = [
    ...(task.images ?? []).map((u) => { const [, type, data] = /^data:(image\/[a-z]+);base64,(.*)$/.exec(u); return { type: "image", source: { type: "base64", media_type: type, data } }; }),
    { type: "text", text: task.text },
  ];
  const res = await fetcher("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: env.CLAUDE_MODEL || DEFAULT_CLAUDE_MODEL, max_tokens: task.maxTokens, stream: true, system: task.system, messages: [{ role: "user", content }] }),
  });
  if (!res.ok) throw Object.assign(new Error("claude " + res.status), { code: mapStatus(res.status, await res.text().catch(() => "")) });
  for await (const line of lines(res.body)) {
    if (!line.startsWith("data:")) continue;
    let ev; try { ev = JSON.parse(line.slice(5)); } catch { continue; }
    if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text) yield ev.delta.text;
    else if (ev.type === "error") throw Object.assign(new Error("claude stream"), { code: mapStatus(ev.error?.type === "rate_limit_error" ? 429 : 500) });
  }
}

/** نص من حدث Workers AI (الصيغ تختلف حسب النموذج) */
export function workersText(ev) {
  if (typeof ev === "string") return ev;
  return ev?.response ?? ev?.choices?.[0]?.delta?.content ?? ev?.choices?.[0]?.text ?? ev?.choices?.[0]?.message?.content ?? "";
}

export async function* workersChunks(env, task) {
  const user = task.images?.length
    ? [{ type: "text", text: task.text }, ...task.images.map((url) => ({ type: "image_url", image_url: { url } }))]
    : task.text;
  let out;
  try {
    out = await env.AI.run(env.AI_MODEL || DEFAULT_WORKERS_MODEL, {
      messages: [{ role: "system", content: task.system }, { role: "user", content: user }],
      max_tokens: task.maxTokens, temperature: task.json ? 0.3 : 0.4, stream: true,
    });
  } catch (error) {
    throw Object.assign(new Error("workers-ai"), { code: mapStatus(Number(error?.status) || 0, String(error?.message ?? error)) });
  }
  if (out && typeof out.getReader === "function") {
    for await (const line of lines(out)) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let ev; try { ev = JSON.parse(data); } catch { continue; }
      const t = workersText(ev);
      if (t) yield t;
    }
  } else { const t = workersText(out); if (t) yield t; }
}
