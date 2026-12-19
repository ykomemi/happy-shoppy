// ─── EXPENSES ────────────────────────────────────────────────────────────────
// Tags (categories), expense types, input parsing, money formatting, AI prompts.
import { amountIn, sumIn } from "./rates";
import { spokenHint, appLang, intlLocale } from "./langs";

export const CURRENCIES = ["EUR", "USD"];
export const EXPENSE_TYPES = ["online", "instore"];

// Fixed tag list for now. `soft` is the circle behind the emoji, `color` the bar.
export const CATEGORIES = [
  { id: "supermarket",   emoji: "🛒", color: "#D4A73D", soft: "#F6ECD0" },
  { id: "takeaway",      emoji: "🥡", color: "#E58A4E", soft: "#FBE6D7" },
  { id: "restaurants",   emoji: "🍽️", color: "#D9775F", soft: "#F9E1DA" },
  { id: "clothes",       emoji: "👕", color: "#B07CC6", soft: "#F0E4F6" },
  { id: "flights",       emoji: "✈️", color: "#7B8CE6", soft: "#E4E8FA" },
  { id: "transport",     emoji: "🚕", color: "#5AA9C8", soft: "#DDF0F7" },
  { id: "subscriptions", emoji: "🔁", color: "#6C7BD0", soft: "#E3E6F8" },
  { id: "bills",         emoji: "🧾", color: "#C9915A", soft: "#F5E7D8" },
  { id: "health",        emoji: "💊", color: "#E06666", soft: "#FBE3E1" },
  { id: "kids",          emoji: "🧸", color: "#E3A93B", soft: "#FAEFD6" },
  { id: "other",         emoji: "💳", color: "#8A8577", soft: "#EFEBE0" },
];
export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
export const categoryOf = (id) => CATEGORY_BY_ID[id] || CATEGORY_BY_ID.other;

// Keyword → tag (es / ca / en, common Spanish merchants)
const CATEGORY_WORDS = {
  supermarket: ["mercadona", "carrefour", "lidl", "aldi", "bonpreu", "bon preu", "condis", "consum", "caprabo", "eroski", "alcampo", "dia", "ametller", "supermercado", "supermercat", "supermarket", "super", "grocery", "groceries", "compra", "rewe", "edeka", "kaufland", "netto", "penny", "norma", "supermarkt", "einkauf", "lebensmittel", "dm-drogerie", "rossmann", "שופרסל", "רמי לוי", "ויקטורי", "יוחננוף", "كارفور", "لولو", "سوبرماركت", "بقالة"],
  takeaway: ["glovo", "uber eats", "ubereats", "just eat", "justeat", "deliveroo", "telepizza", "domino", "kebab", "take away", "takeaway", "para llevar", "per emportar", "burger king", "mcdonald", "kfc", "lieferando", "wolt", "imbiss", "döner", "doner", "lieferung", "וולט", "תן ביס", "משלוח", "طلبات", "توصيل"],
  restaurants: ["restaurante", "restaurant", "bar", "cafe", "café", "cafés", "cafes", "coffee", "starbucks", "esmorzar", "desayuno", "cafetería", "cafeteria", "menú", "menu del dia", "tapas", "brunch", "cena", "sopar", "dinner", "lunch", "comida", "gaststätte", "abendessen", "mittagessen", "frühstück", "bäckerei", "מסעדה", "בית קפה", "مطعم", "مقهى", "كافيه"],
  clothes: ["zara", "h&m", "primark", "mango", "pull&bear", "pull and bear", "bershka", "decathlon", "uniqlo", "massimo dutti", "ropa", "roba", "clothes", "zapatos", "sabates", "shoes", "kleidung", "schuhe", "בגדים", "נעליים", "ملابس", "أحذية"],
  // shown as "Travel": flights, stays and trips
  flights: ["vueling", "ryanair", "iberia", "easyjet", "el al", "lufthansa", "air europa", "flight", "vuelo", "vol ", "avión", "avio", "billete de avión",
    "hotel", "hostal", "airbnb", "booking.com", "trip", "travel", "viaje", "viatge", "vacaciones", "vacances", "holiday", "flug", "urlaub", "reise", "eurowings", "condor", "טיסה", "אל על", "מלון", "חופשה", "طيران", "فندق"],
  transport: ["taxi", "uber", "cabify", "bolt", "free now", "metro", "bus", "renfe", "tmb", "fgc", "rodalies", "gasolina", "gasolinera", "repsol", "cepsa", "parking", "aparcamiento", "peaje", "train", "tren", "deutsche bahn", "bahn", "bvg", "mvg", "hvv", "tankstelle", "aral", "shell", "fahrkarte", "zug", "מונית", "גט", "רכבת", "אוטובוס", "רב קו", "דלק", "סונול", "חניה", "تاكسي", "كريم", "بنزين", "وقود", "مترو", "حافلة"],
  subscriptions: ["netflix", "spotify", "hbo", "max", "disney", "prime video", "amazon prime", "apple", "icloud", "youtube", "chatgpt", "openai", "claude", "gym", "gimnasio", "gimnàs", "subscription", "suscripción", "subscripció", "dazn", "movistar+", "abo", "fitnessstudio", "mitgliedschaft", "מנוי", "اشتراك"],
  bills: ["luz", "llum", "agua", "aigua", "gas", "endesa", "naturgy", "iberdrola", "movistar", "vodafone", "orange", "digi", "yoigo", "fibra", "internet", "alquiler", "lloguer", "rent", "factura", "seguro", "assegurança", "insurance", "comunidad", "hipoteca", "electricity", "strom", "miete", "versicherung", "telekom", "nebenkosten", "rundfunkbeitrag", "חשמל", "ארנונה", "שכירות", "ועד בית", "ביטוח", "בזק", "פרטנר", "סלקום", "كهرباء", "إيجار", "فاتورة", "تأمين"],
  health: ["farmacia", "farmàcia", "pharmacy", "dentista", "dentist", "médico", "metge", "doctor", "clínica", "clinica", "hospital", "óptica", "optica", "fisio", "apotheke", "arzt", "zahnarzt", "praxis", "krankenhaus", "optiker", "סופר-פארם", "סופר פארם", "בית מרקחת", "מכבי", "כללית", "רופא", "صيدلية", "طبيب", "مستشفى", "عيادة"],
  kids: ["escola", "escuela", "colegio", "school", "futbol", "fútbol", "guardería", "guarderia", "llar d'infants", "juguetes", "joguines", "toys", "extraescolar", "campamento", "casal", "schule", "kita", "kindergarten", "spielzeug", "בית ספר", "צהרון", "חוג", "مدرسة", "روضة", "حضانة"],
};
const ONLINE_WORDS = ["amazon", "netflix", "spotify", "hbo", "disney", "apple", "icloud", "youtube", "chatgpt", "openai", "glovo", "uber eats", "just eat", "deliveroo", "aliexpress", "shein", "temu", "vueling", "ryanair", "iberia", "booking", "airbnb", "online"];

export function guessCategory(name) {
  const lower = " " + (name || "").toLowerCase() + " ";
  const words = lower.split(/[^\p{L}\p{N}&+']+/u).filter(Boolean);
  for (const [cat, keys] of Object.entries(CATEGORY_WORDS)) {
    for (const k of keys) {
      const kk = k.trim();
      if (kk.includes(" ") || /[^\p{L}\p{N}]/u.test(kk)) { if (lower.includes(kk)) return cat; }
      else if (words.some((w) => w === kk || (kk.length >= 5 && w.startsWith(kk)))) return cat;
    }
  }
  return "other";
}

export function guessType(name, category) {
  const lower = (name || "").toLowerCase();
  if (category === "subscriptions") return "online";
  if (ONLINE_WORDS.some((w) => lower.includes(w))) return "online";
  return null; // unknown — the user can set it
}

// "Mercadona 45,20" · "taxi 12€" · "€8.50 coffee" · "Zara 1.234,56" → { name, amount }
export function parseTypedExpense(text) {
  const raw = (text || "").trim();
  const re = /(?:[€$]\s*)?(\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})|\d{1,3}(?:,\d{3})*(?:\.\d{1,2})|\d+(?:[.,]\d{1,2})?)(?:\s*(?:€|eur(?:os?)?|\$|usd|dólares|dolares|dollars?))?/gi;
  let match, last = null;
  while ((match = re.exec(raw))) last = match;
  if (!last) return { name: raw, amount: null };
  const amount = toNumber(last[1]);
  const name = (raw.slice(0, last.index) + " " + raw.slice(last.index + last[0].length)).replace(/\s+/g, " ").trim();
  return { name: name || raw, amount: Number.isFinite(amount) && amount > 0 ? amount : null };
}

// Accepts "45,20", "45.20", "1.234,56", "1,234.56", "1 234,56"
export function toNumber(s) {
  if (typeof s === "number") return s;
  let t = String(s || "").replace(/[€$\s]/g, "");
  if (!t) return NaN;
  const lastComma = t.lastIndexOf(","), lastDot = t.lastIndexOf(".");
  if (lastComma > lastDot) t = t.replace(/\./g, "").replace(",", ".");
  else if (lastDot > lastComma && lastComma !== -1) t = t.replace(/,/g, "");
  else if (lastComma !== -1 && lastDot === -1) t = t.replace(",", ".");
  else if (lastDot !== -1 && /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ""); // "1.234" = thousands
  return Math.round(parseFloat(t) * 100) / 100;
}

export function fmtMoney(amount, currency = "EUR", lang = "en") {
  const n = Number(amount) || 0;
  try {
    return new Intl.NumberFormat(intlLocale(lang), { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  } catch {
    return (currency === "USD" ? "$" : "€") + n.toFixed(2);
  }
}

// Expenses happen on a day; spent_at falls back to created_at for safety
export const spentAt = (it) => new Date(it.spent_at || it.created_at || Date.now());

export function monthKey(d) { const x = new Date(d); return x.getFullYear() * 12 + x.getMonth(); }

// Spending per month (key = year*12 + month) in `currency`; other currencies converted at the ECB rate
export function monthTotals(items, currency) {
  const totals = new Map();
  for (const it of items) {
    const v = amountIn(it, currency);
    if (v == null) continue;
    const k = monthKey(spentAt(it));
    totals.set(k, (totals.get(k) || 0) + v);
  }
  return totals;
}

// Average of the months before `key`, from the first month with a spending, at most 12 months
export function averageBefore(totals, key) {
  const first = Math.min(...[...totals].filter(([, v]) => v > 0).map(([k]) => k));
  if (!Number.isFinite(first)) return null;
  const from = Math.max(first, key - 12);
  if (from >= key) return null;
  let sum = 0;
  for (let k = from; k < key; k++) sum += totals.get(k) || 0;
  return { value: sum / (key - from), count: key - from };
}

export function monthTotal(items, currency, ref = new Date()) {
  const k = monthKey(ref);
  return sumIn(items.filter((it) => monthKey(spentAt(it)) === k), currency).total;
}

// ─── AI prompts ──────────────────────────────────────────────────────────────
// "flights" is shown as Travel: any trip cost (flights, hotels, holiday bookings)
const CATS = CATEGORIES.map((c) => c.id === "flights" ? "flights (any travel: flights, hotels, trips)" : c.id).join(", ");
const SHAPE = '{"name":"short merchant or description","amount":12.5,"currency":"EUR or USD","category":"one of: ' + CATS + '","type":"online, instore or null","date":"YYYY-MM-DD or null"}';

export function expenseVoicePrompt(transcript, defaultCurrency) {
  return (
    "You are an expense-tracking assistant in Barcelona, Spain. Speech recognition captured: \"" + transcript + "\"\n\n" +
    spokenHint(appLang()) + " Extract EVERY expense mentioned (what was paid and how much).\n" +
    "- amount is a number (\"cuarenta y cinco con veinte\" → 45.2). Skip anything without an amount.\n" +
    "- currency: EUR unless they clearly say dollars; default " + defaultCurrency + ".\n" +
    "- category: best match. type: online if bought online/app/subscription, instore if in a shop/restaurant, else null.\n" +
    "- date: only if they say one (\"ayer\" = yesterday relative to today " + new Date().toISOString().slice(0, 10) + "), else null.\n" +
    "- Keep the name in the language spoken; do not translate.\n\n" +
    "Return ONLY a JSON array, no markdown: [" + SHAPE + "]. If none, return []."
  );
}

// A receipt (one expense) or a screenshot of a bank / payments app (several lines)
export function receiptPrompt(defaultCurrency, today = new Date()) {
  const d = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const y = new Date(today); y.setDate(y.getDate() - 1);
  return (
    "This image is a receipt, invoice or bill, OR a screenshot of a bank / payments app listing several transactions.\n" +
    "Return EVERY expense it shows:\n" +
    "- A single receipt, invoice or bill: ONE expense, its TOTAL actually paid (not subtotal, not VAT, not single lines).\n" +
    "- A list of transactions: one expense per payment line. Include pending ones. Skip incomes, refunds, top-ups, transfers received, and lines you can't read.\n" +
    "- name: the merchant or company as written, short (e.g. \"Mercadona\", \"Taxi Llic. 4051\"). Never words like Pending or Completed.\n" +
    "- amount: positive number with 2 decimals.\n" +
    "- currency: as shown (EUR or USD), default " + defaultCurrency + ".\n" +
    "- date: YYYY-MM-DD. Today is " + d(today) + "; lines under \"Today\" are today, under \"Yesterday\" are " + d(y) + "; day headers apply to the lines below them. null if unknown.\n" +
    "- category: best match. type: online for web/app payments, subscriptions and e-invoices, instore for shops, taxis, cafés and till receipts, else null.\n\n" +
    "Return ONLY a JSON array, no markdown: [" + SHAPE + "]. If it shows no expense, return []."
  );
}
