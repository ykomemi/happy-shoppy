// ─── NOTIFICATIONS ───────────────────────────────────────────────────────────
// The phone subscribes to web push once (push_subscriptions). The app then
// writes the reminders it wants into `reminders` (next 12 months), and the
// server sends them when due (api/push-tick.js, run every 5 minutes).
// Everything here works from what's already on the phone, including the
// private birthdays/holidays lists and the cached family notes.

import { supabase } from "./supabase";
import { nextBirthday, isBirthday } from "./birthdays";
import { loadPlaces, computeUpcoming, tagOf } from "./holidays";
import { intlLocale } from "./langs";

const PREF_KEY = "notify";
const SIG_KEY = "notify:sig";
export const NOTIFY_KINDS = ["birthdays", "holidays", "notes"];
const DAY = 86400000;

const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const loadNotify = () => ({ on: false, kinds: { birthdays: true, holidays: true, notes: true }, ...load(PREF_KEY, {}) });
export const saveNotify = (p) => save(PREF_KEY, p);

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

// What the settings screen should offer on this phone
export function pushStatus() {
  if (!pushSupported()) return isIOS() && !isStandalone() ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return loadNotify().on && Notification.permission === "granted" ? "on" : "off";
}

function b64ToBytes(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// Ask permission (must run from a tap), subscribe, store the phone's address
export async function enablePush(lang) {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "blocked" : "dismissed";
  const { data: key, error } = await supabase.rpc("vapid_public_key");
  if (error || !key) return "not-ready";
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
  const j = sub.toJSON();
  const { error: e2 } = await supabase.from("push_subscriptions")
    .upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, lang }, { onConflict: "endpoint" });
  if (e2) throw e2;
  saveNotify({ ...loadNotify(), on: true });
  localStorage.removeItem(SIG_KEY); // force a fresh sync
  return "on";
}

export async function disablePush() {
  saveNotify({ ...loadNotify(), on: false });
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      await sub.unsubscribe();
    }
  } catch (e) { console.warn("unsubscribe failed", e); }
}

// ─── what to remind ──────────────────────────────────────────────────────────
const at = (date, h, m = 0) => { const d = new Date(date); d.setHours(h, m, 0, 0); return d; };
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export async function buildReminders({ t, lang, kinds, now = new Date() }) {
  const out = [];
  const until = new Date(now.getTime() + 366 * DAY);
  const fmtWd = new Intl.DateTimeFormat(intlLocale(lang), { weekday: "long" });
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  if (kinds.birthdays) {
    for (const it of load("myListItems:birthdays", []).filter(isBirthday)) {
      // 9:00 on the day; if that has passed today, the next one is next year
      let { date, age } = nextBirthday(it, now);
      let fire = at(date, 9);
      if (fire <= now) {
        const later = nextBirthday(it, new Date(date.getTime() + DAY));
        date = later.date; age = later.age; fire = at(date, 9);
      }
      out.push({
        key: `bday:${it.id}:${isoDay(date)}`, kind: "birthdays", fire_at: fire,
        title: t("notify.bdayTitle", { name: it.name }),
        body: [age != null ? t("birthdays.turnsToday", { age }) : null, it.note].filter(Boolean).join(". "),
        url: "/?open=birthdays",
      });
    }
  }

  if (kinds.holidays) {
    const places = loadPlaces();
    const custom = load("myListItems:holidays", []);
    if (places.length || custom.length) {
      // 18:00 the evening before
      for (const e of await computeUpcoming(places, custom, lang, now)) {
        const first = e.start || e.date;
        const fire = at(new Date(first.getTime() - DAY), 18);
        if (fire <= now) continue;
        const tag = e.dayOff === false ? null : tagOf(first);
        out.push({
          key: `hday:${e.key}`, kind: "holidays", fire_at: fire,
          title: t("notify.hdayTitle", { name: e.name }),
          body: [cap(fmtWd.format(first)), tag && t(`holidays.tagLong.${tag}`), e.dayOff === false && t("holidays.notDayOffLong")].filter(Boolean).join(". "),
          url: "/?open=holidays",
        });
      }
    }
  }

  if (kinds.notes) {
    const notes = [...load("myListItems:notes", []), ...load("cache:family:notes:items", [])];
    for (const n of notes) {
      if (!n.remind_at || n.done) continue;   // checked notes don't remind
      const fire = new Date(n.remind_at);
      if (!(fire > now) || fire > until) continue;
      const [first, ...rest] = String(n.name || "").split("\n");
      out.push({
        key: `note:${n.id}:${fire.toISOString()}`, kind: "notes", fire_at: fire,
        title: "📝 " + first.slice(0, 80),
        body: String(n.note ?? rest.join(" ")).replace(/\s+/g, " ").trim().slice(0, 160),
        url: "/?open=notes",
      });
    }
  }
  return out.sort((a, b) => a.fire_at - b.fire_at).slice(0, 400);
}

// Replace this user's unsent reminders with the current set (skips if nothing changed)
export async function syncReminders({ user, t, lang, force = false }) {
  const pref = loadNotify();
  if (!user || !pref.on || !pushSupported() || Notification.permission !== "granted") return { skipped: true };
  const rows = await buildReminders({ t, lang, kinds: pref.kinds });
  const sig = JSON.stringify([user.id, rows.map((r) => [r.key, +r.fire_at, r.title, r.body])]);
  const last = load(SIG_KEY, null);
  if (!force && last && last.sig === sig && Date.now() - last.at < DAY) return { skipped: true, count: rows.length };

  const { error: delErr } = await supabase.from("reminders").delete().eq("user_id", user.id).is("sent_at", null).neq("kind", "test");
  if (delErr) throw delErr;
  if (rows.length) {
    const { error } = await supabase.from("reminders").upsert(
      rows.map((r) => ({
        id: `${user.id}:${r.key}`, user_id: user.id, kind: r.kind,
        fire_at: r.fire_at.toISOString(), title: r.title, body: r.body || null, url: r.url,
      })),
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (error) throw error;
  }
  save(SIG_KEY, { sig, at: Date.now() });
  return { count: rows.length };
}

// A test notification through the real server path (arrives within ~5 minutes)
export async function sendTest(user, t) {
  const { error } = await supabase.from("reminders").insert({
    id: `${user.id}:test:${Date.now()}`, user_id: user.id, kind: "test",
    fire_at: new Date().toISOString(), title: t("notify.testTitle"), body: t("notify.testBody"), url: "/",
  });
  if (error) throw error;
}

// Debounced sync after edits
let timer;
export function scheduleSync(args, delay = 2500) {
  clearTimeout(timer);
  timer = setTimeout(() => { syncReminders(args).catch((e) => console.warn("reminder sync failed", e)); }, delay);
}
