"""Flow test for the new app shell (app/index.html) in headless Chrome, on RV fixtures (?fx=1).

  python3 tools/test_app.py [-v]

Serves a temp folder holding a link named rivl to this repo on RV_PORT (default 8894), so the app runs at
/rivl/app/ exactly as on the site. Checks:
  - every route opened as a deep link: the right section is shown, the right tab is lit, nothing else is visible
  - zero console errors, zero page errors, zero failed requests, no network outside the local server
  - no horizontal overflow at 360, 390 and 430 px wide
  - rapid taps between tabs end on the last tab tapped, with one section visible
  - Back from a child page returns to the tab root at the same scroll position
  - the in-app Back on a deep link goes to the tab root
  - tab roots stay alive (same DOM node) and each tab returns to where it was left
  - tapping the active tab scrolls to the top and fires rivl:retap; at a child page it goes to the tab root
  - the same flows with reduced motion (no view transitions)
Exit code 1 on any failure."""
import base64, functools, http.server, os, re, sys, tempfile, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('RV_PORT', '8894'))
VERBOSE = '-v' in sys.argv
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=')

ROUTES = [
    # hash, expected screen name, expected tab, is a tab root
    ('', 'today', 'today', True),
    ('#today', 'today', 'today', True),
    ('#home', 'today', 'today', True),
    ('#scores', 'today', 'today', True),
    ('#nba', 'today', 'today', True),
    ('#ncaaw', 'today', 'today', True),
    ('#stats', 'stats', 'stats', True),
    ('#stats/wnba', 'stats', 'stats', True),
    ('#standings', 'stats', 'stats', True),
    ('#record', 'stats', 'stats', True),
    ('#today/unrivaled', 'today', 'today', True),
    ('#stats/unrivaled', 'stats', 'stats', True),
    ('#stats/nba/reb', 'stats', 'stats', True),
    ('#stats/unrivaled/ast', 'stats', 'stats', True),
    ('#news', 'news', 'news', True),
    ('#news/injuries', 'news', 'news', True),
    ('#news/latest', 'news', 'news', True),
    ('#news/recruiting', 'news', 'news', True),
    ('#article/nba/12345', 'article', 'news', False),
    ('#article/nba/990101', 'article', 'news', False),
    ('#article/nba/50446131', 'article', 'news', False),
    ('#watch', 'watch', 'watch', True),
    ('#search', 'search', 'search', True),
    ('#game/nba/401910201', 'game', 'today', False),
    ('#game/nba/401909952/p/3945274', 'game', 'today', False),
    ('#game/nba/401910203/box', 'game', 'today', False),
    ('#game/nba/401910201/shots', 'game', 'today', False),
    ('#game/nba/401909952/plays', 'game', 'today', False),
    ('#game/nba/401909952/stats', 'game', 'today', False),
    ('#game/nba/401909952/meetings', 'game', 'today', False),
    ('#game/nba/401910203/meetings', 'game', 'today', False),
    ('#today/nba', 'today', 'today', True),
    ('#team/nba/13', 'team', 'today', False),
    ('#team/ncaaw/2579/roster', 'team', 'today', False),
    ('#player/nba/3945274', 'player', 'today', False),
    ('#player/ncaaw/5315599/gamelog', 'player', 'today', False),
    ('#team/nba/13/games', 'team', 'today', False),
    ('#team/nba/13/standings', 'team', 'today', False),
    ('#team/nba/13/stats', 'team', 'today', False),
    ('#team/ncaam/2385', 'team', 'today', False),
    ('#player/nba/4278104', 'player', 'today', False),
    ('#player/nba/3934672/career', 'player', 'today', False),
    ('#player/nba/3945274/stats', 'player', 'today', False),
    ('#player/nba/3945274/videos', 'player', 'today', False),
    ('#recruit/girls/2028/sydney-douglas', 'recruit', 'today', False),
    ('#recruit/girls/2027/jezelle-gg-banks', 'recruit', 'today', False),
    ('#unr/player/osz1lblmgodi', 'unrivaled', 'today', False),
    ('#unr', 'unrivaled', 'today', False),
    ('#unr/club/breeze', 'unrivaled', 'today', False),
    ('#settings', 'settings', 'today', False),
    ('#settings/follows', 'settings', 'today', False),
    ('#no/such/route', 'today', 'today', True),
]
WIDTHS = [360, 390, 430]

fails = []


def check(cond, msg):
    if not cond:
        fails.append(msg)
        print('FAIL ' + msg)
    elif VERBOSE:
        print('ok   ' + msg)
    return cond


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    d = tempfile.mkdtemp(prefix='rvapp-')
    os.symlink(ROOT, os.path.join(d, 'rivl'))
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Quiet, directory=d))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


BASE = 'http://127.0.0.1:%d/rivl/app/index.html?fx=1' % PORT

STATE = """() => {
  const vis = [...document.querySelectorAll('#main > section')].filter(s => !s.hidden);
  const cur = [...document.querySelectorAll('#tabbar [aria-current=page]')].map(a => a.dataset.tab);
  return {
    hash: location.hash, page: document.documentElement.dataset.page, ready: document.documentElement.dataset.ready,
    visible: vis.map(s => s.dataset.tab || 'child'), current: cur, y: Math.round(scrollY),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    nav: document.documentElement.dataset.nav || null,
  };
}"""


def new_page(ctx, log):
    page = ctx.new_page()
    page.on('console', lambda m: log.append('console %s: %s' % (m.type, m.text)) if m.type == 'error' else None)
    page.on('pageerror', lambda e: log.append('pageerror: %s' % e))
    page.on('requestfailed', lambda r: log.append('requestfailed: %s %s' % (r.url, r.failure)))

    def external(route):
        req = route.request
        if req.resource_type == 'image':
            return route.fulfill(status=200, content_type='image/png', body=PNG, headers={'access-control-allow-origin': '*'})   # ESPN sends this (checked Dec 5); logos are read for minor 8
        if req.resource_type == 'media':   # clips in Watch and stories: an empty answer (the player moves on to the next source)
            return route.fulfill(status=200, content_type='video/mp4', body=b'')
        log.append('external request in fixture mode: ' + req.url)
        return route.abort()
    page.route(lambda url: not url.startswith('http://127.0.0.1:%d/' % PORT) and not url.startswith('data:'), external)
    return page


def settle(page):
    page.wait_for_function("document.documentElement.dataset.ready === '1' && !document.documentElement.dataset.nav", timeout=15000)
    page.wait_for_timeout(120)


def state(page):
    return page.evaluate(STATE)


def errors_clear(log, where):
    check(not log, '%s: no console or page errors%s' % (where, (': ' + ' | '.join(log[:5])) if log else ''))
    del log[:]


def deep_links(browser, motion):
    for w in WIDTHS:
        ctx = browser.new_context(viewport={'width': w, 'height': 760}, reduced_motion=motion)
        log = []
        page = new_page(ctx, log)
        for h, name, tab, root in ROUTES:
            page.goto('about:blank')
            page.goto(BASE + h)
            settle(page)
            s = state(page)
            where = '[%s %d] %s' % (motion, w, h or '(none)')
            check(s['page'] == name, '%s: screen is %s (got %s)' % (where, name, s['page']))
            check(s['visible'] == ([tab] if root else ['child']), '%s: one section visible (%s)' % (where, s['visible']))
            check(s['current'] == [tab], '%s: tab %s lit (got %s)' % (where, tab, s['current']))
            check(s['overflow'] <= 0, '%s: no horizontal overflow (%d px)' % (where, s['overflow']))
            errors_clear(log, where)
        ctx.close()


def flows(browser, motion):
    tag = '[%s]' % motion
    ctx = browser.new_context(viewport={'width': 390, 'height': 420}, reduced_motion=motion)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today')
    settle(page)
    page.wait_for_selector('[data-tab=today] [data-game]')

    # tab roots are kept alive: mark the Today root and its content
    page.evaluate("document.querySelector('[data-tab=today]').__mark = 1; document.querySelector('[data-tab=today] h1').__mark = 2")

    # rapid taps between tabs, no waiting
    seq = ['stats', 'watch', 'search', 'today', 'search', 'stats', 'today', 'watch', 'stats', 'search', 'today', 'watch', 'search', 'stats']
    for t in seq:
        page.click('#tabbar [data-tab=%s]' % t, no_wait_after=True)
    settle(page)
    page.wait_for_timeout(400)
    s = state(page)
    check(s['hash'] == '#' + seq[-1], '%s rapid taps end on the last tab (%s)' % (tag, s['hash']))
    check(s['visible'] == [seq[-1]] and s['current'] == [seq[-1]], '%s rapid taps: one section visible and lit (%s %s)' % (tag, s['visible'], s['current']))
    errors_clear(log, tag + ' rapid taps')

    # the Today root is the same node, content kept
    page.click('#tabbar [data-tab=today]')
    settle(page)
    kept = page.evaluate("document.querySelector('[data-tab=today]').__mark === 1 && document.querySelector('[data-tab=today] h1').__mark === 2")
    check(kept, tag + ' the Today root and its content stay alive across tab switches')

    # Back from a child returns to the scroll position
    page.evaluate("scrollTo(0, 260)")
    page.wait_for_timeout(100)
    y0 = page.evaluate('Math.round(scrollY)')
    check(y0 > 0, '%s Today scrolls at this height (y=%d)' % (tag, y0))
    # on screen means below the pinned top bar and day row too (a link under them would make the click scroll first)
    link = page.evaluate("(() => { const bar = document.querySelector('[data-tab=today] .games-top'); const top = bar ? bar.getBoundingClientRect().bottom : 0; const a = [...document.querySelectorAll('[data-tab=today] [data-game]')].find(a => { const r = a.getBoundingClientRect(); return r.top > top && r.bottom < innerHeight && r.left >= 0 && r.right <= innerWidth; }); if (a) a.dataset.pick = '1'; return a ? a.getAttribute('href') : null; })()")
    check(link is not None, tag + ' a game link is on screen')
    if link:
        page.click('[data-tab=today] [data-pick]')
        settle(page)
        s = state(page)
        check(s['hash'] == link and s['visible'] == ['child'], '%s game opens in the child slot (%s)' % (tag, s))
        check(s['y'] == 0, '%s a new page starts at the top (y=%d)' % (tag, s['y']))
        check(s['current'] == ['today'], '%s the game keeps Today lit' % tag)
        page.go_back()
        settle(page)
        s = state(page)
        check(s['visible'] == ['today'], '%s Back returns to Today' % tag)
        check(abs(s['y'] - y0) <= 2, '%s Back restores the scroll (%d vs %d)' % (tag, s['y'], y0))

        # forward again, then the in-app Back button
        page.go_forward()
        settle(page)
        check(state(page)['hash'] == link, tag + ' Forward returns to the game')
        page.click('[data-child] .back:visible')
        settle(page)
        s = state(page)
        check(s['visible'] == ['today'] and abs(s['y'] - y0) <= 2, '%s in-app Back returns to Today at its place (%s)' % (tag, s))

        # each tab returns to where it was left
        page.click('[data-tab=today] [data-game][href="%s"] >> nth=0' % link)
        settle(page)
        page.click('#tabbar [data-tab=stats]')
        settle(page)
        check(state(page)['visible'] == ['stats'], tag + ' Stats shown')
        page.click('#tabbar [data-tab=today]')
        settle(page)
        s = state(page)
        check(s['hash'] == link and s['visible'] == ['child'], '%s Today returns to the game it was left on (%s)' % (tag, s['hash']))
        check(s['current'] == ['today'], tag + ' still lit as Today')

        # tapping the active tab at a child page goes to the tab root
        page.click('#tabbar [data-tab=today]')
        settle(page)
        check(state(page)['visible'] == ['today'], tag + ' retap at a child page goes to the tab root')

    # retap at the root: top and rivl:retap
    page.evaluate("window.__retap = 0; document.addEventListener('rivl:retap', () => window.__retap++); scrollTo(0, 200)")
    page.wait_for_timeout(100)
    page.click('#tabbar [data-tab=today]')
    page.wait_for_function('scrollY === 0', timeout=3000)
    check(page.evaluate('window.__retap') == 1, tag + ' retap fires rivl:retap once')

    # deep link straight into a child, in-app Back goes to the tab root (not out of the app)
    page.goto('about:blank')
    page.goto(BASE + '#team/nba/13')
    settle(page)
    page.click('[data-child] .back:visible')
    settle(page)
    s = state(page)
    check(s['visible'] == ['today'] and s['hash'] == '#today', '%s Back on a deep link goes to the tab root (%s)' % (tag, s))

    # section change inside a page keeps the page
    page.goto(BASE + '#team/nba/13')
    settle(page)
    page.evaluate("document.querySelector('[data-child] h1').__mark = 3")
    page.evaluate("location.hash = '#team/nba/13/roster'")
    settle(page)
    check(page.evaluate("document.querySelector('[data-child] h1').__mark === 3"), tag + ' a section change patches the same page')

    # rapid child navigations and Backs
    for h in ['#game/nba/401910201', '#team/nba/13', '#player/nba/3945274', '#stats', '#game/nba/401909952']:
        page.evaluate("location.hash = %r" % h)
    for _ in range(3):
        page.go_back(wait_until='commit')
    settle(page)
    page.wait_for_timeout(300)
    s = state(page)
    check(len(s['visible']) == 1, '%s rapid navigation and Back leave one section visible (%s)' % (tag, s))
    check(s['overflow'] <= 0, tag + ' no overflow after rapid navigation')
    errors_clear(log, tag + ' flows')
    ctx.close()


def stats_search_settings(browser, motion):
    """Stats (pills, See all, category tabs, standings views and names that never run into the numbers), Search (the
    field clears when leaving for another tab; Back from a result keeps the results) and Settings (theme choice)."""
    tag = '[%s]' % motion
    ctx = browser.new_context(viewport={'width': 360, 'height': 700}, reduced_motion=motion)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#stats')
    settle(page)
    page.wait_for_selector('[data-tab=stats] .tp')
    check(page.evaluate("document.querySelectorAll('[data-tab=stats] .tp-s').length") >= 4, tag + ' Stats All shows a Top players card per league')
    page.click('[data-tab=stats] .pill:has-text("NBA")')
    settle(page)
    check(state(page)['hash'] == '#stats/nba', '%s the NBA pill opens #stats/nba (%s)' % (tag, state(page)['hash']))
    page.wait_for_selector('[data-tab=stats] .sr')
    page.click('[data-tab=stats] .card-ha >> nth=0')
    settle(page)
    check(state(page)['hash'] == '#stats/nba/pts', '%s a category card opens its full list (%s)' % (tag, state(page)['hash']))
    page.click('[data-tab=stats] [role=tab]:has-text("Rebounds")')
    settle(page)
    page.wait_for_timeout(300)
    check(state(page)['hash'] == '#stats/nba/reb', '%s the category tabs switch the list (%s)' % (tag, state(page)['hash']))
    check(page.evaluate("document.querySelectorAll('[data-tab=stats] .sr--list').length") >= 10, tag + ' the full list shows every qualified player')
    page.click('[data-tab=stats] .tab:has-text("Standings")')
    settle(page)
    page.wait_for_selector('[data-tab=stats] .st')
    for view in ['Short', 'Full', 'Form']:
        page.click('[data-tab=stats] .seg-i:has-text("%s")' % view)
        page.wait_for_timeout(200)
        bad = page.evaluate("""[...document.querySelectorAll('[data-tab=stats] .st tbody tr')].filter(tr => {
            const n = tr.querySelector('.st-name'), c = tr.querySelector('td.st-n, td.st-form .form'); if (!n || !c) return false;
            return n.getBoundingClientRect().right > c.getBoundingClientRect().left - 4; }).length""")
        check(bad == 0, '%s %s standings: no team name runs into the numbers at 360 (%d rows)' % (tag, view, bad))
    errors_clear(log, tag + ' stats')

    page.click('#tabbar [data-tab=search]')
    settle(page)
    page.fill('[data-tab=search] .sf-in', 'luka doncic')
    page.wait_for_selector('[data-tab=search] .sg a.sr')
    page.click('[data-tab=search] .sg a.sr >> nth=0')
    settle(page)
    check(state(page)['visible'] == ['child'], tag + ' a search result opens its page')
    page.go_back()
    settle(page)
    kept = page.evaluate("document.querySelector('[data-tab=search] .sf-in').value === 'luka doncic' && !!document.querySelector('[data-tab=search] .sg a.sr')")
    check(kept, tag + ' Back from a result keeps the query and the results')
    page.click('#tabbar [data-tab=stats]')
    settle(page)
    page.click('#tabbar [data-tab=search]')
    settle(page)
    cleared = page.evaluate("document.querySelector('[data-tab=search] .sf-in').value === '' && !document.querySelector('[data-tab=search] .sg')")
    check(cleared, tag + ' leaving Search for another tab clears the field')
    errors_clear(log, tag + ' search')

    page.goto(BASE + '#settings')
    settle(page)
    page.wait_for_selector('[data-child] .set')
    page.click('[data-child] .ck:has-text("Dark")')
    page.wait_for_timeout(200)
    check(page.evaluate("document.documentElement.dataset.theme") == 'dark', tag + ' Settings: Dark turns the app dark')
    page.click('[data-child] .ck:has-text("Light")')
    page.click('[data-child] .seg-i:has-text("B")')
    page.wait_for_timeout(200)
    check(page.evaluate("document.documentElement.classList.contains('hdr-b')"), tag + ' Settings: header option B applies')
    page.click('[data-child] .seg-i:has-text("A")')
    errors_clear(log, tag + ' settings')


def profiles(browser, motion):
    """Team, player, recruit and Unrivaled pages: header, tabs, Follow, faces without photos."""
    tag = '[%s profiles]' % motion
    ctx = browser.new_context(viewport={'width': 390, 'height': 760}, reduced_motion=motion)
    log = []
    page = new_page(ctx, log)

    # team page: header with name and record line, five text tabs, the overview cards
    page.goto(BASE + '#team/nba/13')
    settle(page)
    page.wait_for_selector('[data-child] .band-name')
    tabs = page.evaluate("[...document.querySelectorAll('[data-child] .band .tab')].map(t => t.textContent.trim())")
    check(tabs == ['Overview', 'Games', 'Standings', 'Roster', 'Stats'], '%s team tabs (%s)' % (tag, tabs))
    check('17-5' in page.inner_text('[data-child] .band-sub'), tag + ' team line carries the record')
    titles = page.evaluate("[...document.querySelectorAll('[data-child] .card-t')].map(t => t.textContent.trim())")
    for want in ['Team form', 'Top players', 'Injuries']:
        check(want in titles, '%s team overview has %s (%s)' % (tag, want, titles))
    check(any(t.startswith('Live now') or t.startswith('Next game') for t in titles), tag + ' team overview has the next or live game')

    # Follow: FotMob's pill, Follow then Following, kept in storage
    fb = '[data-child] .band-ab .fb'
    first = page.inner_text(fb).strip()
    page.click(fb)
    page.wait_for_timeout(150)
    second = page.inner_text(fb).strip()
    check({first, second} == {'Follow', 'Following'}, '%s Follow toggles (%s then %s)' % (tag, first, second))
    check(page.get_attribute(fb, 'aria-pressed') == ('true' if second == 'Following' else 'false'), tag + ' Follow aria-pressed matches')
    page.click(fb)
    page.wait_for_timeout(150)
    check(page.inner_text(fb).strip() == first, tag + ' Follow toggles back')

    # a tab tap changes the section in place (same header node, address updated, no new history entry)
    page.evaluate("document.querySelector('[data-child] .band-name').__mark = 7; window.__len = history.length")
    page.click('[data-child] .band .tab:has-text(\"Roster\")')
    settle(page)
    check(page.evaluate("location.hash") == '#team/nba/13/roster', tag + ' Roster tab sets the address')
    check(page.evaluate("document.querySelector('[data-child] .band-name').__mark === 7"), tag + ' tab change keeps the header')
    check(page.evaluate("history.length === window.__len"), tag + ' tab change adds no history entry')
    groups = page.evaluate("[...document.querySelectorAll('[data-child] .card-t')].map(t => t.textContent.trim())")
    check('Guards' in groups and 'Centers' in groups, '%s roster grouped by position (%s)' % (tag, groups))
    check(page.locator('[data-child] .sq').count() == 17, tag + ' long roster: every player listed')

    # standings tab highlights the team; games tab lists results and upcoming games
    page.click('[data-child] .band .tab:has-text(\"Standings\")')
    settle(page)
    page.wait_for_selector('[data-child] .st tr.is-hi')
    check('Lakers' in page.inner_text('[data-child] .st tr.is-hi'), tag + ' standings highlight the team')
    page.click('[data-child] .band .tab:has-text(\"Games\")')
    settle(page)
    t = page.evaluate("[...document.querySelectorAll('[data-child] .card-t')].map(t => t.textContent.trim())")
    check('Results' in t and 'Upcoming games' in t, '%s team games cards (%s)' % (tag, t))

    # a team with no logo, no colour and no photos: no broken image anywhere
    page.goto(BASE + '#team/ncaam/2385/roster')
    settle(page)
    page.wait_for_timeout(300)
    broken = page.evaluate("[...document.querySelectorAll('[data-child] img')].filter(i => !i.hidden && i.complete && i.naturalWidth === 0).length")
    check(broken == 0, '%s no broken images on a team with no art (%d)' % (tag, broken))
    ini = page.evaluate("[...document.querySelectorAll('[data-child] .face-ini')].map(e => e.textContent).slice(0, 3)")
    check(len(ini) > 0 and all(2 <= len(x) <= 3 for x in ini), '%s faces without photos show initials (%s)' % (tag, ini))

    # player page: tabs, facts grid with age and birth date, season card, last games
    page.goto(BASE + '#player/nba/3945274')
    settle(page)
    page.wait_for_selector('[data-child] .facts')
    tabs = page.evaluate("[...document.querySelectorAll('[data-child] .band .tab')].map(t => t.textContent.trim())")
    check(tabs == ['Profile', 'Games', 'Stats', 'Career', 'Videos'], '%s player tabs with Videos (%s)' % (tag, tabs))
    facts = page.inner_text('[data-child] .facts')
    check('27 years' in facts and '1999' in facts, '%s age with birth date (%s)' % (tag, facts.replace(chr(10), ' ')))
    check(page.locator('[data-child] .sc').count() >= 1, tag + ' season card')
    check(page.locator('[data-child] .gl tbody tr').count() == 5, tag + ' last 5 games')

    # B2: the sticky Game column and the Top players text stay under the bottom bar while they scroll past it
    for h, sel in [('#player/nba/3945274', '[data-child] .gl'), ('#team/ncaam/150', '[data-child] .tp-b')]:
        page.goto(BASE + h)
        settle(page)
        page.evaluate("(s) => { const el = document.querySelector(s); const bar = document.getElementById('tabbar').getBoundingClientRect(); window.scrollBy(0, el.getBoundingClientRect().top - bar.top + 30); }", sel)
        page.wait_for_timeout(150)
        hit = page.evaluate("() => { const b = document.getElementById('tabbar').getBoundingClientRect(); if (b.height === 0) return true; return [20, 60, b.width / 2].every(x => { const e = document.elementFromPoint(x, b.top + b.height / 2); return !!(e && e.closest('#tabbar')); }); }")
        check(hit, '%s %s: nothing paints over the bottom bar' % (tag, h))

    # a player with no clips has no Videos tab; an injured player shows the injury card
    page.goto(BASE + '#player/nba/3934672')
    settle(page)
    tabs = page.evaluate("[...document.querySelectorAll('[data-child] .band .tab')].map(t => t.textContent.trim())")
    check('Videos' not in tabs, '%s no Videos tab without clips (%s)' % (tag, tabs))
    page.goto(BASE + '#player/nba/4278104')
    settle(page)
    t = page.evaluate("[...document.querySelectorAll('[data-child] .card-t')].map(t => t.textContent.trim())")
    check('Injury' in t, '%s injured player shows the injury card (%s)' % (tag, t))

    # women's college player with no photo: initials in the header, never an image
    page.goto(BASE + '#player/ncaaw/5315599')
    settle(page)
    check(page.inner_text('[data-child] .band-av .face-ini').strip() == 'KP', tag + ' no photo: initials in the header')
    check(page.locator('[data-child] .band-av img').count() == 0, tag + ' no photo: no image element')
    check('Women' in page.inner_text('[data-child] .band-chip'), tag + " women's college team named with Women")

    # recruit: commitment with the school, Rankings tab
    page.goto(BASE + '#recruit/girls/2027/jezelle-gg-banks')
    settle(page)
    check('South Carolina' in page.inner_text('[data-child] .cm'), tag + ' recruit commitment card names the school')
    check('Class of 2027' in page.inner_text('[data-child] .band-chip'), tag + ' recruit chip carries the class')
    page.click('[data-child] .band .tab:has-text(\"Rankings\")')
    settle(page)
    check(page.locator('[data-child] .row-me').count() == 1, tag + ' recruit Rankings marks the recruit on the board')

    # Unrivaled club reuses the team page
    page.goto(BASE + '#unr/club/breeze')
    settle(page)
    check(page.inner_text('[data-child] .band-name').strip() == 'Breeze', tag + ' Unrivaled club uses the team header')
    page.click('[data-child] .band .tab:has-text(\"Roster\")')
    settle(page)
    check(page.locator('[data-child] .sq').count() > 0, tag + ' Unrivaled roster tab (local state)')

    # no betting words, no em dashes on any of these pages
    for h in ['#team/nba/13', '#player/nba/3945274', '#recruit/girls/2028/sydney-douglas', '#unr/club/breeze']:
        page.goto(BASE + h)
        settle(page)
        txt = page.inner_text('[data-child]')
        check('\u2014' not in txt, '%s %s: no em dash' % (tag, h))
        check(not re.search(r'\b(spread|odds|over/under|moneyline)\b', txt, re.I), '%s %s: no betting words' % (tag, h))
    errors_clear(log, tag)

def news_watch(browser, motion):
    """News sections, the For you filter sheet, the article reader (full story and the Read on ESPN fallback), the
    Watch pager (swipe to the next clip) and the story viewer (next, previous, close)."""
    tag = '[%s news/watch]' % motion
    ctx = browser.new_context(viewport={'width': 390, 'height': 760}, reduced_motion=motion)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#news')
    settle(page)
    page.wait_for_selector('[data-tab=news] .na-hero')
    check(page.locator('[data-tab=news] .tab[aria-selected=true]').inner_text() == 'For you', tag + ' For you is the first section')
    check(page.locator('[data-tab=news] .st-t').first.inner_text() == 'Trending', tag + ' For you opens with Trending')
    page.click('[data-tab=news] .tab >> text=Latest')
    settle(page)
    check(state(page)['hash'] == '#news/latest', tag + ' Latest has its own address')
    n_all = page.locator('[data-tab=news] .na-row').count()
    page.click('[data-tab=news] .pills .pill >> text=WNBA')
    page.wait_for_timeout(200)
    n_w = page.locator('[data-tab=news] .na-row, [data-tab=news] .na-hero').count()
    check(0 < n_w < n_all, '%s the WNBA pill narrows Latest (%d of %d)' % (tag, n_w, n_all))
    page.click('[data-tab=news] .pills .pill >> text=All')
    page.click('[data-tab=news] .tab >> text=Injuries')
    settle(page)
    check(page.locator('[data-tab=news] .ir').count() > 0, tag + ' Injuries shows report rows')
    page.click('[data-tab=news] .tab >> text=Recruiting')
    settle(page)
    check(page.locator('[data-tab=news] .tr').count() > 0, tag + ' Recruiting shows commitment cards')
    page.click('[data-tab=news] .tab >> text=For you')
    settle(page)
    page.click('[data-tab=news] [aria-label="Filter For you"]')
    page.wait_for_selector('.ov .sheet')
    rows = page.locator('.ov .chk').count()
    check(rows > 0, '%s the filter sheet lists the follows (%d)' % (tag, rows))
    page.locator('.ov .chk').first.click()
    check(page.locator('.ov .chk').first.get_attribute('aria-checked') == 'false', tag + ' a follow switches off in the filter')
    page.locator('.ov .chk').first.click()
    page.keyboard.press('Escape')
    page.wait_for_selector('.ov', state='detached')
    errors_clear(log, tag + ' news')

    # the reader: full story from the content answer, game card, Categories, Related news
    page.click('[data-tab=news] .na-hero')
    settle(page)
    page.wait_for_selector('[data-child] .art-p >> nth=2')
    check(state(page)['current'] == ['news'], tag + ' an article keeps News lit')
    check(page.locator('[data-child] .ge').count() == 1, tag + ' the recap shows its game card')
    check(page.locator('[data-child] .cat').count() >= 3, tag + ' Categories rows')
    check(page.locator('[data-child] .rel .na-row').count() >= 1, tag + ' Related news')
    page.click('[data-child] .art-nav [aria-label=Back]')
    settle(page)
    check(state(page)['visible'] == ['news'], tag + ' Back returns to News')
    page.goto(BASE + '#article/nba/50446131')
    settle(page)
    page.wait_for_selector('[data-child] .art-more')
    check('espn.com' in (page.get_attribute('[data-child] .art-more', 'href') or ''), tag + ' no story text: the description and Read on ESPN')
    errors_clear(log, tag + ' article')

    # Watch: one clip a screen, a swipe moves the player to the next clip
    page.goto(BASE + '#watch')
    settle(page)
    page.wait_for_selector('[data-tab=watch] .wv-slot video')
    first = page.evaluate("document.querySelector('[data-tab=watch] video').closest('.wv').dataset.i")
    page.evaluate("(() => { const p = document.querySelector('[data-tab=watch] .wp'); p.scrollTop = p.clientHeight; })()")
    page.wait_for_function("(() => { const v = document.querySelector('[data-tab=watch] .wv.is-on video'); return v && v.closest('.wv').dataset.i === '1'; })()", timeout=4000)
    check(first == '0', tag + ' Watch starts on the first clip and moves to the next one on a swipe')
    ov = page.evaluate("document.documentElement.scrollWidth - innerWidth")
    check(ov <= 0, tag + ' Watch has no sideways scroll')
    page.click('#tabbar [data-tab=news]')
    settle(page)
    check(page.evaluate("[...document.querySelectorAll('video')].every(v => v.paused)"), tag + ' leaving Watch pauses the clip')

    # the story viewer, as Games opens it
    page.evaluate("""(async () => { const w = await import('./screens/watch.js'); const m = await import('./models/watch.js');
      const c = m.storyCircles(await RV.stories(), { watch: await RV.watch({ feed: 'top' }) }); window.__sv = w.openStory(c.circles, 0, {}); })()""")
    page.wait_for_selector('.ly .sv')
    bars = page.locator('.ly .sv-bar').count()
    page.click('.ly .sv-next')
    check(page.locator('.ly .sv-bar.is-done').count() == 1 or bars == 1, tag + ' a tap on the right moves to the next clip')
    page.click('.ly .sv-prev')
    check(page.locator('.ly .sv-bar.is-done').count() == 0, tag + ' a tap on the left goes back')
    page.keyboard.press('Escape')
    page.wait_for_selector('.ly', state='detached')
    check(not page.evaluate("document.documentElement.classList.contains('ly-on')"), tag + ' the story viewer closes')
    errors_clear(log, tag + ' watch')
    ctx.close()

TEXT_RULES = r"""(() => {
  const out = { small: [], dash: false, betting: [] };
  const root = document.querySelector('main');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode; const el = n.parentElement; const t = n.textContent.trim();
    if (!t || !el || el.closest('[hidden], .vh, svg')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (parseFloat(getComputedStyle(el).fontSize) < 11) out.small.push(t.slice(0, 20));
    if (t.includes('\u2014')) out.dash = true;
    if (/\b(spread|over\/under|moneyline|odds|o\/u)\b/i.test(t)) out.betting.push(t.slice(0, 40));
  }
  return out;
})()"""

# states the fixtures do not have, made from fixture answers in the page: overtime, postponed, no win chance
INJECT = """(() => {
  const G = window.RVFIX.vm.game; const c = (x) => JSON.parse(JSON.stringify(x));
  const ot = c(G['nba/401909952']); ot.id = ot.header.id = 'ot1'; ot.header.statusText = 'Final/OT';
  ot.lineScore.periods.push('OT'); ot.lineScore.away.push(9); ot.lineScore.home.push(7); G['nba/ot1'] = ot;
  const pp = c(G['nba/401910203']); pp.id = pp.header.id = 'pp1'; pp.header.status = 'postponed'; pp.header.statusText = 'Postponed'; pp.header.winChance = null; pp.winChance = null; G['nba/pp1'] = pp;
  const nw = c(G['nba/401910203']); nw.id = nw.header.id = 'nw1'; nw.header.winChance = null; nw.winChance = null; nw.winChanceReasons = []; G['nba/nw1'] = nw;
})()"""


def go(page, h):
    page.evaluate('location.hash = %r' % h)
    settle(page)
    page.wait_for_timeout(250)


WC_CARD = """(() => { const c = document.querySelector('[data-child] .wc'); if (!c) return null;
  const sides = [...c.querySelectorAll('.wc-side')].map(e => ({ pct: e.querySelector('.wc-pct').textContent.trim(), logo: (e.querySelector('img') || {}).getAttribute ? e.querySelector('img').getAttribute('src') : null, fav: e.classList.contains('is-fav') }));
  const fill = el => getComputedStyle(el).fill; const ra = c.querySelector('.wc-a'), rh = c.querySelector('.wc-h');
  return { sides, a: { w: ra.getAttribute('width'), x: ra.getAttribute('x'), fill: fill(ra) }, h: { w: rh.getAttribute('width'), x: rh.getAttribute('x'), fill: fill(rh) },
    reasons: [...c.querySelectorAll('.wc-why li')].map(li => ({ team: (li.querySelector('.wc-rt') || {}).textContent || null, text: li.textContent.trim(), against: li.classList.contains('is-against'),
      logo: li.querySelector('img') ? li.querySelector('img').getAttribute('src') : null })) }; })()"""


def hue(css):
    m = re.match(r'rgba?\((\d+), (\d+), (\d+)', css or '')
    if not m:
        return None
    r, g, b = [int(v) / 255 for v in m.groups()]
    mx, mn = max(r, g, b), min(r, g, b)
    if mx == mn:
        return None
    d = mx - mn
    h = (g - b) / d % 6 if mx == r else (b - r) / d + 2 if mx == g else (r - g) / d + 4
    return h * 60


def chance_card(page, t, away, home, away_abbr, home_abbr):
    """Who will win: each percent sits by its own team's logo (away left), the bar's away part is on the left and as wide as
    the away percent, and every reason is led by the team it favours, the favourite's first."""
    c = page.evaluate(WC_CARD)
    if not check(c is not None, t + ' Who will win card is drawn'):
        return None
    a, h = c['sides']
    check(away_abbr in (a['logo'] or '') and home_abbr in (h['logo'] or ''), t + ' chance: away logo left, home logo right (%s, %s)' % (a['logo'], h['logo']))
    check(c['a']['x'] == '0' and c['a']['w'] == a['pct'] and c['h']['x'] == a['pct'] and c['h']['w'] == h['pct'], t + ' chance bar: away part on the left, widths match the percents (%s)' % c)
    check(c['a']['fill'] != c['h']['fill'], t + ' chance bar: two different team colours (%s, %s)' % (c['a']['fill'], c['h']['fill']))
    fav = away if int(a['pct'][:-1]) > int(h['pct'][:-1]) else home if int(h['pct'][:-1]) > int(a['pct'][:-1]) else None
    check(a['fav'] == (fav == away) and h['fav'] == (fav == home), t + ' chance: only the favourite is marked (%s)' % c['sides'])
    rs = c['reasons']
    check(not any(re.search(r'\b(forecasts?|experts?|espn|bpi|projected|line|odds|spread|market)\b', r['text'], re.I) for r in rs), t + ' chance: no reason names an outside source (%s)' % rs)
    if fav and rs:
        check(rs[0]['team'] == fav + ':' and not rs[0]['against'], t + ' chance: the first reason is the favourite\'s, by name (%s)' % rs)
        other = home if fav == away else away
        check(all((r['team'] == other + ':') == r['against'] for r in rs if r['team']), t + ' chance: a reason for the other side is marked and named (%s)' % rs)
        check(sum(1 for r in rs if r['against']) <= 1, t + ' chance: at most one reason against the favourite (%s)' % rs)
        check(all(r['logo'] and ((away_abbr if r['team'] == away + ':' else home_abbr) in r['logo']) for r in rs if r['team']), t + ' chance: each reason carries its own team\'s logo (%s)' % rs)
    return c


def games_screens(browser, motion):
    tag = '[%s games]' % motion
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 390, 'height': 800}, reduced_motion=motion)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        reqs = []
        page.on('request', lambda r: reqs.append(r.url))
        page.goto(BASE + '#today')
        settle(page)
        page.wait_for_selector('[data-tab=today] .mr[data-game]')
        t = '%s [%s]' % (tag, theme)
        # Ray, Dec 5: the win chance shows on the game page only; Games asks nothing per game for it
        per_game = [u for u in reqs if re.search(r'/predictor|/summary\?event=', u)]
        check(not per_game, t + ' Games makes no per-game win chance request (%d: %s)' % (len(per_game), per_game[:2]))
        pct = page.evaluate("[...document.querySelectorAll('[data-tab=today] .mr, [data-tab=today] .lp, [data-tab=today] .sty')].map(e => e.textContent).filter(x => /\\d+%/.test(x)).slice(0, 2)")
        check(not pct, t + ' no percent on any Games row or card (%s)' % pct)
        if page.locator('[data-tab=today] button.sty').count():
            page.click('[data-tab=today] button.sty >> nth=0')
            page.wait_for_timeout(400)
            check(page.evaluate("!!document.querySelector('[aria-modal=true]')"), t + ' a story circle opens the story viewer')
            page.keyboard.press('Escape')
            page.wait_for_timeout(300)
            if page.evaluate("!!document.querySelector('[aria-modal=true]')"):
                page.click('[aria-modal=true] [aria-label=Close]')
                page.wait_for_timeout(300)
            check(not page.evaluate("!!document.querySelector('[aria-modal=true]')"), t + ' the story viewer closes')
        else:
            check(False, t + ' Games shows story circles in the fixtures')
        row = page.evaluate("""(() => { const r = document.querySelector('[data-tab=today] .lc .mr[data-game="401910201"]');
          return r && { first: r.querySelector('.mr-t .mr-n').textContent.trim(), recs: [...r.querySelectorAll('.mr-rec')].map(e => e.textContent.trim()),
            midFirst: r.querySelector('.mr-mid').firstElementChild.className, left: !!r.querySelector('.mr-l') }; })()""")
        check(row is not None, t + ' the live game is on Games')
        if row:
            check(row['first'] == 'Lakers', t + ' away team first in a row (%s)' % row['first'])
            check(row['midFirst'].startswith('mr-st') and not row['left'], t + ' status sits above the score in the centre column, no left column')
        marks = page.evaluate("[...document.querySelectorAll('[data-tab=today] .lc-mark img')].map(i => i.getAttribute('src'))")
        check(marks and all(('/leagues/' in m or 'misc_logos' in m) for m in marks), t + ' league cards use league logos (%s)' % marks[:3])
        tr = page.evaluate(TEXT_RULES)
        check(not tr['small'] and not tr['dash'] and not tr['betting'], t + ' Games: no text under 11 px, no em dash, no betting words (%s)' % tr)
        page.click('[data-tab=today] .hide-p')
        page.wait_for_timeout(150)
        check(page.evaluate("document.querySelectorAll('[data-tab=today] .lc-b').length") == 0, t + ' Hide all closes every league card')
        page.click('[data-tab=today] .hide-p')
        page.wait_for_timeout(150)
        check(page.evaluate("document.querySelectorAll('[data-tab=today] .lc-b').length") > 0, t + ' Show all opens them again')
        page.click('[data-tab=today] .dr [role=tab]:has-text("Yesterday")')
        settle(page)
        page.wait_for_timeout(300)
        check(page.evaluate("document.querySelector('[data-tab=today] .dr [aria-selected=true]').textContent.trim()") == 'Yesterday', t + ' the day row picks Yesterday')
        page.click('[data-tab=today] .dr [role=tab]:has-text("Today")')
        settle(page)
        page.click('[data-tab=today] .pills .pill:has-text("NBA")')
        settle(page)
        check(state(page)['hash'] == '#today/nba', t + ' the NBA pill shows NBA (%s)' % state(page)['hash'])
        go(page, '#today')

        # the game page: same records as Games, tabs, states
        go(page, '#game/nba/401910201')
        recs = page.evaluate("[...document.querySelectorAll('[data-child] .mh-rec')].map(e => e.textContent.trim())")
        check(row is not None and recs == row['recs'], t + ' game header records match Games for the same game (%s vs %s)' % (recs, row and row['recs']))
        names = page.evaluate("[...document.querySelectorAll('[data-child] .mh-name')].map(e => e.textContent.trim())")
        check(names == ['Lakers', 'Hawks'], t + ' game header: away left, home right (%s)' % names)
        check(page.evaluate("!!document.querySelector('[data-child] .wc .wc-why li')"), t + ' live: Who will win with reasons')
        c = chance_card(page, t + ' live', 'Lakers', 'Hawks', '/lal.png', '/atl.png')
        if c and theme == 'light':
            ha, hh = hue(c['a']['fill']), hue(c['h']['fill'])
            check(ha is not None and 240 <= ha <= 300 and hh is not None and (hh >= 330 or hh <= 20), t + ' live: the bar is Lakers purple on the left, Hawks red on the right (%s, %s)' % (c['a']['fill'], c['h']['fill']))
        check(page.evaluate("!!document.querySelector('[data-child] .gf svg path')"), t + ' live: game flow drawn')
        page.click('[data-child] .mh .tab:has-text("Box score")')
        settle(page)
        check(state(page)['hash'] == '#game/nba/401910201/box' and page.evaluate("!!document.querySelector('[data-child] .tb table')"), t + ' Box score tab')
        for sec, sel in [('shots', '.shc circle'), ('plays', '.pl'), ('stats', '.srow'), ('meetings', '.h2-g')]:
            go(page, '#game/nba/401909952/' + sec)
            check(page.evaluate("!!document.querySelector('[data-child] %s')" % sel), '%s final: %s tab draws (%s)' % (t, sec, sel))
            tr = page.evaluate(TEXT_RULES)
            check(not tr['small'] and not tr['dash'] and not tr['betting'], '%s %s: text rules (%s)' % (t, sec, tr))
        go(page, '#game/nba/401910203')
        tabs = page.evaluate("[...document.querySelectorAll('[data-child] .mh .tab')].map(e => e.textContent.trim())")
        check(tabs == ['Preview', 'Head to head'], t + ' pregame tabs (%s)' % tabs)
        check(page.evaluate("!!document.querySelector('[data-child] .mh-time')"), t + ' pregame: tip time in the header')
        names = page.evaluate("[...document.querySelectorAll('[data-child] .mh-name')].map(e => e.textContent.trim())")
        check(names == ['Thunder', 'Mavericks'], t + ' pregame header: away left, home right (%s)' % names)
        c = chance_card(page, t + ' pregame', 'Thunder', 'Mavericks', '/okc.png', '/dal.png')
        if c:
            check(c['sides'][0]['pct'] == '60%' and c['sides'][1]['pct'] == '40%', t + ' pregame: Thunder 60, Mavericks 40 (%s)' % c['sides'])
            check(c['reasons'] == [], t + ' pregame: nothing of RIVL\'s own favours the Thunder, so no reasons rather than the Mavericks\' (%s)' % c['reasons'])
        page.evaluate(INJECT)
        go(page, '#game/nba/ot1')
        st = page.evaluate("document.querySelector('[data-child] .mh-st').textContent.trim()")
        check(st == 'Final/OT', t + ' overtime final status (%s)' % st)
        check(page.evaluate("[...document.querySelectorAll('[data-child] .ls thead th')].some(e => e.textContent.trim() === 'OT')"), t + ' overtime column in scoring by period')
        go(page, '#game/nba/pp1')
        check(page.evaluate("document.querySelector('[data-child] .mh-off').textContent.trim()") == 'Postponed', t + ' postponed header')
        check(not page.evaluate("!!document.querySelector('[data-child] .wc')"), t + ' postponed: no win chance')
        go(page, '#game/nba/nw1')
        check(not page.evaluate("!!document.querySelector('[data-child] .wc')") and page.evaluate("!!document.querySelector('[data-child] .card')"), t + ' no win chance: page draws without the card')
        check(state(page)['overflow'] <= 0, t + ' no sideways scroll')
        errors_clear(log, t)
        ctx.close()


def stats_fixes(browser, motion):
    """Audit round 1, Stats: Form from real results (B5), poll records (B9), conference order (M11), recruits (M13),
    the Unrivaled hub (M9), standings digits and GB (minor 4), no all-caps heads (5), leader photos (M8)."""
    tag = '[%s]' % motion
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 390, 'height': 760}, reduced_motion=motion)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        t = '%s [%s]' % (tag, theme)
        # B5: Form chips are the team's real last results, newest last; a team without results shows none
        page.goto(BASE + '#stats/nba')
        settle(page)
        page.click('[data-tab=stats] [role=tab]:has-text("Standings")')
        settle(page)
        page.click('[data-tab=stats] .seg-i:has-text("Form")')
        page.wait_for_function("document.querySelectorAll('[data-tab=stats] .fc--wait').length === 0", timeout=8000)
        want = page.evaluate("RV.teamForm('nba', '13').then(f => f.results.map(r => r.letter).join(''))")
        got = page.evaluate("""(() => { const a = [...document.querySelectorAll('[data-tab=stats] .st tbody tr')].find(tr => /Lakers/.test(tr.textContent));
          return a ? [...a.querySelectorAll('.fc')].map(c => c.textContent.trim()).join('') : null; })()""")
        check(want and got == want, '%s B5 Lakers form is the schedule\'s last results, newest last (%s vs %s)' % (t, got, want))
        none = page.evaluate("""(() => { const a = [...document.querySelectorAll('[data-tab=stats] .st tbody tr')].find(tr => /76ers/.test(tr.textContent)); return a ? a.querySelectorAll('.fc').length : -1; })()""")
        check(none == 0, '%s B5 a team without saved results shows no chips (%s)' % (t, none))
        head = page.evaluate("(() => { const h = document.querySelector('[data-tab=stats] thead .st-form'); return [h.textContent.trim(), getComputedStyle(h).textTransform]; })()")
        check(head == ['Last 5', 'none'], '%s minor 5: the Form head is not in capitals (%s)' % (t, head))
        # minor 4: digits in full ink, the leader's GB is "-"
        page.click('[data-tab=stats] .seg-i:has-text("Short")')
        settle(page)
        ink = page.evaluate("""(() => { const r = document.querySelector('[data-tab=stats] .st tbody tr'); return [getComputedStyle(r.querySelector('td.st-w')).color, getComputedStyle(r.querySelector('.st-name')).color, r.querySelector('td.st-gb').textContent.trim()]; })()""")
        check(ink[0] == ink[1] and ink[2] == '-', '%s minor 4: standings digits in the name\'s ink, leader GB "-" (%s)' % (t, ink))
        # M11: college tables ranked by conference record, overall beside it
        page.click('[data-tab=stats] .pill:has-text("Men\'s college")')
        settle(page)
        heads = page.evaluate("[...document.querySelector('[data-tab=stats] .st thead tr').querySelectorAll('th')].map(th => th.textContent.trim())")
        check(heads[2:4] == ['Conf', 'Overall'], '%s M11 college Short heads Conf then Overall (%s)' % (t, heads))
        # B9: a poll row's record is the team's current record (the standings', which Games and the team page print)
        page.click('[data-tab=stats] .pill:has-text("Women\'s college")')
        settle(page)
        page.click('[data-tab=stats] .pill:has-text("AP Top 25")')
        settle(page)
        bad = page.evaluate("""(async () => { const st = await RV.standings('ncaaw'); const cur = {}; st.groups.forEach(g => g.rows.forEach(r => { cur[r.team.id] = r.wins + '-' + r.losses; }));
          const out = []; for (const a of document.querySelectorAll('[data-tab=stats] .card .lr')) { const id = (a.getAttribute('href') || '').split('/').pop(); const sub = (a.querySelector('.lr-sub') || {}).textContent || '';
            if (cur[id] && !sub.startsWith(cur[id]) && !(+sub.split('-')[0] + +sub.split('-')[1].split(',')[0] > +cur[id].split('-')[0] + +cur[id].split('-')[1])) out.push(id + ' ' + sub + ' vs ' + cur[id]); } return out; })()""")
        check(not bad, '%s B9 poll records match the current records: %s' % (t, bad[:3]))
        # M13: Recruits shows Boys / Girls and the class, no league pills; each name links to that person
        page.click('[data-tab=stats] [role=tab]:has-text("Recruits")')
        settle(page)
        check(page.locator('[data-tab=stats] .pill:has-text("WNBA")').count() == 0, t + ' M13 no league pills on Recruits')
        rows = page.evaluate("[...document.querySelectorAll('[data-tab=stats] a.sr')].map(a => [a.querySelector('.sr-name').textContent.trim(), a.getAttribute('href')])")
        slug = lambda n: '-'.join(''.join(ch if ch.isalnum() else ' ' for ch in n.lower()).split())
        off = [r for r in rows if not r[1].endswith('/' + slug(r[0]))]
        check(rows and not off, '%s M13 every recruit links by the name shown (%s)' % (t, off[:3]))
        page.click('[data-tab=stats] a.sr >> nth=4')
        settle(page)
        check(rows[4][0] in page.inner_text('[data-child] .band-name'), '%s M13 the fifth recruit opens that person (%s)' % (t, rows[4][0]))
        page.go_back()
        settle(page)
        # M9: the Unrivaled hub
        page.goto(BASE + '#unr')
        settle(page)
        tabs = page.evaluate("[...document.querySelectorAll('[data-child] [role=tab]')].map(x => x.textContent.trim())")
        check(tabs == ['Overview', 'Schedule', 'Table', 'Clubs', 'Players'], '%s M9 hub tabs (%s)' % (t, tabs))
        check(not page.locator('[data-child]:has-text("win chance")').count() and not page.locator('[data-child]:has-text("Ratings")').count(), t + ' M9 no promise of ratings or win chance')
        for name, sel, least in [('Schedule', '[data-child] .mr', 20), ('Clubs', '[data-child] .card .lr', 40), ('Players', '[data-child] a.sr', 40)]:
            page.click('[data-child] [role=tab]:has-text("%s")' % name)
            settle(page)
            n = page.locator(sel).count()
            check(n >= least, '%s M9 %s lists %d (at least %d)' % (t, name, n, least))
        # M8: college leaders in a circle crop; the next card peeks without its photo
        page.goto(BASE + '#stats')
        settle(page)
        page.click('[data-tab=stats] [role=tab]:has-text("Leaders")')
        settle(page)
        page.wait_for_selector('[data-tab=stats] .tp')
        kinds = page.evaluate("[...document.querySelectorAll('[data-tab=stats] .card')].filter(c => c.querySelector('.tp')).map(c => [c.querySelector('.card-t').textContent.trim(), !!c.querySelector('.tp-photo'), !!c.querySelector('.tp-disc')])")
        check(any(k[0] == 'NBA' and k[1] for k in kinds) and all(k[2] and not k[1] for k in kinds if 'college' in k[0]), '%s M8 cut-outs for the NBA, circles for college (%s)' % (t, kinds))
        peek = page.evaluate("(() => { const s = document.querySelector('[data-tab=stats] .tp-s'); const c = s.querySelectorAll('.tp')[1]; return s.getBoundingClientRect().right - c.getBoundingClientRect().left; })()")
        alls = page.evaluate("[...document.querySelectorAll('[data-tab=stats] .tp-all')].map(a => a.getAttribute('href'))")
        check(alls and all(re.match(r'^#stats/(nba|wnba|ncaam|ncaaw|unrivaled)/(pts|reb|ast)$', h) for h in alls), '%s every See all opens its own full list (%s)' % (t, [h for h in alls if not re.match(r'^#stats/\w+/(pts|reb|ast)$', h)][:3]))
        # a season or mode the feed has no list for says so instead of a blank page
        page.goto(BASE + '#stats/nba')
        settle(page)
        page.click('[data-tab=stats] .seg-i:has-text("Totals")')
        settle(page)
        page.select_option('[data-tab=stats] select[aria-label=Season]', index=1)
        page.wait_for_timeout(1200)
        check(page.locator('[data-tab=stats] .card .empty').count() >= 1, t + ' a past season without totals says so')
        page.click('[data-tab=stats] .seg-i:has-text("Per game")')
        page.wait_for_timeout(1200)
        check(page.locator('[data-tab=stats] .card .sr').count() >= 1, t + ' the past season per game lists players')
        page.select_option('[data-tab=stats] select[aria-label=Season]', index=0)
        settle(page)
        check(peek < 70, '%s M8 the second leader card only peeks (%dpx), so no photo sliver' % (t, peek))
        errors_clear(log, t + ' stats fixes')


BUSY_JS = r"""
/* test only: a busy women's college night (40 more games over six conferences, three ranked) on the default fixture */
(function () {
  var T = RVFIX.vm.today.default; var L = T.leagues.find(function (l) { return l.league === 'ncaaw'; }); var g0 = L.games[0];
  var confs = ['2', '23', '4', '45', '1', '7', null]; var names = ['Siena', 'Albany', 'Marist', 'Iona', 'Rider', 'Canisius', 'Niagara', 'Quinnipiac', 'Fairfield', 'Manhattan'];
  for (var i = 0; i < 40; i++) { var g = JSON.parse(JSON.stringify(g0)); g.id = '9900' + i; g.followed = false; g.status = 'pre';
    [g.home, g.away].forEach(function (x, k) { x.id = '77' + i + k; x.followed = false; x.short = names[(i + k * 3) % names.length]; x.name = x.short + ' Saints'; x.displayName = x.short + ' Women'; x.rank = i < 3 && k ? 8 + i : null; x.conferenceId = confs[i % confs.length]; });
    L.games.push(g); }
  T.pills.forEach(function (p) { if (p.key === 'ncaaw' || p.key === 'all') p.gameCount += 40; });
})();
"""


def feeds_fixes(browser, motion):
    """Round 1 audit fixes on Games, Watch, News and Search (M3, M5, M7, M12, minor 7, 9, 11): a busy college night
    grouped Top 25 then conferences, the selected pill in view, no Men/Women inside a gendered card, every followed
    player shown, a past date from the calendar, wide clips letterboxed, a win chance question in plain words."""
    for w, theme in [(360, 'light'), (430, 'dark')]:
        t = '[%s feeds %d %s]' % (motion, w, theme)
        ctx = browser.new_context(viewport={'width': w, 'height': 760}, reduced_motion=motion)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        def busy(route):
            r = route.fetch()
            route.fulfill(response=r, body=r.text() + '\n' + BUSY_JS)
        page.route('**/next/fixtures/today.js', busy)
        page.goto(BASE + '#today/ncaaw')
        settle(page)
        page.wait_for_selector('[data-tab=today] .lc-sec')
        pill = page.evaluate("""(() => { const r = document.querySelector('[data-tab=today] .pills'), on = r.querySelector('[aria-selected=true]');
          const a = on.getBoundingClientRect(), b = r.getBoundingClientRect(); return { inView: a.left >= b.left - 1 && a.right <= b.right + 1, text: on.textContent }; })()""")
        check(pill['inView'], t + ' the selected pill is fully in view (%s)' % pill)
        secs = page.evaluate("[...document.querySelectorAll('[data-tab=today] .lc-sh')].map(b => [b.querySelector('.lc-st').textContent, b.querySelector('.lc-sn').textContent, b.getAttribute('aria-expanded')])")
        check(secs and secs[0][0] == 'Top 25' and secs[0][1] == '3 games', t + ' Top 25 first with its count (%s)' % secs[:2])
        check([x[0] for x in secs][1:3] == ['SEC', 'Big Ten'], t + ' then the big conferences (%s)' % [x[0] for x in secs])
        check(secs[-1][0] == 'Other games', t + ' games with no conference last')
        shut = [x for x in secs if x[2] == 'false']
        check(shut, t + ' small conferences start closed on a busy night')
        if shut:
            n0 = page.locator('[data-tab=today] .lc .mr').count()
            page.click('[data-tab=today] .lc-sh:has-text("%s")' % shut[0][0])
            page.wait_for_timeout(150)
            check(page.locator('[data-tab=today] .lc .mr').count() > n0, t + ' a closed conference opens on a tap')
        recs = page.evaluate("[...document.querySelectorAll('[data-tab=today] section.lc')].map(s => [s.getAttribute('aria-label'), [...s.querySelectorAll('.mr-rec')].some(e => /Women|Men/.test(e.textContent))])")
        check(any(r[0] == "Women's college" and not r[1] for r in recs), t + ' no Men or Women inside the women\'s card (%s)' % recs)
        check(any(r[0] == 'Following' and r[1] for r in recs), t + ' Following keeps Men or Women (%s)' % recs)
        tr = page.evaluate(TEXT_RULES)
        check(not tr['small'] and not tr['dash'], t + ' busy night: no text under 11 px, no em dash (%s)' % tr)
        # M12: every followed player on Games, the ones not playing with a dated last game
        page.click('[data-tab=today] .pills .pill:has-text("All")')
        settle(page)
        pcs = page.evaluate("[...document.querySelectorAll('[data-tab=today] [aria-label=\"My players\"] .pc')].map(a => a.getAttribute('aria-label'))")
        check(len(pcs) == 3, t + ' My players shows every followed player (%s)' % pcs)
        check(any(re.search(r'(Yesterday|[A-Z][a-z]{2} \d+): \d+ PTS', x or '') for x in pcs), t + ' a player not playing today shows a dated last game (%s)' % pcs)
        tiles = page.evaluate("[...document.querySelectorAll('[data-tab=today] .tt-sub')].map(e => e.scrollWidth <= e.clientWidth + 1)")
        check(tiles and all(tiles), t + ' My teams times fit their tiles (minor 7)')
        names = page.evaluate("[...document.querySelectorAll('[data-tab=today] .sty-name')].map(e => e.textContent)")
        check('Duke Men' in names, t + ' a college story circle says Men or Women (%s)' % names)
        # calendar: a past date
        page.evaluate("(() => { const i = document.querySelector('[data-tab=today] .gb-pick'); const d = new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10); i.value = d; i.dispatchEvent(new Event('change', { bubbles: true })); })()")
        settle(page)
        page.wait_for_timeout(300)
        sel = page.evaluate("document.querySelector('[data-tab=today] .dr [aria-selected=true]').textContent.trim()")
        check(sel not in ('Today', 'Yesterday', 'Tomorrow') and page.locator('[data-tab=today] .lc, [data-tab=today] .empty').count() > 0, t + ' the calendar opens a past date (%s)' % sel)
        check(state(page)['overflow'] <= 0, t + ' no sideways scroll on Games')
        errors_clear(log, t + ' games')
        # M5: posters letterboxed, chips name a team
        go(page, '#watch')
        page.wait_for_selector('[data-tab=watch] .wv')
        fit = page.evaluate("[...document.querySelectorAll('[data-tab=watch] .wv-poster')].slice(0, 3).map(i => getComputedStyle(i).objectFit)")
        check(fit and all(f == 'contain' for f in fit), t + ' Watch posters show the whole picture (%s)' % fit)
        check(page.evaluate("[...document.querySelectorAll('[data-tab=watch] video')].every(v => !v.hasAttribute('poster'))"), t + ' no video poster (it would take the cover crop)')
        # M7: a win chance question in plain words
        go(page, '#search')
        page.fill('[data-tab=search] input', 'lakers chances tonight')
        page.wait_for_selector('[data-tab=search] .ac, [data-tab=search] .card', timeout=8000)
        page.wait_for_timeout(1200)
        txt = page.evaluate("document.querySelector('[data-tab=search] .stack').textContent")
        check('chance to win' in txt and 'Lakers' in txt and 'Mercyhurst' not in txt, t + ' "lakers chances tonight" answers with the Lakers win chance')
        page.fill('[data-tab=search] input', '')
        page.wait_for_timeout(400)
        check(page.locator('[data-tab=search] .chips .pill').count() >= 6, t + ' the empty Search offers suggestions (minor 11)')
        errors_clear(log, t + ' watch and search')
        ctx.close()


def main():
    srv = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for motion in ['no-preference', 'reduce']:
            deep_links(b, motion)
            flows(b, motion)
            stats_search_settings(b, motion)
            stats_fixes(b, motion)


            profiles(b, motion)

            news_watch(b, motion)

            games_screens(b, motion)

            feeds_fixes(b, motion)
        b.close()
    srv.shutdown()
    print('FAILED %d' % len(fails) if fails else 'all passed')
    sys.exit(1 if fails else 0)


main()
