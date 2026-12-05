"""Browser check of next/. Fixture path in three time zones and with the clock moved, then the live code path with
ESPN replaced by the stand-in answers in standin.json. Needs Playwright and Chrome. Serve a folder that holds a link
named rivl to the repo:  RV_SERVE=/path/to/folder python3 next/tools/test_next.py [-v] [-d]
-v lists every call, -d prints the one-line digest of each answer (logos, photos, labels, next game). RV_PORT sets the port."""
import json, sys, subprocess, time
from playwright.sync_api import sync_playwright
PORT = int(__import__('os').environ.get('RV_PORT', '8791'))
import os
SERVE = os.environ.get('RV_SERVE', '/home/claude/rvserve')   # a folder holding a link named rivl to the repo
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=SERVE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
S = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'standin.json')))
def run(p, name, url, tz, standin, later=None):
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    cx = b.new_context(timezone_id=tz, viewport={'width': 412, 'height': 915}); pg = cx.new_page(); errs = []; ext = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append('pageerror ' + str(e)))
    def route(r):
        u = r.request.url
        if u.startswith('http://127.0.0.1'): return r.continue_()
        ext.append(u)
        if standin and u in S['net']: return r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body=json.dumps(S['net'][u]))
        if standin: return r.fulfill(status=404, content_type='application/json', headers={'access-control-allow-origin': '*'}, body='{}')
        return r.abort()
    pg.route('**/*', route)
    if later: pg.clock.set_fixed_time(later)
    if standin:
        pg.clock.set_fixed_time(__import__('datetime').datetime.fromtimestamp(S['now'] / 1000, __import__('datetime').timezone.utc))
        pg.add_init_script("localStorage.setItem('hw:favs', %s); localStorage.setItem('hw:v5:players', %s);" % (json.dumps(json.dumps(S['follows']['favs'])), json.dumps(json.dumps(S['follows']['players']))))
    pg.goto(f'http://127.0.0.1:{PORT}/rivl/next/{url}'); 
    for _ in range(90):
        if pg.evaluate('!!(window.RVCHECK && window.RVCHECK.done)'): break
        time.sleep(0.5)
    R = pg.evaluate('window.RVCHECK'); st = pg.evaluate("JSON.stringify(Object.keys(localStorage).sort())")
    if standin: errs = [e for e in errs if 'Failed to load resource' not in e]   # the stand-in answers 404 for feeds it does not have, as ESPN would for a missing one
    print(f'== {name}: {len(R["results"])} calls, {R["bad"]} failed, console errors {len(errs)}, outside requests {len(ext)}')
    for r in R['results']:
        if not r['ok'] or '-v' in sys.argv: print('  ', 'ok  ' if r['ok'] else 'FAIL', r['fn'], json.dumps(r['args']), '|', r['label'], '| fields', r['checked'], '| empty', r['empty'], '| err', r['error'], [f['path'] + ' ' + str(f['detail']) for f in r['fails']][:6], r['strays'])
    if '-d' in sys.argv:
        for r in R['results']:
            if r.get('digest'): print('   ', r['fn'], json.dumps(r['args']), '=>', r['digest'][:420])
    for e in errs[:8]: print('   console:', e[:300])
    print('   storage keys after run:', st)
    if later: print('   sixteen days after the fixtures were built:', pg.evaluate("RV.today().then(t => JSON.stringify([t.date, t.day.text, t.isToday, t.myTeams[2].next.start.text, t.leagues[0].games[0].start.day]))"))
    b.close(); return R
with sync_playwright() as p:
    run(p, 'fixtures, Central', 'index.html', 'America/Chicago', False)
    run(p, 'fixtures, UTC', 'index.html', 'UTC', False)
    run(p, 'fixtures, Tokyo, forced tz', 'index.html?tz=America/Los_Angeles', 'Asia/Tokyo', False)
    run(p, 'fixtures, clock moved to Dec 20', 'index.html', 'America/Chicago', False, later=__import__('datetime').datetime(2026, 12, 21, 1, 0, tzinfo=__import__('datetime').timezone.utc))
    run(p, 'live path against stand-in ESPN answers', 'index.html?live=1', 'America/Chicago', True)
srv.terminate()
