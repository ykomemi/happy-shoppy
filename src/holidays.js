// ─── HOLIDAYS ────────────────────────────────────────────────────────────────
// Public holidays come from the date-holidays library (offline, regional and
// city level, names in en/es/ca). It is big, so it is only imported when needed.
// The user's own days are items in myListItems:holidays with hday_date
// ("YYYY-MM-DD") and hday_yearly (true = every year on that day/month).

import { useEffect, useMemo, useState } from "react";

const CONFIG_KEY = "holidaysConfig";
const CACHE_KEY = "holidaysUpcoming";
const DAY = 86400000;
const WINDOW_DAYS = 366;

const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

// places: [{ country: "ES", state?: "CT", region?: "B" }]
export const loadPlaces = () => load(CONFIG_KEY, { places: [] }).places || [];
export const savePlaces = (places) => save(CONFIG_KEY, { places });

export const flagOf = (cc) =>
  String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

export const countryName = (cc, lang) => {
  try { return new Intl.DisplayNames([lang], { type: "region" }).of(cc) || cc; } catch { return cc; }
};

const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
export const daysFrom = (date, now = new Date()) => Math.round((sod(date) - sod(now)) / DAY);

// Fri/Mon: long weekend · Tue/Thu: a bridge day makes it one · Sat/Sun: falls on the weekend
export function tagOf(date) {
  const wd = date.getDay();
  if (wd === 1 || wd === 5) return "long";
  if (wd === 2 || wd === 4) return "bridge";
  if (wd === 0 || wd === 6) return "weekend";
  return null;
}

// Next date a custom day happens (yearly ones roll over; one-offs may be past → null)
export function customNext(item, now = new Date()) {
  if (!item?.hday_date) return null;
  const base = fromKey(item.hday_date);
  const today = sod(now);
  if (!item.hday_yearly) return base >= today ? base : null;
  const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const on = (y) => new Date(y, base.getMonth(), base.getMonth() === 1 && base.getDate() === 29 && !leap(y) ? 28 : base.getDate());
  let d = on(today.getFullYear());
  if (d < today) d = on(today.getFullYear() + 1);
  return d;
}

let libPromise;
const loadLib = () => (libPromise ||= import("date-holidays").then((m) => m.default || m));

// Everything in the next 12 months, merged across places, sorted
export async function computeUpcoming(places, custom, lang, now = new Date()) {
  const today = sod(now);
  const until = new Date(today.getTime() + WINDOW_DAYS * DAY);
  const byKey = new Map();
  if (places.length) {
    const Holidays = await loadLib();
    for (const p of places) {
      const hd = new Holidays();
      hd.init(p.country, p.state || undefined, p.region || undefined, { languages: [lang], types: ["public"] });
      for (const y of [today.getFullYear(), today.getFullYear() + 1]) {
        for (const h of hd.getHolidays(y, lang) || []) {
          if (h.type !== "public") continue;
          const date = fromKey(h.date.slice(0, 10));
          if (date < today || date > until) continue;
          const key = dayKey(date) + "|" + h.name.toLowerCase();
          const prev = byKey.get(key);
          if (prev) { if (!prev.countries.includes(p.country)) prev.countries.push(p.country); }
          else byKey.set(key, { key, date, name: h.name, countries: [p.country], custom: false });
        }
      }
    }
  }
  for (const it of custom) {
    const date = customNext(it, now);
    if (!date || date > until) continue;
    byKey.set("c:" + it.id, { key: "c:" + it.id, date, name: it.name, countries: [], custom: true, item: it });
  }
  const list = [...byKey.values()].sort((a, b) => a.date - b.date || a.name.localeCompare(b.name));
  save(CACHE_KEY, { lang, at: Date.now(), list: list.map((e) => ({ d: dayKey(e.date), n: e.name })) });
  return list;
}

// Home card: read what the list page computed last time (no big import on launch)
export function cachedUpcoming(now = new Date()) {
  const c = load(CACHE_KEY, null);
  const today = sod(now);
  return (c?.list || []).map((e) => ({ name: e.n, date: fromKey(e.d) })).filter((e) => e.date >= today);
}
export function cacheIsStale(lang) {
  const c = load(CACHE_KEY, null);
  return !c || c.lang !== lang || Date.now() - c.at > 7 * DAY;
}
export function refreshCache(lang) {
  const places = loadPlaces();
  const custom = load("myListItems:holidays", []);
  if (!places.length && !custom.length) return Promise.resolve([]);
  return computeUpcoming(places, custom, lang);
}

// Region choices for the picker
export async function regionsOf(country, state, lang) {
  const Holidays = await loadLib();
  const hd = new Holidays();
  const pick = (o) => Object.entries(o || {}).map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name, lang));
  return state ? pick(hd.getRegions(country, state, lang)) : pick(hd.getStates(country, lang));
}
export async function supportedCountries(lang) {
  const Holidays = await loadLib();
  return Object.keys(new Holidays().getCountries(lang) || {})
    .map((code) => ({ code, name: countryName(code, lang) }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
}

export function placeLabel(p, lang, names = {}) {
  return [countryName(p.country, lang), names.state, names.region].filter(Boolean).join(", ");
}

// React hook: entries for the list page
export function useHolidayEntries(places, custom, lang, enabled) {
  const [state, setState] = useState({ loading: true, entries: [] });
  const sig = useMemo(() => JSON.stringify([places, custom.map((c) => [c.id, c.name, c.hday_date, c.hday_yearly]), lang]), [places, custom, lang]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    computeUpcoming(places, custom, lang)
      .then((entries) => alive && setState({ loading: false, entries }))
      .catch((e) => { console.warn("holidays failed", e); alive && setState({ loading: false, entries: [] }); });
    return () => { alive = false; };
  }, [sig, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

// ─── calendar (.ics): one all-day event, reminder 18:00 the evening before ────
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const esc = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

export function holidayICS(entry, { title, reminder }) {
  const end = new Date(entry.date); end.setDate(end.getDate() + 1);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const yearly = entry.custom && entry.item?.hday_yearly;
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Listas//Holidays//EN", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:listas-holiday-${encodeURIComponent(entry.key)}@happy-shoppy.vercel.app`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(entry.date)}`,
    `DTEND;VALUE=DATE:${ymd(end)}`,
    yearly ? "RRULE:FREQ=YEARLY" : null,
    `SUMMARY:${esc(title)}`,
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(reminder)}`, "TRIGGER:-PT6H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean).join("\r\n") + "\r\n";
}

export async function saveICS(ics, baseName, title) {
  const fileName = (baseName || "holiday").replace(/[^\p{L}\p{N} _-]/gu, "").trim().replace(/\s+/g, "-") + ".ics";
  const file = new File([ics], fileName, { type: "text/calendar" });
  if (/iPad|iPhone|iPod/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return "shared"; } catch { return "cancelled"; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}
