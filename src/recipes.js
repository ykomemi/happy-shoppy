// Recipes in the app: talking to /api/recipe, Lola prompts for camera and voice, and small helpers.
import { supabase } from "./supabase";
import { normaliseRecipe, shoppingItem, parseIngredient } from "./recipeParse";

export const RECIPE_EMOJI = "🍳";

// a link anywhere in shared or typed text
export function findUrl(text) {
  const m = String(text || "").match(/https?:\/\/[^\s<>"')]+/i);
  return m ? m[0].replace(/[.,;!?]+$/, "") : null;
}

export class RecipeError extends Error { constructor(code) { super(code); this.code = code; } }

async function call(body) {
  const { data: { session } } = await supabase.auth.getSession();
  let r;
  try {
    r = await fetch("/api/recipe", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + (session?.access_token || "") },
      body: JSON.stringify(body),
    });
  } catch { throw new RecipeError("offline"); }
  if (r.status === 429) { window.dispatchEvent(new Event("ai-quota")); throw new RecipeError("quota"); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new RecipeError(data.error || "server");
  return data;
}

export const searchRecipes = async (q, lang) => (await call({ action: "search", q, lang })).results || [];
export const importRecipe = async (url, lang) => (await call({ action: "import", url, lang })).recipe;
export const estimateNutrition = async (r) =>
  (await call({ action: "nutrition", recipe: { title: r.title, servings: r.servings, ingredients: r.ingredients } })).nutrition || null;
// estimate again when the things the numbers came from have changed
export const nutritionStale = (before, after) =>
  !after.nutrition || (!!before && after.nutrition.estimated && (before.servings !== after.servings || (before.ingredients || []).join("\n") !== (after.ingredients || []).join("\n")));

// ─── Lola: recipe from a photo (cookbook page, handwritten card) or from speech ─
const SHAPE = '{"title":"","servings":4,"prepMin":10,"cookMin":20,"totalMin":30,"ingredients":["200 g flour","…"],"steps":["…"],"tags":["dinner"],' +
  '"nutrition":{"kcal":450,"protein":20,"carbs":50,"fat":15,"stated":false}}';
const RULES = "Ingredients one per item with amounts as written. Steps in order, one per item, short and clear. " +
  "nutrition is per serving (grams for protein, carbs, fat): stated true only if the numbers are written in the source, otherwise estimate them from the ingredients. " +
  'Section headings (e.g. "For the sauce") as items starting with "§ ". Times in minutes, null if unknown. ' +
  "tags: up to 3 of breakfast, lunch, dinner, dessert, snack, vegetarian, vegan, quick, baking, soup, salad, pasta, meat, fish.";
export const recipePhotoPrompt = () =>
  "This photo shows a recipe (a cookbook page, a magazine, a handwritten card or a screenshot). Transcribe it into structured form, " +
  "in the language it is written in. " + RULES + "\nReturn ONLY JSON, no markdown: " + SHAPE + '. If there is no recipe, return {"none":true}.';
export const recipeVoicePrompt = (heard, lang) =>
  `Someone dictated a recipe in a family app. Turn it into a clean, structured recipe in ${lang === "es" ? "Spanish" : lang === "ca" ? "Catalan" : "English"} ` +
  "(keep their quantities; fill obvious gaps like the order of steps, never invent ingredients). " + RULES +
  "\nReturn ONLY JSON, no markdown: " + SHAPE + `\n\nDictated: "${heard}"`;

export function parseRecipeReply(text) {
  try {
    const m = String(text || "").replace(/```json|```/g, "").match(/\{[\s\S]*\}/);
    const obj = m ? JSON.parse(m[0]) : null;
    if (!obj || obj.none) return null;
    return normaliseRecipe(obj, null);
  } catch { return null; }
}

// ─── stored recipe ⇄ item ────────────────────────────────────────────────────
// The item's name is the title; everything else lives in item.data.
export function recipeOf(item) {
  const d = item?.data || {};
  return { ...d, title: item?.name || d.title || "", ingredients: d.ingredients || [], steps: d.steps || [], tags: d.tags || [], source: d.source || {} };
}
export function dataOf(recipe) {
  const { title, ...rest } = recipe; // eslint-disable-line no-unused-vars
  return rest;
}

// Ingredients not on the shopping list yet, as shopping items (amounts scaled)
export function missingForShopping(recipe, factor, shoppingOpen) {
  const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const have = shoppingOpen.map((i) => fold(i.name));
  const out = [];
  for (const line of recipe.ingredients || []) {
    const s = shoppingItem(line, factor);
    if (!s) continue;
    const key = fold(s.name);
    const words = key.split(/\s+/).filter((w) => w.length > 2);
    const onList = have.some((h) => h === key || (words.length && h.includes(words[0]) && key.includes(h.split(/\s+/)[0])));
    if (!onList && !out.some((o) => fold(o.name) === key)) out.push(s);
  }
  return out;
}

export const minutesLabel = (m) => (m == null ? null : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? " " + (m % 60) + " min" : ""}`);
export const kcalLabel = (r) => (r.nutrition?.kcal != null ? `${r.nutrition.kcal} kcal` : null);
export const isQuick = (r) => r.totalMin != null && r.totalMin <= 30;
export { parseIngredient };
