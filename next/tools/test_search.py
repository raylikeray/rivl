# RV.search regression and breadth test. Runs the live code path of next/search.js in Node against the stand-in world in
# next/tools/search-run.mjs (frozen clock, Dec 4 2026, 8:40 PM Central) and checks the answer models. No browser.
#   python3 next/tools/test_search.py [-v] [--only TEXT] [--dump FILE]
# Sections:
#   v516 search    the cases of tests/ui/p516_search.py, as model checks (gender words, pairs, Which one?, labels, tonight)
#   v516 review    the cases of tests/ui/p516_review.py (two words one team, mascots, cities, pairing when the feed is untidy)
#   breadth        what Ray asked for on Dec 5 2026 ("injuries" and everything else)
#   every answer   no '' or undefined anywhere, the required fields, no em dash in any line, every college team labelled
#   --browser      also loads search.js in Chrome in fixture mode (RV.useFixtures) and asks every query once: no error,
#                  the required fields, an answer for each (what the Arena page gets offline)
import json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
VERB = '-v' in sys.argv; ONLY = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
DUMP = sys.argv[sys.argv.index('--dump') + 1] if '--dump' in sys.argv else None
PROFILES = {'follow': {'favs': {'nba': ['13'], 'wnba': [], 'ncaam': ['150'], 'ncaaw': ['2579', '30', '41']}, 'players': []},   # the v516 test profile
            'none': {'favs': {'nba': [], 'wnba': [], 'ncaam': [], 'ncaaw': []}, 'players': []}}
CASES = []   # (section, name, query, profile, check)
def case(sec, name, q, check, profile='follow'): CASES.append((sec, name, q, profile, check))

# ---------- helpers on the answer model ----------
PAGE = {}   # the game page's win chance for the answer's game (search-run.mjs asks RV.game for it)
def page_pct(team_id):
    # the game page's percent for one side of the answer's game
    if not PAGE: return None
    return PAGE['homePct'] if str(team_id) == str(PAGE.get('homeId')) else PAGE['awayPct']
def chance_is_page(v, team_id, pct_in_line=True):
    # the answer's percent is exactly the game page's: in the line, and on the answer's game
    p = page_pct(team_id); g = A(v).get('game') or {}; w = g.get('winChance') or {}
    if p is None: return False
    if pct_in_line and ('%d%%' % p) not in line(v): return False
    return (w.get('homePct') if str(team_id) == str(g['home']['id']) else w.get('awayPct')) == p
A = lambda v: v.get('answer') or {}
K = lambda v: v.get('kind')
def tiles(v): a = A(v); return a.get('tiles') or [] if K(v) == 'pair' else []
genders = lambda v: [t['team']['gender'] for t in tiles(v)]
lk_id = lambda t: f"{t['team']['league']}/{t['team']['id']}"
rec = lambda t: (t.get('record') or {}).get('text')
nm = lambda t: (t or {}).get('displayName') or (t or {}).get('name') or ''
def opts(v): return A(v).get('options') or [] if K(v) == 'whichOne' else []
def opt_text(v): return ' | '.join(o['school'] + ': ' + ' + '.join(nm(t['team']) + ' (' + t['team']['name'] + ')' for t in o['teams']) for o in opts(v))
also = lambda v: ' | '.join(u['school'] + ': ' + ' + '.join(nm(t['team']) + ' (' + t['team']['name'] + ')' for t in u['teams']) for u in (v.get('teams') or []))
line = lambda v: A(v).get('line') or ''
alts = lambda v: v.get('alternatives') or []
def every(obj, f, path=''):
    out = []
    if isinstance(obj, dict):
        r = f(obj, path)
        if r: out.append(r)
        for k, x in obj.items(): out += every(x, f, path + '.' + k)
    elif isinstance(obj, list):
        for i, x in enumerate(obj): out += every(x, f, f'{path}[{i}]')
    return out
def college_unlabelled(v):
    return every(A(v), lambda o, p: p if o.get('league') in ('ncaam', 'ncaaw') and 'displayName' in o and not re.search(r'(Men|Women)$', o.get('displayName') or '') else None)
def req(cond, why=''):
    if not cond: raise AssertionError(why)
    return True
def pair_is(v, order, named=None, ids=None):
    req(K(v) == 'pair', f'kind {K(v)}'); req(genders(v) == order, f'order {genders(v)}')
    if named is not None: req(A(v).get('named') == named, f"named {A(v).get('named')}")
    if ids: req([lk_id(t) for t in tiles(v)] == ids, str([lk_id(t) for t in tiles(v)]))
    return True

# ===================== v516 search (tests/ui/p516_search.py) =====================
S = 'v516 search'
def r1(v):
    pair_is(v, ['Women', 'Men'], None, ['ncaaw/2579', 'ncaam/2579']); t = tiles(v)
    req(rec(t[0]) == '10-0' and rec(t[1]) == '7-1', f'records {rec(t[0])} {rec(t[1])}')
    req(t[0]['next'] and 'Texas' in nm(t[0]['next']['home']) + nm(t[0]['next']['away']), 'women next not Texas')
    req(t[1]['next'] and 'Illinois' in nm(t[1]['next']['home']) + nm(t[1]['next']['away']), 'men next not W Illinois')
    req(t[0]['team']['followed'] and not t[1]['team']['followed'], 'followed flags'); req(A(v).get('detail') is None, 'a full card under the pair')
    return req(t[0]['go'] == {'to': 'team', 'league': 'ncaaw', 'id': '2579'}, 'tile go')
case(S, 'R1 "South Carolina": Women (followed) then Men, own records and next games, each opens its team, no card below', 'South Carolina', r1)
case(S, 'R3 "Duke": Men (followed) first, then Women', 'Duke', lambda v: pair_is(v, ['Men', 'Women']))
def r3_next_line(v):
    """r3 item 7: "Women: 10-0. Next: at Texas, tonight 7:00 PM": the school alone, a comma before the day, and a day word
    that agrees with the game's own date (never "tonight" beside "Tue, Dec 8")"""
    import datetime
    line = A(v).get('line') or ''
    req(re.search(r"Women: \d+-\d+\. Next: (at|vs) Texas, ", line), line); req('Texas Women' not in line and 'next at' not in line, line)
    st = tiles(v)[0]['next']['start']; d0 = datetime.date(2026, 12, 4)   # search-run.mjs freezes the clock on this basketball day
    word = re.search(r"Next: (?:at|vs) Texas, (\w+)", line).group(1)
    day = {'today': d0, 'tonight': d0, 'tomorrow': d0 + datetime.timedelta(days=1), 'yesterday': d0 - datetime.timedelta(days=1)}.get(word)
    req(day is None or day.isoformat() == st['ymd'], f"{word} but the game is on {st['ymd']}")
    return req(day is not None or st['weekday'] in line, line)
case(S, 'r3 "South Carolina": next games read "Next: at Texas, tonight 7:00 PM"', 'South Carolina', r3_next_line)
case(S, 'r3 misspelled "south carolna": the same day word as the card', 'south carolna', lambda v: r3_next_line(v) if K(v) == 'pair' else True)
case(S, 'R2 "USC": Women (followed) then Men; South Carolina under Also', 'USC', lambda v: pair_is(v, ['Women', 'Men']) and req('South Carolina' in also(v), also(v)))
case(S, 'R4 "Texas" (neither followed): Women then Men', 'Texas', lambda v: pair_is(v, ['Women', 'Men']))
case(S, 'R2 "UConn": Women (followed) then Men', 'UConn', lambda v: pair_is(v, ['Women', 'Men']))
case(S, 'R5 "Tennessee": Volunteers and Lady Volunteers pair, Women first', 'Tennessee', lambda v: pair_is(v, ['Women', 'Men'], None, ['ncaaw/2633', 'ncaam/2633']))
case(S, 'R7 "Lady Vols": the women\'s team, named', 'Lady Vols', lambda v: pair_is(v, ['Women', 'Men'], 0) and req('Lady Volunteers' in tiles(v)[0]['team']['name'], tiles(v)[0]['team']['name']))
case(S, 'R7 "Tennessee women": the women first, with their card (4-4)', 'Tennessee women', lambda v: pair_is(v, ['Women', 'Men'], 0) and req(A(v)['detail'] and A(v)['detail']['record']['text'] == '4-4', 'detail'))
for q in ['south carolina womens', "South Carolina women's", 'south carolina w', "show me south carolina women's basketball", 'South Carolina wbb', 'south carolina ladies', 'lady gamecocks']:
    case(S, f'R6 "{q}": Women first and named, the women\'s card (10-0), Men still there, no compare', q, lambda v: pair_is(v, ['Women', 'Men'], 0) and req(A(v)['detail']['record']['text'] == '10-0', 'detail'))
for q in ['Duke men', 'duke m', "duke men's", 'duke mens', 'duke mbb']:
    case(S, f'R8 "{q}": Men first and named', q, lambda v: pair_is(v, ['Men', 'Women'], 0) and req(A(v)['detail'] is not None, 'no detail'))
case(S, 'R7 "UConn women": the women first (12-0)', 'UConn women', lambda v: pair_is(v, ['Women', 'Men'], 0) and req(A(v)['detail']['record']['text'] == '12-0', 'detail'))
case(S, '"South Carolina men" (women followed): the word wins, Men first (7-1)', 'South Carolina men', lambda v: pair_is(v, ['Men', 'Women'], 0) and req(A(v)['detail']['record']['text'] == '7-1', 'detail'))
case(S, 'R26 "South Carolina women record": the women\'s 10-0, labelled Women', 'South Carolina women record', lambda v: req(K(v) == 'record' and A(v)['team']['gender'] == 'Women' and A(v)['row']['wins'] == 10, line(v)))
case(S, '"South Carolina men record": the men\'s 7-1, labelled Men', 'South Carolina men record', lambda v: req(K(v) == 'record' and A(v)['team']['gender'] == 'Men' and A(v)['row']['wins'] == 7, line(v)))
case(S, 'R25 "USC women schedule": the women\'s games (UConn), labelled Women', 'USC women schedule', lambda v: req(K(v) == 'schedule' and lk_id(A(v)) == 'ncaaw/30' if False else K(v) == 'schedule' and A(v)['team']['id'] == '30' and A(v)['team']['league'] == 'ncaaw' and any('UConn' in g['opponent']['short'] for g in A(v)['games']), line(v)))
case(S, '"USC men schedule": the men\'s games (Washington), labelled Men', 'USC men schedule', lambda v: req(K(v) == 'schedule' and A(v)['team']['league'] == 'ncaam' and any('Washington' in g['opponent']['short'] for g in A(v)['games']), line(v)))
case(S, 'R23 "when does Duke play next": the men (followed), labelled, one tap for the women', 'when does Duke play next', lambda v: req(K(v) == 'nextGame' and A(v)['team']['league'] == 'ncaam' and A(v)['team']['gender'] == 'Men' and any('Women' in x['label'] and 'women' in x['query'] for x in alts(v)), str(alts(v))))
case(S, 'R24 "Texas next game" (neither followed): one labelled answer and one tap for the other', 'Texas next game', lambda v: req(K(v) in ('nextGame', 'score') and A(v)['team']['gender'] in ('Men', 'Women') and len(alts(v)) >= 1, str(alts(v))))
case(S, '"south carolina record" (women followed): the women\'s 10-0, labelled', 'south carolina record', lambda v: req(K(v) == 'record' and A(v)['team']['gender'] == 'Women' and A(v)['row']['wins'] == 10, line(v)))
case(S, '"Lakers schedule": a pro team, no Men or Women', 'Lakers schedule', lambda v: req(K(v) == 'schedule' and A(v)['team']['gender'] is None and A(v)['team']['league'] == 'nba', line(v)))
for q in ['South Carolina', 'Duke', 'Tennessee women', 'USC women schedule', 'south carolina record', 'Texas next game', 'Duke men', 'Carolina', 'Duke vs UNC', 'who plays tonight']:
    case(S, f'R9 "{q}": every college team in the answer says Men or Women', q, lambda v: req(not college_unlabelled(v), str(college_unlabelled(v)[:3])))
case(S, 'R6 "south carolina w": not a compare against Western Illinois', 'south carolina w', lambda v: pair_is(v, ['Women', 'Men'], 0))
case(S, '"duke m": not a compare', 'duke m', lambda v: req(K(v) == 'pair', K(v)))
case(S, '"lakers w": the Lakers, not a compare', 'lakers w', lambda v: req(K(v) == 'team' and 'Lakers' in nm(A(v)['team']), K(v)))
case(S, '"south carolina wo" (typing women): no compare, no other team', 'south carolina wo', lambda v: req(K(v) == 'pair', K(v)))
case(S, 'R10 "Gamecocks": South Carolina (followed), Jacksonville State under Also', 'Gamecocks', lambda v: pair_is(v, ['Women', 'Men'], None, ['ncaaw/2579', 'ncaam/2579']) and req('Jacksonville' in also(v), also(v)))
case(S, 'R11 "Carolina" (South Carolina followed): South Carolina first, North Carolina under Also, East Carolina not first', 'Carolina', lambda v: req(K(v) == 'pair' and tiles(v)[0]['team']['id'] == '2579' and 'North Carolina' in also(v), also(v)))
case(S, 'R15 "LA": Which one? Lakers first (followed), Clippers and Sparks', 'LA', lambda v: req(K(v) == 'whichOne' and 'Lakers' in nm(opts(v)[0]['teams'][0]['team']) and 'Clippers' in opt_text(v) and 'Sparks' in opt_text(v), opt_text(v)))
case(S, 'R18 "Liberty": the New York Liberty leads (WNBA, 26-18), Liberty Flames under Also', 'Liberty', lambda v: req(K(v) == 'team' and A(v)['team']['name'] == 'New York Liberty' and A(v)['tile']['record']['text'] == '26-18' and 'Liberty' in also(v), also(v)))
for q in ['Lakers', 'LAL', 'OKC', 'Thunder', 'Aces']:
    case(S, f'R18 "{q}": that team, with league and record', q, lambda v: req(K(v) == 'team' and A(v)['team']['league'] in ('nba', 'wnba') and re.match(r'\d+-\d+', (A(v)['tile']['record'] or {}).get('text') or ''), line(v)))
case(S, '"Cavaliers": the Cleveland Cavaliers lead, Virginia under Also', 'Cavaliers', lambda v: req(K(v) == 'team' and 'Cleveland' in nm(A(v)['team']) and 'Virginia' in also(v), also(v)))
case(S, 'R41 "Texas men": the Texas story, no North Texas or Texas A&M story', 'Texas men', lambda v: req(any('Texas tops Kansas' in n['headline'] for n in A(v)['detail']['news']) and not any(re.search('North Texas|Texas A&M', n['headline']) for n in A(v)['detail']['news']), str(A(v)['detail']['news'])))
case(S, 'R41 "Tennessee men": no Tennessee State story', 'Tennessee men', lambda v: req(any('Tennessee beats' in n['headline'] for n in A(v)['detail']['news']) and not any('Tennessee State' in n['headline'] for n in A(v)['detail']['news']), str(A(v)['detail']['news'])))
def slate_ok(v):
    a = A(v); req(K(v) == 'slate', K(v)); req(a['counts']['total'] >= 6, str(a['counts']))
    req(len(a['mine']) == 4 and all(g['followed'] for g in a['mine']), f"mine {len(a['mine'])}")
    return req({l['league'] for l in a['leagues']} >= {'nba', 'ncaam', 'ncaaw'}, str([l['league'] for l in a['leagues']]))
for q in ['who plays tonight', 'who is playing tonight', 'games tonight', 'what games are on today', "tonight's games"]:
    case(S, f'R27 "{q}": tonight\'s games in every league, followed teams first', q, slate_ok)
case(S, '"NBA games tonight": only the NBA', 'NBA games tonight', lambda v: req(K(v) == 'slate' and all(l['league'] == 'nba' for l in A(v)['leagues']) and all(g['league'] == 'nba' for g in A(v)['mine']), str([l['league'] for l in A(v)['leagues']])))
case(S, 'the slate names each league in words', 'who plays tonight', lambda v: req(all(l['label'] in ('NBA', 'WNBA', "Men's college", "Women's college", 'Unrivaled') for l in A(v)['leagues']), str([l['label'] for l in A(v)['leagues']])))
case(S, 'a player lookup gives the player', 'luka', lambda v: req(K(v) == 'player' and A(v)['player']['name']['full'] == 'Luka Doncic', K(v)))
case(S, 'R29 "top scorer NBA": the leader list', 'top scorer NBA', lambda v: req(K(v) == 'leaders' and A(v)['league'] == 'nba' and 'leads the NBA' in line(v) and len(A(v)['rows']) == 10, line(v)))
case(S, 'R29 "top scorer women\'s college": the women\'s college list', "top scorer women's college", lambda v: req(K(v) == 'leaders' and A(v)['league'] == 'ncaaw', line(v)))
case(S, 'R31 "who won the 2016 NBA finals": Cavaliers 4-3', 'who won the 2016 NBA finals', lambda v: req(K(v) == 'champion' and A(v)['focus']['champion'] == 'Cleveland Cavaliers' and A(v)['focus']['result'] == '4-3', line(v)))
case(S, 'R35 "compare Curry and Doncic": side by side', 'compare Curry and Doncic', lambda v: req(K(v) == 'compare' and A(v)['what'] == 'players' and [s['player']['name']['last'] for s in A(v)['sides']] == ['Curry', 'Doncic'] and A(v)['rows'][0]['label'] == 'Points', str(A(v).get('sides'))[:120]))
case(S, 'R34 "Duke vs UNC": men on both sides (Duke men followed), one tap for the women', 'Duke vs UNC', lambda v: req(K(v) == 'compare' and [s['league'] for s in A(v)['sides']] == ['ncaam', 'ncaam'] and any('Women' in x['label'] for x in alts(v)) and A(v)['prediction'] and max(A(v)['prediction']['pcts']) < 97, str(A(v).get('prediction'))))
case(S, '"Duke vs UNC women": the women on both sides', 'Duke vs UNC women', lambda v: req(K(v) == 'compare' and [s['league'] for s in A(v)['sides']] == ['ncaaw', 'ncaaw'], K(v)))
case(S, 'R40 mixed case and trailing spaces: the Lakers', 'lAkErS  ', lambda v: req(K(v) == 'team' and A(v)['team']['name'] == 'Los Angeles Lakers', K(v)))
case(S, 'a school with one programme: one card, labelled Men', 'Gonzaga', lambda v: req(K(v) == 'team' and A(v)['team']['gender'] == 'Men', K(v)))
case(S, 'nothing found still says so, with things to try', 'zzzqqq', lambda v: req(K(v) == 'none' and 'Nothing found' in A(v)['title'] and len(A(v)['suggestions']) >= 4, K(v)))
for q in ['South Carolina', 'Duke', 'USC', 'Texas', 'Tennessee', 'North Carolina', 'UNC']:
    case(S, f'R4 nobody followed, "{q}": Women then Men', q, lambda v: pair_is(v, ['Women', 'Men']), 'none')
def carolina(v):
    o = opts(v); req(K(v) == 'whichOne', K(v)); names = [x['school'] for x in o]
    req(all(any(n == s for s in names) for n in ['North Carolina', 'South Carolina', 'East Carolina', 'Coastal Carolina']), str(names))
    req(all([t['team']['gender'] for t in x['teams']] == ['Women', 'Men'] for x in o if x['college'] and len(x['teams']) == 2), 'order inside a school')
    by = {}
    for n in names: by.setdefault(len(n.split()), []).append(n)
    return req(all(x == sorted(x) for x in by.values()), f'not alphabetical within a name length {names}')
case(S, 'R11 nobody followed, "Carolina": Which one? with North, South, East, Coastal Carolina, Women and Men each, alphabetical (shorter names first, as v516 ranks)', 'Carolina', carolina, 'none')
case(S, 'R13 "Miami": Heat and Miami Hurricanes (Women, Men)', 'Miami', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 2 and 'Heat' in nm(opts(v)[0]['teams'][0]['team']) and len(opts(v)[1]['teams']) == 2, opt_text(v)), 'none')
case(S, 'R14 "Washington": Wizards, Mystics and Washington Huskies', 'Washington', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 3 and all(n in opt_text(v) for n in ['Wizards', 'Mystics', 'Huskies']), opt_text(v)), 'none')
case(S, 'R16 "New York": Knicks and Liberty', 'New York', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 2 and 'Knicks' in opt_text(v) and 'Liberty' in opt_text(v), opt_text(v)), 'none')
case(S, 'R15 nobody followed, "LA": Lakers, Clippers and Sparks', 'LA', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 3, opt_text(v)), 'none')
case(S, 'R10 nobody followed, "Gamecocks": South Carolina and Jacksonville State', 'Gamecocks', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 2 and 'Jacksonville' in opt_text(v), opt_text(v)), 'none')
case(S, '"Huskies": UConn and Washington', 'Huskies', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 2 and 'UConn' in opt_text(v) and 'Washington' in opt_text(v), opt_text(v)), 'none')
case(S, '"Miami schedule": asks which one, and each choice asks the question again', 'Miami schedule', lambda v: req(K(v) == 'whichOne' and A(v)['asks'] and all(all('schedule' in x['query'] for x in o['ask']) for o in opts(v)) and any(x['query'] == 'miami hurricanes schedule women' for o in opts(v) for x in o['ask']), str([o['ask'] for o in opts(v)])), 'none')
case(S, 'tapping Women under "Miami schedule" gives the Miami women\'s schedule', 'miami hurricanes schedule women', lambda v: req(K(v) == 'schedule' and A(v)['team']['league'] == 'ncaaw' and A(v)['team']['id'] == '2390', K(v)), 'none')
case(S, 'nobody followed, "when does Duke play next": labelled (Women by rule), one tap for the men', 'when does Duke play next', lambda v: req(K(v) == 'nextGame' and A(v)['team']['gender'] == 'Women' and any('Men' in x['label'] for x in alts(v)), str(alts(v))), 'none')
case(S, 'nobody followed, "Duke vs UNC": the men on both sides', 'Duke vs UNC', lambda v: req(K(v) == 'compare' and [s['league'] for s in A(v)['sides']] == ['ncaam', 'ncaam'], K(v)), 'none')
case(S, 'nobody followed, "who plays tonight": the games, no My teams group', 'who plays tonight', lambda v: req(K(v) == 'slate' and not A(v)['mine'] and A(v)['counts']['total'] >= 6, K(v)), 'none')

# ===================== v516 review (tests/ui/p516_review.py) =====================
R = 'v516 review'
for q, want in [('ny knicks', 'New York Knicks'), ('la lakers', 'Los Angeles Lakers'), ('la sparks', 'Los Angeles Sparks'), ('los angeles clippers', 'LA Clippers'), ('ny liberty', 'New York Liberty')]:
    case(R, f'"{q}": that team, not a compare and not a list', q, lambda v, want=want: req(K(v) == 'team' and A(v)['team']['name'] == want, f'{K(v)} {nm(A(v).get("team"))}'), 'none')
for q, tid in [('georgia dawgs', '61'), ('kentucky cats', '96'), ('south carolina cocks', '2579'), ('carolina tar heels', '153'), ('miami canes', '2390'), ('tennessee vols', '2633'), ('tigers lsu', '99')]:
    case(R, f'"{q}": the one school both words name, as two tiles', q, lambda v, tid=tid: pair_is(v, ['Women', 'Men']) and req(all(t['team']['id'] == tid for t in tiles(v)), str([lk_id(t) for t in tiles(v)])), 'none')
for q in ['duke unc', 'Duke vs UNC', 'usc vs south carolina', 'Lakers vs Clippers']:
    case(R, f'"{q}": still a compare of two teams', q, lambda v: req(K(v) == 'compare' and A(v)['what'] == 'teams', K(v)), 'none')
case(R, '"Los Angeles": Lakers, Clippers and Sparks all offered', 'Los Angeles', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 3 and all(n in opt_text(v) for n in ['Lakers', 'Clippers', 'Sparks']), opt_text(v)), 'none')
case(R, 'a champions question with a city in it is answered from the champions list', 'did Houston win the 1995 championship', lambda v: req(K(v) == 'champion' and A(v)['focus'] and A(v)['focus']['champion'] == 'Houston Rockets' and A(v)['focus']['year'] == 1995, line(v)), 'none')
case(R, '"Houston injuries": the Rockets (colleges post no report), no list', 'Houston injuries', lambda v: req(K(v) == 'injuries' and A(v)['scope'] == 'team' and 'Rockets' in A(v)['title'], A(v).get('title')), 'none')
case(R, '"Houston schedule": still asks which one (Rockets or Cougars)', 'Houston schedule', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 2, opt_text(v)), 'none')
for q, want in [('Heat', 'Miami Heat'), ('MIA', 'Miami Heat'), ('Lakers', 'Los Angeles Lakers'), ('Thunder', 'Oklahoma City Thunder'), ('Hawks', 'Atlanta Hawks')]:
    case(R, f'"{q}": the pro team answers at once', q, lambda v, want=want: req(K(v) == 'team' and A(v)['team']['name'] == want, f'{K(v)}'), 'none')
case(R, '"miami heat injuries": the Heat\'s report at once', 'miami heat injuries', lambda v: req(K(v) == 'injuries' and 'Heat' in A(v)['title'], A(v).get('title')), 'none')
case(R, '"Bulldogs": six to choose from, and a count of the rest', 'Bulldogs', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 6 and A(v)['more'] > 0 and re.search(r'\d+ more teams? match', A(v)['note'] or ''), A(v).get('note')), 'none')
case(R, '"Tigers": six rows and the rest counted', 'Tigers', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 6 and A(v)['more'] > 0, str(A(v).get('more'))), 'none')
case(R, '"A&M": the A&M schools to choose from, not Nothing found', 'A&M', lambda v: req(K(v) == 'whichOne' and len(opts(v)) >= 2 and 'Texas A&M' in opt_text(v), opt_text(v)), 'none')
for q, tid in [('Texas Tech', '2641'), ('Hawaii', '62'), ('Oklahoma State', '197'), ('Miami (OH)', '193'), ('NC State', '152'), ('Ole Miss', '145'), ("Saint Mary's", '2608'), ("St. John's", '2599'), ('Texas A&M', '245'), ('gardner webb', '2241'), ('arkansas pine bluff', '2029'), ('UMass', '113'), ('north carolina central', '2428')]:
    case(R, f'"{q}": Women and Men tiles for that school', q, lambda v, tid=tid: pair_is(v, ['Women', 'Men']) and req(all(t['team']['id'] == tid for t in tiles(v)), str([lk_id(t) for t in tiles(v)])), 'none')
case(R, '"Lady Raiders": Texas Tech women first and named', 'Lady Raiders', lambda v: pair_is(v, ['Women', 'Men'], 0) and req(tiles(v)[0]['team']['id'] == '2641', ''), 'none')
case(R, 'a women\'s team under another id, same name and letters: still paired', 'Providence', lambda v: pair_is(v, ['Women', 'Men'], None, ['ncaaw/92507', 'ncaam/2507']), 'none')
case(R, 'a women\'s team under another id and other letters: both offered, each labelled', 'Georgetown', lambda v: req(K(v) == 'whichOne' and len(opts(v)) == 2 and {o['teams'][0]['team']['gender'] for o in opts(v)} == {'Men', 'Women'}, opt_text(v)), 'none')
case(R, 'two schools under one id are not paired: Creighton is the men only, no Stonehill', 'Creighton', lambda v: req(K(v) == 'team' and A(v)['team']['gender'] == 'Men' and 'Stonehill' not in json.dumps(A(v)), K(v)), 'none')
case(R, '"girls" is a gender word', 'south carolina girls', lambda v: pair_is(v, ['Women', 'Men'], 0), 'none')
for q in ['who plays point guard', 'best plays']:
    case(R, f'"{q}": not tonight\'s games', q, lambda v: req(K(v) != 'slate', K(v)), 'none')
case(R, '"games on saturday": no games for tonight under that title, a pointer to the day instead', 'games on saturday', lambda v: req(K(v) == 'slate' and not A(v)['leagues'] and A(v)['go']['to'] == 'scores', line(v)), 'none')
case(R, '"who is playing": tonight\'s games', 'who is playing', lambda v: req(K(v) == 'slate' and A(v)['counts']['total'] >= 6, K(v)), 'none')
case(R, 'a possessive headline is still the team ("Kentucky\'s freshman")', 'Kentucky men', lambda v: req(any("Kentucky's" in n['headline'] for n in A(v)['detail']['news']), str(A(v)['detail']['news'])), 'none')
case(R, 'Miami: its own story, not the Miami (OH) one', 'miami hurricanes men', lambda v: req(any('Miami tops' in n['headline'] for n in A(v)['detail']['news']) and not any('(OH)' in n['headline'] for n in A(v)['detail']['news']), str(A(v)['detail']['news'])), 'none')
case(R, 'Iowa: no Northern Iowa story', 'Iowa men', lambda v: req(any('Iowa beats' in n['headline'] for n in A(v)['detail']['news']) and not any('Northern Iowa' in n['headline'] for n in A(v)['detail']['news']), str(A(v)['detail']['news'])), 'none')

# ===================== breadth: what Ray asked for =====================
B = 'breadth'
def injuries_ok(v):
    a = A(v); req(K(v) == 'injuries', K(v)); req([r['league'] for r in a['reports']] == ['nba', 'wnba'], str([r['league'] for r in a['reports']]))
    n = a['reports'][0]; req(n['counts']['listed'] >= 5 and n['teams'] and n['players'], 'NBA report empty')
    p = n['players'][0]; req(all(k in p for k in ('name', 'photo', 'status', 'detail', 'returnDate', 'returnText', 'team')), str(list(p)))
    req(p['statusKey'] == 'season', f"most severe first: {p['statusKey']}"); return req(len(a['sorts']) == 4 and len(alts(v)) == 3, str(alts(v)))
case(B, '"injuries": the NBA report (most severe first) and the WNBA one, with sort choices', 'injuries', injuries_ok)
case(B, '"Lakers injuries": the Lakers only', 'Lakers injuries', lambda v: req(K(v) == 'injuries' and A(v)['scope'] == 'team' and A(v)['reports'][0]['counts']['listed'] == 2 and all(t['team']['id'] == '13' for t in A(v)['reports'][0]['teams']), line(v)))
case(B, '"who is out tonight": players out or in doubt on teams that play tonight, with the game', 'who is out tonight', lambda v: req(K(v) == 'injuries' and A(v)['scope'] == 'tonight' and A(v)['reports'][0]['teams'] and all(t['game'] for t in A(v)['reports'][0]['teams']) and all(p['severity'] >= 2 for p in A(v)['reports'][0]['players']), line(v)))
case(B, '"Duke injuries": says plainly that colleges post no report', 'Duke injuries', lambda v: req(K(v) == 'injuries' and 'do not publish' in line(v) and A(v)['team']['gender'] == 'Men', line(v)))
case(B, '"Jalen Williams injury": his status, injury and return date', 'Jalen Williams injury', lambda v: req(K(v) == 'injury' and A(v)['onReport'] and A(v)['injury']['returnDate'] and 'leg' in line(v), line(v)))
case(B, '"what does day to day mean": the injury words explained', 'what does day to day mean', lambda v: req(K(v) == 'glossary' and len(A(v)['words']) >= 6, K(v)))
case(B, '"Sarah Strong": her player card (UConn Women)', 'Sarah Strong', lambda v: req(K(v) == 'player' and A(v)['team']['displayName'] == 'UConn Women' and A(v)['stats'], K(v)))
case(B, '"JuJu stats": JuJu Watkins\'s season numbers', 'JuJu stats', lambda v: req(K(v) == 'playerStats' and A(v)['player']['name']['full'] == 'JuJu Watkins' and any(s['key'] == 'pts' for s in A(v)['stats']), K(v)))
case(B, '"Curry three point percentage": the stat asked for, highlighted', 'Curry three point percentage', lambda v: req(K(v) == 'playerStats' and A(v)['highlight'] == 'tpPct', str(A(v).get('highlight'))))
case(B, '"rookie leaders WNBA": the WNBA list, saying rookies are not marked', 'rookie leaders WNBA', lambda v: req(K(v) == 'leaders' and A(v)['league'] == 'wnba' and (A(v)['rookies'] or 'rookies' in (A(v)['note'] or '')), A(v).get('note')))
case(B, '"NBA rebounding leaders": the stat asked for', 'NBA rebounding leaders', lambda v: req(K(v) == 'leaders' and A(v)['stat']['key'] == 'reb', K(v)))
case(B, '"standings": the NBA, both conferences', 'standings', lambda v: req(K(v) == 'standings' and len(A(v)['tables']) == 2 and A(v)['tables'][0]['league'] == 'nba', K(v)))
case(B, '"WNBA standings": the WNBA', 'WNBA standings', lambda v: req(K(v) == 'standings' and all(t['league'] == 'wnba' for t in A(v)['tables']), K(v)))
case(B, '"SEC standings": the SEC, women and men, each labelled', 'SEC standings', lambda v: req(K(v) == 'standings' and sorted(t['league'] for t in A(v)['tables']) == ['ncaam', 'ncaaw'] and all(t['group']['abbr'] == 'SEC' and t['gender'] for t in A(v)['tables']), str([(t['league'], t['group']) for t in A(v).get('tables', [])])))
case(B, '"Big Ten women standings": one table, the women\'s Big Ten', 'Big Ten women standings', lambda v: req(K(v) == 'standings' and len(A(v)['tables']) == 1 and A(v)['tables'][0]['league'] == 'ncaaw' and 'Big Ten' in A(v)['tables'][0]['group']['name'], K(v)))
case(B, '"college standings": the poll, and how to ask for a conference', 'college standings', lambda v: req(K(v) == 'standings' and A(v)['poll'] and 'conference' in (A(v)['note'] or ''), A(v).get('note')))
case(B, '"AP poll": the women\'s or men\'s top 25 with a switch', 'AP poll', lambda v: req(K(v) == 'rankings' and A(v)['poll']['rows'] and alts(v), K(v)))
case(B, '"Duke schedule": the men (followed), one tap for the women', 'Duke schedule', lambda v: req(K(v) == 'schedule' and A(v)['team']['gender'] == 'Men' and A(v)['games'] and any('Women' in x['label'] for x in alts(v)), K(v)))
case(B, '"when does Cal play next": California\'s next game, labelled, with a win chance', 'when does Cal play next', lambda v: req(K(v) == 'nextGame' and A(v)['team']['short'] == 'California' and A(v)['team']['gender'] and A(v)['game']['winChance'] and alts(v) and chance_is_page(v, A(v)['team']['id']) and A(v)['go']['to'] == 'game', line(v) + ' | page ' + str(PAGE)))
case(B, '"Lakers score": the live score', 'Lakers score', lambda v: req(K(v) == 'score' and A(v)['game']['status'] == 'live' and '78-74' in line(v), line(v)))
case(B, '"Lakers box score": with team totals', 'Lakers box score', lambda v: req(K(v) == 'score' and A(v)['totals'], K(v)))
case(B, '"Lakers next game": tonight\'s game (live now) or the next', 'Lakers next game', lambda v: req(K(v) in ('score', 'nextGame') and A(v)['game'], K(v)))
case(B, '"is Duke playing tonight": tonight\'s Duke game, with the win chance', 'is Duke playing tonight', lambda v: req(K(v) == 'nextGame' and A(v)['game']['start']['relative'] == 'Today' and A(v)['game']['winChance'] and chance_is_page(v, A(v)['team']['id']) and A(v)['go']['to'] == 'game', line(v) + ' | page ' + str(PAGE)))
case(B, '"what channel is the Celtics game": the channel', 'what channel is the Celtics game', lambda v: req(K(v) == 'channel' and 'ESPN' in A(v)['tv']['national'] and 'ESPN' in line(v), line(v)))
case(B, '"who won last night": last night\'s results', 'who won last night', lambda v: req(K(v) == 'slate' and A(v)['counts']['final'] >= 3 and 'beat' in line(v) and A(v)['day']['relative'] == 'Yesterday', line(v)))
case(B, '"who scored the most last night": the night\'s best lines', 'who scored the most last night', lambda v: req(K(v) == 'nightLeaders' and len(A(v)['rows']) >= 3, K(v)))
case(B, '"most points in a game": the closest true thing, and says records are not available', 'most points in a game', lambda v: req(K(v) in ('nightLeaders', 'leaders') and 'not in' in (A(v)['note'] or ''), A(v).get('note')))
case(B, '"Luka last night": his line from last night\'s box score', 'Luka last night', lambda v: req(K(v) == 'playerGame' and A(v)['played'] and A(v)['stats']['pts'] >= 0, line(v)))
case(B, '"top recruits 2027": the 2027 boys list', 'top recruits 2027', lambda v: req(K(v) == 'recruits' and A(v)['cls'] == '2027' and A(v)['gender'] == 'boys' and len(A(v)['rows']) == 10 and any('Girls' == x['label'] for x in alts(v)), K(v)))
case(B, '"top girls recruits": the girls list', 'top girls recruits', lambda v: req(K(v) == 'recruits' and A(v)['gender'] == 'girls', K(v)))
case(B, '"where is GG Banks going": committed to South Carolina', 'where is GG Banks going', lambda v: req(K(v) == 'recruit' and A(v)['recruit']['committed'] and 'South Carolina' in line(v), line(v)))
case(B, '"where is Lewis Uvwo going": uncommitted, with the schools in the running', 'where is Lewis Uvwo going', lambda v: req(K(v) == 'recruit' and not A(v)['recruit']['committed'] and 'Kentucky' in line(v), line(v)))
case(B, '"Unrivaled": the league, its clubs and next night', 'Unrivaled', lambda v: req(K(v) == 'unrivaled' and len(A(v)['clubs']) >= 6, K(v)))
case(B, '"Breeze": the Unrivaled club', 'Breeze', lambda v: req(K(v) == 'unrivaled' and A(v)['club'] and A(v)['club']['team']['name'] == 'Breeze', K(v)))
case(B, '"LeBron career points": his career total', 'LeBron career points', lambda v: req(K(v) == 'career' and A(v)['total']['value'] == 43021 and '43,021' in line(v), line(v)))
case(B, '"NBA champions": the latest and the recent list', 'NBA champions', lambda v: req(K(v) == 'champion' and len(A(v)['rows']) >= 5, K(v)))
case(B, '"how many titles do the Lakers have": the count and years', 'how many titles do the Lakers have', lambda v: req(K(v) == 'champion' and A(v)['team'] and A(v)['team']['titles'] >= 17, line(v)))
case(B, '"Wemby height": his height', 'Wemby height', lambda v: req(K(v) == 'bio' and A(v)['asked'] == 'height' and '7' in line(v), line(v)))
case(B, '"LeBron kids": from his Wikipedia article', 'LeBron kids', lambda v: req(K(v) == 'facts' and any('children' in s['text'] or 'sons' in s['text'] for s in A(v)['sentences']), K(v)))
case(B, '"Lakers roster": the players', 'Lakers roster', lambda v: req(K(v) == 'roster' and A(v)['count'] > 0, K(v)))
case(B, '"who coaches Kansas": the coach', 'who coaches Kansas', lambda v: req(K(v) == 'roster' and A(v)['coach'], line(v)))
case(B, '"Williams": several players to choose from, not one guess', 'Williams', lambda v: req(K(v) == 'players' and len(A(v)['rows']) >= 3, K(v)))
case(B, '"Curry": Stephen Curry\'s card', 'Curry', lambda v: req(K(v) == 'player' and A(v)['player']['name']['full'] == 'Stephen Curry', K(v)))
case(B, '"Giannis Antetokumpo" (misspelt): Giannis, and says so', 'Giannis Antetokumpo', lambda v: req(K(v) == 'player' and v['corrected'] and 'Giannis' in v['corrected']['name'], str(v.get('corrected'))))
case(B, '"Paige Bueckers": her WNBA card', 'Paige Bueckers', lambda v: req(K(v) == 'player' and A(v)['league'] == 'wnba', K(v)))
case(B, '"Lakers without Luka tonight": the chance with and without', 'Lakers without Luka tonight', lambda v: req(K(v) in ('whatIf', 'score', 'nextGame'), K(v)))
case(B, '"Duke without Cameron Boozer tonight": with and without, from the game page\'s number', 'Duke without Cameron Boozer tonight', lambda v: req(K(v) == 'whatIf' and A(v)['go']['to'] == 'game' and page_pct(A(v)['team']['id']) is not None and (A(v)['withoutPct'] if A(v)['listedOut'] else A(v)['withPct']) == page_pct(A(v)['team']['id']), str({k: A(v).get(k) for k in ('withPct', 'withoutPct', 'listedOut')}) + ' | page ' + str(PAGE) + ' | ' + K(v)))
# M7 (Dec 5 audit): win chance questions in plain words answer with the team's game and the game page's own number
def chance_ok(v, tid=None):
    a = A(v); t = a.get('team') or {}; g = a.get('game') or {}
    req(K(v) in ('score', 'nextGame') and g and a['go']['to'] == 'game', 'kind %s' % K(v))
    req(chance_is_page(v, t['id']), line(v) + ' | page ' + str(PAGE))
    req(not v.get('teams'), 'no other teams listed: ' + also(v))
    return True
for q in ['lakers chances tonight', 'Lakers chance tonight', 'what are the Lakers chances', 'can the Lakers win tonight', 'will the Lakers win', 'lakers win probability', 'Lakers odds tonight', 'who wins the lakers game', 'who will win the Lakers game', 'Lakers prediction']:
    case(B, '"%s": the live Lakers game with the game page\'s win chance, no Mercyhurst' % q, q, lambda v: chance_ok(v) and req(A(v)['team']['id'] == '13' and A(v)['game']['status'] == 'live', A(v)['team']['name']))
for q in ['who wins duke game', 'Duke chances tonight', 'will Duke win', 'is Duke favored tonight', 'duke win probability']:
    case(B, '"%s": tonight\'s Duke men\'s game (the one playing) with the win chance' % q, q, lambda v: chance_ok(v) and req(A(v)['team']['id'] == '150' and A(v)['team']['gender'] == 'Men', A(v)['team']['name']))
for q in ['will uconn win', 'UConn chances', 'who wins the UConn game']:
    case(B, '"%s": UConn\'s game now or next (the programme playing soonest), with the win chance' % q, q, lambda v: req(K(v) in ('score', 'nextGame') and A(v)['team']['short'] == 'UConn' and A(v)['game'] and A(v)['go']['to'] == 'game' and (chance_is_page(v, A(v)['team']['id']) or not PAGE), line(v) + ' | page ' + str(PAGE)))
case(B, '"women": never a dead end, the women\'s places to go', 'women', lambda v: req(K(v) == 'none' and 'WNBA standings' in [s['label'] for s in A(v)['suggestions']], K(v)))

# ===================== run =====================
def main():
    qs = []
    for i, (sec, name, q, prof, chk) in enumerate(CASES):
        if ONLY and ONLY.lower() not in (name + ' ' + q).lower(): continue
        qs.append({'id': str(i), 'q': q, 'profile': prof})
    env = dict(os.environ, TZ='America/Chicago')
    p = subprocess.run(['node', os.path.join(HERE, 'search-run.mjs')], input=json.dumps({'profiles': PROFILES, 'queries': qs}), capture_output=True, text=True, cwd=REPO, env=env, timeout=900)
    if p.returncode: print(p.stderr[-3000:]); return 2
    out = json.loads(p.stdout)
    if DUMP: json.dump(out, open(DUMP, 'w'), indent=1)
    res = {}
    for i, (sec, name, q, prof, chk) in enumerate(CASES):
        r = out.get(str(i))
        if r is None: continue
        v, ok, why = r['v'], False, ''
        try:
            if r['err']: raise AssertionError('threw: ' + r['err'][:300])
            if v.get('error'): raise AssertionError('error: ' + str(v['error']))
            if r['check']: raise AssertionError('required fields: ' + str([c['path'] + ' ' + str(c['detail']) for c in r['check']][:3]))
            if r['strays']: raise AssertionError('empty string or undefined at ' + str(r['strays'][:3]))
            if '\u2014' in json.dumps(v.get('answer'), ensure_ascii=False): raise AssertionError('an em dash in the answer')
            PAGE.clear(); PAGE.update(r.get('page') or {}); chk(v); ok = True
        except AssertionError as e: why = str(e)
        except Exception as e: why = f'{type(e).__name__}: {e}'
        res.setdefault(sec, []).append(ok)
        if VERB or not ok: print('PASS' if ok else 'FAIL', '|', sec, '|', name, '|', f'{r["ms"]} ms', ('| ' + why[:300]) if not ok else '', ('| ' + (A(v).get('line') or '')[:140]) if VERB and v else '')
    total = sum(len(x) for x in res.values()); good = sum(sum(x) for x in res.values())
    for sec, x in res.items(): print(f'{sec}: {sum(x)} of {len(x)}')
    print(f'\n{good} of {total} passed')
    return 0 if good == total else 1
def browser():
    import http.server, socketserver, threading, functools
    from playwright.sync_api import sync_playwright
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    H = functools.partial(Quiet, directory=REPO)
    class Q(socketserver.ThreadingTCPServer): allow_reuse_address = True; daemon_threads = True
    srv = Q(('127.0.0.1', 0), H); port = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{port}/'
    qs = sorted({c[2] for c in CASES})
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200])); outside = []
        pg.route('**/*', lambda r, q: r.continue_() if q.url.startswith(base) else (outside.append(q.url), r.fulfill(status=404, body=''))[1])
        pg.goto(base + 'next/index.html?noop=1'); pg.wait_for_timeout(300)
        pg.set_content('<html><body>' + ''.join(f'<script src="{base}{f}"></script>' for f in ['config.js', 'js/core.js', 'next/vm.js', 'next/search.js']) + '</body></html>')
        pg.wait_for_function('window.RV && RV.search', timeout=20000)
        res = pg.evaluate('''async qs => { await RV.useFixtures(true); RV.config.timeZone = 'America/Chicago'; const out = [];
          for (const q of qs) { let v = null, err = null; try { v = await RV.search(q); } catch (e) { err = String(e); }
            out.push({ q, err, kind: v && v.kind, error: v && v.error, bad: v ? RV.check('search', v).filter(k => !k.ok).map(k => k.path) : [], strays: v ? RV.strays(v).slice(0, 3) : [], line: v && v.answer && v.answer.line }); }
          return out; }''', qs)
        b.close()
    srv.shutdown(); bad = [r for r in res if r['err'] or (r['error'] and r['error'].get('code') == 'error') or r['bad'] or r['strays']]
    for r in bad: print('FAIL | browser fixtures |', r['q'], '|', r['err'] or r['error'] or r['bad'] or r['strays'])
    if VERB:
        for r in res: print('     ', repr(r['q']), r['kind'], '|', (r['line'] or '')[:120])
    print(f"browser, fixture mode: {len(res) - len(bad)} of {len(res)} queries answered without an error; {sum(1 for r in res if r['kind'] != 'none')} with an answer; page errors {len(errs)}; outside requests {len(outside)}")
    return 0 if not bad and not errs and not outside else 1
if __name__ == '__main__':
    rc = main()
    if '--browser' in sys.argv: rc = browser() or rc
    sys.exit(rc)
