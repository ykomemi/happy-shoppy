// Weather for a trip, from Open-Meteo (free, no key, called from the phone).
// - The trip starts within 16 days: the real forecast for the trip's days.
// - Further out (or already over): last year's weather on the same dates, labelled as such.
// Results are kept on the phone for 6 hours.

const DAY = 86400000;
const FORECAST_DAYS = 16;
const CACHE_MS = 6 * 3600 * 1000;

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseYmd = (s) => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d, 12); };
const sod = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x; };

// Place search for the trip form
export async function searchPlaces(name, lang = "en") {
  const q = String(name || "").trim();
  if (q.length < 2) return [];
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=${lang}&format=json`);
  if (!r.ok) throw new Error("geocoding " + r.status);
  const data = await r.json();
  return (data.results || []).map((p) => ({
    name: p.name, region: p.admin1 || "", country: p.country || "", country_code: (p.country_code || "").toUpperCase() || null,
    lat: p.latitude, lon: p.longitude,
  }));
}

// WMO weather codes → one emoji, worst first when summarising
const CODE_EMOJI = [
  [[95, 96, 99], "⛈️"], [[71, 73, 75, 77, 85, 86], "🌨️"], [[61, 63, 65, 66, 67, 80, 81, 82], "🌧️"],
  [[51, 53, 55, 56, 57], "🌦️"], [[45, 48], "🌫️"], [[3], "☁️"], [[2], "⛅"], [[1], "🌤️"], [[0], "☀️"],
];
export const emojiOf = (code) => (CODE_EMOJI.find(([codes]) => codes.includes(code)) || [null, "🌡️"])[1];
function summaryCode(codes) {
  // the most common, but rain or snow on at least a third of the days wins
  const counts = new Map(); codes.forEach((c) => counts.set(c, (counts.get(c) || 0) + 1));
  for (const [group] of CODE_EMOJI.slice(0, 3)) {
    const n = codes.filter((c) => group.includes(c)).length;
    if (n && n >= codes.length / 3) return group.find((c) => codes.includes(c));
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

export async function tripWeather(trip, now = new Date()) {
  if (trip?.lat == null || trip?.lon == null || !trip.start_date) return null;
  const start = parseYmd(trip.start_date), end = trip.end_date ? parseYmd(trip.end_date) : start;
  const today = sod(now);
  const key = `weather:${trip.lat.toFixed(2)},${trip.lon.toFixed(2)}:${trip.start_date}:${trip.end_date || ""}`;
  try { const c = JSON.parse(localStorage.getItem(key)); if (c && Date.now() - c.at < CACHE_MS) return c.w; } catch { /* no cache */ }

  const lastForecast = new Date(today.getTime() + (FORECAST_DAYS - 1) * DAY);
  let w = null;
  if (end >= today && start <= lastForecast) {
    const from = start < today ? today : start, to = end > lastForecast ? lastForecast : end;
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${trip.lat}&longitude=${trip.lon}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&start_date=${ymd(from)}&end_date=${ymd(to)}`);
    if (!r.ok) throw new Error("forecast " + r.status);
    const d = (await r.json()).daily || {};
    if (d.time?.length) w = {
      kind: "forecast", days: d.time.length,
      min: Math.round(Math.min(...d.temperature_2m_min)), max: Math.round(Math.max(...d.temperature_2m_max)),
      rainDays: (d.precipitation_probability_max || []).filter((p) => p >= 50).length,
      code: summaryCode(d.weather_code || []),
    };
  } else {
    // same dates a year earlier; for a trip already over, the dates themselves
    const shift = (dt) => { const x = new Date(dt); x.setFullYear(x.getFullYear() - (end < today ? 0 : 1)); return x; };
    let from = shift(start), to = shift(end);
    const latest = new Date(today.getTime() - 6 * DAY); // the archive is a few days behind
    if (to > latest) to = latest;
    if (from > to) return null;
    const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${trip.lat}&longitude=${trip.lon}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&start_date=${ymd(from)}&end_date=${ymd(to)}`);
    if (!r.ok) throw new Error("archive " + r.status);
    const d = (await r.json()).daily || {};
    const mins = (d.temperature_2m_min || []).filter((x) => x != null), maxs = (d.temperature_2m_max || []).filter((x) => x != null);
    if (mins.length) w = {
      kind: end < today ? "past" : "lastYear", days: mins.length,
      min: Math.round(Math.min(...mins)), max: Math.round(Math.max(...maxs)),
      rainDays: (d.precipitation_sum || []).filter((p) => p >= 1).length,
      code: summaryCode((d.weather_code || []).filter((x) => x != null)),
    };
  }
  try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), w })); } catch { /* storage full */ }
  return w;
}

export { ymd };
