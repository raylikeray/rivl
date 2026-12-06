/* RIVL service worker.
   The shell (this app's own files) is cached on install, so the app opens without the network.
   ESPN's feeds go network-first with a short leash: a fresh answer when there is one, the last good copy
   when the network is slow, down, or ESPN is throttling (429/5xx). Logos, headshots and fonts are cached
   on first sight and served from cache after that. */
const VERSION = 'rivl-v520';
const SHELL = `${VERSION}-shell`, DATA = 'rivl-data', MEDIA = 'rivl-media-2', APP = 'rivl-app';   // feed copies and media outlive a version: the app reads the feed copies for a warm start
const Q = `?v=${VERSION.replace(/^rivl-v/, '')}`;   // the same stamp index.html puts on its assets
const SHELL_FILES = ['./', './index.html', ...['./app.css', './app.js', './views.js', './screens.js', './config.js', './js/core.js', './js/sim.js', './js/hub.js', './js/rating.js', './js/ask.js', './js/ask2.js', './js/stats.js', './js/recruit.js', './js/bracket.js', './js/unr.js', './more.js', './v27.css', './js/v27.js', './js/daily.js'].map(f => f + Q), './manifest.webmanifest', './img/mark.svg', './img/badge-96.png', './img/icon-192.png', './img/icon-512.png', './img/apple-touch-icon.png'];
const FEED = /(^|\.)espn\.com$|\.workers\.dev$|(^|\.)wikipedia\.org$|(^|\.)wikidata\.org$/;   // the venue and official lookups answer from the last copy when the network is slow
const MEDIA_HOST = /espncdn\.com$|upload\.wikimedia\.org$|fonts\.gstatic\.com$|fonts\.googleapis\.com$/;   // arena and official photos are kept like any other picture
const DATA_TIMEOUT = 6000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = new Set([SHELL, DATA, MEDIA, APP, 'rivl-meta']);   // v520: the new app's saved copies (rivl-app) outlive a version
    for (const k of await caches.keys()) if (!keep.has(k) && k.startsWith('rivl-')) await caches.delete(k);
    await self.clients.claim();
    const cs = await self.clients.matchAll({ type: 'window' }); cs.forEach(c => c.postMessage({ type: 'rivl:updated', version: VERSION }));
    await prune();
  })());
});
/* the feed copies: anything older than three days goes, checked at most twice a day */
async function prune() {
  try {
    const m = await caches.open('rivl-meta'); const last = await m.match('./prune'); const t = last ? +(await last.text()) : 0;
    if (Date.now() - t < 12 * 3600000) return;
    await m.put('./prune', new Response(String(Date.now())));
    const c = await caches.open(DATA); const cutoff = Date.now() - 3 * 86400000;
    for (const req of await c.keys()) { const r = await c.match(req); const at = r ? +(r.headers.get('x-rivl-t') || 0) : 0; if (!at || at < cutoff) await c.delete(req); }
  } catch { }
}
self.addEventListener('message', e => { if (e.data && e.data.type === 'rivl:skip') self.skipWaiting(); });

/* a feed copy carries the time it was fetched (a cross-origin answer's own Date header isn't readable), so the app and the prune can age it */
const stamp = async r => { const b = await r.clone().arrayBuffer(); const h = new Headers(); const ct = r.headers.get('content-type'); if (ct) h.set('content-type', ct); h.set('x-rivl-t', String(Date.now())); return new Response(b, { status: 200, headers: h }); };
const withTimeout = (p, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); p.then(v => { clearTimeout(t); res(v); }, err => { clearTimeout(t); rej(err); }); });

const scoped = p => new URL(p, self.registration.scope).pathname;
const APP_BARE = ['./config.js', './js/core.js', './js/rating.js'];
function isApp(url) {
  const p = url.pathname;
  return p.startsWith(scoped('./app/')) || p.startsWith(scoped('./next/')) || (!url.search && APP_BARE.some(f => p === scoped(f)));
}
async function appFetch(req, url) {
  const c = await caches.open(APP);
  const nav = req.mode === 'navigate';
  const inApp = url.pathname.startsWith(scoped('./app/'));
  // a navigation is saved under its page without the query (app/, app/?fx=1 and app/index.html are one page); files by their address
  const key = nav ? new URL(inApp ? './app/index.html' : url.pathname, self.registration.scope).href : req;
  const saved = () => c.match(key).then(hit => hit || (nav && inApp ? c.match(new URL('./app/index.html', self.registration.scope).href) : null));
  const net = fetch(req).then(r => { if (r.status === 200 && r.type === 'basic' && !r.redirected) c.put(key, r.clone()).catch(() => { }); return r; });
  net.catch(() => { });
  try {
    // a slow network: the saved copy after 4 seconds when there is one, otherwise keep waiting for the network
    const r = await Promise.race([net, new Promise(res => setTimeout(() => res(null), 4000))]);
    if (r) { if (r.status < 500) return r; return (await saved()) || r; }   // a server error: the saved copy when there is one
    return (await saved()) || await net;
  } catch {
    return (await saved()) || Response.error();
  }
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // v426: the app's own data files (leaders, recruits, Unrivaled) change through the day: the network first, one saved copy
    // each (not one per half-hour query string), the copy only when the network fails
    if (/\/data\/[^/]+\.json$/.test(url.pathname)) {
      e.respondWith((async () => { const c = await caches.open(DATA); const key = new Request(url.origin + url.pathname);
        try { const r = await withTimeout(fetch(req), 12000); if (r.ok) { stamp(r).then(sr => c.put(key, sr)).catch(() => { }); return r; } const hit = await c.match(key); return hit || r; }
        catch { const hit = await c.match(key); return hit || new Response('', { status: 504, statusText: 'offline' }); } })());
      return;
    }
    /* v520: the new app (app/), the preview layer it loads (next/) and the engine files it loads without a version stamp
       (config.js, js/core.js, js/rating.js with no query) go network first, and the last good copy of each is kept in
       its own cache, rivl-app, so the new app opens offline after one online visit. A navigation under app/ is saved
       only as app/index.html and falls back to it; nothing here ever writes the old app's offline page (./index.html)
       or the shell cache: left to the rules below, opening app/ would save its HTML as the old app's offline page (the
       navigate rule stores every navigation as ./index.html) and keep its unstamped files forever (the cache-first rule). */
    if (isApp(url)) { e.respondWith(appFetch(req, url)); return; }
    // the app itself: cache first (files are versioned by their query string), the network fills gaps; navigations fall back to the shell
    if (req.mode === 'navigate') { e.waitUntil(prune()); e.respondWith((async () => { try { const r = await withTimeout(fetch(req), 4000); const c = await caches.open(SHELL); c.put('./index.html', r.clone()); return r; } catch { return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error(); } })()); return; }
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) caches.open(SHELL).then(c => c.put(req, r.clone())); return r; })));
    return;
  }
  if (FEED.test(url.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open(DATA);
      try {
        /* v386: a live scoreboard is never swapped for an old copy just because it was slow. College's opening-night board
           is ~180 games and took longer than 6 seconds on a phone, so the old copy (from before tip-off) was served and the
           app showed 6 PM games as not started at 8 PM. Scores and game pages wait up to 20 seconds; the old copy is only
           for a real failure, and it says how old it is. */
        const live = /\/(scoreboard|summary)\b/.test(url.pathname);
        const r = await withTimeout(fetch(req), live ? 20000 : DATA_TIMEOUT);
        if (r.ok) { stamp(r).then(sr => c.put(req, sr)).catch(() => { }); return r; }
        if (live) return r;   // v387: a live score is never answered with an old copy; the app tries ESPN directly and says if it can't
        const hit = await c.match(req); if (hit) return hit;   // throttled or broken upstream: the last good copy
        return r;
      } catch {
        if (live) return new Response('', { status: 504, statusText: 'unreachable' });
        const hit = await c.match(req); if (hit) return hit;
        return new Response('', { status: 504, statusText: 'offline' });
      }
    })());
    return;
  }
  if (MEDIA_HOST.test(url.hostname)) {
    /* v427: pictures come from the saved copy, but a player's photo is checked again after three days in the background:
       ESPN swaps in new headshots at the same address each season, and a copy kept forever showed one player two faces
       (the game page's small photo and the player page's large one were saved in different years) */
    e.respondWith((async () => {
      const c = await caches.open(MEDIA); const hit = await c.match(req);
      const tKey = (() => { const u = new URL(req.url); u.searchParams.set('__rivlt', '1'); return u.href; })();
      const refresh = async () => { let r; try { r = await fetch(req); } catch { return null; } if (r.ok || r.type === 'opaque') { try { await c.put(req, r.clone()); await c.put(tKey, new Response(String(Date.now()))); } catch { /* a full or refused cache must not cost the picture that was just fetched */ } } return r; };
      if (hit) {
        if (/headshots/.test(url.href)) { const t = await c.match(tKey); const at = t ? +(await t.text()) : 0; if (Date.now() - at > 3 * 86400000) e.waitUntil(refresh()); }
        return hit;
      }
      return (await refresh()) || Response.error();
    })());
  }
});

/* ---------- push alerts ---------- */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'RIVL', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'RIVL', { body: d.body || '', tag: d.tag || undefined, renotify: !!d.renotify, icon: './img/icon-192.png', badge: './img/badge-96.png', data: { url: d.url || '#home' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL('./' + ((e.notification.data && e.notification.data.url) || '#home'), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    if (c) { if ('navigate' in c) return c.navigate(target).then(w => w && w.focus()); return c.focus(); }
    return self.clients.openWindow(target);
  }));
});
