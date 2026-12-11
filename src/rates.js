// Exchange rates for adding up expenses in different currencies.
// ECB reference rates via Frankfurter (free, no key), fetched from the phone once
// every 12 hours per main currency and kept for offline use.
import { useEffect, useState } from "react";

const KEY = "fxRates";
const FRESH_MS = 12 * 3600 * 1000;
let cache = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const pending = {};
const listeners = new Set();

// units of `cur` per 1 `base`, or null when unknown
export function rateOf(base, cur) {
  if (base === cur) return 1;
  const r = cache[base]?.rates?.[cur];
  return r > 0 ? r : null;
}

export function loadRates(base) {
  if (!base) return Promise.resolve();
  const c = cache[base];
  if (c && Date.now() - c.at < FRESH_MS) return Promise.resolve();
  if (pending[base]) return pending[base];
  pending[base] = fetch(`https://api.frankfurter.dev/v1/latest?from=${encodeURIComponent(base)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d?.rates) return;
      cache = { ...cache, [base]: { at: Date.now(), date: d.date, rates: d.rates } };
      try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* storage full */ }
      listeners.forEach((f) => f());
    })
    .catch(() => { /* offline: keep what we have */ })
    .finally(() => { delete pending[base]; });
  return pending[base];
}

// Re-render when rates for `base` arrive
export function useRates(base) {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    loadRates(base);
    return () => { listeners.delete(f); };
  }, [base]);
  return cache[base]?.date || null;
}

// An expense's amount in `base`; null if its currency can't be converted yet
export function amountIn(item, base) {
  const n = Number(item.amount) || 0;
  const cur = item.currency || "EUR";
  const r = rateOf(base, cur);
  return r ? n / r : null;
}

// Sum in `base`: { total, converted (count of other-currency items included), missing: { USD: 200 } }
export function sumIn(items, base) {
  let total = 0, converted = 0;
  const missing = {};
  for (const it of items) {
    const cur = it.currency || "EUR";
    const v = amountIn(it, base);
    if (v == null) { missing[cur] = (missing[cur] || 0) + (Number(it.amount) || 0); continue; }
    total += v;
    if (cur !== base) converted++;
  }
  return { total: Math.round(total * 100) / 100, converted, missing };
}

// for tests
export function _setRates(base, rates) { cache = { ...cache, [base]: { at: Date.now(), date: "test", rates } }; listeners.forEach((f) => f()); }
