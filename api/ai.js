// The app's AI requests (reading voice and photos) come here instead of going
// to OpenAI from the phone, so the OpenAI key never leaves the server.
// Every request must carry the person's Supabase sign-in, and each person has
// an hourly and daily limit (ai_take_quota in the database).

const SB = process.env.VITE_SUPABASE_URL;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const OPENAI_KEY = process.env.OPENAI_API_KEY;
// GPT-6 Luna: OpenAI's efficient model for focused, high-volume tasks (text + images).
// It reasons before answering. Thinking is matched to the job: a short spoken
// list gets "low"; a photo, a receipt or a long dictated note gets "medium".
// Each level has its own ceiling, and every call logs what it actually used.
const MODEL = "gpt-6-luna";
const FALLBACK_MODEL = "gpt-4o";   // used only if Luna rejects a request
const MAX_TEXT = 12000;          // characters of prompt
const MAX_IMAGE = 3_500_000;     // characters of base64 image (~2.6 MB)

export const config = { maxDuration: 60 };

function validContent(c) {
  if (typeof c === "string") return c.length > 0 && c.length <= MAX_TEXT;
  if (!Array.isArray(c) || c.length < 1 || c.length > 2) return false;
  return c.every((p) =>
    (p?.type === "text" && typeof p.text === "string" && p.text.length <= MAX_TEXT) ||
    (p?.type === "image_url" && typeof p.image_url?.url === "string" &&
      /^data:image\/(jpeg|png|webp|heic|heif);base64,/.test(p.image_url.url) && p.image_url.url.length <= MAX_IMAGE));
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "signin" });

  // Who is asking? (Supabase checks the sign-in token)
  const who = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } });
  if (!who.ok) return res.status(401).json({ error: "signin" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  if (!validContent(body.content)) return res.status(400).json({ error: "content" });
  const maxTokens = Math.min(Math.max(parseInt(body.maxTokens, 10) || 500, 1), 1000);
  const hasImage = Array.isArray(body.content) && body.content.some((p) => p.type === "image_url");
  // the app may ask for "low" or "medium"; images always get "medium"; nothing higher
  const effort = hasImage ? "medium" : body.effort === "low" ? "low" : "medium";
  const THINK_BUDGET = { low: 800, medium: 2500 };

  // Per-person limit, counted in the database
  const q = await fetch(`${SB}/rest/v1/rpc/ai_take_quota`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!q.ok) return res.status(503).json({ error: "quota-check" });
  const quota = await q.json();
  if (!quota.ok) return res.status(429).json({ error: "quota" });

  if (!OPENAI_KEY) return res.status(503).json({ error: "not-configured" });
  const ask = (model) => fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_KEY}` },
    body: JSON.stringify(model === MODEL
      // reasoning tokens count toward the limit, so leave room for them on top of the answer
      ? { model, reasoning_effort: effort, max_completion_tokens: maxTokens + THINK_BUDGET[effort], messages: [{ role: "user", content: body.content }] }
      : { model, max_tokens: maxTokens, messages: [{ role: "user", content: body.content }] }),
    signal: AbortSignal.timeout(50000),
  });
  try {
    let r = await ask(MODEL);
    if (r.status === 400 || r.status === 404) {
      console.warn("ai: primary model refused", r.status, (await r.text()).slice(0, 300));
      r = await ask(FALLBACK_MODEL);
    }
    if (!r.ok) return res.status(502).json({ error: "upstream", status: r.status });
    const data = await r.json();
    const u = data.usage || {};
    console.log(JSON.stringify({ ai: data.model, effort, image: hasImage, in: u.prompt_tokens, out: u.completion_tokens,
      thinking: u.completion_tokens_details?.reasoning_tokens, cached: u.prompt_tokens_details?.cached_tokens }));
    return res.status(200).json({ text: data.choices?.[0]?.message?.content || "" });
  } catch {
    return res.status(504).json({ error: "timeout" });
  }
}
