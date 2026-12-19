// Reading recipes from web pages, and working with ingredient lines.
// Plain functions, no browser or React: used by the server (api/recipe.js) and the app.
//
// Almost every recipe site publishes its recipe as schema.org "Recipe" data (JSON-LD) for
// search engines; that gives us title, photo, times, servings, ingredients and steps exactly.

// ─── recipe shape ────────────────────────────────────────────────────────────
// { title, description, image, servings, yieldText, prepMin, cookMin, totalMin,
//   ingredients: [string], steps: [string], tags: [string], source: { url, site, author },
//   nutrition: { kcal, protein, carbs, fat, estimated } | null }   ← per serving; grams for the macros
// A line that starts with "§ " is a section heading ("§ For the sauce").

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", ndash: "–", mdash: "—", deg: "°", frac12: "½", frac14: "¼", frac34: "¾", eacute: "é", aacute: "á", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", ccedil: "ç", egrave: "è", agrave: "à", ograve: "ò", iuml: "ï", uuml: "ü", middot: "·" };
export function decodeEntities(s) {
  return String(s ?? "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}
const clean = (s) => decodeEntities(String(s ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

// ISO 8601 duration ("PT1H30M") → minutes
export function isoMinutes(d) {
  if (typeof d === "number") return Math.round(d);
  const m = String(d || "").match(/^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+)S)?)?$/i);
  if (!m) return null;
  const mins = (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0) + Math.round((+m[4] || 0) / 60);
  return mins > 0 ? Math.round(mins) : null;
}

const asArray = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const isRecipe = (n) => n && typeof n === "object" && asArray(n["@type"]).some((t) => String(t).toLowerCase() === "recipe");

function findRecipeNode(node, depth = 0) {
  if (!node || typeof node !== "object" || depth > 6) return null;
  if (Array.isArray(node)) { for (const n of node) { const r = findRecipeNode(n, depth + 1); if (r) return r; } return null; }
  if (isRecipe(node)) return node;
  for (const k of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item"]) {
    const r = findRecipeNode(node[k], depth + 1); if (r) return r;
  }
  return null;
}

function imageOf(img) {
  for (const i of asArray(img)) {
    if (typeof i === "string" && /^https?:\/\//.test(i)) return i;
    if (i && typeof i === "object") { const u = i.url || i.contentUrl || i["@id"]; if (typeof u === "string" && /^https?:\/\//.test(u)) return u; }
  }
  return null;
}

function stepsOf(ins) {
  const out = [];
  const walk = (x, depth = 0) => {
    if (depth > 5 || x == null) return;
    if (typeof x === "string") { clean(x).split(/\s*(?:\n|\r|(?<=\.)\s{2,})\s*/).forEach((s) => { const t = clean(s); if (t) out.push(t); }); return; }
    if (Array.isArray(x)) { x.forEach((y) => walk(y, depth + 1)); return; }
    const type = asArray(x["@type"]).join(",").toLowerCase();
    if (type.includes("howtosection")) {
      if (x.name) out.push("§ " + clean(x.name));
      walk(x.itemListElement, depth + 1);
    } else if (type.includes("itemlist")) {
      walk(x.itemListElement, depth + 1);
    } else {
      const t = clean(x.text || x.name || x.description);
      if (t) out.push(t);
    }
  };
  walk(ins);
  return out.filter((s, i, a) => s.length > 1 && a.indexOf(s) === i).slice(0, 60);
}

function servingsOf(y) {
  for (const v of asArray(y)) {
    const n = typeof v === "number" ? v : parseInt(String(v).match(/\d+/)?.[0] || "", 10);
    if (n > 0 && n < 100) return { servings: n, yieldText: clean(typeof v === "number" ? "" : v) || null };
  }
  return { servings: null, yieldText: asArray(y).length ? clean(asArray(y)[0]) : null };
}

function tagsOf(r) {
  const raw = [...asArray(r.recipeCategory), ...asArray(r.recipeCuisine), ...String(asArray(r.keywords).join(",")).split(",")];
  const seen = new Set();
  return raw.map((t) => clean(t).toLowerCase()).filter((t) => t && t.length <= 24 && !seen.has(t) && seen.add(t)).slice(0, 6);
}

// schema.org NutritionInformation ("320 kcal", "1340 kJ", "12,5 g") → numbers per serving
const amount = (v) => { const m = String(v ?? "").replace(",", ".").match(/\d+(?:\.\d+)?/); return m ? Number(m[0]) : null; };
export function nutritionOf(n) {
  if (!n || typeof n !== "object") return null;
  if (Array.isArray(n)) n = n[0];
  let kcal = amount(n?.calories);
  if (kcal != null && /kj/i.test(String(n.calories)) && !/kcal/i.test(String(n.calories))) kcal = kcal / 4.184;
  return cleanNutrition({ kcal, protein: amount(n?.proteinContent), carbs: amount(n?.carbohydrateContent), fat: amount(n?.fatContent), estimated: false });
}
// keep only believable values; needs calories or at least two of the macros
export function cleanNutrition(n) {
  if (!n || typeof n !== "object") return null;
  const val = (v, max) => { const x = Number(v); return v !== null && v !== "" && Number.isFinite(x) && x >= 0 && x <= max ? Math.round(x) : null; };
  const out = { kcal: val(n.kcal ?? n.calories, 5000), protein: val(n.protein, 1000), carbs: val(n.carbs, 1000), fat: val(n.fat, 1000) };
  if (out.kcal === 0) out.kcal = null;
  const macros = [out.protein, out.carbs, out.fat].filter((x) => x != null).length;
  if (out.kcal == null && macros < 2) return null;
  // the AI says whether the numbers were printed in the source ("stated"); otherwise they're estimates
  out.estimated = typeof n.estimated === "boolean" ? n.estimated : n.stated !== true;
  return out;
}

const siteOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

export function recipeFromNode(r, url) {
  const ingredients = asArray(r.recipeIngredient || r.ingredients).map(clean).filter(Boolean).slice(0, 80);
  const steps = stepsOf(r.recipeInstructions);
  const prepMin = isoMinutes(r.prepTime), cookMin = isoMinutes(r.cookTime);
  const totalMin = isoMinutes(r.totalTime) || (prepMin || cookMin ? (prepMin || 0) + (cookMin || 0) : null);
  const author = asArray(r.author).map((a) => clean(typeof a === "string" ? a : a?.name)).filter(Boolean)[0] || null;
  return {
    title: clean(r.name).slice(0, 140) || null,
    description: clean(r.description).slice(0, 400) || null,
    image: imageOf(r.image),
    ...servingsOf(r.recipeYield),
    prepMin, cookMin, totalMin,
    ingredients, steps,
    tags: tagsOf(r),
    source: { url: url || null, site: siteOf(url), author },
    nutrition: nutritionOf(r.nutrition),
  };
}

// Recipe data in a page's HTML, or null
export function parseRecipeHtml(html, url) {
  const blocks = String(html || "").match(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const b of blocks) {
    const json = b.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
    let data;
    try { data = JSON.parse(json); } catch {
      try { data = JSON.parse(json.replace(/[\u0000-\u001f]+/g, " ")); } catch { continue; }
    }
    const node = findRecipeNode(data);
    if (node) {
      const r = recipeFromNode(node, url);
      if (r.title && (r.ingredients.length || r.steps.length)) {
        if (!r.image) r.image = metaOf(html).image;
        return r;
      }
    }
  }
  return null;
}

// og:title / og:image / description, for result cards and pages without recipe data
export function metaOf(html) {
  const get = (re) => { const m = String(html || "").match(re); return m ? decodeEntities(m[1]).trim() : null; };
  const prop = (p) => get(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']+)["']`, "i"))
    || get(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${p}["']`, "i"));
  const image = prop("og:image") || prop("twitter:image");
  return {
    title: prop("og:title") || get(/<title[^>]*>([^<]+)<\/title>/i),
    image: image && /^https?:\/\//.test(image) ? image : null,
    description: prop("og:description") || prop("description"),
  };
}

// Readable text of a page, for Lola when a site has no recipe data
export function pageText(html, max = 12000) {
  return decodeEntities(String(html || "")
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " "))
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, max);
}

// Make whatever came back (from a page or from Lola) safe and tidy
export function normaliseRecipe(r, url) {
  if (!r || typeof r !== "object") return null;
  const str = (s, n) => (typeof s === "string" ? clean(s).slice(0, n) : null) || null;
  const num = (n) => { const v = Number(n); return v > 0 && v < 10000 ? Math.round(v) : null; };
  const lines = (a, n) => asArray(a).map((x) => str(typeof x === "string" ? x : x?.text || x?.name, 600)).filter(Boolean).slice(0, n);
  const image = typeof r.image === "string" && /^https:\/\//.test(r.image) ? r.image.slice(0, 1000) : null;
  const out = {
    title: str(r.title || r.name, 140),
    description: str(r.description, 400),
    image,
    servings: num(r.servings), yieldText: str(r.yieldText, 60),
    prepMin: num(r.prepMin), cookMin: num(r.cookMin), totalMin: num(r.totalMin) || (num(r.prepMin) || 0) + (num(r.cookMin) || 0) || null,
    ingredients: lines(r.ingredients, 80),
    steps: lines(r.steps, 60),
    tags: asArray(r.tags).map((t) => str(t, 24)).filter(Boolean).map((t) => t.toLowerCase()).slice(0, 6),
    source: { url: str(r.source?.url || url, 1000), site: str(r.source?.site, 80) || siteOf(r.source?.url || url) || null, author: str(r.source?.author, 80) },
    nutrition: cleanNutrition(r.nutrition),
  };
  if (out.servings && out.servings > 99) out.servings = null;
  return out.title && (out.ingredients.length || out.steps.length) ? out : null;
}

// ─── ingredient lines ────────────────────────────────────────────────────────
const FRAC = { "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅕": 0.2, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875 };
const UNITS = [
  "kg", "g", "gr", "grams?", "gramos?", "grams", "mg", "l", "litres?", "liters?", "litros?", "ml", "cl", "dl",
  "cups?", "tazas?", "tasses?", "tbsp", "tablespoons?", "tsp", "teaspoons?", "cucharadas?", "cucharaditas?", "culleradetes?", "cullerades?",
  "oz", "ounces?", "lbs?", "pounds?", "pinch(?:es)?", "pizcas?", "pessic", "cloves?", "dientes?", "grans?", "cans?", "latas?", "llaunes?",
  "slices?", "rodajas?", "lonchas?", "llesques?", "bunch(?:es)?", "manojos?", "handfuls?", "puñados?", "sobres?", "packets?", "sticks?",
  // German
  "EL", "TL", "Essl[öo]ffel", "Teel[öo]ffel", "Msp", "Prisen?", "St[üu]ck", "Stk", "Bund", "Becher", "Dosen?", "Packungen?", "Pck",
  "P[äa]ckchen", "Tassen?", "Zehen?", "Scheiben?", "Handvoll", "Gl[äa]ser", "Glas", "Liter",
  // Hebrew
  "כפיות", "כפית", "כפות", "כף", "כוסות", "כוס", "גרם", "ק\"ג", "ק״ג", "מ\"ל", "מ״ל", "ליטר", "קורט", "שיני", "שן", "חבילות", "חבילה", "פחיות", "פחית", "פרוסות", "פרוסה",
  // Arabic (two-word units first)
  "ملاعق كبيرة", "ملعقة كبيرة", "ملاعق صغيرة", "ملعقة صغيرة", "ملاعق", "ملعقة", "أكواب", "كوب", "غرام", "كغ", "غ", "مل", "لتر", "رشة", "فصوص", "فص", "علب", "علبة", "شرائح", "شريحة",
];
const UNIT_RE = new RegExp(`^(${UNITS.join("|")})\\.?(?=\\s|$)`, "i");
// longest forms first: "1 1/2", "1½", "1/2", then "1,5" / "2"
const NUM = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\s*[½⅓⅔¼¾⅕⅛⅜⅝⅞]|\\d+\\/\\d+|[½⅓⅔¼¾⅕⅛⅜⅝⅞]|\\d+(?:[.,]\\d+)?)`;
const QTY_RE = new RegExp(`^(${NUM})(?:\\s*(?:-|–|to|a)\\s*(${NUM}))?\\s*`, "i");

export function toNumber(s) {
  s = String(s).trim();
  let total = 0;
  for (const part of s.replace(/(\d)\s+([½⅓⅔¼¾⅕⅛⅜⅝⅞])/g, "$1$2").split(/\s+/)) {
    if (FRAC[part]) total += FRAC[part];
    else if (/^\d+[½⅓⅔¼¾⅕⅛⅜⅝⅞]$/.test(part)) total += +part.slice(0, -1) + FRAC[part.slice(-1)];
    else if (/^\d+\/\d+$/.test(part)) { const [a, b] = part.split("/").map(Number); total += b ? a / b : 0; }
    else total += parseFloat(part.replace(",", ".")) || 0;
  }
  return total;
}

// "200 g flour, sifted" → { qty: 200, qty2: null, unit: "g", item: "flour", note: "sifted" }
export function parseIngredient(line) {
  let rest = clean(line);
  if (!rest || rest.startsWith("§ ")) return { qty: null, unit: null, item: rest.replace(/^§ /, ""), note: null, heading: rest.startsWith("§ ") };
  let qty = null, qty2 = null, unit = null;
  const q = rest.match(QTY_RE);
  if (q) { qty = toNumber(q[1]); qty2 = q[2] ? toNumber(q[2]) : null; rest = rest.slice(q[0].length); }
  const u = rest.match(UNIT_RE);
  if (u && qty != null) { unit = u[1]; rest = rest.slice(u[0].length).trim(); }
  rest = rest.replace(/^(?:of|de|d')\s+/i, "");
  const [item, ...noteParts] = rest.split(/\s*,\s*|\s+\(/);
  const note = noteParts.join(", ").replace(/\)$/, "").trim() || null;
  return { qty, qty2, unit, item: item.trim(), note };
}

const fmtNum = (n) => {
  if (n == null) return "";
  const whole = Math.floor(n), frac = n - whole;
  const nice = [[0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"]].find(([v]) => Math.abs(frac - v) < 0.04);
  if (nice && n < 20) return (whole ? whole : "") + nice[1];
  if (Math.abs(frac) < 0.04 || n >= 20) return String(Math.round(n));
  return String(Math.round(n * 10) / 10).replace(".", ",");
};

// The same line for a different number of servings
export function scaleLine(line, factor) {
  if (!factor || factor === 1) return line;
  const s = clean(line);
  const q = s.match(QTY_RE);
  if (!q) return s;
  const a = fmtNum(toNumber(q[1]) * factor), b = q[2] ? fmtNum(toNumber(q[2]) * factor) : null;
  return (b ? `${a}–${b} ` : `${a} `) + s.slice(q[0].length);
}

// Shopping-list item for an ingredient line: name capitalised, amount as qty
export function shoppingItem(line, factor = 1) {
  const p = parseIngredient(line);
  if (p.heading || !p.item) return null;
  const name = p.item.charAt(0).toUpperCase() + p.item.slice(1);
  const qty = p.qty != null ? `${fmtNum(p.qty * factor)}${p.unit ? " " + p.unit : ""}` : "";
  return { name: name.slice(0, 80), qty: qty.slice(0, 20) };
}
