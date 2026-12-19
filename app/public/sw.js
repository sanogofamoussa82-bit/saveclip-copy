/* SaveClip : appli installable + livres lisibles sans connexion */
const V = "sc-2";
const SHELL = "shell-" + V, BOOKS = "livres-" + V, PAGES = "pages-" + V;
const OFFLINE = `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hors connexion · SaveClip</title>
<body style="font:16px/1.5 system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f2ee;color:#121211;text-align:center;padding:24px">
<div><h1 style="font-size:22px">Pas de connexion · Offline</h1><p>Les livres gardés pour la lecture hors connexion restent lisibles.<br>Books you kept for offline reading are still available.</p>
<p><a href="/livres" style="color:inherit;font-weight:600">Bibliothèque · Library</a></p></div></body></html>`;

self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/icon-192.png", "/manifest.webmanifest"]).catch(() => {}))); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !k.endsWith(V)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trim(name, max) {
  const c = await caches.open(name), ks = await c.keys();
  for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]);
}
async function networkFirst(req, name, max) {
  const c = await caches.open(name);
  try {
    const r = await fetch(req);
    if (r.ok) { c.put(req, r.clone()); trim(name, max); }
    return r;
  } catch (err) {
    const hit = await c.match(req, { ignoreVary: true });
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  const p = url.pathname;
  // Sections de livres : gardées pour la lecture hors connexion
  if (p.startsWith("/api/lecture/")) { e.respondWith(networkFirst(req, BOOKS, 3000)); return; }
  // Accueil et rayons de la bibliothèque : affichés tout de suite depuis la dernière visite, mis à jour en fond
  if ((p === "/api/livres/accueil" || p === "/api/livres") && !url.searchParams.get("q")) {
    e.respondWith(caches.open(SHELL).then(async (c) => {
      const hit = await c.match(req);
      const fresh = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; });
      if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
      return fresh;
    }));
    return;
  }
  if (p.startsWith("/api/") || p.startsWith("/admin")) return;
  // CSS / JS / traductions versionnés : jamais modifiés, on les sert depuis le cache
  if (url.searchParams.has("v") || p.startsWith("/i18n/") || /\.(png|svg|woff2?)$/.test(p)) {
    e.respondWith(caches.open(SHELL).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    }));
    return;
  }
  // Pages : le réseau d'abord, la copie gardée sinon
  if (req.mode === "navigate") {
    e.respondWith(networkFirst(req, PAGES, 80).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
  }
});

self.addEventListener("message", (e) => {
  // Télécharger un livre entier pour le lire sans connexion
  if (e.data && e.data.type === "keep-book") {
    const { id, n, page } = e.data;
    e.waitUntil((async () => {
      const c = await caches.open(BOOKS);
      let done = 0;
      for (let i = 0; i < n; i++) {
        const u = `/api/lecture/${id}?s=${i}`;
        if (!(await c.match(u))) { try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch (err) { break; } }
        done++;
        e.source && e.source.postMessage({ type: "keep-progress", id, done, n });
      }
      if (page) { try { const r = await fetch(page); if (r.ok) await (await caches.open(PAGES)).put(page, r); } catch (err) { /* hors ligne */ } }
      e.source && e.source.postMessage({ type: "keep-done", id, ok: done === n });
    })());
  }
});
