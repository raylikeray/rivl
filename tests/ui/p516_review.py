# v516 search, review cases: what the first test table (p516_search.py) does not reach. Same stand-in ESPN feeds, widened to
# about 60 schools with real names: shared mascots (Bulldogs, Tigers, Wildcats), women's teams with their own name (Lady Raiders,
# Cowgirls, Rainbow Wahine), names with brackets, dots, apostrophes, hyphens and "&", a women's team under another id, and
# two different schools under one id. Every case prints PASS or FAIL.
#   python3 p516_review.py [--port 8917] [--root DIR]     (served the same way as p516_search.py)
import sys, os, re, json
HERE = os.path.dirname(os.path.abspath(__file__))
G = {'__name__': 'p516_fixture', '__file__': os.path.join(HERE, 'p516_search.py')}
exec(open(os.path.join(HERE, 'p516_search.py')).read().split("\nFOLLOW = ")[0], G)   # the feeds and the server, not the cases
from playwright.sync_api import sync_playwright
NBA, WNBA, COL, SHORT, MEN_ONLY, WOMEN_NAME, NEWS, BASE, rt = (G[k] for k in 'NBA WNBA COL SHORT MEN_ONLY WOMEN_NAME NEWS BASE rt'.split())
NBA.update({'10': ('HOU', 'Houston', 'Rockets'), '11': ('IND', 'Indiana', 'Pacers'), '1': ('ATL', 'Atlanta', 'Hawks')})
WNBA.update({'5': ('IND', 'Indiana', 'Fever')})
MORE = {   # id: (abbr, location, mascot[, short])
 '152': ('NCSU', 'NC State', 'Wolfpack'), '145': ('MISS', 'Ole Miss', 'Rebels'), '344': ('MSST', 'Mississippi State', 'Bulldogs', 'Mississippi St'), '99': ('LSU', 'LSU', 'Tigers'), '2': ('AUB', 'Auburn', 'Tigers'),
 '228': ('CLEM', 'Clemson', 'Tigers'), '235': ('MEM', 'Memphis', 'Tigers'), '142': ('MIZ', 'Missouri', 'Tigers'), '163': ('PRIN', 'Princeton', 'Tigers'), '119': ('TOW', 'Towson', 'Tigers'), '96': ('UK', 'Kentucky', 'Wildcats'),
 '12': ('ARIZ', 'Arizona', 'Wildcats'), '222': ('VILL', 'Villanova', 'Wildcats'), '61': ('UGA', 'Georgia', 'Bulldogs'), '2086': ('BUT', 'Butler', 'Bulldogs'), '2181': ('DRKE', 'Drake', 'Bulldogs'), '278': ('FRES', 'Fresno State', 'Bulldogs', 'Fresno St'),
 '43': ('YALE', 'Yale', 'Bulldogs'), '2803': ('BRY', 'Bryant', 'Bulldogs'), '2535': ('SAM', 'Samford', 'Bulldogs'), '2010': ('AAMU', 'Alabama A&M', 'Bulldogs'), '2569': ('SCST', 'South Carolina State', 'Bulldogs', 'SC State'),
 '2448': ('NCAT', 'North Carolina A&T', 'Aggies', 'NC A&T'), '2428': ('NCCU', 'North Carolina Central', 'Eagles', 'NC Central'), '2717': ('WCU', 'Western Carolina', 'Catamounts'), '2608': ('SMC', "Saint Mary's", 'Gaels'),
 '2599': ('SJU', "St. John's", 'Red Storm'), '62': ('HAW', "Hawai'i", 'Rainbow Warriors'), '197': ('OKST', 'Oklahoma State', 'Cowboys', 'Oklahoma St'), '2294': ('IOWA', 'Iowa', 'Hawkeyes'), '2460': ('UNI', 'Northern Iowa', 'Panthers'),
 '66': ('ISU', 'Iowa State', 'Cyclones', 'Iowa St'), '248': ('HOU', 'Houston', 'Cougars'), '84': ('IU', 'Indiana', 'Hoosiers'), '193': ('M-OH', 'Miami (OH)', 'RedHawks', 'Miami OH'), '113': ('MASS', 'UMass', 'Minutemen'),
 '2241': ('WEBB', 'Gardner-Webb', "Runnin' Bulldogs"), '2029': ('UAPB', 'Arkansas-Pine Bluff', 'Golden Lions', 'AR-Pine Bluff'), '357': ('AMCC', 'Texas A&M-Corpus Christi', 'Islanders', 'Texas A&M-CC'), '2641': ('TTU', 'Texas Tech', 'Red Raiders'),
 '2603': ('JOES', "Saint Joseph's", 'Hawks'), '2507': ('PROV', 'Providence', 'Friars'), '46': ('GTWN', 'Georgetown', 'Hoyas'), '156': ('CREI', 'Creighton', 'Bluejays')}
for k, v in MORE.items():
    COL[k] = v[:3]
    if len(v) > 3: SHORT[k] = v[3]
MEN_ONLY.update({'2643': ('CIT', 'The Citadel', 'Bulldogs')})
WOMEN_NAME.update({'2641': 'Texas Tech Lady Raiders', '62': "Hawai'i Rainbow Wahine", '197': 'Oklahoma State Cowgirls', '2569': 'South Carolina State Lady Bulldogs', '2010': 'Alabama A&M Lady Bulldogs', '113': 'UMass Minutewomen'})
WNICK = {'2641': 'Lady Raiders', '62': 'Rainbow Wahine', '197': 'Cowgirls', '2569': 'Lady Bulldogs', '2010': 'Lady Bulldogs', '113': 'Minutewomen', '2633': 'Lady Volunteers'}
W_ID = {'2507': '92507', '46': '90046'}   # the women's list has these two schools under another id (Georgetown under other letters too)
W_ABBR = {'90046': 'GU'}
CLASH = {'156': ('STONE', 'Stonehill', 'Skyhawks')}   # id 156 is Creighton in the men's list and a different school in the women's
_t0, _s0 = G['tobj'], G['schedule']
def tobj(lk, tid):
    if lk == 'ncaaw' and tid in W_ID.values():
        o = _t0('ncaam', next(k for k, v in W_ID.items() if v == tid)); o['id'] = tid; o['abbreviation'] = W_ABBR.get(tid, o['abbreviation']); return o
    if lk == 'ncaaw' and tid in CLASH:
        a, loc, nick = CLASH[tid]; o = _t0('ncaam', tid); o.update(abbreviation=a, displayName=f'{loc} {nick}', shortDisplayName=loc, name=nick, location=loc); return o
    o = _t0(lk, tid)
    if lk == 'ncaaw' and tid in WNICK: o['name'] = WNICK[tid]
    return o
def teams(lk):
    if lk in ('nba', 'wnba'): return list(NBA if lk == 'nba' else WNBA)
    return list(COL) + list(MEN_ONLY) if lk == 'ncaam' else [W_ID.get(i, i) for i in COL]
def schedule(lk, tid):
    try: return _s0(lk, tid)
    except Exception: return {'team': tobj(lk, tid), 'events': []}
G['tobj'], G['teams'], G['schedule'] = tobj, teams, schedule
NEWS['ncaam'] += ['Miami (OH) stays unbeaten with win over Akron', 'Miami tops Florida State 70-61', 'Northern Iowa edges Drake', 'Iowa beats Iowa State in the Cy-Hawk game', "Kentucky's freshman scores 30"]

def init(favs, rv27=True): return "localStorage.setItem('hw:v5:onboarded','true');localStorage.setItem('hw:v5:install','x');localStorage.setItem('hw:v5:rv27','" + ('true' if rv27 else 'false') + "');localStorage.setItem('hw:v5:lk','\"nba\"');localStorage.setItem('hw:favs'," + json.dumps(json.dumps(favs)) + ");"
NOFOLLOW = {'nba': [], 'wnba': [], 'ncaam': [], 'ncaaw': []}
READ = r"""(() => { const res = document.querySelector('#xres'); if (!res) return null; const T = e => (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim();
  const tb = document.querySelector('#tb27, .tabbar'); const floor = tb && getComputedStyle(tb).display !== 'none' ? tb.getBoundingClientRect().top : innerHeight;
  const which = [...res.querySelectorAll('.xmore')].filter(p => /^which one/i.test(T(p))).map(p => p.nextElementSibling)[0];
  return { text: T(res), first: res.firstElementChild ? T(res.firstElementChild) : '', tiles: [...res.querySelectorAll('.xdt')].map(a => ({ label: T(a.querySelector('.xdth b')), href: a.getAttribute('href'), on: a.classList.contains('on'), bottom: Math.round(a.getBoundingClientRect().bottom) })),
    cmp: !!res.querySelector('.xcmp2'), slate: !!res.querySelector('.xslate'), page: !!res.querySelector('.xans.xpage'), full: res.querySelectorAll('.xtb').length, news: [...res.querySelectorAll('.xnews b')].map(T), floor: Math.round(floor),
    which: which ? [...which.children].map(r => ({ text: T(r), cut: [...r.querySelectorAll('span b')].some(b => b.scrollWidth > b.clientWidth + 1), btn: [...r.querySelectorAll('.chip')].map(c => Math.round(c.getBoundingClientRect().height)) })) : [],
    note: T(res.querySelector('.xmoren') || document.createElement('i')), chipH: [...res.querySelectorAll('.xsorts.xalt .chip')].map(c => Math.round(c.getBoundingClientRect().height)) }; })()"""
R, E = [], []
def check(name, ok, note=''):
    R.append((name, bool(ok))); print('PASS' if ok else 'FAIL', '|', name, ('| ' + str(note)[:220]) if note and not ok else '')
def ask(pg, q):
    pg.fill('#xq', ''); pg.wait_for_timeout(250); pg.fill('#xq', q); last, same = None, 0
    for _ in range(40):
        pg.wait_for_timeout(200); h = pg.evaluate("document.querySelector('#xres') ? document.querySelector('#xres').innerHTML.length + ':' + document.querySelectorAll('#xres .xrt').length : ''")
        same = same + 1 if h == last else 0; last = h
        if same >= 4 and h not in ('', '0:0'): break
    return pg.evaluate(READ)
def open_search(b, scheme='dark', rv27=True):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', color_scheme=scheme, is_mobile=True, has_touch=True, device_scale_factor=2)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: E.append(str(e)[:300])); pg.route('**/*', rt); pg.add_init_script(init(NOFOLLOW, rv27)); pg.goto(BASE + '#search'); pg.wait_for_selector('#xq', timeout=20000); pg.wait_for_timeout(2500); return ctx, pg
pair = lambda d, tid: len(d['tiles']) == 2 and [t['label'] for t in d['tiles']] == ['Women', 'Men'] and all(t['href'].endswith('/' + tid) for t in d['tiles']) and not d['cmp']

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); ctx, pg = open_search(b)
        # ---- two words, one team: never a compare, never a needless "Which one?" ----
        for q, want in [('ny knicks', 'New York Knicks'), ('la lakers', 'Los Angeles Lakers'), ('la sparks', 'Los Angeles Sparks'), ('los angeles clippers', 'LA Clippers'), ('ny liberty', 'New York Liberty')]:
            d = ask(pg, q); check(f'"{q}": that team\'s card, not a compare and not a list', want in d['first'] and d['full'] == 1 and not d['cmp'] and not d['which'], d['first'])
        for q, tid in [('georgia dawgs', '61'), ('kentucky cats', '96'), ('south carolina cocks', '2579'), ('carolina tar heels', '153'), ('miami canes', '2390'), ('tennessee vols', '2633'), ('tigers lsu', '99')]:
            d = ask(pg, q); check(f'"{q}": the one school both words name, as two tiles, not a compare', pair(d, tid), d['first'])
        for q in ['duke unc', 'Duke vs UNC', 'usc vs south carolina', 'Lakers vs Clippers']:
            d = ask(pg, q); check(f'"{q}": still a compare of two teams', d['cmp'], d['first'])
        d = ask(pg, 'Los Angeles'); check('"Los Angeles": Lakers, Clippers and Sparks all offered', len(d['which']) == 3 and all(any(n in r['text'] for r in d['which']) for n in ['Lakers', 'Clippers', 'Sparks']), d['which'])
        # ---- questions the engine answered before "Which one?" existed ----
        d = ask(pg, 'did Houston win the 1995 championship'); check('a champions question with a city in it is still answered from the champions list', 'Houston Rockets' in d['first'] and '1995' in d['first'] and not d['which'], d['first'])
        d = ask(pg, 'Houston injuries'); check('"Houston injuries": the Rockets (colleges post no injury report), no list', 'Rockets injuries' in d['first'] and not d['which'], d['first'])
        d = ask(pg, 'Houston schedule'); check('"Houston schedule": still asks which one (Rockets or Cougars)', len(d['which']) == 2, d['first'])
        for q, want in [('Heat', 'Miami Heat'), ('MIA', 'Miami Heat'), ('Lakers', 'Los Angeles Lakers'), ('Thunder', 'Oklahoma City Thunder'), ('Hawks', 'Atlanta Hawks'), ('miami heat injuries', 'Heat injuries')]:
            d = ask(pg, q); check(f'"{q}": the pro team answers at once', want in d['first'] and not d['which'], d['first'])
        # ---- more candidates than the list holds ----
        d = ask(pg, 'Bulldogs'); check('"Bulldogs": six rows, then a line saying how many more match', len(d['which']) == 6 and re.search(r'\d+ more teams? match', d['note']), d['note'] or d['first'])
        d = ask(pg, 'Tigers'); check('"Tigers": a team past the sixth row is still reachable under More matches', len(d['which']) == 6 and re.search(r'More matches.*Tigers', d['text'], re.I), d['text'][-200:])
        d = ask(pg, 'A&M'); check('"A&M": the A&M schools to choose from, not Nothing found', len(d['which']) >= 2 and any('Texas A&M' in r['text'] for r in d['which']), d['first'])
        # ---- pairing when the feed is not tidy ----
        for q, tid in [('Texas Tech', '2641'), ('Hawaii', '62'), ('Oklahoma State', '197'), ('Miami (OH)', '193'), ('NC State', '152'), ('Ole Miss', '145'), ("Saint Mary's", '2608'), ("St. John's", '2599'), ('Texas A&M', '245'),
                       ('gardner webb', '2241'), ('arkansas pine bluff', '2029'), ('UMass', '113'), ('north carolina central', '2428')]:
            d = ask(pg, q); check(f'"{q}": Women and Men tiles for that school', pair(d, tid), d['first'])
        d = ask(pg, 'Lady Raiders'); check('"Lady Raiders": Texas Tech women first and marked', len(d['tiles']) == 2 and d['tiles'][0]['label'] == 'Women' and d['tiles'][0]['on'] and '2641' in d['tiles'][0]['href'], d['first'])
        d = ask(pg, 'Providence'); t = d['tiles']; check('women\'s team under another id, same name and letters: still paired', len(t) == 2 and t[0]['href'] == '#team/ncaaw/92507' and t[1]['href'] == '#team/ncaam/2507', t)
        d = ask(pg, 'Georgetown'); check('women\'s team under another id and other letters: both still offered, each labelled', len(d['which']) == 2 and "Men's basketball" in d['text'] and "Women's basketball" in d['text'], d['first'])
        d = ask(pg, 'Creighton'); check('two schools under one id are not paired: Creighton is the men only, no Stonehill', not d['tiles'] and d['full'] == 1 and 'Creighton' in d['first'] and 'Stonehill' not in d['first'], d['first'])
        d = ask(pg, 'south carolina girls'); check('"girls" is a gender word', len(d['tiles']) == 2 and d['tiles'][0]['label'] == 'Women' and d['tiles'][0]['on'], d['first'])
        # ---- tonight's games only when asked about tonight ----
        for q in ['who plays point guard', 'best plays']:
            d = ask(pg, q); check(f'"{q}": not tonight\'s games', not d['slate'], d['first'])
        d = ask(pg, 'games on saturday'); check('"games on saturday": the Scores link, not tonight\'s games', d['page'] and not d['slate'], d['first'])
        d = ask(pg, 'who is playing'); check('"who is playing": tonight\'s games', d['slate'], d['first'])
        # ---- headlines ----
        d = ask(pg, 'Kentucky men'); check('a possessive headline is still the team ("Kentucky\'s freshman")', any("Kentucky's" in n for n in d['news']), d['news'])
        d = ask(pg, 'miami hurricanes men'); check('Miami: its own story, not the Miami (OH) one', any('Miami tops' in n for n in d['news']) and not any('(OH)' in n for n in d['news']), d['news'])
        d = ask(pg, 'Iowa men'); check('Iowa: no Northern Iowa story', any('Iowa beats' in n for n in d['news']) and not any('Northern Iowa' in n for n in d['news']), d['news'])
        # ---- tap targets ----
        d = ask(pg, 'when does Duke play next'); check('the "Men\'s instead" chip is at least 44 px tall', d['chipH'] and min(d['chipH']) >= 44, d['chipH'])
        ctx.close()
        # ---- the legacy design, light: nothing cut, both tiles above the tab bar ----
        ctx, pg = open_search(b, 'light', False)
        d = ask(pg, 'Carolina'); check('legacy design, "Carolina": no school name cut short, buttons 44 px', len(d['which']) == 6 and not any(r['cut'] for r in d['which']) and all(h >= 44 for r in d['which'] for h in r['btn']), d['which'])
        d = ask(pg, 'South Carolina'); check('legacy design, "South Carolina": both tiles above the tab bar', pair(d, '2579') and all(t['bottom'] <= d['floor'] for t in d['tiles']), d['tiles'])
        ctx.close(); b.close()
    n = sum(1 for r in R if r[1]); print(f'\n{n} of {len(R)} passed'); print('errs', E)
    return 0 if n == len(R) and not E else 1
if __name__ == '__main__': sys.exit(main())
