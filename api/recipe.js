// Recipes from the web, read on the server so the app never leaves Listas.
//   POST { action: "search", q, lang }  → { results: [{ url, title, site, image, minutes, recipe? }] }
//   POST { action: "import", url, lang } → { recipe }
//   POST { action: "nutrition", recipe: { title, servings, ingredients } } → { nutrition }  (estimate per serving)
// Sign-in required. A search counts as one AI use; an import only when Lola has to read the page
// (sites that publish schema.org recipe data are read directly).
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { parseRecipeHtml, metaOf, pageText, normaliseRecipe, cleanNutrition } from "../src/recipeParse.js";

const SB = process.env.VITE_SUPABASE_URL;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const OPENAI_KEY = process.env.OPENAI_API_KEY;
const SEARCH_MODEL = process.env.RECIPE_SEARCH_MODEL || "gpt-6-luna";
const SEARCH_FALLBACK = "gpt-6.3-astra";
const MAX_BYTES = 2_500_000;
const UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Mobile Safari/537.36 ListasRecipeImport/1.0";

export const config = { maxDuration: 60 };

// ─── fetching pages safely ───────────────────────────────────────────────────
// Only public web addresses: no localhost, private networks, link-local or metadata services,
// checked again after every redirect.
function privateIp(ip) {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const m = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/); return m ? privateIp(m[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
export async function safeUrl(raw) {
  let u;
  try { u = new URL(String(raw).trim()); } catch { return null; }
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password) return null;
  if (u.port && !["80", "443"].includes(u.port)) return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
  try {
    const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  } catch { return null; }
  return u;
}
export async function fetchPage(raw, _fetch = fetch) {
  let url = await safeUrl(raw);
  for (let hop = 0; url && hop < 5; hop++) {
    const r = await _fetch(url.href, { redirect: "manual", headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "es,en;q=0.8,ca;q=0.6" }, signal: AbortSignal.timeout(9000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { url = await safeUrl(new URL(r.headers.get("location"), url).href); continue; }
    if (!r.ok) throw Object.assign(new Error("status " + r.status), { code: "unreachable" });
    const type = r.headers.get("content-type") || "";
    if (type && !/html|xml/i.test(type)) throw Object.assign(new Error("not a page"), { code: "notpage" });
    const reader = r.body?.getReader?.();
    if (!reader) return { url: url.href, html: (await r.text()).slice(0, MAX_BYTES) };
    const chunks = []; let size = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; chunks.push(value); if (size > MAX_BYTES) { reader.cancel(); break; } }
    return { url: url.href, html: new TextDecoder().decode(Buffer.concat(chunks.map((c) => Buffer.from(c)))) };
  }
  throw Object.assign(new Error("blocked"), { code: "blocked" });
}

// ─── OpenAI ──────────────────────────────────────────────────────────────────
async function responses(body, model) {
  return fetch("https://api.openai.com/v1/responses", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_KEY}` },
    body: JSON.stringify({ model, ...body }), signal: AbortSignal.timeout(40000),
  });
}
const outputText = (d) => (d.output || []).flatMap((o) => o.type === "message" ? o.content || [] : []).map((c) => c.text || "").join("");
const LANG = { en: "English", es: "Spanish", ca: "Catalan" };

export async function searchWeb(q, lang) {
  const body = {
    tools: [{ type: "web_search", search_context_size: "low", user_location: { type: "approximate", country: "ES" } }],
    input: `Find 8 recipe pages on the web for: "${q}". Prefer well-known recipe sites in ${LANG[lang] || "English"} and English. ` +
      "Each result must be ONE recipe page (not a list of recipes, not a video, not a shop). " +
      'Answer ONLY with a JSON array, no markdown: [{"url":"https://…","title":"recipe name","site":"site name"}]',
  };
  let r = await responses(body, SEARCH_MODEL);
  if (r.status === 400 || r.status === 404) { console.warn("recipe: search model refused", r.status, (await r.text()).slice(0, 200)); r = await responses(body, SEARCH_FALLBACK); }
  if (!r.ok) throw Object.assign(new Error("search " + r.status), { code: "upstream" });
  const d = await r.json();
  let list = [];
  try { list = JSON.parse((outputText(d).match(/\[[\s\S]*\]/) || ["[]"])[0]); } catch { list = []; }
  // also accept the cited pages if the answer wasn't clean JSON
  if (!Array.isArray(list) || !list.length) {
    list = (d.output || []).flatMap((o) => o.content || []).flatMap((c) => c.annotations || [])
      .filter((a) => a.type === "url_citation").map((a) => ({ url: a.url, title: a.title }));
  }
  const seen = new Set();
  return list.filter((x) => x && typeof x.url === "string" && /^https?:\/\//.test(x.url))
    .map((x) => ({ url: x.url.replace(/[?&]utm_[^&]+/g, ""), title: String(x.title || "").slice(0, 140), site: String(x.site || "").slice(0, 60) }))
    .filter((x) => { const k = x.url.replace(/[#?].*$/, ""); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 8);
}

export async function structureWithAI(text, url, lang) {
  const body = {
    input: `This is the text of a web page (${url}). If it contains a recipe, extract it. Write in the page's language. ` +
      'Return ONLY JSON, no markdown: {"title":"","description":"","servings":4,"prepMin":10,"cookMin":20,"totalMin":30,' +
      '"ingredients":["200 g flour", "…"],"steps":["…"],"tags":["dinner"],"nutrition":{"kcal":450,"protein":20,"carbs":50,"fat":15,"stated":false}}. ' +
      'Ingredients one per line with amounts as written; steps in order, one per item; section headings as items starting with "§ ". ' +
      "nutrition is per serving (grams for protein, carbs, fat): copy it if the page states it (stated true), otherwise estimate it from the ingredients (stated false). " +
      'If there is no recipe, return {"none":true}.\n\n' + text,
    reasoning: { effort: "low" },
  };
  let r = await responses(body, SEARCH_MODEL);
  if (r.status === 400 || r.status === 404) r = await responses({ ...body, reasoning: undefined }, SEARCH_FALLBACK);
  if (!r.ok) throw Object.assign(new Error("structure " + r.status), { code: "upstream" });
  let obj = null;
  try { obj = JSON.parse((outputText(await r.json()).match(/\{[\s\S]*\}/) || ["null"])[0]); } catch { obj = null; }
  if (!obj || obj.none) return null;
  return normaliseRecipe({ ...obj, source: { url } }, url);
}

// Calories and macros per serving, estimated from the ingredient list
export function nutritionPrompt(recipe) {
  const ings = (Array.isArray(recipe?.ingredients) ? recipe.ingredients : []).map((x) => String(x).slice(0, 200)).filter((x) => !x.startsWith("§ ")).slice(0, 80);
  const servings = Number(recipe?.servings) > 0 && Number(recipe.servings) < 100 ? Math.round(recipe.servings) : null;
  return `Estimate the nutrition of ONE serving of this recipe. ${servings ? `The recipe makes ${servings} servings.` : "The number of servings is unknown: assume a typical portion."} ` +
    "Use standard food composition values; count oil and butter; ignore 'to taste' amounts. " +
    'Return ONLY JSON, no markdown: {"kcal":450,"protein":20,"carbs":50,"fat":15} (protein, carbs and fat in grams).\n\n' +
    `Recipe: ${String(recipe?.title || "").slice(0, 140)}\nIngredients:\n${ings.join("\n")}`;
}
export function parseNutritionReply(text) {
  try {
    const obj = JSON.parse((String(text || "").match(/\{[\s\S]*\}/) || ["null"])[0]);
    return cleanNutrition(obj && { ...obj, estimated: true });
  } catch { return null; }
}
export async function estimateNutrition(recipe) {
  const body = { input: nutritionPrompt(recipe), reasoning: { effort: "low" } };
  let r = await responses(body, SEARCH_MODEL);
  if (r.status === 400 || r.status === 404) r = await responses({ ...body, reasoning: undefined }, SEARCH_FALLBACK);
  if (!r.ok) throw Object.assign(new Error("nutrition " + r.status), { code: "upstream" });
  return parseNutritionReply(outputText(await r.json()));
}

// ─── handler ─────────────────────────────────────────────────────────────────
async function signedIn(req) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } });
  return r.ok ? token : null;
}
async function takeQuota(token) {
  const q = await fetch(`${SB}/rest/v1/rpc/ai_take_quota`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}" });
  if (!q.ok) return "error";
  return (await q.json()).ok ? "ok" : "quota";
}

async function importOne(url, lang, token, { allowAI }) {
  const page = await fetchPage(url);
  const direct = parseRecipeHtml(page.html, page.url);
  if (direct) return { recipe: normaliseRecipe(direct, page.url), via: "page" };
  if (!allowAI) return { recipe: null, meta: metaOf(page.html), url: page.url };
  const q = await takeQuota(token);
  if (q !== "ok") throw Object.assign(new Error("quota"), { code: q === "quota" ? "quota" : "server" });
  const r = await structureWithAI(pageText(page.html), page.url, lang);
  if (r && !r.image) r.image = metaOf(page.html).image;
  return { recipe: r, via: "ai" };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const token = await signedIn(req);
  if (!token) return res.status(401).json({ error: "signin" });
  if (!OPENAI_KEY) return res.status(503).json({ error: "not-configured" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const lang = ["en", "es", "ca"].includes(body.lang) ? body.lang : "en";

  try {
    if (body.action === "search") {
      const q = String(body.q || "").trim().slice(0, 120);
      if (q.length < 2) return res.status(400).json({ error: "query" });
      const quota = await takeQuota(token);
      if (quota !== "ok") return res.status(quota === "quota" ? 429 : 503).json({ error: quota });
      const found = await searchWeb(q, lang);
      // read each page now (in parallel): cards get a photo and time, and opening one is instant
      const results = (await Promise.all(found.map(async (f) => {
        try {
          const page = await fetchPage(f.url);
          const recipe = parseRecipeHtml(page.html, page.url);
          const meta = metaOf(page.html);
          const r = recipe ? normaliseRecipe(recipe, page.url) : null;
          return { url: page.url, title: r?.title || f.title || meta.title, site: r?.source?.site || f.site, image: r?.image || meta.image, minutes: r?.totalMin || null, recipe: r };
        } catch { return null; }
      }))).filter((x) => x && x.title);
      // pages with real recipe data first
      results.sort((a, b) => (b.recipe ? 1 : 0) - (a.recipe ? 1 : 0));
      console.log(JSON.stringify({ recipe: "search", found: found.length, readable: results.filter((r) => r.recipe).length }));
      return res.status(200).json({ results: results.slice(0, 8) });
    }
    if (body.action === "import") {
      const out = await importOne(body.url, lang, token, { allowAI: true });
      if (!out.recipe) return res.status(422).json({ error: "norecipe" });
      console.log(JSON.stringify({ recipe: "import", via: out.via }));
      return res.status(200).json({ recipe: out.recipe });
    }
    if (body.action === "nutrition") {
      const ings = body.recipe?.ingredients;
      if (!Array.isArray(ings) || !ings.some((x) => typeof x === "string" && x.trim() && !x.startsWith("§ "))) return res.status(400).json({ error: "recipe" });
      const quota = await takeQuota(token);
      if (quota !== "ok") return res.status(quota === "quota" ? 429 : 503).json({ error: quota });
      const nutrition = await estimateNutrition(body.recipe);
      if (!nutrition) return res.status(422).json({ error: "estimate" });
      return res.status(200).json({ nutrition });
    }
    return res.status(400).json({ error: "action" });
  } catch (e) {
    const code = e.code || (e.name === "TimeoutError" ? "timeout" : "server");
    console.warn("recipe:", code, String(e.message).slice(0, 200));
    const status = { quota: 429, blocked: 400, notpage: 422, unreachable: 502, upstream: 502, timeout: 504 }[code] || 500;
    return res.status(status).json({ error: code });
  }
}
