// Push handling, loaded into the generated service worker (vite.config.js → importScripts)
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: event.data?.text() || "Listas" }; }
  event.waitUntil(self.registration.showNotification(data.title || "Listas", {
    body: data.body || "",
    tag: data.tag,
    icon: "/icon-192.png",
    badge: "/badge-96.png",
    data: { url: data.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin) {
        await w.focus();
        w.postMessage({ type: "open-url", url });
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
