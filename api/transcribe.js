// Voice commands: the phone records the audio (with gain and noise filtering) and sends it here.
// OpenAI's speech-to-text copes far better than the phone's built-in recognizer with
// speech from across the room, background noise and mixed Spanish / Catalan / English.
// Same rules as /api/ai: a Supabase sign-in is required, the OpenAI key stays on the
// server, and each request counts towards the person's hourly and daily limit.

const SB = process.env.VITE_SUPABASE_URL;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const OPENAI_KEY = process.env.OPENAI_API_KEY;
const MODEL = "gpt-transcribe";
const FALLBACK_MODEL = "gpt-4o-transcribe"; // used only if the main model refuses a request
const MAX_AUDIO = 2_000_000;  // characters of base64 audio (~1.5 MB, over a minute of speech)
const MAX_PROMPT = 800;
const TYPES = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/mpeg": "mp3", "audio/wav": "wav" };

export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "signin" });

  const who = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } });
  if (!who.ok) return res.status(401).json({ error: "signin" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const type = String(body.mime || "").split(";")[0];
  const ext = TYPES[type];
  if (!ext || typeof body.audio !== "string" || !body.audio.length || body.audio.length > MAX_AUDIO || !/^[A-Za-z0-9+/=]+$/.test(body.audio)) {
    return res.status(400).json({ error: "audio" });
  }
  const prompt = typeof body.prompt === "string" ? body.prompt.slice(0, MAX_PROMPT) : "";

  const q = await fetch(`${SB}/rest/v1/rpc/ai_take_quota`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!q.ok) return res.status(503).json({ error: "quota-check" });
  const quota = await q.json();
  if (!quota.ok) return res.status(429).json({ error: "quota" });

  if (!OPENAI_KEY) return res.status(503).json({ error: "not-configured" });
  const bytes = Buffer.from(body.audio, "base64");
  const send = (model) => {
    const form = new FormData();
    form.append("file", new Blob([bytes], { type }), "voice." + ext);
    form.append("model", model);
    form.append("response_format", "json");
    if (prompt) form.append("prompt", prompt);
    return fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST", headers: { Authorization: `Bearer ${OPENAI_KEY}` }, body: form, signal: AbortSignal.timeout(25000),
    });
  };
  try {
    let used = MODEL, r = await send(MODEL);
    if (r.status === 400 || r.status === 404) {
      console.warn("transcribe: primary model refused", r.status, (await r.text()).slice(0, 300));
      used = FALLBACK_MODEL; r = await send(FALLBACK_MODEL);
    }
    if (!r.ok) return res.status(502).json({ error: "upstream", status: r.status });
    const data = await r.json();
    console.log(JSON.stringify({ transcribe: used, bytes: bytes.length, type, chars: (data.text || "").length }));
    return res.status(200).json({ text: (data.text || "").trim() });
  } catch {
    return res.status(504).json({ error: "timeout" });
  }
}
