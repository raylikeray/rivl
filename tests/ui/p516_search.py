# v516 search logic: gender words, the two-programme school answer, "Which one?" lists, labelled answer cards,
# stray letters, whole-name headlines, tonight's games. Every case prints PASS or FAIL.
#
# Self-contained: its own stand-in ESPN feeds (men's and women's programmes for South Carolina, USC, Tennessee, Texas and
# others, plus a few pro teams). The app must be served so its path is /rivl/. Port and folder:
#   python3 p516_search.py [--port 8917] [--shots DIR]
# With no server on that port it starts one on the folder above the repo (the repo folder must be named rivl; a symlink
# folder works: /somewhere/rivl -> this repo, then --root /somewhere).
import sys, os, json, re, datetime, threading, http.server, socketserver, functools, urllib.request
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright

ARG = lambda k, d=None: (sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d)
PORT = int(ARG('--port', '8917')); SHOTS = ARG('--shots'); ROOT = ARG('--root')
HERE = os.path.dirname(os.path.abspath(__file__))
BASE = f'http://127.0.0.1:{PORT}/rivl/'
def _up():
    try: urllib.request.urlopen(BASE + 'index.html', timeout=1); return True
    except Exception: return False
if not _up():
    root = ROOT or os.path.abspath(os.path.join(HERE, '..', '..', '..'))
    H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root); H.log_message = lambda *a, **k: None
    class Q(socketserver.ThreadingTCPServer): allow_reuse_address = True; daemon_threads = True
    threading.Thread(target=Q(('127.0.0.1', PORT), H).serve_forever, daemon=True).start()

# ---------- stand-in feeds ----------
now = datetime.datetime.now(ZoneInfo('America/Chicago'))
TODAY = (now - datetime.timedelta(days=1) if now.hour < 4 else now).strftime('%Y-%m-%d')
def day(off, hhmm='01:00'):   # a UTC stamp that falls on Central day TODAY+off in the evening
    d = datetime.datetime.strptime(TODAY, '%Y-%m-%d') + datetime.timedelta(days=off + 1)
    return d.strftime('%Y-%m-%d') + f'T{hhmm}Z'

# id: (abbr, location, mascot/nickname, short)
NBA = {'13': ('LAL', 'Los Angeles', 'Lakers'), '12': ('LAC', 'LA', 'Clippers'), '25': ('OKC', 'Oklahoma City', 'Thunder'), '14': ('MIA', 'Miami', 'Heat'),
       '27': ('WSH', 'Washington', 'Wizards'), '18': ('NY', 'New York', 'Knicks'), '5': ('CLE', 'Cleveland', 'Cavaliers')}
WNBA = {'6': ('LA', 'Los Angeles', 'Sparks'), '9': ('NY', 'New York', 'Liberty'), '16': ('WSH', 'Washington', 'Mystics'), '17': ('LV', 'Las Vegas', 'Aces')}
COL = {'2579': ('SC', 'South Carolina', 'Gamecocks'), '30': ('USC', 'USC', 'Trojans'), '2633': ('TENN', 'Tennessee', 'Volunteers'), '251': ('TEX', 'Texas', 'Longhorns'),
       '249': ('UNT', 'North Texas', 'Mean Green'), '245': ('TA&M', 'Texas A&M', 'Aggies'), '153': ('UNC', 'North Carolina', 'Tar Heels'), '151': ('ECU', 'East Carolina', 'Pirates'),
       '324': ('CCU', 'Coastal Carolina', 'Chanticleers'), '150': ('DUKE', 'Duke', 'Blue Devils'), '41': ('CONN', 'UConn', 'Huskies'), '2390': ('MIA', 'Miami', 'Hurricanes'),
       '264': ('WASH', 'Washington', 'Huskies'), '55': ('JVST', 'Jacksonville State', 'Gamecocks'), '2710': ('WIU', 'Western Illinois', 'Leathernecks'), '258': ('UVA', 'Virginia', 'Cavaliers'),
       '2335': ('LIB', 'Liberty', 'Flames')}
SHORT = {'55': 'Jax State', '2710': 'W Illinois'}
MEN_ONLY = {'2250': ('GONZ', 'Gonzaga', 'Bulldogs')}
WOMEN_NAME = {'2633': 'Tennessee Lady Volunteers'}
def tobj(lk, tid):
    if lk in ('nba', 'wnba'):
        a, loc, nick = (NBA if lk == 'nba' else WNBA)[tid]; name = f'{loc} {nick}'; short = nick
    else:
        a, loc, nick = (COL.get(tid) or MEN_ONLY[tid]); name = WOMEN_NAME.get(tid) if lk == 'ncaaw' and tid in WOMEN_NAME else f'{loc} {nick}'; short = SHORT.get(tid, loc)
    logo = f'https://a.espncdn.com/i/teamlogos/{lk}/500/{tid}.png'
    return {'id': tid, 'abbreviation': a, 'displayName': name, 'shortDisplayName': short, 'name': nick, 'location': loc, 'color': '224488', 'alternateColor': 'ffffff', 'logo': logo, 'logos': [{'href': logo}]}
def teams(lk):
    ids = list(NBA) if lk == 'nba' else list(WNBA) if lk == 'wnba' else list(COL) + (list(MEN_ONLY) if lk == 'ncaam' else [])
    return ids
# records: the men's and the women's are different on purpose, so a wrong-programme answer shows
REC = {'ncaam': {'2579': (7, 1), '30': (8, 1), '2633': (6, 2), '251': (5, 3), '150': (7, 2), '153': (6, 3), '41': (5, 4), '2390': (4, 4), '264': (3, 5)},
       'ncaaw': {'2579': (10, 0), '30': (9, 2), '2633': (4, 4), '251': (11, 1), '150': (8, 3), '153': (9, 1), '41': (12, 0), '2390': (6, 1), '264': (7, 3)},
       'nba': {'13': (17, 5), '12': (9, 13), '25': (11, 11), '14': (14, 7), '27': (4, 17), '18': (13, 8), '5': (15, 6)}, 'wnba': {'6': (21, 23), '9': (26, 18), '16': (14, 30), '17': (31, 13)}}
RANK = {('ncaaw', '2579'): 1, ('ncaaw', '41'): 2, ('ncaam', '150'): 5}
# the next opponent of each team: different for the men and the women
NEXT = {'ncaam': {'2579': '2710', '30': '264', '2633': '251', '251': '249', '150': '153', '153': '150', '41': '258', '2390': '151', '264': '30'},
        'ncaaw': {'2579': '251', '30': '41', '2633': '153', '251': '2579', '150': '2390', '153': '2633', '41': '30', '2390': '150', '264': '324'},
        'nba': {'13': '25', '12': '14', '25': '13', '14': '12', '27': '18', '18': '27', '5': '14'}, 'wnba': {'6': '17', '9': '16', '16': '9', '17': '6'}}
def comp(lk, tid, home, score=None):
    c = {'homeAway': 'home' if home else 'away', 'team': tobj(lk, tid), 'score': '' if score is None else str(score)}
    if (lk, tid) in RANK: c['curatedRank'] = {'current': RANK[(lk, tid)]}
    return c
def event(lk, eid, home, away, date, state='pre', hs=None, as_=None):
    det = 'Final' if state == 'post' else '7:00 PM'
    return {'id': eid, 'date': date, 'competitions': [{'competitors': [comp(lk, home, True, hs), comp(lk, away, False, as_)], 'status': {'type': {'state': state, 'shortDetail': det, 'detail': det, 'completed': state == 'post'}, 'period': 0, 'displayClock': ''}, 'broadcasts': []}], 'status': {}}
def schedule(lk, tid):
    opp = NEXT.get(lk, {}).get(tid) or next(t for t in teams(lk) if t != tid)
    k = {'nba': '1', 'wnba': '2', 'ncaam': '3', 'ncaaw': '4'}[lk]
    return {'team': tobj(lk, tid), 'events': [event(lk, f'{k}{tid}1', tid, opp, day(-3), 'post', 80, 70), event(lk, f'{k}{tid}2', tid, opp, day(2)), event(lk, f'{k}{tid}3', opp, tid, day(5))]}
def standings(lk):
    def entry(tid):
        w, l = REC[lk].get(tid, (2, 2))
        return {'team': tobj(lk, tid), 'stats': [{'name': 'wins', 'value': w}, {'name': 'losses', 'value': l}, {'name': 'avgPointsFor', 'value': 80.0}, {'name': 'avgPointsAgainst', 'value': 72.0}, {'name': 'streak', 'displayValue': 'W2'}]}
    ids = teams(lk); half = max(1, len(ids) // 2)
    nm = (('Southeastern Conference', 'SEC'), ('Big Ten Conference', 'Big Ten')) if lk.startswith('ncaa') else (('Eastern Conference', 'East'), ('Western Conference', 'West'))
    return {'children': [{'name': nm[0][0], 'abbreviation': nm[0][1], 'standings': {'entries': [entry(t) for t in ids[:half]]}}, {'name': nm[1][0], 'abbreviation': nm[1][1], 'standings': {'entries': [entry(t) for t in ids[half:]]}}]}
def scoreboard(lk, ymd):
    if ymd != TODAY.replace('-', ''): return {'events': []}
    k = {'nba': '1', 'wnba': '2', 'ncaam': '3', 'ncaaw': '4'}[lk]
    G = {'nba': [('14', '12'), ('13', '25'), ('18', '27')], 'wnba': [], 'ncaam': [('251', '249'), ('150', '153')], 'ncaaw': [('41', '30'), ('2579', '251')]}[lk]
    return {'events': [event(lk, f'{k}9{i}', h, a, day(0, f'0{i + 1}:00')) for i, (h, a) in enumerate(G)]}
NEWS = {'ncaam': ['Bradley holds off North Texas 71-64 in overtime', 'Texas A&M rolls past Rice', 'Texas tops Kansas 80-70 behind 22 from its freshman', 'Tennessee State stuns Belmont', 'Tennessee beats Syracuse by 12'],
        'ncaaw': ['No. 1 South Carolina wins 77-65 at Duke', 'Texas women stay unbeaten in the SEC'], 'nba': ['Thunder win again', 'Lakers hold off the Pelicans 129-123'], 'wnba': ['Liberty sign a veteran guard']}
def news(lk): return {'articles': [{'id': str(i), 'headline': h, 'description': '', 'published': '2026-12-03T20:00:00Z', 'images': [], 'links': {'web': {'href': 'https://www.espn.com/'}}} for i, h in enumerate(NEWS[lk])]}
LKOF = [('womens-college-basketball', 'ncaaw'), ('mens-college-basketball', 'ncaam'), ('/wnba', 'wnba'), ('/nba', 'nba')]
CREST = open(os.path.join(HERE, 'fake_crest.png'), 'rb').read()
PNG = bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010806000000' '1f15c4890000000d49444154789c6360606060000000050001a5f645400000000049454e44ae426082')
def espn(u):
    lk = next((k for p, k in LKOF if p in u), None)
    if not lk: return {}
    if '/scoreboard' in u: m = re.search(r'dates=(\d+)', u); return scoreboard(lk, m.group(1) if m else TODAY.replace('-', ''))
    if '/standings' in u: return standings(lk) if 'season=' not in u else {}
    if re.search(r'/teams(\?|$)', u): return {'sports': [{'leagues': [{'teams': [{'team': tobj(lk, t)} for t in teams(lk)]}]}]}
    m = re.search(r'/teams/(\d+)/(schedule|roster)', u)
    if m: return schedule(lk, m.group(1)) if m.group(2) == 'schedule' and m.group(1) in teams(lk) else {'athletes': [], 'coach': []}
    if '/news' in u: return news(lk)
    if '/injuries' in u: return {'injuries': []}
    return {}
def rt(r, q):
    u = q.url
    if u.startswith(BASE) or '127.0.0.1' in u or 'localhost' in u: return r.continue_()
    if 'teamlogos' in u: return r.fulfill(status=200, content_type='image/png', body=CREST)
    if re.search(r'\.(png|jpg|jpeg|webp|svg)(\?|$)', u): return r.fulfill(status=200, content_type='image/png', body=PNG)
    if 'espn' in u: return r.fulfill(status=200, content_type='application/json', body=json.dumps(espn(u)))
    return r.fulfill(status=200, content_type='application/json', body='{}')

FOLLOW = {'nba': ['13'], 'wnba': [], 'ncaam': ['150'], 'ncaaw': ['2579', '30', '41']}   # the report's test profile
NOFOLLOW = {'nba': [], 'wnba': [], 'ncaam': [], 'ncaaw': []}
def init(favs): return "localStorage.setItem('hw:v5:onboarded','true');localStorage.setItem('hw:v5:install','x');localStorage.setItem('hw:v5:rv27','true');localStorage.setItem('hw:v5:lk','\"nba\"');localStorage.setItem('hw:favs'," + json.dumps(json.dumps(favs)) + ");"

# what the test reads off the screen after a query
READ = r"""(() => { const res = document.querySelector('#xres'); if (!res) return null;
  const tb = document.querySelector('#tb27'); const floor = tb && getComputedStyle(tb).display !== 'none' ? tb.getBoundingClientRect().top : innerHeight;
  const box = e => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
  const T = e => (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim();
  const tiles = [...res.querySelectorAll('.xdt')].map(a => ({ label: T(a.querySelector('.xdth b') || a), href: a.getAttribute('href'), text: T(a), box: box(a), on: a.classList.contains('on'), crest: !!a.querySelector('img') }));
  const firstEl = res.firstElementChild; const first = firstEl ? T(firstEl) : '';
  const heads = [...res.querySelectorAll('.xans .xwho, .xans .xtbh')].map(a => ({ text: T(a), href: a.getAttribute('href') }));
  const lists = [...res.querySelectorAll('.xmore')].map(p => { const l = p.nextElementSibling; return { title: T(p), top: Math.round(p.getBoundingClientRect().top), rows: l ? [...l.children].map(r => ({ text: T(r), box: box(r), links: [...(r.matches('a,button') ? [r] : r.querySelectorAll('a,button'))].map(a => ({ text: T(a), href: a.getAttribute('href') || '', xq: a.dataset.xq || '', box: box(a) })) })) : [] }; });
  return { text: T(res), first, firstCls: firstEl ? firstEl.className : '', tiles, heads, lists, floor: Math.round(floor), vh: innerHeight, cmp: !!res.querySelector('.xcmp2'), cmpText: T(res.querySelector('.xcmp2') || document.createElement('i')),
    news: [...res.querySelectorAll('.xnews b')].map(T), games: [...res.querySelectorAll('.xslate .xgame')].map(a => ({ text: T(a), href: a.getAttribute('href'), box: box(a) })), slate: T(res.querySelector('.xslate') || document.createElement('i')),
    page: !!res.querySelector('.xans.xpage'), chips: [...res.querySelectorAll('.xsorts .chip')].map(c => ({ text: T(c), xq: c.dataset.xq || '' })), full: res.querySelectorAll('.xtb').length, sched: T(res.querySelector('.xsched') || document.createElement('i')) }; })()"""
R = []   # (case, ok, note)
def check(name, ok, note=''):
    R.append((name, bool(ok), note)); print(('PASS' if ok else 'FAIL'), '|', name, ('| ' + note) if note and not ok else '')
def ask(pg, q):
    pg.fill('#xq', ''); pg.wait_for_timeout(250); pg.fill('#xq', q)
    last, same = None, 0
    for _ in range(40):   # settle: the answer stops changing
        pg.wait_for_timeout(200); h = pg.evaluate("document.querySelector('#xres') ? document.querySelector('#xres').innerHTML.length + ':' + document.querySelectorAll('#xres .xrt').length : ''")
        same = same + 1 if h == last else 0; last = h
        if same >= 4 and h not in ('', '0:0'): break
    return pg.evaluate(READ)
def open_search(ctx, favs):
    pg = ctx.new_page(); pg.on('pageerror', lambda e: E.append(str(e)[:300])); pg.route('**/*', rt)
    pg.add_init_script(init(favs)); pg.goto(BASE + '#search'); pg.wait_for_selector('#xq', timeout=20000); pg.wait_for_timeout(2500); return pg
E = []
labels = lambda d: [t['label'] for t in d['tiles']]
lk_of = lambda t: (re.search(r'#team/(\w+)/', t['href'] or '') or [None, ''])[1]
def tiles_ok(d, order, top=None):
    """both tiles there, in this order, labelled, with crest, record and a next game, fully above the tab bar and inside the top 500 px"""
    t = d['tiles']
    if len(t) != 2: return False, f'{len(t)} tiles'
    if labels(d) != order: return False, f'order {labels(d)}'
    for x in t:
        if not x['crest']: return False, 'no crest'
        if not re.search(r'\d+-\d+', x['text']): return False, 'no record: ' + x['text']
        if not re.search(r'(vs|at) ', x['text']): return False, 'no next game: ' + x['text']
        if x['box'][3] > min(d['floor'], 844): return False, f"below the first screen: bottom {x['box'][3]}, floor {d['floor']}"
        if x['box'][3] > 500: return False, f"below 500 px (keyboard): bottom {x['box'][3]}"
        if x['box'][0] < 0 or x['box'][2] > 390: return False, 'off the side'
    return True, ''

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        mk = lambda: b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', color_scheme='dark', is_mobile=True, has_touch=True, device_scale_factor=2)
        ctx = mk(); pg = open_search(ctx, FOLLOW)
        shot = lambda name: (os.makedirs(SHOTS, exist_ok=True), pg.evaluate("document.activeElement && document.activeElement.blur()"), pg.wait_for_timeout(300), pg.screenshot(path=os.path.join(SHOTS, name))) if SHOTS else None

        # ---- 1, 2: a school with two programmes, no gender word ----
        d = ask(pg, 'South Carolina'); ok, why = tiles_ok(d, ['Women', 'Men']); check('R1 "South Carolina": Women (followed) then Men, both on the first screen and inside the top 500 px', ok, why)
        check('R1 tiles open their own team', len(d['tiles']) == 2 and d['tiles'][0]['href'] == '#team/ncaaw/2579' and d['tiles'][1]['href'] == '#team/ncaam/2579', str([t['href'] for t in d['tiles']]))
        check('R1 each tile has its own record (women 10-0, men 7-1) and next game', len(d['tiles']) == 2 and '10-0' in d['tiles'][0]['text'] and '7-1' in d['tiles'][1]['text'] and 'Texas' in d['tiles'][0]['text'] and 'W Illinois' in d['tiles'][1]['text'], str([t['text'] for t in d['tiles']]))
        check('R1 the followed tile says Following', len(d['tiles']) == 2 and 'Following' in d['tiles'][0]['text'] and 'Following' not in d['tiles'][1]['text'])
        check('R1 no full card under the chooser', d['full'] == 0, f"{d['full']} team blocks")
        shot('south-carolina-1.png')
        if d['tiles']:
            x = d['tiles'][0]['box']; pg.touchscreen.tap((x[0] + x[2]) / 2, (x[1] + x[3]) / 2); pg.wait_for_timeout(1500); check('R1 tapping the Women tile opens the women\'s team', pg.evaluate('location.hash') == '#team/ncaaw/2579', pg.evaluate('location.hash'))
            pg.goto(BASE + '#search'); pg.wait_for_selector('#xq'); pg.wait_for_timeout(1200)
        else: check('R1 tapping the Women tile opens the women\'s team', False, 'no tile')
        d = ask(pg, 'Duke'); ok, why = tiles_ok(d, ['Men', 'Women']); check('R3 "Duke": Men (followed) first, then Women', ok, why)
        d = ask(pg, 'USC'); ok, why = tiles_ok(d, ['Women', 'Men']); check('R2 "USC": Women (followed) then Men', ok, why)
        also = [l for l in d['lists'] if l['title'].lower().startswith('also')]
        check('R12 "USC": an Also row for South Carolina on the first screen', bool(also) and any('South Carolina' in r['text'] and r['box'][3] <= d['floor'] for r in also[0]['rows']), str(d['lists'])[:200])
        d = ask(pg, 'Texas'); ok, why = tiles_ok(d, ['Women', 'Men']); check('R4 "Texas" (neither followed): Women then Men', ok, why)
        d = ask(pg, 'UConn'); ok, why = tiles_ok(d, ['Women', 'Men']); check('R2 "UConn": Women (followed) then Men', ok, why)
        # ---- 3: paired by school, not by name ----
        d = ask(pg, 'Tennessee'); ok, why = tiles_ok(d, ['Women', 'Men']); check('R5 "Tennessee": Volunteers and Lady Volunteers pair', ok and lk_of(d['tiles'][0]) == 'ncaaw', why)
        d = ask(pg, 'Lady Vols'); h = d['heads'][0]['text'] if d['heads'] else ''
        check('R7 "Lady Vols": the women\'s team answers', bool(d['tiles']) and d['tiles'][0]['label'] == 'Women' and d['tiles'][0]['on'] and 'Lady Volunteers' in d['text'] and 'Dolson' not in d['first'], d['first'][:120])
        d = ask(pg, 'Tennessee women'); check('R7 "Tennessee women": the women\'s team first, with its card', bool(d['tiles']) and d['tiles'][0]['label'] == 'Women' and d['tiles'][0]['on'] and d['full'] == 1 and '4-4' in d['text'], d['first'][:120])
        # ---- 1: gender words ----
        for q in ['south carolina womens', "South Carolina women's", 'south carolina w', "show me south carolina women's basketball", 'South Carolina wbb', 'south carolina ladies', 'lady gamecocks']:
            d = ask(pg, q); t = d['tiles']
            check(f'R6 "{q}": Women tile first and marked, women\'s card below, men\'s tile still there, no compare', len(t) == 2 and t[0]['label'] == 'Women' and t[0]['on'] and t[1]['label'] == 'Men' and d['full'] == 1 and not d['cmp'] and '10-0' in d['text'], d['first'][:140])
        shot('south-carolina-2-women.png')
        for q in ['Duke men', 'duke m', "duke men's", 'duke mens', 'duke mbb']:
            d = ask(pg, q); t = d['tiles']; check(f'R8 "{q}": Men first', len(t) == 2 and t[0]['label'] == 'Men' and t[0]['on'] and d['full'] == 1, d['first'][:120])
        d = ask(pg, 'UConn women'); t = d['tiles']; check('R7 "UConn women": the women\'s team first', len(t) == 2 and t[0]['label'] == 'Women' and t[0]['on'] and '12-0' in d['text'], d['first'][:120])
        d = ask(pg, 'South Carolina men'); t = d['tiles']; check('"South Carolina men" (women followed): the word wins, Men first', len(t) == 2 and t[0]['label'] == 'Men' and t[0]['on'] and '7-1' in d['text'], d['first'][:120])
        # ---- 4: every schedule, next game and record card says Men or Women ----
        d = ask(pg, 'South Carolina women record'); h = d['heads'][0]['text'] if d['heads'] else ''
        check('R26 "South Carolina women record": the women\'s 10-0, heading says Women', 'are 10-0' in d['first'] and 'Women' in h and d['heads'][0]['href'] == '#team/ncaaw/2579', (h + ' // ' + d['first'])[:160])
        d = ask(pg, 'South Carolina men record'); h = d['heads'][0]['text'] if d['heads'] else ''
        check('"South Carolina men record": the men\'s 7-1, heading says Men', 'are 7-1' in d['first'] and re.search(r'\bMen\b', h) and d['heads'][0]['href'] == '#team/ncaam/2579', (h + ' // ' + d['first'])[:160])
        d = ask(pg, 'USC women schedule'); h = d['heads'][0]['text'] if d['heads'] else ''
        check('R25 "USC women schedule": the women\'s schedule, heading says Women', 'Women' in h and 'Schedule' in h and d['heads'][0]['href'] == '#team/ncaaw/30' and 'UConn' in d['sched'], (h + ' // ' + d['sched'])[:160])
        d = ask(pg, 'USC men schedule'); h = d['heads'][0]['text'] if d['heads'] else ''
        check('"USC men schedule": the men\'s schedule, heading says Men', re.search(r'\bMen\b', h) and d['heads'][0]['href'] == '#team/ncaam/30' and 'Washington' in d['sched'], (h + ' // ' + d['sched'])[:160])
        d = ask(pg, 'when does Duke play next'); h = d['heads'][0]['text'] if d['heads'] else ''
        check('R23 "when does Duke play next": the men (followed), heading says Men, a chip for the women', re.search(r'\bMen\b', h) and d['heads'][0]['href'] == '#team/ncaam/150' and any('Women' in c['text'] and 'women' in c['xq'] for c in d['chips']), (h + ' // ' + str(d['chips']))[:200])
        d = ask(pg, 'Texas next game'); h = d['heads'][0]['text'] if d['heads'] else ''
        check('R24 "Texas next game" (neither followed): one labelled answer with a chip for the other', re.search(r'\b(Men|Women)\b', h) and len(d['chips']) >= 1, (h + ' // ' + str(d['chips']))[:200])
        d = ask(pg, 'south carolina record'); h = d['heads'][0]['text'] if d['heads'] else ''
        check('"south carolina record" (women followed, no gender word): the women\'s record, labelled', 'Women' in h and '10-0' in d['first'], (h + ' // ' + d['first'])[:160])
        d = ask(pg, 'Lakers schedule'); h = d['heads'][0]['text'] if d['heads'] else ''
        check('"Lakers schedule": a pro team says its league, no Men or Women', 'Schedule' in h and not re.search(r'\b(Men|Women)\b', h), h)
        for q in ['South Carolina', 'Duke', 'Tennessee women', 'USC women schedule', 'south carolina record', 'Texas next game', 'Duke men']:
            d = ask(pg, q); bad = [x['text'] for x in d['heads'] if '/ncaa' in (x['href'] or '') and not re.search(r"\b(Men|Women)\b", x['text'])]
            check(f'R9 "{q}": every college team heading says Men or Women', (d['tiles'] or d['heads']) and not bad, str(bad)[:160])
        # ---- 6: a stray letter is never a second team ----
        d = ask(pg, 'south carolina w'); check('R6 "south carolina w": not a compare against Western Illinois', not d['cmp'] and len(d['tiles']) == 2 and d['tiles'][0]['label'] == 'Women' and 'Illinois' not in d['tiles'][0]['text'], d['first'][:120])
        d = ask(pg, 'duke m'); check('"duke m": not a compare', not d['cmp'])
        d = ask(pg, 'lakers w'); check('"lakers w": the Lakers card, not a compare', not d['cmp'] and 'Lakers' in d['first'] and 'Illinois' not in d['first'], d['first'][:120])
        d = ask(pg, 'south carolina wo'); check('"south carolina wo" (typing women): no compare, no other team', not d['cmp'] and len(d['tiles']) == 2, d['first'][:120])
        # ---- 5: ambiguity ----
        d = ask(pg, 'Gamecocks'); ok, why = tiles_ok(d, ['Women', 'Men']); also = [l for l in d['lists'] if l['title'].lower().startswith('also')]
        check('R10 "Gamecocks": South Carolina first (followed), Jacksonville State listed after', ok and lk_of(d['tiles'][0]) == 'ncaaw' and '2579' in d['tiles'][0]['href'] and bool(also) and any('Jacksonville' in r['text'] for r in also[0]['rows']), why + str(d['lists'])[:200])
        d = ask(pg, 'Carolina'); also = [l for l in d['lists'] if l['title'].lower().startswith('also')]
        check('R11 "Carolina" (South Carolina followed): South Carolina first, North Carolina on the first screen, East Carolina not first', bool(d['tiles']) and '2579' in d['tiles'][0]['href'] and bool(also) and any('North Carolina' in r['text'] and r['box'][3] <= d['floor'] for r in also[0]['rows']), str(d['lists'])[:240])
        d = ask(pg, 'LA'); w = [l for l in d['lists'] if l['title'].lower().startswith('which')]
        rows = w[0]['rows'] if w else []
        check('R15 "LA": Which one? with the Lakers first (followed), Clippers and Sparks on the first screen', len(rows) >= 3 and 'Lakers' in rows[0]['text'] and any('Clippers' in r['text'] for r in rows) and any('Sparks' in r['text'] for r in rows) and all(r['box'][3] <= d['floor'] for r in rows[:3]) and d['full'] == 0, str([r['text'] for r in rows]))
        d = ask(pg, 'Liberty'); check('R18 "Liberty": the New York Liberty leads (a pro nickname is a clear match), Liberty Flames under Also', 'New York Liberty' in d['first'] and 'WNBA' in d['first'] and '26-18' in d['first'], d['first'][:120])
        for q in ['Lakers', 'LAL', 'OKC', 'Thunder', 'Aces']:
            d = ask(pg, q); check(f'R18 "{q}": that team first with league and record', re.search(r'\d+-\d+', d['first']) and re.search(r'NBA|WNBA', d['first']) and not d['lists'][:0] and d['full'] == 1, d['first'][:100])
        d = ask(pg, 'Cavaliers'); check('"Cavaliers": the Cleveland Cavaliers card leads, Virginia is under Also', 'Cleveland Cavaliers' in d['first'] and any(l['title'].lower().startswith('also') and any('Virginia' in r['text'] for r in l['rows']) for l in d['lists']), d['first'][:100] + str(d['lists'])[:160])
        # ---- 7: headlines match whole names ----
        d = ask(pg, 'Texas men'); check('R41 "Texas men": the Texas story is there, no North Texas or Texas A&M story', any('Texas tops Kansas' in n for n in d['news']) and not any(re.search(r'North Texas|Texas A&M', n) for n in d['news']), str(d['news']))
        d = ask(pg, 'Tennessee men'); check('R41 "Tennessee men": no Tennessee State story', any('Tennessee beats Syracuse' in n for n in d['news']) and not any('Tennessee State' in n for n in d['news']), str(d['news']))
        # ---- 8: who plays tonight ----
        for q in ['who plays tonight', 'who is playing tonight', 'games tonight', 'what games are on today', "tonight's games"]:
            d = ask(pg, q); g = d['games']; mine = [i for i, x in enumerate(g) if re.search(r'Lakers|Duke|South Carolina|UConn|USC', x['text'])]
            check(f'R27 "{q}": tonight\'s games across leagues, followed teams first, not a bare link', len(g) >= 6 and not d['page'] and mine[:4] == [0, 1, 2, 3] and all(re.search(r'#game/(nba|ncaam|ncaaw)/', x['href']) for x in g) and len({re.search(r'#game/(\w+)/', x['href']).group(1) for x in g}) == 3, str([x['text'] for x in g])[:260])
        d = ask(pg, 'NBA games tonight'); g = d['games']; check('"NBA games tonight": only the NBA slate', len(g) == 3 and all('#game/nba/' in x['href'] for x in g), str([x['href'] for x in g]))
        d = ask(pg, 'who plays tonight'); check('the slate names the leagues in words on college games', 'NCAA W' in d['slate'] and 'NCAA M' in d['slate'] and 'Your teams' in d['slate'], d['slate'][:160])
        # ---- things that must not change ----
        d = ask(pg, 'luka'); check('a player lookup still gives the player card', 'Luka' in d['first'], d['first'][:80])
        d = ask(pg, 'top scorer NBA'); check('R29 "top scorer NBA": the leader list', 'leads the NBA' in d['first'], d['first'][:80])
        d = ask(pg, "top scorer women's college"); check('R29 "top scorer women\'s college": the NCAA W leader list', 'leads the NCAA W' in d['first'], d['first'][:80])
        d = ask(pg, 'who won the 2016 NBA finals'); check('R31 "who won the 2016 NBA finals": Cavaliers', 'Cleveland Cavaliers' in d['first'] and '4' in d['first'], d['first'][:100])
        d = ask(pg, 'compare Curry and Doncic'); check('R35 player compare still works', 'Curry' in d['text'] and 'Don' in d['text'] and 'Points' in d['text'], d['first'][:80])
        d = ask(pg, 'Duke vs UNC'); check('R34 (part) "Duke vs UNC": one gender on both sides (men, Duke men followed), with a chip for the women', d['cmp'] and d['cmpText'].count('NCAA M') == 2 and any('Women' in c['text'] for c in d['chips']), d['cmpText'][:120] + str(d['chips']))
        d = ask(pg, 'Duke vs UNC women'); check('"Duke vs UNC women": the women on both sides', d['cmp'] and d['cmpText'].count('NCAA W') == 2, d['cmpText'][:120])
        d = ask(pg, 'lAkErS  '); check('R40 mixed case and trailing spaces: the Lakers', 'Los Angeles Lakers' in d['first'], d['first'][:80])
        d = ask(pg, 'Gonzaga'); check('a school with one programme: one card, labelled Men', d['full'] == 1 and not d['tiles'] and re.search(r"Men", d['heads'][0]['text'] if d['heads'] else ''), d['first'][:100])
        d = ask(pg, 'zzzqqq'); check('nothing found still says so', 'Nothing found' in d['text'], d['text'][:80])
        ctx.close()

        # ---- nobody followed: fixed order, and "Which one?" with no silent pick ----
        ctx = mk(); pg = open_search(ctx, NOFOLLOW)
        shot = lambda name: (os.makedirs(SHOTS, exist_ok=True), pg.evaluate("document.activeElement && document.activeElement.blur()"), pg.wait_for_timeout(300), pg.screenshot(path=os.path.join(SHOTS, name))) if SHOTS else None
        for q in ['South Carolina', 'Duke', 'USC', 'Texas', 'Tennessee', 'North Carolina', 'UNC']:
            d = ask(pg, q); ok, why = tiles_ok(d, ['Women', 'Men']); check(f'R4 nobody followed, "{q}": Women then Men, first screen', ok, why)
        def which(q):
            d = ask(pg, q); w = [l for l in d['lists'] if l['title'].lower().startswith('which')]; return d, (w[0]['rows'] if w else [])
        d, rows = which('Carolina'); names = [r['text'] for r in rows]
        check('R11 nobody followed, "Carolina": Which one? with North, South, East and Coastal Carolina, each with Women and Men, no full card', len(rows) >= 4 and all(any(n in x for x in names) for n in ['North Carolina', 'South Carolina', 'East Carolina', 'Coastal Carolina']) and all(sorted(l['text'] for l in r['links']) == ['Men', 'Women'] for r in rows) and d['full'] == 0 and not d['tiles'], str(names))
        check('R11 the rows are on the first screen and in alphabetical order (never by feed id)', bool(rows) and all(r['box'][3] <= d['floor'] for r in rows[:4]) and names == sorted(names), str(names))
        check('Which one? Women and Men buttons are at least 44 px tall and open that team', bool(rows) and all(l['box'][3] - l['box'][1] >= 44 and re.match(r'#team/ncaa[mw]/\d+', l['href']) for r in rows for l in r['links']), str(rows[:1]))
        d, rows = which('Miami'); names = ' | '.join(r['text'] for r in rows)
        check('R13 "Miami": Heat and Miami Hurricanes (Women, Men) on the first screen', len(rows) == 2 and 'Heat' in rows[0]['text'] and 'Hurricanes' in rows[1]['text'] and len(rows[1]['links']) == 2 and all(r['box'][3] <= d['floor'] for r in rows) and d['full'] == 0, names)
        d, rows = which('Washington'); names = ' | '.join(r['text'] for r in rows)
        check('R14 "Washington": Wizards, Mystics and Washington Huskies (Women, Men) on the first screen', len(rows) == 3 and all(n in names for n in ['Wizards', 'Mystics', 'Huskies']) and all(r['box'][3] <= d['floor'] for r in rows) and d['full'] == 0, names)
        shot('which-one-washington.png')
        d, rows = which('New York'); names = ' | '.join(r['text'] for r in rows)
        check('R16 "New York": Knicks and Liberty both fully on the first screen', len(rows) == 2 and 'Knicks' in names and 'Liberty' in names and all(r['box'][3] <= d['floor'] for r in rows), names)
        d, rows = which('LA'); names = ' | '.join(r['text'] for r in rows)
        check('R15 nobody followed, "LA": Lakers, Clippers and Sparks to choose from', len(rows) == 3 and all(n in names for n in ['Lakers', 'Clippers', 'Sparks']), names)
        d, rows = which('Gamecocks'); names = ' | '.join(r['text'] for r in rows)
        check('R10 nobody followed, "Gamecocks": Which one? with South Carolina and Jacksonville State', len(rows) == 2 and 'South Carolina' in names and 'Jacksonville State' in names, names)
        d, rows = which('Huskies'); names = ' | '.join(r['text'] for r in rows)
        check('"Huskies": Which one? with UConn and Washington', len(rows) == 2 and 'UConn' in names and 'Washington' in names, names)
        d, rows = which('Miami schedule'); names = ' | '.join(r['text'] for r in rows)
        check('"Miami schedule": asks which one, and each choice asks the question again for that team', len(rows) == 2 and all(l['xq'] and 'schedule' in l['xq'] for r in rows for l in r['links']), str(rows)[:240])
        if rows:
            l = [l for l in rows[1]['links'] if l['text'] == 'Women'][0]; pg.touchscreen.tap((l['box'][0] + l['box'][2]) / 2, (l['box'][1] + l['box'][3]) / 2); pg.wait_for_timeout(1800); d = pg.evaluate(READ); h = d['heads'][0]['text'] if d['heads'] else ''
            check('tapping Women under "Miami schedule" gives the Miami women\'s schedule', 'Women' in h and 'Schedule' in h and d['heads'][0]['href'] == '#team/ncaaw/2390', h + ' ' + pg.input_value('#xq'))
        else: check('tapping Women under "Miami schedule" gives the Miami women\'s schedule', False, 'no rows')
        d = ask(pg, 'when does Duke play next'); h = d['heads'][0]['text'] if d['heads'] else ''
        check('nobody followed, "when does Duke play next": a labelled answer (Women first by rule) and a chip for the men', 'Women' in h and any('Men' in c['text'] for c in d['chips']), h + str(d['chips']))
        d = ask(pg, 'Duke vs UNC'); check('nobody followed, "Duke vs UNC": the men on both sides', d['cmp'] and d['cmpText'].count('NCAA M') == 2, d['cmpText'][:120])
        d = ask(pg, 'who plays tonight'); check('nobody followed, "who plays tonight": the games, no Your teams group', len(d['games']) >= 6 and 'Your teams' not in d['slate'], d['slate'][:120])
        ctx.close(); b.close()
    n = sum(1 for r in R if r[1]); print(f'\n{n} of {len(R)} passed'); print('errs', E)
    if '--md' in sys.argv:
        print('\n| Case | Result |\n|---|---|'); [print(f"| {r[0]} | {'PASS' if r[1] else 'FAIL'} |") for r in R]
    return 0 if n == len(R) and not E else 1
if __name__ == '__main__': sys.exit(main())
