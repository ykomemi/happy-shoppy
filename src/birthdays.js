// ─── BIRTHDAYS ───────────────────────────────────────────────────────────────
// A birthday is an item with bday_day (1-31), bday_month (1-12) and an
// optional bday_year. Everything below works on the local calendar day.
import { spokenHint, appLang, intlLocale } from "./langs";

const DAY = 86400000;
const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInMonth = (m, y = 2024) => new Date(y, m, 0).getDate(); // 2024: Feb has 29

// The date the birthday falls on in a given year (29 Feb → 28 Feb in short years)
function onYear(item, y) {
  const m = item.bday_month, d = item.bday_day;
  const day = m === 2 && d === 29 && !isLeap(y) ? 28 : d;
  return new Date(y, m - 1, day);
}

export const isBirthday = (it) => Number(it?.bday_day) > 0 && Number(it?.bday_month) > 0;

// Next occurrence (today counts) and how far away it is
export function nextBirthday(item, now = new Date()) {
  const today = sod(now);
  let date = onYear(item, today.getFullYear());
  if (date < today) date = onYear(item, today.getFullYear() + 1);
  const days = Math.round((date - today) / DAY);
  const age = item.bday_year ? date.getFullYear() - Number(item.bday_year) : null;
  return { date, days, age: age != null && age >= 0 ? age : null };
}

export function sortUpcoming(items, now = new Date()) {
  return items
    .filter(isBirthday)
    .map((it) => ({ item: it, ...nextBirthday(it, now) }))
    .sort((a, b) => a.days - b.days || a.item.name.localeCompare(b.item.name));
}

export const monthNames = (lang) =>
  Array.from({ length: 12 }, (_, i) => {
    const s = new Intl.DateTimeFormat(intlLocale(lang), { month: "long" }).format(new Date(2024, i, 1));
    return s.charAt(0).toUpperCase() + s.slice(1);
  });

// ─── voice ───────────────────────────────────────────────────────────────────
export function birthdayVoicePrompt(transcript) {
  const year = new Date().getFullYear();
  return (
    "You are a birthday-list assistant. Speech recognition captured: \"" + transcript + "\"\n\n" +
    "Extract every person's birthday mentioned. " + spokenHint(appLang()) + "\n" +
    "Return ONLY a JSON array, no other text:\n" +
    '[{"name":"Dana","day":14,"month":3,"year":1990,"note":null}]\n\n' +
    "Rules:\n" +
    "- name: the person as said (keep their language and spelling, capitalise it).\n" +
    "- day 1-31 and month 1-12 as numbers. Use null if not said.\n" +
    "- year: four digits only if a birth year was said. If they say an age (\"turns 41 this year\"), year = " + year + " minus the age. Otherwise null.\n" +
    "- note: anything else they said about the person (a gift idea, who they are), else null.\n" +
    "- If nothing usable was said, return []."
  );
}

// Offline / AI-down fallback: "Dana 14 de marzo 1990", "March 14 Dana", "14/3 Dana"
const MONTH_WORDS = {
  1: ["january", "jan", "enero", "gener"],
  2: ["february", "feb", "febrero", "febrer"],
  3: ["march", "mar", "marzo", "març"],
  4: ["april", "apr", "abril"],
  5: ["may", "mayo", "maig"],
  6: ["june", "jun", "junio", "juny"],
  7: ["july", "jul", "julio", "juliol"],
  8: ["august", "aug", "agosto", "agost"],
  9: ["september", "sep", "sept", "septiembre", "setiembre", "setembre"],
  10: ["october", "oct", "octubre"],
  11: ["november", "nov", "noviembre", "novembre"],
  12: ["december", "dec", "diciembre", "desembre"],
};
const FILLER = /\b(de|del|d'|el|la|en|on|the|of|is|es|és|born|nació|nacido|nacida|cumple|cumpleaños|aniversari|birthday|birthday's|is on|y|i|and)\b/gi;

export function parseSpokenBirthday(text) {
  let rest = ` ${(text || "").toLowerCase()} `;
  let day = null, month = null, year = null;
  const slash = rest.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/);
  if (slash) {
    day = +slash[1]; month = +slash[2];
    if (slash[3]) year = slash[3].length === 2 ? 1900 + +slash[3] + (+slash[3] < 30 ? 100 : 0) : +slash[3];
    rest = rest.replace(slash[0], " ");
  } else {
    for (const [m, words] of Object.entries(MONTH_WORDS)) {
      const re = new RegExp(`(^|[^\\p{L}])(${words.join("|")})(?=[^\\p{L}]|$)`, "u");
      const hit = rest.match(re);
      if (hit) { month = +m; rest = rest.replace(re, "$1 "); break; }
    }
    const y = rest.match(/\b(19\d{2}|20\d{2})\b/);
    if (y) { year = +y[1]; rest = rest.replace(y[0], " "); }
    const d = rest.match(/\b(\d{1,2})\b/);
    if (d) { day = +d[1]; rest = rest.replace(d[0], " "); }
  }
  if (!(month >= 1 && month <= 12)) month = null;
  if (!(day >= 1 && day <= 31)) day = null;
  const cleanName = rest.replace(FILLER, " ").replace(/[^\p{L}' ]/gu, " ").replace(/\s+/g, " ").trim();
  const name = cleanName.replace(/(^|\s)(\p{L})/gu, (_, s, c) => s + c.toUpperCase());
  return { name, day, month, year };
}

// ─── calendar (.ics) ─────────────────────────────────────────────────────────
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const esc = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

// A yearly all-day event with a reminder at 9:00 on the day
export function birthdayICS(item, { title, reminder }) {
  const start = nextBirthday(item).date;
  const end = new Date(start); end.setDate(end.getDate() + 1);
  const leapDay = item.bday_month === 2 && item.bday_day === 29;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Listas//Birthdays//EN", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:listas-bday-${item.id}@happy-shoppy.vercel.app`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(start)}`,
    `DTEND;VALUE=DATE:${ymd(end)}`,
    leapDay ? "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "RRULE:FREQ=YEARLY",
    `SUMMARY:${esc(title)}`,
    item.note ? `DESCRIPTION:${esc(item.note)}` : null,
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(reminder)}`, "TRIGGER:PT9H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean).join("\r\n") + "\r\n";
}

export async function addToCalendar(item, texts) {
  const ics = birthdayICS(item, texts);
  const fileName = (item.name || "birthday").replace(/[^\p{L}\p{N} _-]/gu, "").trim().replace(/\s+/g, "-") + "-birthday.ics";
  const file = new File([ics], fileName, { type: "text/calendar" });
  // iPhone home-screen apps can't download files; the share sheet offers Calendar
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (iOS && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: texts.title }); return "shared"; } catch { return "cancelled"; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}
