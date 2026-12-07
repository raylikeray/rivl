#!/usr/bin/env python3
"""The design switch (v520): one stored choice, localStorage 'rivl:design' = 'new' | 'old', and the default in config.js.

Checks, in headless Chrome against this repo served under /rivl/ (the served folder can be swapped for an older build):
  1. default 'old' stays on the old app; a default of 'new' (config.js answered with 'new') opens app/
  2. a stored 'new' opens app/ with the old address mapped to the matching new screen, for ten old addresses
  3. ?old=1 never redirects and stores 'old'
  4. the Settings rows switch both ways (old: You page and the settings list; new: the Design card)
  5. follows of teams and players, the theme and recent searches carry across in both directions
  6. service worker: the new app opens offline after one online visit; the old app's offline page stays the old app
  7. the old app still opens offline (a fresh install, default old)
  8. a v519 install updates to this version (shell caches, feed copies kept, no reload loop, still the old app)

  python3 tools/test_switch.py [-v]      RV_PORT (default 8896), RIVL_PREV (git revision of v519, default b24c2b2)
"""
import os, sys, json, time, shutil, subprocess, tempfile, threading, http.server, socketserver
from playwright.sync_api import sync_playwright

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('RV_PORT', '8896'))
PREV = os.environ.get('RIVL_PREV', 'b24c2b2')
VERBOSE = '-v' in sys.argv
ROOTS = {'cur': REPO}
CUR = {'r': 'cur'}
OVERRIDE = {}   # path -> bytes, answered instead of the file (a config.js with another default)
DELAY = {}      # path -> seconds before answering (to look at the old page while the redirect is on its way)


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()

    def do_GET(self):
        p = self.path.split('?', 1)[0].split('#', 1)[0]
        if p in DELAY: time.sleep(DELAY[p])
        if p in OVERRIDE:
            body = OVERRIDE[p]; self.send_response(200); self.send_header('Content-Type', 'text/javascript'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body); return
        return super().do_GET()

    def translate_path(self, path):
        p = path.split('?', 1)[0].split('#', 1)[0]
        if p.startswith('/rivl/'): return os.path.join(ROOTS[CUR['r']], *[x for x in p[6:].split('/') if x and x not in ('.', '..')])
        if p == '/rivl': return ROOTS[CUR['r']]
        return '/nonexistent'


class S(socketserver.ThreadingTCPServer):
    allow_reuse_address = True; daemon_threads = True

    def handle_error(self, *a): pass   # a request the browser gave up on (the redirect leaving the old page)


srv = S(('127.0.0.1', PORT), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/rivl/'
OUT, ERRS = [], []


def ok(c, m):
    OUT.append(('PASS ' if c else 'FAIL ') + m); print(OUT[-1], flush=True)


SETUP = "try { if (!localStorage.getItem('hw:v5:onboarded')) localStorage.setItem('hw:v5:onboarded', 'true'); } catch (e) {}"


def outside(route, req):
    """only this server answers; ESPN and pictures get an empty answer (the shell cannot reach them)"""
    if req.url.startswith(f'http://127.0.0.1:{PORT}/'): return route.continue_()
    if req.resource_type == 'image': return route.fulfill(status=200, content_type='image/gif', body=b'GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;')
    return route.fulfill(status=200, content_type='application/json', body='{}')


def context(b, sw='block', **kw):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers=sw, **kw)
    ctx.add_init_script(SETUP); ctx.route('**/*', outside)
    return ctx


def page(ctx, tag):
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: ERRS.append(f'{tag}: {str(e)[:200]}') if '/app/' in pg.url else None)   # the new app must not throw; the old one answers '{}' from ESPN here
    return pg


def go(pg, url, **kw):
    """a full load every time (the same address with another hash would only change the hash)"""
    pg.goto('about:blank'); pg.goto(url, **kw)


def app_ready(pg, timeout=15000):
    pg.wait_for_url('**/rivl/app/**', timeout=timeout)
    pg.wait_for_function("document.documentElement.dataset.ready === '1'", timeout=timeout)


def where(pg):
    return pg.evaluate("({ path: location.pathname, search: location.search, hash: location.hash, page: document.documentElement.dataset.page || '', design: localStorage.getItem('rivl:design'), old: !!document.getElementById('seg27'), theme: document.documentElement.dataset.theme || document.documentElement.getAttribute('data-theme') })")


def old_ready(pg):
    pg.wait_for_function("!!(window.HW && HW.v5 && document.getElementById('seg27'))", timeout=15000)


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])

    # 1. the default
    ctx = context(b); pg = page(ctx, 'default')
    go(pg, BASE + '?fx=1#scores'); old_ready(pg); pg.wait_for_timeout(800); w = where(pg)
    ok(w['path'] == '/rivl/' and w['old'] and w['design'] is None, f"default 'old', nothing stored: stays on the old app ({w['path']}{w['hash']})")
    src = open(os.path.join(REPO, 'config.js')).read()
    ok("const RIVL_DEFAULT_DESIGN = 'old';" in src, "config.js holds RIVL_DEFAULT_DESIGN = 'old'")
    OVERRIDE['/rivl/config.js'] = src.replace("const RIVL_DEFAULT_DESIGN = 'old';", "const RIVL_DEFAULT_DESIGN = 'new';").encode()
    go(pg, BASE + '?fx=1#standings'); app_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/app/' and w['page'] == 'leagues' and w['hash'] in ('#standings', '#leagues/standings') and w['search'] == '?fx=1', f"default 'new' (config.js), nothing stored: opens app/ ({w['path']}{w['search']}{w['hash']} -> {w['page']})")
    go(pg, BASE + '?fx=1&old=1#standings'); old_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/' and w['old'] and w['design'] == 'old', "default 'new' with ?old=1: the old app, 'old' stored")
    go(pg, BASE + '?fx=1#standings'); old_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/' and w['old'], "default 'new' but 'old' stored: stays old")
    OVERRIDE.clear(); ctx.close()

    # 2. a stored 'new': old addresses land on the matching new screen
    ctx = context(b); pg = page(ctx, 'map')
    go(pg, BASE + '?old=1'); pg.evaluate("localStorage.setItem('rivl:design', 'new')")
    CASES = [('#home', 'today'), ('#scores', 'today'), ('#standings', 'leagues'), ('#settings', 'settings'), ('#game/nba/401810077', 'game'),
             ('#team/nba/13', 'team'), ('#player/nba/3945274', 'player'), ('#game/nba/401810077/p/1966', 'game'), ('#teams', 'search'), ('#watch/abc123', 'watch'),
             ('#record/nba', 'leagues'), ('#nba', 'today')]
    for h, want in CASES:
        go(pg, BASE + '?fx=1' + h); app_ready(pg); w = where(pg)
        ok(w['path'] == '/rivl/app/' and w['search'] == '?fx=1' and (w['hash'] == h or w['hash'] == {'#record/nba': '#league/nba/standings', '#standings': '#leagues/standings'}.get(h)) and w['page'] == want, f"stored 'new': {h} -> app/{w['search']}{w['hash']} on {w['page']} (want {want})")
    ctx.close()
    # no flash: while app/ is on its way (held 2.5 s here), the old page is hidden and its app never starts. The old page
    # notes what it looks like after 1 s in sessionStorage (the tab keeps it across the redirect).
    ctx = context(b); ctx.add_init_script("""if (location.pathname === '/rivl/') setTimeout(() => sessionStorage.setItem('flash', JSON.stringify({
      hidden: document.documentElement.hidden, started: !!(window.HW && HW.v5), dom: document.querySelectorAll('#seg27, #main, link[rel=stylesheet]').length })), 1000);""")
    pg = page(ctx, 'flash'); go(pg, BASE + '?old=1'); pg.evaluate("localStorage.setItem('rivl:design', 'new')")
    DELAY['/rivl/app/'] = 2.5; go(pg, BASE + '?fx=1#scores'); app_ready(pg); DELAY.clear()
    d = json.loads(pg.evaluate("sessionStorage.getItem('flash') || 'null'") or 'null')
    ok(bool(d) and d['hidden'] and not d['started'] and d['dom'] == 0, f"while app/ loads, the old page is hidden, has no stylesheet or app markup and never started: {d}")
    ctx.close()

    # 3. ?old=1, the way out for support
    ctx = context(b); pg = page(ctx, 'escape')
    go(pg, BASE + '?old=1'); pg.evaluate("localStorage.setItem('rivl:design', 'new')")
    go(pg, BASE + '?old=1#scores'); old_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/' and w['old'] and w['design'] == 'old', f"?old=1 with 'new' stored: no redirect, 'old' stored ({w['design']})")
    go(pg, BASE + '#scores'); old_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/' and w['old'], 'and the plain address stays old after that')
    ctx.close()

    # 4 and 5. the Settings rows both ways, with follows, theme and recent searches carried across
    ctx = context(b, color_scheme='light'); pg = page(ctx, 'rows')
    go(pg, BASE + '?fx=1#scores'); old_ready(pg)
    pg.evaluate("""() => { HW.favs.toggle('nba', '13'); HW.v5.fplayers.toggle({ lk: 'nba', id: '3945274', name: 'Luka Doncic', short: 'L. Doncic', team: 'LAL', teamId: '13', img: '', color: '' });
      HW.store.set('v5:theme', 'dark'); HW.store.set('v5:xrecent', ['zion williamson']); }""")
    go(pg, BASE + '?fx=1#settings/menu'); pg.wait_for_selector('.set380 [data-act="design-new"]', timeout=10000)
    row = pg.inner_text('.set380 [data-act="design-new"]')
    ok('Try the new RIVL' in row and 'Old RIVL is on' in row, f'old settings list: the row reads "{row.replace(chr(10), " / ")}"')
    go(pg, BASE + '?fx=1#settings'); pg.wait_for_selector('#you27 .yd27', timeout=10000)
    row = pg.inner_text('#you27 .yd27')
    ok('Try the new RIVL' in row and 'Old RIVL is on' in row, f'old You page: the row reads "{row.replace(chr(10), " / ")}"')
    pg.click('#you27 .yd27'); app_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/app/' and w['hash'] == '#today' and w['page'] == 'today' and w['design'] == 'new', f"tapping it stores 'new' and opens app/ on Games: {w['search']}{w['hash']} ({w['page']})")
    go(pg, BASE + 'app/?fx=1#settings'); app_ready(pg)
    pg.wait_for_selector('#set-design', timeout=10000); card = pg.inner_text('#set-design')
    ok('Use the old RIVL' in card, f'new Settings: the About row reads "{card.replace(chr(10), " / ")}"')
    ok(w['theme'] == 'dark', f"theme carried old -> new (dark): {w['theme']}")
    f = pg.evaluate("import('./core/follows.js').then(m => ({ teams: m.teams(), players: m.players().map(p => p.lk + ':' + p.id) }))")
    ok('13' in (f['teams'].get('nba') or []) and 'nba:3945274' in f['players'], f"follows carried old -> new: teams {f['teams']}, players {f['players']}")
    card = pg.inner_text('#set-following')
    ok('My teams' in card and 'My players' in card, f'the new Settings Following group counts the follows: "{card.replace(chr(10), " / ")}"')
    go(pg, BASE + 'app/?fx=1#search'); app_ready(pg); pg.wait_for_timeout(800)
    ok('zion williamson' in pg.inner_text('#main').lower(), 'recent searches carried old -> new (Search shows "zion williamson")')
    pg.evaluate("""() => Promise.all([import('./core/follows.js'), import('./core/prefs.js')]).then(([f, p]) => {
      f.toggleTeam('wnba', '17'); f.togglePlayer({ lk: 'wnba', id: '2998928', name: 'Breanna Stewart', short: 'B. Stewart', team: 'NY', teamId: '9', img: '', color: '' }); p.set('theme', 'light'); })""")
    go(pg, BASE + 'app/?fx=1#settings'); app_ready(pg); pg.wait_for_selector('#set-design button', timeout=10000)
    pg.click('#set-design button'); old_ready(pg); pg.wait_for_timeout(600); w = where(pg)
    ok(w['path'] == '/rivl/' and w['search'] == '?fx=1' and w['hash'] == '#settings' and w['design'] == 'old' and w['old'], f"Use the old RIVL stores 'old' and opens ../{w['search']}{w['hash']}")
    o = pg.evaluate("({ wnba: HW.favs.all().wnba || [], nba: HW.favs.all().nba || [], players: HW.v5.fplayers.all().map(p => p.lk + ':' + p.id), theme: HW.store.get('v5:theme'), attr: document.documentElement.getAttribute('data-theme') })")
    ok('17' in o['wnba'] and '13' in o['nba'] and 'wnba:2998928' in o['players'] and 'nba:3945274' in o['players'], f"follows carried new -> old: {o['nba']} {o['wnba']} {o['players']}")
    ok(o['theme'] == 'light' and o['attr'] == 'light', f"theme carried new -> old (light): stored {o['theme']}, page {o['attr']}")
    go(pg, BASE + '?fx=1#scores'); old_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/', 'and the plain address now stays old')
    ctx.close()

    # 4b. Back across the switch: after "Use the old RIVL", Back stays in the old app; "Try the new RIVL" opens Games and
    # Back after it stays in the new app; ?new=1 keeps the new app with 'old' stored (the way out, as ?old=1)
    ctx = context(b); pg = page(ctx, 'back')
    go(pg, BASE + '?old=1'); pg.evaluate("localStorage.setItem('rivl:design', 'new')")
    go(pg, BASE + 'app/?fx=1#today'); app_ready(pg)
    pg.evaluate("location.hash = '#settings'"); pg.wait_for_selector('#set-design button', timeout=10000)
    pg.click('#set-design button'); old_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/' and w['old'], f"Use the old RIVL opens the old app ({w['path']}{w['hash']})")
    pg.go_back(); pg.wait_for_timeout(400); old_ready(pg); pg.wait_for_timeout(600); w = where(pg)
    ok(w['path'] == '/rivl/' and w['old'] and w['design'] == 'old', f"Back after Use the old RIVL stays in the old app ({w['path']}{w['hash']})")
    go(pg, BASE + '?fx=1#scores'); old_ready(pg)
    pg.evaluate("location.hash = '#settings'"); pg.wait_for_selector('#you27 .yd27', timeout=10000)
    pg.click('#you27 .yd27'); app_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/app/' and w['hash'] == '#today' and w['page'] == 'today', f"Try the new RIVL lands on Games ({w['hash']} on {w['page']})")
    pg.go_back(); pg.wait_for_timeout(400); app_ready(pg); pg.wait_for_timeout(600); w = where(pg)
    ok(w['path'] == '/rivl/app/' and w['design'] == 'new', f"Back after Try the new RIVL stays in the new app ({w['path']}{w['hash']} on {w['page']})")
    pg.evaluate("localStorage.setItem('rivl:design', 'old')")
    go(pg, BASE + 'app/?fx=1#stats'); old_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/' and w['hash'] == '#stats', f"app/ with 'old' stored opens the old app with the same hash ({w['path']}{w['hash']})")
    go(pg, BASE + 'app/?fx=1&new=1#stats'); app_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/app/' and w['page'] == 'leagues' and w['design'] == 'new', f"?new=1 keeps the new app and stores 'new' ({w['design']})")
    ctx.close()

    # 6. offline: the new app after one online visit
    ctx = context(b, sw='allow'); pg = page(ctx, 'offline-new')
    go(pg, BASE + '?fx=1#scores'); pg.wait_for_function('navigator.serviceWorker.controller', timeout=20000); old_ready(pg); pg.wait_for_timeout(1500)
    go(pg, BASE + '?fx=1#settings'); pg.wait_for_selector('#you27 .yd27', timeout=10000); pg.click('#you27 .yd27'); app_ready(pg)
    go(pg, BASE + '?fx=1#standings'); app_ready(pg); pg.wait_for_timeout(2500)   # one online visit, every screen module the test needs loaded
    go(pg, BASE + 'app/?fx=1#team/nba/13'); app_ready(pg); pg.wait_for_timeout(1500)
    st = pg.evaluate("""async () => { const c = await caches.open('rivl-app'); const ks = (await c.keys()).map(q => q.url.replace(location.origin, ''));
      const idx = await caches.match('/rivl/index.html'); const t = idx ? await idx.text() : '';
      return { n: ks.length, appIndex: ks.includes('/rivl/app/index.html'), engine: ks.filter(u => /^\\/rivl\\/(config|js\\/core|js\\/rating)\\.js$/.test(u)), shellOld: t.includes('id="seg27"'), shellApp: t.includes('type="module" src="app.js"'),
        keys: await caches.keys() }; }""")
    if VERBOSE: print(json.dumps(st))
    ok(st['appIndex'] and st['n'] > 20 and len(st['engine']) == 3, f"rivl-app holds app/index.html, {st['n']} files, the engine copies {st['engine']}")
    ok(st['shellOld'] and not st['shellApp'], "the old app's offline page (./index.html) is still the old app")
    ctx.set_offline(True)
    go(pg, BASE + '?fx=1#standings', wait_until='domcontentloaded'); app_ready(pg, 20000); w = where(pg)
    ok(w['path'] == '/rivl/app/' and w['page'] == 'leagues', f"offline: the normal link opens the new app from its saved copy (#standings -> {w['page']})")
    go(pg, BASE + 'app/?fx=1#team/nba/13', wait_until='domcontentloaded'); app_ready(pg, 20000); w = where(pg)
    ok(w['page'] == 'team' and len(pg.inner_text('#main')) > 20, 'offline: a deep link straight to app/ opens and draws')
    go(pg, BASE + '?old=1#scores', wait_until='domcontentloaded'); old_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/' and w['old'], 'offline: ?old=1 opens the old app from the shell')
    ctx.set_offline(False); ctx.close()

    # a stored 'new' on a phone that never opened the new app, offline: stays on the old app rather than a dead page
    ctx = context(b, sw='allow'); pg = page(ctx, 'offline-unseen')
    go(pg, BASE + '#scores'); pg.wait_for_function('navigator.serviceWorker.controller', timeout=20000); old_ready(pg); pg.wait_for_timeout(1500)
    pg.evaluate("localStorage.setItem('rivl:design', 'new')"); ctx.set_offline(True)
    go(pg, BASE + '#scores', wait_until='domcontentloaded'); old_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/' and w['old'], "offline, 'new' stored but app/ never opened here: the old app opens instead of an error")
    ctx.set_offline(False); ctx.close()

    # 7. the old app offline, fresh install
    ctx = context(b, sw='allow'); pg = page(ctx, 'offline-old')
    go(pg, BASE + '#scores'); pg.wait_for_function('navigator.serviceWorker.controller', timeout=20000); old_ready(pg); pg.wait_for_timeout(2000)
    ctx.set_offline(True)
    go(pg, BASE + '#standings', wait_until='domcontentloaded'); old_ready(pg); w = where(pg)
    ok(w['path'] == '/rivl/' and w['old'], 'the old app opens offline (default old)')
    ctx.set_offline(False); ctx.close()

    # 8. a v519 install updates to this version
    prev = tempfile.mkdtemp(prefix='rivl-prev-')
    try:
        subprocess.run(f"git -C '{REPO}' archive {PREV} | tar -x -C '{prev}'", shell=True, check=True)
        ROOTS['prev'] = prev; CUR['r'] = 'prev'
        ver = open(os.path.join(REPO, 'sw.js')).read().split("const VERSION = 'rivl-v", 1)[1].split("'", 1)[0]
        pv = open(os.path.join(prev, 'sw.js')).read().split("const VERSION = 'rivl-v", 1)[1].split("'", 1)[0]

        def state(pg):
            return pg.evaluate("""async () => { const r = await navigator.serviceWorker.getRegistration(); const ks = await caches.keys(); const sh = {};
              for (const k of ks.filter(k => k.endsWith('-shell'))) { const c = await caches.open(k); sh[k] = [...new Set((await c.keys()).map(q => q.url).filter(u => /\\?v=/.test(u)).map(u => u.split('?v=')[1]))]; }
              return { ctl: !!navigator.serviceWorker.controller, active: r && r.active && r.active.state, waiting: !!(r && r.waiting), keys: ks, sh,
                stamps: [...new Set([...document.querySelectorAll('script[src*="?v="],link[rel=stylesheet][href*="?v="]')].map(e => (e.src || e.href).split('?v=')[1]))], path: location.pathname }; }""")
        ctx = context(b, sw='allow'); pg = page(ctx, 'update')
        navs = []; pg.on('framenavigated', lambda fr: fr == pg.main_frame and navs.append(fr.url))
        go(pg, BASE + '#home'); pg.wait_for_function('navigator.serviceWorker.controller', timeout=20000); pg.wait_for_timeout(2500)
        s0 = state(pg)
        ok(s0['ctl'] and f'rivl-v{pv}-shell' in s0['keys'] and s0['stamps'] == [pv], f'v{pv} installed and in control')
        pg.evaluate("caches.open('rivl-data').then(c => c.put('/probe', new Response('x')))")
        go(pg, BASE + 'app/?fx=1#today'); pg.wait_for_timeout(3000)   # the preview opened under the old worker (network only)
        go(pg, BASE + '#home'); pg.wait_for_timeout(1000)
        CUR['r'] = 'cur'; n0 = len(navs)
        pg.reload()
        pg.wait_for_function(f"[...document.querySelectorAll('script[src*=\"?v=\"]')].some(s => s.src.endsWith('?v={ver}'))", timeout=30000)
        pg.wait_for_timeout(4000); s1 = state(pg)
        if VERBOSE: print(json.dumps(s1))
        ok(s1['active'] == 'activated' and not s1['waiting'], f'v{ver} worker active, nothing waiting')
        ok(f'rivl-v{ver}-shell' in s1['keys'] and f'rivl-v{pv}-shell' not in s1['keys'], f'old shell cache removed, rivl-v{ver}-shell made')
        ok(s1['sh'].get(f'rivl-v{ver}-shell') == [ver], f"the new shell holds only ?v={ver} files: {s1['sh']}")
        ok('rivl-data' in s1['keys'] and pg.evaluate("caches.open('rivl-data').then(c => c.match('/probe')).then(r => !!r)"), 'feed copies (rivl-data) kept across the update')
        ok(s1['stamps'] == [ver] and s1['path'] == '/rivl/', f"the page runs v{ver} and is still the old app (default old): {s1['stamps']} {s1['path']}")
        ok(len(navs) - n0 <= 2, f'no reload loop ({len(navs) - n0} navigations)')
        pg.evaluate("localStorage.setItem('rivl:design', 'new')"); go(pg, BASE + '?fx=1#scores'); app_ready(pg); pg.wait_for_timeout(2000)
        ok(pg.evaluate("caches.open('rivl-app').then(c => c.match('/rivl/app/index.html')).then(r => !!r)"), 'after the update, choosing new opens app/ and saves it in rivl-app')
        ctx.set_offline(True); go(pg, BASE + '?fx=1#scores', wait_until='domcontentloaded'); app_ready(pg, 20000)
        ok(where(pg)['page'] == 'today', 'and it opens offline after that')
        ctx.set_offline(False); ctx.close()
    finally:
        CUR['r'] = 'cur'; shutil.rmtree(prev, ignore_errors=True)
    b.close()

srv.shutdown()
fails = [l for l in OUT if l.startswith('FAIL')]
print(f'\n{len(OUT) - len(fails)} passed, {len(fails)} failed; new app page errors: {ERRS}')
sys.exit(1 if fails or ERRS else 0)
