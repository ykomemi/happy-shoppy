// Photo thumbnails for the list cards on Home (Settings → Appearance → List thumbnails → Photos).
// One AI-made photo per kind of list, made the first time anyone asks for it and stored in the
// public "thumbs" bucket; after that every phone loads the stored file and nothing is generated.
//
//   POST { kind } (signed in) → { url }      the stored photo, made now if it doesn't exist yet
//
// Only the eight fixed kinds can be made, and only once each, so the cost is bounded (8 images).
// Writing to Storage needs SUPABASE_SERVICE_ROLE_KEY on the server; without it → 503 "setup".

const SB = process.env.VITE_SUPABASE_URL;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OPENAI_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.THUMB_MODEL || "gpt-image-2.5-flare";
const FALLBACK = "gpt-image-2";
export const VERSION = "v1"; // bump to make a new set

export const config = { maxDuration: 60 };

// One look for all eight: a calm studio product photo the size of a tile, no text anywhere
const STYLE = "Realistic studio product photograph, soft daylight from the side, plain warm light-grey background, " +
  "one simple subject centred with space around it, shallow depth of field, gentle shadow. " +
  "No text, no letters, no numbers, no logos, no people, no hands.";
export const SUBJECTS = {
  shopping: "a woven shopping basket with fresh vegetables, a loaf of bread and a bottle of milk",
  travel: "a small vintage suitcase with sunglasses and a folded map resting on it",
  notes: "a small stack of blank sticky notes with a pencil lying on top",
  expenses: "a brown leather wallet with a few coins beside it",
  birthdays: "a birthday cupcake with pink frosting and one lit candle",
  holidays: "a striped beach umbrella and a straw hat on sand",
  ideas: "a glowing light bulb standing upright on a wooden table",
  recipes: "a cast-iron cooking pot with a wooden spoon and fresh herbs",
};
export const thumbPrompt = (kind) => `${STYLE} Subject: ${SUBJECTS[kind]}.`;
export const publicUrl = (kind) => `${SB}/storage/v1/object/public/thumbs/${VERSION}/${kind}.webp`;

async function signedIn(req) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } });
  return r.ok;
}

async function generate(kind) {
  const body = { prompt: thumbPrompt(kind), size: "1024x1024", quality: "medium", output_format: "webp", output_compression: 80, n: 1 };
  const call = (model) => fetch("https://api.openai.com/v1/images/generations", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_KEY}` },
    body: JSON.stringify({ ...body, model }),
  });
  let r = await call(MODEL);
  if (r.status === 400 || r.status === 404) r = await call(FALLBACK);
  if (!r.ok) throw Object.assign(new Error("image " + r.status + " " + (await r.text()).slice(0, 200)), { code: "upstream" });
  const b64 = (await r.json())?.data?.[0]?.b64_json;
  if (!b64) throw Object.assign(new Error("no image"), { code: "upstream" });
  return Buffer.from(b64, "base64");
}

// New Supabase secret keys (sb_secret_…) go in the apikey header only; the gateway turns them into
// service access. The legacy service_role key is a JWT and also goes in Authorization.
const serviceHeaders = () => (SERVICE.startsWith("eyJ") ? { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } : { apikey: SERVICE });

async function upload(kind, bytes) {
  const r = await fetch(`${SB}/storage/v1/object/thumbs/${VERSION}/${kind}.webp`, {
    method: "POST",
    headers: { ...serviceHeaders(), "Content-Type": "image/webp", "Cache-Control": "max-age=31536000", "x-upsert": "false" },
    body: bytes,
  });
  // 409/400 "already exists": someone made it a moment ago; theirs is just as good
  if (!r.ok && r.status !== 409 && !/exists/i.test(await r.text())) throw Object.assign(new Error("upload " + r.status), { code: "storage" });
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  try {
    const kind = String(req.body?.kind || "");
    if (!SUBJECTS[kind]) return res.status(400).json({ error: "kind" });
    if (!(await signedIn(req))) return res.status(401).json({ error: "signin" });
    const url = publicUrl(kind);
    const have = await fetch(url, { method: "HEAD" });
    if (have.ok) return res.status(200).json({ url });
    if (!SERVICE || !OPENAI_KEY) return res.status(503).json({ error: "setup" });
    await upload(kind, await generate(kind));
    return res.status(200).json({ url, made: true });
  } catch (e) {
    console.error("thumbs:", e.message);
    return res.status(502).json({ error: e.code || "error" });
  }
}
