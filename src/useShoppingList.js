import { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { KINDS, KIND_ORDER, myItemsKey, myHistoryKey } from './kinds';
import {
  storedUser, itemsCacheKey, historyCacheKey, readCache, writeCache,
  enqueue, flush, pendingOps, applyOps, INSERT_CHUNK, onFlushed, noteResult, isNetworkError, isOffline, newId, clearOfflineData,
} from './offline';

// Realtime: wait this long after the last change before reloading, so a burst is one reload
const REALTIME_SETTLE_MS = 250;
import { getFamilyId, forgetFamily } from './family';


function load(key, def) {
  try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; }
}
function persist(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

export class OfflineError extends Error {}

// Family list as last seen, with changes that are still waiting to sync
function familySnapshot(kind) {
  return applyOps(readCache(itemsCacheKey(kind)) || [], pendingOps(kind));
}
const sortNewest = (rows) => [...rows].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

// scope: "my" (this phone) | "family" (Supabase, live)
// kind:  "shopping" | "travel" | "notes" | "expenses" | "birthdays" | null (home screen — nothing loaded)
// familyId: the signed-in person's family (null until known / none yet)
// stampRef: { current: {...} } merged into every item added to this list (travel: the open trip)
export function useShoppingList(scope = "family", kind = "shopping", familyId = getFamilyId(), stampRef = null) {
  const stamp = () => (stampRef && stampRef.current) || {};
  // Open straight from the saved sign-in: no network round-trip needed
  const [user, setUser] = useState(() => storedUser());
  const [authReady, setAuthReady] = useState(() => !!storedUser());
  const [items, setItems] = useState(() => {
    if (!kind) return [];
    return scope === "my" ? load(myItemsKey(kind), []) : familySnapshot(kind);
  });
  const [history, setHistory] = useState(() => {
    if (!kind) return [];
    return scope === "my" ? load(myHistoryKey(kind), []) : (readCache(historyCacheKey(kind)) || []);
  });
  const [loading, setLoading] = useState(() => scope !== "my" && !!kind && !readCache(itemsCacheKey(kind)));
  // "<scope>:<kind>" once items reflect that list. For family lists only after
  // a successful server fetch, so decisions are never made on a stale copy.
  const [freshFor, setFreshFor] = useState(null);

  const itemsKey = kind ? myItemsKey(kind) : null;
  const histKey = kind ? myHistoryKey(kind) : null;
  const by = () => user?.user_metadata?.full_name || 'Someone';

  useEffect(() => {
    // Confirm the sign-in in the background. A network failure keeps the user
    // signed in; only an explicit "no session" from Supabase signs them out.
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (session?.user) setUser(session.user);
      else if (!error) setUser(null);
      setAuthReady(true);
    }).catch(() => setAuthReady(true));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') { setUser(null); clearOfflineData(); forgetFamily(); }
      else if (session?.user) { setUser(session.user); flush(); }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setFreshFor(null);
    if (!kind) { setItems([]); setHistory([]); setLoading(false); return; }

    if (scope === "my") {
      setItems(load(itemsKey, []));
      setHistory(load(histKey, []));
      setLoading(false);
      setFreshFor(scope + ":" + kind);
      return;
    }

    if (!user || !familyId) {
      setLoading(false);
      return;
    }

    // Show the saved copy immediately, then refresh from the server
    const cached = readCache(itemsCacheKey(kind));
    setItems(familySnapshot(kind));
    setHistory(readCache(historyCacheKey(kind)) || []);
    setLoading(!cached);
    let alive = true;

    const fetchItems = async () => {
      const res = await supabase.from('items')
        .select('*')
        .eq('family_id', familyId)
        .eq('list_type', kind)
        .order('created_at', { ascending: false });
      noteResult(res);
      if (!alive) return;
      if (res.error) { setLoading(false); return; } // offline: keep showing the saved copy
      writeCache(itemsCacheKey(kind), res.data || []);
      setItems(sortNewest(applyOps(res.data || [], pendingOps(kind))));
      setLoading(false);
      setFreshFor(scope + ":" + kind);
    };
    const fetchHistory = async () => {
      const res = await supabase.from('history')
        .select('*')
        .eq('family_id', familyId)
        .eq('list_type', kind)
        .order('created_at', { ascending: false });
      noteResult(res);
      if (!alive || res.error) return;
      writeCache(historyCacheKey(kind), res.data || []);
      setHistory(res.data || []);
    };

    // send anything queued first, then load fresh data
    flush().finally(() => { fetchItems(); fetchHistory(); });
    const off = onFlushed(fetchItems);

    // A burst of changes (an import of hundreds of rows) is one reload, not one per row
    let timer = null;
    const soon = () => { clearTimeout(timer); timer = setTimeout(fetchItems, REALTIME_SETTLE_MS); };
    const channel = supabase
      .channel('items-changes-' + kind)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'items',
        filter: `family_id=eq.${familyId}`
      }, soon)
      .subscribe();

    return () => { alive = false; clearTimeout(timer); off(); supabase.removeChannel(channel); };
  }, [user, scope, kind, familyId]);

  // Apply a family change locally and to the saved copy, queue it, try to send.
  // Replaying ops on the saved copy later is safe: inserts are de-duplicated
  // by id, updates and deletes are idempotent.
  function familyChange(op) {
    enqueue({ kind, ...op });
    setItems(prev => sortNewest(applyOps(prev, [op])));
    writeCache(itemsCacheKey(kind), applyOps(readCache(itemsCacheKey(kind)) || [], [op]));
    flush();
  }

  function requireOnline() {
    if (isOffline()) throw new OfflineError("offline");
  }

  // extra: list-type fields, e.g. expenses { amount, currency, spent_at, category, expense_type, note }
  async function addItem(name, qty = '', emoji = '🛒', extra = {}) {
    if (scope === "my") {
      const newItem = {
        id: `my-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name, qty, emoji, done: false, list_type: kind,
        added_by: by(),
        created_at: new Date().toISOString(),
        ...stamp(), ...extra,
      };
      const updated = [newItem, ...load(itemsKey, [])];
      persist(itemsKey, updated);
      setItems(updated);
      return newItem;
    }
    const row = {
      id: newId(), family_id: familyId, list_type: kind,
      name, qty, emoji, done: false, added_by: by(), done_by: null,
      created_at: new Date().toISOString(),
      ...stamp(), ...extra,
    };
    familyChange({ type: 'insert', row });
    return row;
  }

  async function updateItem(id, patch) {
    if (scope === "my") {
      const updated = load(itemsKey, []).map(item => item.id === id ? { ...item, ...patch } : item);
      persist(itemsKey, updated);
      setItems(updated);
      return;
    }
    familyChange({ type: 'update', id, patch });
  }

  async function toggleItem(id, currentDone) {
    const patch = { done: !currentDone, done_by: !currentDone ? by() : null };
    if (scope === "my") {
      const updated = load(itemsKey, []).map(item => item.id === id ? { ...item, ...patch } : item);
      persist(itemsKey, updated);
      setItems(updated);
      return;
    }
    familyChange({ type: 'update', id, patch });
  }

  async function deleteItem(id) {
    if (scope === "my") {
      const updated = load(itemsKey, []).filter(item => item.id !== id);
      persist(itemsKey, updated);
      setItems(updated);
      return;
    }
    familyChange({ type: 'delete', id });
  }

  // Many at once (bulk delete): one request per INSERT_CHUNK ids in the family list
  async function deleteMany(ids) {
    if (!ids.length) return;
    if (scope === "my") {
      const gone = new Set(ids);
      const updated = load(itemsKey, []).filter(item => !gone.has(item.id));
      persist(itemsKey, updated);
      setItems(updated);
      return;
    }
    const ops = [];
    for (let i = 0; i < ids.length; i += INSERT_CHUNK) ops.push({ type: 'deleteMany', ids: ids.slice(i, i + INSERT_CHUNK) });
    ops.forEach(op => enqueue({ kind, ...op }));
    setItems(prev => sortNewest(applyOps(prev, ops)));
    writeCache(itemsCacheKey(kind), applyOps(readCache(itemsCacheKey(kind)) || [], ops));
    flush();
  }

  // opts.splitByDay: save one History entry per day the items were added
  // (used once to turn a long-accumulated pile into separate past lists)
  // Lola (or anything outside this page) changed this list: show it now
  useEffect(() => {
    const on = (e) => {
      const { scope: sc, kind: k } = e.detail || {};
      if (sc !== scope || k !== kind) return;
      if (scope === "my") setItems(load(itemsKey, []));
      else setItems(readCache(itemsCacheKey(kind)) || []);
    };
    window.addEventListener("lists:changed", on);
    return () => window.removeEventListener("lists:changed", on);
  }, [scope, kind, itemsKey]);

  // opts.only: clear just these items (travel: one trip), not the whole list
  async function clearItems(historyLimit, opts = {}) {
    if (items.length === 0) return;
    const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const onlyIds = opts.only ? new Set(opts.only.map(i => i.id)) : null;
    const all = scope === "my" ? load(itemsKey, []) : items;
    const source = onlyIds ? all.filter(i => onlyIds.has(i.id)) : all;
    if (source.length === 0) return;
    const entries = opts.splitByDay
      ? splitByDay(source).slice(0, historyLimit)
      : [{ date, items: source, created_at: new Date().toISOString() }];
    if (scope === "my") {
      const made = entries.map((e, i) => ({
        id: `hist-${Date.now()}-${i}`, list_type: kind, saved_by: by(), ...e,
      }));
      const updatedHistory = [...made, ...load(histKey, [])]
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, historyLimit);
      persist(histKey, updatedHistory);
      const kept = onlyIds ? all.filter(i => !onlyIds.has(i.id)) : [];
      persist(itemsKey, kept);
      setHistory(updatedHistory);
      setItems(kept);
      return;
    }
    requireOnline();
    await flush();
    const ins = await supabase.from('history').insert(entries.map(e => ({
      family_id: familyId, list_type: kind, saved_by: by(), ...e,
    })));
    noteResult(ins);
    if (ins.error) { if (isNetworkError(ins)) throw new OfflineError("offline"); throw ins.error; }
    const { data: allHistory } = await supabase
      .from('history')
      .select('id, created_at')
      .eq('family_id', familyId)
      .eq('list_type', kind)
      .order('created_at', { ascending: false });
    if (allHistory && allHistory.length > historyLimit) {
      const toDelete = allHistory.slice(historyLimit).map(h => h.id);
      await supabase.from('history').delete().in('id', toDelete);
    }
    if (onlyIds) {
      const ids = [...onlyIds];
      for (let i = 0; i < ids.length; i += INSERT_CHUNK) await supabase.from('items').delete().in('id', ids.slice(i, i + INSERT_CHUNK));
      setItems(prev => prev.filter(i => !onlyIds.has(i.id)));
      writeCache(itemsCacheKey(kind), (readCache(itemsCacheKey(kind)) || []).filter(i => !onlyIds.has(i.id)));
    } else {
      await supabase.from('items')
        .delete()
        .eq('family_id', familyId)
        .eq('list_type', kind);
      setItems([]);
      writeCache(itemsCacheKey(kind), []);
    }
    const { data } = await supabase.from('history')
      .select('*')
      .eq('family_id', familyId)
      .eq('list_type', kind)
      .order('created_at', { ascending: false });
    setHistory(data || []);
    writeCache(historyCacheKey(kind), data || []);
  }

  async function clearHistory() {
    if (scope === "my") {
      persist(histKey, []);
      setHistory([]);
      return;
    }
    requireOnline();
    await supabase.from('history').delete().eq('family_id', familyId).eq('list_type', kind);
    setHistory([]);
    writeCache(historyCacheKey(kind), []);
  }

  // Settings → "Clear all history": every list type, current scope
  async function clearAllHistory() {
    if (scope === "my") {
      KIND_ORDER.forEach(k => persist(myHistoryKey(k), []));
      setHistory([]);
      return;
    }
    requireOnline();
    const res = await supabase.from('history').delete().eq('family_id', familyId);
    noteResult(res);
    if (isNetworkError(res)) throw new OfflineError("offline");
    KIND_ORDER.forEach(k => writeCache(historyCacheKey(k), []));
    setHistory([]);
  }

  // Adds many items at once (history restore, travel templates)
  async function addMany(list) {
    if (!list?.length) return;
    const fresh = list.map((item, i) => ({
      name: item.name, qty: item.qty || '', emoji: item.emoji || '🛒', done: false, added_by: by(),
      list_type: kind,
      created_at: new Date(Date.now() - i).toISOString(),
      // notes keep their original date so the calendar stays truthful
      ...(kind === "notes" && item.created_at ? { created_at: item.created_at } : {}),
      ...stamp(),
      ...(item.fields || {}), // e.g. an expense's amount, date and category
    }));
    if (scope === "my") {
      const updated = [
        ...fresh.map((f, i) => ({ ...f, id: `my-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}` })),
        ...load(itemsKey, []),
      ];
      persist(itemsKey, updated);
      setItems(updated);
      return;
    }
    // One request per INSERT_CHUNK rows: a 500-row import goes up in 5 requests, not 500
    const rows = fresh.map(f => ({ ...f, id: newId(), family_id: familyId, done_by: null }));
    const ops = [];
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) ops.push({ type: 'insertMany', rows: rows.slice(i, i + INSERT_CHUNK) });
    ops.forEach(op => enqueue({ kind, ...op }));
    setItems(prev => sortNewest(applyOps(prev, ops)));
    writeCache(itemsCacheKey(kind), applyOps(readCache(itemsCacheKey(kind)) || [], ops));
    flush();
  }

  async function restoreHistory(entry) {
    if (!entry.items?.length) return;
    if (scope === "my") persist(itemsKey, []); // restoring replaces the private list, as before
    await addMany(entry.items);
  }

  // Used by "Move to family list": queued, so it also works offline
  async function addItemToFamily(name, qty = '', emoji = '🛒', extra = {}) {
    const row = {
      id: newId(), family_id: familyId, list_type: kind,
      name, qty, emoji, done: false, added_by: by(), done_by: null,
      created_at: new Date().toISOString(),
      ...extra,
    };
    enqueue({ kind, type: 'insert', row });
    writeCache(itemsCacheKey(kind), applyOps(readCache(itemsCacheKey(kind)) || [], [{ type: 'insert', row }]));
    flush();
    return row;
  }

  // Many rows into the family list while the page shows my list (Move to family list): chunked like addMany
  async function addManyToFamily(list) {
    const rows = list.map(({ fields, ...it }) => ({
      id: newId(), family_id: familyId, list_type: kind, qty: '', done: false, added_by: by(), done_by: null,
      created_at: new Date().toISOString(), ...it, ...(fields || {}),
    }));
    const ops = [];
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) ops.push({ type: 'insertMany', rows: rows.slice(i, i + INSERT_CHUNK) });
    ops.forEach(op => enqueue({ kind, ...op }));
    writeCache(itemsCacheKey(kind), applyOps(readCache(itemsCacheKey(kind)) || [], ops));
    flush();
  }

  const login = (provider = 'google') => supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin }
  });

  const logout = async () => { await supabase.auth.signOut(); clearOfflineData(); forgetFamily(); setUser(null); };

  return {
    user, authReady, loading, items, history, freshFor,
    addItem, updateItem, toggleItem, deleteItem, deleteMany, addMany,
    clearItems, clearHistory, clearAllHistory, restoreHistory, addItemToFamily, addManyToFamily,
    login, logout
  };
}

// Counts + previews for the home screen (all kinds, one scope)
export function useListSummaries(user, scope, active, familyId = getFamilyId()) {
  const [summary, setSummary] = useState(() => summarise(scope === "my" ? readMy() : readFamilyCache()));

  useEffect(() => {
    if (!active) return;
    if (scope === "my") { setSummary(summarise(readMy())); return; }
    setSummary(summarise(readFamilyCache()));
    if (!user || !familyId) return;
    let alive = true;
    const fetchAll = async () => {
      const res = await supabase.from('items')
        .select('*')
        .eq('family_id', familyId)
        .order('created_at', { ascending: false });
      noteResult(res);
      if (!alive) return;
      if (res.error) { setSummary(summarise(readFamilyCache())); return; }
      // refresh each list's saved copy while we're at it
      for (const k of KIND_ORDER) writeCache(itemsCacheKey(k), res.data.filter(r => (r.list_type || 'shopping') === k));
      setSummary(summarise(readFamilyCache()));
    };
    flush().finally(fetchAll);
    const off = onFlushed(fetchAll);
    let timer = null;
    const soon = () => { clearTimeout(timer); timer = setTimeout(fetchAll, REALTIME_SETTLE_MS); };
    const channel = supabase
      .channel('items-summary')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `family_id=eq.${familyId}` }, soon)
      .subscribe();
    return () => { alive = false; clearTimeout(timer); off(); supabase.removeChannel(channel); };
  }, [user, scope, active, familyId]);

  // Lola changed a list: refresh the home cards from what's stored
  useEffect(() => {
    const on = (e) => { if (e.detail?.scope === scope) setSummary(summarise(scope === "my" ? readMy() : readFamilyCache())); };
    window.addEventListener("lists:changed", on);
    return () => window.removeEventListener("lists:changed", on);
  }, [scope]);

  return summary;
}

// Groups items by the local day they were added; newest day first
export function splitByDay(list) {
  const groups = new Map();
  for (const it of list) {
    const d = new Date(it.created_at || Date.now());
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  return [...groups.values()]
    .map(g => {
      const latest = g.reduce((m, it) => (new Date(it.created_at) > new Date(m.created_at) ? it : m), g[0]);
      return {
        date: new Date(latest.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
        items: g,
        created_at: new Date(latest.created_at).toISOString(),
      };
    })
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

// A completed list that is really months of trips piled up: big and multi-day
export function looksLikePile(list) {
  if (list.length <= 60) return false;
  const days = new Set(list.map(it => new Date(it.created_at || 0).toDateString()));
  return days.size >= 2;
}

function readMy() {
  return KIND_ORDER.flatMap(k => load(myItemsKey(k), []).map(i => ({ ...i, list_type: k })));
}

// Private-only kinds (birthdays) always come from this phone
function readFamilyCache() {
  return KIND_ORDER.flatMap(k => (KINDS[k].privateOnly ? load(myItemsKey(k), []) : familySnapshot(k)).map(i => ({ ...i, list_type: k })));
}

function summarise(rows) {
  const out = {};
  for (const k of KIND_ORDER) {
    const list = sortNewest(rows.filter(r => (r.list_type || 'shopping') === k));
    const open = list.filter(r => !r.done);
    out[k] = { total: list.length, open: open.length, preview: (k === "expenses" ? list : open).slice(0, 3), rows: list };
  }
  return out;
}
