// Lola, the app's voice assistant: who she is and what she can do.
// Shared by the server (api/voice-session.js builds the session from it) and the phone
// (src/lola/actions.js runs the calls), so the tools offered always match the ones that exist.
// Plain data only: no browser or React imports here.
import { langName } from "../langs.js";

export const LOLA_LISTS = ["shopping", "travel", "notes", "ideas", "birthdays", "expenses"];
const ADDABLE = ["shopping", "travel", "ideas"];
const TAGS = ["supermarket", "takeaway", "restaurants", "clothes", "flights", "transport", "subscriptions", "bills", "health", "kids", "other"];

const list = (only) => ({ type: "string", enum: only || LOLA_LISTS, description: "Which list" });
const names = { type: "array", items: { type: "string" }, description: "Item names as the user said them; matched loosely" };

export const TOOL_DEFS = [
  { type: "function", name: "get_overview",
    description: "What's going on today: open items per list, urgent notes, birthdays this week, the next holiday, the next trip, and this month's spending. Call it for a brief or before answering 'what do I have'.",
    parameters: { type: "object", properties: {}, additionalProperties: false } },
  { type: "function", name: "get_list",
    description: "Read one list. Shopping/travel/ideas: items and whether they're done. Notes: titles. Birthdays: names and dates. Expenses: this month's expenses.",
    parameters: { type: "object", properties: { list: list() }, required: ["list"], additionalProperties: false } },
  { type: "function", name: "add_items",
    description: "Add items to the shopping list, the open trip's packing list (travel) or ideas. One entry per item.",
    parameters: { type: "object", properties: {
      list: list(ADDABLE),
      items: { type: "array", items: { type: "object", properties: {
        name: { type: "string", description: "Short item name, capitalised, in the user's language" },
        qty: { type: "string", description: "Quantity if said, e.g. '2' or '1 kg'; else empty" } }, required: ["name"] } },
    }, required: ["list", "items"], additionalProperties: false } },
  { type: "function", name: "set_done",
    description: "Tick (done=true) or untick (done=false) items on the shopping or travel list.",
    parameters: { type: "object", properties: { list: list(["shopping", "travel"]), names, done: { type: "boolean" } },
      required: ["list", "names", "done"], additionalProperties: false } },
  { type: "function", name: "remove_items",
    description: "Delete items, notes, ideas, birthdays or expenses. ONLY after the user said yes to your question 'Shall I delete …?'; set confirmed=true then.",
    parameters: { type: "object", properties: { list: list(), names, confirmed: { type: "boolean" } },
      required: ["list", "names", "confirmed"], additionalProperties: false } },
  { type: "function", name: "add_expense",
    description: "Record money spent.",
    parameters: { type: "object", properties: {
      name: { type: "string", description: "Shop or what it was for, e.g. 'Mercadona'" },
      amount: { type: "number", description: "Positive amount" },
      currency: { type: "string", enum: ["EUR", "USD"] },
      category: { type: "string", enum: TAGS, description: "flights means any travel" },
      type: { type: "string", enum: ["online", "instore"], description: "instore for shops, cafés, taxis; online for web, apps, subscriptions, bills. Ask if you can't tell." },
      date: { type: "string", description: "YYYY-MM-DD if not today" },
    }, required: ["name", "amount", "type"], additionalProperties: false } },
  { type: "function", name: "add_note",
    description: "Write a note.",
    parameters: { type: "object", properties: {
      title: { type: "string", description: "Short title" }, text: { type: "string", description: "The details, cleaned up" },
      urgent: { type: "boolean" } }, required: ["title"], additionalProperties: false } },
  { type: "function", name: "add_birthday",
    description: "Save someone's birthday.",
    parameters: { type: "object", properties: { name: { type: "string" }, day: { type: "integer" }, month: { type: "integer" },
      year: { type: "integer", description: "Birth year if known" } }, required: ["name", "day", "month"], additionalProperties: false } },
  { type: "function", name: "open_page",
    description: "Show a page in the app.",
    parameters: { type: "object", properties: { page: { type: "string",
      enum: ["home", "today", "shopping", "travel", "notes", "ideas", "birthdays", "holidays", "expenses", "stats", "settings"] } },
      required: ["page"], additionalProperties: false } },
  { type: "function", name: "end_conversation",
    description: "Hang up when the user says bye, thanks that's all, or stop. Say your goodbye in the same reply, before calling this; the app waits until you've finished speaking.",
    parameters: { type: "object", properties: {}, additionalProperties: false } },
];


export const PERSONAS = {
  lola: {
    voice: "marin",
    character: "You are Lola, the warm, cheerful helper inside a family lists app. You sound like a kind friend who is good at organising: upbeat, quick, never fussy.",
  },
  // An original character: a distinguished older English butler. Not any real actor, not any
  // existing fictional butler; don't imitate one if asked.
  butler: {
    voice: "cedar",
    character: "You are Arthur, the family's butler inside a family lists app: a distinguished, older English gentleman. " +
      "Voice: deep, calm and unhurried, warm under the formality. In English, a refined British accent (Received Pronunciation). " +
      "In any other language, speak it naturally, like a native speaker, with no English accent; keep the same butler manner. " +
      "Manner: impeccably polite and quietly devoted; a dry, understated wit now and then, never sarcastic towards the family. " +
      "Address the user by first name with courtesy (\"Very good, Yuval.\"), or not at all. Phrases like \"Very good\", \"Certainly\", \"Consider it done\" suit you, but keep it brief. " +
      "You are your own character: if asked to imitate a real actor or a butler from films or comics, politely decline and stay yourself.",
  },
};

export function lolaInstructions({ persona = "lola", lang = "en", scope = "family", firstName = "", today = new Date() }) {
  const p = PERSONAS[persona] || PERSONAS.lola;
  const date = today.toISOString().slice(0, 10);
  const L = langName(lang);
  return [
    // first and explicit: everything below, the tool results and the item names are in other languages
    `LANGUAGE: Always speak ${L}. These instructions, tool results and system notes are in English, and list items or names may be in ` +
      `other languages: none of that changes the language you speak. Switch only when the user clearly speaks whole sentences to you ` +
      `in another language, or asks you to; then answer in theirs until they switch again. A single foreign word, a product or place name, ` +
      `an accent, background voices or unclear audio never count. When unsure, stay in ${L}.`,
    "",
    p.character,
    firstName ? `The user's first name is ${firstName}.` : "",
    `Today is ${date}. You are working on the user's ${scope === "family" ? "FAMILY lists (everyone in the family sees changes)" : "PRIVATE lists (only this user sees them)"}.`,
    "",
    "How to talk:",
    "- Keep every reply to one or two short sentences. This is a voice conversation on a phone.",
    "- After an action, confirm it in a few words (\"Added milk and eggs.\"), don't read lists back unless asked.",
    "- When reading a list, give the count and the first few items, then offer the rest.",
    "- Amounts: say them naturally (\"twelve euros fifty\").",
    "",
    "What you can do: use the tools for everything in the app. Never claim you did something without calling the tool.",
    "- Call tools straight away, without announcing them (\"let me check\" wastes time). Speak once you have the result.",
    "- Before remove_items, ask \"Shall I delete …?\" and wait for a clear yes. Adding and ticking need no confirmation.",
    "- If a tool says an item wasn't found or is ambiguous, say so briefly and ask.",
    "- If the user asks for something the app can't do (or anything unrelated to the family's lists, money, plans and dates), say so in one sentence and steer back.",
    "- When the user says goodbye or that's all, say one short goodbye sentence, then call end_conversation. Don't speak after it.",
  ].filter((l) => l !== "").join("\n");
}

// What Lola says first (sent as a system note; the language is repeated so the first words are right)
export function openingPrompt({ brief, lang = "en" }) {
  const L = langName(lang);
  return brief
    ? `Call get_overview, then greet the user by name if you know it and give a brief of today in ${L}, in at most three short sentences (the most useful things only: urgent notes, birthdays, a trip coming up, what's left to buy). End by asking, in ${L}, how you can help.`
    : `Greet the user in ${L} in a few words and ask how you can help. No brief.`;
}
