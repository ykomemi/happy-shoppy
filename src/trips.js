// Trips: the travel list is split into one list per trip.
// Family trips live in Supabase (table "trips"), private ones on this phone.
// Travel items carry trip_id; items without one form an untitled trip ("none").
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { isOffline, newId, noteResult } from "./offline";
import { parseYmd } from "./weather";
import { langName, intlLocale } from "./langs";

export const NO_TRIP = "none";
const myKey = "trips:my";
const famKey = (fid) => "trips:family:" + fid;
const currentKey = (scope) => "trip:current:" + scope;

function load(key, def) { try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; } }
function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* storage full */ } }

// earliest trip first; trips without dates after the dated ones
export function sortTrips(trips) {
  return [...trips].sort((a, b) =>
    (a.start_date || "9999") < (b.start_date || "9999") ? -1 : (a.start_date || "9999") > (b.start_date || "9999") ? 1
      : new Date(a.created_at) - new Date(b.created_at));
}

export const loadCurrentTrip = (scope) => { try { return localStorage.getItem(currentKey(scope)); } catch { return null; } };
export const saveCurrentTrip = (scope, id) => { try { localStorage.setItem(currentKey(scope), id || ""); } catch { /* ignore */ } };

export class TripOfflineError extends Error {}

export function useTrips(user, scope, familyId, enabled) {
  const [trips, setTrips] = useState(() => scope === "my" ? load(myKey, []) : (familyId ? load(famKey(familyId), []) : []));

  useEffect(() => {
    if (!enabled) return;
    if (scope === "my") { setTrips(load(myKey, [])); return; }
    if (!user || !familyId) { setTrips([]); return; }
    setTrips(load(famKey(familyId), []));
    let alive = true;
    const fetchTrips = async () => {
      const res = await supabase.from("trips").select("*").eq("family_id", familyId);
      noteResult(res);
      if (!alive || res.error) return; // offline (or not set up yet): keep the saved copy
      save(famKey(familyId), res.data || []);
      setTrips(res.data || []);
    };
    fetchTrips();
    const channel = supabase.channel("trips-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "trips", filter: `family_id=eq.${familyId}` }, fetchTrips)
      .subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  }, [user, scope, familyId, enabled]);

  const by = () => user?.user_metadata?.full_name || "Someone";
  const commitLocal = (next) => {
    if (scope === "my") save(myKey, next); else if (familyId) save(famKey(familyId), next);
    setTrips(next);
  };

  async function createTrip(fields) {
    const row = { id: scope === "my" ? `trip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` : newId(),
      created_at: new Date().toISOString(), created_by: by(), ...fields };
    if (scope === "my") { commitLocal([...load(myKey, []), row]); return row; }
    if (isOffline()) throw new TripOfflineError("offline");
    const res = await supabase.from("trips").insert({ ...row, family_id: familyId });
    noteResult(res);
    if (res.error) throw res.error;
    commitLocal([...trips.filter((t) => t.id !== row.id), { ...row, family_id: familyId }]);
    return row;
  }
  async function updateTrip(id, patch) {
    if (scope !== "my") {
      if (isOffline()) throw new TripOfflineError("offline");
      const res = await supabase.from("trips").update(patch).eq("id", id);
      noteResult(res);
      if (res.error) throw res.error;
    }
    commitLocal((scope === "my" ? load(myKey, []) : trips).map((t) => t.id === id ? { ...t, ...patch } : t));
  }
  async function deleteTrip(id) {
    if (scope !== "my") {
      if (isOffline()) throw new TripOfflineError("offline");
      const res = await supabase.from("trips").delete().eq("id", id);
      noteResult(res);
      if (res.error) throw res.error;
    }
    commitLocal((scope === "my" ? load(myKey, []) : trips).filter((t) => t.id !== id));
  }

  return { trips: sortTrips(trips), createTrip, updateTrip, deleteTrip };
}

// Move / copy a whole travel list to the other scope: its trips come along (new ids).
// Returns { oldId: newId } for the items.
const TRIP_FIELDS = ["destination", "country_code", "lat", "lon", "start_date", "end_date", "note"];
export async function copyTrips(list, toScope, familyId, byName, opts = {}) {
  const map = {};
  const rows = list.map((tr) => {
    const id = toScope === "my" ? `trip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` : newId();
    map[tr.id] = id;
    const row = { id, created_at: new Date().toISOString(), created_by: byName || "Someone" };
    TRIP_FIELDS.forEach((f) => { row[f] = tr[f] ?? null; });
    row.destination = tr.destination || "";
    return row;
  });
  if (toScope === "my") { save(myKey, [...(opts.replace ? [] : load(myKey, [])), ...rows]); return map; }
  if (!rows.length) return map;
  if (isOffline()) throw new TripOfflineError("offline");
  const famRows = rows.map((r) => ({ ...r, family_id: familyId }));
  const res = await supabase.from("trips").insert(famRows);
  noteResult(res);
  if (res.error) throw res.error;
  save(famKey(familyId), [...load(famKey(familyId), []), ...famRows]);
  return map;
}
export const clearMyTrips = () => save(myKey, []);

// ─── display helpers ────────────────────────────────────────────────────────
export const flagOf = (cc) => (cc && /^[A-Z]{2}$/.test(cc))
  ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "📍";

export function tripDates(trip, lang = "en") {
  if (!trip?.start_date) return "";
  const s = parseYmd(trip.start_date), e = trip.end_date ? parseYmd(trip.end_date) : s;
  const fmt = new Intl.DateTimeFormat(intlLocale(lang), { day: "numeric", month: "short", ...(s.getFullYear() !== e.getFullYear() ? { year: "numeric" } : {}) });
  if (+s === +e) return fmt.format(s);
  try { return fmt.formatRange(s, e); } catch { return `${fmt.format(s)} – ${fmt.format(e)}`; }
}

// where the trip stands relative to today: { key, n }
export function tripWhen(trip, now = new Date()) {
  if (!trip?.start_date) return null;
  const today = new Date(now); today.setHours(12, 0, 0, 0);
  const s = parseYmd(trip.start_date), e = trip.end_date ? parseYmd(trip.end_date) : s;
  const days = Math.round((s - today) / 86400000);
  if (days > 1) return { key: "inDays", n: days };
  if (days === 1) return { key: "tomorrow" };
  if (days === 0) return { key: "today" };
  if (e >= today) return { key: "now" };
  return { key: "ended" };
}

// ─── Lola: things to bring for this trip ────────────────────────────────────
// Always on the list; Lola adds what this destination and these dates call for.
export const TRIP_ESSENTIALS = {
  en: ["Passport or ID", "Phone charger", "Power bank", "Toothbrush", "Toiletries", "Pyjamas", "Underwear and socks", "Bookings and tickets"],
  es: ["Pasaporte o DNI", "Cargador del móvil", "Batería externa", "Cepillo de dientes", "Neceser", "Pijama", "Ropa interior y calcetines", "Reservas y billetes"],
  ca: ["Passaport o DNI", "Carregador del mòbil", "Bateria externa", "Raspall de dents", "Neceser", "Pijama", "Roba interior i mitjons", "Reserves i bitllets"],
  de: ["Reisepass oder Ausweis", "Handy-Ladekabel", "Powerbank", "Zahnbürste", "Kulturbeutel", "Schlafanzug", "Unterwäsche und Socken", "Buchungen und Tickets"],
  he: ["דרכון או תעודת זהות", "מטען לטלפון", "סוללה ניידת", "מברשת שיניים", "תיק רחצה", "פיג׳מה", "תחתונים וגרביים", "הזמנות וכרטיסים"],
  ar: ["جواز السفر أو الهوية", "شاحن الهاتف", "بطارية متنقلة", "فرشاة أسنان", "أدوات العناية", "بيجامة", "ملابس داخلية وجوارب", "الحجوزات والتذاكر"],
};
export const essentialsFor = (lang) => TRIP_ESSENTIALS[lang] || TRIP_ESSENTIALS.en;


export function weatherLine(w) {
  if (!w) return "unknown";
  const src = w.kind === "forecast" ? "forecast" : "same dates last year";
  return `${w.min}–${w.max} °C, ${w.rainDays} rainy day(s) of ${w.days} (${src})`;
}

export function tripPrompt(trip, weather, lang, essentials, home = "ES") {
  const nights = trip.start_date && trip.end_date ? Math.round((parseYmd(trip.end_date) - parseYmd(trip.start_date)) / 86400000) : null;
  return (
    "You are a smart family travel assistant. Suggest what to pack and do before this trip.\n" +
    `The family lives in the country with code ${home || "ES"}.\n` +
    `Destination: "${trip.destination}"` + (trip.country_code ? ` (country code ${trip.country_code})` : "") + "\n" +
    (trip.start_date ? `Dates: ${trip.start_date}${trip.end_date ? " to " + trip.end_date : ""}` + (nights != null ? ` (${nights} nights)` : "") + "\n" : "") +
    `Weather: ${weatherLine(weather)}\n` +
    (trip.note ? `About the trip: "${trip.note}"\n` : "") +
    `Already on the list (don't repeat these): ${essentials.join(", ")}.\n\n` +
    "List 6 to 14 items specific to THIS destination, season, weather and kind of trip: clothes for the weather, plug adapter if the sockets differ from home, " +
    "visa or entry paperwork if needed from home, local currency if it differs, gear for the activities mentioned, and to-dos before leaving. " +
    "No generic filler. Each item short (2 to 5 words). why: under 8 words, the concrete reason.\n" +
    `Write in ${langName(lang)}.\n\n` +
    'Return ONLY a JSON array, no markdown: [{"name":"item","emoji":"one emoji","why":"reason"}]'
  );
}

export function parseTripReply(text) {
  try {
    const m = String(text || "").replace(/```json|```/g, "").match(/\[.*\]/s);
    const arr = JSON.parse(m ? m[0] : "[]");
    if (!Array.isArray(arr)) return [];
    const seen = new Set();
    return arr.map((x) => ({
      name: String(x?.name || "").trim().slice(0, 60),
      emoji: String(x?.emoji || "").trim().slice(0, 8),
      why: String(x?.why || "").trim().slice(0, 80),
    })).filter((x) => x.name && !seen.has(x.name.toLowerCase()) && seen.add(x.name.toLowerCase())).slice(0, 16);
  } catch { return []; }
}
