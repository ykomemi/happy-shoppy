// ─── IDEAS ───────────────────────────────────────────────────────────────────
// An idea is an item: title (name), pitch (note), tag (category),
// stage "idea" | "doing" (done = items.done → History). Family ideas get votes.

import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { getFamilyId } from "./family";
import { myItemsKey } from "./kinds";
import { enqueue, flush, writeCache, readCache, applyOps, itemsCacheKey, newId, isOffline } from "./offline";
import { spokenHint, appLang, langName } from "./langs";

export const IDEA_TAGS = [
  { id: "home", emoji: "🏠" },
  { id: "weekend", emoji: "🌤️" },
  { id: "gift", emoji: "🎁" },
  { id: "travel", emoji: "✈️" },
  { id: "food", emoji: "🍳" },
  { id: "learning", emoji: "📚" },
  { id: "business", emoji: "💼" },
  { id: "wellbeing", emoji: "🌿" },
  { id: "other", emoji: "💡" },
];
export const tagOf = (id) => IDEA_TAGS.find((t) => t.id === id) || IDEA_TAGS[IDEA_TAGS.length - 1];
const TAG_IDS = IDEA_TAGS.map((t) => t.id).join(", ");

const LANG = () => "Write in the language the person used; keep their mix if they mixed. " + spokenHint(appLang());
const JSON_IDEA = 'Return ONLY a JSON object, no markdown: {"title":"…","pitch":"…","tag":"…"}';

export function ideaVoicePrompt(transcript) {
  return (
    "You are a sharp personal assistant capturing an idea someone just said out loud: \"" + transcript + "\"\n\n" +
    "Understand the idea, then:\n" +
    "- title: a short, catchy name for it (2 to 6 words), no ending period.\n" +
    "- pitch: one or two sentences saying what it is and why it's worth doing, keeping every concrete detail they gave (places, names, numbers, dates). Don't invent details.\n" +
    "- tag: the best fit from: " + TAG_IDS + ".\n" + LANG() + "\n\n" + JSON_IDEA
  );
}
export function ideaPhotoPrompt() {
  return (
    "This photo captures an idea: a note, a sketch, a page, a product, a place or a screenshot. Work out the idea it represents, then:\n" +
    "- title: a short, catchy name (2 to 6 words).\n" +
    "- pitch: one or two sentences on what it is and why it's worth doing, using what's visible. Don't invent details.\n" +
    "- tag: the best fit from: " + TAG_IDS + ".\n" +
    'If there is nothing to work with, return {"title":"","pitch":"","tag":"other"}.\n' + LANG() + "\n\n" + JSON_IDEA
  );
}

// "Make it happen": break the idea into steps for another list
export function planPrompt(idea, target, lang) {
  const shape = target === "notes"
    ? '[{"title":"short action","description":"what exactly to do, with details"}]  (3 to 7 steps, in order)'
    : target === "shopping"
      ? '[{"name":"thing to buy","qty":"quantity or empty"}]  (only things to buy for it)'
      : '[{"name":"to-do or thing to pack","qty":""}]  (bookings, documents, things to bring)';
  return (
    "You are a smart family assistant. Turn this idea into concrete next steps.\n" +
    "Idea: \"" + idea.name + "\"" + (idea.note ? "\nDetails: \"" + idea.note + "\"" : "") + "\n\n" +
    "Think about what it really takes to make it happen, then list only useful, specific steps. No filler like \"plan it\" or \"enjoy\".\n" +
    "Write in " + langName(lang) + ", unless the idea itself is written in another language; then use that one.\n\n" +
    "Return ONLY a JSON array, no markdown: " + shape
  );
}

export function parseIdea(text) {
  try {
    const m = String(text || "").replace(/```json|```/g, "").match(/\{.*\}/s);
    if (!m) return null;
    let o; try { o = JSON.parse(m[0]); } catch { o = JSON.parse(m[0].replace(/\r?\n/g, "\\n")); }
    const title = String(o.title || "").trim(), pitch = String(o.pitch || "").trim();
    if (!title && !pitch) return null;
    return { title: title || pitch.split(/[.!?]/)[0].slice(0, 60), pitch, tag: IDEA_TAGS.some((t) => t.id === o.tag) ? o.tag : "other" };
  } catch { return null; }
}
export function localIdea(text) {
  const clean = String(text || "").trim().replace(/\s+/g, " ");
  if (!clean) return { title: "", pitch: "", tag: null };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  if (clean.length <= 60) return { title: cap(clean), pitch: "", tag: null };
  return { title: cap(clean.slice(0, 60).replace(/\s+\S*$/, "")) + "…", pitch: cap(clean), tag: null };
}

// Put items into another list (same scope), offline-safe like every other add
export function addToList(scope, kind, rows, by) {
  const now = Date.now();
  const fresh = rows.map((r, i) => ({
    name: r.name, qty: r.qty || "", emoji: r.emoji || "📝", done: false, added_by: by, done_by: null,
    list_type: kind, created_at: new Date(now - i).toISOString(), ...(r.extra || {}),
  }));
  if (scope === "my") {
    const key = myItemsKey(kind);
    let cur = []; try { cur = JSON.parse(localStorage.getItem(key)) || []; } catch {}
    localStorage.setItem(key, JSON.stringify([...fresh.map((f, i) => ({ ...f, id: `my-${now}-${i}-${Math.random().toString(36).slice(2, 6)}` })), ...cur]));
    return;
  }
  const familyId = getFamilyId();
  const ops = fresh.map((f) => ({ type: "insert", row: { ...f, id: newId(), family_id: familyId } }));
  ops.forEach((op) => enqueue({ kind, ...op }));
  writeCache(itemsCacheKey(kind), applyOps(readCache(itemsCacheKey(kind)) || [], ops));
  flush();
}

// Family votes, live
export function useIdeaVotes(enabled, userId) {
  const [votes, setVotes] = useState([]); // [{item_id, user_id}]
  useEffect(() => {
    if (!enabled) { setVotes([]); return; }
    let alive = true;
    const load = () => supabase.from("idea_votes").select("item_id, user_id").then(({ data }) => { if (alive && data) setVotes(data); });
    load();
    const ch = supabase.channel("idea-votes").on("postgres_changes", { event: "*", schema: "public", table: "idea_votes" }, load).subscribe();
    return () => { alive = false; supabase.removeChannel(ch); };
  }, [enabled, userId]);

  async function toggle(itemId) {
    if (isOffline()) throw Object.assign(new Error("offline"), { code: "offline" });
    const mine = votes.some((v) => v.item_id === itemId && v.user_id === userId);
    // show it straight away; the server confirms
    setVotes((vs) => mine ? vs.filter((v) => !(v.item_id === itemId && v.user_id === userId)) : [...vs, { item_id: itemId, user_id: userId }]);
    const { error } = mine
      ? await supabase.from("idea_votes").delete().eq("item_id", itemId).eq("user_id", userId)
      : await supabase.from("idea_votes").insert({ item_id: itemId, user_id: userId });
    if (error) { setVotes((vs) => mine ? [...vs, { item_id: itemId, user_id: userId }] : vs.filter((v) => !(v.item_id === itemId && v.user_id === userId))); throw error; }
  }
  const countFor = (id) => votes.filter((v) => v.item_id === id).length;
  const votedBy = (id) => votes.filter((v) => v.item_id === id).map((v) => v.user_id);
  const mineFor = (id) => votes.some((v) => v.item_id === id && v.user_id === userId);
  return { votes, toggle, countFor, votedBy, mineFor };
}
