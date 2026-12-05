# v517 review: render every screen that shows a chance, with a stand-in feed that carries a line (OKC -5.5, total 228.5,
# moneylines, DraftKings) and ESPN's predictor, real tipoff ratings/record/params served, in both designs; grep rendered text.
import os, sys, re, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import p516_lib as T
DATA = os.environ.get('RIVL_TIPOFF_DATA', '')   # a tipoff data/ folder for the Record page and ratings; without it they answer 404
ODDS = lambda h: [{'details': f'{h} -5.5', 'overUnder': 228.5, 'spread': -5.5, 'provider': {'name': 'DraftKings'}, 'homeTeamOdds': {'favorite': True, 'moneyLine': -230}, 'awayTeamOdds': {'favorite': False, 'moneyLine': 190}}]
_ev = T.event
def event(lk, g):
    e = _ev(lk, g); c = e['competitions'][0]
    if g['state'] != 'post': c['odds'] = ODDS(T.TEAMS[lk][g['home']]['abbr'])
    if g.get('clock'): c['status']['displayClock'] = g['clock']; c['status']['type']['shortDetail'] = g['clock'] + ' - 2nd'
    return e
T.event = event
_ans = T.answer
def answer(url):
    if '/summary' in url:
        m = re.search(r'/sports/(basketball/[a-z-]+)/', url); lk = T.PATH.get(m.group(1)); gid = re.search(r'event=(\d+)', url).group(1)
        g = next((x for x in T.W['games'].get(lk, []) if x['id'] == gid), None)
        if not g: return {}
        e = event(lk, g); comp = dict(e['competitions'][0]); comp['date'] = e['date']; comp['id'] = gid
        return {'header': {'id': gid, 'season': e['season'], 'competitions': [comp]}, 'pickcenter': ODDS(T.TEAMS[lk][g['home']]['abbr']),
                'predictor': {'header': 'Matchup Predictor', 'homeTeam': {'id': g['home'], 'gameProjection': '62.4', 'teamChanceLoss': '37.6'}, 'awayTeam': {'id': g['away'], 'gameProjection': '37.6'}},
                'boxscore': {'teams': [], 'players': []}, 'gameInfo': {'venue': {'fullName': 'Test Arena'}}, 'leaders': [], 'injuries': [], 'news': {'articles': []}}
    return _ans(url)
T.answer = answer
PNG = T.PNG
def route(r, q):
    u = q.url
    mm = re.search(r'/tipoff/data/([a-z]+)/([a-z]+\.json)', u)
    if mm and u.startswith(f'http://127.0.0.1:{T.PORT}/'):
        p = os.path.join(DATA, mm.group(1), mm.group(2))
        if os.path.exists(p) and os.environ.get('NORATINGS') != '1': return r.fulfill(status=200, content_type='application/json', body=open(p, 'rb').read())
        return r.fulfill(status=404, body='')
    return T.route(r, q)
T.W['games']['nba'].append(dict(id='9002', home='2', away='4', state='pre', hs=0, as_=0, rh='4-1', ra='1-4'))
T.W['games']['ncaam'].append(dict(id='9102', home='153', away='269', state='pre', hs=0, as_=0, rh='7-2', ra='6-3', neutral=True))
T.W['games']['ncaam'].append(dict(id='9103', home='41', away='150', state='in', hs=70, as_=70, rh='8-1', ra='9-0', clock='33.9'))
PAT = re.compile(r'(?i)(-5\.5|\+5\.5|\b5\.5\b|228\.5|\+190|-230|spread|over/under|\bO/U\b|moneyline|draftkings|favou?red by|market|vegas|betting|\bline\b|\bodds\b|\bpick ?em\b)')
pages = ['#home', '#scores', '#scores/ncaam', '#game/nba/9002', '#game/nba/9001', '#game/ncaam/9102', '#game/ncaam/9103', '#record', '#record/ncaam', '#standings', '#team/nba/25', '#team/ncaam/150', '#settings/about', '#search']
from playwright.sync_api import sync_playwright
hits = {}; errs = []; chances = {}
with sync_playwright() as p:
    b = T.launch(p)
    for legacy in (False, True):
        ctx = T.context(b, legacy=legacy); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:300])); pg.route('**/*', route)
        for h in pages:
            pg.goto(T.BASE + h); pg.wait_for_timeout(3500)
            if h == '#search':
                try: pg.fill('#xq', 'Celtics vs Bulls'); pg.wait_for_timeout(2500)
                except Exception as e: errs.append('search ' + str(e)[:100])
            txt = pg.evaluate('document.body.innerText')
            key = ('legacy ' if legacy else 'new ') + h
            chances[key] = re.findall(r'\d{1,2}%', txt)[:8]
            for m in PAT.finditer(txt):
                s = txt[max(0, m.start() - 60):m.end() + 60].replace('\n', ' | ')
                hits.setdefault(key, []).append(s)
            if os.environ.get('SHOTS'): pg.screenshot(path=f"{os.environ['SHOTS']}/{'L' if legacy else 'N'}_{h.strip('#').replace('/', '_') or 'home'}.png")
        ctx.close()
    b.close()
for k, v in chances.items(): print('CHANCES', k, v)
for k, v in hits.items():
    for s in v: print('HIT', k, '::', s)
print('errs', errs)
# 'Odds' (playoff odds from the simulation), 'each line' (a stats note) and 'not betting advice' are allowed. Without
# RIVL_TIPOFF_DATA the simulation has no ratings, so a team page shows the Season outlook button ('Playoff odds and a
# projected record, from the rest of the schedule'): the simulation again, not the market
bad = [s for v in hits.values() for s in v if not re.search(r'(?i)playoff chances|Playoff odds and a projected record|All the odds|on each line|not betting advice', s)]
print(f'{len(bad)} betting strings on screen'); sys.exit(1 if bad or errs else 0)
