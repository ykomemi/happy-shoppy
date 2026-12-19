// Photo thumbnails for the list cards on Home. The photos live in the public "thumbs" bucket;
// /api/thumbs makes any that are missing (once, for everyone) and answers with their address.
import { supabase } from "./supabase";

const VERSION = "v1"; // same as api/thumbs.js
export const thumbUrl = (kind) => `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/thumbs/${VERSION}/${kind}.webp`;

// Ask the server to make sure every kind has its photo. Resolves to "ready", "setup" (the server
// can't make photos yet), "offline" or "error"; kinds already made come back at once.
export async function ensureThumbs(kinds) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return "error";
  const one = async (kind) => {
    const r = await fetch("/api/thumbs", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ kind }),
    }).catch(() => null);
    if (!r) return "offline";
    if (r.ok) return "ready";
    return (await r.json().catch(() => ({}))).error === "setup" ? "setup" : "error";
  };
  const all = await Promise.all(kinds.map(one));
  return all.includes("setup") ? "setup" : all.every((x) => x === "ready") ? "ready" : all.includes("offline") ? "offline" : "error";
}
