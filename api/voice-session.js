// Starts a voice conversation with Lola.
// The phone asks here for a short-lived voice key; this endpoint checks the sign-in,
// counts the session against the person's AI quota, and creates the session with
// Lola's instructions and tools fixed on the server. The OpenAI key never leaves the server,
// and the phone can't turn the session into anything other than Lola.
import { TOOL_DEFS, lolaInstructions, PERSONAS } from "../src/lola/tools.js";
import { pickLang } from "../src/langs.js";

const SB = process.env.VITE_SUPABASE_URL;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const OPENAI_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.REALTIME_MODEL || "gpt-realtime-2.1";
const REASONING = process.env.REALTIME_REASONING || "minimal";

export const config = { maxDuration: 20 };

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "signin" });

  const who = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } });
  if (!who.ok) return res.status(401).json({ error: "signin" });
  const user = await who.json();

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const lang = pickLang(body.lang);
  const scope = body.scope === "my" ? "my" : "family";
  const persona = PERSONAS[body.persona] ? body.persona : "lola";
  const firstName = String(user?.user_metadata?.full_name || "").trim().split(/\s+/)[0].slice(0, 40);

  // one AI use per conversation (the phone also ends a conversation after a few minutes)
  const q = await fetch(`${SB}/rest/v1/rpc/ai_take_quota`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!q.ok) return res.status(503).json({ error: "quota-check" });
  const quota = await q.json();
  if (!quota.ok) return res.status(429).json({ error: "quota" });

  if (!OPENAI_KEY) return res.status(503).json({ error: "not-configured" });
  // Lola's jobs are simple (add, tick, read a list), so she thinks as little as possible:
  // that's what makes her answer quickly. If the model doesn't take the setting, ask again without it.
  const mint = (withEffort) => fetch("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_KEY}`, "OpenAI-Safety-Identifier": String(user?.id || "") },
    body: JSON.stringify({
      expires_after: { anchor: "created_at", seconds: 60 },
      session: {
        type: "realtime",
        model: MODEL,
        instructions: lolaInstructions({ persona, lang, scope, firstName }),
        tools: TOOL_DEFS,
        tool_choice: "auto",
        ...(withEffort ? { reasoning: { effort: REASONING } } : {}),
        audio: {
          input: {
            // a phone held near the mouth: filter the room (TV, kids) so it isn't taken for the user speaking
            noise_reduction: { type: "near_field" },
            turn_detection: { type: "semantic_vad", interrupt_response: true },
            transcription: { model: "gpt-4o-mini-transcribe" },
          },
          output: { voice: PERSONAS[persona].voice },
        },
      },
    }),
    signal: AbortSignal.timeout(15000),
  });
  try {
    let r = await mint(true);
    if (r.status === 400) {
      console.warn("voice-session: reasoning setting refused", (await r.text()).slice(0, 300));
      r = await mint(false);
    }
    if (!r.ok) {
      console.warn("voice-session: upstream", r.status, (await r.text()).slice(0, 300));
      return res.status(502).json({ error: "upstream", status: r.status });
    }
    const data = await r.json();
    console.log(JSON.stringify({ voice: MODEL, persona, lang, scope }));
    return res.status(200).json({ value: data.value, expires_at: data.expires_at, model: MODEL });
  } catch {
    return res.status(504).json({ error: "timeout" });
  }
}
