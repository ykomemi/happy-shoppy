import { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { KIND_ORDER, myItemsKey, myHistoryKey } from './kinds';

const FAMILY_ID = 'family_komemi';

function load(key, def) {
  try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; }
}
function persist(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

// scope: "my" (this phone) | "family" (Supabase, live)
// kind:  "shopping" | "travel" | "notes" | null (home screen — nothing loaded)
export function useShoppingList(scope = "family", kind = "shopping") {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [items, setItems] = useState(() => scope === "my" && kind ? load(myItemsKey(kind), []) : []);
  const [history, setHistory] = useState(() => scope === "my" && kind ? load(myHistoryKey(kind), []) : []);
  const [loading, setLoading] = useState(() => scope !== "my" && !!kind);

  const itemsKey = kind ? myItemsKey(kind) : null;
  const histKey = kind ? myHistoryKey(kind) : null;
  const by = () => user?.user_metadata?.full_name || 'Someone';

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => setUser(session?.user ?? null)
    );
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!kind) { setItems([]); setHistory([]); setLoading(false); return; }

    if (scope === "my") {
      setItems(load(itemsKey, []));
      setHistory(load(histKey, []));
      setLoading(false);
      return;
    }

    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setItems([]);
    setHistory([]);
    let alive = true;

    supabase.from('families')
      .upsert({ id: FAMILY_ID })
      .then(() => {});

    const fetchItems = () => supabase.from('items')
      .select('*')
      .eq('family_id', FAMILY_ID)
      .eq('list_type', kind)
      .order('created_at', { ascending: false })
      .then(({ data }) => { if (alive) { setItems(data || []); setLoading(false); } });
    fetchItems();

    const channel = supabase
      .channel('items-changes-' + kind)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'items',
        filter: `family_id=eq.${FAMILY_ID}`
      }, fetchItems)
      .subscribe();

    supabase.from('history')
      .select('*')
      .eq('family_id', FAMILY_ID)
      .eq('list_type', kind)
      .order('created_at', { ascending: false })
      .then(({ data }) => { if (alive) setHistory(data || []); });

    return () => { alive = false; supabase.removeChannel(channel); };
  }, [user, scope, kind]);

  async function addItem(name, qty = '', emoji = '🛒') {
    if (scope === "my") {
      const newItem = {
        id: `my-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name, qty, emoji, done: false, list_type: kind,
        added_by: by(),
        created_at: new Date().toISOString(),
      };
      const updated = [newItem, ...load(itemsKey, [])];
      persist(itemsKey, updated);
      setItems(updated);
      return newItem;
    }
    const { data } = await supabase.from('items').insert({
      family_id: FAMILY_ID, list_type: kind,
      name, qty, emoji,
      done: false,
      added_by: by(),
    }).select().single();
    return data;
  }

  async function updateItem(id, patch) {
    if (scope === "my") {
      const updated = load(itemsKey, []).map(item => item.id === id ? { ...item, ...patch } : item);
      persist(itemsKey, updated);
      setItems(updated);
      return;
    }
    setItems(prev => prev.map(item => item.id === id ? { ...item, ...patch } : item));
    await supabase.from('items').update(patch).eq('id', id);
  }

  async function toggleItem(id, currentDone) {
    const patch = { done: !currentDone, done_by: !currentDone ? by() : null };
    if (scope === "my") {
      const updated = load(itemsKey, []).map(item => item.id === id ? { ...item, ...patch } : item);
      persist(itemsKey, updated);
      setItems(updated);
      return;
    }
    await supabase.from('items').update(patch).eq('id', id);
  }

  async function deleteItem(id) {
    if (scope === "my") {
      const updated = load(itemsKey, []).filter(item => item.id !== id);
      persist(itemsKey, updated);
      setItems(updated);
      return;
    }
    await supabase.from('items').delete().eq('id', id);
  }

  async function clearItems(historyLimit) {
    if (items.length === 0) return;
    const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    if (scope === "my") {
      const currentItems = load(itemsKey, []);
      const entry = {
        id: `hist-${Date.now()}`, date, items: currentItems, list_type: kind,
        saved_by: by(), created_at: new Date().toISOString(),
      };
      const updatedHistory = [entry, ...load(histKey, [])].slice(0, historyLimit);
      persist(histKey, updatedHistory);
      persist(itemsKey, []);
      setHistory(updatedHistory);
      setItems([]);
      return;
    }
    await supabase.from('history').insert({
      family_id: FAMILY_ID, list_type: kind, date, items, saved_by: by(),
    });
    const { data: allHistory } = await supabase
      .from('history')
      .select('id, created_at')
      .eq('family_id', FAMILY_ID)
      .eq('list_type', kind)
      .order('created_at', { ascending: false });
    if (allHistory && allHistory.length > historyLimit) {
      const toDelete = allHistory.slice(historyLimit).map(h => h.id);
      await supabase.from('history').delete().in('id', toDelete);
    }
    await supabase.from('items')
      .delete()
      .eq('family_id', FAMILY_ID)
      .eq('list_type', kind);
    const { data } = await supabase.from('history')
      .select('*')
      .eq('family_id', FAMILY_ID)
      .eq('list_type', kind)
      .order('created_at', { ascending: false });
    setHistory(data || []);
  }

  async function clearHistory() {
    if (scope === "my") {
      persist(histKey, []);
      setHistory([]);
      return;
    }
    await supabase.from('history').delete().eq('family_id', FAMILY_ID).eq('list_type', kind);
    setHistory([]);
  }

  // Settings → "Clear all history": every list type, current scope
  async function clearAllHistory() {
    if (scope === "my") {
      KIND_ORDER.forEach(k => persist(myHistoryKey(k), []));
      setHistory([]);
      return;
    }
    await supabase.from('history').delete().eq('family_id', FAMILY_ID);
    setHistory([]);
  }

  // Adds many items at once (history restore, travel templates)
  async function addMany(list) {
    if (!list?.length) return;
    const fresh = list.map((item, i) => ({
      name: item.name, qty: item.qty || '', emoji: item.emoji || '🛒', done: false, added_by: by(),
      ...(scope === "my" ? {
        id: `my-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        list_type: kind,
        created_at: new Date(Date.now() - i).toISOString(),
      } : {}),
      // notes keep their original date so the calendar stays truthful
      ...(kind === "notes" && item.created_at ? { created_at: item.created_at } : {}),
    }));
    if (scope === "my") {
      const updated = [...fresh, ...load(itemsKey, [])];
      persist(itemsKey, updated);
      setItems(updated);
      return;
    }
    await supabase.from('items').insert(fresh.map(f => ({ ...f, family_id: FAMILY_ID, list_type: kind })));
  }

  async function restoreHistory(entry) {
    if (!entry.items?.length) return;
    if (scope === "my") persist(itemsKey, []); // restoring replaces the private list, as before
    await addMany(entry.items);
  }

  async function addItemToFamily(name, qty = '', emoji = '🛒', extra = {}) {
    const { data } = await supabase.from('items').insert({
      family_id: FAMILY_ID, list_type: kind,
      name, qty, emoji,
      done: false,
      added_by: by(),
      ...extra,
    }).select().single();
    return data;
  }

  const login = () => supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin }
  });

  const logout = () => supabase.auth.signOut();

  return {
    user, authReady, loading, items, history,
    addItem, updateItem, toggleItem, deleteItem, addMany,
    clearItems, clearHistory, clearAllHistory, restoreHistory, addItemToFamily,
    login, logout
  };
}

// Counts + previews for the home screen (all kinds, one scope)
export function useListSummaries(user, scope, active) {
  const [summary, setSummary] = useState(() => summarise(scope === "my" ? readMy() : []));

  useEffect(() => {
    if (!active) return;
    if (scope === "my") { setSummary(summarise(readMy())); return; }
    if (!user) return;
    let alive = true;
    const fetchAll = () => supabase.from('items')
      .select('id,name,done,list_type,created_at,emoji')
      .eq('family_id', FAMILY_ID)
      .order('created_at', { ascending: false })
      .then(({ data }) => { if (alive) setSummary(summarise(data || [])); });
    fetchAll();
    const channel = supabase
      .channel('items-summary')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `family_id=eq.${FAMILY_ID}` }, fetchAll)
      .subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  }, [user, scope, active]);

  return summary;
}

function readMy() {
  return KIND_ORDER.flatMap(k => load(myItemsKey(k), []).map(i => ({ ...i, list_type: k })));
}

function summarise(rows) {
  const out = {};
  for (const k of KIND_ORDER) {
    const list = rows.filter(r => (r.list_type || 'shopping') === k);
    const open = list.filter(r => !r.done);
    out[k] = { total: list.length, open: open.length, preview: (k === "notes" ? list : open).slice(0, 3) };
  }
  return out;
}
