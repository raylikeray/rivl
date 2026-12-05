# v516 helpers: a small stand-in for ESPN whose scoreboard and standings the test changes between polls.
# Nothing here reaches the network. W is the world the mock answers from; a test edits it and the next request sees it.
import json, re, os, collections, datetime
try:
    from zoneinfo import ZoneInfo
except Exception:
    ZoneInfo = None
import http.server, socketserver, functools, threading
from playwright.sync_api import sync_playwright

# These scripts serve this very checkout themselves, on a port of their own, so a server someone else left running on
# 8777 (perhaps from another copy of the repo) can never be what gets tested. RIVL_PORT changes the port.
PORT = int(os.environ.get('RIVL_PORT', '8516'))
REPO = os.environ.get('RIVL_REPO') or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))   # RIVL_REPO: serve another checkout (to compare with main)
class _H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a, **k): pass
    def translate_path(self, path):          # the app lives at /rivl/ whatever the checkout's folder is called
        p = path.split('?', 1)[0].split('#', 1)[0]
        if p == '/rivl' or p.startswith('/rivl/'): return os.path.join(REPO, *[x for x in p[5:].split('/') if x and x not in ('.', '..')])
        return os.path.join(REPO, '__nothing_here__')
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
class _S(socketserver.ThreadingTCPServer): allow_reuse_address = True; daemon_threads = True
_srv = _S(('127.0.0.1', PORT), _H); threading.Thread(target=_srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/rivl/'
TZ = 'America/Chicago'
VW = {'width': 390, 'height': 844}

def today():
    # the app's basketball day: the date on the viewer's clock, rolled back before 4 AM (js/core.js todayCT)
    now = datetime.datetime.now(ZoneInfo(TZ)) if ZoneInfo else datetime.datetime.utcnow() - datetime.timedelta(hours=6)
    return (now - datetime.timedelta(hours=4)).strftime('%Y-%m-%d')
TODAY = today()

def launch(p):
    # the bundled browser when Playwright has one, otherwise the system Chrome (RIVL_CHROME overrides the path)
    exe = os.environ.get('RIVL_CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
    if not os.environ.get('RIVL_CHROME'):
        try: return p.chromium.launch()
        except Exception: pass
    return p.chromium.launch(executable_path=exe, args=['--no-sandbox'])

NBA = {
  '25': dict(abbr='OKC', name='Oklahoma City Thunder', short='Thunder', loc='Oklahoma City', color='007ac1', conf='Western Conference'),
  '7':  dict(abbr='DEN', name='Denver Nuggets', short='Nuggets', loc='Denver', color='0e2240', conf='Western Conference'),
  '2':  dict(abbr='BOS', name='Boston Celtics', short='Celtics', loc='Boston', color='007a33', conf='Eastern Conference'),
  '4':  dict(abbr='CHI', name='Chicago Bulls', short='Bulls', loc='Chicago', color='ce1141', conf='Eastern Conference'),
}
COL = {
  '150': dict(abbr='DUKE', name='Duke Blue Devils', short='Duke', loc='Duke', color='003087', conf='Atlantic Coast Conference'),
  '153': dict(abbr='UNC', name='North Carolina Tar Heels', short='North Carolina', loc='North Carolina', color='7bafd4', conf='Atlantic Coast Conference'),
  '41':  dict(abbr='CONN', name='UConn Huskies', short='UConn', loc='UConn', color='0c2340', conf='Big East Conference'),
  '269': dict(abbr='MARQ', name='Marquette Golden Eagles', short='Marquette', loc='Marquette', color='003366', conf='Big East Conference'),
}
TEAMS = {'nba': NBA, 'ncaam': COL}
PATH = {'basketball/nba': 'nba', 'basketball/mens-college-basketball': 'ncaam', 'basketball/wnba': 'wnba', 'basketball/womens-college-basketball': 'ncaaw'}

def fresh_world():
    return {
      # what the standings feed says: team id -> [wins, losses]
      'stand': {'nba': {'25': [5, 0], '7': [3, 2], '2': [4, 1], '4': [1, 4]}, 'ncaam': {'150': [9, 0], '153': [7, 2], '41': [8, 1], '269': [6, 3]}},
      # today's scoreboard: id, home, away, state, home score, away score, the record printed under each side
      'games': {'nba': [dict(id='9001', home='25', away='7', state='in', hs=101, as_=99, rh='5-0', ra='3-2')],
                'ncaam': [dict(id='9101', home='150', away='41', state='in', hs=60, as_=66, rh='9-0', ra='8-1')]},
      'hits': collections.Counter(), 'log': []}
W = fresh_world()
def reset():
    W.clear(); W.update(fresh_world())

def team_obj(lk, tid):
    t = TEAMS[lk][tid]; lg = 'nba' if lk == 'nba' else 'ncaa'
    logo = f'https://a.espncdn.com/i/teamlogos/{lg}/500/{t["abbr"].lower() if lk == "nba" else tid}.png'
    return {'id': tid, 'abbreviation': t['abbr'], 'displayName': t['name'], 'shortDisplayName': t['short'], 'name': t['name'].replace(t['loc'] + ' ', ''), 'location': t['loc'], 'color': t['color'], 'alternateColor': 'ffffff', 'logo': logo, 'logos': [{'href': logo}]}

def event(lk, g):
    st = g['state']; detail = {'pre': '7:00 PM', 'in': '2:10 - 4th', 'post': 'Final'}[st]
    comp = lambda tid, home, sc, rec: {'homeAway': 'home' if home else 'away', 'team': team_obj(lk, tid), 'score': '' if st == 'pre' else str(sc), 'winner': st == 'post' and ((g['hs'] > g['as_']) == home),
        # as ESPN sends it: overall first (abbreviation "Game" once it includes this game, "Total" before), then the splits
        'records': [{'name': 'overall', 'abbreviation': 'Game' if st == 'post' and g.get('incl') else 'Total', 'type': 'total', 'summary': rec}, {'name': 'Home', 'type': 'home', 'summary': '0-0'}, {'name': 'Road', 'type': 'road', 'summary': '0-0'}] if rec else []}
    return {'id': g['id'], 'date': g.get('date') or f'{TODAY}T23:00Z', 'season': {'year': 2027, 'type': g.get('stype', 2), 'slug': 'regular-season'},
            'competitions': [{'competitors': [comp(g['home'], True, g['hs'], g['rh']), comp(g['away'], False, g['as_'], g['ra'])],
              'status': {'type': {'state': st, 'shortDetail': detail, 'detail': detail, 'completed': st == 'post', 'name': 'STATUS_FINAL' if st == 'post' else 'STATUS_IN_PROGRESS' if st == 'in' else 'STATUS_SCHEDULED'}, 'period': (2 if lk != 'nba' else 4) if st != 'pre' else 0, 'displayClock': '2:10' if st == 'in' else '0:00'},
              'conferenceCompetition': bool(g.get('conf')), 'neutralSite': bool(g.get('neutral')), 'broadcasts': []}], 'status': {}}

def standings(lk):
    def entry(tid, k):
        w, l = W['stand'][lk][tid]; gp = max(1, w + l)
        st = [{'name': 'wins', 'value': w}, {'name': 'losses', 'value': l}, {'name': 'streak', 'displayValue': 'W2'}, {'name': 'Home', 'displayName': 'Home', 'displayValue': f'{w}-0'}, {'name': 'Road', 'displayName': 'Road', 'displayValue': f'0-{l}'}]
        if lk == 'nba':   # the pros: differential is already points a game
            st += [{'name': 'playoffSeed', 'value': k + 1}, {'name': 'avgPointsFor', 'value': 112.0}, {'name': 'avgPointsAgainst', 'value': 110.1}, {'name': 'differential', 'value': 1.9, 'displayValue': '+1.9'}, {'name': 'pointDifferential', 'value': round(1.9 * gp), 'displayValue': f'+{round(1.9 * gp)}'}]
        else:             # college has no per-game differential, only the season's total (Duke 82.8 for, 63.7 against over nine games: +172)
            pf, pa = (82.8, 63.7) if tid == '150' else (80.0, 69.5) if tid == '153' else (75.0, 70.0)
            tot = round((pf - pa) * gp)
            st += [{'name': 'pointDifferential', 'value': tot, 'displayValue': f'+{tot}'}]
            if not W.get('noavg'): st += [{'name': 'avgPointsFor', 'value': pf}, {'name': 'avgPointsAgainst', 'value': pa}, {'name': 'pointsFor', 'value': round(pf * gp)}, {'name': 'pointsAgainst', 'value': round(pa * gp)}]
        return {'team': team_obj(lk, tid), 'stats': st}
    confs = []
    for tid, t in TEAMS[lk].items():
        if t['conf'] not in confs: confs.append(t['conf'])
    return {'seasonDisplayName': '2026-27', 'children': [{'name': c, 'abbreviation': c.split()[0], 'standings': {'entries': [entry(tid, k) for k, tid in enumerate([x for x in TEAMS[lk] if TEAMS[lk][x]['conf'] == c])]}} for c in confs]}

def schedule(lk, tid):
    evs = [event(lk, g) for g in W['games'][lk] if tid in (g['home'], g['away'])]
    return {'team': team_obj(lk, tid), 'events': evs}

def answer(url):
    m = re.search(r'/sports/(basketball/[a-z-]+)/', url); lk = PATH.get(m.group(1)) if m else None
    tail = url.split('?')[0]
    if lk is None: return {}
    if '/scoreboard' in url:
        W['hits']['scoreboard:' + lk] += 1
        dm = re.search(r'dates=(\d{8})', url)
        if lk in W['games'] and dm and dm.group(1) == TODAY.replace('-', ''): return {'events': [event(lk, g) for g in W['games'][lk]]}
        return {'events': []}
    if lk not in TEAMS:
        return {'athletes': [], 'categories': [], 'pagination': {'pages': 1}} if 'byathlete' in url else {}
    if tail.endswith('/standings'):
        if 'season=' in url: return {}
        W['hits']['standings:' + lk] += 1; return standings(lk)
    if tail.endswith('/teams'): return {'sports': [{'leagues': [{'teams': [{'team': team_obj(lk, t)} for t in TEAMS[lk]]}]}]}
    tm = re.search(r'/teams/(\d+)(/[a-z]+)?', tail)
    if tm and tm.group(1) in TEAMS[lk]:
        tid, sub = tm.group(1), tm.group(2) or ''
        W['hits'][f'team{sub}:{lk}:{tid}'] += 1
        if sub == '/schedule': return schedule(lk, tid)
        if sub == '/roster': return {'team': team_obj(lk, tid), 'athletes': [{'id': f'{tid}0{i}', 'displayName': f'Player {i}', 'jersey': str(i), 'position': {'abbreviation': 'G'}, 'injuries': []} for i in range(1, 6)]}
        return {'team': team_obj(lk, tid)}
    if 'byathlete' in url: return {'athletes': [], 'categories': [], 'pagination': {'pages': 1}}
    if '/rankings' in url: return W.get('rankings', {})   # a test can set what the polls answer (ESPN has sent an empty list)
    if '/injuries' in url: return {'injuries': []}
    if '/news' in url: return {'articles': []}
    return {}

PNG = bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082')
def route(r, q):
    u = q.url
    if u.startswith(f'http://127.0.0.1:{PORT}/'):
        if '/tipoff/' in u: return r.fulfill(status=404, body='')
        return r.continue_()
    if 'espn.com' in u and '/apis/' in u:
        W['log'].append(u)
        return r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body=json.dumps(answer(u)))
    if re.search(r'\.(png|jpg|jpeg|webp|svg)(\?|$)', u) or 'espncdn' in u: return r.fulfill(status=200, content_type='image/png', body=PNG)
    return r.abort()   # fonts, wikipedia, anything else off the box

def init_js(favs=None, legacy=False, extra=''):
    favs = favs if favs is not None else {'nba': ['25'], 'ncaam': ['150']}
    return ("localStorage.setItem('hw:v5:onboarded','true');localStorage.setItem('hw:v5:installDismissed','1');"
            + f"localStorage.setItem('hw:favs',{json.dumps(json.dumps(favs))});"
            + f"localStorage.setItem('hw:v5:rv27','{'false' if legacy else 'true'}');" + extra)

def context(b, favs=None, legacy=False, scheme='light', extra='', once=True):
    # once=True: the storage set-up runs on the first page load only, so a reload keeps what the app itself stored
    ctx = b.new_context(viewport=VW, service_workers='block', color_scheme=scheme, is_mobile=True, has_touch=True, device_scale_factor=1, timezone_id=TZ)
    js = init_js(favs, legacy, extra)
    ctx.add_init_script("if(!sessionStorage.getItem('p516')||" + ('false' if once else 'true') + "){sessionStorage.setItem('p516','1');" + js + "}")
    return ctx

def page(ctx, errs):
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:400])); pg.route('**/*', route); return pg

def poll(pg, ms=1200):
    # the next poll now, instead of waiting out the 25 s timer: coming back to the app polls at once. The scoreboard
    # answers in hand are dropped first, which is what those 25 s would have done (they are kept for 20)
    pg.evaluate("(() => { for (const k of [...HW.cache.keys()]) if (k.includes('/scoreboard')) HW.cache.delete(k); document.dispatchEvent(new Event('visibilitychange')); })()"); pg.wait_for_timeout(ms)

def has_rec(text, rec):
    # a record like 5-1 as its own token, never inside a score such as 105-101
    return re.search(r'(?<![\d-])' + re.escape(rec) + r'(?![\d-])', text or '') is not None

class Check:
    def __init__(self): self.fails = []; self.n = 0
    def ok(self, cond, what, got=None):
        self.n += 1
        print(('ok   ' if cond else 'FAIL ') + what + ('' if cond or got is None else '   got: ' + repr(got)[:300]))
        if not cond: self.fails.append(what)
    def done(self, errs):
        print('errs', errs); print(f'{self.n - len(self.fails)}/{self.n} checks passed' + ('' if not self.fails else '   FAILED: ' + '; '.join(self.fails)))
        raise SystemExit(1 if self.fails or errs else 0)
