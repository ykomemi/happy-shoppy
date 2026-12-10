// ─── OFFLINE SUPPORT ─────────────────────────────────────────────────────────
// 1. A copy of every family list is kept on the phone (cacheKey).
// 2. Family changes are applied locally first and queued in an outbox that is
//    replayed in order whenever the connection is available.
// 3. A tiny store tracks whether we are offline and how many changes wait.
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

const OUTBOX = "outbox:v1";

function load(key, def) {
  try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; }
}
function persist(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

export const itemsCacheKey = (kind) => `cache:family:${kind}:items`;
export const historyCacheKey = (kind) => `cache:family:${kind}:history`;
export const readCache = (key) => load(key, null);
export const writeCache = (key, rows) => persist(key, rows);

export function newId() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
}

// The saved sign-in, read synchronously so the app can open without network
export function storedUser() {
  try {
    const raw = localStorage.getItem(supabase.auth.storageKey);
    const s = raw ? JSON.parse(raw) : null;
    return s?.user && s?.refresh_token ? s.user : null;
  } catch { return null; }
}

// ── connection status store ─────────────────────────────────────────────────
let state = { netDown: false, online: typeof navigator === "undefined" ? true : navigator.onLine, pending: load(OUTBOX, []).length };
const subs = new Set();
function set(patch) {
  const next = { ...state, ...patch };
  if (next.netDown === state.netDown && next.online === state.online && next.pending === state.pending) return;
  state = next;
  subs.forEach((fn) => fn(state));
}
export const isOffline = () => !state.online || state.netDown;
export function useNet() {
  const [s, setS] = useState(state);
  useEffect(() => { subs.add(setS); setS(state); return () => subs.delete(setS); }, []);
  return { offline: !s.online || s.netDown, pending: s.pending };
}

// A failed request with status 0 means the network is unreachable.
// 401/403 can happen while the sign-in token is being refreshed: retry later too.
export const isNetworkError = (res) => !!res?.error && (res.status === 0 || res.status === undefined || !navigator.onLine);
const isRetryable = (res) => isNetworkError(res) || [401, 403, 408, 429].includes(res.status) || res.status >= 500;

export function noteResult(res) {
  if (!res) return;
  if (isNetworkError(res)) set({ netDown: true });
  else if (!res.error) set({ netDown: false });
}

// ── outbox ──────────────────────────────────────────────────────────────────
// op: { opId, kind, type: "insert" | "insertMany" | "update" | "delete" | "deleteMany", row?, rows?, id?, ids?, patch? }
// insertMany carries up to INSERT_CHUNK rows in one request (imports, restoring a list)
export const pendingOps = (kind) => load(OUTBOX, []).filter((op) => !kind || op.kind === kind);

export function enqueue(op) {
  const box = load(OUTBOX, []);
  box.push({ opId: newId(), ...op });
  persist(OUTBOX, box);
  set({ pending: box.length });
}

// Replays pending changes on top of a list (server data or cached copy)
export function applyOps(rows, ops) {
  let out = [...(rows || [])];
  for (const op of ops) {
    if (op.type === "insert") {
      if (!out.some((r) => r.id === op.row.id)) out = [op.row, ...out];
    } else if (op.type === "insertMany") {
      const have = new Set(out.map((r) => r.id));
      out = [...op.rows.filter((r) => !have.has(r.id)), ...out];
    } else if (op.type === "update") {
      out = out.map((r) => (r.id === op.id ? { ...r, ...op.patch } : r));
    } else if (op.type === "delete") {
      out = out.filter((r) => r.id !== op.id);
    } else if (op.type === "deleteMany") {
      const gone = new Set(op.ids);
      out = out.filter((r) => !gone.has(r.id));
    }
  }
  return out;
}

let flushing = null;
const listeners = new Set();
export const onFlushed = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const INSERT_CHUNK = 100;

async function send(op) {
  if (op.type === "insert") return supabase.from("items").insert(op.row);
  // rows already sent (a retry after a lost reply) are skipped instead of failing the whole chunk
  if (op.type === "insertMany") return supabase.from("items").upsert(op.rows, { onConflict: "id", ignoreDuplicates: true });
  if (op.type === "update") return supabase.from("items").update(op.patch).eq("id", op.id);
  if (op.type === "delete") return supabase.from("items").delete().eq("id", op.id);
  if (op.type === "deleteMany") return supabase.from("items").delete().in("id", op.ids);
  return { error: null, status: 200 };
}

// Sends queued changes in order. Stops at the first network failure and keeps
// the rest for the next attempt.
export function flush() {
  if (flushing) return flushing;
  const run = async () => {
    let sent = 0;
    while (true) {
      const box = load(OUTBOX, []);
      if (!box.length) break;
      if (!navigator.onLine) { set({ online: false }); break; }
      const op = box[0];
      let res;
      try { res = await send(op); } catch (e) { res = { error: e, status: 0 }; }
      noteResult(res);
      const duplicate = res.error && (res.status === 409 || res.error.code === "23505");
      if (res.error && !duplicate && isRetryable(res)) break;
      if (res.error && !duplicate) console.warn("Dropping change the server rejected", op, res.error);
      const rest = load(OUTBOX, []).filter((o) => o.opId !== op.opId);
      persist(OUTBOX, rest);
      set({ pending: rest.length });
      sent++;
    }
    if (sent) listeners.forEach((fn) => fn());
    return sent;
  };
  // Reset in .finally (async) so it can't run before `flushing` is assigned,
  // which happened when the loop exited synchronously while offline.
  flushing = run().finally(() => { flushing = null; });
  return flushing;
}

// Retry when the connection comes back, the app returns to the foreground,
// and every 20 s while changes are waiting.
if (typeof window !== "undefined") {
  window.addEventListener("online", () => { set({ online: true, netDown: false }); flush(); });
  window.addEventListener("offline", () => set({ online: false }));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") flush(); });
  setInterval(() => {
    if (load(OUTBOX, []).length) flush();
    else if (state.netDown && navigator.onLine) {
      // cheap probe so the "Offline" pill clears as soon as the server answers
      supabase.from("families").select("id").limit(1).then(noteResult, () => {});
    }
  }, 20000);
}

// On sign-out: forget the saved family copies and any unsent changes
export function clearOfflineData() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith("cache:family:") || k === OUTBOX).forEach((k) => localStorage.removeItem(k));
  } catch {}
  set({ pending: 0, netDown: false });
}
