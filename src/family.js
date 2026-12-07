// ─── FAMILY ──────────────────────────────────────────────────────────────────
// Which family the signed-in person belongs to. Family data is protected by
// database rules (members only); everything that changes membership goes
// through checked database functions.

import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { clearOfflineData, isOffline } from "./offline";

const KEY = "family:current";
const INVITE_KEY = "family:pendingInvite";

const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let current = load(KEY);
export const getFamilyId = () => current?.id || null;

function setCurrent(f) {
  const prevId = current?.id || null;
  const changed = (f?.id || null) !== prevId;
  current = f || null;
  save(KEY, current);
  // switching or leaving: another family's saved lists and unsent changes must not leak across
  // (the first time we learn the family, nothing is cleared)
  if (changed && prevId) clearOfflineData();
}

// Invite links: /?join=CODE (kept across the Google sign-in redirect)
export function captureInvite() {
  const code = new URLSearchParams(window.location.search).get("join");
  if (code) {
    save(INVITE_KEY, code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12));
    const url = new URL(window.location.href); url.searchParams.delete("join");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  }
  return load(INVITE_KEY);
}
export const pendingInvite = () => load(INVITE_KEY);
export const dropInvite = () => save(INVITE_KEY, null);
export const inviteLink = (code) => `${window.location.origin}/?join=${code}`;

const errCode = (e) => {
  const m = e?.message || "";
  return ["already_in_family", "invalid_invite", "bad_name", "not_owner", "no_family"].find((c) => m.includes(c)) || (isOffline() ? "offline" : "failed");
};
async function call(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) { const e = new Error(errCode(error)); e.code = errCode(error); throw e; }
  return data;
}

// status: "loading" | "none" (signed in, no family yet) | "ready"
export function useFamily(user) {
  const [family, setFamily] = useState(() => (user ? current : null));
  const [status, setStatus] = useState(() => (!user ? "loading" : current ? "ready" : "loading"));

  async function refresh() {
    const { data, error } = await supabase.rpc("my_family");
    if (error) { setStatus(current ? "ready" : "none-offline"); return; } // offline: keep the saved family
    setCurrent(data || null);
    setFamily(data || null);
    setStatus(data ? "ready" : "none");
  }
  useEffect(() => {
    if (!user) { setFamily(null); return; }
    refresh();
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = (f) => { setCurrent(f); setFamily(f); setStatus(f ? "ready" : "none"); return f; };
  return {
    family, status, refresh,
    create: async (name) => apply(await call("create_family", { p_name: name })),
    join: async (code, leaveCurrent = false) => { const f = apply(await call("join_family", { p_code: code, p_leave_current: leaveCurrent })); dropInvite(); return f; },
    leave: async () => { await call("leave_family"); apply(null); },
    rename: async (name) => { await call("rename_family", { p_name: name }); apply({ ...current, name: name.trim() }); },
  };
}

export const inviteInfo = (code) => call("invite_info", { p_code: code });
export const createInvite = () => call("create_invite");
export const removeMember = (userId) => call("remove_member", { p_user: userId });
export async function listMembers() {
  const { data, error } = await supabase.from("family_members").select("user_id, role, display_name, joined_at").order("joined_at");
  if (error) throw error;
  return data || [];
}
export function forgetFamily() { setCurrent(null); }
