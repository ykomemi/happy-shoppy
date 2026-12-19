// Import expenses from a spreadsheet: CSV/TSV (bank exports) or Excel .xlsx.
// Finds the date, description, amount (or debit/credit) and category columns by their names
// in Spanish, Catalan or English, or by what the values look like when there is no header.
// Income is skipped, amounts like "1.234,56 €" or "(20.00)" are understood, and rows that are
// already in the list are left out.

import { CATEGORY_BY_ID, guessCategory } from "./expenses";

export const MAX_ROWS = 1000;
const MAX_BYTES = 5 * 1024 * 1024;

const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

const ROLES = {
  date: ["fecha", "fecha operacion", "fecha valor", "f valor", "f operacion", "date", "data", "dia", "day", "transaction date", "booking date", "posted", "fecha contable", "data operacio", "data valor", "datum", "buchungstag", "buchungsdatum", "wertstellung", "valuta", "valutadatum"],
  name: ["concepto", "descripcion", "description", "comercio", "merchant", "detalle", "details", "payee", "beneficiario", "movimiento", "texto", "memo", "establecimiento", "concepte", "descripcio", "observaciones", "mas datos", "comentario", "nombre", "name", "item", "gasto", "expense", "title", "titulo", "verwendungszweck", "beschreibung", "empfanger", "auftraggeber empfanger", "zahlungsempfanger", "buchungstext", "handler", "bezeichnung"],
  amount: ["importe", "amount", "cantidad", "monto", "total", "import", "precio", "price", "euros", "eur", "valor", "value", "cost", "coste", "spent", "gastado", "betrag", "betrag eur", "umsatz", "preis", "summe"],
  debit: ["cargo", "cargos", "debe", "debit", "debito", "withdrawal", "withdrawals", "money out", "paid out", "salida", "carrec", "soll", "lastschrift", "ausgang"],
  credit: ["abono", "abonos", "haber", "credit", "credito", "deposit", "deposits", "money in", "paid in", "entrada", "ingreso", "ingresos", "haben", "gutschrift", "eingang"],
  category: ["categoria", "category", "tag", "etiqueta", "categoria gasto", "tipo de gasto", "group", "grupo", "kategorie"],
  currency: ["moneda", "currency", "divisa", "moneda importe", "wahrung"],
};
const SKIP = ["saldo", "balance", "disponible", "available", "kontostand"];

// Columns about the account, not the spending: the holder's name, card or account numbers
const HOLDER = /\b(titular|holder|cardholder|payer|ordenante|cuenta|account|iban|tarjeta|card|numero|number|nif|dni|konto|kontonummer|karte|kartennummer|inhaber)\b/;
const isHolder = (header) => HOLDER.test(norm(header)) && !/\b(merchant|comercio|concepto|description|descripcion|payee|beneficiario)\b/.test(norm(header));

function roleOf(header) {
  const h = norm(header);
  if (!h || SKIP.some((s) => h === s || h.startsWith(s + " "))) return null;
  if (isHolder(header)) return "holder";
  for (const [role, names] of Object.entries(ROLES)) if (names.includes(h)) return role;
  // looser: "importe (eur)", "fecha de la operacion", "descripcion del movimiento"
  for (const [role, names] of Object.entries(ROLES)) if (names.some((n) => n.length > 3 && (h.startsWith(n + " ") || h.endsWith(" " + n)))) return role;
  return null;
}

// ─── reading the file ────────────────────────────────────────────────────────
// Returns the file's sheets: [{ name, rows }]. A CSV is one sheet; an Excel file can have several tabs.
export async function readSheets(file) {
  if (file.size > MAX_BYTES) throw Object.assign(new Error("too big"), { code: "size" });
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (ext === "xlsx") {
    // single-thread build: no worker file to ship, and a family budget sheet is small
    const { default: readXlsx } = await import("read-excel-file/universal-single-thread");
    const sheets = await readXlsx(await file.arrayBuffer());
    return sheets
      .map(({ sheet, data }) => ({ name: String(sheet), rows: (data || []).map((r) => r.map((c) => (c == null ? "" : c))) }))
      .filter((s) => s.rows.some((r) => r.some((c) => String(c).trim())));
  }
  if (["csv", "tsv", "txt"].includes(ext) || /text|csv/.test(file.type)) return [{ name: file.name, rows: parseDelimited(await readText(file)) }];
  throw Object.assign(new Error("format"), { code: "format" });
}

async function readText(file) {
  const buf = await file.arrayBuffer();
  let text = new TextDecoder("utf-8").decode(buf);
  // Spanish banks still export Windows-1252: é, ñ and € come out broken in UTF-8
  if (text.includes("�")) { try { text = new TextDecoder("windows-1252").decode(buf); } catch { /* keep utf-8 */ } }
  return text.replace(/^﻿/, "");
}

export function parseDelimited(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 20);
  const score = (d) => lines.reduce((s, l) => s + (l.split(d).length - 1), 0);
  const delim = ["\t", ";", ","].reduce((best, d) => (score(d) > score(best) ? d : best), ";");
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

// ─── values ──────────────────────────────────────────────────────────────────
export function parseAmount(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = String(v ?? "").trim();
  if (!s) return null;
  // letters other than a currency mean this is text that happens to contain a number ("Tienda 3", "2x")
  if (/[a-z]/i.test(s.replace(/\b(eur|euros?|usd|gbp)\b/gi, ""))) return null;
  let neg = /^\(.*\)$/.test(s) || /^-|-$|^−/.test(s.replace(/\s/g, ""));
  s = s.replace(/[^\d.,]/g, "");
  if (!s || !/\d/.test(s)) return null;
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    // the later one is the decimal mark: 1.234,56 or 1,234.56
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // 12,50 → decimal; 1,234 → thousands
    s = /,\d{3}$/.test(s) && s.split(",").length > 1 && !/,\d{1,2}$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

// dd/mm vs mm/dd: decided once per column from the values (Spain by default)
function dateOrder(values) {
  let dayFirst = 0, monthFirst = 0;
  for (const v of values) {
    const m = String(v).match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
    if (!m) continue;
    if (+m[1] > 12) dayFirst++;
    if (+m[2] > 12) monthFirst++;
  }
  return monthFirst > dayFirst ? "mdy" : "dmy";
}

export function parseDate(v, order = "dmy") {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate(), 12);
  if (typeof v === "number" && v > 20000 && v < 80000) { // Excel day number
    const d = new Date(Math.round((v - 25569) * 86400000));
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12);
  }
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    let y = +m[3]; if (y < 100) y += 2000;
    return order === "mdy" ? valid(y, +m[1], +m[2]) : valid(y, +m[2], +m[1]);
  }
  return null;
}
const valid = (y, mo, d) => {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const x = new Date(y, mo - 1, d, 12);
  return x.getMonth() === mo - 1 ? x : null;
};

// ─── columns ─────────────────────────────────────────────────────────────────
function findColumns(rows) {
  // a header row: the first of the top 15 rows that names at least two things we know
  for (let i = 0; i < Math.min(15, rows.length); i++) {
    const cols = {}, names = [];
    rows[i].forEach((h, c) => { const r = roleOf(h); if (r === "name") names.push(c); if (r && cols[r] == null) cols[r] = c; });
    const known = Object.keys(cols).length;
    if (known >= 2 && (cols.amount != null || cols.debit != null)) {
      cols.name = pickDescription(rows[i], rows.slice(i + 1), names, cols);
      return { cols, start: i + 1 };
    }
  }
  // no header: guess from the values
  const sample = rows.slice(0, 30);
  const width = Math.max(...sample.map((r) => r.length));
  const share = (c, test) => sample.filter((r) => test(r[c])).length / sample.length;
  const cols = {};
  for (let c = 0; c < width; c++) {
    if (cols.date == null && share(c, (v) => parseDate(v)) > 0.6) cols.date = c;
  }
  for (let c = 0; c < width; c++) {
    if (c === cols.date) continue;
    if (cols.amount == null && share(c, (v) => parseAmount(v) != null && !parseDate(v)) > 0.6) cols.amount = c;
  }
  // the text column with the most different values (a holder's name repeats on every row)
  let best = -1, bestScore = 0;
  for (let c = 0; c < width; c++) {
    if (c === cols.date || c === cols.amount) continue;
    const vals = sample.map((r) => String(r[c] ?? "").trim()).filter((v) => /[a-z]/i.test(v));
    const distinct = new Set(vals.map((v) => v.toLowerCase())).size;
    if (distinct <= 1 && sample.length > 2) continue;
    const score = distinct * 100 + vals.reduce((a, v) => a + v.length, 0) / Math.max(1, vals.length);
    if (score > bestScore) { bestScore = score; best = c; }
  }
  if (best >= 0) cols.name = best;
  return cols.amount != null ? { cols, start: 0 } : null;
}

// Which column says what the money went on. Banks often have several text columns (account holder,
// concept, more details): prefer the concept-like ones, and never a column that repeats one value
// on every row (the account holder's name). Unnamed text columns are candidates too.
const SHOP_FIRST = ["merchant", "merchant name", "comercio", "establecimiento", "payee", "payee name", "beneficiario", "nombre comercio", "comerc"];
const DESC_FIRST = ["concepto", "descripcion", "description", "comercio", "merchant", "establecimiento", "beneficiario", "payee", "detalle", "details", "concepte", "descripcio", "movimiento", "memo", "texto"];
function pickDescription(header, data, named, cols) {
  const used = new Set([cols.date, cols.amount, cols.debit, cols.credit, cols.category, cols.currency].filter((c) => c != null));
  const sample = data.slice(0, 200);
  const width = Math.max(header.length, ...sample.map((r) => r.length));
  const candidates = new Set(named);
  for (let c = 0; c < width; c++) if (!used.has(c) && roleOf(header[c]) == null && !SKIP.some((s) => norm(header[c]).startsWith(s))) candidates.add(c);
  let best = null, bestScore = -1;
  for (const c of candidates) {
    if (isHolder(header[c])) continue;
    const vals = sample.map((r) => String(r[c] ?? "").trim()).filter((v) => /[a-z]/i.test(v));
    if (vals.length < sample.length * 0.5) continue;           // mostly empty or numbers
    const distinct = new Set(vals.map((v) => v.toLowerCase())).size;
    if (distinct <= 1 || (vals.length >= 6 && distinct / vals.length < 0.2)) continue; // the same text on every row
    const h = norm(header[c]);
    // a shop's name (Merchant, Comercio…) reads better than a bank's sentence (Concepto, Description)
    const rank = SHOP_FIRST.includes(h) ? 4 : DESC_FIRST.indexOf(h) >= 0 ? 3 : named.includes(c) ? 2 : 1;
    const score = rank * 1000 + Math.min(999, distinct);
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best ?? named[0] ?? cols.name;
}

// Category text in the file → one of ours (by id, by the app's names, or by guessing from the words)
function mapCategory(text, labels) {
  const n = norm(text);
  if (!n) return null;
  if (CATEGORY_BY_ID[n]) return n;
  for (const [id, label] of Object.entries(labels)) if (norm(label) === n) return id;
  const g = guessCategory(text);
  return g && g !== "other" ? g : null;
}

// ─── rows → expenses ─────────────────────────────────────────────────────────
// existing: the list's items (for duplicates); labels: { categoryId: name in the app's language }
// override: { name, amount, date } column indexes picked by the person in the preview
export function toExpenses(rows, { existing = [], defaultCurrency = "EUR", labels = {}, today = new Date(), override = null } = {}) {
  const found = findColumns(rows) || (override?.amount != null ? { cols: {}, start: 0 } : null);
  if (!found) return { error: "columns", columns: describeColumns(rows, 0) };
  const cols = { ...found.cols };
  const { start } = found;
  if (override) for (const k of ["name", "amount", "date"]) if (override[k] != null) cols[k] = override[k] === -1 ? null : override[k];
  if (override && override.amount != null) { delete cols.debit; delete cols.credit; }
  const data = rows.slice(start).filter((r) => r.some((c) => String(c).trim()));
  const order = cols.date != null ? dateOrder(data.map((r) => r[cols.date])) : "dmy";
  const amounts = data.map((r) => (cols.amount != null ? parseAmount(r[cols.amount]) : null));
  const hasNeg = amounts.some((a) => a < 0), hasPos = amounts.some((a) => a > 0);

  const seen = new Set(existing.map((it) => dupKey(it.name, it.amount, new Date(it.spent_at || it.created_at))));
  const out = [];
  const skipped = { income: 0, unreadable: 0, duplicates: 0, overLimit: 0 };
  data.forEach((r, i) => {
    let amount;
    if (cols.debit != null || cols.credit != null) {
      const debit = cols.debit != null ? parseAmount(r[cols.debit]) : null;
      const credit = cols.credit != null ? parseAmount(r[cols.credit]) : null;
      if (debit) amount = Math.abs(debit);
      else if (credit) { skipped.income++; return; }
      else if (amounts[i] != null) amount = amounts[i];
    } else amount = amounts[i];
    if (amount == null || amount === 0) { skipped.unreadable++; return; }
    if (cols.debit == null && hasNeg && hasPos && amount > 0) { skipped.income++; return; } // bank export: + is money in
    amount = Math.round(Math.abs(amount) * 100) / 100;
    const date = cols.date != null ? parseDate(r[cols.date], order) : today;
    if (!date) { skipped.unreadable++; return; }
    const name = String(cols.name != null ? r[cols.name] : "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!name) { skipped.unreadable++; return; }
    const key = dupKey(name, amount, date);
    if (seen.has(key)) { skipped.duplicates++; return; }
    seen.add(key);
    if (out.length >= MAX_ROWS) { skipped.overLimit++; return; }
    const cur = cols.currency != null ? String(r[cols.currency]).toUpperCase().trim() : "";
    const fileCat = cols.category != null ? r[cols.category] : "";
    out.push({
      name, amount, spent_at: date.toISOString(),
      currency: cur === "USD" || cur === "EUR" ? cur : defaultCurrency,
      category: mapCategory(fileCat, labels) || mapCategory(name, labels),
    });
  });
  return { rows: out.sort((a, b) => b.spent_at.localeCompare(a.spent_at)), skipped, cols, columns: describeColumns(rows, start) };
}

// The file's columns for the preview's pickers: header (or "Column C") and a sample value
function describeColumns(rows, start) {
  const header = start > 0 ? rows[start - 1] : null;
  const data = rows.slice(start, start + 30);
  const width = Math.max(header ? header.length : 0, ...data.map((r) => r.length));
  return Array.from({ length: width }, (_, c) => {
    const sample = data.map((r) => r[c]).find((v) => String(v ?? "").trim()) ?? "";
    const shown = sample instanceof Date ? sample.toISOString().slice(0, 10) : String(sample).trim().slice(0, 28);
    return { index: c, title: String(header?.[c] ?? "").trim() || "Column " + String.fromCharCode(65 + (c % 26)), sample: shown };
  });
}

const dupKey = (name, amount, date) => [
  String(name || "").toLowerCase().trim(), Number(amount).toFixed(2),
  date instanceof Date && !Number.isNaN(date.getTime()) ? `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}` : "",
].join("|");

// For expenses read from a photo: is this one already in the list? Same day and amount,
// and the same name (or names that start with the same word, as apps shorten them).
export function alreadyAdded(existing) {
  const keys = new Set(existing.map((it) => dupKey(it.name, it.amount, new Date(it.spent_at || it.created_at))));
  const firstWord = (n) => String(n || "").toLowerCase().trim().split(/[^\p{L}\p{N}]+/u)[0] || "";
  const loose = new Set(existing.map((it) => dupKey(firstWord(it.name), it.amount, new Date(it.spent_at || it.created_at))));
  return (r) => keys.has(dupKey(r.name, r.amount, new Date(r.spent_at))) || loose.has(dupKey(firstWord(r.name), r.amount, new Date(r.spent_at)));
}

// The spendings we couldn't place go to Lola in small batches, so a long reply can't get cut off
// and one failed batch doesn't lose the rest. Names → category ids.
export const SORT_BATCH = 40;
export const SORT_MAX = 400;
export function categoryPrompt(names) {
  const ids = Object.keys(CATEGORY_BY_ID).map((id) => id === "flights" ? "flights (any travel: flights, hotels, trips)" : id).join(", ");
  return `Sort these spendings from a bank statement into categories. Categories: ${ids}. Reply with JSON only: {"<name>": "<category>"}. Use "other" when unsure.\n` +
    names.map((n) => "- " + n).join("\n");
}
export function parseCategoryReply(text) {
  const m = String(text || "").match(/\{[\s\S]*\}/);
  if (!m) return {};
  try {
    const o = JSON.parse(m[0]);
    return Object.fromEntries(Object.entries(o).filter(([, v]) => CATEGORY_BY_ID[v]));
  } catch { return {}; }
}
