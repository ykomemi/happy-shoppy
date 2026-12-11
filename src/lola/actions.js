// What Lola's tool calls actually do. Every change goes through the same storage as the app:
// private lists in this phone's storage, family lists through the offline queue (so they work
// offline and sync like a tap would). Results are short JSON for Lola to talk about.
import { myItemsKey } from "../kinds";
import { enqueue, applyOps, flush, newId, readCache, writeCache, itemsCacheKey } from "../offline";
import { getFamilyId } from "../family";
import { getEmojiFor } from "../emoji";
import { categoryOf, CATEGORY_BY_ID, guessCategory, guessType, spentAt, monthKey } from "../expenses";
import { sumIn } from "../rates";
import { nextBirthday, isBirthday } from "../birthdays";
import { cachedUpcoming } from "../holidays";
import { sortTrips, tripWhen, NO_TRIP } from "../trips";

// ─── storage ────────────────────────────────────────────────────────────────
const parse = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

export function readList(scope, kind) {
  if (scope === "my") return parse(myItemsKey(kind), []);
  return readCache(itemsCacheKey(kind)) || [];
}

// tell open pages to reload this list
const changed = (scope, kind) => window.dispatchEvent(new CustomEvent("lists:changed", { detail: { scope, kind } }));

function applyChange(scope, kind, ops) {
  if (!ops.length) return;
  if (scope === "my") {
    localStorage.setItem(myItemsKey(kind), JSON.stringify(applyOps(readList("my", kind), ops)));
  } else {
    ops.forEach((op) => enqueue({ kind, ...op }));
    writeCache(itemsCacheKey(kind), applyOps(readCache(itemsCacheKey(kind)) || [], ops));
    flush();
  }
  changed(scope, kind);
}

function insertRows(scope, kind, rows, by) {
  const now = Date.now();
  const ops = rows.map((r, i) => ({ type: "insert", row: {
    id: scope === "my" ? `my-${now}-${i}-${Math.random().toString(36).slice(2, 6)}` : newId(),
    ...(scope === "my" ? {} : { family_id: getFamilyId() }),
    qty: "", done: false, added_by: by, done_by: null, list_type: kind,
    created_at: new Date(now - i).toISOString(), ...r,
  } }));
  applyChange(scope, kind, ops);
  return ops.map((o) => o.row);
}

// ─── matching what was said to what's on the list ───────────────────────────
export const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const titleOf = (it) => String(it.name || "").split("\n")[0];

export function matchNames(items, said) {
  const found = [], notFound = [], ambiguous = [];
  for (const s of said || []) {
    const q = fold(s);
    if (!q) continue;
    const exact = items.filter((it) => fold(titleOf(it)) === q);
    const starts = items.filter((it) => fold(titleOf(it)).startsWith(q));
    const has = items.filter((it) => fold(titleOf(it)).includes(q) || q.includes(fold(titleOf(it))));
    const hits = exact.length ? exact : starts.length ? starts : has;
    if (hits.length === 1 || (exact.length && hits.length >= 1)) found.push(hits[0]);
    else if (!hits.length) notFound.push(s);
    else ambiguous.push({ said: s, options: hits.slice(0, 4).map(titleOf) });
  }
  return { found: [...new Map(found.map((f) => [f.id, f])).values()], notFound, ambiguous };
}

// ─── trips: travel items go to the open trip, or the next one ──────────────
function tripsOf(scope) {
  const fid = getFamilyId();
  return sortTrips(scope === "my" ? parse("trips:my", []) : fid ? parse("trips:family:" + fid, []) : []);
}
function currentTrip(scope) {
  const trips = tripsOf(scope);
  const sel = localStorage.getItem("trip:current:" + scope);
  return trips.find((t) => t.id === sel) || trips.find((t) => tripWhen(t)?.key !== "ended") || null;
}

// ─── the tools ──────────────────────────────────────────────────────────────
const short = (arr, n = 8) => ({ count: arr.length, first: arr.slice(0, n) });
const dayISO = (s) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null; const [y, m, d] = s.split("-").map(Number); const dt = new Date(y, m - 1, d, 12); return dt <= new Date() ? dt.toISOString() : null; };

export function makeActions(ctx) {
  // ctx: { scope, currency, by, lang, open(page), end(), openKind }
  const { scope } = ctx;
  const list = (kind) => readList(scope, kind);
  const open = (kind) => list(kind).filter((i) => !i.done);
  const travelItems = () => {
    const trip = currentTrip(scope);
    const all = list("travel");
    return trip ? all.filter((i) => i.trip_id === trip.id) : all;
  };

  return {
    get_overview() {
      const now = new Date();
      const k = monthKey(now);
      const exp = list("expenses");
      const thisMonth = sumIn(exp.filter((i) => monthKey(spentAt(i)) === k), ctx.currency);
      const lastMonth = sumIn(exp.filter((i) => monthKey(spentAt(i)) === k - 1), ctx.currency);
      const notes = open("notes");
      const bdays = list("birthdays").filter(isBirthday).map((b) => ({ name: b.name, ...nextBirthday(b, now) }))
        .filter((b) => b.days <= 7).sort((a, b) => a.days - b.days)
        .map((b) => ({ name: b.name, in_days: b.days, turns: b.age }));
      const hol = cachedUpcoming(now)[0];
      const trip = currentTrip(scope);
      const packing = trip ? list("travel").filter((i) => i.trip_id === trip.id) : [];
      return {
        lists_are: scope === "family" ? "family" : "private",
        shopping: short(open("shopping").map(titleOf), 6),
        urgent_notes: notes.filter((n) => n.category === "urgent").map(titleOf).slice(0, 4),
        open_notes: notes.length,
        birthdays_this_week: bdays,
        next_holiday: hol ? { name: hol.name, in_days: Math.round((new Date(hol.start).setHours(12) - new Date(now).setHours(12)) / 86400000) } : null,
        next_trip: trip ? { destination: trip.destination, when: tripWhen(trip, now), packed: `${packing.filter((i) => i.done).length} of ${packing.length}` } : null,
        spending_this_month: { total: thisMonth.total, last_month: lastMonth.total, currency: ctx.currency },
        open_ideas: open("ideas").length,
      };
    },

    get_list({ list: kind }) {
      if (kind === "expenses") {
        const k = monthKey(new Date());
        const rows = list("expenses").filter((i) => monthKey(spentAt(i)) === k).sort((a, b) => spentAt(b) - spentAt(a));
        return { month_total: sumIn(rows, ctx.currency).total, currency: ctx.currency, count: rows.length,
          latest: rows.slice(0, 10).map((i) => ({ name: i.name, amount: Number(i.amount), currency: i.currency || "EUR", tag: categoryOf(i.category).id, date: spentAt(i).toISOString().slice(0, 10) })) };
      }
      if (kind === "birthdays") {
        const rows = list("birthdays").filter(isBirthday).map((b) => ({ name: b.name, ...nextBirthday(b) })).sort((a, b) => a.days - b.days);
        return { count: rows.length, next: rows.slice(0, 8).map((b) => ({ name: b.name, date: b.date.toISOString().slice(0, 10), in_days: b.days, turns: b.age })) };
      }
      const rows = kind === "travel" ? travelItems() : list(kind);
      const trip = kind === "travel" ? currentTrip(scope) : null;
      return {
        ...(trip ? { trip: trip.destination } : {}),
        to_do: short(rows.filter((i) => !i.done).map((i) => titleOf(i) + (i.qty ? ` (${i.qty})` : "")), 15),
        done: short(rows.filter((i) => i.done).map(titleOf), 5),
        ...(kind === "notes" ? { urgent: rows.filter((i) => i.category === "urgent" && !i.done).map(titleOf) } : {}),
      };
    },

    add_items({ list: kind, items = [] }) {
      if (!["shopping", "travel", "ideas"].includes(kind)) return { error: "can't add to that list this way" };
      const clean = items.map((x) => ({ name: String(x?.name || "").trim().slice(0, 80), qty: String(x?.qty || "").trim().slice(0, 20) })).filter((x) => x.name).slice(0, 30);
      if (!clean.length) return { error: "nothing to add" };
      const have = new Set(open(kind).map((i) => fold(titleOf(i))));
      const fresh = clean.filter((x) => !have.has(fold(x.name)));
      const trip = kind === "travel" ? currentTrip(scope) : null;
      insertRows(scope, kind, fresh.map((x) => ({
        name: x.name, qty: x.qty, emoji: kind === "ideas" ? "💡" : getEmojiFor(x.name, kind),
        ...(kind === "ideas" ? { note: null, category: null, stage: "idea" } : {}),
        ...(trip ? { trip_id: trip.id } : {}),
      })), ctx.by);
      ctx.openKind?.(kind);
      return { added: fresh.map((x) => x.name), already_on_list: clean.filter((x) => have.has(fold(x.name))).map((x) => x.name), ...(trip ? { trip: trip.destination } : {}) };
    },

    set_done({ list: kind, names = [], done = true }) {
      if (!["shopping", "travel"].includes(kind)) return { error: "only shopping and travel items can be ticked" };
      const m = matchNames(kind === "travel" ? travelItems() : list(kind), names);
      applyChange(scope, kind, m.found.map((it) => ({ type: "update", id: it.id, patch: { done: !!done, done_by: done ? ctx.by : null } })));
      ctx.openKind?.(kind);
      return { [done ? "ticked" : "unticked"]: m.found.map(titleOf), not_found: m.notFound, ambiguous: m.ambiguous };
    },

    remove_items({ list: kind, names = [], confirmed }) {
      if (confirmed !== true) return { error: "ask the user to confirm first, then call again with confirmed=true" };
      const m = matchNames(kind === "travel" ? travelItems() : list(kind), names);
      if (m.ambiguous.length) return { deleted: [], ambiguous: m.ambiguous, not_found: m.notFound };
      applyChange(scope, kind, m.found.map((it) => ({ type: "delete", id: it.id })));
      return { deleted: m.found.map(titleOf), not_found: m.notFound };
    },

    add_expense({ name, amount, currency, category, type, date }) {
      const n = Number(amount);
      const nm = String(name || "").trim().slice(0, 80);
      if (!nm || !(n > 0) || n > 1e7) return { error: "need a name and a positive amount" };
      const cat = CATEGORY_BY_ID[category] ? category : guessCategory(nm);
      const row = {
        name: nm, amount: Math.round(n * 100) / 100, currency: currency === "USD" ? "USD" : currency === "EUR" ? "EUR" : ctx.currency,
        spent_at: dayISO(date) || new Date().toISOString(), category: cat,
        expense_type: ["online", "instore"].includes(type) ? type : guessType(nm, cat), note: null, emoji: categoryOf(cat).emoji,
      };
      insertRows(scope, "expenses", [row], ctx.by);
      ctx.openKind?.("expenses");
      return { added: { name: row.name, amount: row.amount, currency: row.currency, tag: cat } };
    },

    add_note({ title, text, urgent }) {
      const tt = String(title || "").trim().slice(0, 120);
      if (!tt) return { error: "need a title" };
      insertRows(scope, "notes", [{ name: tt, note: String(text || "").trim().slice(0, 2000) || null, emoji: "📝", category: urgent ? "urgent" : null }], ctx.by);
      ctx.openKind?.("notes");
      return { added: tt, urgent: !!urgent };
    },

    add_birthday({ name, day, month, year }) {
      const nm = String(name || "").trim().slice(0, 60);
      const d = parseInt(day, 10), m = parseInt(month, 10), y = year ? parseInt(year, 10) : null;
      if (!nm || !(d >= 1 && d <= 31) || !(m >= 1 && m <= 12)) return { error: "need a name, day and month" };
      insertRows(scope, "birthdays", [{ name: nm, emoji: "🎂", bday_day: d, bday_month: m, bday_year: y && y > 1900 && y <= new Date().getFullYear() ? y : null, note: null }], ctx.by);
      ctx.openKind?.("birthdays");
      return { added: nm, day: d, month: m };
    },

    open_page({ page }) { ctx.open?.(page); return { shown: page }; },
    end_conversation() { ctx.end?.(); return { ok: true }; }, // the voice module waits for the goodbye to finish
  };
}

export async function runTool(actions, name, argsJson) {
  let args = {};
  try { args = JSON.parse(argsJson || "{}"); } catch { return { error: "bad arguments" }; }
  const fn = actions[name];
  if (!fn) return { error: "unknown tool " + name };
  try { return await fn(args); } catch (e) { console.error("lola tool", name, e); return { error: "that didn't work" }; }
}

export { NO_TRIP };
