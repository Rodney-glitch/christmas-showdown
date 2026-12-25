// Network first, so updates arrive straight away; the saved copy is used only when the internet drops.
const C = 'xms-1', CORE = ['./', 'index.html', 'host.html', 'tv.html', 'style.css', 'host.css', 'icon.svg', 'm/lights.svg', 'm/trees.svg', 'f/bowlby.woff2', 'f/fig4.woff2', 'f/fig6.woff2', 'f/fig8.woff2', 'js/common.js', 'js/modes.js', 'js/engine.js', 'js/view.js', 'js/editor.js', 'js/host.js', 'js/tv.js', 'js/player.js', 'js/qrcode.min.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(CORE))); self.skipWaiting() });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('xms-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => { const c = await caches.open(C), key = u.pathname; try { const r = await fetch(e.request, {cache: 'no-cache', signal: AbortSignal.timeout(6000)}); if (r.ok) c.put(key, r.clone()); return r } catch (x) { const m = await c.match(key); if (m) return m; throw x } })());
});
