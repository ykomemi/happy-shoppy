// Sends due reminders as web push notifications.
// Called every 5 minutes by pg_cron (Supabase) with the shared secret in
// x-push-secret. The secret, the VAPID keys and the reminders all live in the
// database and are reached only through secret-checked functions, so this
// function needs nothing but the public Supabase URL and anon key.
import * as webpush from "web-push";

const SB = process.env.VITE_SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_ANON_KEY;

async function rpc(fn, body) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) { const e = new Error(`${fn} ${r.status}`); e.status = r.status; throw e; }
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
}

export default async function handler(req, res) {
  const secret = req.headers["x-push-secret"];
  if (req.method !== "POST" || !secret) return res.status(401).json({ error: "denied" });
  try {
    let keys = await rpc("push_vapid", { p_secret: secret });
    if (!keys?.private) {
      // First run: create the keys once and keep them in the database
      const k = webpush.generateVAPIDKeys();
      await rpc("push_store_vapid", { p_secret: secret, p_public: k.publicKey, p_private: k.privateKey });
      keys = await rpc("push_vapid", { p_secret: secret });
    }
    webpush.setVapidDetails("https://happy-shoppy.vercel.app", keys.public, keys.private);

    const due = (await rpc("push_claim_due", { p_secret: secret })) || [];
    const gone = [];
    let sent = 0;
    await Promise.all(due.map(async (d) => {
      try {
        await webpush.sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          JSON.stringify({ title: d.title, body: d.body || "", url: d.url || "/", tag: d.id }),
          { TTL: 12 * 3600, urgency: "normal" },
        );
        sent++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) gone.push(d.endpoint); // phone unsubscribed
        else console.warn("push failed", e.statusCode, e.body, e.message);
      }
    }));
    if (gone.length) await rpc("push_drop_subscriptions", { p_secret: secret, p_endpoints: gone });
    return res.status(200).json({ due: due.length, sent, gone: gone.length });
  } catch (e) {
    return res.status(e.status === 403 || e.status === 401 ? 401 : 500).json({ error: e.message });
  }
}
