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
    # round 11: the Leagues tab (the old LEAGUES side of Games); the old Stats addresses open it (a tab root, Leagues lit); a
    # full leader list and a recruit are child pages under Leagues; For you is a tab
    ('#stats', 'leagues', 'leagues', True),
    ('#leagues', 'leagues', 'leagues', True),
    ('#stats/wnba', 'leagues', 'leagues', True),
    ('#standings', 'leagues', 'leagues', True),
    ('#record', 'leagues', 'leagues', True),
    ('#record/nba', 'leagues', 'leagues', True),
    ('#today/unrivaled', 'today', 'today', True),
    ('#stats/unrivaled', 'unrivaled', 'today', False),
    ('#stats/nba/reb', 'league', 'leagues', False),
    ('#stats/unrivaled/ast', 'unrivaled', 'today', False),
    ('#stats/recruits', 'leagues', 'leagues', True),
    ('#league/nba', 'leagues', 'leagues', True),
    ('#league/ncaaw/recruits', 'leagues', 'leagues', True),
    ('#league/nba/stats/pts', 'league', 'leagues', False),
    ('#foryou', 'foryou', 'foryou', True),
    # round 5 K: News left the bar. Its old addresses open the new homes (Following's News tab, the LEAGUES side, For you)
    ('#news', 'foryou', 'foryou', True),
    ('#news/foryou', 'foryou', 'foryou', True),
    ('#news/injuries', 'leagues', 'leagues', True),
    ('#news/latest', 'leagues', 'leagues', True),
    ('#news/recruiting', 'leagues', 'leagues', True),
    ('#following/news', 'foryou', 'foryou', True),
    ('#stats/news', 'leagues', 'leagues', True),
    ('#stats/injuries', 'leagues', 'leagues', True),
    ('#article/nba/12345', 'article', 'today', False),
    ('#article/nba/990101', 'article', 'today', False),
    ('#article/nba/50446131', 'article', 'today', False),
    ('#watch', 'watch', 'watch', True),
    ('#search', 'search', 'today', False),   # round 4: Search is a sheet in the app; its address is a page under Games
    ('#following', 'foryou', 'foryou', True),   # round 11: Following's lists are on For you (round 11 F: the follows row and the Edit sheet)
    ('#following/teams', 'foryou', 'foryou', True),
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
    ('#recruit/girls/2028/sydney-douglas', 'recruit', 'leagues', False),
    ('#recruit/girls/2027/jezelle-gg-banks', 'recruit', 'leagues', False),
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
        if req.url.startswith(('https://fonts.googleapis.com/', 'https://fonts.gstatic.com/')):   # round 5 Y: Barlow; the shell has no Google Fonts, the fallback draws
            return route.fulfill(status=200, content_type='text/css', body='')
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
        # round 5 K: an old News address is replaced by its new home's address, with that section picked
        if w == 390:
            # round 6 AA: the old Leagues sections are the Games tab's LEAGUES side (with All: the league list, the old
            # injuries picker keeps NBA and WNBA; recruits: High school recruits); #news/foryou is the For you tab
            LS = "(() => { const r = document.querySelector('#main > section:not([hidden])'); const t = r.querySelector('.topb-tabs [role=tab][aria-selected=true]'); if (t) return t.textContent; if (r.dataset.tab === 'foryou') return 'For you'; if (r.querySelector('.lgs[data-section=recruits]')) return 'High school recruits'; const l = [...r.querySelectorAll('.lgl-r')].map(a => a.dataset.league); return l.length ? 'Leagues: ' + l.join(' ') : null; })()"
            page.evaluate("(() => { const p = JSON.parse(localStorage.getItem('hw:app:prefs') || '{}'); p.league = 'all'; localStorage.setItem('hw:app:prefs', JSON.stringify(p)); })()")   # the addresses above picked leagues: back to All
            for h, want, sec in [('#news', '#foryou', 'For you'), ('#news/foryou', '#foryou', 'For you'), ('#news/latest', '#leagues/news', 'Leagues: nba wnba unrivaled ncaam ncaaw hs'),
                                 ('#news/injuries', '#leagues/injuries', 'Leagues: nba wnba'), ('#news/recruiting', '#leagues/recruits', 'High school recruits')]:
                page.goto('about:blank')
                page.goto(BASE + h)
                settle(page)
                got = page.evaluate("[location.hash, %s, history.length]" % LS)
                check(got[0] == want and (got[1] or '').strip() == sec, '[%s] %s moves to %s, %s shown (%s)' % (motion, h, want, sec, got))
            errors_clear(log, '[%s] old News addresses' % motion)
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
    seq = ['foryou', 'watch', 'leagues', 'today', 'leagues', 'foryou', 'today', 'watch', 'foryou', 'leagues', 'today', 'watch', 'leagues', 'foryou']   # round 5 K: no News tab   # round 11: Leagues, no Following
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
        page.evaluate("document.querySelector('#tabbar [data-tab=foryou]').click()")   # round 5 X: the bar is out of view on a child page; its tap still works
        settle(page)
        check(state(page)['visible'] == ['foryou'], tag + ' For you shown')
        page.evaluate("document.querySelector('#tabbar [data-tab=today]').click()")
        settle(page)
        s = state(page)
        check(s['hash'] == link and s['visible'] == ['child'], '%s Today returns to the game it was left on (%s)' % (tag, s['hash']))
        check(s['current'] == ['today'], tag + ' still lit as Today')

        # tapping the active tab at a child page goes to the tab root
        page.evaluate("document.querySelector('#tabbar [data-tab=today]').click()")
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
    # round 11: #stats opens the Leagues tab: with All a list of the leagues; a row picks
    # the league, whose Leaders section holds a card per category (See all opens the full list with category tabs)
    page.goto(BASE + '#stats')
    settle(page)
    T = 'main > section[data-tab=leagues]'
    names = page.evaluate("[...document.querySelectorAll('%s .lgl-nm')].map(e => e.textContent.trim())" % T)
    check(names == ['NBA', 'WNBA', 'Unrivaled', 'NCAAM', 'NCAAW', 'High school recruits'], tag + ' Leagues lists every league (%s)' % names)
    page.click(T + ' .lgl-r[data-league=nba]')
    settle(page)
    check(state(page)['hash'] == '#league/nba' and state(page)['current'] == ['leagues'], '%s the NBA row opens #league/nba under Leagues (%s)' % (tag, state(page)))
    page.click(T + ' .lgs > .spl .spl-i:has-text("Leaders")')
    settle(page)
    page.wait_for_selector(T + ' .lz-r')
    page.click(T + ' .lz:has(.lz-t:text-is("Points")) .lz-see')
    settle(page)
    check(state(page)['hash'] == '#league/nba/stats/pts', '%s a category card opens its full list (%s)' % (tag, state(page)['hash']))
    page.click('[data-child] [role=tab]:has-text("Rebounds")')
    settle(page)
    page.wait_for_timeout(300)
    check(state(page)['hash'] == '#league/nba/stats/reb', '%s the category tabs switch the list (%s)' % (tag, state(page)['hash']))
    check(page.evaluate("document.querySelectorAll('[data-child] .sr--list').length") >= 10, tag + ' the full list shows every qualified player')
    go(page, '#league/nba/standings')
    page.wait_for_selector(T + ' .sb-r')
    bad = page.evaluate("""[...document.querySelectorAll('main > section[data-tab=leagues] .sb-r')].filter(tr => {
        const n = tr.querySelector('.sb-nm'), c = tr.querySelector('.sb-c'); if (!n || !c) return false;
        return n.getBoundingClientRect().right > c.getBoundingClientRect().left - 4; }).length""")
    check(bad == 0, '%s standings: no team name runs into the numbers at 360 (%d rows)' % (tag, bad))
    errors_clear(log, tag + ' stats')

    go(page, '#search')   # round 4: Search left the bar; its address is a page
    page.fill('[data-child] .ss-in', 'luka doncic')
    page.wait_for_selector('[data-child] .sg a.sr')
    page.click('[data-child] .sg a.sr >> nth=0')
    page.wait_for_selector('.ov--qc.is-in .qc')   # round 4: a player in a list opens the quick card first
    page.click('.qc-btn:not(.qc-btn--p)')
    page.wait_for_timeout(700)
    settle(page)
    check(state(page)['visible'] == ['child'], tag + ' a search result opens its page')
    page.go_back()
    settle(page)
    kept = page.evaluate("document.querySelector('[data-child] .ss-in').value === 'luka doncic' && !!document.querySelector('[data-child] .sg a.sr')")
    check(kept, tag + ' Back from a result keeps the query and the results')
    go(page, '#foryou')   # round 5 X: no bottom bar on the Search page; leave for another tab by its address
    go(page, '#search')   # round 4: Search left the bar; its address is a page
    cleared = page.evaluate("document.querySelector('[data-child] .ss-in').value === '' && !document.querySelector('[data-child] .sg')")
    check(cleared, tag + ' leaving Search for another tab clears the field')
    errors_clear(log, tag + ' search')

    page.goto(BASE + '#settings')
    settle(page)
    page.wait_for_selector('[data-child] .set')
    page.click('[data-child] #set-look .seg-i:has-text("Dark")')
    page.wait_for_timeout(200)
    check(page.evaluate("document.documentElement.dataset.theme") == 'dark', tag + ' Settings: Dark turns the app dark')
    page.click('[data-child] #set-look .seg-i:has-text("Light")')
    page.wait_for_timeout(200)
    check(page.evaluate("document.documentElement.dataset.theme") == 'light', tag + ' Settings: Light turns the app light')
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
    page.wait_for_selector('[data-child] .sh-name')   # round 5 O: Sofascore's header and Details
    tabs = page.evaluate("[...document.querySelectorAll('[data-child] .sh .tab')].map(t => t.textContent.trim())")
    check(tabs == ['Details', 'Games', 'Standings', 'Roster', 'Top players', 'Stats', 'News'], '%s team tabs (%s)' % (tag, tabs))
    check('17-5' in page.inner_text('[data-child]:not([hidden]) .sh'), tag + ' team header carries the record (round 11: the Info card left Details)')
    titles = page.evaluate("[...document.querySelectorAll('[data-child] .card-t, [data-child] .rf-t, [data-child] .rwc-t')].map(t => t.textContent.trim())")
    for want in ['Recent form', 'Injuries']:
        check(want in titles, '%s team details has %s (%s)' % (tag, want, titles))
    # round 6 AD (Ray): Details order: the game, Injuries, Recent form, the Standings excerpt, News and videos, Info
    order = page.evaluate("[...document.querySelectorAll('[data-child] .stack > *')].map(e => e.classList.contains('bg') || e.querySelector('.bg') ? 'game' : e.classList.contains('ex') ? 'videos' : ((e.querySelector('.card-t, .rf-t, .rwc-t') || {}).textContent || '').trim()).filter(Boolean)")
    want = [x for x in ['game', 'Injuries', 'Recent form', 'videos', 'Info'] if x in order]
    check(len(want) >= 4 and [x for x in order if x in want] == want and order.index('Info') > max(order.index(x) for x in want if x != 'Info'), '%s team Details order: game, Injuries, Recent form, standings, videos, Info (%s)' % (tag, order))
    check(page.locator('[data-child] .bg').count() == 1, tag + ' team details has the live, last or next game')

    # Follow: FotMob's pill, Follow then Following, kept in storage
    fb = '[data-child] .sh .sh-star'   # round 5 O: Sofascore's star
    first = page.get_attribute(fb, 'aria-label').split(' ')[0]
    page.click(fb)
    page.wait_for_timeout(150)
    second = page.get_attribute(fb, 'aria-label').split(' ')[0]
    check({first, second} == {'Follow', 'Following'}, '%s Follow toggles (%s then %s)' % (tag, first, second))
    check(page.get_attribute(fb, 'aria-pressed') == ('true' if second == 'Following' else 'false'), tag + ' Follow aria-pressed matches')
    page.click(fb)
    page.wait_for_timeout(150)
    check(page.get_attribute(fb, 'aria-label').split(' ')[0] == first, tag + ' Follow toggles back')

    # a tab tap changes the section in place (same header node, address updated, no new history entry)
    page.evaluate("document.querySelector('[data-child] .sh-name').__mark = 7; window.__len = history.length")
    page.click('[data-child] .sh .tab:has-text(\"Roster\")')
    settle(page)
    check(page.evaluate("location.hash") == '#team/nba/13/roster', tag + ' Roster tab sets the address')
    check(page.evaluate("document.querySelector('[data-child] .sh-name').__mark === 7"), tag + ' tab change keeps the header')
    check(page.evaluate("history.length === window.__len"), tag + ' tab change adds no history entry')
    # round 11: an NBA roster opens on the depth chart; General groups the players by position under the coach
    check(page.locator('[data-child] .dc-r').count() == 6, tag + ' NBA roster opens on the depth chart (head row and PG to C)')
    page.click('[data-child] .spl-i:has-text("General")'); page.wait_for_timeout(200)
    groups = page.evaluate("[...document.querySelectorAll('[data-child] .rr-h')].map(t => t.textContent.trim())")
    check('Guard' in groups and 'Center' in groups, '%s roster grouped by position (%s)' % (tag, groups))
    check(page.locator('[data-child] .rr:not(.rr-coach .rr)').count() == 17, tag + ' long roster: every player listed')

    # standings tab highlights the team; games tab lists results and upcoming games
    page.click('[data-child] .sh .tab:has-text(\"Standings\")')
    settle(page)
    page.wait_for_selector('[data-child] .sb-r.is-mine')   # round 5 M: Sofascore's board, the team's row green
    check(page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .sb-r.is-mine .sb-nm')].map(e => e.textContent.trim())") == ['Lakers'], tag + ' standings highlight the team (one row)')
    page.click('[data-child] .sh .tab:has-text(\"Games\")')
    settle(page)
    # round 5 G: one season list (results above, upcoming below) in place of the Results and Upcoming games cards
    t = page.evaluate("(() => { const r = [...document.querySelectorAll('[data-child] .sch-l .gr')]; return { fin: r.filter(e => e.classList.contains('gr--final')).length, pre: r.filter(e => e.classList.contains('gr--pre')).length, order: r.map(e => e.classList.contains('sr--final') ? 'F' : 'x').join('') }; })()")
    check(t['fin'] > 0 and t['pre'] > 0 and re.fullmatch(r'F+x+', t['order']), '%s team games: results then upcoming in one list (%s)' % (tag, t))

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
    page.wait_for_selector('[data-child] .sbx')   # round 5 O: Season, then facts on Info and the log on Games
    tabs = page.evaluate("[...document.querySelectorAll('[data-child] .sh .tab')].map(t => t.textContent.trim())")
    check(tabs == ['Season', 'Games', 'Career', 'News', 'Info'], '%s player tabs with News (round 6 AD) (%s)' % (tag, tabs))
    check(page.locator('[data-child] .sbx-i').count() == 4, tag + ' season boxes')
    check(page.locator('[data-child] .rtc-b').count() == 5, tag + ' last 5 games on the rating line')
    page.goto(BASE + '#player/nba/3945274/info'); settle(page); page.wait_for_selector('[data-child] .facts')
    facts = page.inner_text('[data-child] .facts')
    check('27 years' in facts and '1999' in facts, '%s age with birth date (%s)' % (tag, facts.replace(chr(10), ' ')))

    # B2: the sticky Game column and the Top players text stay under the bottom bar while they scroll past it
    for h, sel in [('#player/nba/3945274/games', '[data-child] .pgl .gr:nth-of-type(4)'), ('#team/ncaam/150/top', '[data-child] .rr:nth-of-type(3)')]:
        page.goto(BASE + h)
        settle(page)
        page.evaluate("(s) => { const el = document.querySelector(s); const bar = document.getElementById('tabbar').getBoundingClientRect(); window.scrollBy(0, el.getBoundingClientRect().top - bar.top + 30); }", sel)
        page.wait_for_timeout(150)
        hit = page.evaluate("() => { const b = document.getElementById('tabbar').getBoundingClientRect(); if (b.height === 0) return true; return [20, 60, b.width / 2].every(x => { const e = document.elementFromPoint(x, b.top + b.height / 2); return !!(e && e.closest('#tabbar')); }); }")
        check(hit, '%s %s: nothing paints over the bottom bar' % (tag, h))

    # a player with no clips has no Videos tab; an injured player shows the injury card
    page.goto(BASE + '#player/nba/3934672')
    settle(page)
    tabs = page.evaluate("[...document.querySelectorAll('[data-child] .sh .tab')].map(t => t.textContent.trim())")
    check('News' not in tabs and 'Media' not in tabs, '%s no News tab without clips or news (%s)' % (tag, tabs))
    page.goto(BASE + '#player/nba/4278104')
    settle(page)
    t = page.evaluate("[...document.querySelectorAll('[data-child] .card-t')].map(t => t.textContent.trim())")
    ih = page.evaluate("(() => { const e = document.querySelector('[data-child]:not([hidden]) .eh .eh-inj'); const n = document.querySelector('[data-child]:not([hidden]) .pf-inj'); const lg = document.querySelector('[data-child]:not([hidden]) section[aria-label=\"Last game\"]');"
                       " return { head: e ? e.textContent.trim() : null, note: n ? n.textContent.trim() : null, after: !!(n && lg && lg.nextElementSibling === n) }; })()")
    # m5: the header badge says the injury; Season drops the separate Injury card and keeps the report's comment as one line under Last game
    check('Injury' not in t and ih['head'] and (ih['note'] is None or ih['after']), '%s injured player: the injury in the header, no repeated Injury card on Season (%s %s)' % (tag, t, ih))

    # women's college player with no photo: initials in the header, never an image
    page.goto(BASE + '#player/ncaaw/5315599')
    settle(page)
    check(page.inner_text('[data-child] .sh-ph.is-ini .sh-ini').strip() == 'KP', tag + ' no photo: initials in the header')
    check(page.locator('[data-child] .sh-ph img').count() == 0, tag + ' no photo: no image element')
    check('Women' in page.inner_text('[data-child] .sh-sub'), tag + " women's college team named with Women")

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
    check(page.inner_text('[data-child] .sh-name').strip() == 'Breeze', tag + ' Unrivaled club uses the team header')
    page.click('[data-child] .sh .tab:has-text(\"Roster\")')
    settle(page)
    check(page.locator('[data-child] .rr').count() > 0, tag + ' Unrivaled roster tab (local state)')

    # no betting words, no em dashes on any of these pages
    for h in ['#team/nba/13', '#player/nba/3945274', '#recruit/girls/2028/sydney-douglas', '#unr/club/breeze']:
        page.goto(BASE + h)
        settle(page)
        txt = page.inner_text('[data-child]')
        check('\u2014' not in txt, '%s %s: no em dash' % (tag, h))
        check(not re.search(r'\b(spread|odds|over/under|moneyline)\b', txt, re.I), '%s %s: no betting words' % (tag, h))
    errors_clear(log, tag)

LONG_NAMES = [('Austin Reaves', 'Shai Gilgeous-Alexander'), ('"Reaves"', '"Gilgeous-Alexander"'), ('"Austin"', '"Shai"'),
              ('Luka Doncic', 'Ivanna Wilson-Manyacka'), ('"Doncic"', '"Wilson-Manyacka"'), ('"Luka"', '"Ivanna"'),
              ('"short":"Hawks"', '"short":"South Carolina"')]
CLAMPED = "(s) => [...document.querySelectorAll(s)].filter(e => e.offsetParent && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)).map(e => e.textContent.trim())"
HIT_ONE = """(s) => { const el = [...document.querySelectorAll(s)].find(e => e.offsetParent); if (!el) return null; const r = el.getBoundingClientRect();
  const at = (x, y) => { const e = document.elementFromPoint(x, y); return !!(e && (e === el || el.contains(e))); };
  return { h: r.height, top: at(r.left + r.width / 2, r.top + r.height / 2 - 21), bottom: at(r.left + r.width / 2, r.top + r.height / 2 + 21) }; }"""


def profiles_r2(browser):
    """Audit round 2 on team and player pages: header C keeps the team above the fold (M6); names wrap before they are
    cut at 360 and 390 with the longest real names (M1); Follow has a 44 px hit area and game log rows tap across the
    row (M9); team header B has no faint cropped circle (minor 15); the injury line reads "Back, out until ..." (minor 9)."""
    for w in [360, 390]:
        for theme in ['light', 'dark']:
            tag = '[profiles r2 %d %s]' % (w, theme)
            ctx = browser.new_context(viewport={'width': w, 'height': 780}, device_scale_factor=3, is_mobile=True, has_touch=True, reduced_motion='reduce')
            ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify(%r)) } catch (e) {}" % theme)
            log = []
            page = new_page(ctx, log)

            def longify(route):
                r = route.fetch()
                body = r.text()
                for a, b in LONG_NAMES:
                    body = body.replace(a, b)
                route.fulfill(response=r, body=body)
            page.route(re.compile(r'/next/fixtures/(team|player|today|game)\.js'), longify)

            # M6 (round 5 O: one header, Sofascore's): the name and, under it, the team (player) or USA (team), above the fold
            for h, want in [('#player/nba/4278073', 'Oklahoma City Thunder'), ('#player/nba/3945274', 'Los Angeles Lakers'), ('#team/nba/13', 'USA')]:
                page.goto(BASE + h)
                settle(page)
                c = page.evaluate("""() => { const b = document.querySelector('[data-child] .sh'); const l = b && b.querySelector('.sh-sub'); const n = b && b.querySelector('.sh-name');
                  return b && l && n ? { shown: !!b.offsetParent, line: l.innerText.trim(), bottom: l.getBoundingClientRect().bottom, name: n.innerText.trim(), cut: n.scrollHeight > n.clientHeight + 1 || l.scrollWidth > l.clientWidth + 1 } : null; }""")
                check(c and c['shown'] and want in c['line'] and c['bottom'] < 260, '%s %s header: team line under the name above the fold (%s)' % (tag, h, c))
                check(c and not c['cut'], '%s %s header: name and team line not cut (%s)' % (tag, h, c))
                check(page.evaluate(STATE)['overflow'] <= 0, '%s %s header: no sideways scroll' % (tag, h))

            # minor 15: the team logo stands whole and opaque beside the name, no faint cropped circle
            page.goto(BASE + '#team/nba/13')
            settle(page)
            b = page.evaluate("""() => { const band = document.querySelector('[data-child] .sh'); const big = band.querySelector('.sh-id > .logo');
              const r = big.getBoundingClientRect(), br = band.getBoundingClientRect(); const id = band.querySelector('.sh-tx').getBoundingClientRect();
              return { op: +getComputedStyle(big).opacity, inside: r.left >= br.left && r.right <= br.right + 0.5 && r.top >= br.top && r.bottom <= br.bottom, clear: r.right <= id.left + 1 }; }""")
            check(b['op'] == 1 and b['inside'] and b['clear'], '%s team header: logo whole, opaque, beside the name (%s)' % (tag, b))

            # M1: the longest names wrap on profile pages, never cut, at 360 and 390 (round 5 O: Top players is its own tab)
            page.goto(BASE + '#team/nba/13/top')
            settle(page)
            rows = page.evaluate("[...document.querySelectorAll('[data-child] .rr-n')].map(e => e.textContent.trim())")
            check('Shai Gilgeous-Alexander' in rows, '%s Top players lists the long name (%s)' % (tag, rows[:3]))
            cut = page.evaluate(CLAMPED, '[data-child] .rr-n, [data-child] .sh-name, [data-child] .nc-n')
            check(not cut, '%s team top players: no long name cut (%s)' % (tag, cut))
            tv = page.evaluate("[...document.querySelectorAll('[data-child] .rr')].filter(t => t.offsetParent).every(t => { const b = t.getBoundingClientRect(), v = t.querySelector('.rr-v').getBoundingClientRect(); return v.bottom <= b.bottom + 0.5 && v.right <= b.right + 0.5; })")
            check(tv, tag + ' Top players: the value stays inside its row')
            check(all(e['h'] >= 44 for e in page.evaluate("[...document.querySelectorAll('[data-child] .rr')].filter(e => e.offsetParent).map(e => ({h: e.getBoundingClientRect().height}))")), tag + ' Top players rows at least 44 px tall')
            for h in ['#team/nba/13/roster', '#player/nba/4278073', '#recruit/girls/2027/ivanna-wilson-manyacka']:
                page.goto(BASE + h)
                settle(page)
                cut = page.evaluate(CLAMPED, '[data-child] .band-name, [data-child] .band-chip span, [data-child] .sh-name, [data-child] .sh-sub span, [data-child] .rr-n')
                check(not cut, '%s %s: no name cut (%s)' % (tag, h, cut))
                check(page.evaluate(STATE)['overflow'] <= 0, '%s %s: no sideways scroll' % (tag, h))

            # a college in the Next game card: the school on two lines at most, Men or Women in the grey line, never cut
            page.goto(BASE + '#team/ncaaw/2579')
            settle(page)
            # round 5 O: Sofascore's game card names the schools (the page is the women's team, its header says so)
            nc = page.evaluate("[...document.querySelectorAll('[data-child] .bg-n')].map(t => t.textContent.trim())")
            check(nc and any('South Carolina' in x for x in nc), '%s game card: school name (%s)' % (tag, nc))
            check(not page.evaluate(CLAMPED, '[data-child] .bg-n'), tag + ' game card: school names not cut')

            # M9: Follow keeps its 26 px look with a 44 px hit area; a game log row taps across the whole row
            page.goto(BASE + '#player/nba/3945274/games')
            settle(page)
            hit = page.evaluate("(() => document.querySelector('[data-child] .sh .sh-star').getBoundingClientRect().height)()")
            check(hit >= 44, '%s Follow star: 44 px hit area (%s)' % (tag, hit))
            href = page.evaluate("document.querySelector('[data-child] .pgl a.gr[href]').getAttribute('href')")
            page.locator('[data-child] .pgl a.gr').first.locator('.gr-x').tap()
            settle(page)
            check(page.evaluate('location.hash') == href, '%s a tap on a game log number opens the game (%s, %s)' % (tag, href, page.evaluate('location.hash')))

            # minor 9: the injury line says the body part then the return, no word twice
            page.goto(BASE + '#team/nba/13')
            settle(page)
            lines = page.evaluate("[...document.querySelectorAll('[data-child] .ij')].map(e => e.innerText.replace(/\\s+/g, ' '))")
            check(lines and not any(re.search(r'\b(\w+),? \1\b', x, re.I) for x in lines) and not any(re.search(r'\bBack (Mon|Tue|Wed|Thu|Fri|Sat|Sun)', x) for x in lines), '%s injury lines (%s)' % (tag, lines))
            errors_clear(log, tag)
            ctx.close()


def news_watch(browser, motion):
    """News sections, the For you filter sheet, the article reader (full story and the Read on ESPN fallback), the
    Watch pager (swipe to the next clip) and the story viewer (next, previous, close)."""
    tag = '[%s news/watch]' % motion
    ctx = browser.new_context(viewport={'width': 390, 'height': 760}, reduced_motion=motion)
    log = []
    page = new_page(ctx, log)
    # round 5 K: News left the bottom bar. League news, league injuries and recruiting news are Stats sections; the
    # stories and injuries for followed teams are Following's News tab. Articles open from each and Back returns there.
    S = '[data-tab=stats] '
    page.goto(BASE + '#stats/news')
    settle(page)
    page.wait_for_selector(S + '.na-hero')
    check(page.locator(S + '.topb-tabs .tab').all_inner_texts() == ['Leaders', 'Standings', 'Injuries', 'News', 'Recruits'], tag + ' Stats sections: Leaders, Standings, Injuries, News, Recruits')
    check(page.locator(S + '.topb-tabs .tab[aria-selected=true]').inner_text() == 'News', tag + ' #stats/news opens the News section')
    n_all = page.locator(S + '.na-row').count()
    page.click(S + '.pills .pill >> text=WNBA')
    page.wait_for_timeout(300)
    n_w = page.locator(S + '.na-row, ' + S + '.na-hero').count()
    check(0 < n_w < n_all, '%s the WNBA pill narrows league news (%d of %d)' % (tag, n_w, n_all))
    page.click(S + '.pills .pill >> text=All')
    page.wait_for_timeout(300)
    page.click(S + '.tab >> text=Injuries')
    settle(page)
    check(page.locator(S + '.ir').count() > 0, tag + ' Stats Injuries shows report rows')
    check(not any(t.startswith('NCAA') for t in page.locator(S + '.pills .pill').all_inner_texts()), tag + ' Injuries has no college pills (colleges publish no injury reports)')
    page.click(S + '.tab >> text=Recruits')
    settle(page)
    check(page.locator(S + '.tr').count() > 0, tag + ' Recruits shows the commitment cards with the rankings')
    page.click(S + '.tab >> text=News')
    settle(page)
    page.goto(BASE + '#following')
    settle(page)
    F = '[data-tab=foryou] '   # round 11 F: Following's lists live on For you (the follows row on the feed, the Edit sheet)
    check(page.locator(F + '.fy-pills .pill').all_inner_texts() == ['For you', 'Popular'], tag + ' For you views For you and Popular (round 11 F: no Following pills; no News view)')
    check(page.locator(F + '.fy-pills .pill[aria-selected=true]').count() == 1 and page.evaluate('location.hash') == '#foryou', tag + ' #following opens For you on one view')
    errors_clear(log, tag + ' news')

    # the reader from Stats News: full story from the content answer, game card, Categories, Related news
    page.goto(BASE + '#stats/news')
    settle(page)
    page.wait_for_selector(S + '.na-hero')
    page.click(S + '.na-hero')
    settle(page)
    page.wait_for_selector('[data-child] .art-p >> nth=2')
    check(state(page)['current'] == ['stats'], tag + ' an article opened from Stats keeps Stats lit')
    check(page.locator('[data-child] .ge').count() == 1, tag + ' the recap shows its game card')
    check(page.locator('[data-child] .cat').count() >= 3, tag + ' Categories rows')
    check(page.locator('[data-child] .rel .na-row').count() >= 1, tag + ' Related news')
    page.click('[data-child] .art-nav [aria-label=Back]')
    settle(page)
    check(state(page)['visible'] == ['stats'] and page.locator(S + '.topb-tabs .tab[aria-selected=true]').inner_text() == 'News', tag + ' Back returns to Stats News')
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
    page.click('#tabbar [data-tab=stats]')
    settle(page)
    check(page.evaluate("[...document.querySelectorAll('video')].every(v => v.paused)"), tag + ' leaving Watch pauses the clip')

    # the clip viewer, as an article opens it (round 10: no story circles)
    page.evaluate("""(async () => { const w = await import('./screens/watch.js'); const m = await import('./models/watch.js');
      const a = await RV.watch({ feed: 'top' }); const items = (a.clips || []).slice(0, 3).map((c) => m.clipItem(c));
      window.__sv = w.openStory([{ key: 'test', kind: 'game', label: 'Clips', items }], 0, {}); })()""")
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
        page.wait_for_selector('[data-tab=today] .gr[data-game]')   # round 7: Games rows are the stacked row (.gr)
        t = '%s [%s]' % (tag, theme)
        # Ray, Dec 5: the win chance shows on the game page only; Games asks nothing per game for it
        per_game = [u for u in reqs if re.search(r'/predictor|/summary\?event=', u)]
        check(not per_game, t + ' Games makes no per-game win chance request (%d: %s)' % (len(per_game), per_game[:2]))
        pct = page.evaluate("[...document.querySelectorAll('[data-tab=today] .gr, [data-tab=today] .lp, [data-tab=today] .sty')].map(e => e.textContent).filter(x => /\\d+%/.test(x)).slice(0, 2)")
        check(not pct, t + ' no percent on any Games row or card (%s)' % pct)
        # round 10 (Ray): no story circles anywhere: not on Games, Following, For you or Watch
        check(page.locator('[data-tab=today] .sty').count() == 0, t + ' Games has no story circles')
        for tab in ('following', 'foryou', 'watch'):
            go(page, '#' + tab)
            page.wait_for_timeout(400)
            check(page.locator('[data-tab=%s] .sty, [data-tab=%s] .fw-circles' % (tab, tab)).count() == 0, t + ' %s has no story circles' % tab)
        go(page, '#today')
        page.wait_for_selector('[data-tab=today] .lc .gr')
        row = page.evaluate("""(() => { const r = document.querySelector('[data-tab=today] .lc .gr[data-game="401910201"]'); if (!r) return null;
          /* round 12 B: on Games a live game sits on the near-black glow: its text colour is the glow's white and its clock the dark theme's live red */
          const glow = r.classList.contains('gr--glow'); const tv = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
          const ink = glow ? tv('--glow-ink') : tv('--ink'), live = glow ? tv('--live-on-dark') : tv('--live');
          const probe = (c) => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
          const st = r.querySelector('.gr-st.is-live');
          return { names: [...r.querySelectorAll('.gr-n')].map(e => e.textContent.replace('@ ', '').trim()), when: r.querySelector('.gr-when').textContent.trim(),
            scores: [...r.querySelectorAll('.gr-v')].map(e => e.textContent.trim()), scoreInk: [...r.querySelectorAll('.gr-v')].every(e => getComputedStyle(e).color === probe(ink)),
            clockLive: !!st && getComputedStyle(st).color === probe(live) }; })()""")
        check(row is not None, t + ' the live game is on Games')
        if row:
            check(row['names'] == ['Lakers', 'Hawks'], t + ' away team on top, the home team under it (round 7 stacked row) (%s)' % row['names'])
            check('Q3' in row['when'] and len(row['scores']) == 2, t + ' the live clock in the time column and both scores (%s)' % row)
            check(row['scoreInk'] and row['clockLive'], t + ' round 10: a live score is the row\'s ink (white on the round 12 glow), the live clock is the live red (%s)' % row)
        marks = page.evaluate("[...document.querySelectorAll('[data-tab=today] .lc-mark img')].map(i => i.getAttribute('src'))")
        check(marks and all(('/leagues/' in m or m.endswith(('img/ncaam.png', 'img/ncaaw.png'))) for m in marks), t + ' league cards use league logos (round 12 B: the NCAA men\'s and women\'s marks) (%s)' % marks[:3])
        tr = page.evaluate(TEXT_RULES)
        check(not tr['small'] and not tr['dash'] and not tr['betting'], t + ' Games: no text under 11 px, no em dash, no betting words (%s)' % tr)
        page.click('[data-tab=today] .hide-p')
        page.wait_for_timeout(150)
        check(page.evaluate("document.querySelectorAll('[data-tab=today] .lc-b').length") == 0, t + ' Hide all closes every league card')
        page.click('[data-tab=today] .hide-p')
        page.wait_for_timeout(150)
        check(page.evaluate("document.querySelectorAll('[data-tab=today] .lc-b').length") > 0, t + ' Show all opens them again')
        page.click('[data-tab=today] .dsw-a >> nth=0')   # round 5 G: the day pill's left arrow
        settle(page)
        page.wait_for_timeout(300)
        check(page.evaluate("document.querySelector('[data-tab=today] .dsw-l').textContent.trim()") == 'Yesterday', t + ' the day pill steps back to Yesterday')
        page.click('[data-tab=today] .dsw-a >> nth=1')
        settle(page)
        check(page.evaluate("document.querySelector('[data-tab=today] .dsw-l').textContent.trim()") == 'Today', t + ' and forward to Today')
        page.click('[data-tab=today] .ls-i[data-lk=nba]')   # round 5 X: the leagues are the strip in the top band
        settle(page)
        check(state(page)['hash'] == '#today/nba', t + ' the NBA tab in the league strip shows NBA (%s)' % state(page)['hash'])
        go(page, '#today')

        # the game page: same records as Games, tabs, states
        go(page, '#game/nba/401910201')
        recs = page.evaluate("[...document.querySelectorAll('[data-child] .mh-rec')].map(e => e.textContent.trim())")
        check(row is not None and len(recs) == 2 and all(re.search(r'\d+-\d+', x) for x in recs), t + ' game header carries both records (Games rows carry none since round 5) (%s)' % recs)
        names = page.evaluate("[...document.querySelectorAll('[data-child] .mh-name')].map(e => e.textContent.trim())")
        check([n.replace('@ ', '') for n in names] == ['Lakers', 'Hawks'] and names[1].startswith('@ '), t + ' game header: away left, home right (%s)' % names)
        check(page.evaluate("!!document.querySelector('[data-child] .wc .wc-why li')"), t + ' live: Who will win with reasons')
        c = chance_card(page, t + ' live', 'Lakers', 'Hawks', '/lal.png', '/atl.png')
        if c and theme == 'light':
            ha, hh = hue(c['a']['fill']), hue(c['h']['fill'])
            check(ha is not None and 240 <= ha <= 300 and hh is not None and (hh >= 330 or hh <= 20), t + ' live: the bar is Lakers purple on the left, Hawks red on the right (%s, %s)' % (c['a']['fill'], c['h']['fill']))
        check(page.evaluate("!!document.querySelector('[data-child] .gf svg path')"), t + ' live: game flow drawn')
        page.click('[data-child] .mh-tabs .tab:has-text("Box score")')
        settle(page)
        check(state(page)['hash'] == '#game/nba/401910201/box' and page.evaluate("!!document.querySelector('[data-child] .tb table')"), t + ' Box score tab')
        for sec, sel in [('shots', '.shc circle'), ('plays', '.pl'), ('stats', '.srow'), ('meetings', '.h2-g')]:
            go(page, '#game/nba/401909952/' + sec)
            check(page.evaluate("!!document.querySelector('[data-child] %s')" % sel), '%s final: %s tab draws (%s)' % (t, sec, sel))
            tr = page.evaluate(TEXT_RULES)
            check(not tr['small'] and not tr['dash'] and not tr['betting'], '%s %s: text rules (%s)' % (t, sec, tr))
        go(page, '#game/nba/401910203')
        tabs = page.evaluate("[...document.querySelectorAll('[data-child] .mh-tabs .tab')].map(e => e.textContent.trim())")
        check(tabs[:3] == ['Preview', 'Lineup', 'Head to head'] and tabs[3:] in ([], ['Standings']), t + ' pregame tabs (%s)' % tabs)   # round 4: Lineup shows before tip (announced starters)
        check(page.evaluate("!!document.querySelector('[data-child] .mh-time')"), t + ' pregame: tip time in the header')
        names = page.evaluate("[...document.querySelectorAll('[data-child] .mh-name')].map(e => e.textContent.trim())")
        check([n.replace('@ ', '') for n in names] == ['Thunder', 'Mavericks'] and names[1].startswith('@ '), t + ' pregame header: away left, home right (%s)' % names)
        c = chance_card(page, t + ' pregame', 'Thunder', 'Mavericks', '/okc.png', '/dal.png')
        if c:
            check(c['sides'][0]['pct'] == '60%' and c['sides'][1]['pct'] == '40%', t + ' pregame: Thunder 60, Mavericks 40 (%s)' % c['sides'])
            check(c['reasons'] == [], t + ' pregame: nothing of RIVL\'s own favours the Thunder, so no reasons rather than the Mavericks\' (%s)' % c['reasons'])
        page.evaluate(INJECT)
        go(page, '#game/nba/ot1')
        st = page.evaluate("document.querySelector('[data-child] .mh-st').textContent.trim()")
        check(st in ('Final/OT', 'Finished, OT'), t + ' overtime final status (%s)' % st)
        check(page.evaluate("[...document.querySelectorAll('[data-child] .ls thead th')].some(e => e.textContent.trim() === 'OT')"), t + ' overtime column in scoring by period')
        go(page, '#game/nba/pp1')
        check(page.evaluate("document.querySelector('[data-child] .mh-off').textContent.trim()") == 'Postponed', t + ' postponed header')
        check(not page.evaluate("!!document.querySelector('[data-child] .wc')"), t + ' postponed: no win chance')
        go(page, '#game/nba/nw1')
        check(not page.evaluate("!!document.querySelector('[data-child] .wc')") and page.evaluate("!!document.querySelector('[data-child] .card')"), t + ' no win chance: page draws without the card')
        check(state(page)['overflow'] <= 0, t + ' no sideways scroll')
        errors_clear(log, t)
        ctx.close()

# test only: RV.teamForm answering the way ESPN's team schedule does (eight finals), except the 76ers (schedule failed)
# and the Hawks (three finals though they have played more)
FORM_STUB = r"""(() => { RV.teamForm = async (lk, id) => { await new Promise(r => setTimeout(r, 700));
  if (id === '20') return { league: lk, teamId: id, results: [], available: false, empty: true, error: { code: 'feed', message: 'The team schedule did not answer.' } };
  const n = id === '1' ? 3 : 8;
  return { league: lk, teamId: id, available: true, empty: false, error: null, results: Array.from({ length: n }, (_, i) => ({ gameId: id + '-' + i, letter: (i + +id) % 3 ? 'W' : 'L', won: !!((i + +id) % 3), score: '100-90' })) }; }; return 1; })()"""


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
        # M2 (round 2): Form, with RV.teamForm answering as ESPN's schedule would: exactly five chips for a team with five or
        # more finals, "Not available" for a schedule that failed or lists fewer finals than the team has played, grey
        # chips while asked, and the segmented control keeps its width beside the conference pill (minor 22)
        page.goto(BASE + '#stats/nba')
        settle(page)
        page.evaluate(FORM_STUB)
        page.click('[data-tab=stats] [role=tab]:has-text("Standings")')
        settle(page)
        page.click('[data-tab=stats] .seg-i:has-text("Form")')
        page.wait_for_timeout(120)
        check(page.locator('[data-tab=stats] .fc--wait').count() >= 5, t + ' M2 grey chips while the results load')
        page.wait_for_function("document.querySelectorAll('[data-tab=stats] .fc--wait').length === 0", timeout=8000)
        cells = page.evaluate("""[...document.querySelectorAll('[data-tab=stats] .st tbody tr')].map(tr => [tr.querySelector('.st-name').textContent.trim(), tr.querySelectorAll('.fc').length, (tr.querySelector('.fc-none') || {}).textContent || ''])""")
        by = {c[0]: c for c in cells}
        check(by.get('76ers', [0, -1, ''])[1:] == [0, 'Not available'], '%s M2 a schedule that failed says Not available (%s)' % (t, by.get('76ers')))
        check(by.get('Hawks', [0, -1, ''])[1:] == [0, 'Not available'], '%s M2 a schedule with fewer finals than games played is not a short form (%s)' % (t, by.get('Hawks')))
        rest = [c for c in cells if c[0] not in ('76ers', 'Hawks')]
        check(len(rest) >= 20 and all(c[1] == 5 for c in rest), '%s M2 exactly five chips for every other team (%s)' % (t, [c for c in rest if c[1] != 5][:3]))
        order = page.evaluate("""(() => { const tr = [...document.querySelectorAll('[data-tab=stats] .st tbody tr')].find(x => /Lakers/.test(x.textContent)); return [...tr.querySelectorAll('.fc')].map(c => c.textContent.trim()).join(''); })()""")
        want = page.evaluate("RV.teamForm('nba', '13').then(f => f.results.slice(-5).map(r => r.letter).join(''))")
        check(order == want, '%s M2 chips are the last five, newest last (%s vs %s)' % (t, order, want))
        # every schedule failing: one plain line on the card
        page.evaluate("(() => { RV.teamForm = async (lk, id) => ({ league: lk, teamId: id, results: [], available: false, empty: true, error: { code: 'feed', message: 'The team schedule did not answer.' } }); return 1; })()")
        page.goto(BASE + '#stats/ncaaw')
        settle(page)
        page.click('[data-tab=stats] .seg-i:has-text("Form")')
        page.wait_for_timeout(600)
        check(page.locator('[data-tab=stats] .card .empty:has-text("Form not available")').count() == 1, t + ' M2 Form not available when every schedule fails')
        segw = page.evaluate("[...document.querySelectorAll('[data-tab=stats] .tools .seg-i')].map(b => b.getBoundingClientRect().width)")
        check(segw and min(segw) >= 56, '%s minor 22: Form does not squeeze the segmented control (%s)' % (t, segw))
        page.goto(BASE + '#stats/nba')
        settle(page)
        page.evaluate(FORM_STUB)
        page.click('[data-tab=stats] .seg-i:has-text("Form")')
        page.wait_for_function("document.querySelectorAll('[data-tab=stats] .fc--wait').length === 0", timeout=8000)
        head = page.evaluate("(() => { const h = document.querySelector('[data-tab=stats] thead .st-form'); return [h.textContent.trim(), getComputedStyle(h).textTransform]; })()")
        check(head == ['Last 5', 'none'], '%s minor 5: the Form head is not in capitals (%s)' % (t, head))
        # minor 4: digits in full ink, the leader's GB is "-"
        page.click('[data-tab=stats] .seg-i:has-text("Full")')   # round 5 M: Short is the board (W-L PCT STR); GB lives in Full
        settle(page)
        ink = page.evaluate("""(() => { const r = document.querySelector('[data-tab=stats] .st tbody tr'); return [getComputedStyle(r.querySelector('td.st-w')).color, getComputedStyle(r.querySelector('.st-name')).color, r.querySelector('td.st-gb').textContent.trim()]; })()""")
        check(ink[0] == ink[1] and ink[2] == '-', '%s minor 4: standings digits in the name\'s ink, leader GB "-" (%s)' % (t, ink))
        # M11: college tables ranked by conference record, overall beside it
        page.click('[data-tab=stats] .pill:has-text("NCAAM")')
        settle(page)
        heads = page.evaluate("[...document.querySelector('[data-tab=stats] .st thead tr').querySelectorAll('th')].map(th => th.textContent.trim())")
        check(heads[2:4] == ['Conf', 'Overall'], '%s M11 college Full heads Conf then Overall (%s)' % (t, heads))
        page.click('[data-tab=stats] .seg-i:has-text("Short")')
        settle(page)
        sbh = page.evaluate("[...document.querySelectorAll('[data-tab=stats] .sb-sec:first-child .sb-h .sb-c')].slice(0, 3).map(e => e.textContent.trim())")
        check(sbh == ['CONF', 'W-L', 'STR'], '%s M11 college Short (the board) heads CONF then overall W-L (%s)' % (t, sbh))
        page.click('[data-tab=stats] .seg-i:has-text("Full")')
        settle(page)
        # B9: a poll row's record is the team's current record (the standings', which Games and the team page print)
        page.click('[data-tab=stats] .pill:has-text("NCAAW")')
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
        check(tabs == ['Overview', 'Games', 'Standings', 'Teams', 'Players'], '%s M9 hub tabs, in the app words (round 6 AD) (%s)' % (t, tabs))
        hd = page.evaluate("(() => { const h = document.querySelector('[data-child] header.sh'); return h ? { name: h.querySelector('.sh-name').textContent.trim(), star: !!h.querySelector('.sh-star'), bell: h.querySelectorAll('[aria-label=Notifications]').length, old: document.querySelectorAll('[data-child] header.mh').length } : null; })()")
        check(hd and hd['name'] == 'Unrivaled' and hd['star'] and not hd['bell'] and not hd['old'], '%s the hub has the standard dark header of team and league pages, with the follow star (round 6 AD) (%s)' % (t, hd))
        titles = page.evaluate("[...document.querySelectorAll('[data-child] .card-t')].map(x => x.textContent.trim())")
        check('Standings' in titles and 'Table' not in titles, '%s Overview says Standings, not Table (%s)' % (t, titles))
        check(not page.locator('[data-child]:has-text("win chance")').count() and not page.locator('[data-child]:has-text("Ratings")').count(), t + ' M9 no promise of ratings or win chance')
        for name, sel, least in [('Games', '[data-child] .gr', 20), ('Teams', '[data-child] .card .lr', 40), ('Players', '[data-child] a.sr', 40)]:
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


HITS_JS = r"""(sel) => { const out = []; const root = document.querySelector(sel);
  for (const el of root.querySelectorAll('.pill, .seg-i, .mp-s, a.sr, a.lr, .tp-row, .st tbody tr.is-link')) {
    const r = el.getBoundingClientRect(); const x = r.left + r.width / 2;
    if (!r.width || x < 1 || x > innerWidth - 1 || r.top < 60 || r.bottom > innerHeight - 90) continue;
    let top = null, bot = null;
    for (let y = Math.floor(r.top + r.height / 2); y > r.top - 20; y--) { const h = document.elementFromPoint(x, y); if (!h || !(h === el || el.contains(h))) break; top = y; }
    for (let y = Math.floor(r.top + r.height / 2); y < r.bottom + 20; y++) { const h = document.elementFromPoint(x, y); if (!h || !(h === el || el.contains(h))) break; bot = y; }
    out.push([(el.className || el.tagName).split(' ')[0], (el.textContent || '').trim().slice(0, 16), top == null ? 0 : bot - top + 1]); }
  return out; }"""
# round 5 X: the touch height of each matched control, its own box plus any hit area drawn around it (::after), read
# with elementFromPoint up and down from its middle
TOUCH_JS = r"""(sel) => [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length).map(el => {
    const r = el.getBoundingClientRect(); const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1); const mid = Math.floor(r.top + r.height / 2);
    let top = mid, bot = mid; const own = (h) => h && (h === el || el.contains(h));
    if (!own(document.elementFromPoint(x, mid))) return [(el.className || '').split(' ')[0], 0];
    for (let y = mid; y > r.top - 30; y--) { if (!own(document.elementFromPoint(x, y))) break; top = y; }
    for (let y = mid; y < r.bottom + 30; y++) { if (!own(document.elementFromPoint(x, y))) break; bot = y; }
    return [(el.className || '').split(' ')[0], bot - top + 1]; })"""
CUT_JS = r"""(sel) => [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)).map(e => e.textContent.trim())"""
WNBA_FINAL_JS = r"""(() => { const o = RV.standings; RV.standings = async (lk, x) => (lk === 'wnba' ? Object.assign(JSON.parse(JSON.stringify(await o('nba'))), { league: 'wnba', label: 'WNBA', seasonFinal: true, finalYear: 2026, error: null, empty: false }) : o(lk, x)); return 1; })()"""


def stats_round2(browser):
    """Audit round 2, Stats: names wrap (M1), commitments (M5), WNBA final table (M8), tap targets (M9), value formats
    (minor 8), recruit page (minor 14), at 360, 390 and 430 wide, light and dark, on a phone (touch, scale 3)."""
    for w, hgt in [(360, 780), (390, 844), (430, 932)]:
        for theme in ['light', 'dark']:
            ctx = browser.new_context(viewport={'width': w, 'height': hgt}, device_scale_factor=3, is_mobile=True, has_touch=True)
            ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
            log = []
            page = new_page(ctx, log)
            t = '[r2 stats %d %s]' % (w, theme)
            # M8: the WNBA between seasons shows the last completed season's final table, labelled
            page.goto(BASE + '#stats/wnba')
            settle(page)
            page.evaluate(WNBA_FINAL_JS)
            page.click('[data-tab=stats] [role=tab]:has-text("Standings")')
            settle(page)
            asides = page.evaluate("[...document.querySelectorAll('[data-tab=stats] .card:not(.lg-sub ~ .card) .card-aside')].map(e => e.textContent.trim())")   # round 5: Unrivaled's own cards follow under its heading
            check(asides and all(a == '2026 final standings' for a in asides), '%s M8 WNBA final table labelled (%s)' % (t, asides[:2]))
            check(page.locator('[data-tab=stats] :text("No standings in the off season")').count() == 0, t + ' M8 no off-season message')
            # M9: every tappable thing on standings answers a 44 px tap; a row opens its team from the rank cell
            small = [h for h in page.evaluate(HITS_JS, '[data-tab=stats]') if h[2] < 44]
            check(not small, '%s M9 standings hit areas under 44 px: %s' % (t, small[:4]))
            page.goto(BASE + '#stats/nba')
            settle(page)
            href = page.evaluate("document.querySelector('[data-tab=stats] .sb-r .sb-tm a').getAttribute('href')")
            page.tap('[data-tab=stats] .sb-r >> nth=0 >> .sb-rk')
            settle(page)
            check(state(page)['hash'] == href, '%s M9 a tap on the rank opens the team (%s vs %s)' % (t, state(page)['hash'], href))
            page.go_back()
            settle(page)
            # M1: college team names wrap rather than cut (South Carolina in the SEC)
            page.goto(BASE + '#stats/ncaaw')
            settle(page)
            page.select_option('[data-tab=stats] select[aria-label=Conference]', label='Southeastern Conference')
            settle(page)
            cut = page.evaluate(CUT_JS, '[data-tab=stats] .sb-nm')   # round 5 M: the board's names
            check(not cut, '%s M1 standings names cut: %s' % (t, cut[:3]))
            check(page.locator('[data-tab=stats] .sb-nm:text-is("South Carolina")').count() == 1, t + ' M1 "South Carolina" in full')
            # leaders: names wrap, one format per stat (minor 8)
            page.goto(BASE + '#stats')
            settle(page)
            page.click('[data-tab=stats] [role=tab]:has-text("Leaders")')
            settle(page)
            cut = page.evaluate(CUT_JS, '[data-tab=stats] .tp-row-n, [data-tab=stats] .sr-name')
            check(not cut, '%s M1 leader names cut: %s' % (t, cut[:3]))
            small = [h for h in page.evaluate(HITS_JS, '[data-tab=stats]') if h[2] < 44]
            check(not small, '%s M9 leaders hit areas under 44 px: %s' % (t, small[:4]))
            for stat, rx in [('stl', r'^\d+\.\d$'), ('fgPct', r'^\d+\.\d%$'), ('dd', r'^\d+$')]:
                page.goto(BASE + '#stats/nba/' + stat)
                settle(page)
                vals = page.evaluate("[...document.querySelectorAll('[data-tab=stats] .sr-v')].map(e => e.textContent.trim())")
                check(vals and all(re.match(rx, v) for v in vals), '%s minor 8 %s values in one format (%s)' % (t, stat, [v for v in vals if not re.match(rx, v)][:3]))
            # M5: commitments in one style, beside Uncommitted on the same line and size; names wrap
            for gender in ['Boys', 'Girls']:
                page.goto(BASE + '#stats')
                settle(page)
                page.click('[data-tab=stats] [role=tab]:has-text("Recruits")')
                settle(page)
                page.click('[data-tab=stats] .pill:has-text("%s")' % gender)
                settle(page)
                rows = page.evaluate("""[...document.querySelectorAll('[data-tab=stats] a.sr')].map(a => { const c = a.querySelector('.rc-c'); const n = c.querySelector('.rc-n'); const r = n.getBoundingClientRect(); const row = a.getBoundingClientRect();
                  return { committed: !c.classList.contains('rc-c--o'), mark: !!c.querySelector('.scm'), text: n.textContent.trim(), size: getComputedStyle(n).fontSize, mid: Math.round(r.top + r.height / 2 - row.top - row.height / 2), lines: Math.round(r.height / parseFloat(getComputedStyle(n).lineHeight)) }; })""")
                com = [r for r in rows if r['committed']]
                check(com and all(r['mark'] for r in com), '%s M5 %s: every commitment has a school mark' % (t, gender))
                check(len({r['size'] for r in rows}) == 1, '%s M5 %s: commitment and Uncommitted the same size (%s)' % (t, gender, {r['size'] for r in rows}))
                check(all(abs(r['mid']) <= 2 for r in rows if r['lines'] == 1), '%s M5 %s: one line of text sits on the row\'s middle like Uncommitted (%s)' % (t, gender, [r for r in rows if abs(r['mid']) > 2][:2]))
                mascot = [r['text'] for r in com if re.search(r'\b(Hoosiers|Rebels|Boilermakers|Tigers|Huskies|Spartans|Bulldogs|Gamecocks|Tar Heels|Buckeyes|Bears)\b', r['text'])]
                check(not mascot, '%s M5 %s: school names without the nickname (%s)' % (t, gender, mascot[:3]))
                cut = page.evaluate(CUT_JS, '[data-tab=stats] .sr-name, [data-tab=stats] .rc-n')
                check(not cut, '%s M1 %s recruit names cut: %s' % (t, gender, cut[:3]))
            # minor 14: the recruit page has Follow, fuller facts, and every top school a mark
            page.goto(BASE + '#recruit/girls/2027/jordyn-palmer')
            settle(page)
            fb = page.locator('[data-child] .band button.fb:visible').first
            check(fb.count() == 1, t + ' minor 14 recruit Follow button')
            if fb.count():
                fb.click()
                page.wait_for_timeout(200)
                saved = page.evaluate("JSON.parse(localStorage.getItem('hw:v5:recruits') || '[]')")
                check('girls-2027-jordyn-palmer' in saved, '%s minor 14 Follow saves the recruit (%s)' % (t, saved))
            labels = page.evaluate("[...document.querySelectorAll('[data-child] .fact-l')].map(e => e.textContent.trim())")
            check(all(x in labels for x in ['Class', 'Rank', 'Consensus rank']), '%s minor 14 fuller facts (%s)' % (t, labels))
            rows = page.evaluate("[...document.querySelectorAll('[data-child] .card a.lr, [data-child] .card div.lr')].filter(r => r.querySelector('.rc-s')).map(r => !!r.querySelector('.scm'))")
            check(rows and all(rows), '%s minor 14 every top school has a mark, none indented (%s)' % (t, rows))
            check(state(page)['overflow'] <= 0, '%s no sideways scroll' % t)
            errors_clear(log, t)
            ctx.close()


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
        # round 5 J: Sofascore's plain section labels (no count, always open); the count is the rows under the label
        SECS = "[...document.querySelectorAll('[data-tab=today] .lc-sh')].map(b => [b.querySelector('.lc-st').textContent, b.parentElement.querySelectorAll('.gr').length + ' games', b.closest('.lc-sec') ? 'true' : 'false']).filter(x => x[0] !== 'My teams')"
        secs = page.evaluate(SECS)
        check(secs and secs[0][0] == 'Top 25' and secs[0][1] == '3 games', t + ' Top 25 first with its count (%s)' % secs[:2])
        check([x[0] for x in secs][1:] == ['ACC', 'Big Ten', 'SEC', 'Big East'], t + ' then the big conferences, in round 4 order (%s)' % [x[0] for x in secs])
        check(all(x[2] == 'true' for x in secs), t + ' the open sections start open')
        more = page.locator('[data-tab=today] .lc-more')
        check(more.count() == 1, t + ' small conferences sit behind one More games row on a busy night')
        if more.count():
            n0 = page.locator('[data-tab=today] .lc .gr').count()
            page.click('[data-tab=today] .lc-more')
            page.wait_for_timeout(150)
            check(page.locator('[data-tab=today] .lc .gr').count() > n0, t + ' More games opens the small conferences on a tap')
            check(page.evaluate(SECS)[-1][0] == 'Other games', t + ' games with no conference last')
        recs = page.evaluate("[...document.querySelectorAll('[data-tab=today] section.lc')].map(s => [s.getAttribute('aria-label'), [...s.querySelectorAll('.gr-n')].some(e => /Women|Men/.test(e.textContent))])")
        check(any(r[0] == "Women's college" and not r[1] for r in recs), t + ' no Men or Women inside the women\'s card (%s)' % recs)
        tr = page.evaluate(TEXT_RULES)
        check(not tr['small'] and not tr['dash'], t + ' busy night: no text under 11 px, no em dash (%s)' % tr)
        page.click('[data-tab=today] .pills .pill:has-text("All")')
        settle(page)
        # calendar: a past date (round 5 J: the day label opens it)
        page.click('[data-tab=today] .dsw-l')
        page.wait_for_selector('.ov .cal')
        page.click('.cal-nav[aria-label="Previous month"]')
        page.wait_for_timeout(150)
        page.click('.cal-d:not(.is-off) >> nth=9')
        page.wait_for_timeout(400)
        settle(page)
        page.wait_for_timeout(300)
        sel = page.evaluate("document.querySelector('[data-tab=today] .dsw-l').textContent.trim()")   # round 5 G: the day pill
        # round 5 (stream A's Games): that day's games are league cards with game rows (.lc .gr); a day with none shows the
        # empty-day card (.nxd) naming that date, not today
        pd = page.evaluate("""(() => { const r = document.querySelector('[data-tab=today]'); const e = r.querySelector('.nxd-t');
          return { rows: r.querySelectorAll('.lc [data-game]').length, empty: e ? e.textContent.trim() : null }; })()""")
        check(sel not in ('Today', 'Yesterday', 'Tomorrow') and (pd['rows'] > 0 or (pd['empty'] and pd['empty'].startswith('No ') and ' on ' in pd['empty'] and 'today' not in pd['empty'])), t + ' the calendar opens a past date (%s: %s)' % (sel, pd))
        check(state(page)['overflow'] <= 0, t + ' no sideways scroll on Games')
        errors_clear(log, t + ' games')
        # M5: posters letterboxed, chips name a team
        go(page, '#watch')
        page.wait_for_selector('[data-tab=watch] .wv')
        fit = page.evaluate("[...document.querySelectorAll('[data-tab=watch] .wv-poster')].slice(0, 3).map(i => getComputedStyle(i).objectFit)")
        # round 5 (B6): every clip fills the screen from its first frame; only talk clips show the whole wide picture
        fit = page.evaluate("[...document.querySelectorAll('[data-tab=watch] .wv')].slice(0, 6).filter(w => w.querySelector('.wv-poster')).map(w => [w.classList.contains('wv--talk'), getComputedStyle(w.querySelector('.wv-poster')).objectFit])")
        check(fit and all(f == ('contain' if talk else 'cover') for talk, f in fit), t + ' Watch posters fill the screen, talk clips stay whole (%s)' % fit)
        check(page.evaluate("[...document.querySelectorAll('[data-tab=watch] video')].every(v => !v.hasAttribute('poster'))"), t + ' no video poster (it would take the cover crop)')
        # M7: a win chance question in plain words
        go(page, '#search')
        page.fill('[data-child] .ss-in', 'lakers chances tonight')
        page.wait_for_selector('[data-child] .ac, [data-child] .card', timeout=8000)
        page.wait_for_timeout(1200)
        txt = page.evaluate("document.querySelector('[data-child] .ss-body').textContent")
        check('chance to win' in txt and 'Lakers' in txt and 'Mercyhurst' not in txt, t + ' "lakers chances tonight" answers with the Lakers win chance')
        page.fill('[data-child] .ss-in', '')
        page.wait_for_timeout(400)
        check(page.locator('[data-child] .ss-tag').count() >= 6, t + ' the empty Search offers suggestions (minor 11)')
        errors_clear(log, t + ' watch and search')
        ctx.close()

# ---------- audit round 1: the shell's bottom bar and the game page ----------

BAR = r"""(() => {
  const bar = document.getElementById('tabbar'); const r = bar.getBoundingClientRect();
  const links = [...bar.querySelectorAll('a[data-tab]')];
  const icons = links.map(a => { const s = a.querySelector('svg'); const p = s && s.querySelector('path'); const b = s && s.getBoundingClientRect();
    return !!(s && p && (p.getAttribute('d') || '').length > 20 && b.width >= 20 && b.height >= 20 && (getComputedStyle(s).fill !== 'none' || getComputedStyle(s).stroke !== 'none')); });
  /* who paints on top, at a grid of points over the bar: always the bar */
  const over = [];
  /* round 5 K: the bar is a rounded floating pill, shrunk to icons while the page scrolls down: the points sit inside the
     pill's drawn shape (its rounded ends left out, and in the shrunk state its narrower, shorter body) */
  const small = document.documentElement.dataset.bar === 's';
  for (const fx of [0.06, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.94]) for (const fy of [0.3, 0.5, 0.9]) {
    const x = r.left + r.width * (0.5 + (fx - 0.5) * (small ? 0.72 : 1)), y = r.top + r.height * fy; const e = document.elementFromPoint(x, y);
    if (e && !bar.contains(e)) over.push((e.className && e.className.baseVal != null ? e.className.baseVal : e.className) + '@' + Math.round(x) + ',' + Math.round(y));
  }
  /* nothing fixed or sticky outside the bar (the page's own chrome) sits on it; sheets and the story viewer are not open */
  const chrome = [...document.querySelectorAll('body *')].filter(e => !bar.contains(e) && !e.closest('[hidden]') && /fixed|sticky/.test(getComputedStyle(e).position)).filter(e => {
    const b = e.getBoundingClientRect(); return b.width && b.height && b.bottom > r.top + 1 && b.top < r.bottom - 1 && b.right > r.left && b.left < r.right && getComputedStyle(e).position === 'fixed'; }).map(e => e.className);
  return { bottom: Math.round(r.bottom), vh: innerHeight, left: Math.round(r.left), width: Math.round(r.width), vw: document.documentElement.clientWidth, height: Math.round(r.height),
    icons, over: over.slice(0, 4), chrome: chrome.slice(0, 4), current: links.filter(a => a.getAttribute('aria-current') === 'page').map(a => a.dataset.tab),
    pos: getComputedStyle(bar).position, z: getComputedStyle(bar).zIndex, small, radius: parseFloat(getComputedStyle(bar, '::before').borderTopLeftRadius),
    shadow: getComputedStyle(bar, '::before').boxShadow !== 'none', bg: getComputedStyle(bar, '::before').backgroundColor,
    capsule: links.filter(a => a.getAttribute('aria-current') === 'page').map(a => getComputedStyle(a, '::before').opacity + '|' + getComputedStyle(a, '::before').backgroundColor),
    labels: links.map(a => +getComputedStyle(a.querySelector('.tab-label')).opacity), hits: links.map(a => { const b = a.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; }) };
})()"""

# round 6 AA: no Leagues tab; its addresses open the Games tab's LEAGUES side (Games lit); For you is a tab
BAR_ROUTES = [('#today', 'today'), ('#news', 'foryou'), ('#news/latest', 'leagues'), ('#stats/news', 'leagues'), ('#following/news', 'foryou'), ('#stats', 'leagues'), ('#stats/nba/pts', 'leagues'), ('#standings', 'leagues'), ('#league/nba', 'leagues'), ('#leagues', 'leagues'), ('#foryou', 'foryou'), ('#watch', 'watch'), ('#search', 'today'), ('#following', 'foryou'),
              ('#game/nba/401910201', 'today'), ('#game/nba/401909952/box', 'today'), ('#game/nba/401909952/plays', 'today'), ('#game/nba/401909952/shots', 'today'), ('#game/nba/401909952/meetings', 'today'),
              ('#team/nba/13', 'today'), ('#team/ncaam/150', 'today'), ('#team/nba/13/stats', 'today'), ('#player/nba/3945274', 'today'), ('#player/nba/3945274/gamelog', 'today'),
              ('#player/nba/3945274/stats', 'today'), ('#unr', 'today'), ('#unr/club/breeze', 'today'), ('#settings', 'today'), ('#recruit/girls/2027/jezelle-gg-banks', 'leagues'),
              ('#article/nba/990101', 'today'), ('#no/such/route', 'today')]


def bottom_bar(browser):
    """B1 and B2 (round 5 K: Sofascore's floating pill, four tabs; round 5 X: on the four tab roots only, out of view on child pages): the tabs carry filled icons; the bar sits at the bottom of the screen on every tab root, at every page
    length and scroll position, light and dark, at 360, 390 and 430; the tab that owns the page is lit; nothing paints over
    the bar (sticky table columns, top players cards, headers), checked point by point."""
    for w in WIDTHS:
        for theme in ['light', 'dark']:
            ctx = browser.new_context(viewport={'width': w, 'height': 700}, reduced_motion='reduce')
            ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify(%r)) } catch (e) {}" % theme)
            log = []
            page = new_page(ctx, log)
            for h, tab in BAR_ROUTES:
                page.goto('about:blank')
                page.goto(BASE + h)
                settle(page)
                page.wait_for_timeout(250)
                page.wait_for_timeout(450)   # round 5 K: the page's own scrolls right after it opens (a kept place, Following's jump to today) leave the bar full
                for where in ['top', 'middle', 'bottom']:
                    y_was = page.evaluate('scrollY')
                    if where != 'top':   # a wheel first: the bar answers the person's own scrolling only (round 5 K)
                        page.evaluate("window.dispatchEvent(new WheelEvent('wheel')); scrollTo(0, %s)" % ('document.documentElement.scrollHeight / 2' if where == 'middle' else 'document.documentElement.scrollHeight'))
                        page.wait_for_timeout(120)
                    moved = page.evaluate('scrollY') - y_was
                    b = page.evaluate(BAR)
                    t = '[bar %d %s] %s (%s)' % (w, theme, h, where)
                    # round 5 X: the bar lives on the four tab roots only; a child page slides it out of view (no taps, no focus)
                    if not page.evaluate("['today', 'leagues', 'foryou', 'watch'].includes(document.documentElement.dataset.page)"):
                        hb = page.evaluate("(() => { const n = document.getElementById('tabbar'); const r = n.getBoundingClientRect(); return { vis: getComputedStyle(n).visibility, top: Math.round(r.top), vh: innerHeight }; })()")
                        check(hb['vis'] == 'hidden' and hb['top'] >= hb['vh'], t + ': a child page has no bottom bar (%s)' % hb)
                        check(b['current'] == [tab], '%s: %s still owns the page (%s)' % (t, tab, b['current']))
                        break
                    # round 12 (B, Sofascore's floating capsule raised higher): 10 px in from each side, 18 px above the bottom, 64 px tall, rounded, with a shadow
                    check(b['pos'] == 'fixed' and abs(b['bottom'] - (b['vh'] - 18)) <= 1 and b['left'] == 10 and abs(b['width'] - (b['vw'] - 20)) <= 1 and b['height'] == 64,
                          t + ': floating bar 10 px in from the sides, 18 px above the bottom, 64 px tall (%s)' % b)
                    check(b['radius'] >= 28 and b['shadow'] and b['bg'] not in ('rgba(0, 0, 0, 0)', 'transparent'), t + ': a rounded pill with a soft shadow (%s, %s, %s)' % (b['radius'], b['shadow'], b['bg']))
                    check(all(b['icons']) and len(b['icons']) == 4, t + ': four drawn icons, no News tab (%s)' % b['icons'])
                    check(len(b['capsule']) == 1 and b['capsule'][0].startswith('1|') and 'rgba(0, 0, 0, 0)' not in b['capsule'][0], t + ': the lit tab sits in a capsule (%s)' % b['capsule'])
                    check(all(wd >= 44 and ht >= 44 for wd, ht in b['hits']), t + ': every tab keeps a 44 px target (%s, shrunk %s)' % (b['hits'], b['small']))
                    if where != 'top' and moved > 24:   # within 24 px of the top the bar stays full (barshrink TOP)
                        check(b['small'] and not any(b['labels']), t + ': scrolled down %d px, the bar is shrunk to icons (%s, labels %s)' % (moved, b['small'], b['labels']))
                    elif where != 'top' and moved < -8:
                        check(not b['small'] and all(x == 1 for x in b['labels']), t + ': scrolled up %d px, the full bar with labels (%s, %s)' % (moved, b['small'], b['labels']))
                    if where == 'top':
                        check(not b['small'] and all(x == 1 for x in b['labels']), t + ': as the page opens, the full bar with labels (%s, %s)' % (b['small'], b['labels']))
                    check(b['current'] == [tab], '%s: %s lit (%s)' % (t, tab, b['current']))
                    check(not b['over'], t + ': nothing paints over the bar (%s)' % b['over'])
                    check(not b['chrome'], t + ': no fixed piece of the page sits on the bar (%s)' % b['chrome'])
                    if where == 'top' and page.evaluate('document.documentElement.scrollHeight <= innerHeight + 2'):
                        break
            errors_clear(log, '[bar %d %s]' % (w, theme))
            ctx.close()


def bar_ownership(browser):
    """A page opened by a tap keeps the tab it was opened from (FotMob); a page opened from an address lights the tab that
    owns it, never the tab that happened to be open before (the audit: Watch lit on a team page)."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 760}, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    for start, h, want in [('#watch', '#team/nba/13', 'today'), ('#watch', '#unr', 'today'), ('#news', '#player/nba/3945274', 'today'), ('#watch', '#article/nba/990101', 'today'), ('#watch', '#recruit/girls/2027/jezelle-gg-banks', 'leagues'), ('#watch', '#stats', 'leagues'), ('#following', '#league/ncaam/standings', 'leagues'), ('#watch', '#foryou', 'foryou')]:   # round 11: league news, recruits and the old Stats addresses live under Leagues
        page.goto(BASE + start)
        settle(page)
        page.evaluate('location.hash = %r' % h)
        settle(page)
        page.wait_for_timeout(200)
        check(state(page)['current'] == [want], '[owner] %s typed while on %s lights %s (%s)' % (h, start, want, state(page)['current']))
    # a tap inside a tab keeps that tab
    page.goto(BASE + '#search')
    settle(page)
    page.fill('[data-child] .ss-in', 'luka doncic')
    page.wait_for_selector('[data-child] .sg a.sr')
    page.click('[data-child] .sg a.sr >> nth=0')
    page.wait_for_selector('.ov--qc.is-in .qc')   # round 4: the quick card first, then View profile
    page.click('.qc-btn:not(.qc-btn--p)')
    page.wait_for_timeout(400)
    settle(page)
    check(state(page)['visible'] == ['child'] and state(page)['current'] == ['today'], '[owner] a search result opened from the Search page keeps Games lit, the tab Search belongs to (%s)' % state(page)['current'])
    errors_clear(log, '[owner]')
    ctx.close()


# a live NBA Cup knockout game: ESPN's regular season series on it, the game listed in that series as not started
CUP = """(() => {
  const G = window.RVFIX.vm.game; const c = (x) => JSON.parse(JSON.stringify(x));
  const g = c(G['nba/401910201']); g.id = g.header.id = 'cup1'; g.header.note = 'NBA Cup - Quarterfinals';
  g.header.series = { title: 'Regular Season Series', summary: 'LAL leads series 1-0', homeWins: 0, awayWins: 1 };
  g.seasonSeries.games.push({ id: 'cup1', when: g.header.start, status: 'pre', home: g.header.home, away: g.header.away, homeScore: null, awayScore: null, winner: null, current: true });
  G['nba/cup1'] = g;
  const p = c(G['nba/401910201']); p.id = p.header.id = 'po1'; p.header.note = 'West First Round - Game 3'; p.header.series = { title: 'West First Round', summary: 'LAL leads series 2-0', homeWins: 0, awayWins: 2, playoff: true }; G['nba/po1'] = p;
})()"""

PCT_ROWS = r"""(() => { const rows = [...document.querySelectorAll('[data-child] .srow')].map(r => [...r.children].map(e => e.textContent.trim()));
  const by = Object.fromEntries(rows.map(r => [r[1], r])); return by; })()"""


def pct_of(m, a):
    from decimal import Decimal, ROUND_HALF_UP
    return str((Decimal(m * 100) / Decimal(a)).quantize(Decimal('0.1'), rounding=ROUND_HALF_UP)) + '%'


def game_page(browser):
    """M1, M2, B4, B6, B7, B8 and minors 1, 2, 3, 15 on the game page, at 360, 390 and 430, light and dark."""
    for w in WIDTHS:
        for theme in ['light', 'dark']:
            ctx = browser.new_context(viewport={'width': w, 'height': 760}, reduced_motion='reduce')
            ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
            log = []
            page = new_page(ctx, log)
            t = '[game %d %s]' % (w, theme)
            page.goto(BASE + '#today')
            settle(page)
            page.evaluate(INJECT)
            page.evaluate(CUP)

            # M1, round 5 stream L (Sofascore): the status sits under the score (live, final, pregame)
            for h in ['#game/nba/401910201', '#game/nba/401909952', '#game/nba/401910203']:
                go(page, h)
                o = page.evaluate("""(() => { const m = document.querySelector('[data-child] .mh-mid'); const st = m.querySelector('.mh-st'), sc = m.querySelector('.mh-score');
                  return { last: m.lastElementChild.classList.contains('mh-st'), under: st.getBoundingClientRect().top >= sc.getBoundingClientRect().bottom - 1, st: st.textContent.trim() }; })()""")
                check(o['last'] and o['under'] and o['st'], '%s %s: status under the score (%s)' % (t, h, o))

            # B8: the competition note in the header; ESPN's regular season series is not a header line; a playoff series is
            go(page, '#game/nba/cup1')
            note = page.evaluate("(document.querySelector('[data-child] .mh-note') || {}).textContent || ''").strip()
            comp = page.evaluate("(document.querySelector('[data-child] .mh-note a.mh-comp') || { getAttribute() { return null; } }).getAttribute('href')")
            check(note == 'NBA, NBA Cup - Quarterfinals' and comp == '#league/nba', t + ' the header names the competition, a link to the league (round 6 AD) (%r, %r)' % (note, comp))
            check(page.locator('[data-child] .mh-line').count() == 0, t + ' no series line for a regular season series')
            check('leads series' not in page.inner_text('[data-child] .mh'), t + ' the header never says "leads series" for the season head to head')
            go(page, '#game/nba/po1')
            check(page.evaluate("(document.querySelector('[data-child] .mh-line') || {}).textContent || ''").strip() == 'LAL leads series 2-0', t + ' a playoff series shows its line')

            # B7 and minor 15 (round 6 AC: Sofascore's Games tab, H2H): the live game in the meetings with its score, the
            # Cup game kept by "This competition", one season series line, the meetings still to come listed too
            go(page, '#game/nba/cup1/meetings')
            H2 = """(() => { const r = document.querySelector('[data-child]:not([hidden]) .stack'); const rows = [...r.querySelectorAll('.gxh-l > *')];
              return { rows: rows.map(e => ({ href: e.getAttribute('href') || (e.querySelector('a') || {}).hash || '', t: e.innerText.replace(/\\s+/g, ' ').trim() })), page: document.querySelector('[data-child]:not([hidden])').innerText,
                series: [...r.querySelectorAll('.card-aside')].map(e => e.textContent.trim()), score: document.querySelector('[data-child]:not([hidden]) .mh-score').textContent.replace(/\\s+/g, ' ').trim() }; })()"""
            h2 = page.evaluate(H2)
            cur = [x for x in h2['rows'] if x['href'].endswith('/cup1')]
            sc = re.sub(r'\s*-\s*', ' ', h2['score'])
            check(cur and all(n in cur[0]['t'] for n in sc.split()), t + ' Head to head: this game in the meetings, live, with its score (%s vs %s)' % (cur[:1], h2['score']))
            page.click('[data-child]:not([hidden]) .gm-ck >> nth=1'); page.wait_for_timeout(150)
            cup = page.evaluate(H2)
            check([x['href'] for x in cup['rows']] and all(x['href'].endswith('/cup1') for x in cup['rows']), t + ' Head to head: "This competition" keeps the NBA Cup game only (%s)' % [x['href'] for x in cup['rows']])
            page.click('[data-child]:not([hidden]) .gm-ck >> nth=1'); page.wait_for_timeout(150)
            check(not re.search(r'\d:\d\d\s*[AP]M', cur[0]['t'] if cur else 'x'), t + ' Head to head: no tip time on a live game (%s)' % (cur[:1],))
            check(h2['series'] == ['Season series: LAL leads 1-0'], t + ' one season series line, worded as the season series (%s)' % h2['series'])
            check(h2['page'].count('leads') == 1, t + ' the series is said once on the page')
            check(len(h2['rows']) >= 2 and any(re.search(r'\d:\d\d [AP]M', x['t']) and not re.search(r'\d+ - \d+', x['t']) for x in h2['rows']), t + ' meetings still to come are listed too (%s)' % [x['t'] for x in h2['rows']])

            # B6 and B4 (round 6 AC: Sofascore's Statistics): the rings read the box score's totals, made/attempts outside and
            # the percent from made and attempted in the ring, both sides; 2 pointers are field goals less threes
            go(page, '#game/nba/401909952/stats')
            rg = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .rgp')].map(e => [e.dataset.stat, ...[...e.querySelectorAll('.rgp-m')].map(x => x.textContent.trim()), ...[...e.querySelectorAll('.rg-t')].map(x => x.textContent.trim())])")
            tot = page.evaluate("['away', 'home'].map(s => window.RVFIX.vm.game['nba/401909952'].box[s].totals)")
            for i, side in [(0, 'away'), (1, 'home')]:
                T = tot[i]; fg = [int(x) for x in T['fg'].split('-')]; tp = [int(x) for x in T['tp'].split('-')]; ft = [int(x) for x in T['ft'].split('-')]
                want = {'ft': ft, 'two': [fg[0] - tp[0], fg[1] - tp[1]], 'three': tp, 'fg': fg}
                for r in rg:
                    m, a = want[r[0]]
                    check(r[1 + i] == '%d/%d' % (m, a) and r[3 + i] == '%d%%' % round(m * 100.0 / a), '%s Statistics %s %s: %s and %s from the box score %d/%d' % (t, side, r[0], r[1 + i], r[3 + i], m, a))
            check(len(rg) == 4, t + ' Statistics: four shooting rings (%d)' % len(rg))
            # the zone courts hold only shots the box score counts: made and attempts per zone never pass the box totals
            page.click('[data-child]:not([hidden]) .tes-c[data-side=away] .shz-b >> nth=1'); page.wait_for_timeout(150)
            zz = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .tes-c')].map(c => [...c.querySelectorAll('.shz-t')].map(e => e.textContent.trim()))")
            for i in [0, 1]:
                ma = [tuple(int(x) for x in z.split('/')) for z in zz[i] if re.match(r'^\d+/\d+$', z)]
                fg = [int(x) for x in tot[i]['fg'].split('-')]
                check(ma and 0 < sum(x[1] for x in ma) <= fg[1] and sum(x[0] for x in ma) <= fg[0], '%s Team Event Shotmap side %d: zones %s within box FG %s' % (t, i, ma, tot[i]['fg']))
            check(page.evaluate("!!document.querySelector('[data-child]:not([hidden]) .shz-ln circle')"), t + ' Team Event Shotmap: the court draws the hoop')

            # minor 1 (round 6 AC: the Time left chart and the Time in lead slide): the biggest lead is Team stats' Largest lead
            go(page, '#game/nba/401909952')
            bl = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .ct-s[data-slide=lead] .ct-r')].map(r => [...r.children].map(e => e.textContent.trim())).find(r => r[1] === 'Biggest lead')")
            ll = page.evaluate("(() => { const s = window.RVFIX.vm.game['nba/401909952'].teamStats.find(x => x.key === 'largestLead'); return [String(s.away.value), String(s.home.value)]; })()")
            check(bl and [bl[0], bl[2]] == ll and page.evaluate("!!document.querySelector('[data-child]:not([hidden]) .gwp-svg')"), t + ' the Time left chart, and the biggest lead is Team stats\' largest lead (%s, %s)' % (bl, ll))
            go(page, '#game/nba/401909952/plays')
            # round 5 N: Plays shows one period at a time (Sofascore), so every period is read; the team logo is the badge on
            # the player's face (or the team's own mark on a team play)
            every = page.evaluate(PBP_ALL)
            pl = {'blocks': [{'t': r['t'], 'logo': r['badge']} for r in every if re.search(r'\bblocks\b', r['t'])], 'stray': sum(1 for r in every if re.search(r"\s's\b", r['t'])),
                  'lower': sum(1 for r in every if re.match(r'^[a-z]', r['t'])), 'n': len(every)}
            check(pl['n'] == page.evaluate("window.RVFIX.vm.game['nba/401909952'].plays.length"), t + ' Plays: the periods together hold every play (%d)' % pl['n'])
            names = {'lal': ['Doncic', 'Vanderbilt', 'Kessler', 'Thybulle', 'Mamukelashvili', 'LaRavia', 'Williams', 'Sexton', 'Carr', 'Thiero'], 'atl': ['Ejiofor', 'Daniels', 'Johnson', 'McCollum', 'Okongwu', 'Alexander-Walker', 'Dort', 'Landale', 'Flemings', 'Wiggins']}
            okb = [b for b in pl['blocks'] if any(n in b['t'].split(' blocks ')[0] for n in names['lal']) == ('/lal.png' in (b['logo'] or ''))]
            check(pl['blocks'] and len(okb) == len(pl['blocks']), t + ' Plays: each block carries the team of the blocker (%d of %d)' % (len(okb), len(pl['blocks'])))
            check(pl['stray'] == 0 and pl['lower'] == 0, t + ' Plays: ESPN text tidied (%s)' % pl)

            # M2: the tab row stays pinned under the top bar; a tab tap starts the new section at the tab row
            go(page, '#game/nba/401909952')
            page.evaluate('scrollTo(0, 1400)')
            page.wait_for_timeout(250)
            pin = page.evaluate("""(() => { const top = document.querySelector('[data-child] .mh-top').getBoundingClientRect(), tabs = document.querySelector('[data-child] .mh-tabs').getBoundingClientRect();
              return { top: Math.round(top.top), tabs: Math.round(tabs.top), under: Math.round(top.bottom), mini: document.querySelector('[data-child] .gp').classList.contains('is-mini') }; })()""")
            check(pin['top'] == 0 and abs(pin['tabs'] - pin['under']) <= 1, t + ' the top bar and tab row stay pinned while scrolling (%s)' % pin)
            check(pin['mini'], t + ' the top bar shows the small score once the big one has scrolled away')
            page.click('[data-child] .mh-tabs .tab:has-text("Box score")')
            settle(page)
            page.wait_for_timeout(250)
            after = page.evaluate("""(() => { const tabs = document.querySelector('[data-child] .mh-tabs').getBoundingClientRect(); const first = document.querySelector('[data-child] .stack > *').getBoundingClientRect();
              return { hash: location.hash, tabsBottom: Math.round(tabs.bottom), first: Math.round(first.top), y: Math.round(scrollY) }; })()""")
            check(after['hash'].endswith('/box') and 0 <= after['first'] - after['tabsBottom'] <= 24, t + ' a tab tap shows the new section from its top, under the pinned tabs (%s)' % after)
            sel = page.evaluate("""(() => { const r = document.querySelector('[data-child] .mh-tabs'), s = r.querySelector('[aria-selected=true]').getBoundingClientRect(), b = r.getBoundingClientRect(); return s.left >= b.left && s.right <= b.right; })()""")
            go(page, '#game/nba/401909952/stats')
            page.wait_for_timeout(150)
            sel = page.evaluate("""(() => { const r = document.querySelector('[data-child] .mh-tabs'), s = r.querySelector('[aria-selected=true]').getBoundingClientRect(), b = r.getBoundingClientRect(); return s.left >= b.left - 1 && s.right <= b.right + 1; })()""")
            check(sel, t + ' the selected tab is never cut off at the edge of the tab row')
            check(state(page)['overflow'] <= 0, t + ' no sideways scroll')
            errors_clear(log, t)
            ctx.close()


# ---------- round 2: shell (overlays and Back, scroll, paint cost, contrast, sizes) ----------
OVL = "(() => ({ hash: location.hash, page: document.documentElement.dataset.page, open: document.querySelectorAll('.ov, .ly').length, ov: (history.state || {}).ov || null, lyOn: document.documentElement.classList.contains('ly-on') }))()"


def overlays_back(browser):
    """B1: every overlay owns a history entry. Back closes it and nothing else (same page, same address); a second Back
    leaves the page; closing in the page (Done, X) pops the entry; a link inside an overlay closes it and Back from the
    new page lands on the page under it; Forward over a closed overlay's entry stays on the page."""
    tag = '[overlays]'
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today')
    settle(page)
    go(page, '#settings')   # round 5 (stream H): the sheet under test is Settings' Open Games on (Following's Edit sheet is gone)
    sheet = 'main > section:not([hidden]) #set-league'
    # the sheet: Back
    page.click(sheet)
    page.wait_for_selector('.ov .sheet')
    page.go_back()
    page.wait_for_timeout(450)
    s = page.evaluate(OVL)
    check(s['open'] == 0 and s['hash'] == '#settings', tag + ' Back closes the sheet and stays on Settings: %r' % s)
    page.go_back()
    settle(page)
    check(page.evaluate(OVL)['hash'] == '#today', tag + ' the next Back leaves Settings')
    page.go_forward()
    settle(page)
    # Done pops the entry: the next Back leaves the page
    page.click(sheet)
    page.wait_for_selector('.ov .sheet')
    page.click('.ov .sheet-done')
    page.wait_for_timeout(450)
    check(page.evaluate(OVL)['ov'] is None, tag + ' Done closes the sheet and pops its entry')
    page.go_forward()
    page.wait_for_timeout(450)
    s = page.evaluate(OVL)
    check(s['open'] == 0 and s['hash'] == '#settings' and s['ov'] is None, tag + ' Forward over a closed sheet stays on Settings: %r' % s)
    page.go_back()
    settle(page)
    check(page.evaluate(OVL)['hash'] == '#today', tag + ' after Done, Back leaves Settings')
    # Following's Add cell (round 11 F: the Add tile of For you's follows row) opens Search over it on the Teams chip; round 12 Q2:
    # Search is a full page now (Sofascore), so Back closes it and returns to For you with nothing left open
    go(page, '#foryou')
    page.wait_for_selector('main > section:not([hidden]) .fd-ft-b')
    page.click('main > section:not([hidden]) .fd-ft-b')
    page.wait_for_selector('[data-child]:not([hidden]) .ss-page')
    page.wait_for_timeout(300)
    s = page.evaluate(OVL)
    chip = page.evaluate("(document.querySelector('[data-child]:not([hidden]) .ss-chip[aria-selected=true]') || {}).textContent")
    check(s['hash'] == '#search' and (chip or '').strip() == 'Teams', tag + ' Add on the follows row: Search opens over For you on the Teams chip: %r %r' % (s, chip))
    page.go_back()
    settle(page)
    page.wait_for_timeout(300)
    s = page.evaluate(OVL)
    check(s['open'] == 0 and s['hash'] == '#foryou' and s['ov'] is None and s.get('page', 'foryou') == 'foryou', tag + ' Back closes Search and leaves For you with nothing open: %r' % s)
    # round 10: no story circles; the clip viewer is reached from an article's highlight
    # the story viewer from an article's highlight
    page.goto(BASE + '#article/nba/12345')
    settle(page)
    hl = page.locator('[data-child] button.ce').first
    if hl.count():
        hl.click()
        page.wait_for_selector('.ly .sv')
        page.go_back()
        page.wait_for_timeout(300)
        s = page.evaluate(OVL)
        check(s['open'] == 0 and s['page'] == 'article', tag + ' Back closes the article highlight and stays on the article: %r' % s)
    # a route change by any other path closes every overlay (none outlives its page)
    page.goto(BASE + '#article/nba/12345')
    settle(page)
    hl = page.locator('[data-child] button.ce').first
    if hl.count():
        hl.click()
        page.wait_for_selector('.ly .sv')
        page.evaluate("location.hash = '#stats'")
        settle(page)
        check(page.evaluate(OVL)['open'] == 0, tag + ' a route change closes the story viewer')
    errors_clear(log, tag)
    ctx.close()


def back_keeps_place(browser):
    """M10: Back lands exactly where you were: after a full list (See all) opened from Leaders, after a child page, and
    after a game opened from a scrolled Games list."""
    for motion in ['no-preference', 'reduce']:
        tag = '[back place %s]' % motion
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion=motion)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#stats/nba')
        settle(page)
        page.wait_for_timeout(600)
        page.evaluate('scrollTo(0, 1200)')
        page.wait_for_timeout(150)
        y0 = page.evaluate('scrollY')
        page.evaluate("""(() => { const l = [...document.querySelectorAll('[data-tab=stats] a[href^="#stats/nba/"]')]; let best = l[0], bd = 1e9;
          l.forEach((a) => { const d = Math.abs(a.getBoundingClientRect().top - 400); if (d < bd) { bd = d; best = a; } }); best.click(); })()""")
        settle(page)
        check(page.evaluate('scrollY') == 0 and '/nba/' in page.evaluate('location.hash'), tag + ' See all opens at the top of the full list')
        page.evaluate('scrollTo(0, 300)')
        page.go_back()
        settle(page)
        check(y0 > 1000 and abs(page.evaluate('scrollY') - y0) <= 2, tag + ' Back from See all lands where Leaders was (%d, now %d)' % (y0, page.evaluate('scrollY')))
        page.evaluate('scrollTo(0, 900)')
        page.wait_for_timeout(150)
        y1 = page.evaluate('scrollY')
        page.evaluate("""(() => [...document.querySelectorAll('[data-tab=stats] a[href^="#player"]')].find((a) => { const r = a.getBoundingClientRect(); return r.top > 100 && r.bottom < 800; }).click())()""")
        page.wait_for_selector('.ov--qc.is-in .qc')   # round 4: the quick card first, then View profile
        page.click('.qc-btn:not(.qc-btn--p)')
        page.wait_for_timeout(400)
        settle(page)
        check(page.evaluate('location.hash').startswith('#player/'), tag + ' View profile opens the player page')
        page.evaluate('scrollTo(0, 400)')
        page.go_back()
        settle(page)
        check(abs(page.evaluate('scrollY') - y1) <= 2, tag + ' Back from a player page lands where Leaders was (%d, now %d)' % (y1, page.evaluate('scrollY')))
        go(page, '#today')
        page.evaluate('scrollTo(0, 700)')
        page.wait_for_timeout(150)
        y2 = page.evaluate('scrollY')
        page.evaluate("""(() => [...document.querySelectorAll('[data-tab=today] a[href^="#game"]')].find((a) => { const r = a.getBoundingClientRect(); return r.top > 100 && r.bottom < 800; }).click())()""")
        settle(page)
        page.go_back()
        settle(page)
        check(abs(page.evaluate('scrollY') - y2) <= 2, tag + ' Back from a game lands where Games was (%d, now %d)' % (y2, page.evaluate('scrollY')))
        errors_clear(log, tag)
        ctx.close()


BUSY_INIT = """(() => { const t = setInterval(() => { try { const d = window.RVFIX && RVFIX.vm && RVFIX.vm.today && RVFIX.vm.today.default; if (!d) return; clearInterval(t);
  for (const l of d.leagues) { if (!/ncaa/.test(JSON.stringify(l.key || l.league || l.id || ''))) continue; const g = l.games || []; if (!g.length) continue;
    const base = g.slice(); for (let i = 0; i < 120; i++) { const c = JSON.parse(JSON.stringify(base[i % base.length])); c.id = String(c.id) + 'x' + i; if (c.href) c.href = c.href + 'x' + i; g.push(c); } }
} catch (e) { window.__busyErr = String(e); } }, 5); })()"""


def busy_night(browser):
    """M7: a busy night (250 college rows) stays cheap to paint: rows off screen skip layout and paint
    (content-visibility), a card with competitions is one card per competition, no animation runs in the lists, a long
    single card has no shadow. Frame times at 4x CPU slowdown are printed with -v (p95 target under 20 ms)."""
    tag = '[busy night]'
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    ctx.add_init_script(BUSY_INIT)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today')
    settle(page)
    page.wait_for_timeout(800)
    mores = page.locator('[data-tab=today] .lc-more').count()
    check(mores >= 1, tag + ' a busy college card keeps its small conferences behind More games (%d rows)' % mores)
    for i in range(mores):   # round 4: open every More games row, so the whole night is in the page
        page.evaluate("document.querySelectorAll('[data-tab=today] .lc-more')[%d].click()" % i)
    page.wait_for_timeout(500)
    s = page.evaluate("""(() => { const rows = document.querySelectorAll('[data-tab=today] .gr');
      const big = [...document.querySelectorAll('[data-tab=today] .card')].map(c => c.getBoundingClientRect().height);
      return { rows: rows.length, cv: getComputedStyle(rows[0]).contentVisibility, split: document.querySelectorAll('[data-tab=today] .lc--split').length, one: document.querySelectorAll('[data-tab=today] section.lc--one').length, secs: document.querySelectorAll('[data-tab=today] .lc-sec').length,
        tallest: Math.max(...big), anims: document.getAnimations().filter(a => a.playState === 'running').length,
        longShadow: [...document.querySelectorAll('[data-tab=today] .card.lc.is-long')].map(c => getComputedStyle(c).boxShadow) }; })()""")
    check(s['rows'] >= 250, tag + ' 250 or more rows (%d)' % s['rows'])
    check(s['cv'] == 'auto', tag + ' match rows skip layout and paint off screen')
    check(s['split'] == 0 and s['one'] >= 3 and s['secs'] >= 2, tag + ' round 4: one card per league, its competitions as sections inside (%d cards, %d sections)' % (s['one'], s['secs']))
    check(s['anims'] == 0, tag + ' no animation runs on Games (%d)' % s['anims'])
    check(all(x == 'none' for x in s['longShadow']), tag + ' a long single card has no shadow')
    cdp = ctx.new_cdp_session(page)
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    page.evaluate("scrollTo(0, 300)")
    page.evaluate("""() => { window.__f = []; let last = performance.now(); window.__run = true; const loop = (t) => { window.__f.push(t - last); last = t; if (window.__run) requestAnimationFrame(loop); }; requestAnimationFrame(loop); }""")
    cdp.send('Input.synthesizeScrollGesture', {'x': 195, 'y': 500, 'yDistance': -6000, 'speed': 2500, 'gestureSourceType': 'touch'})
    page.wait_for_timeout(300)
    cdp.send('Input.synthesizeScrollGesture', {'x': 195, 'y': 300, 'yDistance': 6000, 'speed': 2500, 'gestureSourceType': 'touch'})
    f = page.evaluate("() => { window.__run = false; const f = window.__f.slice(2).sort((a, b) => a - b); return { n: f.length, p95: f[Math.floor(f.length * .95)], max: f[f.length - 1] }; }")
    if VERBOSE:
        print('info %s 4x CPU scroll: %d frames, p95 %.1f ms, max %.1f ms' % (tag, f['n'], f['p95'], f['max']))
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    errors_clear(log, tag)
    ctx.close()


CONTRAST = r"""(() => {
  const lum = (c) => { const m = c.match(/[\d.]+/g); if (!m) return null; const [r,g,b,a] = m.map(Number); const f = (v) => { v/=255; return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4; }; return { L: .2126*f(r)+.7152*f(g)+.0722*f(b), a: a === undefined ? 1 : a }; };
  /* round 5: the match header paints its team colours on a backing element (.gh-bg, a child of the band), not as the
     band's own background: text on it is handed to contrast() in window.__painted, which samples the painted pixels */
  window.__painted = [];
  /* round 10: the selected bottom tab sits on its brand capsule, painted by the tab's ::before */
  const bgOf = (el) => { const cap = el.closest('#tabbar a[aria-current="page"]'); if (cap) { const b = lum(getComputedStyle(cap, '::before').backgroundColor); if (b && b.a > .9) return { L: b.L, el: cap }; }
    for (let e = el; e; e = e.parentElement) { if (e.querySelector(':scope > .gh-bg') || e.classList.contains('mh-top')) return { painted: e };   /* round 5 L: the bar is see-through over the pinned band */ const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none' && !/gradient/.test(cs.backgroundImage)) return null; const b = lum(cs.backgroundColor); if (b && b.a > .9) return { L: b.L, el: e }; } return { L: lum(getComputedStyle(document.body).backgroundColor).L }; };
  const out = new Map(); const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) { const t = n.nodeValue.trim(); if (!t) continue; const el = n.parentElement; if (!el || el.closest('[hidden],.tc,[style*="--team"],.wv,.ly,svg,.vh,.sr-only,.hl-d,.ce-d')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity < .9) continue;
    const fg = lum(cs.color); if (!fg || fg.a < .9) continue; const bg = bgOf(el); if (!bg) continue;
    const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && +cs.fontWeight >= 700);
    if (bg.painted) { window.__painted.push({ k: (typeof el.className === 'string' ? el.className : el.tagName) + ' ' + cs.color, t: t.slice(0, 24), L: fg.L, big, r: [r.left, r.top, r.right, r.bottom] }); continue; }
    const c = (Math.max(fg.L, bg.L) + .05) / (Math.min(fg.L, bg.L) + .05);
    if (c < (big ? 3 : 4.5)) { const k = (el.className && el.className.baseVal === undefined ? el.className : el.tagName) + ' ' + cs.color; if (!out.has(k)) out.set(k, t.slice(0, 24) + ' ' + c.toFixed(2)); } }
  return [...out.entries()];
})()"""


def contrast(browser):
    """Minor 11 and 12: every visible word on the main screens reads at 4.5:1 or more (3:1 for large text) in light and
    dark (text on team colour and on pictures is the colour rule's and is left out); the dark bottom bar lights the
    selected tab white."""
    for dark in [False, True]:
        tag = '[contrast %s]' % ('dark' if dark else 'light')
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, color_scheme='dark' if dark else 'light', reduced_motion='reduce')
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today')
        settle(page)
        for h in ['#today', '#stats', '#stats/news', '#stats/injuries', '#following', '#following/news', '#stats/nba', '#standings', '#search', '#settings', '#game/nba/401909952', '#game/nba/401909952/box', '#game/nba/401910203', '#team/nba/13', '#player/nba/3945274']:
            go(page, h)
            for y in [0, 900]:
                page.evaluate('scrollTo(0, %d)' % y)
                page.wait_for_timeout(120)
                low = page.evaluate(CONTRAST)
                check(not low, '%s %s at %d: no text under 4.5:1 %s' % (tag, h, y, low))
                painted = [p for p in page.evaluate('window.__painted || []') if p['r'][3] > 0 and p['r'][1] < 844]
                if painted:   # text on the header's painted team colours: read the pixels behind it with the text hidden
                    from PIL import Image
                    import io
                    page.add_style_tag(content='.gh-p, .gh-p * { color: transparent !important; text-shadow: none !important; } .gh-p img, .gh-p svg { visibility: hidden !important; }')
                    img = Image.open(io.BytesIO(page.screenshot())).convert('RGB')
                    page.evaluate("document.head.lastElementChild.remove()")
                    sx = img.width / 390.0; bad = []
                    for p in painted:
                        l, tp, rr, bb = p['r']; worst = 99
                        for x in [l + 1, (l + rr) / 2, rr - 1]:
                            for yy in [tp + 1, (tp + bb) / 2, bb - 1]:
                                px = img.getpixel((min(img.width - 1, max(0, int(x * sx))), min(img.height - 1, max(0, int(yy * sx)))))
                                L = _lum(px); worst = min(worst, (max(L, p['L']) + 0.05) / (min(L, p['L']) + 0.05))
                        if worst < (3 if p['big'] else 4.5):
                            bad.append([p['k'], '%s %.2f' % (p['t'], worst)])
                    check(not bad, '%s %s at %d: text on the painted header holds 4.5:1 %s' % (tag, h, y, bad[:6]))
        # round 5 K: the floating bar. The lit tab is the accent on its capsule, the others grey on the pill; the band's
        # words (Search RIVL, the tab rows on the band) on the band colour. Each at 4.5:1 or more, light and dark.
        for h in ['#today', '#stats', '#following', '#watch']:
            go(page, h)
            pairs = page.evaluate("""(() => { const P = (c) => { const m = c.match(/[\\d.]+/g).map(Number); return m; };
              const L = (c) => { const [r, g, b] = P(c).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
              const over = (fg, bg) => { const f = P(fg), b = P(bg); const a = f.length > 3 ? f[3] : 1; return 'rgb(' + [0, 1, 2].map(i => Math.round(f[i] * a + b[i] * (1 - a))).join(', ') + ')'; };
              const R = (fg, bg) => { const a = L(over(fg, bg)), b = L(bg); return Math.round(100 * (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) / 100; };
              const bar = document.getElementById('tabbar'); const pill = getComputedStyle(bar, '::before').backgroundColor; const out = [];
              for (const a of bar.querySelectorAll('a')) { const on = a.getAttribute('aria-current') === 'page'; const bg = on ? getComputedStyle(a, '::before').backgroundColor : pill;
                out.push(['bar ' + a.dataset.tab, R(getComputedStyle(a.querySelector('.tab-label')).color, bg)]); }
              const sec = document.querySelector('#main > section:not([hidden])'); const tb = sec.querySelector('.topb'); if (!tb) return out;   /* round 5 X: Watch has no band */
              const band = getComputedStyle(tb).backgroundColor;
              out.push(['Search RIVL', R(getComputedStyle(tb.querySelector('.topb-ph')).color, getComputedStyle(tb.querySelector('.topb-sf')).backgroundColor)]);
              for (const t of sec.querySelectorAll('.topb-tabs .tab')) out.push(['band tab ' + t.textContent.trim(), R(getComputedStyle(t).color, band)]);
              /* round 5 X: the league strip on the band, the selected one on its darker tab */
              for (const t of sec.querySelectorAll('.topb .ls-i')) out.push(['strip ' + t.textContent.trim(), R(getComputedStyle(t.querySelector('.ls-l')).color, t.getAttribute('aria-selected') === 'true' ? over(getComputedStyle(t).backgroundColor, band) : band)]);
              return out; })()""")
            low = [p for p in pairs if p[1] < 4.5]
            check(not low, '%s %s: the bar and the band read at 4.5:1 or more %s' % (tag, h, low or pairs[:3]))
        errors_clear(log, tag)
        ctx.close()


def safe_area(browser):
    """Minor 21: in full-screen mode (a 59 px status bar) nothing tappable or titled sits under the status bar: the Games
    top bar, the News, Stats, Search and Settings titles, the match header, bands, the article and Unrivaled."""
    tag = '[safe area]'
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    cdp = ctx.new_cdp_session(page)
    try:
        cdp.send('Emulation.setSafeAreaInsetsOverride', {'insets': {'top': 59, 'bottom': 34, 'left': 0, 'right': 0}})
    except Exception as e:   # an older Chrome cannot emulate the status bar
        print('skip %s %s' % (tag, e))
        ctx.close()
        return
    page.goto(BASE + '#today')
    settle(page)
    for h in ['#today', '#stats', '#stats/news', '#search', '#settings', '#game/nba/401909952', '#team/nba/13', '#player/nba/3945274', '#article/nba/12345', '#unr', '#following', '#following/news', '#watch']:
        go(page, h)
        if h.startswith('#following'):
            page.evaluate('scrollTo(0, 0)'); page.wait_for_timeout(150)   # Following opens at today; its band is at the top of the page
        top = page.evaluate("""(() => { const sec = [...document.querySelectorAll('#main > section')].find(s => !s.hidden); let top = 1e9, who = '';
          for (const e of sec.querySelectorAll('a, button, h1:not(.vh), .topb-sf, .tab')) { const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
            const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue; if (r.top < top) { top = r.top; who = String(e.className || e.tagName); } }
          return [Math.round(top), who.slice(0, 30)]; })()""")
        check(top[0] >= 59, '%s %s: the top bar clears the status bar (%s)' % (tag, h, top))
    errors_clear(log, tag)
    ctx.close()


SMALL = r"""(() => { const out = new Map(); const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) { const t = n.nodeValue.trim(); if (!t) continue; const el = n.parentElement; if (!el || el.closest('[hidden],.vh')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    let fs = parseFloat(getComputedStyle(el).fontSize); const svg = el.closest('svg'); if (svg) { const vb = svg.viewBox && svg.viewBox.baseVal; if (vb && vb.width) fs = fs * svg.getBoundingClientRect().width / vb.width; }
    if (fs < 9.95) { const k = (typeof el.className === 'string' ? el.className : el.tagName) + ' ' + fs.toFixed(1); if (!out.has(k)) out.set(k, t.slice(0, 20)); } }
  return [...out.entries()]; })()"""


def small_text(browser):
    """Minor 18: no word or figure under 10 px (round 5 stream S: Sofascore's smallest text, its bottom bar labels) on any screen at 360 wide, text inside icons measured at its drawn size
    (the calendar icon's day number was 8.5 px and is gone)."""
    tag = '[small text]'
    ctx = browser.new_context(viewport={'width': 360, 'height': 780}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today')
    settle(page)
    for h in ['#today', '#news', '#news/injuries', '#stats', '#stats/nba', '#standings', '#search', '#settings', '#watch', '#game/nba/401909952', '#game/nba/401909952/box',
              '#game/nba/401909952/plays', '#game/nba/401909952/shots', '#game/nba/401909952/stats', '#game/nba/401909952/meetings', '#game/nba/401910203',
              '#team/nba/13', '#team/nba/13/games', '#player/nba/3945274', '#player/nba/3945274/gamelog', '#article/nba/12345', '#unr', '#recruit/girls/2028/sydney-douglas']:
        go(page, h)
        small = page.evaluate(SMALL)
        check(not small, '%s %s: nothing under 10 px (Sofascore\'s smallest, its bottom bar labels) %s' % (tag, h, small))
    errors_clear(log, tag)
    ctx.close()


def unrivaled_header(browser):
    """Minor 19: an Unrivaled game opens on the same match header as every game (logos, names, the centre column), its
    names lead to the club pages."""
    tag = '[unrivaled header]'
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#unr')
    settle(page)
    page.wait_for_selector('[data-child] a[href^="#unr/game/"]')
    go(page, page.get_attribute('[data-child] a[href^="#unr/game/"]', 'href'))
    s = page.evaluate("""(() => ({ mh: document.querySelectorAll('[data-child] .mh-top, [data-child] .mh-row').length, teams: [...document.querySelectorAll('[data-child] .mh-team')].map(a => a.getAttribute('href')),
      mid: !!document.querySelector('[data-child] .mh-mid .mh-score') }))()""")
    check(s['mh'] == 2 and s['mid'], tag + ' the match header: %r' % s)
    check(len(s['teams']) == 2 and all(h and h.startswith('#unr/club/') for h in s['teams']), tag + ' the names lead to the club pages: %r' % s['teams'])
    errors_clear(log, tag)
    ctx.close()


def game_minors(browser):
    """Minors 5, 6, 7, 10, 16 on the game page: a play tagged "[Lakers]" carries the Lakers' mark; the box score shows a
    soft right edge while it can scroll; Team stats puts each logo over its own column; Game flow's largest lead agrees
    with Team stats; head to head rows use short names on one line at 360."""
    tag = '[game minors]'
    ctx = browser.new_context(viewport={'width': 360, 'height': 780}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#game/nba/401909952/plays')
    settle(page)
    ev = [r for r in page.evaluate(PBP_ALL) if 'REF-INITIATED REVIEW' in r['t']]   # round 5 N: one period at a time, so every period is read
    s = {'n': len(ev), 'marked': sum(1 for r in ev if r['mark']), 'tag': sum(1 for r in ev if '[' in r['t'])}
    check(s['n'] > 0 and s['marked'] == s['n'] and s['tag'] == 0, tag + ' minor 5: a play tagged with its team carries the mark, the tag dropped: %r' % s)
    go(page, '#game/nba/401909952/box')
    page.click('[data-child]:not([hidden]) .bx-tg'); page.wait_for_timeout(150)   # round 6 AC: Detailed view is the wide table
    bg = page.evaluate("getComputedStyle(document.querySelector('[data-child]:not([hidden]) .bx-sc')).backgroundImage")
    sc = page.evaluate("(() => { const e = document.querySelector('[data-child]:not([hidden]) .bx-sc'); return e.scrollWidth > e.clientWidth; })()")
    check(sc and bg.count('gradient') == 2, tag + ' minor 6: the wide box score shows its scroll edge (%s)' % bg[:60])
    page.click('[data-child]:not([hidden]) .bx-tg')
    go(page, '#game/nba/401909952/stats')
    # minor 7 (round 6 AC: Sofascore's bars): each team's number sits on its own side of the label, the away team left
    s = page.evaluate("""(() => { const rows = [...document.querySelectorAll('[data-child]:not([hidden]) .cb-r')]; const out = rows.map(r => { const v = r.querySelectorAll('.cb-v'), l = r.querySelector('.cb-l').getBoundingClientRect(), b = r.querySelector('.cb-bar').getBoundingClientRect();
        const a = v[0].getBoundingClientRect(), h = v[1].getBoundingClientRect(); return a.right <= l.left + 1 && h.left >= l.right - 1 && Math.abs(a.left - b.left) < 24 && Math.abs(h.right - b.right) < 24; });
      const lead = rows.find(r => r.dataset.stat === 'biggestLead'); return { n: rows.length, ok: out.every(Boolean), lead: lead ? [...lead.querySelectorAll('.cb-v')].map(e => e.textContent.trim()) : null }; })()""")
    check(s['n'] >= 8 and s['ok'], tag + ' minor 7: each number sits over its own side: %r' % s)
    ll = page.evaluate("(() => { const s = window.RVFIX.vm.game['nba/401909952'].teamStats.find(x => x.key === 'largestLead'); return [String(s.away.value), String(s.home.value)]; })()")
    check(s['lead'] == ll, tag + ' minor 10: Statistics biggest lead %s is Team stats largest lead %s' % (s['lead'], ll))
    go(page, '#game/nba/401909952/meetings')
    s = page.evaluate("""(() => [...document.querySelectorAll('[data-child]:not([hidden]) .gxh-l .gr-n')].map(e => [e.textContent.trim(), e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5]))()""")
    check(s and not any(w for _, w in s) and not any((' Men' in n or ' Women' in n) for n, _ in s), tag + ' minor 16: head to head names short, one line: %r' % s[:4])
    errors_clear(log, tag)
    ctx.close()


HIT = r"""(() => { const out = []; const sel = '.pill, .seg-i, .seg-menu, .fb, .sheet-done, .wt-tab, .lc-sh, a.lr, .ib, .tab, .hide-p, a.gr, .mh-team';
  for (const el of document.querySelectorAll(sel)) { const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.top < 60 || r.bottom > innerHeight - 60 || r.left < 0 || r.right > innerWidth) continue;
    if (el.closest('[hidden]')) continue; const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    { const top = document.elementFromPoint(cx, cy); if (top && !el.contains(top) && top !== el && top.closest('[data-reveal], .eh, .fw-head, .fy-head, .games-top, .rh')) continue; }   /* round 10: a row passing under a pinned header is not a small target */
    const hit = (y) => { const e = document.elementFromPoint(cx, y); return !!e && (e === el || el.contains(e)); };
    let up = 0, dn = 0; while (up < 30 && hit(cy - up - 1)) up++; while (dn < 30 && hit(cy + dn + 1)) dn++;
    const h = up + dn + 1; if (h < 43.5) out.push((typeof el.className === 'string' ? el.className : el.tagName).slice(0, 30) + ' ' + Math.round(h) + ' "' + (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 16) + '"'); }
  return [...new Set(out)].slice(0, 12); })()"""


def tap_targets(browser):
    """M9: every pill, segment, Follow button, conference header, list row, icon button, tab and match row takes a tap
    over at least 44 px of height (measured by what the finger lands on, so an invisible extension counts), at 360 and
    390, the filter sheet's Done included."""
    for w, hgt in [(360, 780), (390, 844)]:
        tag = '[tap targets %d]' % w
        ctx = browser.new_context(viewport={'width': w, 'height': hgt}, is_mobile=True, has_touch=True, reduced_motion='reduce')
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today')
        settle(page)
        for h in ['#today', '#stats', '#stats/news', '#stats/injuries', '#league/nba', '#league/nba/stats', '#league/ncaam/standings', '#foryou', '#following', '#following/news', '#standings', '#search', '#game/nba/401909952', '#game/nba/401909952/plays', '#team/nba/13', '#player/nba/3945274', '#watch']:
            go(page, h)
            small = page.evaluate(HIT)
            check(not small, '%s %s: hit areas 44 px or more %s' % (tag, h, small))
        # round 5 K: the band's search field and Settings, and each bottom tab full and shrunk, take a 44 by 44 px tap
        go(page, '#today')
        BOX = """((sel) => [...document.querySelectorAll(sel)].filter(e => !e.closest('[hidden]')).map(el => { const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === el || el.contains(e)); }; let u = 0, d = 0, l = 0, rr = 0;
          while (u < 40 && hit(cx, cy - u - 1)) u++; while (d < 40 && hit(cx, cy + d + 1)) d++; while (l < 60 && hit(cx - l - 1, cy)) l++; while (rr < 60 && hit(cx + rr + 1, cy)) rr++;
          return [(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 12), u + d + 1, l + rr + 1]; }))"""
        for sel in ['main > section:not([hidden]) .topb .topb-sf', 'main > section:not([hidden]) .topb .ib', '#tabbar a']:
            got = page.evaluate('%s(%r)' % (BOX, sel))
            check(got and all(hh >= 43.5 and ww >= 43.5 for _, hh, ww in got), '%s %s: 44 by 44 px or more %s' % (tag, sel, got))
        page.wait_for_timeout(500); page.evaluate("window.dispatchEvent(new WheelEvent('wheel')); scrollTo(0, 50)"); page.wait_for_timeout(60); page.evaluate("window.dispatchEvent(new WheelEvent('wheel')); scrollTo(0, 400)"); page.wait_for_timeout(400)
        got = page.evaluate('%s(%r)' % (BOX, '#tabbar a'))
        check(page.evaluate("document.documentElement.dataset.bar") == 's' and got and all(hh >= 43.5 and ww >= 43.5 for _, hh, ww in got), '%s the shrunk bar: every tab still 44 by 44 px %s' % (tag, got))
        go(page, '#settings')   # round 5 (stream H): a sheet's Done, on Settings' Open Games on (Following's Edit sheet is gone)
        page.click('main > section:not([hidden]) #set-league')
        page.wait_for_selector('.ov .sheet')
        page.wait_for_timeout(300)
        d = page.evaluate("""(() => { const el = document.querySelector('.ov .sheet-done'); const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          const hit = (y) => { const e = document.elementFromPoint(cx, y); return !!e && (e === el || el.contains(e)); }; let up = 0, dn = 0;
          while (up < 30 && hit(cy - up - 1)) up++; while (dn < 30 && hit(cy + dn + 1)) dn++; return up + dn + 1; })()""")
        check(d >= 43.5, '%s a sheet\'s Done takes a tap over %d px' % (tag, d))
        page.keyboard.press('Escape')
        errors_clear(log, tag)
        ctx.close()

# ---------- audit round 2 at phone widths: Games, News, Search, Settings (fix-r2 feeds) ----------
R2_NAMES = r"""(() => { const cut = (e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1;
  const q = (s) => [...document.querySelectorAll(s)].filter(e => !e.closest('[hidden]'));
  return { cut: q('.gr-n, .sty-name, .pc-name, .tt-name').filter(cut).map(e => e.textContent.trim()),
    wrap: q('[data-tab=today] .gr-n').every(e => getComputedStyle(e).whiteSpace === 'nowrap'),
    mids: [...new Set(q('[data-tab=today] .lc .gr .gr-ts').map(e => Math.round(e.getBoundingClientRect().left)))],
    stories: q('.sty-name').map(e => e.textContent.trim()) }; })()"""


def r2_feeds(browser):
    """Fix round 2 (Games, News, Search, Settings): B2 the Hide scores switch inside its card and tappable at every width;
    M1 names wrap to two lines before a cut, the centre column lines up; M3 a failed feed is never "no games" (?fx=real);
    minors 1 to 4, 9, 13, 17; M9 44 px touch on pills and Settings segments."""
    for w, theme in [(360, 'light'), (390, 'dark'), (430, 'light')]:
        t = '[r2 feeds %d %s]' % (w, theme)
        ctx = browser.new_context(viewport={'width': w, 'height': {360: 780, 390: 844, 430: 932}[w]}, device_scale_factor=3, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        # B2: every Settings row inside its card; the switch hit-tests and toggles
        page.goto(BASE + '#settings')
        settle(page)
        out = page.evaluate("""(() => { const bad = []; document.querySelectorAll('[data-child] .set').forEach(c => { const cr = c.getBoundingClientRect();
          c.querySelectorAll('button, label, a, .tg-s, .ck-c, .seg').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && (r.right > cr.right + 0.5 || r.left < cr.left - 0.5)) bad.push(c.id + ' ' + e.className); }); }); return bad; })()""")
        check(not out, t + ' every Settings row sits inside its card (%s)' % out[:4])
        page.evaluate("document.getElementById('set-scores').scrollIntoView({ block: 'center' })")
        page.wait_for_timeout(150)
        sw = page.evaluate("""(() => { const s = document.querySelector('#set-scores .tg-s').getBoundingClientRect(); const e = document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2);
          return { x: s.left + s.width / 2, y: s.top + s.height / 2, inView: s.right <= innerWidth && s.width > 30, hit: !!(e && e.closest('#set-scores .tg')), on: document.querySelector('#set-scores .tg-in').checked }; })()""")
        check(sw['inView'] and sw['hit'], t + ' the Hide scores switch is visible and takes the tap (%s)' % sw)
        page.mouse.click(sw['x'], sw['y'])
        page.wait_for_timeout(200)
        check(page.evaluate("document.querySelector('#set-scores .tg-in').checked") != sw['on'], t + ' a tap on the switch changes Hide scores')
        page.mouse.click(sw['x'], sw['y'])
        page.wait_for_timeout(200)
        seg = page.evaluate("""(() => { const b = document.querySelector('#set-look .seg-i').getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2 - 20); const f = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2 + 20);
          return !!(e && e.closest('.seg-i')) && !!(f && f.closest('.seg-i')); })()""")
        check(seg, t + ' each theme option answers a 44 px tall touch (M9)')
        errors_clear(log, t + ' settings')
        # M1 on Games: long names on two lines, nothing cut, every centre column on one line
        go(page, '#today')
        page.wait_for_selector('[data-tab=today] .lc .gr')
        nm = page.evaluate(R2_NAMES)
        check(not nm['cut'], t + ' no name cut on Games (%s)' % nm['cut'])
        check(nm['wrap'], t + ' a name stays on one line (round 10: the one game row; a long one steps down a size, never "South C...")')
        check(len(nm['mids']) == 1, t + ' every row lines its team column up on one line (round 10) (%s)' % nm['mids'])
        go(page, '#following')
        page.wait_for_selector('[data-tab=foryou] .topb')
        check(page.locator('[data-tab=foryou] .sty').count() == 0, t + ' no story circles on For you, where Following went (round 10, 11)')
        go(page, '#today')
        page.wait_for_selector('[data-tab=today] .lc .gr')
        hit = page.evaluate("""(() => { const p = document.querySelector('[data-tab=today] .pills .pill').getBoundingClientRect(); const a = document.elementFromPoint(p.left + 8, p.top - 5), b = document.elementFromPoint(p.left + 8, p.bottom + 5);
          return !!(a && a.closest('.pill')) && !!(b && b.closest('.pill')); })()""")
        check(hit, t + ' a league pill answers a 44 px tall touch (M9)')
        # minor 3: Hide all, then a league with no games: its card is open with its note, no Show all on an empty card
        page.click('[data-tab=today] .ha, [data-tab=today] button:has-text("Hide all")')
        page.wait_for_timeout(150)
        go(page, '#today/wnba')
        page.wait_for_timeout(300)
        wn = page.evaluate("(() => { const c = document.querySelector('[data-tab=today] section.lc'); return c ? { open: c.querySelector('.lc-h').getAttribute('aria-expanded'), body: !!c.querySelector('.lc-b'), all: document.querySelector('[data-tab=today] .stack').innerText } : null; })()")
        check(wn is None or (wn['open'] in ('true', None) and wn['body'] and 'Show all' not in wn['all']), t + ' an empty league card is never collapsed behind Show all (%s)' % (wn and wn['open']))
        go(page, '#today')
        page.click('[data-tab=today] button:has-text("Show all")') if page.locator('[data-tab=today] button:has-text("Show all")').count() else None
        # minor 4: the pill count matches what is shown (a league all in Following keeps its card)
        cnt = page.evaluate("""(() => { const pills = Object.fromEntries([...document.querySelectorAll('[data-tab=today] .pills .pill')].map(p => [p.querySelector('span:not(.lp-n):not(.live-dot)').textContent, +(p.querySelector('.lp-n') || {}).textContent || 0]));
          const cards = [...document.querySelectorAll('[data-tab=today] section.lc')].map(c => c.getAttribute('aria-label')); return { pills, cards }; })()""")
        CARD = {'NCAAM': "Men's college", 'NCAAW': "Women's college"}   # round 4: short names on the pills
        lost = [k for k, n in cnt['pills'].items() if k != 'All' and n and CARD.get(k, k) not in cnt['cards']]
        check(not lost, t + ' every league with games on its pill has a card (%s)' % lost)
        # minor 1: yesterday shows no live state on My teams or My players
        page.click('[data-tab=today] .dsw-a >> nth=0')   # round 5 G: the day pill's left arrow is Yesterday
        settle(page)
        page.wait_for_timeout(300)
        lv = page.evaluate("[...document.querySelectorAll('[data-tab=today] .gr--live, [data-tab=today] .pills .live-dot, [data-tab=today] .livep.is-on')].length")
        check(lv == 0 and page.evaluate("document.querySelector('[data-tab=today] .dsw-l').textContent.trim()") == 'Yesterday', t + ' Yesterday: no live row, no live dot on a pill, Live pill off (%d)' % lv)
        page.click('[data-tab=today] .dsw-a >> nth=1')
        settle(page)
        errors_clear(log, t + ' games')
        # minor 13: no grey box for a story with no picture
        go(page, '#leagues/recruits')   # round 6 AA: the news list rows live on the Games tab's LEAGUES side (High school recruits' stories)
        page.wait_for_selector('[data-tab=today] .na-row')
        nw = page.evaluate("({ none: document.querySelectorAll('[data-tab=today] .is-none').length, tint: document.querySelectorAll('[data-tab=today] .na-tint .logo').length })")
        check(nw['none'] == 0 and nw['tint'] > 0, t + ' news rows with no picture show the team logo on a tint, never a grey box (%s)' % nw)
        # M1 and minor 17 in Search: names wrap; Duke shows record and next game for Men and Women
        go(page, '#search')
        page.fill('[data-child] .ss-in', 'Duke')
        page.wait_for_selector('[data-child] .sp-c', timeout=8000)
        page.wait_for_timeout(800)
        bare = page.evaluate("[...document.querySelectorAll('[data-child] .sp-c')].map(c => (c.querySelector('.sp-st') || {}).textContent || '')")
        check(len(bare) == 2 and all(bare), t + ' Search "Duke": neither card is bare when ESPN has no women\'s record yet (%s)' % bare)
        # the women's team with a record and a next game (the sample has none yet): both cards show them
        page.fill('[data-child] .ss-in', '')
        page.evaluate("""(() => { const d = RVFIX.vm.search.duke; let men = null; const walk = (o, f) => { if (!o || typeof o !== 'object') return; f(o); Object.values(o).forEach((v) => walk(v, f)); };
          walk(d, (o) => { if (o.team && o.team.gender === 'Men' && o.next && 'record' in o) men = men || o; });
          walk(d, (o) => { if (o.team && o.team.gender === 'Women' && 'record' in o && !o.record && men) { o.record = { text: '7-2', wins: 7, losses: 2 }; o.next = JSON.parse(JSON.stringify(men.next)); o.state = 'upcoming'; } }); })()""")
        page.fill('[data-child] .ss-in', 'duke')   # another spelling: a fresh answer, not the cached one
        page.wait_for_selector('[data-child] .sp-c', timeout=8000)
        page.wait_for_timeout(1500)
        sp = page.evaluate("[...document.querySelectorAll('[data-child] .sp-c')].map(c => ({ l: c.querySelector('.sp-l').textContent, rec: (c.querySelector('.sp-rec') || {}).textContent || '', st: (c.querySelector('.sp-st') || {}).textContent || '' }))")
        check(len(sp) == 2 and all(re.search(r'\d+-\d+', x['rec']) and x['st'] for x in sp), t + ' Search "Duke": Men and Women both show a record and the next game (%s)' % sp)
        page.fill('[data-child] .ss-in', 'South Carolina')
        page.wait_for_timeout(1800)
        cut = page.evaluate("[...document.querySelectorAll('[data-child] .mr-n, [data-child] .sr-name, [data-child] .lr-title')].filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)")
        check(not cut, t + ' no name cut in Search results (%s)' % cut)
        check(state(page)['overflow'] <= 0, t + ' no sideways scroll')
        errors_clear(log, t + ' news and search')
        ctx.close()
    # M3: real ESPN answers where the WNBA and college scoreboards 404
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE.replace('fx=1', 'fx=real') + '#today')
    page.wait_for_function('window.RVREAL && window.RV', timeout=15000)
    page.wait_for_selector('[data-tab=today] .fail', timeout=15000)
    page.wait_for_timeout(500)
    m3 = page.evaluate("""(() => { const s = document.querySelector('[data-tab=today] .stack'); const cards = [...s.querySelectorAll('section.lc')].map(c => [c.getAttribute('aria-label'), (c.querySelector('.fail-t') || {}).textContent || null, !!c.querySelector('.fail-b')]);
      return { cards, text: s.innerText, misses: RVREAL.misses.filter(u => /scoreboard/.test(u)).length,
        pills: [...document.querySelectorAll('[data-tab=today] .pills .pill')].map(p => [p.textContent.trim(), p.classList.contains('is-dim')]) }; })()""")
    failed = [c for c in m3['cards'] if c[1]]
    check(m3['misses'] > 0 and len(failed) >= 1, '[r2 M3] the scoreboards that 404 show their cards (%s)' % m3['cards'])
    check(all(re.match(r"^Could not load .+ games$", c[1]) and c[2] for c in failed), '[r2 M3] each says Could not load ... games with Try again (%s)' % failed)
    quiet = [ln for ln in m3['text'].split('\n') if 'no games' in ln]
    check(not any(re.search(r"WNBA|college", ln) for ln in quiet), '[r2 M3] a failed feed is never called no games (%s)' % quiet)
    check(not any(d for name, d in m3['pills'] if name.startswith(('WNBA', "Men's", "Women's"))), '[r2 M3] a failed league pill is not dimmed as empty (%s)' % m3['pills'])
    n0 = len(failed)
    page.click('[data-tab=today] .fail-b >> nth=0')
    page.wait_for_timeout(1500)
    check(page.locator('[data-tab=today] .fail').count() == n0, '[r2 M3] Try again asks again and keeps the card while the feed still fails')
    errors_clear([x for x in log if 'external request' not in x], '[r2 M3]')
    ctx.close()


SCORES = r"""(() => { const sec = [...document.querySelectorAll('#main > section')].find(x => !x.hidden); if (!sec) return {err: 'no section'};
  const clone = sec.cloneNode(true); clone.querySelectorAll('[hidden]').forEach(e => e.remove());
  clone.querySelectorAll('td, th, span, b, p, div').forEach(e => e.append(' | '));   /* table cells are separate numbers ("9-11", "22-5") */
  const t = clone.textContent.replace(/\\s+/g, ' ');
  const hits = [...t.matchAll(/(\d{2,3})\s?-\s?(\d{2,3})/g)].filter(m => +m[1] >= 40 && +m[2] >= 40).map(m => m[0]);
  const wl = [...t.matchAll(/\b[WL] \d{2,3}-\d{2,3}/g)].map(m => m[0]);
  return { hits: hits.slice(0, 6), wl: wl.slice(0, 6), shows: sec.querySelectorAll('.sc-show').length,
    lost: sec.querySelectorAll('.gr-tm.is-lost, .h2-t.is-lost, .gr-v.is-lost').length, pills: sec.querySelectorAll('.gl-p, .tf-p.fc--W, .tf-p.fc--L, .gr-wl--W, .gr-wl--L, .cl-r').length,
    mh: sec.querySelectorAll('.mh-score').length }; })()"""


def hide_scores(browser):
    """Settings, Hide scores (blocker): with it on, no final's score shows on Games rows, My teams, My players, the game
    header and Summary, the team's Overview and Games, the player's last 5 and game log, search answers and article game
    cards; each hidden game carries "Tap to show score", which shows that one game for the session."""
    tag = '[hide scores]'
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    ctx.add_init_script("""if (!sessionStorage.getItem('t:init')) { sessionStorage.setItem('t:init', '1');
      localStorage.setItem('hw:app:prefs', JSON.stringify({ hideScores: true }));
      localStorage.setItem('hw:favs', JSON.stringify({ nba: ['13'] }));
      localStorage.setItem('hw:v5:players', JSON.stringify([{ lk: 'nba', id: '3945274', name: 'Luka Doncic', short: 'L. Doncic', team: 'LAL', teamId: '13' }])); }""")
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today')
    settle(page)
    check(page.evaluate("document.documentElement.classList.contains('hide-scores')"), tag + ' class hide-scores on <html>')
    screens = ['#today', '#team/nba/13', '#team/nba/13/games', '#player/nba/3945274', '#player/nba/3945274/gamelog',
               '#game/nba/401909952', '#game/nba/401909952/box', '#game/nba/401909952/meetings', '#article/nba/50446131', '#article/nba/12345']
    for h in screens:
        go(page, h)
        page.wait_for_timeout(300)
        s = page.evaluate(SCORES)
        check(not s.get('err') and not s['hits'] and not s['wl'] and not s['lost'] and not s['pills'] and not s['mh'], tag + ' %s: no result shows: %r' % (h, s))
        if h in ('#today', '#team/nba/13/games', '#player/nba/3945274/gamelog', '#game/nba/401909952'):
            check(s['shows'] > 0, tag + ' %s: a hidden game offers "Tap to show score" (%d)' % (h, s['shows']))
    # search: a team's answer and its games
    go(page, '#search')
    page.fill('[data-child] .ss-in', 'lakers')
    page.keyboard.press('Enter')
    page.wait_for_timeout(1200)
    s = page.evaluate(SCORES)
    check(not s['hits'] and not s['wl'] and not s['lost'], tag + ' search "lakers": no result shows: %r' % s)
    # reveal one game on the game page: its score comes back, and the Games row of that game too, and only that one
    go(page, '#game/nba/401909952')
    page.click('[data-child]:not([hidden]) .mh .sc-show')
    page.wait_for_timeout(300)
    s = page.evaluate(SCORES)
    check(s['mh'] == 1 and s['hits'], tag + ' tap to show: the game header shows the score: %r' % s)
    check(page.evaluate("!!document.querySelector('[data-child]:not([hidden]) .gp .stack .card') && !document.querySelector('[data-child]:not([hidden]) .sc-hid')"), tag + ' tap to show: the Summary is back')
    go(page, '#today')
    page.wait_for_timeout(300)
    before = page.evaluate("document.querySelectorAll('[data-tab=today] .sc-show').length")
    row = page.evaluate("(() => { const a = document.querySelector('[data-tab=today] a.gr .sc-show'); const r = a.closest('a.gr'); r.setAttribute('data-t', '1'); return r.dataset.game; })()")
    h0 = page.evaluate("location.hash")
    page.click('[data-tab=today] a.gr[data-t] .sc-show')
    page.wait_for_timeout(300)
    after = page.evaluate("(() => { const r = document.querySelector('[data-tab=today] a.gr[data-game=\"%s\"]'); return { n: document.querySelectorAll('[data-tab=today] .sc-show').length, text: r ? [...r.querySelectorAll('.gr-v')].map(e => e.textContent).join(' - ') : '', hash: location.hash }; })()" % row)
    import re as _re
    check(after['hash'] == h0, tag + ' tap to show does not open the game (%s)' % after['hash'])
    check(after['n'] < before and _re.search(r'\d+ - \d+', after['text']), tag + ' tap to show reveals that one row (%d -> %d, %r)' % (before, after['n'], after['text']))
    page.reload(); settle(page); page.wait_for_timeout(300)
    again = page.evaluate("(() => { const r = document.querySelector('[data-tab=today] a.gr[data-game=\"%s\"]'); return r ? [...r.querySelectorAll('.gr-v')].map(e => e.textContent).join(' - ') : ''; })()" % row)
    check(_re.search(r'\d+ - \d+', again), tag + ' a shown game stays shown for the session: %r' % again)
    errors_clear(log, tag)
    ctx.close()


def off_season(browser):
    """One spelling, "off season", everywhere (Games said "off-season")."""
    tag = '[off season]'
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today/wnba')
    settle(page)
    seen = []
    for h in ['#today/wnba', '#today/unrivaled', '#today', '#stats/wnba', '#news']:
        go(page, h); page.wait_for_timeout(300)
        t = page.evaluate("document.getElementById('main').textContent")
        seen.append((h, 'off season' in t.lower()))
        check(not re.search(r'off-season|offseason', t, re.I), tag + ' %s: no "off-season" or "offseason"' % h)
    check(any(x for _, x in seen), tag + ' "off season" shows somewhere: %r' % seen)
    errors_clear(log, tag)
    ctx.close()


def last5_fit(browser):
    """Minor: a player's Last 5 table fits the card at 360; the AST column keeps its right padding inside the card."""
    tag = '[last 5 fit]'
    ctx = browser.new_context(viewport={'width': 360, 'height': 780}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#player/ncaaw/5315599')
    settle(page)
    for h in ['#player/ncaaw/5315599', '#player/nba/3945274']:
        go(page, h); page.wait_for_timeout(300)
        s = page.evaluate("""(() => { const t = [...document.querySelectorAll('[data-child]:not([hidden]) .gl')].find(x => /Last games/.test(x.querySelector('caption').textContent)); if (!t) return null;
          const sc = t.querySelector('.tbl-s'), card = t.closest('.card').getBoundingClientRect(), th = [...t.querySelectorAll('thead th')].pop();
          const rg = document.createRange(); rg.selectNodeContents(th); const r = rg.getBoundingClientRect();
          return { label: th.textContent, over: sc.scrollWidth - sc.clientWidth, gap: Math.round(card.right - r.right) }; })()""")
        check(s and s['label'] == 'AST' and s['over'] <= 0 and s['gap'] >= 12, tag + ' %s: the table fits and AST sits inside the card with its padding: %r' % (h, s))
    errors_clear(log, tag)
    ctx.close()


PLAYER_FIX = r"""
;(function () { var P = RVFIX.vm.player; var k = P['ncaaw/5315599'];
  k.seasonRanks[1].rankText = 'Tied-1,539th'; k.seasonRanks[2].rankText = '163rd'; k.seasonRanks[0].rankText = 'Tied-36th';
  k.news = [{ id: '91', headline: 'Sarah Strong leads UConn again', athletes: ['4433'], teams: ['41'] },
    { id: '92', headline: 'Ten coaches to watch this winter', athletes: [], teams: [] },
    { id: '93', headline: 'Colorado State names a new AD', athletes: [], teams: ['92'] },
    { id: '94', headline: 'SIUE holds on at home', athletes: [], teams: ['9013'] }];
  P['nba/3945274'].news = [{ id: '95', headline: 'League notebook: ten things', athletes: [], teams: [] }]; }());"""


def player_ranks_news(browser):
    """Player page (coordinator, Dec 6): (a) one rank style: past 150th reads "150+", ties "Tied-36th" only inside the
    top 150 ("Tied-1,539th" read as 1st before); (b) News lists only stories tagged with the player, else the team; none,
    and the section hides."""
    tag = '[player ranks, news]'
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)

    def fix(route):
        r = route.fetch(); route.fulfill(response=r, body=r.text() + PLAYER_FIX)
    page.route('**/next/fixtures/player.js*', fix)
    page.goto(BASE + '#player/ncaaw/5315599')
    settle(page); page.wait_for_timeout(300)
    t = page.evaluate("document.querySelector('[data-child]:not([hidden])').textContent")
    # round 5 O: the Season boxes show Sofascore's "#36" (a tie reads its place); past 150th "#150+"
    ranks = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .sbx-i dd span')].map(e => e.textContent)")
    check('Tied-1,539th' not in t and '#1539' not in t and '#1,539' not in t and ranks.count('#150+') >= 2 and '#36' in ranks, tag + ' season ranks: "#150+" past 150th, "#36" for Tied-36th (%s)' % ranks)
    go(page, '#player/ncaaw/5315599/media'); page.wait_for_timeout(300)
    page.click('[data-child]:not([hidden]) .spl-i:has-text("News")') if page.locator('[data-child]:not([hidden]) .spl-i:has-text("News")').count() else None
    page.wait_for_timeout(200)
    heads = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .nwc')].map(e => e.textContent).join(' | ')")
    check('SIUE holds on at home' in heads and 'Sarah Strong' not in heads and 'coaches' not in heads and 'Colorado State' not in heads, tag + ' News: only the team\'s story when none names the player: %r' % heads[:200])
    go(page, '#player/nba/3945274'); page.wait_for_timeout(300)
    go(page, '#player/nba/3945274/media'); page.wait_for_timeout(300)
    n = page.evaluate("(() => { const c = document.querySelector('[data-child]:not([hidden])'); return { list: c.querySelectorAll('.nwc').length + c.querySelectorAll('.spl-i[aria-selected]:not(:empty)').length * 0 + [...c.querySelectorAll('.spl-i')].filter((x) => x.textContent === 'News').length, text: c.textContent.includes('League notebook') }; })()")
    check(n['list'] == 0 and not n['text'], tag + ' News hides when no story is about the player or the team: %r' % n)
    errors_clear(log, tag)
    ctx.close()


NBA_FAIL_JS = r"""(() => { const o = RV.standings; window.__stFail = true; RV.standings = async (lk, x) => (lk === 'nba' && window.__stFail ? { league: 'nba', label: 'NBA', groups: [], groupList: [], polls: [], empty: true, error: { code: 'feed', message: 'The standings feed did not answer.' } } : o(lk, x)); return 1; })()"""


def r3_data(browser):
    """Final fix round (r3 data): standings feed errors, story circle names, Yesterday cards, shot chart footnote,
    head to head, recruit logos, search next-game lines, long single words at 360."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    log = []
    page = new_page(ctx, log)
    t = '[r3 data]'
    # item 1: a failed NBA standings feed says so, with Try again; never the off season in December
    page.goto(BASE + '#today')
    settle(page)
    page.evaluate(NBA_FAIL_JS)
    go(page, '#league/nba/standings')   # round 5, stream Z: standings live on the league page
    page.wait_for_timeout(300)
    txt = page.evaluate("document.querySelector('[data-child] .stack').innerText")
    check('Standings did not load' in txt and 'off season' not in txt, t + ' item 1: failed NBA standings say "Standings did not load" (%s)' % txt[:120])
    check(page.locator('[data-child] .fail-b').count() == 1, t + ' item 1: with Try again')
    page.evaluate("window.__stFail = false")
    page.click('[data-child] .fail-b')
    page.wait_for_timeout(1200)
    check(page.locator('[data-child] .sb-r').count() > 0, t + ' item 1: Try again loads the table')
    # item 3 (My teams tiles on Yesterday) moved with the tiles to the Following tab in round 4 (stream B's screen)
    for w in (360, 390):
        page.set_viewport_size({'width': w, 'height': 800})
        go(page, '#today')
        page.click('[data-tab=today] .dsw-a >> nth=0')   # round 5 G: Yesterday by the day pill's left arrow
        settle(page)
        page.wait_for_timeout(300)
        y = page.evaluate("({ live: document.querySelectorAll('[data-tab=today] .gr--live').length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth })")
        check(y['live'] == 0 and y['over'] <= 0, t + ' item 3 %d: Yesterday shows no live game and fits (%s)' % (w, y))
        page.click('[data-tab=today] .dsw-a >> nth=1')
        settle(page)
    page.set_viewport_size({'width': 390, 'height': 844})
    # item 4: unplaced shots: one quiet footnote under the chart, only when more than zero
    go(page, '#game/nba/401909952/shots')
    page.wait_for_selector('[data-child] .shc')
    sc = page.evaluate("""(() => { const f = document.querySelector('[data-child] .shc'); const n = f.querySelector('.shc-fn');
      return { key: f.querySelector('.shc-key').textContent, fn: n ? n.textContent : null, after: n ? !!(n.compareDocumentPosition(f.querySelector('.shc-svg')) & Node.DOCUMENT_POSITION_PRECEDING) : null }; })()""")
    check('location' not in sc['key'], t + ' item 4: the legend says nothing about unplaced shots (%s)' % sc['key'])
    check(sc['fn'] is None or (re.match(r'^\d+ shots? had no court location$', sc['fn']) and not sc['fn'].startswith('0 ') and sc['after']), t + ' item 4: footnote wording and place (%s)' % sc)
    html_fn = page.evaluate("""(async () => { const ui = await import('/rivl/app/ui/components/index.js'); const { render } = await import('/rivl/app/core/html.js'); const d = document.createElement('div');
      render(ui.shotChart({ shots: [], team: null, unplaced: 0 }), d); const z = d.querySelector('.shc-fn'); render(ui.shotChart({ shots: [], team: null, unplaced: 69 }), d); return [!!z, (d.querySelector('.shc-fn') || {}).textContent || null]; })()""")
    check(html_fn == [False, '69 shots had no court location'], t + ' item 4: no footnote at 0, "69 shots had no court location" at 69 (%s)' % html_fn)
    # item 5: the season series line sits under the meetings list, not as the heading
    go(page, '#game/nba/401909952/meetings')
    page.wait_for_selector('[data-child] .h2-g')
    pos = page.evaluate("""(() => { const s = document.querySelector('[data-child] .h2-series'); if (!s) return 'none'; const g = [...document.querySelectorAll('[data-child] .h2 .h2-g')].pop();
      return !!(g.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING); })()""")
    check(pos in ('none', True), t + ' item 5: the season series line comes after the meetings (%s)' % pos)
    page.evaluate("""(async () => { const ui = await import('/rivl/app/ui/components/index.js'); const { render } = await import('/rivl/app/core/html.js'); const d = document.createElement('div'); d.id = 'h2t'; document.body.appendChild(d);
      const T = (s) => ({ id: s, short: s, abbr: s, name: s, color: '#123456' }); const g = { id: '1', href: '#', dayText: 'Dec 1', away: T('MEM'), home: T('LAL'), awayScore: 110, homeScore: 100, winner: 'away' };
      render(ui.h2h({ away: T('MEM'), home: T('LAL'), awayWins: 1, homeWins: 0, games: [g], upcoming: [], series: 'Season series: MEM leads 1-0' }), d); })()""")
    page.wait_for_timeout(100)
    order = page.evaluate("[...document.querySelectorAll('#h2t .h2-g, #h2t .h2-series')].map(e => e.className.split(' ')[0])")
    check(order == ['h2-g', 'h2-series'], t + ' item 5: meetings first, then the season series line (%s)' % order)
    page.evaluate("document.getElementById('h2t').remove()")
    # item 9: one long word ("Mercyhurst") steps down to 13 before any cut at 360
    page.set_viewport_size({'width': 360, 'height': 780})
    go(page, '#today')
    page.wait_for_selector('[data-tab=today] .lc .gr')
    fit = page.evaluate("""(async () => { const ui = await import('/rivl/app/ui/components/index.js'); const { render } = await import('/rivl/app/core/html.js'); const { fitWords } = await import('/rivl/app/ui/fit.js');
      const host = document.querySelector('[data-tab=today] .lc'); const d = document.createElement('div'); d.id = 'fitt'; host.appendChild(d);
      const T = (id, short) => ({ id, short, name: short, abbr: short.slice(0, 4).toUpperCase(), gender: 'Women', record: '4-5', league: 'ncaaw' });
      const out = []; for (const nm of ['Mercyhurst', 'Northwestern State Lady', 'Duke']) {
        render(ui.gameRow({ id: 'x', league: 'ncaaw', status: 'final', isFinal: true, statusText: 'Final', away: Object.assign(T('1', nm), { score: 70, winner: true }), home: Object.assign(T('2', 'Tennessee'), { score: 68 }), href: '#' }), d);
        fitWords(d); const n = d.querySelector('.gr-n'); out.push({ nm, size: getComputedStyle(n).fontSize, cut: n.scrollWidth > n.clientWidth + 1 }); }
      d.remove(); return out; })()""")
    merc = fit[0]
    print('fit', fit) if os.environ.get('RV_DEBUG') else None
    # round 10: the one game row (16 px names, then 14 and 12): a short name keeps full size, a long one steps down at
    # most twice, and no name is cut
    check(not any(x['cut'] for x in fit), t + ' item 9: no name is cut at 360; a long name steps down first (%s)' % fit)
    check(fit[1]['size'] in ('14px', '12px'), t + ' item 9: a long name steps down at 360 (%s)' % fit[1])
    check(fit[0]['size'] == '16px' and fit[2]['size'] == '16px', t + ' item 9: "Mercyhurst" and "Duke" keep the full 16 (%s)' % fit)
    check(all(x['size'] in ('16px', '14px', '12px') for x in fit), t + ' item 9: at most two steps down (%s)' % fit)
    page.set_viewport_size({'width': 390, 'height': 844})
    # (b) Leaders while loading: card titles are words, never "pts"
    page.evaluate("(() => { window.__lw = RV.leaders; RV.leaders = () => new Promise(() => {}); return 1; })()")
    go(page, '#league/ncaaw/stats')   # round 5, stream Z: leaders live on the league page's Stats tab
    page.wait_for_timeout(400)
    titles = page.evaluate("[...document.querySelectorAll('[data-child] .card .card-t')].map(e => e.textContent.trim())")
    check(titles[:3] == ['Points', 'Rebounds', 'Assists'], t + ' (b) loading leader cards say Points, Rebounds, Assists (%s)' % titles)
    page.evaluate("RV.leaders = window.__lw")
    # (c) Top players read each player's own season line (RV.player, as the player page and Search do)
    page.evaluate("""(() => { window.__pv = RV.player; RV.player = async (lk, id) => { const v = await window.__pv(lk, id); const f = 10 + (+id % 97) / 10;
      return Object.assign({}, v, { seasonAverages: { season: '2026-27', stats: [{ key: 'gp', value: 10, text: '10' }, { key: 'pts', value: f, text: f.toFixed(1) }] } }); }; return 1; })()""")
    go(page, '#team/ncaam/150')
    page.wait_for_selector('[data-child] .tp-b', timeout=10000)
    page.wait_for_timeout(1500)
    tp = page.evaluate("""(() => { const c = [...document.querySelectorAll('[data-child] .tp')].find(x => /Points/.test(x.textContent)); if (!c) return null;
      return [c.querySelector('.tp-b')].concat([...c.querySelectorAll('.tp-row')]).map(a => [a.getAttribute('href'), (a.querySelector('.tp-v, .tp-row-v') || {}).textContent]); })()""")
    page.evaluate("RV.player = window.__pv")
    bad = [x for x in (tp or []) if not x[0] or x[1] != '%.1f' % (10 + (int(x[0].rsplit('/', 1)[1]) % 97) / 10)]
    check(tp and not bad, t + ' (c) Top players show each player\'s own season line (%s)' % (bad or tp))
    # (d) college teams are named by school in and around a game, as in the rows: "UConn", "Women" on the small line
    sn = page.evaluate("""(async () => { const ui = await import('/rivl/app/ui/components/index.js'); const { render } = await import('/rivl/app/core/html.js');
      const uc = { id: '41', league: 'ncaaw', gender: 'Women', name: 'UConn Huskies', short: 'Huskies', nickname: 'Huskies', location: 'UConn', displayName: 'Huskies Women', abbr: 'CONN', record: '9-0', color: '#000e2f' };
      const md = { id: '120', league: 'ncaaw', gender: 'Women', name: 'Maryland Terrapins', short: 'Terrapins', location: 'Maryland', displayName: 'Terrapins Women', abbr: 'MD', record: '8-1', color: '#e03a3e' };
      const row = { short: 'Maryland', nickname: 'Terrapins', location: 'Maryland', gender: 'Women', name: 'Maryland Terrapins' }; const lal = { short: 'Lakers', nickname: 'Lakers', location: 'Los Angeles', name: 'Los Angeles Lakers' };
      const d = document.createElement('div'); document.body.appendChild(d);
      const g = { id: '1', league: 'ncaaw', status: 'final', isFinal: true, statusText: 'Final', away: Object.assign({}, uc, { score: 80 }), home: Object.assign({}, md, { score: 70 }) };
      render(ui.matchHeader({ game: g, sections: [], selected: null, back: () => {}, onPick: () => {} }), d);
      const head = [...d.querySelectorAll('.mh-name')].map(e => e.textContent.trim()), sub = [...d.querySelectorAll('.mh-rec')].map(e => e.textContent.trim());
      d.remove(); return { names: [ui.shortName(uc), ui.shortName(md), ui.shortName(row), ui.shortName(lal)], head, sub }; })()""")
    check(sn['names'] == ['UConn', 'Maryland', 'Maryland', 'Lakers'], t + ' (d) one shared name: UConn, Maryland, never the mascot; pro teams keep the nickname (%s)' % sn['names'])
    check(sn['head'] == ['UConn', 'Maryland'] and all(x.startswith('Women') for x in sn['sub']), t + ' (d) the game header says UConn and Maryland with Women under (%s)' % sn)
#R3MORE
    errors_clear(log, t)
    ctx.close()


R4D_CARD = "export function openPlayerCard(league, id, seed) { window.__card = [league, String(id), !!(seed && seed.name), !!(seed && seed.team)]; }\nexport function installPlayerCards() {}\nexport function quickCardView() { return null; }"


def _lum(px):
    def lin(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * lin(px[0]) + 0.7152 * lin(px[1]) + 0.0722 * lin(px[2])


def r4_game(browser):
    """Round 4, stream D: the two-colour game header (live, final, before tip; white always reads; near-identical and
    bright colours), the Lineup tab (court, ratings, bench, out, key, the quick card tap and its fallback) and the game
    flow chart, at 360 and 390, light and dark."""
    import io
    from PIL import Image
    for w in [360, 390]:
        for theme in ['light', 'dark']:
            t = '[r4 game %d %s]' % (w, theme)
            ctx = browser.new_context(viewport={'width': w, 'height': 844}, reduced_motion='reduce')
            ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
            log = []
            page = new_page(ctx, log)
            page.route('**/ui/components/quickcard.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=R4D_CARD))
            page.goto(BASE + '#today')
            settle(page)

            def white_reads(tag):
                """every word in the band is white or near white, and the band behind it holds 4.5:1 against white"""
                page.evaluate('scrollTo(0, 0)')
                box = page.evaluate("""(() => { const a = document.querySelector('[data-child] .mh-top').getBoundingClientRect(), b = document.querySelector('[data-child] .gh-tabs').getBoundingClientRect();
                  const words = [...document.querySelectorAll('[data-child] .mh-name, [data-child] .mh-sub, [data-child] .mh-date span, [data-child] .mh-score, [data-child] .mh-st, [data-child] .gh-tabs .tab')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
                  return { top: a.top, bottom: b.bottom, words }; })()""")
                page.add_style_tag(content='[data-child] .gh-p > :not(.gh-bg), #tabbar { visibility: hidden !important; }')
                img = Image.open(io.BytesIO(page.screenshot(clip={'x': 0, 'y': box['top'], 'width': w, 'height': box['bottom'] - box['top']}))).convert('RGB')
                page.evaluate("document.head.lastElementChild.remove()")
                sx = img.width / float(w); worst = 99
                for (l, tp, r, b) in box['words']:
                    for x in [l + 1, (l + r) / 2, r - 1]:
                        for y in [tp + 1, (tp + b) / 2, b - 1]:
                            xx = min(img.width - 1, max(0, int(x * sx))); yy = min(img.height - 1, max(0, int((y - box['top']) * sx)))
                            worst = min(worst, 1.05 / (_lum(img.getpixel((xx, yy))) + 0.05))
                check(worst >= 4.5, '%s %s: white holds 4.5:1 everywhere on the band (worst %.2f)' % (t, tag, worst))
                return img

            # ---- header: live (round 5 stream L: Sofascore's header: date pill, stars, logos, score with the status under it)
            go(page, '#game/nba/401910201')
            h = page.evaluate("""(() => { const d = document.querySelector('[data-child]:not([hidden])'); const q = (s) => d.querySelector(s); const rc = (e) => e.getBoundingClientRect();
              const st = q('.mh-mid .mh-st'), sc = q('.mh-score'), date = q('.mh-date span'), row = q('.mh-row');
              const mid = (e) => (rc(e).left + rc(e).right) / 2;
              return { bgs: d.querySelectorAll('.gh-back > .gh-bg, .mh > .gh-bg, .gh-tabs > .gh-bg').length, st: st.textContent.trim(), live: st.classList.contains('is-live'), under: rc(st).top >= rc(sc).bottom - 1,
                dateAbove: rc(date).bottom <= rc(sc).top, date: date.textContent.trim(), centred: Math.abs(mid(date) - innerWidth / 2) <= 2 && Math.abs(mid(sc) - innerWidth / 2) <= 2 && Math.abs(mid(st) - innerWidth / 2) <= 2,
                stColor: getComputedStyle(st).color, score: sc.textContent.trim(), ls: d.querySelectorAll('.mh .mh-ls, .mh table').length, lsCard: [...d.querySelectorAll('.card')].filter(c => /Scoring by quarter/.test(c.getAttribute('aria-label') || '') && c.querySelector('.ls tbody tr')).length,
                tabs: [...d.querySelectorAll('.mh-tabs .tab')].map(e => e.textContent.trim()), names: [...d.querySelectorAll('.mh-name')].map(e => e.textContent.trim()),
                sub: [...d.querySelectorAll('.mh-sub')].map(e => e.textContent.trim()), stars: [...d.querySelectorAll('.mh-row > .mh-star')].map(e => [Math.round(rc(e).left), Math.round(innerWidth - rc(e).right), e.getAttribute('aria-label')]),
                bar: [...d.querySelectorAll('.mh-top .nav-act [aria-label]')].map(e => e.getAttribute('aria-label')),
                namesFit: [...d.querySelectorAll('.mh-name, .mh-sub')].every(e => rc(e).left >= 0 && rc(e).right <= innerWidth),
                overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
            check(h['bgs'] == 3, t + ' the pinned backing, the header and the tab row each draw the band (%s)' % h['bgs'])
            check(h['st'].upper() == 'Q3 · 4:39' and h['live'] and h['under'] and h['centred'] and (lambda c: c[0] > c[1] + 80 and c[0] > c[2] + 80)([int(v) for v in re.findall(r'\d+', h['stColor'])[:3]]), t + ' live: the clock in red under the centred score (%s)' % h)
            check(h['dateAbove'] and re.match(r'^\d\d/\d\d/\d{4} • \d{1,2}:\d\d [AP]M$', h['date']), t + ' a centred date pill above the score (%s)' % h['date'])
            check(h['score'] == '83 - 76', t + ' live score (%s)' % h['score'])
            check(h['ls'] == 0 and h['lsCard'] == 1, t + ' scoring by period out of the header, kept as the quarter table in Details (%s, %s)' % (h['ls'], h['lsCard']))
            check(h['tabs'][:3] == ['Details', 'Lineup', 'Box score'], t + ' Lineup is the second tab (%s)' % h['tabs'])
            check(h['names'] == ['Lakers', '@ Hawks'] and h['sub'] == ['17-5', '13-8'], t + ' short names (home with @) and records (%s, %s)' % (h['names'], h['sub']))
            check(len(h['stars']) == 2 and h['stars'][0][0] <= 8 and h['stars'][1][1] <= 8 and 'Lakers' in h['stars'][0][2] and 'Hawks' in h['stars'][1][2] and h['bar'] == ['Follow both teams'],
                  t + ' a follow star at each outer edge, the star in the bar, no bell until alerts exist (round 6 AD) (%s %s)' % (h['stars'], h['bar']))
            check(h['namesFit'] and h['overflow'] <= 0, t + ' header fits the screen (%s)' % h)
            img = white_reads('live')
            lft = img.getpixel((4, img.height // 2)); rgt = img.getpixel((img.width - 5, img.height // 2)); mid = img.getpixel((img.width // 2, img.height // 2))
            check(lft[2] > lft[1] + 15 and lft[0] > lft[1] and rgt[0] > rgt[1] + 25 and rgt[0] > rgt[2] + 25 and max(lft) < 130 and max(rgt) < 140 and max(mid) <= max(max(lft), max(rgt)),
                  t + ' live: muted Lakers purple on the left blending into muted Hawks red on the right (%s %s %s)' % (lft, mid, rgt))

            # ---- the Time left chart (round 6 AC replaces Game flow): inside its card, a fill above and below the middle in
            # each team's colour, the axis texts, "now" marked while live
            def flow(tag, through):
                f = page.evaluate("""(() => { const d = document.querySelector('[data-child]:not([hidden])'); const g = d.querySelector('.gwp'); if (!g) return null; const card = g.getBoundingClientRect(); const sv = g.querySelector('.gwp-svg'); const r = sv.getBoundingClientRect();
                  const a = [...g.querySelectorAll('.gwp-a')]; return { fits: r.left >= card.left - 0.5 && r.right <= card.right + 0.5 && r.width > 250, bad: /NaN|undefined|Infinity/.test(sv.outerHTML), areas: a.length,
                    fills: a.map(e => getComputedStyle(e).fill), y: [...g.querySelectorAll('.gwp-y span')].map(e => e.textContent.trim()), x: [...g.querySelectorAll('.gwp-x span')].map(e => e.textContent.trim()),
                    now: !!g.querySelector('.gwp-now'), label: g.querySelector('.gwp-t').textContent.trim(), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
                check(f is not None, '%s %s: the Time left chart is drawn' % (t, tag))
                if not f:
                    return
                check(f['fits'] and f['overflow'] <= 0 and not f['bad'], '%s %s: the chart sits inside its card (%s)' % (t, tag, f))
                check(f['areas'] == 2 and f['fills'][0] != f['fills'][1], '%s %s: a fill above and below the middle, each in its team colour (%s)' % (t, tag, f['fills']))
                check(f['y'] == ['100%', '50%', '100%'] and f['label'] == 'Win probability', '%s %s: the axis (%s)' % (t, tag, f['y']))
                check(f['now'] == (through == 'live') and (f['x'][1] == 'FT') == (through != 'live'), '%s %s: now marked while live, FT at the end of a final (%s)' % (t, tag, f['x']))
            flow('live', 'live')

            # ---- header: final and before tip
            go(page, '#game/nba/401909952')
            h = page.evaluate("""(() => { const d = document.querySelector('[data-child]:not([hidden])'); const pill = d.querySelector('.mh-mid .mh-st'); const n = [...d.querySelectorAll('.mh-score .gh-n')];
              return { pill: pill.textContent.trim(), live: pill.classList.contains('is-live'), lo: n.map(e => e.classList.contains('is-lo')), col: n.map(e => getComputedStyle(e).color), ls: d.querySelectorAll('.mh .mh-ls').length, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
            check(h['pill'] == 'Finished' and not h['live'] and h['lo'] == [False, True] and h['col'][0] != h['col'][1] and h['ls'] == 0 and h['overflow'] <= 0, t + ' final: Finished under the score, the losing score grey, the winner white (%s)' % h)
            white_reads('final')
            flow('final', 'final')
            go(page, '#game/nba/401910203')
            h = page.evaluate("""(() => { const d = document.querySelector('[data-child]:not([hidden])'); return { pill: d.querySelector('.mh-mid .mh-st').textContent.trim(), time: !!d.querySelector('.mh-time'), ls: !!d.querySelector('.mh-ls'),
              calm: d.querySelector('.mh').classList.contains('gh--pre') && getComputedStyle(d.querySelector('.mh .gh-c')).getPropertyValue('--gh-veil').trim() !== getComputedStyle(document.querySelector('.gh-back')).getPropertyValue('--gh-shade-0').trim() ? '0.8' : '1', tabs: [...d.querySelectorAll('.mh-tabs .tab')].map(e => e.textContent.trim()) }; })()""")
            check(h['time'] and not h['ls'] and float(h['calm']) < 1 and h['tabs'][:2] == ['Details', 'Lineup'] and h['tabs'][2:] in (['Games'], ['Standings', 'Games']), t + ' before tip: tip time, calm colours, no period scores, a Lineup tab (%s)' % h)
            white_reads('before tip')

            # ---- lineup (live)
            go(page, '#game/nba/401910201/lineup')
            LU = """(() => { const d = document.querySelector('[data-child]:not([hidden])'); const rc = (e) => e.getBoundingClientRect(); const halves = [...d.querySelectorAll('.crt-half')];
              const nodes = halves.map(hf => [...hf.querySelectorAll('.pn')].map(n => { const r = rc(n), p = rc(n.querySelector('.pn-ph')), nm = n.querySelector('.pn-nm'), h = rc(hf);
                return { in: r.left >= h.left - 1 && r.right <= h.right + 1 && p.top >= h.top && rc(nm).bottom <= h.bottom + 1 && rc(nm).left >= h.left && rc(nm).right <= h.right, nb: [rc(nm).left, rc(nm).top, rc(nm).right, rc(nm).bottom], box: [r.left, p.top - 6, r.right, r.bottom], rat: (n.querySelector('.rat') || {}).textContent || null, st: [...n.querySelectorAll('.pn-sv')].map(e => e.textContent.trim()), pos: (n.querySelector('.pn-pos') || {}).textContent || null, slot: (/pn--(pg|wl|wr|ll|lr)/.exec(n.className) || [])[1] || null, stIn: r.bottom <= h.bottom + 1 && r.top >= h.top - 1, tap: r.height >= 44 && r.width >= 44,
                  name: nm.textContent.trim(), cut: nm.scrollWidth > nm.clientWidth + 1, on: !!n.querySelector('.oncourt'), sat: (n.querySelector('.mk--out') || {}).textContent || null, pf: (n.querySelector('.mk--pf') || {}).textContent || null, star: !!n.querySelector('.mk--star'), href: n.getAttribute('href') }; }));
              const all = nodes.flat(); let clash = 0; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i].box, b = all[j].box; if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) clash++; const c = all[i].nb, e = all[j].nb; if (c[0] < e[2] && e[0] < c[2] && c[1] < e[3] && e[1] < c[3]) clash++; }
              const bars = [...d.querySelectorAll('.ltb')].map(b => ({ text: b.textContent.replace(/\\s+/g, ' ').trim(), rat: (b.querySelector('.rat') || {}).textContent || null, fits: b.scrollWidth <= b.clientWidth + 1 }));
              const bench = [...d.querySelectorAll('.bn')].map(b => { const n = b.querySelector('.bn-n'), l = b.querySelector('.bn-l'), r = b.querySelector('.bn-r .rat'); return { name: n.textContent.trim(), line: l.textContent.replace(/\\s+/g, ' ').trim(), fits: l.scrollWidth <= l.clientWidth + 1 && n.scrollWidth <= n.clientWidth + 1,
                rat: r ? r.textContent : null, right: r ? Math.round(rc(r).right) : null, h: rc(b).height, clear: r ? rc(l).right <= rc(r).left - 4 && rc(n).right <= rc(r).left - 4 : true }; });
              const cards = [...d.querySelectorAll('.stack .card-t')].map(e => e.textContent.trim());
              const out = [...d.querySelectorAll('.ot')].map(o => ({ text: [...o.querySelectorAll('.ot-tx > span')].map(e => e.textContent.trim()), fits: rc(o).right <= innerWidth && o.scrollWidth <= o.clientWidth + 1 }));
              return { nodes, clash, bars, bench, cards, out, how: (d.querySelector('.lu-how') || {}).textContent || null, benchOut: [...d.querySelectorAll('.bn-n .mk--out')].map(e => e.textContent.trim()), key: [...d.querySelectorAll('.lk-i')].map(e => e.textContent.replace(/\\s+/g, ' ').trim()), heads: [...d.querySelectorAll('.lu-th')].map(e => e.textContent.replace(/\\s+/g, ' ').trim()),
                order: halves.length === 2 && rc(halves[0]).bottom <= rc(halves[1]).top + 1 && Math.abs(rc(halves[0]).bottom - rc(halves[1]).top) < 1, sel: d.querySelector('.mh-tabs [aria-selected=true]').textContent.trim(),
                overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()"""
            L = page.evaluate(LU)
            flat = L['nodes'][0] + L['nodes'][1]
            check(L['sel'] == 'Lineup' and [len(x) for x in L['nodes']] == [5, 5] and L['order'], t + ' lineup: one court, five a side, away on top (%s)' % [len(x) for x in L['nodes']])
            check(all(n['in'] for n in flat) and L['clash'] == 0 and L['overflow'] <= 0, t + ' lineup: every player inside his half, no two overlap (%s clashes; outside: %s)' % (L['clash'], [n['name'] for n in flat if not n['in']]))
            check(all(re.match(r'^\d+\.\d$', n['rat'] or '') for n in flat) and all(len(n['st']) == 3 and re.match(r'^\d+PTS$', n['st'][0]) and re.match(r'^\d+REB$', n['st'][1]) and re.match(r'^\d+AST$', n['st'][2]) and n['stIn'] for n in flat) and all(n['tap'] for n in flat), t + ' lineup: a game rating box on every player (round 5 T); points, rebounds, assists under every starter, a 44 px target (%s)' % [(n['rat'], n['st']) for n in flat][:2])
            check(all(sorted(n['slot'] for n in side) == ['ll', 'lr', 'pg', 'wl', 'wr'] for side in L['nodes']) and all(n['pos'] in ('PG', 'SG', 'SF', 'PF', 'C', 'G', 'F', 'G-F', 'F-G', 'F-C', 'C-F') for n in flat) and all(('G' in n['pos']) for side in L['nodes'] for n in side if n['slot'] == 'pg'),
                  t + ' lineup: one player per spot, a position tag on each, a guard at the top of the key (%s)' % [(n['slot'], n['pos']) for n in flat])
            # round 5 (stream F): live, the court holds the five on the floor now (the fixture's onFloor), the rest is Bench
            check(L['how'] == 'On the court now, placed by position' and sorted(re.sub(r'^(PG|SG|SF|PF|C|G|F|G-F|F-G|F-C|C-F)(?=[A-Z][a-z])', '', n['name']) for n in L['nodes'][0]) == ['Doncic', 'Kessler', 'Mamukelashvili', 'Thybulle', 'Williams'] and not any(n['on'] or n['sat'] for n in flat),
                  t + ' lineup live: the five on the floor now, not the starters (%s, %s)' % (L['how'], [n['name'] for n in L['nodes'][0]]))
            check(sum(1 for n in flat if n['star']) + page.locator('[data-child]:not([hidden]) .bn .mk--star').count() == 1, t + ' lineup: one top performer star')
            check(any(n['pf'] for n in flat) and not any(n['cut'] for n in flat), t + ' lineup: foul marks shown, no name cut (%s)' % [n['name'] for n in flat if n['cut']])
            check([b['text'].replace(' ', '') for b in L['bars']] == ['LosAngelesLakersOnthecourt', 'AtlantaHawksOnthecourt'] and all(b['fits'] and not b['rat'] for b in L['bars']), t + ' lineup: team bars, no team rating (%s)' % L['bars'])
            check(len(L['bench']) == 10 and all(re.match(r'^\d+ MIN · \d+ PTS · \d+ REB · \d+ AST( · \d PF)?$', b['line']) and b['fits'] and (b['rat'] is None or re.match(r'^\d+\.\d$', b['rat'])) for b in L['bench']) and any(b['rat'] for b in L['bench']),
                  t + ' bench: one player per line, full name, minutes, points, rebounds, assists, the game rating box at the right (round 5 T) (%s)' % [b for b in L['bench'] if not (b['fits'] and b['clear'])][:2])
            check(L['bench'][0]['name'] == 'Jake LaRavia' and all(b['h'] >= 44 for b in L['bench']), t + ' bench: full names, a starter who sat is on it (%s)' % L['bench'][0]['name'])
            check('Coach' not in L['cards'] and L['cards'] == ['Bench', 'Out'], t + ' lineup cards: Bench and Out; no Coach card without a coach in the feed (%s)' % L['cards'])
            check(len(L['out']) == 4 and L['out'][0]['text'] == ['Asa Newell', 'Left Toe', 'Back Nov 15'] or (len(L['out']) == 4 and L['out'][0]['text'][0] == 'Asa Newell' and L['out'][0]['text'][2].startswith('Back ')), t + ' out: reason and expected return (%s)' % L['out'][:1])
            check(all(o['fits'] for o in L['out']), t + ' out rows fit their column')
            check(not any('and up' in k or 'Under 5.5' in k for k in L['key']) and any('5 or more fouls' in k for k in L['key']) and not any('On court' in k or 'Sat down' in k for k in L['key']) and any('Top performer' in k for k in L['key']), t + ' key (%s)' % L['key'])
            # the tap opens the quick card with (league, id, seed)
            first = L['nodes'][0][0]
            page.click('[data-child]:not([hidden]) .crt-half .pn >> nth=0')
            page.wait_for_function('window.__card', timeout=4000)
            card = page.evaluate('window.__card')
            check(card[0] == 'nba' and first['href'].endswith('/' + card[1]) and card[2] and card[3] and 'lineup' in page.evaluate('location.hash'), t + ' a tap on a player calls openPlayerCard(league, id, seed) and stays on the page (%s)' % card)
            page.evaluate('window.__card = null')
            page.click('[data-child]:not([hidden]) .bn >> nth=0')
            page.wait_for_function('window.__card', timeout=4000)
            check(page.evaluate('window.__card[0]') == 'nba', t + ' a bench row opens the card too')
            errors_clear(log, t + ' live game')

            # final: no on-court marks; before tip: announced fives with no ratings
            go(page, '#game/nba/401909952/lineup')
            L = page.evaluate(LU); flat = L['nodes'][0] + L['nodes'][1]
            check(len(flat) == 10 and not any(n['on'] or n['sat'] for n in flat) and L['clash'] == 0 and all(n['in'] for n in flat), t + ' lineup final: no on-court marks, nothing overlaps')
            check(any(n['pf'] and n['pf'].startswith('!') for n in flat) and not any('On court' in k for k in L['key']), t + ' lineup final: a 5 foul warning mark; the key lists only the marks shown (%s)' % L['key'])
            go(page, '#game/nba/401910203/lineup')
            L = page.evaluate(LU); flat = L['nodes'][0] + L['nodes'][1]
            check(len(flat) == 10 and not any(n['rat'] for n in flat) and L['clash'] == 0 and all(n['in'] for n in flat) and all('Announced starters' in b['text'] and not b['rat'] for b in L['bars']), t + ' lineup before tip: the announced fives, no ratings (%s)' % [L['clash'], [(n['name'], n['in'], n['nb']) for n in flat]])
            errors_clear(log, t)
            ctx.close()

    # the quick card cannot open (the module loads with no card in it; the app imports the file at start, so a missing
    # file would stop the whole app, not only the card): the tap falls back to the profile; colours: near-identical and bright teams
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify('dark'))")
    log = []
    page = new_page(ctx, log)
    page.route('**/ui/components/quickcard.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body='export const openPlayerCard = null;\nexport function installPlayerCards() {}\nexport function quickCardView() { return null; }'))
    page.goto(BASE + '#game/nba/401910201/lineup')
    settle(page)
    href = page.get_attribute('[data-child]:not([hidden]) .crt-half .pn >> nth=0', 'href')
    page.click('[data-child]:not([hidden]) .crt-half .pn >> nth=0')
    page.wait_for_function("location.hash.startsWith('#player/')", timeout=5000)
    check(page.evaluate('location.hash') == href, '[r4 game] with no quick card to open the tap opens the profile (%s)' % href)
    ctx.close()
    for theme in ['light', 'dark']:
        for name, frm, to in [('same colours', '"color":"#c8102e"', '"color":"#552583"'), ('a bright colour', '"color":"#c8102e"', '"color":"#fdb927"')]:
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
            ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
            log = []
            page = new_page(ctx, log)

            body = open(os.path.join(ROOT, 'next', 'fixtures', 'game.js'), encoding='utf-8').read().replace(frm, to)
            page.route('**/next/fixtures/game.js*', lambda route, request, body=body: route.fulfill(status=200, content_type='text/javascript', body=body))
            page.goto(BASE + '#game/nba/401910201')
            settle(page)
            page.wait_for_timeout(200)
            o = page.evaluate("""(() => { const d = document.querySelector('[data-child]:not([hidden])'); const a = d.querySelector('.mh .gh-c--a'), b = d.querySelector('.mh .gh-c--b');
              return { a: a.className, b: b.className, top: d.querySelector('.mh-top').getBoundingClientRect().top, bottom: d.querySelector('.gh-tabs').getBoundingClientRect().bottom }; })()""")
            page.add_style_tag(content='[data-child] .gh-p > :not(.gh-bg) { visibility: hidden !important; }')
            from PIL import Image
            import io
            img = Image.open(io.BytesIO(page.screenshot(clip={'x': 0, 'y': o['top'], 'width': 390, 'height': o['bottom'] - o['top']}))).convert('RGB')
            worst = min(1.05 / (_lum(img.getpixel((x, y))) + 0.05) for x in range(0, img.width, 6) for y in range(0, img.height, 6))
            lft = img.getpixel((4, img.height // 2)); rgt = img.getpixel((img.width - 5, img.height // 2))
            tag = '[r4 game %s, %s]' % (name, theme)
            check(worst >= 4.5, '%s white holds 4.5:1 on every part of the band (worst %.2f)' % (tag, worst))
            if name == 'same colours':
                check(('is-alt-l' if theme == 'light' else 'is-alt-d') in o['a'] and sum(abs(lft[i] - rgt[i]) for i in range(3)) > 60, '%s the away side takes another colour (%s vs %s)' % (tag, lft, rgt))
            else:
                check('is-bright' in o['b'], '%s a bright colour is mixed deeper (%s)' % (tag, o['b']))
            ctx.close()


def r4_player(browser):
    """Round 4, stream C: player header Option A, the Player traits card, the player quick card."""
    tag = '[r4 player]'
    for w, scheme in [(390, 'dark'), (360, 'light')]:
        ctx = browser.new_context(viewport={'width': w, 'height': 844}, reduced_motion='reduce', color_scheme=scheme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#player/nba/3945274')
        settle(page); page.wait_for_timeout(400)
        # round 5 O: Option A gave way to Sofascore's dark header (r5_player_team checks it in full); here the same facts
        h = page.evaluate("""(() => { const c = document.querySelector('[data-child]:not([hidden])'); const p = c.querySelector('.sh'); if (!p) return null;
          const sub = p.querySelector('.sh-sub'), ph = p.querySelector('.sh-ph');
          return { name: p.querySelector('.sh-name').textContent, chip: sub.textContent.trim(), chipHref: sub.getAttribute('href'), tabs: [...p.querySelectorAll('[role=tab]')].map((t) => t.textContent.trim()),
            star: !!p.querySelector('.sh-star'), ph: !!ph && !ph.classList.contains('is-ini'), ink: getComputedStyle(p).color,
            over: document.documentElement.scrollWidth - document.documentElement.clientWidth, old: c.querySelectorAll('.band, .pha').length }; })()""")
        where = '%s %d %s' % (tag, w, scheme)
        check(h and h['name'] == 'Luka Doncic' and h['chip'] == 'Los Angeles Lakers' and h['chipHref'] == '#team/nba/13', where + ' header: name, team line leads to the team: %r' % h)
        check(h['tabs'] == ['Season', 'Games', 'Career', 'News', 'Info'] and h['star'] and h['ph'], where + ' tabs, star and the photo in the header')
        check(h['ink'] == 'rgb(255, 255, 255)' and h['over'] <= 0 and h['old'] == 0, where + ' white ink on the slate, nothing overflowing')
        go(page, '#player/nba/3945274'); page.wait_for_timeout(600)
        # traits (round 11: on Season, after Shooting)
        t = page.evaluate("""(() => { const c = document.querySelector('[data-child]:not([hidden]) .trc'); if (!c) return null; const b = c.getBoundingClientRect(); const s = c.querySelector('svg').getBoundingClientRect();
          const tx = [...c.querySelectorAll('svg text')].map((e) => e.getBoundingClientRect());
          return { labels: [...c.querySelectorAll('.trc-l')].map((e) => e.textContent), pcts: [...c.querySelectorAll('.trc-p')].map((e) => e.textContent), note: c.querySelector('.trc-n').textContent,
            rings: c.querySelectorAll('polygon.trc-grid').length, dots: c.querySelectorAll('circle').length, shape: c.querySelectorAll('polygon.trc-sec').length,
            inside: tx.every((r) => r.left >= b.left - 0.5 && r.right <= b.right + 0.5 && r.top >= s.top - 0.5 && r.bottom <= s.bottom + 0.5), tip: !!c.querySelector('.trc-tip') }; })()""")
        check(t and sorted(t['labels']) == ['Ball security', 'Defense', 'Playmaking', 'Rebounding', 'Scoring', 'Shooting'] and all(re.match(r'^\d{1,2}%$', x) for x in t['pcts']) and len(t['pcts']) == 6, where + ' traits: six areas with percentiles: %r' % t)
        check(t['rings'] == 3 and t['dots'] == 0 and t['inside'] and re.search(r'[Ss]tats compared to other guards', t['note']) and not t['tip'], where + ' traits: outer edge and two rings, no dots, labels inside the card: %r' % t)
        page.click('.trc-q'); page.wait_for_timeout(150)
        tip = page.evaluate("(document.querySelector('[data-child]:not([hidden]) .trc-tip') || {}).textContent || ''")
        check('How to read this' in tip and 'Turnovers per 100 plays' in tip and 'guards are compared' in tip, where + ' traits: the ? opens the explainer with the stat behind each area')
        check('RIVL rating is one number' in tip, where + ' traits: the explainer says how the RIVL rating at the top relates to the chart (round 7: one card)')
        go(page, '#player/nba/3945274/stats'); page.wait_for_timeout(300)
        rt = page.evaluate("(() => { const c = [...document.querySelectorAll('[data-child]:not([hidden]) .card')].find((x) => (x.querySelector('.card-t') || {}).textContent === 'RIVL rating'); return c ? { about: (c.querySelector('[data-rating-about]') || {}).textContent || '', traits: (c.querySelector('[data-rating-traits]') || {}).textContent || '', rows: c.querySelectorAll('.lr').length, hex: document.querySelectorAll('[data-child]:not([hidden]) .trc').length } : null; })()")
        n_rt = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .card-t')].filter((x) => x.textContent.trim() === 'RIVL rating').length")
        check(n_rt == 1, where + ' an old /stats link opens Season with one RIVL rating card, the traits in it (round 7: one card; round 11: on Season): %r' % n_rt)
        go(page, '#player/ncaaw/5315599/info'); page.wait_for_timeout(300)
        c = page.evaluate("(() => { const c = document.querySelector('[data-child]:not([hidden])'); const p = c.querySelector('.sh-ph'); return { trc: c.querySelectorAll('.trc').length, sq: p.classList.contains('is-sq') || p.classList.contains('is-ini'), round: getComputedStyle(p).borderRadius, ln: c.querySelector('.sh-name').textContent, num: (c.querySelector('.inf-n') || {}).textContent || '', over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()")
        check(c['trc'] == 0, where + ' traits: hidden for college (no whole-league comparison group)')
        check(c['sq'] and c['round'] != '50%' and 'Proctor' in c['ln'] and c['over'] <= 0, where + ' header fallback: a square photo or initials block (never a circle) when there is no clean cut-out: %r' % c)
        check('12' in c['num'], where + ' Info: the jersey number beside the team: %r' % c)
        # quick card from the stats leaders
        go(page, '#stats/nba'); page.wait_for_timeout(300)
        page.click('a[href="#player/nba/3945274"]'); page.wait_for_selector('.ov--qc.is-in .qc'); page.wait_for_timeout(300)
        q = page.evaluate("""(() => { const c = document.querySelector('.qc'); const b = c.getBoundingClientRect(); const r = (e) => e.getBoundingClientRect();
          const box = r(c.querySelector('.qc-box')), bio = r(c.querySelector('.qc-bio')), avg = r(c.querySelector('.qc-avg')), btn = [...c.querySelectorAll('.qc-btns > *')];
          return { hash: location.hash, name: c.querySelector('.qc-name').textContent, meta: [...c.querySelectorAll('.qc-meta')].map((e) => e.textContent), stats: [...c.querySelectorAll('.qc-qs div')].map((d) => d.querySelector('dt').textContent + ' ' + d.querySelector('dd').textContent),
            heads: [...c.querySelectorAll('.qc-h')].map((e) => e.textContent), cols: [...c.querySelectorAll('.qc-avg thead th')].map((e) => e.textContent), rows: c.querySelectorAll('.qc-avg tbody tr').length,
            order: box.bottom <= bio.top && bio.bottom <= avg.top && avg.bottom <= r(btn[0]).top, fits: b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && b.top >= 0,
            btns: btn.map((e) => e.textContent.trim()), tap: btn.every((e) => r(e).height >= 44), surfaces: new Set([getComputedStyle(c.querySelector('.qc-box')).backgroundColor, getComputedStyle(c).backgroundColor, getComputedStyle(c.querySelector('.qc-avg')).backgroundColor]).size }; })()""")
        check(q['hash'] == '#stats/nba' and q['name'] == 'LukaDoncic', where + ' quick card: a tap on a stats leader opens the card and stays on the page: %r' % q)
        check(q['meta'][0] == 'G · #77 · LAL' and q['stats'] == ['PTS 36.3', 'REB 6.6', 'AST 7.9', 'FG% 45.8'], where + ' quick card: meta and the season box')
        check(q['heads'] == ['About', 'Season averages'] and q['cols'] == ['Season', 'GP', 'MIN', 'PTS', 'REB', 'AST'] and 1 <= q['rows'] <= 5, where + ' quick card: About and the season averages table')
        check(q['order'] and q['fits'] and q['tap'] and q['btns'] == ['View profile', 'Follow'], where + ' quick card: three blocks in order, inside the screen, 44 px buttons')
        check(q['surfaces'] == (3 if scheme == 'dark' else 2) or q['surfaces'] == 3, where + ' quick card: the season box and the table sit on their own surfaces (%d)' % q['surfaces'])
        page.click('.qc-btns .fb'); page.wait_for_timeout(150)
        f = page.evaluate("({ t: document.querySelector('.qc-btns .fb').textContent.trim(), on: JSON.parse(localStorage.getItem('hw:v5:players') || '[]').some((p) => p.id === '3945274') })")
        check(f['t'] == 'Following' and f['on'], where + ' quick card: Follow follows the player: %r' % f)
        page.click('.qc-btns .fb'); page.wait_for_timeout(100)
        page.keyboard.press('Escape'); page.wait_for_timeout(400)
        check(page.evaluate("document.querySelectorAll('.qc').length") == 0 and state(page)['hash'] == '#stats/nba', where + ' quick card: Escape closes it')
        page.click('a[href="#player/nba/3945274"]'); page.wait_for_selector('.ov--qc.is-in .qc')
        page.click('.qc-btns .qc-btn'); page.wait_for_timeout(700); settle(page)
        st = state(page)
        check(st['hash'] == '#player/nba/3945274' and page.evaluate("document.querySelectorAll('.qc').length") == 0, where + ' quick card: View profile opens the player page: %r' % st)
        page.go_back(); page.wait_for_timeout(500); settle(page)
        check(state(page)['hash'] == '#stats/nba', where + ' quick card: one Back returns to the list: %r' % state(page)['hash'])
        # box score: the name is a button that opens the card
        go(page, '#game/nba/401909952/box'); page.wait_for_timeout(300)
        b = page.evaluate("(() => { const e = document.querySelector('[data-child]:not([hidden]) .tb-pl'); return e ? { h: e.getBoundingClientRect().height, t: e.textContent } : null; })()")
        check(b and b['h'] >= 44, where + ' box score: a player name is a 44 px button: %r' % b)
        page.click('[data-child]:not([hidden]) .tb-pl'); page.wait_for_selector('.ov--qc.is-in .qc'); page.wait_for_timeout(200)
        check(page.evaluate("document.querySelector('.qc-ln').textContent.length > 0") and '#game/nba/401909952' in state(page)['hash'], where + ' box score: the card opens over the game')
        page.keyboard.press('Escape'); page.wait_for_timeout(400)
        # search results and a team roster go through the same listener
        go(page, '#team/nba/13/roster'); page.wait_for_timeout(300)
        n = page.evaluate("(() => { const a = document.querySelector('[data-child]:not([hidden]) a[href^=\"#player/nba/\"]'); if (!a) return 0; a.click(); return 1; })()")
        page.wait_for_timeout(400)
        check(n == 1 and page.evaluate("document.querySelectorAll('.qc').length") == 1 and state(page)['hash'].startswith('#team/nba/13'), where + ' roster: a player opens the card')
        page.keyboard.press('Escape'); page.wait_for_timeout(400)
        log[:] = [x for x in log if '/player' not in x and 'could not be loaded' not in x]
        errors_clear(log, where)
        ctx.close()


# ---------- round 4, stream B: Following, Settings, News and Watch without personal sections, tab swipe ----------
def touch_swipe(page, x1, y1, x2, y2, steps=6, pause=12):
    """One finger from (x1, y1) to (x2, y2): real TouchEvents made in the page and sent to the element under the first
    point, as a phone targets them (the context needs has_touch). The browser's own scrolling is not driven by these;
    core/swipe.js listens passively and never blocks it."""
    page.evaluate("""async ([x1, y1, x2, y2, steps, pause]) => { const el = document.elementFromPoint(x1, y1) || document.body;
      const fire = (type, x, y, end) => { const t = new Touch({ identifier: 7, target: el, clientX: x, clientY: y, pageX: x + scrollX, pageY: y + scrollY });
        el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, composed: true, touches: end ? [] : [t], targetTouches: end ? [] : [t], changedTouches: [t] })); };
      fire('touchstart', x1, y1);
      for (let i = 1; i <= steps; i++) { await new Promise((r) => setTimeout(r, pause)); fire('touchmove', x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps); }
      fire('touchend', x2, y2, true); }""", [x1, y1, x2, y2, steps, pause])
    page.wait_for_timeout(350)


FREE_Y = """(() => { const sec = document.querySelector('main > section:not([hidden])'); const bar = document.getElementById('tabbar').getBoundingClientRect().top;
  const free = (x, y) => { let e = document.elementFromPoint(x, y); if (!e || !sec.contains(e) || e.closest('input, .shc, [data-noswipe]')) return false;
    for (; e && e !== sec; e = e.parentElement) { if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return false; } return true; };
  for (let y = Math.min(bar - 30, innerHeight - 90); y > 120; y -= 20) if (free(330, y) && free(80, y) && free(200, y)) return y; return null; })()"""
SEL_TAB = "(() => { const t = document.querySelector('main > section:not([hidden]) [data-swipe] [aria-selected=true]'); return t ? t.textContent.trim() : null; })()"


def r4_following(browser):
    """Following (round 5 stream H, Sofascore's Favorites; round 11 F: on For you). The band with Search and Settings;
    For you opens on the followed teams and players in a sideways row (logo or photo, the short name, Add, Edit); Edit
    opens the Edit sheet: My teams and My players are grids with stars and Add, then a Trending list; My leagues. Hide
    scores on the tiles; the empty state and Edit (reorder, unfollow) on real follows. The old Games list by day left
    with the My games pill (Ray, Dec 7: the feed puts the follows' games first). Interaction (swipe, Add, stars) is
    r5_following_tabs."""
    t = '[r4 following]'
    V = 'main > section:not([hidden]) '
    ED = '.ov .fy-ed '
    for w in WIDTHS:
        for theme in ['dark', 'light']:
            ctx = browser.new_context(viewport={'width': w, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce', color_scheme=theme)
            log = []
            page = new_page(ctx, log)
            page.goto(BASE + '#following')
            settle(page)
            page.wait_for_selector(V + '.fd-fol .fd-ft')
            page.wait_for_timeout(400)
            tag = '%s %d %s' % (t, w, theme)
            s = state(page)
            check(s['page'] == 'foryou' and s['overflow'] <= 0 and page.evaluate('location.hash') == '#foryou', '%s #following opens For you with no sideways overflow: %r' % (tag, s))
            check(page.locator(V + '.fy-pills [role=tab]').all_inner_texts() == ['For you', 'Popular'], '%s views For you and Popular (round 11 F) (%s)' % (tag, page.locator(V + '.fy-pills [role=tab]').all_inner_texts()))
            check(page.locator(V + '.topb h1').inner_text() == 'For you', tag + ' title (for screen readers, round 5 K)')
            top = page.evaluate("""(() => { const q = (s) => [...document.querySelectorAll('main > section:not([hidden]) ' + s)];
              return { n: q('.sty').length, icons: q('.topb .topb-sf, .topb .ib').map(e => e.getAttribute('aria-label')),
                gear: (q('.topb .ib[aria-label=Settings] path')[0] || { getAttribute() {} }).getAttribute('d') }; })()""")
            check(top['n'] == 0, '%s no story circles (round 10) (%d)' % (tag, top['n']))
            check(top['icons'] == ['Search RIVL', 'Settings'], '%s the band: the search field then Settings (round 5 K) (%s)' % (tag, top['icons']))
            if w == 390 and theme == 'dark':
                page.evaluate("location.hash = '#today'"); settle(page)
                cog = page.evaluate("document.querySelector('[data-tab=today] .topb .ib[aria-label=Settings] path').getAttribute('d')")
                check(cog and cog == top['gear'], tag + ' one settings gear: For you draws the Games bar glyph')
                for h2 in ['#stats', '#stats/news']:   # round 11: the Leagues tab picks its league in the top strip, as Games does; Watch is full screen video
                    page.evaluate("location.hash = %r" % h2); settle(page)
                    check(page.locator(V + '.topb [aria-label="Search RIVL"]').count() >= 1, '%s %s has the search field' % (tag, h2))
                    pl = page.evaluate("[...document.querySelectorAll('main > section:not([hidden]) .ls-i')].map(e => e.dataset.lk)")
                    check(pl == ['all', 'nba', 'wnba', 'ncaam', 'ncaaw'], '%s %s uses the league strip, no Unrivaled item (round 5, 11): %r' % (tag, h2, pl))
                page.evaluate("location.hash = '#foryou'"); settle(page)
            SMALL = """(() => [...document.querySelectorAll(':is(main > section:not([hidden]), .ov) :is(.fd-ft, .fd-ft-b, .fd-fol-e, .fw-st-a, .fw-star, .fw-add, .fw-tile-a, .fw-row-a, .fw-er-b, .tab, .pill)')].filter(e => { const r = e.getBoundingClientRect(); const cx = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
              if (r.left >= innerWidth - 2 || r.right <= 2 || cx > innerWidth || !r.width) return false; const hit = (y) => { const x = document.elementFromPoint(cx, y); return !!x && (x === e || e.contains(x)); }; const cy = r.top + r.height / 2;
              if (cy < 60 || cy > innerHeight - 100) return false; let up = 0, dn = 0; while (up < 30 && hit(cy - up - 1)) up++; while (dn < 30 && hit(cy + dn + 1)) dn++; return up + dn + 1 < 43.5; }).map(e => e.className))()"""
            row = page.evaluate("""(() => { const q = (s) => [...document.querySelectorAll('main > section:not([hidden]) ' + s)];
              return { tiles: q('.fd-fol .fd-ft:not(.fd-ft--add)').map(e => [e.dataset.kind, e.querySelector('.fd-ft-n').textContent.trim(), !!e.querySelector('.logo, .av')]), add: q('.fd-fol .fd-ft--add').length,
                edit: q('.fd-fol-e').map(e => e.textContent.trim()), ellipsis: q('.fd-ft-n').every(e => getComputedStyle(e).textOverflow === 'ellipsis'),
                row: (() => { const r = q('.fd-fol-s')[0]; return r ? { sx: getComputedStyle(r).overflowX, top: Math.round(r.getBoundingClientRect().top) } : null; })(),
                tilesTop: (() => { const g = q('.fy-grid')[0]; return g ? Math.round(g.getBoundingClientRect().top) : null; })() }; })()""")
            kinds = [k for k, _, _ in row['tiles']]
            check(kinds.count('team') == 7 and kinds.count('player') == 3 and all(m for _, _, m in row['tiles']) and row['add'] == 1 and row['edit'] == ['Edit'] and row['ellipsis'],
                  '%s the follows row: 7 teams (logos) and 3 players (photos), Add, Edit (%s)' % (tag, row['tiles']))
            check(row['row'] and row['row']['sx'] == 'auto' and row['tilesTop'] and row['row']['top'] < row['tilesTop'], '%s the row scrolls sideways and sits above today\'s tiles (%s)' % (tag, row))
            small = page.evaluate(SMALL)
            page.click(V + '.fd-fol-e'); page.wait_for_selector(ED + '.fw-grid .fw-tile'); page.wait_for_timeout(500)
            tm = page.evaluate("""(() => { const q = (s) => [...document.querySelectorAll('.ov .fy-ed ' + s)];
              return { tiles: q('.fw-grid .fw-tile:not(.fw-tile--add)').length, stars: q('.fw-grid .fw-star.is-on').length, add: q('.fw-grid .fw-add').length, names: q('.fw-tile-n').map(e => e.textContent.trim()),
                cut: q('.fw-tile-n').filter(e => e.scrollHeight > e.clientHeight + 1).map(e => e.textContent), pop: q('.fw-pop .fw-row').length, popOff: q('.fw-pop .fw-star:not(.is-on)').length,
                heads: q('.fw-st-t').map(e => e.textContent.trim()), seg: q('.fy-ed-p .seg-i').map(e => e.textContent.trim()), cols: (() => { const c = q('.fw-grid .fw-tile'); return c.length > 1 ? Math.round(c[1].getBoundingClientRect().left - c[0].getBoundingClientRect().left) : 0; })() }; })()""")
            check(tm['seg'] == ['My teams', 'My players', 'My leagues'], '%s Edit sheet: My teams, My players, My leagues (%s)' % (tag, tm['seg']))
            check(tm['tiles'] == 7 and tm['stars'] == 7 and tm['add'] == 1 and tm['cols'] > 100, '%s Teams: a two-column grid of the 7 follows with filled stars, and Add (%s)' % (tag, tm['names']))
            check(not tm['cut'], '%s Teams: no name cut (%s)' % (tag, tm['cut']))
            page.wait_for_selector(ED + '.fw-pop .fw-row'); tm = page.evaluate("[[...document.querySelectorAll('.ov .fy-ed .fw-st-t')].map(e => e.textContent.trim()), document.querySelectorAll('.ov .fy-ed .fw-pop .fw-row').length, document.querySelectorAll('.ov .fy-ed .fw-pop .fw-star:not(.is-on)').length]")
            check(tm[0][:2] == ['My teams', 'Trending teams'] and tm[1] >= 3 and tm[2] == tm[1], '%s Teams: Trending teams with outlined stars (%s)' % (tag, tm))
            page.click(ED + '.fy-ed-p [data-view=players]'); page.wait_for_timeout(500)
            page.wait_for_selector(ED + '.fw-pop .fw-row')
            pp = page.evaluate("""(() => { const q = (s) => [...document.querySelectorAll('.ov .fy-ed ' + s)];
              return { tiles: q('.fw-grid .fw-tile:not(.fw-tile--add)').length, faces: q('.fw-grid .fw-tile .av').length, badges: q('.fw-grid .fw-tile .av .logo, .fw-grid .fw-tile .av-team').length, pop: q('.fw-pop .fw-row').length }; })()""")
            check(pp['tiles'] == 3 and pp['faces'] == 3 and pp['badges'] == 0 and pp['pop'] >= 3, '%s Players: photos with no team badge over the faces, Trending players (%s)' % (tag, pp))
            page.click(ED + '.fy-ed-p [data-view=leagues]'); page.wait_for_timeout(400)
            lg = page.evaluate("[...document.querySelectorAll('.ov .fy-ed .fw-pop .fw-row-n')].map(e => e.textContent.trim())")
            check(lg == ['NBA', 'WNBA', "Men's college", "Women's college", 'Unrivaled'], '%s Leagues: Trending leagues lists every league (%s)' % (tag, lg))
            check(not small, '%s tap targets 44 px or more (%s)' % (tag, small))
            if w == 390:
                for i in ['teams', 'players', 'leagues']:
                    page.click(ED + '.fy-ed-p [data-view=%s]' % i); page.wait_for_timeout(400)
                    bad = page.evaluate(CONTRAST)
                    check(not bad, '%s text contrast on the sheet\'s %s (%s)' % (tag, i, bad))
            page.click('.ov .sheet-done'); page.wait_for_selector('.ov', state='detached')
            errors_clear(log, tag)
            ctx.close()

    # Hide scores: a live tile says where it stands, never the score
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.add_init_script("localStorage.setItem('hw:app:prefs', JSON.stringify({ hideScores: true }))")
    page.goto(BASE + '#foryou')
    settle(page)
    page.wait_for_selector(V + '.fy-grid .fy-g.is-live')
    live = page.locator(V + '.fy-g.is-live').first.inner_text()
    check(not re.search(r'\b\d{2,3}\b\s*-\s*\b\d{2,3}\b', live) and page.locator(V + '.fy-g.is-live .sc-show').count() >= 1, '%s Hide scores: the live tile hides its score (%r)' % (t, live))
    errors_clear(log, t + ' hide scores')
    ctx.close()

    # real follows (storage): nothing followed, then Edit reorders and the stars unfollow through core/follows.js
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    page = new_page(ctx, [])
    page.add_init_script("if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('hw:favs', JSON.stringify({ nba: [], wnba: [], ncaam: [], ncaaw: [] })); }")
    page.goto(BASE.replace('fx=1', 'fx=real') + '#following')
    settle(page)
    page.wait_for_selector(V + '.fy-note .fy-btn')
    check(page.locator(V + '.fy-btn').all_inner_texts() == ['Find teams'] and page.locator(V + '.fd-fol').count() == 0, t + ' nothing followed: For you says what follows do, with Find teams, and no follows row')
    page.evaluate("""import('./core/follows.js').then((f) => { f.toggleTeam('nba', '13'); f.toggleTeam('nba', '2'); f.toggleTeam('nba', '25');
      f.togglePlayer({ lk: 'nba', id: '3945274', name: 'Luka Doncic', short: 'L. Doncic', team: 'LAL', teamId: '13' }); })""")
    page.wait_for_selector(V + '.fd-fol-e')
    check(page.locator(V + '.fd-fol .fd-ft:not(.fd-ft--add)').count() == 4, t + ' a follow shows in the row at once')
    page.click(V + '.fd-fol-e')
    page.wait_for_selector('.ov .fw-st-a')
    page.click('.ov .fw-st-a')
    page.wait_for_selector('.ov .fw-tile .fw-er-b')
    first = page.locator('.ov .fw-grid .fw-tile >> nth=0')
    check(first.locator('.fw-er-b >> nth=0').is_disabled() and not first.locator('.fw-er-b >> nth=1').is_disabled(), t + ' Edit: the first team cannot move earlier, can move later')
    first.locator('.fw-er-b >> nth=1').click()
    page.wait_for_timeout(200)
    order = page.evaluate("HW.favs.all().nba")
    check(order == ['2', '13', '25'], '%s Edit: Move later reorders the stored teams (%s)' % (t, order))
    page.locator('.ov .fw-grid .fw-tile >> nth=0').locator('.fw-star').click()
    page.wait_for_timeout(300)
    order = page.evaluate("HW.favs.all().nba")
    check(order == ['13', '25'] and page.locator('.ov .fw-grid .fw-tile:not(.fw-tile--add)').count() == 2, '%s the filled star unfollows (%s)' % (t, order))
    page.click('.ov .fy-ed-p [data-view=players]')
    page.wait_for_selector('.ov .fw-grid .fw-star.is-on')
    page.locator('.ov .fw-grid .fw-star.is-on').first.click()
    page.wait_for_timeout(200)
    check(page.evaluate("HW.store.get('v5:players', []).length") == 0, t + ' the star on a player unfollows')
    page.click('.ov .sheet-done'); page.wait_for_selector('.ov', state='detached'); page.wait_for_timeout(200)
    check(page.locator(V + '.fd-fol .fd-ft:not(.fd-ft--add)').count() == 2, t + ' the row follows the sheet\'s changes')
    ctx.close()

    # Settings: five groups, rows that work
    for theme in ['dark', 'light']:
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce', color_scheme=theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#settings')
        settle(page)
        tag = t + ' settings ' + theme
        heads = page.locator('[data-child] .sg2-h').all_inner_texts()
        check([h.lower() for h in heads] == ['appearance', 'games', 'notifications', 'following', 'about'], '%s groups: %s' % (tag, heads))
        rows = page.evaluate("[...document.querySelectorAll('[data-child] .sr2')].map(e => [e.querySelector('.sr2-t').textContent.trim(), Math.round(e.getBoundingClientRect().height), !!e.querySelector('.sr2-ic svg')])")
        check(all(r[1] >= 44 and r[2] for r in rows), '%s every row 44 px or more with its icon (%s)' % (tag, rows))
        names = [r[0] for r in rows]
        check(all(n in names for n in ['Theme', 'Hide scores', 'Open Games on', 'My teams', 'My players', 'Use the old RIVL', 'Data sources']), '%s rows: %s' % (tag, names))
        check(not page.evaluate(CONTRAST), '%s text contrast (%s)' % (tag, page.evaluate(CONTRAST)))
        check(state(page)['overflow'] <= 0, tag + ' no sideways overflow')
        page.click('[data-child] #set-scores .tg-s')
        page.wait_for_timeout(150)
        check(page.evaluate("document.documentElement.classList.contains('hide-scores')"), tag + ' Hide scores switches on')
        page.click('[data-child] #set-scores .tg-s')
        page.click('[data-child] #set-league')
        page.wait_for_selector('.ov .fw-cs-r')
        page.wait_for_timeout(300)
        page.click('.ov .fw-cs-r:has-text("WNBA")')
        page.wait_for_selector('.ov', state='detached')
        check(page.locator('[data-child] #set-league .sr2-v').inner_text().strip() == 'WNBA' and page.evaluate("JSON.parse(localStorage.getItem('hw:app:prefs')).league") == 'wnba', tag + ' Open Games on: the sheet picks a league')
        page.click('[data-child] #set-following a.sr2 >> nth=0')
        settle(page)
        page.wait_for_selector('.ov .fy-ed'); page.wait_for_timeout(200)
        check(state(page)['page'] == 'foryou' and page.evaluate('location.hash') == '#foryou' and page.locator('.ov .fy-ed-p [aria-selected=true]').inner_text() == 'My teams', tag + ' My teams opens For you with the Edit sheet on My teams (round 11 F)')
        errors_clear(log, tag)
        ctx.close()

    # Watch keeps clips with team chips; the Following feed is gone
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#watch')
    settle(page)
    page.wait_for_selector('[data-tab=watch] .wt-tab')
    tabs = page.locator('[data-tab=watch] .wt-tab').all_inner_texts()
    check('Following' not in tabs and len(tabs) >= 2, '%s Watch feeds without Following: %s' % (t, tabs))
    check(page.locator('[data-tab=watch] .wv-team').count() >= 1, t + ' Watch clips keep their team chips')
    errors_clear(log, t + ' watch')
    ctx.close()


def r4_swipe(browser):
    """In-page tabs swipe left and right; sideways scrollers keep their own swipe; up and down still scrolls; the bottom
    tabs never move."""
    t = '[r4 swipe]'
    for motion in ['no-preference', 'reduce']:
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion=motion)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today')
        settle(page)
        for h, first in [('#player/nba/3945274', None), ('#team/nba/13', None), ('#game/nba/401909952', None), ('#foryou', 'For you'), ('#stats', None)]:   # round 5 K: no News tab; round 11: For you's views are its tab row
            go(page, h)
            page.wait_for_selector('main > section:not([hidden]) [data-swipe] [aria-selected=true]')
            page.wait_for_timeout(300)
            tag = '%s %s %s' % (t, motion, h)
            tabs = page.evaluate("[...document.querySelectorAll('main > section:not([hidden]) [data-swipe]')][0] ? [...document.querySelector('main > section:not([hidden]) [data-swipe]').querySelectorAll('[role=tab]')].map(e => e.textContent.trim()) : []")
            a = page.evaluate(SEL_TAB)
            check(a == tabs[0] and (first is None or a == first), '%s starts on the first tab (%s of %s)' % (tag, a, tabs))
            bar = page.evaluate("[...document.querySelectorAll('#tabbar [aria-current=page]')].map(a => a.dataset.tab).join()")
            y = page.evaluate(FREE_Y)
            if not check(y is not None, tag + ' has room to swipe outside the sideways scrollers'):
                continue
            touch_swipe(page, 330, y, 80, y + 8)
            settle(page)
            b = page.evaluate(SEL_TAB)
            check(b == tabs[1], '%s a swipe left opens the next tab (%s)' % (tag, b))
            touch_swipe(page, 80, 620, 330, 612)   # anywhere: a table or carousel at its left edge passes a right swipe to the tabs
            settle(page)
            check(page.evaluate(SEL_TAB) == tabs[0], '%s a swipe right goes back (%s)' % (tag, page.evaluate(SEL_TAB)))
            touch_swipe(page, 80, 620, 330, 612)
            settle(page)
            check(page.evaluate(SEL_TAB) == tabs[0], tag + ' a swipe right on the first tab stays')
            y0 = page.evaluate('scrollY')
            touch_swipe(page, 200, 700, 230, 300, steps=10)
            check(page.evaluate(SEL_TAB) == tabs[0], tag + ' an up and down drag does not change the tab')
            check(page.evaluate("[...document.querySelectorAll('#tabbar [aria-current=page]')].map(a => a.dataset.tab).join()") == bar, tag + ' the bottom tab does not move')
            page.evaluate('scrollTo(0, 0)')
            s = state(page)
            check(s['overflow'] <= 0, tag + ' no sideways overflow after swiping')
        # the league pill row (shared with Games) is one row with no sideways scroll, down to 320
        for h in ['#stats/news', '#stats', '#watch']:
            go(page, h)
            page.wait_for_selector('main > section:not([hidden]) .pills--lg')
            page.set_viewport_size({'width': 320, 'height': 844})
            page.wait_for_timeout(350)
            pr = page.evaluate("(() => { const e = document.querySelector('main > section:not([hidden]) .pills--lg'); const l = e.lastElementChild.getBoundingClientRect(); return { over: e.scrollWidth - e.clientWidth, right: Math.round(l.right), n: e.children.length, page: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()")
            check(pr['n'] == 5 and pr['page'] <= 0, '%s %s %s league pills: five in one row that scrolls inside itself at 320, the page does not (round 5): %r' % (t, motion, h, pr))
            page.set_viewport_size({'width': 390, 'height': 844})
            page.wait_for_timeout(150)
        # a swipe that starts on a sideways scroller scrolls it and leaves the tab alone
        for h, sel in [('#player/nba/3945274', '.tabs')]:
            go(page, h)
            page.wait_for_selector('main > section:not([hidden]) ' + sel)
            page.wait_for_timeout(300)
            page.set_viewport_size({'width': 320, 'height': 844})
            page.wait_for_timeout(200)
            r = page.evaluate("""(sel) => { const e = [...document.querySelectorAll('main > section:not([hidden]) ' + sel)].find(x => x.scrollWidth > x.clientWidth + 1 && x.getClientRects().length);
              if (!e) return null; e.scrollLeft = 0; const b = e.getBoundingClientRect(); return { y: b.top + b.height / 2, w: e.scrollWidth - e.clientWidth }; }""", sel)
            tag = '%s %s %s %s' % (t, motion, h, sel)
            if check(r is not None, tag + ' has a sideways scroller at 320'):
                a = page.evaluate(SEL_TAB)
                touch_swipe(page, 280, r['y'], 60, r['y'] + 3)
                settle(page)
                check(page.evaluate(SEL_TAB) == a, '%s a swipe that starts on a scroller with room keeps the tab (%s)' % (tag, a))
            page.set_viewport_size({'width': 390, 'height': 844})
        # the Games day row opts out (Games moves by day with its own swipe)
        go(page, '#today')
        check(page.locator('[data-tab=today] [data-swipe]').count() == 0, '%s %s the Games day row is not a swipe tab row' % (t, motion))
        errors_clear(log, '%s %s' % (t, motion))
        ctx.close()


NO_LIVE_INIT = """(() => { const t = setInterval(() => { try { const d = window.RVFIX && RVFIX.vm && RVFIX.vm.today && RVFIX.vm.today.default; if (!d) return; clearInterval(t);
  for (const l of d.leagues) l.games = (l.games || []).filter(g => g.status !== 'live');
  for (const m of d.myTeams || []) m.live = null; for (const p of d.pills || []) p.liveCount = 0;
} catch (e) { window.__noLiveErr = String(e); } }, 5); })()"""


def r4_shell_games(browser):
    """Round 4, stream A: the five tabs, Search as a sheet, the Games top bar and Live pill, three day tabs and the
    calendar, six league pills in one row, one card per league with More games, no TV line, no My teams blocks, full
    colour logos in dark mode. 390 and 360, dark and light."""
    for w, theme in [(390, 'dark'), (390, 'light'), (360, 'dark')]:
        tag = '[r4 shell %d %s]' % (w, theme)
        ctx = browser.new_context(viewport={'width': w, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(400)
        # 1. bottom tabs (round 5 K: News left the bar)
        tabs = page.evaluate("[...document.querySelectorAll('#tabbar a')].map(a => [a.dataset.tab, a.textContent.trim(), Math.round(a.getBoundingClientRect().height)])")
        check([t[1] for t in tabs] == ['Games', 'Leagues', 'For you', 'Watch'], tag + ' tabs are Games, Leagues, For you, Watch (round 11) (%s)' % [t[1] for t in tabs])
        check(all(t[2] >= 44 for t in tabs), tag + ' tabs are 44 px tall or more')
        # 3. top band (round 5 K, Sofascore): the band colour, a rounded "Search RIVL" field, Settings to its right; no
        #    wordmark, no calendar icon (the day pill's label opens the calendar)
        top = page.evaluate("""(() => { const tb = document.querySelector('[data-tab=today] .topb'); const sf = tb.querySelector('a.topb-sf[href="#search"]'), set = tb.querySelector('a[href="#settings"]');
          const live = document.querySelector('[data-tab=today] .dr5 .livep'); const sz = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
          const hit = (el) => { const r = el.getBoundingClientRect(); const a = getComputedStyle(el, '::after'); return a.content !== 'none' ? Math.max(r.height, parseFloat(a.height) || 0) : r.height; };
          return { order: [Math.round(sf.getBoundingClientRect().left), Math.round(set.getBoundingClientRect().left)], text: sf.textContent.trim(), mag: !!sf.querySelector('svg'),
            wm: document.querySelectorAll('[data-tab=today] .gb-wm').length, cal: document.querySelectorAll('[data-tab=today] .gb-cal, [data-tab=today] [aria-label="Pick a date"]').length,
            icons: tb.querySelectorAll('.ib').length, band: getComputedStyle(tb).backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue('--tb-bg').trim(),
            field: getComputedStyle(sf).backgroundColor, radius: parseFloat(getComputedStyle(sf).borderTopLeftRadius), fh: Math.round(sf.getBoundingClientRect().height), sfHit: Math.round(hit(sf)),
            gear: getComputedStyle(set).color, live: live.textContent.trim(), on: live.getAttribute('aria-pressed'), liveHit: Math.round(hit(live)),
            set: sz(set), right: Math.round(set.getBoundingClientRect().right), h1: (tb.querySelector('h1') || {}).textContent }; })()""")
        check(top['text'] == 'Search RIVL' and top['mag'] and top['order'][0] < top['order'][1], tag + ' the band: a "Search RIVL" field with the magnifier, Settings to its right (%s)' % top)
        check(top['wm'] == 0 and top['cal'] == 0 and top['icons'] == 1, tag + ' no wordmark and no calendar icon at the top; one icon, Settings (%s)' % top)
        check(top['band'] not in ('rgba(0, 0, 0, 0)', 'transparent') and top['radius'] >= top['fh'] / 2 - 1 and top['field'] != top['band'], tag + ' a solid band with a rounded field (%s)' % top)
        check(top['gear'] == 'rgb(255, 255, 255)', tag + ' the Settings gear is white on the band (%s)' % top['gear'])
        check(top['h1'] == 'Games', tag + ' the page title is there for screen readers (%s)' % top['h1'])
        check(top['live'] == 'Live' and top['on'] == 'false', tag + ' Live pill is off and says Live (%s)' % top['live'])
        check(top['liveHit'] >= 44 and top['sfHit'] >= 44 and all(x >= 44 for x in top['set']), tag + ' the band controls answer a 44 px touch (%s)' % top)
        check(top['right'] <= w, tag + ' the band fits (%d)' % top['right'])
        # 4. the day row (round 5 G, Sofascore): Live, then one pill with a left arrow, the day, a right arrow
        days = page.evaluate("""(() => { const row = document.querySelector('[data-tab=today] .dr5'); const kids = [...row.querySelectorAll('.livep, .dsw [role=tab]')];
          return kids.map(d => [d.className.split(' ')[0], d.textContent.trim(), d.getAttribute('aria-selected'), Math.round(d.getBoundingClientRect().height), Math.round(d.getBoundingClientRect().left), Math.round(d.getBoundingClientRect().right)]); })()""")
        check([d[0] for d in days] == ['livep', 'dsw-a', 'dsw-l', 'dsw-a'] and days[2][1] == 'Today' and days[2][2] == 'true', tag + ' Live, then the day pill: arrow, Today, arrow (%s)' % days)
        touch = page.evaluate(TOUCH_JS, '[data-tab=today] .dr5 .livep, [data-tab=today] .dsw [role=tab]')
        check(all(28 <= d[3] <= 32 for d in days) and all(t[1] >= 44 for t in touch) and days[0][5] <= days[1][4] and max(d[5] for d in days) <= w,
              tag + ' the day row (round 5 X, Sofascore): 28 to 32 px tall, each a 44 px touch, Live left of the pill, all fits (%s, touch %s)' % (days, touch))
        page.click('[data-tab=today] .dsw-a >> nth=1'); page.wait_for_timeout(300)
        check(page.evaluate("document.querySelector('[data-tab=today] .dsw-l').textContent.trim()") == 'Tomorrow', tag + ' the right arrow moves to Tomorrow')
        page.click('[data-tab=today] .dsw-a >> nth=1'); page.wait_for_timeout(300)
        lab = page.evaluate("document.querySelector('[data-tab=today] .dsw-l').textContent.trim()")
        check(re.match(r'^[A-Z][a-z]{2} [A-Z][a-z]{2} \d+$', lab), tag + ' past Tomorrow any day is reachable, named like "Tue Dec 8" (%s)' % lab)
        page.click('[data-tab=today] .dsw-a >> nth=0'); page.wait_for_timeout(200); page.click('[data-tab=today] .dsw-a >> nth=0'); page.wait_for_timeout(300)
        check(page.evaluate("document.querySelector('[data-tab=today] .dsw-l').textContent.trim()") == 'Today', tag + ' the left arrow comes back to Today')
        # 5. the league strip in the band (round 5 X, Sofascore's sport strip): names only, all five in one row, a dot where a league is live
        ps = page.evaluate("""(() => { const row = document.querySelector('[data-tab=today] .topb .ls'); const items = [...row.querySelectorAll('.ls-i')];
          return { labels: items.map(p => p.querySelector('.ls-l').textContent), tops: [...new Set(items.map(p => Math.round(p.getBoundingClientRect().top)))].length,
            lefts: items.map(p => Math.round(p.getBoundingClientRect().left)), rights: items.map(p => Math.round(p.getBoundingClientRect().right)), over: row.scrollWidth - row.clientWidth,
            clipped: items.filter(p => { const l = p.querySelector('.ls-l'); return l.scrollWidth > l.clientWidth + 1; }).length, nums: items.filter(p => /[0-9]/.test(p.textContent)).length,
            dots: items.map(p => { const d = p.querySelector('.ls-live'); return d ? [Math.round(d.getBoundingClientRect().width), getComputedStyle(d).backgroundColor] : null; }) }; })()""")
        check(ps['labels'] == ['All', 'NBA', 'WNBA', 'NCAAM', 'NCAAW'], tag + ' strip labels, no Unrivaled (round 5) (%s)' % ps['labels'])
        check(ps['tops'] == 1 and min(ps['lefts']) >= 0 and max(ps['rights']) <= w and ps['over'] <= 0 and ps['clipped'] == 0 and ps['nums'] == 0, tag + ' strip: all five in one row with no scrolling, no name cut, no counts %s' % ps)
        live_dots = [d for d in ps['dots'] if d]
        check(len(live_dots) >= 2 and all(d[0] <= 8 for d in live_dots), tag + ' a small dot (no number) on each league with live games (%s)' % ps['dots'])
        check(all(hue(d[1]) is not None and 100 < hue(d[1]) < 170 for d in live_dots), tag + ' the live dot is green')
        page.reload(); settle(page); page.wait_for_timeout(300)
        # 6, 8. rows and blocks
        rows = page.evaluate("""(() => { const root = document.querySelector('[data-tab=today]');
          const live = [...root.querySelectorAll('.gr--live')].map(r => { const s = r.querySelector('.gr-st'), w = r.querySelector('.gr-when').getBoundingClientRect(), v = [...r.querySelectorAll('.gr-v')].map(e => e.getBoundingClientRect());
            /* round 10 (the one game row): the clock sits in the left column, the two scores stacked at the right, one above the other */
            return [Math.round(s.getBoundingClientRect().left - w.left), v.length === 2 ? Math.round(Math.abs(v[1].right - v[0].right)) : 999, v.length === 2 ? Math.round(v[1].top - v[0].top) : -1, getComputedStyle(s).color, getComputedStyle(r.querySelector('.gr-v')).color, getComputedStyle(r.querySelector('.gr-n')).color]; });
          return { tv: document.querySelectorAll('.mr-tv').length, live, mine: root.querySelectorAll('[aria-label="My teams"], [aria-label="My players"], .tts').length,
            follow: [...root.querySelectorAll('.lc-t')].filter(t => t.textContent === 'Following').length, cards: [...root.querySelectorAll('.lc--one .lc-t')].map(t => t.textContent),
            heads: [...root.querySelectorAll('.lc--one .lc-k')].map(t => t.textContent), rows: root.querySelectorAll('.lc--one:not(.lc--following) .gr').length,
            total: new Set([...root.querySelectorAll('.lc--one:not(.lc--following) .gr')].map(r => r.dataset.game)).size }; })()""")
        check(rows['tv'] == 0, tag + ' no TV network line in any game row')
        check(len(rows['live']) >= 1 and all(a <= 1 and b <= 1 and c >= 16 and hue(d) is not None and (hue(d) < 20 or hue(d) > 340) and e == f for a, b, c, d, e, f in rows['live']), tag + ' live: the clock in live red in the left column, the two scores stacked at the right in ink (round 10) %s' % rows['live'])
        check(rows['mine'] == 0 and rows['follow'] <= 1, tag + ' no My teams or My players blocks on Games; at most the one Following card (round 5)')
        check(rows['rows'] > 0 and rows['rows'] == rows['total'], tag + ' every game of the day is listed once (%d rows, %d games)' % (rows['rows'], rows['total']))
        check([c for c in rows['cards'] if c != 'Following'][:1] == ['NBA'] and rows['cards'].index('Following') == 0 and all(h in ('USA', 'NCAA Men', 'NCAA Women') for h in rows['heads']), tag + ' one card per league, no game count in the header, only the scope at its right (round 5 X, the Unrivaled hub) %s %s' % (rows['cards'], rows['heads']))
        # 3. Live pill on
        page.click('[data-tab=today] .livep'); page.wait_for_timeout(250)
        lv = page.evaluate("""(() => { const root = document.querySelector('[data-tab=today]'); const p = root.querySelector('.livep');
          return { text: p.textContent.replace(/\\s+/g, ' ').trim(), on: p.getAttribute('aria-pressed'), bg: getComputedStyle(p).backgroundColor, rows: root.querySelectorAll('.lc--one:not(.lc--following) .gr').length, live: root.querySelectorAll('.lc--one:not(.lc--following) .gr--live').length,
            note: (root.querySelector('.liveonly-n') || {}).textContent || '', heads: [...root.querySelectorAll('.lc--one .lc-k')].map(t => t.textContent) }; })()""")
        check(lv['on'] == 'true' and re.match(r'^Live ?\d+$', lv['text']) and hue(lv['bg']) is not None and (hue(lv['bg']) < 20 or hue(lv['bg']) > 340), tag + ' Live on is filled red with the live count (round 5) (%s, %s)' % (lv['text'], lv['bg']))
        check(lv['rows'] == lv['live'] and lv['live'] >= 1 and int(re.sub(r'\D', '', lv['text'])) == lv['live'], tag + ' only live games are listed (%d of %d)' % (lv['live'], lv['rows']))
        check('Tap Live again to see all %d' % rows['total'] in lv['note'] and all(re.match(r'^\d+ live$', h) or h in ('USA', 'NCAA Men', 'NCAA Women') for h in lv['heads']), tag + ' it says how to see all games; a card head shows its scope or a live count (round 5 X) (%s, %s)' % (lv['note'], lv['heads']))
        check(state(page)['overflow'] <= 0, tag + ' no sideways overflow with Live on')
        page.click('[data-tab=today] .livep'); page.wait_for_timeout(200)
        check(page.evaluate("document.querySelectorAll('[data-tab=today] .lc--one:not(.lc--following) .gr').length") == rows['rows'], tag + ' Live off brings every game back')
        # 4. calendar
        page.click('[data-tab=today] .dsw-l'); page.wait_for_timeout(500)
        cal = page.evaluate("""(() => { const c = document.querySelector('.ov .cal'); if (!c) return null; const r = c.getBoundingClientRect();
          const ds = [...c.querySelectorAll('.cal-d')];
          return { title: c.querySelector('.cal-t').textContent, cells: ds.length, today: c.querySelectorAll('.cal-d.is-today').length, sel: c.querySelectorAll('.cal-d.is-sel').length,
            dots: c.querySelectorAll('.cal-g .cal-dot').length, my: c.querySelectorAll('.cal-g .cal-dot--my').length, bottom: Math.round(r.bottom), vh: innerHeight, left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth,
            small: ds.filter(d => { const b = d.getBoundingClientRect(); return b.width < 44 || b.height < 44; }).length, heads: [...c.querySelectorAll('.cal-w')].map(x => x.textContent).join(''),
            nav: [...c.querySelectorAll('.cal-nav')].map(b => Math.round(b.getBoundingClientRect().width)), key: c.querySelector('.cal-key').textContent }; })()""")
        if check(cal is not None, tag + ' the calendar icon opens the month sheet'):
            check(re.match(r'^[A-Z][a-z]+ \d{4}$', cal['title']) and cal['cells'] in (28, 35, 42) and cal['heads'] == 'SunMonTueWedThuFriSat', tag + ' a month grid, Sun to Sat as Sofascore (%s, %d days)' % (cal['title'], cal['cells']))
            check(cal['today'] == 1 and cal['sel'] == 1, tag + ' today is marked')
            check(cal['dots'] >= 1 and cal['my'] >= 1, tag + ' dots on days with games (%d), accent dots when followed teams play (%d)' % (cal['dots'], cal['my']))
            check(cal['small'] == 0 and all(n >= 44 for n in cal['nav']), tag + ' days and month arrows are 44 px targets')
            check(cal['bottom'] <= cal['vh'] + 1 and cal['left'] >= 0 and cal['right'] <= cal['vw'], tag + ' the sheet fits the screen')
            check('Game days for your teams' in cal['key'], tag + ' the key explains the marks (Sofascore: game days for your teams)')
            t0 = page.evaluate("document.querySelector('.cal-t').textContent")
            page.click('.cal-nav[aria-label="Next month"]'); page.wait_for_timeout(150)
            check(page.evaluate("document.querySelector('.cal-t').textContent") != t0, tag + ' the arrow moves to the next month')
            page.click('.cal-nav[aria-label="Previous month"]'); page.wait_for_timeout(150)
            target = page.evaluate("(() => { const ds = [...document.querySelectorAll('.cal-d:not(.is-off):not(.is-today)')]; const d = ds[ds.length - 3]; return d.dataset.day; })()")
            page.click('.cal-d[data-day="%s"]' % target); page.wait_for_timeout(500)
            d4 = page.evaluate("(() => { const l = document.querySelector('[data-tab=today] .dsw-l'); return [l.dataset.day, l.textContent.trim(), Math.round(document.querySelector('[data-tab=today] .dsw').getBoundingClientRect().right)]; })()")
            check(page.evaluate("!document.querySelector('.ov .cal')") or page.evaluate("!document.querySelector('.ov.is-in')"), tag + ' picking a day closes the sheet')
            # round 5 J: the first pick shows Sofascore's one-time tip; Close dismisses it for good
            tip = page.evaluate("(() => { const t = document.querySelector('.ov--tip .tip5'); return t ? [t.querySelector('.tip5-t').textContent, Math.round(t.querySelector('.tip5-b').getBoundingClientRect().height)] : null; })()")
            check(tip is not None and tip[0] == 'To change the date, swipe left or right.' and tip[1] >= 44, tag + ' the first pick shows the swipe tip once, with a 44 px Close (%s)' % tip)
            if tip: page.click('.tip5-b'); page.wait_for_timeout(350)
            check(d4[0] == target and re.match(r'^([A-Z][a-z]{2} [A-Z][a-z]{2} \d+|Yesterday|Tomorrow)$', d4[1]), tag + ' the picked day shows in the day pill (%s)' % d4)
            check(d4[2] <= w and state(page)['overflow'] <= 0, tag + ' the day pill fits')
            page.click('[data-tab=today] .dsw-l'); page.wait_for_timeout(500)
            check(page.evaluate("!!document.querySelector('.ov .cal')"), tag + ' tapping the day label opens the calendar too')
            page.click('.cal-d.is-today'); page.wait_for_timeout(400)
            check(page.evaluate("!document.querySelector('.ov--tip')"), tag + ' the swipe tip shows only once')
            check(page.evaluate("document.querySelector('[data-tab=today] .dsw-l').textContent.trim()") == 'Today', tag + ' picking today in it comes back to Today')
        # 2. search (round 12 Q2: a full page as Sofascore opens it, no longer a sheet; same intent: chips, focus, Suggestions,
        # answer on top, results with pictures, Players chip, Back, empty on reopening, a result opens its page, Recent)
        SP = "document.querySelector('[data-child]:not([hidden]) .ss-page')"
        page.click('[data-tab=today] .topb-sf'); settle(page); page.wait_for_timeout(300)
        ss = page.evaluate("""(() => { const s = %s; if (!s) return null; const r = s.getBoundingClientRect();
          const chips = [...s.querySelectorAll('.ss-chip')].map(c => { const b = c.getBoundingClientRect(); return [c.textContent, Math.round(b.left - r.left), Math.round(r.right - b.right), c.scrollWidth <= c.clientWidth + 1, Math.max(b.height, parseFloat(getComputedStyle(c, '::after').height) || 0)]; });
          return { hash: location.hash, page: document.documentElement.dataset.page, chips, back: !!s.querySelector('.ss-back'), focus: document.activeElement && document.activeElement.className,
            heads: [...s.querySelectorAll('.ss-h')].map(h => h.textContent.trim()), tags: s.querySelectorAll('.ss-tag').length }; })()""" % SP)
        if check(ss is not None, tag + ' the field opens Search'):
            check(ss['hash'] == '#search' and ss['page'] == 'search', tag + ' Search is a full page')
            check([c[0] for c in ss['chips']] == ['All', 'Teams', 'Players', 'Games', 'Leagues'], tag + ' chips All, Teams, Players, Games, Leagues')
            check(all(c[1] >= 0 and c[2] >= 0 and c[3] for c in ss['chips']), tag + ' every chip fits, none cut off %s' % ss['chips'])
            check(all(c[4] >= 44 for c in ss['chips']), tag + ' chips answer a 44 px touch')
            check(ss['back'] and 'ss-in' in (ss['focus'] or ''), tag + ' back arrow and the field, focused')
            check('Suggestions' in ss['heads'] and ss['tags'] >= 4, tag + ' Suggestions when the field is empty %s' % ss['heads'])
            page.fill('[data-child]:not([hidden]) .ss-in', 'lakers'); page.wait_for_timeout(1300)
            rs = page.evaluate("""(() => { const s = %s; const b = s.querySelector('.ss-body');
              return { groups: [...s.querySelectorAll('.sg')].map(g => g.dataset.group), ans: !!s.querySelector('.ss-ans'), pics: s.querySelectorAll('.sg .logo img, .sg .av, .sg .face, .sg img').length, wide: document.documentElement.scrollWidth - innerWidth }; })()""" % SP)
            check(rs['ans'] and 'local' in rs['groups'] and rs['pics'] >= 2, tag + ' the answer and results with photos and logos (%s)' % rs['groups'])
            check(rs['wide'] <= 0, tag + ' results fit the screen')
            page.click('[data-child]:not([hidden]) .ss-chip[data-chip="players"]'); page.wait_for_timeout(200)
            check(set(page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .sg')].map(g => g.dataset.group)")) <= {'players', 'local'}, tag + ' the Players chip shows players only')
            page.click('[data-child]:not([hidden]) .ss-chip[data-chip="all"]'); page.wait_for_timeout(150)
            page.go_back(); settle(page); page.wait_for_timeout(300)
            check(state(page)['page'] == 'today', tag + ' Back closes Search and returns to Games')
            page.click('[data-tab=today] .topb-sf'); settle(page); page.wait_for_timeout(300)
            check(page.evaluate("document.querySelector('[data-child]:not([hidden]) .ss-in').value") == '', tag + ' it opens with an empty field')
            page.fill('[data-child]:not([hidden]) .ss-in', 'lakers'); page.wait_for_timeout(1300)
            page.click('[data-child]:not([hidden]) .sg a[href^="#team/"]'); settle(page); page.wait_for_timeout(300)
            st = state(page)
            check(st['page'] == 'team' and st['current'] == ['today'], tag + ' a result opens its page (%s)' % st['hash'])
            page.go_back(); settle(page); page.wait_for_timeout(300)
            check(state(page)['page'] == 'search' and page.evaluate("document.querySelector('[data-child]:not([hidden]) .ss-in').value") == 'lakers', tag + ' Back from the result returns to the same search')
            page.go_back(); settle(page); page.wait_for_timeout(300)
            page.click('[data-tab=today] .topb-sf'); settle(page); page.wait_for_timeout(300)
            check(page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .ss-rec .lr-title')].map(h => h.textContent.trim())") == ['lakers'] and page.evaluate("!!document.querySelector('[data-child]:not([hidden]) .ss-clear')"), tag + ' the search that led to a result is under Recent, with Clear')
            page.go_back(); settle(page); page.wait_for_timeout(300)
        # other tab roots, the Following route, #search as a route
        for tab in ['following', 'watch']:   # round 5 K: every tab root has the band with the search field; round 5 X (Ray): but Watch; round 6: no Leagues tab (For you is stream AB's)
            page.click('#tabbar a[data-tab=%s]' % tab); settle(page); page.wait_for_timeout(300)
            st = state(page)
            check(st['current'] == [tab] and st['visible'] == [tab], tag + ' the %s tab opens its root' % tab)
            has = page.evaluate("(() => { const f = document.querySelector('[data-tab=%s] .topb .topb-sf[href=\"#search\"]'); return !!f && f.textContent.trim() === 'Search RIVL' && !!f.parentElement.querySelector('a[href=\"#settings\"]'); })()" % tab)
            if tab == 'watch':
                check(not has and page.evaluate("!document.querySelector('[data-tab=watch] .topb, [data-tab=watch] .topb-sf')"), tag + ' Watch has no search band (round 5 X)')
            else:
                if check(has, tag + ' %s has the band: Search RIVL and Settings' % tab):
                    page.click('[data-tab=%s] .topb-sf' % tab); settle(page); page.wait_for_timeout(300)
                    check(state(page)['page'] == 'search' and state(page)['current'] == [tab], tag + ' the field on %s opens Search under that tab' % tab)
                    page.go_back(); settle(page); page.wait_for_timeout(300)
        page.goto(BASE + '#search'); page.reload(); settle(page); page.wait_for_timeout(300)
        sp = page.evaluate("({ page: document.documentElement.dataset.page, panel: !!document.querySelector('[data-child] .ss-page .ss-in'), chips: document.querySelectorAll('[data-child] .ss-chip').length, cur: [...document.querySelectorAll('#tabbar [aria-current=page]')].map(a => a.dataset.tab) })")
        check(sp['page'] == 'search' and sp['panel'] and sp['chips'] == 5 and sp['cur'] == ['today'], tag + ' #search still works as a route %s' % sp)
        check(state(page)['overflow'] <= 0, tag + ' no sideways overflow on #search')
        # 9. logos in dark mode
        page.goto(BASE + '#today'); page.reload(); settle(page); page.wait_for_timeout(400)
        lg = page.evaluate("""(() => { const root = document.querySelector('[data-tab=today]'); const imgs = [...root.querySelectorAll('.gr .logo img')];
          const dark = imgs.filter(i => /500-dark/.test(i.getAttribute('src') || '') || i.classList.contains('logo-d')).length;
          const i = imgs[0]; i.dataset.art = 'dark'; const bg = getComputedStyle(i).backgroundColor; delete i.dataset.art; const plain = getComputedStyle(i).backgroundColor;
          return { n: imgs.length, dark, bg, plain }; })()""")
        # round 12 (Ray): on dark the dark-page art is offered beside the light art (the light one shows if it fails), and
        # no logo stands on a light chip or disc any more
        check(lg['n'] > 0 and lg['dark'] > 0, tag + ' game rows carry ESPN\'s dark-page art for dark pages (%d of %d)' % (lg['dark'], lg['n']))
        check(lg['bg'] in ('rgba(0, 0, 0, 0)', 'transparent') and lg['plain'] in ('rgba(0, 0, 0, 0)', 'transparent'), tag + ' no chip behind a logo, dark art or not (%s, %s)' % (lg['bg'], lg['plain']))
        errors_clear(log, tag)
        ctx.close()

    # Live on with nothing live: the empty state, the next tip and that game
    for theme in ['dark', 'light']:
        tag = '[r4 no live %s]' % theme
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        ctx.add_init_script(NO_LIVE_INIT)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(500)
        check(page.evaluate("document.querySelectorAll('[data-tab=today] .ls-live').length") == 0, tag + ' no live dots in the league strip with nothing live')
        page.click('[data-tab=today] .livep'); page.wait_for_timeout(300)
        e = page.evaluate("""(() => { const root = document.querySelector('[data-tab=today]'); const n = root.querySelector('.nextg');
          return { title: (root.querySelector('.nolive-t') || {}).textContent, sub: (root.querySelector('.nolive-s') || {}).textContent || '', pill: root.querySelector('.livep').textContent.replace(/\\s+/g, ' ').trim(),
            next: n ? n.textContent.replace(/\\s+/g, ' ').trim() : null, href: n ? n.getAttribute('href') : null, rows: root.querySelectorAll('.gr').length, when: n ? n.querySelector('.nextg-w').textContent : '' }; })()""")
        check(e['title'] == 'No live games right now', tag + ' says No live games right now')
        check(re.match(r'^Next tip is at \d{1,2}:\d\d [AP]M$', e['sub']) is not None and e['when'] and e['when'] in e['sub'], tag + ' with the next tip time (%s)' % e['sub'])
        check(e['next'] and (e['href'] or '').startswith('#game/') and e['rows'] == 0, tag + ' and that game, as a link (%s)' % e['next'])
        check(e['pill'] == 'Live', tag + ' the green pill carries no count')
        check(state(page)['overflow'] <= 0, tag + ' no sideways overflow')
        errors_clear(log, tag)
        ctx.close()

    # a busy college day: one More games row per college league that opens in place
    tag = '[r4 college]'
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.add_init_script(BUSY_INIT.replace("c.id = String(c.id) + 'x' + i;", "c.id = String(c.id) + 'x' + i; for (const t of [c.home, c.away]) { if (!t) continue; t.followed = false; if (i % 3) t.rank = null; t.conferenceId = ['2', '7', '8', '23', '4', '3', '29', '44', '62', '18'][i % 10]; } c.followed = false;"))
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(900)
    c = page.evaluate("""(() => { const out = {}; for (const k of ['ncaam', 'ncaaw']) { const card = document.querySelector('[data-tab=today] .lc--' + k); if (!card) { out[k] = null; continue; }
      out[k] = { head: (card.querySelector('.lc-sc, .lc-h--band .lc-k') || {}).textContent, secs: [...card.querySelectorAll('.lc-st')].map(s => s.textContent), more: [...card.querySelectorAll('.lc-more')].map(b => b.textContent.trim()), rows: card.querySelectorAll('.gr').length, top: Math.round(card.getBoundingClientRect().top) }; }
      out.order = [...document.querySelectorAll('[data-tab=today] .lc--one .lc-t')].map(t => t.textContent); out.split = document.querySelectorAll('[data-tab=today] .lc--split').length; return out; })()""")
    check(c['order'].index("Men's college") < c['order'].index("Women's college") and c['split'] == 0, tag + " Men's then Women's, one card each %s" % c['order'])
    OPEN = ['My teams', 'Top 25', 'ACC', 'Big Ten', 'Big 12', 'SEC', 'Big East']
    for k in ['ncaam', 'ncaaw']:
        x = c[k]
        if not check(x is not None, tag + ' %s card' % k):
            continue
        check(x['head'] == {'ncaam': 'NCAA Men', 'ncaaw': 'NCAA Women'}[k], tag + ' %s header: the scope line, no count (Sofascore, round 5 J) (%s)' % (k, x['head']))
        check(all(s in OPEN for s in x['secs']) and x['secs'] == [s for s in OPEN if s in x['secs']], tag + ' %s open sections in order %s' % (k, x['secs']))
        check(len(x['more']) == 1 and re.match(r'^More games \(\d+\)$', x['more'][0]), tag + ' %s has ONE More games (N) row %s' % (k, x['more']))
    y0 = page.evaluate("(() => { const b = document.querySelector('[data-tab=today] .lc--ncaam .lc-more'); b.scrollIntoView({ block: 'center' }); return Math.round(b.getBoundingClientRect().top); })()")
    page.click('[data-tab=today] .lc--ncaam .lc-more'); page.wait_for_timeout(300)
    o = page.evaluate("""(() => { const card = document.querySelector('[data-tab=today] .lc--ncaam'); const secs = [...card.querySelectorAll('.lc-sh')];
      return { rows: card.querySelectorAll('.gr').length, more: card.querySelector('.lc-more').textContent.trim(), exp: card.querySelector('.lc-more').getAttribute('aria-expanded'), secs: secs.length,
        w: document.querySelector('[data-tab=today] .lc--ncaaw .lc-more').getAttribute('aria-expanded') }; })()""")
    n_more = int(re.match(r'^More games \((\d+)\)$', c['ncaam']['more'][0]).group(1)) if c['ncaam'] and c['ncaam']['more'] else -1
    check(o['rows'] == c['ncaam']['rows'] + n_more and o['exp'] == 'true' and o['more'] == 'Fewer games', tag + ' More games (%d) opens exactly that many more rows in place (%d to %d)' % (n_more, c['ncaam']['rows'], o['rows']))
    check(o['w'] == 'false', tag + " the women's card keeps its own More row closed")
    check(state(page)['overflow'] <= 0, tag + ' no sideways overflow')
    errors_clear(log, tag)
    ctx.close()


def r5_news(browser):
    """Round 5, stream E (Ray, Dec 6): a News row names the player the headline names and his own team, never the first
    tag (the Tatum story said "Payton Pritchard, Detroit Pistons"); Injuries holds injury news only, titled Injuries, the
    chip saying the status; a row with no photo shows a logo on a disc, never an empty grey circle; a game story with no
    photo gets a matchup header with each logo whole and sharp, at 360 and 390, light and dark."""
    for w in [360, 390]:
        for theme in ['light', 'dark']:
            tag = '[r5 news %d %s]' % (w, theme)
            ctx = browser.new_context(viewport={'width': w, 'height': 800}, device_scale_factor=3, reduced_motion='reduce')
            ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify(%r)) } catch (e) {}" % theme)
            log = []
            page = new_page(ctx, log)
            page.goto(BASE + '#news/injuries')   # round 5 Z: the old address opens the Leagues hub picking a league for Injuries
            settle(page)
            check(page.evaluate("location.hash") == '#stats/injuries' and page.locator('[data-tab=stats] .lh-row[href="#league/nba/injuries"]').count() == 1, tag + ' #news/injuries picks a league for Injuries')
            # the league's Injuries tab: the report grouped by team, each player under his own team, status Out red
            page.goto(BASE + '#league/nba/injuries'); settle(page)
            page.wait_for_selector('[data-child] .lz-ir')
            o = page.evaluate("""() => [...document.querySelectorAll('[data-child] .lz-inj')].map((c) => ({ team: c.querySelector('.lz-tt').textContent.trim(),
              rows: [...c.querySelectorAll('.lz-ir')].map((r) => ({ name: r.querySelector('.lz-nm').textContent.trim(), st: r.querySelector('.lz-st').textContent.trim(),
                cls: r.querySelector('.lz-st').className, color: getComputedStyle(r.querySelector('.lz-st')).color, face: !!r.querySelector('.av') })) }))""")
            det = [g for g in o if g['team'] == 'Detroit Pistons']
            cade = [r for g in det for r in g['rows'] if r['name'] == 'Cade Cunningham']
            check(cade and cade[0]['st'] == 'Out' and 'is-out' in cade[0]['cls'], tag + ' Cade Cunningham under Detroit Pistons, Out (%s)' % cade)
            check(all(r['face'] for g in o for r in g['rows']), tag + ' every injury row has a face or initials, no empty grey circle')
            check(all(r['st'] not in ('Lineup', '') for g in o for r in g['rows']), tag + ' no Lineup or empty status chip')
            # News: ESPN's NBA stories as Sofascore's cards (image, bold title, summary, source and date)
            page.goto(BASE + '#league/nba/news'); settle(page)
            page.wait_for_selector('[data-child] .nwc')
            nw = page.evaluate("(() => { const a = document.querySelector('[data-child] .nwc[href=\"#article/nba/990101\"]'); return a ? [a.querySelector('b').textContent, !!a.querySelector('.nwc-d'), a.querySelector('.nwc-s').textContent] : null; })()")
            check(nw and nw[0].startswith('Doncic scores 41') and nw[1] and nw[2].startswith('ESPN'), tag + ' the NBA News tab: story cards with title, summary, source (%s)' % nw)
            # the matchup header of a game story with no photo
            page.goto(BASE + '#article/ncaam/990303')
            settle(page)
            page.wait_for_selector('.art-vs')
            h = page.evaluate("""() => { const top = document.querySelector('.art-vs').getBoundingClientRect();
              const lg = [...document.querySelectorAll('.art-vs-lg')].map((i) => { const r = i.getBoundingClientRect(); return { x: r.left, r: r.right, y: r.top, b: r.bottom, w: r.width, src: i.getAttribute('src') }; });
              return { w: top.width, h: top.height, lg, names: [...document.querySelectorAll('.art-vs-n')].map((n) => n.textContent.trim()),
                ow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; }""")
            lg = h['lg']
            check(len(lg) == 2 and h['names'] == ['Duke', 'Kentucky'], tag + ' two logos, away then home, names under them (%s)' % h['names'])
            check(all(96 <= x['w'] <= 120 for x in lg), tag + ' logos 96 to 120 px (%s)' % [x['w'] for x in lg])
            check(len(lg) == 2 and lg[0]['x'] >= 0 and lg[0]['r'] <= h['w'] / 2 and lg[1]['x'] >= h['w'] / 2 and lg[1]['r'] <= h['w'] and all(x['y'] >= 0 and x['b'] <= h['h'] for x in lg),
                  tag + ' each logo whole inside its own half (%s)' % lg)
            check(all('/500/' in (x['src'] or '') for x in lg), tag + " ESPN's 500 px art (%s)" % [x['src'] for x in lg])
            check(h['ow'] <= 0, tag + ' no sideways overflow')
            errors_clear(log, tag)
            ctx.close()




def r5_d(browser):
    """Round 5, stream D: the game header has no line between its pieces at any scroll position or pixel density, the new
    header layout (logos at the edges, bigger score and names, a soft edge under the pinned bar), bigger lineup photos
    and game page type, the Following league pills and the Coming up day cards."""
    import io
    from PIL import Image
    # ---- no seam: with the band's words hidden, no pixel row in the band stands apart from both rows next to it
    for dsf in [2, 2.625, 2.75, 3]:
        for w in ([360, 390, 412] if dsf == 2.625 else [390]):
            for h in ['#game/nba/401910201', '#game/nba/401910203']:
                ctx = browser.new_context(viewport={'width': w, 'height': 844}, device_scale_factor=dsf, reduced_motion='reduce')
                ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify('light'))")
                log = []
                page = new_page(ctx, log)
                page.goto(BASE + h)
                settle(page)
                page.add_style_tag(content='[data-child] .gh-p > :not(.gh-bg), #tabbar { visibility: hidden !important; }')
                worst = (0, None)
                for y in [0, 2.5, 13, 44.4, 65, 87.6, 104, 150.7, 208, 325]:
                    page.evaluate('scrollTo(0, %s)' % y)
                    page.wait_for_timeout(30)
                    bot = page.evaluate("document.querySelector('[data-child]:not([hidden]) .gh-tabs').getBoundingClientRect().bottom")
                    img = Image.open(io.BytesIO(page.screenshot(clip={'x': 0, 'y': 0, 'width': w, 'height': bot}))).convert('RGB')
                    for cx in [1, w - 2]:
                        col = [255 * _lum(img.getpixel((int(cx * dsf), r))) for r in range(img.height - 1)]
                        for r in range(1, len(col) - 1):
                            lo, hi = min(col[r - 1], col[r + 1]), max(col[r - 1], col[r + 1])
                            d = max(lo - col[r], col[r] - hi, 0)
                            if d > worst[0]:
                                worst = (d, (y, cx, r))
                check(worst[0] < 6, '[r5 d seam %d @%s %s] no line in the header band at any scroll position (worst %.1f at %s)' % (w, dsf, h[-3:], worst[0], worst[1]))
                ctx.close()

    for w in [360, 390]:
        for theme in ['light', 'dark']:
            t = '[r5 d %d %s]' % (w, theme)
            ctx = browser.new_context(viewport={'width': w, 'height': 844}, reduced_motion='reduce')
            ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
            log = []
            page = new_page(ctx, log)
            page.goto(BASE + '#today')
            settle(page)
            HD = """(() => { const d = document.querySelector('[data-child]:not([hidden])'); const rc = (e) => e.getBoundingClientRect(); const px = (e, k) => parseFloat(getComputedStyle(e)[k]);
              const lg = [...d.querySelectorAll('.mh-team .logo--head')].map(rc), nm = [...d.querySelectorAll('.mh-name')], sc = d.querySelector('.mh-score'), mid = rc(d.querySelector('.mh-mid'));
              return { back: !!d.querySelector('.gh-back'), pieces: d.querySelectorAll('.gh-p > .gh-bg > .gh-c').length, logo: lg.map(r => Math.round(r.width)), logoEdge: [Math.round(lg[0].left), Math.round(innerWidth - lg[1].right)],
                clear: lg[0].right <= rc(sc).left - 4 && lg[1].left >= rc(sc).right + 4, score: px(sc, 'fontSize'), name: nm.map(e => px(e, 'fontSize')), nameUnder: nm.every((e, i) => rc(e).top >= lg[i].bottom - 1 && rc(e).top >= mid.bottom - 1),
                sub: [...d.querySelectorAll('.mh-sub')].map(e => px(e, 'fontSize')), tab: px(d.querySelector('.gh-tabs .tab'), 'fontSize'), tv: /ESPN|TNT|NBC|Prime|Peacock|ABC/.test(d.querySelector('.mh').textContent),
                fits: [...d.querySelectorAll('.mh-name, .mh-sub')].every(e => rc(e).left >= 0 && rc(e).right <= innerWidth) && rc(nm[0]).right + 8 <= rc(nm[1]).left, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()"""
            for tag, h in [('live', '#game/nba/401910201'), ('final', '#game/nba/401909952'), ('before tip', '#game/nba/401910203')]:
                go(page, h)
                o = page.evaluate(HD)
                # round 5 stream L (Sofascore's layout): a follow star at each outer edge, the logo next to it
                check(o['back'] and o['pieces'] == 3, '%s %s: a pinned backing behind the bar and tabs, one opaque paint per piece, the bar see-through over it (%s)' % (t, tag, o['pieces']))
                check(all(x >= 48 for x in o['logo']) and o['logoEdge'][0] <= 72 and o['logoEdge'][1] <= 72 and o['clear'], '%s %s: 48 px logos (Sofascore) beside the edge stars, clear of the score (%s)' % (t, tag, o))
                check(o['score'] >= 28.5 and all(x >= 14 for x in o['name']) and all(x >= 14 for x in o['sub']) and o['tab'] >= 16.5, '%s %s: Sofascore sizes: score 28.5, names 14, records 14, tabs 16.5 (%s)' % (t, tag, o))
                check(o['nameUnder'] and o['fits'] and o['overflow'] <= 0 and not o['tv'], '%s %s: names under the logos and the score, nothing off screen, no where to watch in the header (%s)' % (t, tag, o))
            # a three digit score still clears the logos
            go(page, '#game/nba/401909952')
            page.evaluate("(() => { const n = document.querySelectorAll('[data-child]:not([hidden]) .mh-score .gh-n'); n[0].textContent = '148'; n[1].textContent = '146'; })()")
            o = page.evaluate(HD)
            check(o['clear'] and o['overflow'] <= 0, '%s a 148 - 146 score clears both logos (%s)' % (t, o))
            page.goto(BASE + '#today')   # the renderer's own text nodes were written over: start clean
            page.reload()
            settle(page)
            del log[:]
            # the collapse (round 5 stream L, Sofascore): the bar is see-through over the pinned backing; tied to the scroll
            # position the logos and the score shrink and rise into the bar while the rest fades, and the small copy in the
            # bar takes over where they land; the tab row pins right under the bar
            ctx_m = browser.new_context(viewport={'width': w, 'height': 844}, reduced_motion='no-preference')
            ctx_m.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
            mp = new_page(ctx_m, log)
            mp.goto(BASE + '#game/nba/401909952')
            settle(mp)
            mp.wait_for_timeout(250)
            CL = """(() => { const d = document.querySelector('[data-child]:not([hidden])'); const rc = (e) => e.getBoundingClientRect(); const op = (e) => +getComputedStyle(e).opacity;
              const lg = [...d.querySelectorAll('.mh-team .gh-lg')], ml = [...d.querySelectorAll('.mh-mini-lg')], top = d.querySelector('.mh-top');
              return { barBg: d.querySelectorAll('.mh-top > .gh-bg').length, k: d.querySelector('.mh').offsetHeight, lw: lg.map(e => Math.round(rc(e).width)), lc: lg.map(e => Math.round(rc(e).top + rc(e).height / 2)),
                lx: lg.map(e => Math.round(rc(e).left + rc(e).width / 2)), mw: ml.map(e => Math.round(rc(e).width)), mc: ml.map(e => Math.round(rc(e).top + rc(e).height / 2)), mx: ml.map(e => Math.round(rc(e).left + rc(e).width / 2)),
                fade: Math.max(...[...d.querySelectorAll('.mh-fade')].map(op)), mini: op(d.querySelector('.mh-mini')), acts: op(d.querySelector('.mh-top .nav-act')), is: d.querySelector('.gp').classList.contains('is-mini'),
                gap: rc(d.querySelector('.gh-tabs')).top - rc(top).bottom }; })()"""
            c0 = mp.evaluate(CL)
            check(c0['barBg'] == 0 and c0['fade'] == 1 and c0['mini'] == 0 and not c0['is'], '%s at rest: the bar see-through, everything shown, the small copy hidden (%s)' % (t, c0))
            mp.evaluate('scrollTo(0, %d)' % (c0['k'] // 2))
            mp.wait_for_timeout(120)
            c1 = mp.evaluate(CL)
            check(all(c0['lw'][i] > c1['lw'][i] > c0['mw'][i] for i in range(2)) and c1['fade'] < 0.05 and not c1['is'], '%s half way: the logos part shrunk, the names, records, date and stars faded (%s)' % (t, c1))
            mp.evaluate('scrollTo(0, %d)' % (c0['k'] + 2))
            mp.wait_for_timeout(120)
            c2 = mp.evaluate(CL)
            check(c2['is'] and c2['mini'] == 1 and c2['acts'] == 0 and abs(c2['gap']) < 1 and all(abs(c2['mc'][i] - c2['lc'][i]) <= 2 and abs(c2['mx'][i] - c2['lx'][i]) <= 2 for i in range(2)),
                  '%s collapsed: the logos landed on the small ones in the bar, the small copy shown, the tab row right under the bar (%s)' % (t, c2))
            mp.evaluate('scrollTo(0, 0)')
            mp.wait_for_timeout(120)
            c3 = mp.evaluate(CL)
            check(c3['fade'] == 1 and c3['mini'] == 0 and c3['lw'] == c0['lw'], '%s back at the top: the header opens again the same way (%s)' % (t, c3))
            # reduced motion: the same collapse as a plain fade, nothing moves
            go(page, '#game/nba/401909952')
            r0 = page.evaluate(CL)
            page.evaluate('scrollTo(0, %d)' % (r0['k'] // 2))
            page.wait_for_timeout(120)
            r1 = page.evaluate(CL)
            check(r1['lw'] == r0['lw'] and r1['fade'] < 0.05 and r1['mini'] == 0, '%s reduced motion: the header fades, the logos keep their size (%s)' % (t, r1))
            page.evaluate('scrollTo(0, %d)' % (r0['k'] + 2))
            page.wait_for_timeout(120)
            r2 = page.evaluate(CL)
            check(r2['is'] and r2['mini'] == 1, '%s reduced motion: the small copy fades in once collapsed (%s)' % (t, r2))
            errors_clear(log, t + ' collapse')
            ctx_m.close()
            page.evaluate('scrollTo(0, 400)')
            page.wait_for_function("document.querySelector('[data-child]:not([hidden]) .gp').classList.contains('is-mini')", timeout=3000)
            # ---- lineup and tables
            go(page, '#game/nba/401910201/lineup')
            page.wait_for_selector('[data-child]:not([hidden]) .bn-n', timeout=5000)
            L = page.evaluate("""(() => { const d = document.querySelector('[data-child]:not([hidden])'); const rc = (e) => e.getBoundingClientRect(); const px = (e, k) => parseFloat(getComputedStyle(e)[k]);
              return { court: [...d.querySelectorAll('.pn-ph .av')].map(e => Math.round(rc(e).width)), bench: [...d.querySelectorAll('.bn-av .av')].map(e => Math.round(rc(e).width)), out: [...d.querySelectorAll('.ot-av .av')].map(e => Math.round(rc(e).width)),
                badge: d.querySelectorAll('.pn-ph .logo, .bn-av > .logo, .ot-av > .logo').length, nm: Math.max(...[...d.querySelectorAll('.pn-ln')].map(e => px(e, 'fontSize'))), bn: px(d.querySelector('.bn-n'), 'fontSize'),
                how: (d.querySelector('.lu-how') || {}).textContent || null, flush: Math.abs(rc(d.querySelector('.lu')).top - rc(d.querySelector('.gh-tabs')).bottom), howBg: getComputedStyle(d.querySelector('.lu-how')).backgroundColor,
                sv: Math.min(...[...d.querySelectorAll('.pn-sv b')].map(e => px(e, 'fontSize'))), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
            check(min(L['court']) >= 54 and min(L['bench']) >= 48 and min(L['out']) >= 44 and L['badge'] == 0, '%s lineup: photos 54 px or more on the court, 48 on the bench, 44 in Out, no logo badge on a face (%s)' % (t, L))
            check(L['nm'] >= 14 and L['bn'] >= 16 and L['sv'] >= 14 and L['overflow'] <= 0, '%s lineup: bigger names, readable stat lines, page still fits (%s)' % (t, L))
            check(L['how'] == 'On the court now, placed by position' and L['flush'] < 1 and L['howBg'] == 'rgb(18, 18, 18)', '%s lineup: the court block sits flush under the tab row, its first line on the dark surface (%s)' % (t, L))
            page.evaluate('scrollTo(0, 300)')
            page.wait_for_timeout(60)
            gap = page.evaluate("(() => { const d = document.querySelector('[data-child]:not([hidden])'); return d.querySelector('.gh-tabs').getBoundingClientRect().bottom - d.querySelector('.mh-top').getBoundingClientRect().bottom; })()")
            check(abs(gap - 48) < 1, '%s lineup, header collapsed: the 48 px tab row sits right under the bar (%s)' % (t, gap))
            go(page, '#game/nba/401910201/box')
            B = page.evaluate("""(() => { const d = document.querySelector('[data-child]:not([hidden])'); const px = (e) => parseFloat(getComputedStyle(e).fontSize);
              return { cell: px(d.querySelector('.bx-t td')), head: px(d.querySelector('.bx-t thead th:not(.bx-nm)')), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
            check(B['cell'] >= 14 and B['head'] >= 12 and B['overflow'] <= 0, '%s box score: 14 px cells, 12 px heads (Sofascore\'s), the page does not scroll sideways (%s)' % (t, B))
            # round 6 AC: the team switch (box score) and the period pills (Statistics) sit 12 px or more inside their card
            for sec, sel in [('box', '.bx-sw'), ('shots', '.sts-bar .seg')]:
                go(page, '#game/nba/401910201/' + sec)
                pp = page.evaluate("(sel) => { const d = document.querySelector('[data-child]:not([hidden])'); const pl = d.querySelector(sel); if (!pl) return null; const c = (pl.closest('.card') || pl.closest('.pbp-bar')).getBoundingClientRect(), b = pl.getBoundingClientRect(); return { top: b.top - c.top, below: c.bottom - b.bottom, left: b.left - c.left }; }", sel)
                check(pp and pp['top'] >= 8 and pp['below'] >= 8 and pp['left'] >= 8, '%s %s: the switch sits inside its card (%s)' % (t, sec, pp))
            errors_clear(log, t + ' game page')

            # ---- Following (rewritten for round 5 stream H; round 11 F: in For you's Edit sheet): the league pills filter the list in view
            go(page, '#foryou')
            page.wait_for_selector('main > section:not([hidden]) .fd-fol-e')
            page.click('main > section:not([hidden]) .fd-fol-e'); page.wait_for_selector('.ov .fy-ed .fw-grid'); page.wait_for_timeout(300)
            FW = """(() => { const q = (s) => [...document.querySelectorAll('.ov .fy-ed ' + s)]; const rc = (e) => e.getBoundingClientRect();
              const pills = q('.fy-ed-l .pill'); const seg = q('.fy-ed-p')[0];
              return { pills: pills.map(e => e.textContent.trim()), sel: pills.filter(e => e.getAttribute('aria-selected') === 'true').map(e => e.textContent.trim()), pillH: pills.length ? rc(pills[0]).height : 0,
                under: pills.length && seg ? rc(pills[0]).top >= rc(seg).bottom - 1 : false,
                tiles: q('.fw-grid .fw-tile:not(.fw-tile--add) .fw-tile-n').map(e => e.textContent.trim()), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()"""
            F = page.evaluate(FW)
            check(F['pills'] == ['All', 'NBA', 'WNBA', 'NCAAM', 'NCAAW'] and F['sel'] == ['All'] and F['under'] and F['pillH'] >= 28, '%s Following: league pills under the list switch, no Unrivaled pill (%s)' % (t, F['pills']))
            page.click('.ov .fy-ed .fy-ed-l .pill >> text=WNBA')
            page.wait_for_timeout(300)
            G = page.evaluate(FW)
            check(G['sel'] == ['WNBA'] and G['tiles'] and 'Breeze' in G['tiles'] and not any('Lakers' in x for x in G['tiles']) and G['overflow'] <= 0, '%s WNBA pill on My teams: only WNBA teams, Unrivaled clubs among them (%s)' % (t, G['tiles']))
            page.click('.ov .sheet-done'); page.wait_for_selector('.ov', state='detached')
            go(page, '#today')
            go(page, '#foryou')
            page.click('main > section:not([hidden]) .fd-fol-e'); page.wait_for_selector('.ov .fy-ed .fw-grid'); page.wait_for_timeout(300)
            check(page.evaluate(FW)['sel'] == ['WNBA'], t + ' the league choice holds while the app is open')
            page.click('.ov .fy-ed .fy-ed-l .pill >> text=All')
            page.click('.ov .sheet-done'); page.wait_for_selector('.ov', state='detached')
            errors_clear(log, t + ' following')
            ctx.close()

    # the Games list holds only games of followed teams, each once under its league; a league pill filters every tab
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#following')
    settle(page)
    r = page.evaluate("""(async () => { const { following } = await import('../app/models/following.js'); const f = RV.follows.all(); const t = await RV.today({});
      const schedules = {}; for (const x of f.teams) schedules[x.league + ':' + x.id] = await RV.team(x.league, x.id);
      const m = following({ today: t, follows: f, schedules }, {}); const w = following({ today: t, follows: f, schedules }, { league: 'wnba' }); const bad = following({ today: t, follows: f, schedules }, { league: 'zzz' });
      const ids = m.games.days.flatMap(d => d.leagues.flatMap(l => l.games.map(g => g.id)));
      return { games: ids.length, once: new Set(ids).size === ids.length, ok: m.games.days.every(d => d.leagues.every(l => l.games.every(g => (g.home && g.home.followed) || (g.away && g.away.followed) || (g.league === l.league)))),
        sorted: m.games.days.map(d => d.key).join() === m.games.days.map(d => d.key).sort().join(), anchor: m.games.anchor,
        w: [w.league, w.teams.items.every(x => ['wnba', 'unrivaled'].includes(x.league)), w.players.items.length], bad: bad.league }; })()""")
    check(r['games'] >= 3 and r['once'] and r['ok'] and r['sorted'] and r['anchor'], '[r5 d] Games lists only games of followed teams, each once, by day (%s)' % r)
    check(r['w'][0] == 'wnba' and r['w'][1] and r['bad'] == 'all', '[r5 d] the WNBA pill keeps WNBA and Unrivaled follows; an unknown league falls back to All (%s)' % r)
    ctx.close()


# ---------- round 5, stream C: quick card, follow button, RIVL badge, faces, traits sectors, search matches and comparisons ----------
def r5_c(browser):
    """Round 5, stream C: the quick card (name fits, skeleton from the seed, no faded marks, even About, swipe down), the one
    Follow button, the RIVL badge in the player header, bigger faces with no badge, the sector traits chart, local search
    matches and the comparison card."""
    tag = '[r5 c]'
    for w, scheme in [(390, 'dark'), (360, 'light')]:
        ctx = browser.new_context(viewport={'width': w, 'height': 844}, reduced_motion='reduce', color_scheme=scheme, has_touch=True)
        log = []
        page = new_page(ctx, log)
        where = '%s %d %s' % (tag, w, scheme)
        page.goto(BASE + '#stats/nba'); settle(page); page.wait_for_timeout(400)
        # faces: no badge, bigger
        f = page.evaluate("(() => { const a = document.querySelector('[data-tab=stats] .sr .av'); return { badge: document.querySelectorAll('.fbg-b').length, w: a ? a.getBoundingClientRect().width : 0, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()")
        check(f['badge'] == 0 and f['w'] >= 44 and f['over'] <= 0, where + ' leaders: faces are 44 px with no team badge: %r' % f)
        # the quick card from the seed: a long name fits, a shaped skeleton, the team colour at once
        page.evaluate("""import('./ui/components/quickcard.js').then((m) => import('./ui/overlay.js').then((o) => { const { html } = window; const c = m.seedCard('nba', '1', { name: 'Victor Wembanyama', team: { id: '24', league: 'nba', name: 'San Antonio Spurs', abbr: 'SA', color: '#000000', altColor: '#c4ced4', logo: 'https://a.espncdn.com/i/teamlogos/nba/500/sa.png' } });
          window.__qc = o.openSheet(() => m.quickCardView({ card: c, state: 'loading' })); window.__qc.host.classList.add('ov--qc'); }))""")
        page.wait_for_selector('.qc'); page.wait_for_timeout(350)
        k = page.evaluate("""(() => { const c = document.querySelector('.qc'), ln = c.querySelector('.qc-ln'), hero = c.querySelector('.qc-hero'), r = (e) => e.getBoundingClientRect();
          return { name: ln.textContent, clipped: ln.scrollWidth > ln.clientWidth + 1 || r(ln).right > r(c.querySelector('.qc-tx')).right + 1 || r(ln).bottom > r(hero).bottom, lines: Math.round(r(ln).height / parseFloat(getComputedStyle(ln).lineHeight)),
            sk: c.querySelectorAll('.qc-box--sk .qc-skc').length, skBio: c.querySelectorAll('.qc-bio--sk .qc-skb').length, loadingText: /Loading/.test(c.textContent), bg: getComputedStyle(hero).backgroundImage,
            old: c.querySelectorAll('.qc-wedge, .qc-ring, .qc-wmk').length, chip: !!c.querySelector('.qc-chip .logo'), boxBg: getComputedStyle(c.querySelector('.qc-box')).backgroundColor }; })()""")
        check(k['name'] == 'Wembanyama' and not k['clipped'] and k['lines'] <= 2, where + ' quick card: a long name is never clipped: %r' % k)
        check(k['sk'] == 4 and k['skBio'] == 4 and not k['loadingText'] and k['boxBg'] != 'rgba(0, 0, 0, 0)', where + ' quick card: a shaped skeleton on its own surface, no bare "Loading": %r' % k)
        check('gradient' in k['bg'] and k['old'] == 0 and k['chip'], where + ' quick card: a clean team-colour panel with a crisp logo chip, no wedge, ring or faded logo')
        page.evaluate("window.__qc.close()"); page.wait_for_timeout(400)
        # the loaded card: About is an even grid, the Follow button is the shared one
        page.click('a[href="#player/nba/3945274"]'); page.wait_for_selector('.ov--qc.is-in .qc'); page.wait_for_timeout(350)
        q = page.evaluate("""(() => { const c = document.querySelector('.qc'); const fb = c.querySelector('.qc-btns .fb'); const cs = getComputedStyle(fb);
          return { about: [...c.querySelectorAll('.qc-bio dt')].map((e) => e.textContent), fb: fb.textContent.trim(), bg: cs.backgroundColor, check: !!fb.querySelector('.fb-ck'), h: fb.getBoundingClientRect().height, heroBg: getComputedStyle(c.querySelector('.qc-hero')).backgroundImage }; })()""")
        check(len(q['about']) == 4, where + ' quick card: About is an even grid of four: %r' % q['about'])
        check(q['fb'] == 'Follow' and q['bg'] == 'rgba(0, 0, 0, 0)' and not q['check'] and q['h'] >= 44, where + ' Follow button: outlined "Follow" when not following: %r' % q)
        page.click('.qc-btns .fb'); page.wait_for_timeout(150)
        q2 = page.evaluate("(() => { const fb = document.querySelector('.qc-btns .fb'); return { t: fb.textContent.trim(), bg: getComputedStyle(fb).backgroundColor, check: !!fb.querySelector('.fb-ck'), pressed: fb.getAttribute('aria-pressed') }; })()")
        check(q2['t'] == 'Following' and q2['bg'] not in ('rgba(0, 0, 0, 0)', q['bg']) and q2['check'] and q2['pressed'] == 'true', where + ' Follow button: filled with a check and "Following": %r' % q2)
        # swipe down closes the card
        box = page.evaluate("(() => { const b = document.querySelector('.qc-hero').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + 30 }; })()")
        touch_swipe(page, box['x'], box['y'], box['x'], box['y'] + 420, steps=8)
        page.wait_for_timeout(700)
        check(page.evaluate("document.querySelectorAll('.qc').length") == 0 and state(page)['hash'] == '#stats/nba', where + ' quick card: a swipe down closes it')
        # the same button in the player header, and the RIVL badge
        go(page, '#player/nba/3945274'); page.wait_for_timeout(400)
        # round 5 O: Sofascore's header follows with a star (filled when followed); the RIVL badge gave way to the Average RIVL
        # Rating card at the top of Season, and the season rating card (#pf-rating) sits on Season, where /stats now lands
        h = page.evaluate("""(() => { const c = document.querySelector('[data-child]:not([hidden])'), p = c.querySelector('.sh'), st = p.querySelector('.sh-star'), r = (e) => e.getBoundingClientRect();
          return { pressed: st.getAttribute('aria-pressed'), label: st.getAttribute('aria-label'), fill: getComputedStyle(st.querySelector('path')).fill, h: r(st).height, avg: !!c.querySelector('#pf-avg'),
            ghost: c.querySelectorAll('.pha-big, .pha').length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
        check(h['pressed'] == 'true' and h['label'].startswith('Following') and h['fill'] not in ('none', 'rgba(0, 0, 0, 0)') and h['h'] >= 44, where + ' player header: the followed state is a filled star: %r' % h)
        check(h['avg'] and h['ghost'] == 0 and h['over'] <= 0, where + ' player header: Average RIVL Rating leads Season, nothing ghosted: %r' % h)
        go(page, '#player/nba/3945274/stats'); page.wait_for_timeout(500)
        r = page.evaluate("(() => { const c = document.querySelector('[data-child]:not([hidden]) #pf-rating'); return { hash: location.hash, rating: !!c, sel: (document.querySelector('[data-child]:not([hidden]) .sh [role=tab][aria-selected=true]') || {}).textContent }; })()")
        check(r['rating'] and (r['sel'] or '').strip() == 'Season', where + ' an old /stats link opens Season with the RIVL rating card: %r' % r)
        # traits: six sectors, each as far as its percentile (round 5 O: on Info)
        go(page, '#player/nba/3945274/info'); page.wait_for_timeout(500)
        t = page.evaluate("""(() => { const c = document.querySelector('[data-child]:not([hidden]) .trc'); if (!c) return null; const secs = [...c.querySelectorAll('polygon.trc-sec')]; const pcts = [...c.querySelectorAll('.trc-p')].map((e) => parseInt(e.textContent, 10));
          const reach = secs.map((s) => { const p = s.getAttribute('points').split(' ').map((x) => x.split(',').map(Number)); return Math.round(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1])); });
          return { n: secs.length, pcts, reach, op: secs.map((s) => +s.getAttribute('fill-opacity')), grid: c.querySelectorAll('polygon.trc-grid').length, seams: c.querySelectorAll('.trc-seam').length, one: c.querySelectorAll('.trc-shape').length,
            pc: [...new Set([...c.querySelectorAll('.trc-p')].map((e) => getComputedStyle(e).fill))], sub: c.querySelector('.trc-n').textContent.trim(), q: !!c.querySelector('.trc-n .trc-q') }; })()""")
        ok = t and t['n'] == 6 and t['one'] == 0 and all(abs(t['reach'][i] - round(92 * max(4, t['pcts'][i]) / 100)) <= 1 for i in range(6))
        check(ok, where + ' traits: six separate sectors, each reaching as far as its percentile: %r' % t)
        check(t and t['grid'] == 3 and t['seams'] == 6 and len(t['pc']) == 1 and all((o == 1) == (p >= 85) for o, p in zip(t['op'], t['pcts'])) and t['sub'].startswith('Stats compared to other guards') and t['q'], where + ' traits: grey grid, seams, solid strong sectors and pale weak ones, grey percentiles, the ? beside the subtitle')
        # search: local matches in the same frame, then the comparison card
        go(page, '#search'); page.wait_for_timeout(500)
        page.evaluate("import('./core/data.js').then((m) => m.load('leaders', 'nba', { stat: 'min', limit: 2000 }))"); page.wait_for_timeout(500)
        inst = page.evaluate("""(() => { const i = document.querySelector('[data-child]:not([hidden]) .ss-in'); i.value = 'wemb'; i.dispatchEvent(new Event('input', { bubbles: true }));
          const g = document.querySelector('[data-group=local]'); return g ? [...g.querySelectorAll('.sr-name, .lr-title')].map((e) => e.textContent) : []; })()""")
        check(inst[:1] == ['Victor Wembanyama'], where + ' search: local matches are on screen in the same task as the keystroke: %r' % inst)
        page.wait_for_timeout(900)
        d = page.evaluate("(() => { const n = [...document.querySelectorAll('[data-child]:not([hidden]) .sr-name')].map((e) => e.textContent); return { n, dup: n.length !== new Set(n).size, badge: document.querySelectorAll('[data-child]:not([hidden]) .fbg-b').length }; })()")
        check(not d['dup'] and d['badge'] == 0, where + ' search: the network answer does not list a local match twice: %r' % d)
        page.fill('[data-child]:not([hidden]) .ss-in', 'Tyrese Maxey vs Jaylen Brown'); page.wait_for_selector('.cmp', timeout=5000); page.wait_for_timeout(200)
        c = page.evaluate("""(() => { const c = document.querySelector('[data-child]:not([hidden]) .cmp'); const b = c.getBoundingClientRect();
          return { names: [...c.querySelectorAll('.cmp-top .cmp-ln')].map((e) => e.textContent), faces: c.querySelectorAll('.cmp-top .av').length, rows: [...c.querySelectorAll('.cmp-r dt')].map((e) => e.textContent), best: c.querySelectorAll('.cmp-v.is-best').length,
            first: !c.previousElementSibling && !c.parentNode.previousElementSibling || c.parentNode.matches('.ss-ans'), fits: b.left >= 0 && b.right <= innerWidth, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, noAll: /No all for/.test(document.querySelector('[data-child]:not([hidden])').textContent) }; })()""")
        check(c['names'] == ['Maxey', 'Brown'] and c['faces'] == 2 and c['rows'][:3] == ['Points', 'Rebounds', 'Assists'] and c['best'] >= 5 and c['fits'] and c['over'] <= 0 and not c['noAll'], where + ' search: "A vs B" draws a side-by-side comparison with the better value marked: %r' % c)
        page.fill('[data-child]:not([hidden]) .ss-in', 'Maxey and Embiid vs Brown and Tatum'); page.wait_for_selector('.cmp-tb', timeout=5000); page.wait_for_timeout(200)
        c4 = page.evaluate("(() => { const c = document.querySelector('[data-child]:not([hidden]) .cmp'); return { cols: c.querySelectorAll('thead .cmp-s').length, cut: [...c.querySelectorAll('thead th')].findIndex((e) => e.classList.contains('is-cut')), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, sx: c.querySelector('.cmp-x').scrollWidth - c.querySelector('.cmp-x').clientWidth }; })()")
        check(c4['cols'] == 4 and c4['cut'] == 3 and c4['over'] <= 0 and c4['sx'] <= 1, where + ' search: two against two shows four columns, parted between the sides, inside the screen: %r' % c4)
        page.fill('[data-child]:not([hidden]) .ss-in', 'Lakers vs Thunder'); page.wait_for_function("(() => { const c = document.querySelector('[data-child]:not([hidden]) .cmp'); return c && c.querySelector('.cmp-lg'); })()", timeout=5000); page.wait_for_timeout(500)
        ct = page.evaluate("(() => { const c = document.querySelector('[data-child]:not([hidden]) .cmp'); return { names: [...c.querySelectorAll('.cmp-top .cmp-ln')].map((e) => e.textContent), rows: [...c.querySelectorAll('.cmp-r dt')].map((e) => e.textContent), meet: [...c.querySelectorAll('.cmp-m .lr-title')].map((e) => e.textContent), odds: /[+-]\\d{3}\\b|spread|over\\/under/i.test(c.textContent) }; })()")
        check(ct['names'] == ['Lakers', 'Thunder'] and ct['rows'][0] == 'Record' and len(ct['rows']) >= 3 and not ct['odds'], where + ' search: two teams compare records and team stats, no betting lines: %r' % ct)
        check(all(m in ('Last meeting', 'Next meeting') for m in ct['meet']), where + ' search: meetings come from the schedule only (%r)' % ct['meet'])
        # Following: no watermark (round 10: no story circles)
        go(page, '#following'); page.wait_for_timeout(500)
        fw = page.evaluate("(() => { const r = document.querySelector('[data-tab=foryou]'); const av = r.querySelector('.sty .av, .sty-logo'); return { wm: r.querySelectorAll('.fw-tt-wm, .fw-pp-no').length, circle: av ? av.getBoundingClientRect().width : null, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()")
        check(fw['wm'] == 0 and (fw['circle'] is None or fw['circle'] >= 72) and fw['over'] <= 0, where + ' Following: no watermark logo or ghost number; circles are 72 px: %r' % fw)
        log[:] = [x for x in log if '/player' not in x and 'could not be loaded' not in x]
        errors_clear(log, where)
        ctx.close()


def r5_speed(browser):
    """Round 5, stream B: tabs draw in the tap's own task, pages slide (push, pop), follow is optimistic, in-page tabs and
    the Games day row follow the finger, sheets swipe down to close, Watch clips fill the screen from the first frame."""
    t = '[r5 speed]'
    HOLD = """async ([x1, y1, x2, y2, end, wait]) => { const el = document.elementFromPoint(x1, y1) || document.body;
      const fire = (type, x, y, last) => { const p = new Touch({ identifier: 9, target: el, clientX: x, clientY: y, pageX: x + scrollX, pageY: y + scrollY });
        el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, composed: true, touches: last ? [] : [p], targetTouches: last ? [] : [p], changedTouches: [p] })); };
      fire('touchstart', x1, y1);
      for (let i = 1; i <= 8; i++) { await new Promise((r) => setTimeout(r, 16)); fire('touchmove', x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8); }
      await new Promise((r) => setTimeout(r, wait || 120));
      const mid = { ghost: document.querySelectorAll('.swg').length, ink: document.querySelectorAll('.swink').length, pager: document.documentElement.dataset.pager || null,
        moving: document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('main, .swg, .ov, .ss')).length,
        tab: (document.querySelector('main > section:not([hidden]) [data-swipe] [aria-selected=true], main > section:not([hidden]) [data-pager] [aria-selected=true]') || {}).textContent,
        games: ((r) => r ? [...r.querySelectorAll('[data-game]')].map((e) => e.dataset.game).join() + '|' + ((r.querySelector('.nxd-t') || {}).textContent || '') : '')(document.querySelector('main > section:not([hidden])')),
        left: ((r) => r ? [...r.querySelectorAll('[data-game]')].map((e) => e.dataset.game).join() + '|' + ((r.querySelector('.nxd-t') || {}).textContent || '') : '')(document.querySelector('.swg')) };
      if (end) fire('touchend', x2, y2, true);
      return mid; }"""
    for motion in ['no-preference', 'reduce']:
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion=motion)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today')
        settle(page)
        tag = '%s %s' % (t, motion)
        # 1. a bottom tab is drawn in the same task as the tap (no capture frame first), with no slide
        r = page.evaluate("""() => { document.querySelector('#tabbar a[data-tab=leagues]').click(); const de = document.documentElement;
          return new Promise((res) => queueMicrotask(() => queueMicrotask(() => queueMicrotask(() => res({ page: de.dataset.page, nav: de.dataset.nav || null, shown: !document.querySelector('main > section[data-tab=leagues]').hidden }))))); }""")
        check(r['page'] == 'leagues' and r['shown'], '%s a tab is drawn before the tap task ends (round 11: Leagues for the old Stats) (%r)' % (tag, r))
        check(r['nav'] == ('tab' if motion == 'no-preference' else None), '%s a tab switch fades, never slides (%r)' % (tag, r['nav']))
        settle(page)
        # 2. opening a game is a push (the page slides in over the list); Back is a pop
        go(page, '#today')
        page.wait_for_selector('[data-tab=today] a[href^="#game/"]')
        nav = page.evaluate("""() => { document.querySelector('[data-tab=today] a[href^="#game/"]').click(); return new Promise((res) => setTimeout(() => res(document.documentElement.dataset.nav || null), 30)); }""")
        check(nav == ('push' if motion == 'no-preference' else None), '%s opening a game slides in as a push (%r)' % (tag, nav))
        settle(page)
        check(state(page)['page'] == 'game', tag + ' the game page is showing')
        nav = page.evaluate("""() => { history.back(); return new Promise((res) => setTimeout(() => res(document.documentElement.dataset.nav || null), 60)); }""")
        check(nav == ('pop' if motion == 'no-preference' else None), '%s Back slides out as a pop (%r)' % (tag, nav))
        settle(page)
        # press-time prefetch: a finger down on a team link asks for the team before the tap ends
        go(page, '#game/nba/401909952')
        page.wait_for_selector('[data-child] a[href^="#team/"]')
        pre = page.evaluate(r"""async () => { const D = await import('./core/data.js'); const a = document.querySelector('[data-child] a[href^="#team/"]'); const m = /#team\/(\w+)\/(\w+)/.exec(a.getAttribute('href'));
          const had = D._entries().some((e) => e.fn === 'team' && e.args[0] === m[1] && String(e.args[1]) === m[2]);
          a.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await new Promise((r) => setTimeout(r, 60));
          return { had, has: D._entries().some((e) => e.fn === 'team' && e.args[0] === m[1] && String(e.args[1]) === m[2]) }; }""")
        check(pre['has'], '%s a finger down on a team link starts its load (%r)' % (tag, pre))
        # 3. follow is optimistic: the button has changed before the click handler returns
        go(page, '#team/nba/13')
        page.wait_for_selector('[data-child] .fb', state='attached')
        page.wait_for_timeout(300)
        f = page.evaluate("""() => { const fb = () => [...document.querySelectorAll('[data-child] .fb')].find(b => b.getClientRects().length); const b = fb(); const was = b.getAttribute('aria-pressed'); b.click(); const now = fb().getAttribute('aria-pressed');
          fb().click(); return { was, now, back: fb().getAttribute('aria-pressed') }; }""")
        check(f['was'] != f['now'] and f['back'] == f['was'], '%s Follow changes in the tap itself, and back again (%r)' % (tag, f))
        # 4. the pager: both panes follow the finger, the underline slides, a short slow drag springs back
        for h, sel in [('#game/nba/401909952', '[data-swipe]'), ('#stats', '[data-swipe]'), ('#today', '[data-pager]')]:
            go(page, h)
            page.wait_for_selector('main > section:not([hidden]) %s [aria-selected=true]' % sel)
            page.wait_for_timeout(300)
            tabs = page.evaluate("[...document.querySelector('main > section:not([hidden]) %s').querySelectorAll('[role=tab]')].map(e => e.textContent.trim())" % sel)
            cur = page.evaluate("[...document.querySelector('main > section:not([hidden]) %s').querySelectorAll('[role=tab]')].findIndex(e => e.getAttribute('aria-selected') === 'true')" % sel)
            y = page.evaluate(FREE_Y)
            if not check(y is not None and cur + 1 < len(tabs), '%s %s has room to drag' % (tag, h)):
                continue
            # round 5 G: Games has one day pill (arrow, day, arrow) that redraws around the picked day, so the selected
            # tab stays the middle one and its label is what moves: Today, then Tomorrow
            days = sel == '[data-pager]'
            DAY = "(document.querySelector('main > section:not([hidden]) [data-pager] [aria-selected=true]') || {}).textContent.trim()"
            # what the day shows: its games, or the empty-day line ("No games on Monday, December 7.")
            GAMES = "((r) => [...r.querySelectorAll('[data-game]')].map((e) => e.dataset.game).join() + '|' + ((r.querySelector('.nxd-t') || {}).textContent || ''))(document.querySelector('main > section:not([hidden])'))"
            if days:
                check(page.evaluate(DAY) == 'Today', '%s %s starts on Today (%r)' % (tag, h, page.evaluate(DAY)))
                today_games = page.evaluate(GAMES)
                expect = 'Tomorrow'
            else:
                expect = tabs[cur + 1]
            mid = page.evaluate(HOLD, [300, y, 240, y + 2, False, 800])   # 60 px, then held past the quick-swipe time
            if motion == 'no-preference':
                check(mid['ghost'] == 1 and mid['pager'] == '1' and mid['moving'] >= 2, '%s %s mid drag: the pane being left and the neighbour both move (%r)' % (tag, h, mid))
                check((mid['tab'] or '').strip() == expect, '%s %s mid drag: the neighbour pane is the real page (%r)' % (tag, h, mid['tab']))
                if days: check(mid['games'] not in ('', '|') and mid['games'] != mid['left'] and mid['left'] == today_games, '%s %s mid drag: the page coming in holds Tomorrow\'s own content, the copy going out Today\'s (%r, %r)' % (tag, h, mid['games'][:60], mid['left'][:60]))
                if sel == '[data-swipe]': check(mid['ink'] == 1, '%s %s mid drag: the underline rides with the finger' % (tag, h))
            else:
                check(mid['ghost'] == 0 and mid['moving'] == 0, '%s %s reduced motion: nothing follows the finger (%r)' % (tag, h, mid))
            page.evaluate("""([x, y]) => { const el = document.elementFromPoint(300, y) || document.body; const p = new Touch({ identifier: 9, target: el, clientX: x, clientY: y });
              const ev = new TouchEvent('touchend', { bubbles: true, cancelable: true, composed: true, touches: [], targetTouches: [], changedTouches: [p] });
              (document.querySelector('.swg') ? document.body : el).dispatchEvent(ev); window.__end = ev; }""", [240, y + 2])
            page.wait_for_timeout(200)
            # the touch began on an element the redraw may have replaced: end it where it started
            touch_swipe(page, 200, y, 204, y, steps=2)
            page.wait_for_timeout(450)
            settle(page)
            after = page.evaluate("[...document.querySelector('main > section:not([hidden]) %s').querySelectorAll('[role=tab]')].findIndex(e => e.getAttribute('aria-selected') === 'true')" % sel)
            left = page.evaluate("[document.querySelectorAll('.swg, .swink').length, document.documentElement.dataset.pager || null, document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('main')).length]")
            check(after == cur, '%s %s a short slow drag springs back to the tab it left (%s to %s)' % (tag, h, cur, after))
            if days: check(page.evaluate(DAY) == 'Today' and page.evaluate(GAMES) == today_games, '%s %s the spring back shows Today and its games again (%r)' % (tag, h, page.evaluate(DAY)))
            check(left[0] == 0 and left[1] is None, '%s %s nothing is left behind after the drag (%r)' % (tag, h, left))
            touch_swipe(page, 320, y, 90, y + 4)
            page.wait_for_timeout(450)
            settle(page)
            after = page.evaluate("[...document.querySelector('main > section:not([hidden]) %s').querySelectorAll('[role=tab]')].findIndex(e => e.getAttribute('aria-selected') === 'true')" % sel)
            if days:
                lab, now = page.evaluate(DAY), page.evaluate(GAMES)
                check(lab == 'Tomorrow' and now not in ('', '|') and now != today_games and (motion != 'no-preference' or now == mid['games']), '%s %s a full drag lands on the next day: the pill says %r and the list is that day\'s (%r)' % (tag, h, lab, now[:60]))
            else:
                check(after == cur + 1, '%s %s a full drag lands on the next tab (%s to %s)' % (tag, h, cur, after))
            check(state(page)['overflow'] <= 0, '%s %s no sideways overflow after dragging' % (tag, h))
        # 5a. Following (round 5 H: tabs Games, Teams, Players, Leagues): Edit on the Teams grid, and every change in it
        # (Edit to Done, a move, an unfollow, a follow again from Popular teams) is drawn in the tap itself. ?fx=1 reads
        # its follows from the fixture, so this runs on real (stored) follows under ?fx=real, as r4_following does.
        fp = new_page(ctx, log)
        fp.add_init_script("if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('hw:favs', JSON.stringify({ nba: ['13', '2', '25'], wnba: [], ncaam: [], ncaaw: [] })); }")
        fp.goto(BASE.replace('fx=1', 'fx=real') + '#following')
        settle(fp)
        fp.click('[data-tab=foryou] .fd-fol-e')   # round 11 F: For you's Edit sheet, My teams
        fp.wait_for_selector('.ov .fy-ed .fw-tile .fw-tile-n', state='attached')
        fp.wait_for_timeout(400)
        ed = fp.evaluate("""(() => { const b = [...document.querySelectorAll('.ov .fy-ed .fw-st-a')].find(b => b.textContent.trim() === 'Edit'); if (!b) return null;
          const r = b.getBoundingClientRect(), x = r.left + r.width / 2; let top = r.top, bot = r.bottom;
          for (let y = r.top + r.height / 2; y > r.top - 30; y--) { const h = document.elementFromPoint(x, y); if (h === b || b.contains(h)) top = y; else break; }
          for (let y = r.top + r.height / 2; y < r.bottom + 30; y++) { const h = document.elementFromPoint(x, y); if (h === b || b.contains(h)) bot = y; else break; }
          return { hit: Math.round(bot - top + 1), tag: b.tagName }; })()""")
        if check(ed, tag + ' Following has an Edit control on the Teams tab'):
            check(ed['hit'] >= 44 and ed['tag'] == 'BUTTON', '%s the Teams Edit control is a button 44 px to tap (%r)' % (tag, ed))
            f = fp.evaluate("""() => { const V = '.ov .fy-ed '; const names = () => [...document.querySelectorAll(V + '.fw-tile:not(.fw-tile--add) .fw-tile-a')].map(e => e.getAttribute('href'));
              const btn = (t) => [...document.querySelectorAll(V + '.fw-st-a')].find(b => b.textContent.trim() === t);
              const out = { tiles0: names() }; btn('Edit').click();
              out.done = !!btn('Done'); out.moves = document.querySelectorAll(V + '.fw-tile-e').length;
              const later = document.querySelector(V + '.fw-tile .fw-er-b[aria-label^="Move"][aria-label$="later"]:not([disabled])');
              if (later) { later.click(); out.moved = names(); }
              const first = names()[0]; document.querySelector(V + '.fw-tile .fw-star').click();
              out.gone = first; out.after = names();
              const row = [...document.querySelectorAll(V + '.fw-pop .fw-row')].find(r => r.querySelector('.fw-row-a').getAttribute('href') === first);
              out.pop = [...document.querySelectorAll(V + '.fw-pop .fw-row-a')].map(a => a.getAttribute('href')).slice(0, 4);
              out.popular = !!row && row.querySelector('.fw-star').getAttribute('aria-pressed');
              if (row) { row.querySelector('.fw-star').click(); out.back = names(); }
              const d = btn('Done'); if (d) d.click(); out.edit = !!btn('Edit') && !document.querySelectorAll(V + '.fw-tile-e').length;
              return out; }""")
            check(f['done'] and f['moves'] >= 2, '%s Edit turns to Done and shows the move arrows in the tap itself (%r)' % (tag, {k: f[k] for k in ['done', 'moves']}))
            check(f.get('moved') and f['moved'] != f['tiles0'] and sorted(f['moved']) == sorted(f['tiles0']), '%s a move arrow reorders the grid in the tap itself (%r)' % (tag, f.get('moved')))
            check(f['gone'] not in f['after'] and len(f['after']) == len(f['tiles0']) - 1, '%s a star in the grid unfollows in the tap itself (%r gone)' % (tag, f['gone']))
            # Popular teams comes from the standings, which ?fx=real does not hold; when it is there the check runs
            if f.get('pop'): check(f['popular'] == 'false' and f.get('back') and f['gone'] in f['back'], '%s the team waits in Popular teams with an empty star and a tap follows it again at once (%r, %r, %r)' % (tag, f['popular'], f['gone'], f.get('pop')))
            check(f['edit'], tag + ' Done goes back to Edit and hides the arrows')
        fp.close()
        # 5b. sheets: a drag down from the grab handle closes the sheet; a nudge does not. Round 5 J: the Games calendar now
        # comes down from the top (Sofascore) and closes with its X, so the drag is checked on a Settings choice sheet
        go(page, '#today')
        page.click('[data-tab=today] .dsw-l')
        page.wait_for_timeout(500)
        ct = page.evaluate("(() => { const s = document.querySelector('.ov.ov--top.is-in .ov-sheet'); return s ? Math.round(s.getBoundingClientRect().top) : null; })()")
        check(ct is not None and abs(ct) <= 1, tag + ' the calendar comes down from the top (%s)' % ct)
        if ct is not None:
            page.click('.cal-x'); page.wait_for_timeout(500)
            check(page.locator('.ov').count() == 0 and state(page)['page'] == 'today', tag + ' its X closes it and stays on Games')
        go(page, '#settings')
        page.click('#set-league')
        page.wait_for_timeout(500)
        if check(page.locator('.ov.is-in .ov-sheet').count() == 1, tag + ' a choice sheet opens as a sheet'):
            r = page.evaluate("(() => { const b = document.querySelector('.ov-sheet').getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.top + 8), Math.round(b.height)]; })()")
            mid = page.evaluate(HOLD, [r[0], r[1], r[0], r[1] + 40, True, 400])
            page.wait_for_timeout(500)
            check(page.locator('.ov').count() == 1, tag + ' a small nudge down leaves the sheet open')
            if motion == 'no-preference':
                check(mid['moving'] >= 1, '%s the sheet follows the finger (%r)' % (tag, mid))
            page.evaluate(HOLD, [r[0], r[1], r[0], r[1] + int(r[2] * 0.6), True, 30])
            page.wait_for_timeout(900)
            check(page.locator('.ov').count() == 0, tag + ' a drag down past a third closes the sheet')
            check(page.evaluate("history.state && history.state.ov") is None and state(page)['page'] == 'settings', tag + ' closing by drag pops the sheet entry and stays on the page')
        # 6. Watch: fill from the first frame; talk clips whole; the rule reads the clip's own data
        go(page, '#watch')
        page.wait_for_selector('[data-tab=watch] .wv')
        page.wait_for_timeout(300)
        w = page.evaluate("""async () => { const M = await import('./models/watch.js');
          const mk = (title, kind) => M.clipItem({ id: 'x', title, kind, sources: [{ kind: 'mp4', shape: 'wide', url: 'https://a.espncdn.com/x.mp4' }], at: { iso: '2026-12-05T20:00:00Z' }, league: 'nba' }, '2026-12-05');
          return { slides: [...document.querySelectorAll('[data-tab=watch] .wv')].slice(0, 8).filter(e => !e.classList.contains('wv--empty')).map(e => [e.classList.contains('wv--talk'), e.querySelector('.wv-poster') ? getComputedStyle(e.querySelector('.wv-poster')).objectFit : null]),
            play: mk('Luka Doncic drains the step-back three', 'play').fit, widePlay: mk('Big dunk', 'play').fit, talk: mk('Anything', 'talk').fit, presser: mk('JJ Redick postgame press conference', 'play').fit,
            vids: [...document.querySelectorAll('[data-tab=watch] .wv--cover video')].map(v => getComputedStyle(v).objectFit) }; }""")
        check(w['slides'] and all(f in (None, 'contain' if talk else 'cover') for talk, f in w['slides']), '%s Watch posters fill the screen from the first frame (%r)' % (tag, w['slides']))
        check(all(v == 'cover' for v in w['vids']), '%s Watch videos fill the screen (%r)' % (tag, w['vids']))
        check(w['play'] == 'cover' and w['widePlay'] == 'cover' and w['talk'] == 'contain' and w['presser'] == 'contain', '%s only talk clips stay wide: %r' % (tag, {k: w[k] for k in ['play', 'widePlay', 'talk', 'presser']}))
        errors_clear(log, tag)
        ctx.close()


def r5_games(browser):
    """Round 5, stream A: Games bigger and roomier (17 px names, 19 px score, 32 px logos, 72 px rows), the Following
    card first, league pills at a readable size with no Unrivaled pill (Unrivaled under WNBA), a league header that
    stands out, conference bands, Next games on an empty day, Injuries without college pills, nothing tiny on the tab
    roots, the bottom bar and the top bars at FotMob's size."""
    for w, theme in [(390, 'dark'), (390, 'light'), (360, 'dark')]:
        tag = '[r5 games %d %s]' % (w, theme)
        ctx = browser.new_context(viewport={'width': w, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(400)
        m = page.evaluate("""(() => { const root = document.querySelector('[data-tab=today]'); const px = (e, p) => parseFloat(getComputedStyle(e)[p]); const h = (e) => Math.round(e.getBoundingClientRect().height);
          const cards = [...root.querySelectorAll('.lc--one')]; const fol = root.querySelector('.lc--following');
          const rows = [...root.querySelectorAll('.lc--one .gr')];   /* round 7: Sofascore's stacked row */
          const pills = [...root.querySelectorAll('.topb .ls-i')];   /* round 5 X: the league strip in the band */
          const bar = document.querySelector('#tabbar'), a = bar.querySelector('a');
          return { first: cards[0] && cards[0].querySelector('.lc-t').textContent, folRows: fol ? [...fol.querySelectorAll('.gr')].map(r => [r.dataset.game, r.classList.contains('gr--live')]) : [],
            ids: [...root.querySelectorAll('.lc--one:not(.lc--following) .gr')].map(r => r.dataset.game),
            name: Math.min(...rows.flatMap(r => [...r.querySelectorAll('.gr-n')]).map(e => px(e, 'fontSize'))), stepped: 99, score: Math.min(...[...root.querySelectorAll('.lc--one .gr-v')].map(e => px(e, 'fontSize'))),
            rec: Math.min(...[...root.querySelectorAll('.lc--one .gr-t, .lc--one .gr-st')].map(e => px(e, 'fontSize'))),
            logo: Math.min(...[...root.querySelectorAll('.lc--one .gr .logo')].map(e => e.getBoundingClientRect().width)), rowH: Math.min(...rows.map(h)),
            cut: [...root.querySelectorAll('.lc--one .gr-n')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent),
            gap: cards.length > 1 ? Math.round(cards[1].getBoundingClientRect().top - cards[0].getBoundingClientRect().bottom) : 99,
            head: cards.map(c => [px(c.querySelector('.lc-t'), 'fontSize'), +getComputedStyle(c.querySelector('.lc-t')).fontWeight, Math.round(c.querySelector('.lc-mark .logo').getBoundingClientRect().width), h(c.querySelector('.lc-h')), getComputedStyle(c.querySelector('.lc-h')).backgroundColor]),
            cardBg: getComputedStyle(cards[0]).backgroundColor,
            ncaa: [...root.querySelectorAll('.lm--ncaa')].filter(e => !e.closest('.ls')).map(e => [Math.round(e.getBoundingClientRect().width), getComputedStyle(e).backgroundColor]),
            pills: pills.map(p => [p.querySelector('.ls-l').textContent.trim() + (p.querySelector('.lp-n, .ls-n') ? ' (count)' : ''), px(p.querySelector('.ls-l'), 'fontSize'), h(p)]), fit: root.querySelector('.pills--lg') ? 'pill row' : '',
            bar: { a: h(a), ico: Math.round(a.querySelector('.gly').getBoundingClientRect().width), label: px(a.querySelector('.tab-label'), 'fontSize'), pad: Math.round(innerHeight - bar.getBoundingClientRect().bottom),
              on: getComputedStyle(bar.querySelector('[aria-current=page]')).color, onFill: getComputedStyle(bar.querySelector('[aria-current=page] circle')).fill, off: getComputedStyle(bar.querySelector('a:not([aria-current])')).color,
              offFill: getComputedStyle(bar.querySelector('a:not([aria-current]) rect')).fill, bodyPad: px(document.body, 'paddingBottom'), total: h(bar) },
            top: { gb: h(root.querySelector('.topb-row')), field: [h(root.querySelector('.topb-sf')), px(root.querySelector('.topb-ph'), 'fontSize')], live: [h(root.querySelector('.livep')), px(root.querySelector('.livep'), 'fontSize')],
              ico: Math.round(root.querySelector('.topb .ib .gly').getBoundingClientRect().width), day: [h(root.querySelector('.dsw')), px(root.querySelector('.dsw-l'), 'fontSize')], right: Math.round(root.querySelector('.topb .ib:last-child').getBoundingClientRect().right) } }; })()""")
        big = w >= 375
        check(m['first'] == 'Following' and len(m['folRows']) >= 1, tag + ' the Following card is the first thing (%s, %d games)' % (m['first'], len(m['folRows'])))
        lives = [l for _, l in m['folRows']]
        check(lives == sorted(lives, reverse=True), tag + ' live games first in Following')
        check(all(i in m['ids'] for i, _ in m['folRows']), tag + ' followed games still sit in their league below')
        # round 10: the one game row family (Main.dc.html): 16 px names and scores, 14 px time and state, 20 px logos, 60 px rows
        check(m['name'] >= 12 and m['score'] >= 16 and m['rec'] >= 14, tag + ' the one game row: names 16 px (a long one steps down to 14 or 12 before any ellipsis; smallest here %s), scores %s px, time and state %s px' % (m['name'], m['score'], m['rec']))
        check(m['logo'] >= 20 and m['rowH'] >= 60, tag + ' the one game row (round 10): 20 px logos (%s), rows 60 px or taller (%s)' % (m['logo'], m['rowH']))
        check(not m['cut'], tag + ' no team name is cut %s' % m['cut'])
        check(m['gap'] >= 8, tag + ' Sofascore space between league cards, 8 px (%d)' % m['gap'])
        check(all(a >= 16 and b >= 700 and c >= 24 and d >= 44 and e != m['cardBg'] for a, b, c, d, e in m['head']), tag + ' the Unrivaled hub\'s card head (round 5 X): 16.5 px bold title, 24 px mark, a light grey band apart from the white card, 48 px tall %s' % m['head'])
        check(len(m['ncaa']) >= 1 and all(a >= 24 and b in ('rgba(0, 0, 0, 0)', 'transparent') for a, b in m['ncaa']), tag + ' the NCAA mark is 24 px with no disc behind it (round 12) %s' % m['ncaa'])
        check([p[0] for p in m['pills']] == ['All', 'NBA', 'WNBA', 'NCAAM', 'NCAAW'] and all(p[1] >= 12 and p[2] >= 44 for p in m['pills']) and m['fit'] == '', tag + ' league strip (round 5 X): All, NBA, WNBA, NCAAM, NCAAW, names only (no counts), 12.5 px labels as Sofascore\'s sport strip, 48 px tall, no Unrivaled, no grey pill row %s %s' % (m['pills'], m['fit']))
        b = m['bar']
        # round 5 K: Sofascore's floating pill at its measured size: 60 px, 20 px icons, 11 px labels, 8 px above the bottom; the page leaves room for the pill and the gap under it
        check(b['a'] >= 60 and b['ico'] >= 20 and b['label'] >= 10 and b['pad'] >= 8 and b['bodyPad'] >= b['total'] + b['pad'] - 1, tag + ' bottom bar: 60 px pill, 20 px icons, 11 px labels, 8 px under it, the page leaves room for all of it %s' % b)
        check(b['on'] != b['off'] and b['onFill'] == b['on'] and b['offFill'] == 'none', tag + ' the selected tab is strong ink with a filled icon, the others grey outlines')
        t = m['top']
        check(t['gb'] >= 48 and t['field'][0] >= 32 and t['field'][1] >= 16 and t['live'][0] >= 28 and t['live'][1] >= 12 and t['ico'] >= 22 and t['day'][0] >= 28 and t['day'][1] >= 12 and t['right'] <= w, tag + ' top band (round 5 K, the sizes measured off Sofascore): a 48 px row, a 32 px search field with 16 px text, a 22 px Settings gear; the day row (round 5 X, Sofascore): a 28 to 32 px Live button and day pill with 12 px text (round 7, Sofascore Filter and Live) (44 px touch: r5_x) %s' % t)
        check(state(page)['overflow'] <= 0, tag + ' Games does not overflow sideways')
        # Unrivaled under WNBA; the old address lights the WNBA pill
        go(page, '#today/unrivaled'); page.wait_for_timeout(300)
        check(page.evaluate("document.querySelector('[data-tab=today] .ls-i[aria-selected=true] .ls-l').textContent") == 'WNBA', tag + ' #today/unrivaled lights WNBA in the league strip')
        go(page, '#stats/wnba'); page.wait_for_timeout(500)
        st = page.evaluate("(() => { const r = document.querySelector('[data-tab=stats]'); return { sub: (r.querySelector('.lg-sub-t') || {}).textContent || '', pills: [...r.querySelectorAll('.pills--lg .pill')].map(p => p.textContent.trim()), after: r.querySelectorAll('.lg-sub ~ .card').length }; })()")
        check(st['sub'] == 'Unrivaled' and st['after'] >= 1 and 'Unrivaled' not in st['pills'], tag + ' Stats, WNBA pill: WNBA then Unrivaled under its own heading, no Unrivaled pill %s' % st)
        go(page, '#stats/unrivaled'); page.wait_for_timeout(300)
        check(page.evaluate("document.querySelector('[data-tab=stats] .pills--lg .pill[aria-selected=true]').textContent.trim()") == 'WNBA', tag + ' #stats/unrivaled lights the WNBA pill')
        # nothing tiny on the tab roots and Settings, and they still fit
        for h in ['#today', '#stats', '#stats/news', '#stats/injuries', '#following', '#following/news', '#settings', '#watch']:
            go(page, h); page.wait_for_timeout(400)
            tiny = page.evaluate("""(() => { const out = []; const root = document.querySelector('main > section:not([hidden])'); const all = [...root.querySelectorAll('*'), ...document.querySelectorAll('#tabbar *')];
              for (const e of all) { if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue; if (e.closest('.vh, [hidden], svg, .lm-tx')) continue; const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
                const f = parseFloat(getComputedStyle(e).fontSize); if (f < 10) out.push(e.className + ' ' + f + ' ' + e.textContent.trim().slice(0, 16)); } return out.slice(0, 6); })()""")
            check(not tiny, '%s %s: no text under 10 px (Sofascore\'s bar labels) %s' % (tag, h, tiny))
            check(state(page)['overflow'] <= 0, '%s %s: no sideways overflow' % (tag, h))
        # Injuries: no college pills; a college pill picked elsewhere falls back to All there
        # (round 5 K: Injuries is a Stats section now)
        go(page, '#stats/ncaam'); page.wait_for_timeout(300)
        page.click('[data-tab=stats] .topb-tabs .tab >> text=Injuries'); page.wait_for_timeout(300)
        inj = page.evaluate("(() => { const r = document.querySelector('[data-tab=stats] .pills--lg'); return [[...r.querySelectorAll('.pill')].map(p => p.textContent.trim()), r.querySelector('[aria-selected=true]').textContent.trim()]; })()")
        check(inj == [['All', 'NBA', 'WNBA'], 'All'], tag + ' Injuries pills are All, NBA, WNBA and a college pick falls back to All %s' % inj)
        page.click('[data-tab=stats] .topb-tabs .tab >> text=Leaders'); page.wait_for_timeout(200)
        # an empty day: the next day with games, as a button that goes there
        go(page, '#today'); page.wait_for_timeout(300)
        page.click('[data-tab=today] .dsw-a >> nth=0'); page.wait_for_timeout(900)
        nx = page.evaluate("(() => { const r = document.querySelector('[data-tab=today]'); const b = r.querySelector('.nxd-b'); return { rows: r.querySelectorAll('.gr').length, t: (r.querySelector('.nxd-t') || {}).textContent || '', b: b ? b.textContent.trim() : '', day: b ? b.dataset.day : null, h: b ? Math.round(b.getBoundingClientRect().height) : 0 }; })()")
        if nx['rows'] == 0:
            check(re.match(r'^No games on \w+, \w+ \d+\.$', nx['t']) and re.match(r'^Next games: [A-Z][a-z]{2}, [A-Z][a-z]{2} \d+$', nx['b']) and nx['h'] >= 44, tag + ' an empty day names the next day with games on a 44 px button %s' % nx)
            page.click('[data-tab=today] .nxd-b'); page.wait_for_timeout(600)
            after = page.evaluate("(() => { const r = document.querySelector('[data-tab=today]'); return [r.querySelector('.dsw-l').dataset.day, r.querySelectorAll('.gr').length]; })()")
            check(after[0] == nx['day'] and after[1] > 0, tag + ' the button jumps to that day and its games %s' % after)
        elif VERBOSE:
            print('note ' + tag + ' the fixture has games yesterday; the empty day is not exercised')
        errors_clear(log, tag)
        ctx.close()
    # conference bands on a busy college night
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx.add_init_script(BUSY_INIT)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(800)
    cb = page.evaluate("""(() => { const hs = [...document.querySelectorAll('[data-tab=today] .lc--one .lc-sh')]; const card = getComputedStyle(document.querySelector('[data-tab=today] .lc--one')).backgroundColor;
      return hs.slice(0, 6).map((h) => { const t = h.querySelector('.lc-st'); const s = getComputedStyle(h);
        return [t.textContent, s.backgroundColor === 'rgba(0, 0, 0, 0)' || s.backgroundColor === card, getComputedStyle(t).color !== getComputedStyle(document.querySelector('[data-tab=today] .lc-t')).color, !h.querySelector('.lc-sn, .gly'), parseFloat(getComputedStyle(t).fontSize), getComputedStyle(t).textTransform]; }); })()""")
    check(len(cb) >= 2 and all(c[1] and c[2] and c[3] and c[4] >= 13 and c[5] == 'none' for c in cb), '[r5 games busy] Sofascore section labels (round 5 J): plain grey text, no band, no count or chevron, 13 px or larger %s' % cb)
    errors_clear(log, '[r5 games busy]')
    ctx.close()


# round 5, stream F: a live game whose next refresh brings a substitution (Collin Sexton for the starter Ziaire Williams,
# 29 seconds of game clock ago at Q3 5:08, the game clock at Q3 4:39)
SUB_INJECT = """(() => {
  const G = window.RVFIX.vm.game; const c = (x) => JSON.parse(JSON.stringify(x));
  const g = c(G['nba/401910201']); g.id = g.header.id = 'sub1'; G['nba/sub1'] = g;
})()"""
SUB_APPLY = """(() => {
  const g = window.RVFIX.vm.game['nba/sub1']; const row = (n) => g.box.away.players.find((r) => r.player.name.full === n);
  const inn = row('Collin Sexton'), out = row('Ziaire Williams');
  g.plays.push({ id: 'sub1-x', period: 3, periodLabel: 'Q3', clock: '5:08', text: 'Collin Sexton enters the game for Ziaire Williams', scoring: false, points: null, homeScore: 76, awayScore: 83,
    side: 'away', teamId: String(g.header.away.id), playerIds: [inn.player.id, out.player.id], type: 'Substitution', kind: 'substitution', made: null, three: null });
  g.onFloor.away = g.onFloor.away.filter((p) => p.id !== out.player.id).concat([inn.player]);
  return import(new URL('core/data.js', document.baseURI).href).then((m) => m.refresh());
})()"""
LIVE_LU = """(() => { const d = document.querySelector('[data-child]:not([hidden])'); const halves = [...d.querySelectorAll('.crt-half')];
  const court = halves.map(h => [...h.querySelectorAll('.pn')].map(n => ({ name: n.querySelector('.pn-ln').textContent.trim(), inn: (n.querySelector('.mk--in') || {}).textContent || null, slot: (/pn--(pg|wl|wr|ll|lr)/.exec(n.className) || [])[1] || null,
    kept: !!n.__kept, inBox: (() => { const a = n.querySelector('.mk--in'); if (!a) return true; const r = a.getBoundingClientRect(), hr = h.getBoundingClientRect(); return r.left >= hr.left && r.right <= hr.right && r.top >= hr.top; })() })));
  const bench = [...d.querySelectorAll('.bn')].map(b => ({ name: [...b.querySelector('.bn-n').childNodes].filter(x => x.nodeType === 3).map(x => x.textContent).join('').trim(), out: (b.querySelector('.bn-n .mk--out') || {}).textContent || null, fits: b.querySelector('.bn-n').scrollWidth <= b.querySelector('.bn-n').clientWidth + 1 }));
  return { court, bench, how: (d.querySelector('.lu-how') || {}).textContent || null, label: (d.querySelector('.lu') || {}).getAttribute ? d.querySelector('.lu').getAttribute('aria-label') : null,
    bars: [...d.querySelectorAll('.ltb-s')].map(e => e.textContent.trim()), key: [...d.querySelectorAll('.lk-i')].map(e => e.textContent.replace(/\\s+/g, ' ').trim()), y: Math.round(scrollY),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()"""


def r5_live_lineup(browser):
    """Round 5, stream F: during a live game the Lineup court holds the five on the floor now ("On the court"), the rest is
    Bench; a substitution on a live refresh moves the new man onto the court with "In 5:08" and the starter to the Bench
    with "Out 5:08", with no jump in scroll and the other nodes kept; with no on-floor data the court says Starters."""
    shots = '/home/claude/audit/r5-shots/f'
    os.makedirs(shots, exist_ok=True)
    for w in [360, 390]:
        for theme in ['light', 'dark']:
            t = '[r5 live lineup %d %s]' % (w, theme)
            ctx = browser.new_context(viewport={'width': w, 'height': 844}, device_scale_factor=2, reduced_motion='reduce')
            ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
            log = []
            page = new_page(ctx, log)
            page.goto(BASE + '#today'); settle(page)
            page.evaluate(SUB_INJECT)
            go(page, '#game/nba/sub1/lineup')
            page.wait_for_selector('[data-child]:not([hidden]) .bn-n', timeout=5000)
            A = page.evaluate(LIVE_LU)
            away = [n['name'] for n in A['court'][0]]
            check(A['how'] == 'On the court now, placed by position' and A['label'] == 'On the court' and A['bars'] == ['On the court', 'On the court'], t + ' live: the court block says On the court (%s)' % [A['how'], A['label'], A['bars']])
            check('Williams' in away and 'Sexton' not in away and not any(n['inn'] for side in A['court'] for n in side), t + ' before the change: the starter Ziaire Williams is on the court, no In mark (%s)' % away)
            check(any(b['name'] == 'Collin Sexton' for b in A['bench']) and not any(b['name'] == 'Ziaire Williams' for b in A['bench']) and not any(b['out'] for b in A['bench']), t + ' before: Sexton on the bench, no Out mark')
            check(all(sorted(n['slot'] for n in side) == ['ll', 'lr', 'pg', 'wl', 'wr'] for side in A['court']), t + ' five placed a side')
            page.screenshot(path='%s/lineup-%d-%s-before.png' % (shots, w, theme), full_page=True)
            # scroll to the bench, mark the court nodes, then the refresh with the substitution
            page.evaluate("(() => { const d = document.querySelector('[data-child]:not([hidden])'); d.querySelectorAll('.pn').forEach(n => { n.__kept = 1; }); const b = d.querySelector('.bn'); scrollTo(0, b.getBoundingClientRect().top + scrollY - 300); })()")
            page.wait_for_timeout(150)
            y0 = page.evaluate('Math.round(scrollY)')
            page.evaluate(SUB_APPLY)
            page.wait_for_selector('[data-child]:not([hidden]) .pn .mk--in', timeout=5000)
            page.wait_for_timeout(150)
            B = page.evaluate(LIVE_LU)
            away = [n['name'] for n in B['court'][0]]
            sx = next((n for n in B['court'][0] if n['name'] == 'Sexton'), None)
            check(sx and sx['inn'] == 'In 5:08' and sx['inBox'] and 'Williams' not in away and len(away) == 5, t + ' after: Sexton on the court with In 5:08, Williams off (%s)' % B['court'][0])
            zw = next((b for b in B['bench'] if b['name'] == 'Ziaire Williams'), None)
            check(zw and zw['out'] == 'Out 5:08' and zw['fits'] and not any(b['name'] == 'Collin Sexton' for b in B['bench']), t + ' after: Ziaire Williams on the bench with Out 5:08 (%s)' % zw)
            check(sum(1 for side in B['court'] for n in side if n['inn']) == 1 and sum(1 for b in B['bench'] if b['out']) == 1, t + ' only the latest change is marked')
            check(all(n['kept'] for side in B['court'] for n in side if n['name'] != 'Sexton'), t + ' no flicker: the other nine court nodes are the same elements (%s)' % [n['name'] for side in B['court'] for n in side if not n['kept']])
            check(abs(B['y'] - y0) <= 1 and B['overflow'] <= 0, t + ' no jump in scroll on the refresh (%s to %s)' % (y0, B['y']))
            check(any(k.startswith('In') and 'Came in' in k for k in B['key']) and any(k.startswith('Out') and 'Went out' in k for k in B['key']), t + ' the key explains In and Out (%s)' % B['key'])
            page.screenshot(path='%s/lineup-%d-%s-after.png' % (shots, w, theme), full_page=True)
            # the feed cannot tell who is on the floor: the starters, said plainly
            page.evaluate("(() => { const g = window.RVFIX.vm.game['nba/sub1']; g.onFloor = null; return import(new URL('core/data.js', document.baseURI).href).then((m) => m.refresh()); })()")
            page.wait_for_function("(() => { const e = document.querySelector('[data-child]:not([hidden]) .lu-how'); return e && e.textContent.startsWith('Starters'); })()", timeout=5000)
            C = page.evaluate(LIVE_LU)
            check(C['how'] == 'Starters, placed by position' and C['bars'] == ['Starters', 'Starters'] and 'Williams' in [n['name'] for n in C['court'][0]] and not any(n['inn'] for side in C['court'] for n in side) and not any(b['out'] for b in C['bench']),
                  t + ' no on-floor data: the starters under Starters, no marks (%s)' % [C['how'], C['bars']])
            # the final keeps the starters
            go(page, '#game/nba/401909952/lineup')
            F = page.evaluate(LIVE_LU)
            check(F['how'] == 'Starters, placed by position' and F['bars'] == ['Starters', 'Starters'], t + ' final: Starters (%s)' % F['bars'])
            errors_clear(log, t)
            ctx.close()


def _lum_css(css):
    n = [float(x) for x in re.findall(r'[\d.]+', css)[:3]]
    return (0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]) / 255 if len(n) == 3 else 0


# ---------- round 5, stream V: our game row back, real logos on dark headers, team-colour page headers, round photo ----------
V_RGB = """(css) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = css; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); }"""


def r5_v(browser):
    """Round 5, stream V: the team and player page headers paint the team's own colour (not the slate) with white ink at
    4.5:1; the player photo is a 40 px circle on white left of the name and opens a full-screen viewer that Escape and
    Back close; header logos are the full-colour art (never ESPN's 500-dark art up front). 390, light and dark."""
    for theme in ['light', 'dark']:
        tag = '[r5 V %s]' % theme
        ctx = browser.new_context(viewport={'width': 390, 'height': 800})
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        for route, kind in [('#team/nba/13', 'team'), ('#player/nba/3945274', 'player')]:
            page.goto(BASE + route); settle(page); page.wait_for_timeout(300)
            h = page.evaluate("""(() => { const rgb = %s; const h = document.querySelector('[data-child] .sh'); const cs = getComputedStyle(h);
              const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
              const ink = rgb(cs.color), tabs = [...h.querySelectorAll('.tab')].map(t => rgb(getComputedStyle(t).color)), r = h.getBoundingClientRect();
              const imgs = [...h.querySelectorAll('.logo img')].map(i => i.getAttribute('src') || '');
              return { tc: h.classList.contains('sh--tc'), grad: (cs.backgroundImage.match(/radial-gradient/g) || []).length, inkL: L(ink), tabL: Math.min(...tabs.map(L)),
                box: [r.left, r.top, r.width, r.height], dark: imgs.filter(x => /500-dark/.test(x)).length, imgs: imgs.length }; })()""" % V_RGB)
            # round 5 Y: the header is a glow (two radial gradients on a deep dark base), so read its painted pixels with
            # the words, icons and pictures hidden: at least two clearly different colours, all dark, white ink at 4.5:1
            from PIL import Image
            import io
            page.add_style_tag(content='[data-child] .sh * { color: transparent !important; visibility: hidden !important; }')
            x0, y0, bw, bh = h['box']
            img = Image.open(io.BytesIO(page.screenshot(clip={'x': x0, 'y': y0, 'width': bw, 'height': bh}))).convert('RGB')
            page.evaluate("document.head.lastElementChild.remove()")
            lin = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
            lum = lambda c: 0.2126 * lin(c[0] / 255) + 0.7152 * lin(c[1] / 255) + 0.0722 * lin(c[2] / 255)
            W, H = img.size
            px = [img.getpixel((min(W - 1, int(W * i / 11)), min(H - 1, int(H * j / 7)))) for i in range(12) for j in range(8)]
            ul, lr = img.getpixel((int(W * .06), int(H * .4))), img.getpixel((W - 3, H - 3))
            far = max(sum(abs(a - b) for a, b in zip(p, q)) for p in px for q in px)
            top = max(lum(c) for c in px)
            k = (h['inkL'] + 0.05) / (top + 0.05); kt = (h['tabL'] + 0.05) / (top + 0.05)
            # round 11 (Ray): the game header's Option A treatment: one faint glow of the team colour from the top right
            # (away from the logo), the rest the near-black base
            ur, ll = img.getpixel((W - 3, 3)), img.getpixel((3, H - 3))
            check(h['tc'] and h['grad'] == 1, '%s %s header paints the team colour as one glow (%d radial gradients), not a wash' % (tag, kind, h['grad']))
            check(sum(abs(a - b) for a, b in zip(ur, ll)) >= 12 and far <= 150, '%s %s header: the glow shows at the top right and stays faint (upper right %s, lower left %s, widest gap %d)' % (tag, kind, ur, ll, far))
            check(top <= 0.18 and k >= 4.5 and kt >= 4.5, '%s %s header: every sampled pixel dark (top luminance %.3f), white ink %.2f:1, tabs %.2f:1 (4.5 or more)' % (tag, kind, top, k, kt))
            check(h['dark'] == 0, '%s %s header logos are the full-colour art (%d of %d dark-page art)' % (tag, kind, h['dark'], h['imgs']))
        ph = page.evaluate("""(() => { const rgb = %s; const p = document.querySelector('[data-child] .sh-ph'); const r = p.getBoundingClientRect(), n = document.querySelector('[data-child] .sh-name').getBoundingClientRect(); const cs = getComputedStyle(p);
          return { w: Math.round(r.width), h: Math.round(r.height), round: parseFloat(cs.borderTopLeftRadius) >= r.width / 2, white: rgb(cs.backgroundColor).join(), left: r.right <= n.left, btn: p.tagName }; })()""" % V_RGB)
        check(ph['w'] == 64 and ph['h'] == 64 and ph['round'] and ph['white'] == '255,255,255' and ph['left'], '%s the player photo: a 64 px circle on white (round 10, Player Option A), left of the name %s' % (tag, ph))
        if ph['btn'] == 'BUTTON':
            page.click('[data-child] .sh-ph'); page.wait_for_selector('.ly--pv .pv-img')
            pv = page.evaluate("(() => { const r = document.querySelector('.ly--pv').getBoundingClientRect(); return { full: r.width >= innerWidth - 1 && r.height >= innerHeight - 1, x: !!document.querySelector('.ly--pv .pv-x'), hash: location.hash }; })()")
            check(pv['full'] and pv['x'], '%s a tap opens the photo full screen with a close X %s' % (tag, pv))
            page.keyboard.press('Escape'); page.wait_for_timeout(250)
            check(page.locator('.ly--pv').count() == 0 and page.evaluate('location.hash') == '#player/nba/3945274', tag + ' Escape closes the photo and stays on the player')
            page.click('[data-child] .sh-ph'); page.wait_for_selector('.ly--pv .pv-img')
            page.go_back(); page.wait_for_timeout(300)
            check(page.locator('.ly--pv').count() == 0 and page.evaluate('location.hash') == '#player/nba/3945274', tag + ' Back closes the photo and stays on the player')
        else:
            check(False, tag + ' the photo is a button that opens the viewer (%s)' % ph['btn'])
        page.goto(BASE + '#game/nba/401910201'); settle(page); page.wait_for_timeout(300)
        g = page.evaluate("[...document.querySelectorAll('[data-child] .mh .logo img')].map(i => i.getAttribute('src') || '')")
        check(g and not [x for x in g if '500-dark' in x], '%s the game header shows the full-colour logos (%s)' % (tag, g[:2]))
        errors_clear(log, tag)
        ctx.close()


# ---------- round 5, stream H: Following as Sofascore's Favorites ----------
# With fixtures (?fx=1) RV.follows.all() answers the fixture follows and never storage; this test shim makes it read the
# stored teams (seeded with the fixture's), so a star tapped on Following shows in the grid as it does in the real app.
FOLLOW_SHIM = """(() => { const fx = RV.follows.all(); const favs = { nba: [], wnba: [], ncaam: [], ncaaw: [] }; fx.teams.forEach((t) => favs[t.league].push(t.id)); localStorage.setItem('hw:favs', JSON.stringify(favs));
  RV.follows.all = () => { const f = JSON.parse(localStorage.getItem('hw:favs')); const teams = []; ['nba', 'wnba', 'ncaam', 'ncaaw'].forEach((lk) => (f[lk] || []).forEach((id) => teams.push({ league: lk, id: String(id) }))); return Object.assign({}, fx, { teams }); };
  return RV.follows.all().teams.length; })()"""


def r5_following_tabs(browser):
    """At 360 and 390, light and dark (round 11 F: For you opens on the follows row, then the feed; the lists live in the
    Edit sheet): a sideways swipe moves between For you and Popular; the follows' cards come first in the feed; in the
    Edit sheet the league pills filter the list in view, Add opens Search on the right chip, a star follows and unfollows
    at once and the row follows it; a league star; no News view."""
    t = '[r5 following]'
    V = 'main > section:not([hidden]) '
    ED = '.ov .fy-ed '
    shots = '/home/claude/audit/r5-shots/h/'
    os.makedirs(shots, exist_ok=True)
    for w in [360, 390]:
        for theme in ['dark', 'light']:
            ctx = browser.new_context(viewport={'width': w, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce', color_scheme=theme)
            log = []
            page = new_page(ctx, log)
            page.goto(BASE + '#following')
            settle(page)
            page.wait_for_selector(V + '.fd-feed .fd-w')
            page.wait_for_timeout(500)
            tag = '%s %d %s' % (t, w, theme)
            # the follows' cards first (the old My games list's intent: their games first)
            mine = page.evaluate("[...document.querySelectorAll('main > section:not([hidden]) .fd-dayb')][0] ? [...[...document.querySelectorAll('main > section:not([hidden]) .fd-dayb')][0].querySelectorAll('.fd-w')].map(e => e.dataset.mine === '1') : []")
            check(mine and mine[0] and mine == sorted(mine, reverse=True), '%s today\'s feed puts the follows\' cards first (%s)' % (tag, mine))
            page.screenshot(path=shots + 'foryou-%d-%s.png' % (w, theme))
            # swipe: For you -> Popular (the end, no wrap) and back
            page.evaluate("window.scrollTo(0, 0)"); page.wait_for_timeout(200)
            y = page.evaluate(FREE_Y) or 500
            seen = []
            touch_swipe(page, w - 50, y, 60, y + 6); page.wait_for_timeout(300); seen.append(page.evaluate(SEL_TAB))
            touch_swipe(page, w - 50, y, 60, y + 6); page.wait_for_timeout(300); seen.append(page.evaluate(SEL_TAB))
            touch_swipe(page, 60, y, w - 50, y + 6); page.wait_for_timeout(300); seen.append(page.evaluate(SEL_TAB))
            check(seen == ['Popular', 'Popular', 'For you'], '%s a sideways swipe moves between For you and Popular (round 11 F) (%s)' % (tag, seen))
            # the Edit sheet: a star on Trending follows at once, the row shows it; the filled star unfollows at once
            page.evaluate(FOLLOW_SHIM)
            n_row = page.locator(V + '.fd-fol .fd-ft:not(.fd-ft--add)').count()
            page.click(V + '.fd-fol-e'); page.wait_for_selector(ED + '.fw-pop .fw-row'); page.wait_for_timeout(300)
            page.screenshot(path=shots + 'teams-%d-%s.png' % (w, theme))
            name = page.locator(ED + '.fw-pop .fw-row-n').first.inner_text()
            n0 = page.locator(ED + '.fw-grid .fw-tile:not(.fw-tile--add)').count()
            ms = page.evaluate("""(() => new Promise((res) => { const b = document.querySelector('.ov .fy-ed .fw-pop .fw-star'); const t0 = performance.now(); b.click();
              requestAnimationFrame(() => requestAnimationFrame(() => res({ ms: performance.now() - t0, tiles: [...document.querySelectorAll('.ov .fy-ed .fw-grid .fw-tile-n')].map(e => e.textContent.trim()) }))); }))()""")
            check(name in ms['tiles'] and len(ms['tiles']) == n0 + 1 and ms['ms'] < 120, '%s a Trending star follows at once: %s joins the grid within two frames (%d ms)' % (tag, name, ms['ms']))
            page.wait_for_timeout(200)
            check(page.locator(V + '.fd-fol .fd-ft:not(.fd-ft--add)').count() == n_row + 1, '%s the follows row under the sheet shows the new team' % tag)
            page.locator(ED + '.fw-grid .fw-tile:has-text("%s") .fw-star' % name).click(); page.wait_for_timeout(150)
            check(page.locator(ED + '.fw-grid .fw-tile:not(.fw-tile--add)').count() == n0, '%s the filled star unfollows at once' % tag)
            page.click(ED + '.fy-ed-l .pill >> text=NBA'); page.wait_for_timeout(400)
            subs = page.locator(ED + '.fw-grid .fw-tile-s').all_inner_texts()
            pop = page.locator(ED + '.fw-pop .fw-row-s').all_inner_texts()
            check(subs and all(x.startswith('NBA') for x in subs) and pop and all('NBA' in x for x in pop), '%s NBA pill on My teams: NBA follows and NBA popular teams only (%s)' % (tag, subs))
            page.click(ED + '.fy-ed-l .pill >> text=All'); page.wait_for_timeout(200)
            # Add opens Search on Teams (the sheet closes first; round 4)
            page.click(ED + '.fw-add'); page.wait_for_selector('[data-child]:not([hidden]) .ss-page'); page.wait_for_timeout(300)   # round 12 Q2: Search is a full page
            chip = page.evaluate("(() => { const c = [...document.querySelectorAll('[data-child]:not([hidden]) .ss-chip')].find(e => e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true' || e.classList.contains('is-on')); return c ? c.textContent.trim() : null; })()")
            check(chip == 'Teams', '%s Add opens Search on Teams (%s)' % (tag, chip))
            page.go_back(); settle(page); page.wait_for_timeout(350)
            if page.locator('.ov .fy-ed').count() == 0:
                page.click(V + '.fd-fol-e'); page.wait_for_selector(ED + '.fw-grid')
            # Leagues: follow a league with its star, it fills the grid; unfollow again
            page.click(ED + '.fy-ed-p [data-view=leagues]'); page.wait_for_selector(ED + '.fw-pop .fw-row')
            page.locator(ED + '.fw-pop .fw-row:has-text("WNBA") .fw-star').click(); page.wait_for_timeout(150)
            lf = page.evaluate("({ store: JSON.parse(localStorage.getItem('rivl:follow:leagues') || '[]'), grid: [...document.querySelectorAll('.ov .fy-ed .fw-grid .fw-tile-n')].map(e => e.textContent.trim()) })")
            check(lf['store'] == ['wnba'] and lf['grid'] == ['WNBA'], '%s a league star follows (rivl:follow:leagues) and fills the grid (%s)' % (tag, lf))
            page.screenshot(path=shots + 'leagues-%d-%s.png' % (w, theme))
            page.locator(ED + '.fw-grid .fw-star.is-on').first.click(); page.wait_for_timeout(150)
            check(page.evaluate("JSON.parse(localStorage.getItem('rivl:follow:leagues') || '[]')") == [], tag + ' the filled star unfollows the league')
            page.click('.ov .sheet-done'); page.wait_for_selector('.ov', state='detached')
            check(state(page)['overflow'] <= 0, tag + ' no sideways overflow')
            # round 6 AD: no News tab (stories about follows are on For you); round 11 F: no Following pills
            check(page.locator(V + '.fy-pills [role=tab]').all_inner_texts() == ['For you', 'Popular'], tag + ' views For you and Popular, no News, no Following pills')
            errors_clear(log, tag)
            ctx.close()

    # round 6 AD: the old #following/news opens Following (For you, stream AB, takes it once on the bar), never a News tab
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    page = new_page(ctx, [])
    page.goto(BASE + '#following/news'); settle(page); page.wait_for_timeout(300)
    s = state(page)
    check(s['page'] == 'foryou' and s['hash'] == '#foryou' and page.locator(V + '.fy-pills [role=tab]:has-text("News")').count() == 0, t + ' #following/news: For you, no News view (%s)' % s)
    ctx.close()


def r5_schedule(browser):
    """Round 5, stream G: the team Games tab copied from Sofascore. List first: one season list that opens at today (the
    last result at the top of the view, today's game under it), compact rows with no Men or Women and no records, a W or L
    circle on finals, @ on the home side; a Today pill once today is out of view that brings it back; the Calendar is a
    month grid whose tiles fit at 360 and 390; the player Games tab uses the same row with PTS REB AST."""
    for w, theme in [(360, 'light'), (390, 'dark'), (390, 'light'), (360, 'dark')]:
        tag = '[r5 schedule %d %s]' % (w, theme)
        ctx = browser.new_context(viewport={'width': w, 'height': 560}, color_scheme=theme)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify('%s'))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#team/nba/13/games')
        settle(page)
        page.wait_for_selector('[data-child] .sch-l [data-anchor]')
        page.wait_for_timeout(400)
        r = page.evaluate("""(() => { const q = (s) => [...document.querySelectorAll('[data-child]:not([hidden]) ' + s)];
          const bar = q('.sch-bar')[0].getBoundingClientRect(); const a = q('.sch-l [data-anchor]')[0]; const prev = a.previousElementSibling;
          const rows = q('.sch-l .gr');   /* round 10: the one game row family */
          return { sw: q('.sch-sw-i').map(e => e.textContent.trim() + (e.getAttribute('aria-checked') === 'true' ? '*' : '')), filter: q('.sch-f-s option').map(o => o.textContent.trim()),
            y: scrollY, barBottom: Math.round(bar.bottom), prevTop: Math.round(prev.getBoundingClientRect().top), anchorTop: Math.round(a.getBoundingClientRect().top), prevFinal: prev.classList.contains('gr--final'), live: a.classList.contains('gr--live'),
            words: rows.filter(e => /\\b(Men|Women)\\b|\\b\\d+-\\d+\\b/.test(e.querySelector('.gr-ts').textContent)).length, rows: rows.length,
            wl: rows.filter(e => e.classList.contains('gr--final')).every(e => /^[WL]$/.test((e.querySelector('.gr-wl') || {}).textContent || '')), at: rows.every(e => /^@ /.test(e.querySelectorAll('.gr-n')[1].textContent.trim())),
            filled: rows.filter(e => [...e.querySelectorAll('.gr-v')].some(v => !/rgba\\(0, 0, 0, 0\\)|transparent/.test(getComputedStyle(v).backgroundColor))).length,
            pill: q('.sch-today')[0].hidden, liveRed: a.querySelector('.gr-st.is-live') ? getComputedStyle(a.querySelector('.gr-st.is-live')).color : null,
            over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
        check(r['sw'] == ['List*', 'Calendar'], tag + ' List / Calendar switch, List first (%s)' % r['sw'])
        check(r['filter'] == ['All competitions', 'Regular season'], tag + ' filter lists only the competitions present (%s)' % r['filter'])
        check(r['y'] > 0 and r['prevFinal'] and r['live'] and abs(r['prevTop'] - r['barBottom']) <= 2 and r['anchorTop'] > r['prevTop'], tag + ' opens at today: the last result at the top, today under it (%s)' % r)
        check(r['rows'] >= 5 and r['words'] == 0, tag + ' rows carry no Men, Women or records (%s)' % r)
        check(r['wl'] and r['at'] and r['filled'] == 0, tag + ' finals carry a W or L chip, never a filled score; the home side reads @ (%s)' % r)
        check(r['pill'], tag + ' no Today pill while today is in view')
        check(r['over'] <= 0, tag + ' no sideways overflow (%s)' % r['over'])
        page.evaluate('window.scrollTo(0, 0)')
        page.wait_for_timeout(400)
        p = page.evaluate("(() => { const b = document.querySelector('[data-child]:not([hidden]) .sch-today'); const r = b.getBoundingClientRect(); const bar = document.getElementById('tabbar').getBoundingClientRect(); return { hidden: b.hidden, up: b.classList.contains('is-up'), text: b.textContent.trim(), above: r.bottom <= bar.top, centre: Math.abs((r.left + r.right) / 2 - innerWidth / 2) <= 1, h: r.height }; })()")
        check(not p['hidden'] and not p['up'] and p['text'] == 'Today' and p['above'] and p['centre'] and p['h'] >= 44, tag + ' scrolled away: the Today pill shows, pointing down, above the bar (%s)' % p)
        page.click('[data-child]:not([hidden]) .sch-today')
        page.wait_for_timeout(900)
        back = page.evaluate("(() => { const a = document.querySelector('[data-child]:not([hidden]) .sch-l [data-anchor]').getBoundingClientRect(); return { top: a.top, bottom: a.bottom, h: innerHeight, pill: document.querySelector('[data-child]:not([hidden]) .sch-today').hidden }; })()")
        check(back['top'] > 0 and back['bottom'] < back['h'] and back['pill'], tag + ' the pill brings today back and hides (%s)' % back)
        page.screenshot(path='/home/claude/audit/r5-shots/g/test-list-%d-%s.png' % (w, theme))
        # a game row opens the game
        href = page.evaluate("document.querySelector('[data-child]:not([hidden]) .sch-l [data-anchor]').getAttribute('href')")
        page.click('[data-child]:not([hidden]) .sch-l [data-anchor]')
        settle(page)
        check(state(page)['hash'] == href, tag + ' a row opens its game (%s)' % href)
        page.go_back(); settle(page); page.wait_for_timeout(300)
        # calendar
        page.click('[data-child]:not([hidden]) .sch-sw-i[data-view="calendar"]')
        page.wait_for_timeout(300)
        c = page.evaluate("""(() => { const q = (s) => [...document.querySelectorAll('[data-child]:not([hidden]) ' + s)];
          const tiles = q('.cl-d--home, .cl-d--away'); const clip = (e) => e.scrollWidth > e.clientWidth + 1;
          const inner = tiles.flatMap(t => [...t.querySelectorAll('.cl-r, .cl-tm')]).filter(e => { const r = e.getBoundingClientRect(), p = e.closest('.cl-d').getBoundingClientRect(); return r.left < p.left - 0.5 || r.right > p.right + 0.5 || clip(e); });
          return { month: q('.cl-m-s')[0].selectedOptions[0].textContent, head: q('.cl-wd').map(e => e.textContent).join(' '), tiles: tiles.length, home: q('.cl-d--home').length, away: q('.cl-d--away').length,
            pills: q('.cl-r').length, clipped: inner.length, today: q('.cl-d.is-today').length, legend: q('.cl-k').map(e => e.textContent.trim()), prevOff: q('.cl-arr')[0].disabled,
            homeBg: q('.cl-d--home')[0] ? getComputedStyle(q('.cl-d--home')[0]).backgroundColor : null, awayBg: q('.cl-d--away')[0] ? getComputedStyle(q('.cl-d--away')[0]).backgroundColor : null,
            over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
        check(c['head'] == 'Sun Mon Tue Wed Thu Fri Sat' and c['tiles'] >= 5 and c['home'] and c['away'] and c['pills'] >= 2, tag + ' calendar: week header, home and away tiles, result pills (%s)' % c)
        check(c['clipped'] == 0 and c['over'] <= 0, tag + ' calendar tiles fit with nothing clipped (%s)' % c)
        check(c['legend'] == ['Home', 'Away'] and c['homeBg'] != c['awayBg'], tag + ' Home / Away legend; the tiles differ (%s)' % c)
        page.screenshot(path='/home/claude/audit/r5-shots/g/test-cal-%d-%s.png' % (w, theme))
        # player Games tab (round 6: Sofascore's log with a stat pill row; round 10: the compact game row with the stat at the right)
        page.goto(BASE + '#player/nba/3945274/games')
        settle(page)
        g = page.evaluate("""(() => { const q = (s) => [...document.querySelectorAll('[data-child]:not([hidden]) ' + s)];
          const rows = q('.pgl .gr'); const card = q('.pgl')[0].getBoundingClientRect();
          return { rows: rows.length, compact: rows.every(r => r.classList.contains('gr--s')), vals: rows.filter(r => r.querySelector('.gr-x')).length,
            dated: rows.filter(r => /\\d+\\/\\d+\\/\\d+/.test(r.querySelector('.gr-t').textContent)).length, filled: rows.filter(e => [...e.querySelectorAll('.gr-v')].some(v => !/rgba\\(0, 0, 0, 0\\)|transparent/.test(getComputedStyle(v).backgroundColor))).length,
            cut: q('.pgl .gr-n').filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent),
            inside: rows.every(r => r.getBoundingClientRect().right <= card.right + 0.5 && r.scrollWidth <= r.clientWidth + 1), over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
        check(g['rows'] >= 5 and g['compact'] and g['vals'] == g['rows'] and g['dated'] == g['rows'] and g['filled'] == 0, tag + ' player Games: compact game rows, the date over Final, the stat at the right, no filled score (%s)' % g)
        check(not g['cut'] and g['inside'] and g['over'] <= 0, tag + ' player Games readable at this width (%s)' % g)
        errors_clear(log, tag)
        ctx.close()


def r5_standings(browser):
    """Round 5, stream M: Sofascore's standings board in three places (game page Standings tab after the main tabs, the
    Stats Short view, the team page): pills switch groups (NBA Conferences / Divisions / League, WNBA Conferences / League),
    the away row green and the home row blue on the game page, the team green on its page, followed teams green on Stats,
    Playoffs 1-6 and Play-In 7-10 brackets, Last updated, the Rules and legend card opens, rows open the team, text at
    least body size, dark mode contrast 4.5:1. Screenshots at 390 light and dark."""
    SB = """(() => { const root = document.querySelector('[data-child]:not([hidden]), main > section:not([hidden])'); const q = (s) => [...root.querySelectorAll(s)];
      const lum = (c) => { const m = c.match(/[\\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const bgOf = (e) => { while (e) { const b = getComputedStyle(e).backgroundColor; if (b && !/rgba\\(0, 0, 0, 0\\)|transparent/.test(b)) return b; e = e.parentElement; } return 'rgb(255, 255, 255)'; };
      const rows = q('.sb-r');
      return { pills: q('.sb-pill').map(b => b.textContent.trim() + (b.classList.contains('is-on') ? '*' : '')), titles: q('.sb-t').map(e => e.textContent.trim()),
        heads: q('.sb-sec:first-child .sb-h .sb-c').slice(0, 3).map(e => e.textContent.trim()), labels: q('.sb-h-l').map(e => e.textContent.trim()).filter(Boolean),
        brackets: q('.sb-sec[class*="z-"]').map(e => [e.className.replace('sb-sec ', ''), e.querySelectorAll('.sb-r').length]),
        away: q('.sb-r.is-away .sb-nm').map(e => e.textContent.trim()), home: q('.sb-r.is-home .sb-nm').map(e => e.textContent.trim()), mine: q('.sb-r.is-mine .sb-nm').map(e => e.textContent.trim()),
        awayBg: (q('.sb-r.is-away')[0] && getComputedStyle(q('.sb-r.is-away')[0]).backgroundColor) || null, homeBg: (q('.sb-r.is-home')[0] && getComputedStyle(q('.sb-r.is-home')[0]).backgroundColor) || null,
        first: rows[0] ? [...rows[0].querySelectorAll('.sb-rk, .sb-nm, .sb-c')].map(e => e.textContent.trim()) : [],
        font: rows[0] ? parseFloat(getComputedStyle(rows[0]).fontSize) : 0, body: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--t-body')) * 16,
        rowH: rows.length ? Math.min(...rows.map(r => r.getBoundingClientRect().height)) : 0, upd: q('.sb-upd').map(e => e.textContent.trim()), rules: q('.sb-rules').length,
        low: rows.concat(q('.sb-h')).flatMap(r => [...r.querySelectorAll('span')].filter(e => e.children.length === 0 && e.textContent.trim())).filter(e => ratio(getComputedStyle(e).color, bgOf(e)) < 4.5).map(e => e.textContent.trim()).slice(0, 4),
        cut: q('.sb-nm, .sb-rk').filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5).map(e => e.textContent), over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()"""
    for theme in ['light', 'dark']:
        tag = '[r5 standings 390 %s]' % theme
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme=theme)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify('%s'))" % theme)
        log = []
        page = new_page(ctx, log)
        # A. game page: the tab comes after the main tabs; the others stay
        page.goto(BASE + '#game/nba/401909952')
        settle(page)
        tabs = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .mh-tabs [role=tab]')].map(t => t.textContent.trim())")
        check(tabs and tabs[-2:] == ['Standings', 'Games'] and 'Lineup' in tabs and 'Details' in tabs, tag + ' game: Standings before Games (round 6 AC, Sofascore\'s order), Details and Lineup kept (%s)' % tabs)
        page.click('[data-child]:not([hidden]) .mh-tabs [role=tab]:has-text("Standings")')
        settle(page)
        page.wait_for_selector('[data-child]:not([hidden]) .sb-r')
        r = page.evaluate(SB)
        check(r['pills'] == ['Conferences*', 'Divisions', 'League'], tag + ' game: Conferences / Divisions / League, Conferences on (%s)' % r['pills'])
        check(r['titles'][:2] == ['Eastern Conference', 'Western Conference'], tag + ' game: one card per conference (%s)' % r['titles'])
        check(r['heads'] == ['W-L', 'PCT', 'STR'] and r['labels'][:2] == ['Playoffs', 'Play-In'], tag + ' game: W-L PCT STR, Playoffs then Play-In (%s %s)' % (r['heads'], r['labels']))
        check(r['brackets'][:2] == [['z-playoff', 6], ['z-play-in', 4]], tag + ' game: brackets cover 1-6 and 7-10 (%s)' % r['brackets'][:3])
        check(r['away'] == ['Lakers'] and r['home'] == ['Hawks'] and r['awayBg'] != r['homeBg'], tag + ' game: each team its own row tint (round 11) (%s)' % r)
        check(len(r['first']) == 5 and r['first'][0] == '1' and r['first'][3].startswith('.') and r['first'][4][0] in 'WL', tag + ' game: rank, name, W-L, PCT, STR (%s)' % r['first'])
        check(r['font'] >= r['body'] and r['rowH'] >= 40, tag + ' game: row text at least body size, rows 40 px or more as Sofascore (%s %s %s)' % (r['font'], r['body'], r['rowH']))
        check(r['upd'] and all(u.startswith('Last updated: ') for u in r['upd']) and r['rules'] == len(r['titles']), tag + ' game: Last updated and Rules and legend under each card (%s)' % r['upd'][:1])
        check(not r['low'] and not r['cut'] and r['over'] <= 0, tag + ' game: contrast 4.5:1, names whole, no overflow (%s)' % r)
        page.screenshot(path='/home/claude/audit/r5-shots/m/test-game-390-%s.png' % theme)
        # the legend opens and closes
        page.click('[data-child]:not([hidden]) .sb-rules-s >> nth=0')
        page.wait_for_timeout(250)
        lg = page.evaluate("(() => { const d = document.querySelector('[data-child]:not([hidden]) .sb-rules'); return { open: d.open, dots: [...d.querySelectorAll('.sb-lg li')].map(e => e.textContent.trim()), defs: [...d.querySelectorAll('dt')].map(e => e.textContent.trim()), sort: (d.querySelector('.sb-rules-p') || {}).textContent || '' }; })()")
        check(lg['open'] and lg['dots'] == ['Playoffs', 'Play-In'] and lg['defs'] == ['W-L', 'PCT', 'STR'] and 'win percentage' in lg['sort'], tag + ' game: Rules and legend opens with the dots, sorting and definitions (%s)' % lg)
        page.screenshot(path='/home/claude/audit/r5-shots/m/test-game-legend-390-%s.png' % theme, full_page=False)
        page.click('[data-child]:not([hidden]) .sb-rules-s >> nth=0')
        page.wait_for_timeout(150)
        check(not page.evaluate("document.querySelector('[data-child]:not([hidden]) .sb-rules').open"), tag + ' game: the legend closes again')
        # pills switch the groups
        page.click('[data-child]:not([hidden]) .sb-pill:has-text("Divisions")')
        page.wait_for_timeout(250)
        d = page.evaluate(SB)
        check(d['titles'] == ['Atlantic Division', 'Central Division', 'Southeast Division', 'Northwest Division', 'Pacific Division', 'Southwest Division'] and not d['brackets'], tag + ' game: Divisions shows the six divisions, no brackets (%s)' % d['titles'])
        check(d['away'] == ['Lakers'] and d['home'] == ['Hawks'], tag + ' game: the highlight holds in Divisions')
        page.screenshot(path='/home/claude/audit/r5-shots/m/test-game-div-390-%s.png' % theme)
        page.click('[data-child]:not([hidden]) .sb-pill:has-text("League")')
        page.wait_for_timeout(250)
        l = page.evaluate(SB)
        n = page.evaluate("document.querySelectorAll('[data-child]:not([hidden]) .sb-r').length")
        pcts = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .sb-r .sb-pct')].map(e => parseFloat(e.textContent))")
        check(l['titles'] == ['NBA'] and n == 30 and pcts == sorted(pcts, reverse=True) and not l['brackets'], tag + ' game: League is one table of 30 by win percentage (%s %d)' % (l['titles'], n))
        # a row opens its team
        to = page.evaluate("document.querySelector('[data-child]:not([hidden]) .sb-r .sb-tm a').getAttribute('href')")
        page.click('[data-child]:not([hidden]) .sb-r >> nth=0 >> .sb-rk')
        settle(page)
        check(state(page)['hash'] == to, tag + ' game: a row opens its team (%s)' % to)
        # C. team page: the team's row green, pills there too
        page.goto(BASE + '#team/nba/13/standings')
        settle(page)
        page.wait_for_selector('[data-child]:not([hidden]) .sb-r')
        t = page.evaluate(SB)
        check(t['pills'] == ['Conferences*', 'Divisions', 'League'] and t['mine'] == ['Lakers'] and not t['away'] and not t['home'], tag + ' team: board with pills, the team green (%s)' % t)
        check(not t['low'] and t['over'] <= 0, tag + ' team: contrast and fit (%s)' % t['low'])
        page.screenshot(path='/home/claude/audit/r5-shots/m/test-team-390-%s.png' % theme)
        page.goto(BASE + '#team/nba/13')
        settle(page)
        ex = page.evaluate("(() => { const r = [...document.querySelectorAll('[data-child]:not([hidden]) .sb-ex .sb-r')]; return { n: r.length, mine: r.filter(x => x.classList.contains('is-mine')).map(x => x.querySelector('.sb-nm').textContent.trim()) }; })()")
        check(ex['n'] == 5 and ex['mine'] == ['Lakers'], tag + ' team overview: five rows around the team, the team green (%s)' % ex)
        # B. Stats: the Short view is the board, followed teams green
        page.goto(BASE + '#league/nba/games')   # round 5 Z: the Stats tab's standings live on the league page
        settle(page)
        page.click('[data-child] .sh-tabs [role=tab]:has-text("Standings")')
        settle(page)
        page.wait_for_selector('[data-child] .sb-r')
        st = page.evaluate(SB)
        fol = page.evaluate("RV.standings('nba').then(s => s.groups.flatMap(g => g.rows).filter(r => r.team.followed).map(r => r.team.short))")
        check(st['pills'] == ['Conferences*', 'Divisions', 'League'] and sorted(st['mine']) == sorted(fol) and fol, tag + ' stats: board, followed teams green (%s vs %s)' % (st['mine'], fol))
        check(not st['low'] and st['over'] <= 0, tag + ' stats: contrast and fit (%s)' % st['low'])
        page.screenshot(path='/home/claude/audit/r5-shots/m/test-stats-390-%s.png' % theme)
        # WNBA: Conferences / League only, playoffs top 8 in the league table (stubbed from the NBA fixture as a WNBA answer)
        page.evaluate(WNBA_FINAL_JS)
        page.goto(BASE + '#league/wnba/games')
        settle(page)
        page.evaluate(WNBA_FINAL_JS)
        page.click('[data-child] .sh-tabs [role=tab]:has-text("Standings")')
        settle(page)
        page.wait_for_selector('[data-child] .sb-pill')
        w = page.evaluate(SB)
        check(w['pills'] == ['Conferences*', 'League'] and not w['brackets'], tag + ' WNBA: Conferences / League, no conference brackets (%s %s)' % (w['pills'], w['brackets']))
        page.click('[data-child] .sb-pill:has-text("League")')
        page.wait_for_timeout(250)
        w = page.evaluate(SB)
        check(w['brackets'][:1] == [['z-playoff', 8]] and w['labels'][:1] == ['Playoffs'], tag + ' WNBA League: top 8 under Playoffs (%s)' % w['brackets'])
        # college: conference only, no pills, the game page tab only when the teams' conference is held
        page.goto(BASE + '#league/ncaaw/standings')
        settle(page)
        page.wait_for_selector('[data-child] .sb-r')
        c = page.evaluate(SB)
        check(not c['pills'] and c['heads'] == ['CONF', 'W-L', 'STR'] and c['titles'], tag + ' college: conference cards, no pills, CONF W-L STR (%s)' % c)
        errors_clear(log, tag)
        ctx.close()
    # ?fx=real: a feed that does not answer never draws a board of nothing
    ctx = browser.new_context(viewport={'width': 390, 'height': 844})
    log = []
    page = new_page(ctx, log)
    page.goto(BASE.replace('fx=1', 'fx=real') + '#league/nba/standings')
    settle(page)
    page.wait_for_timeout(2500)
    r = page.evaluate("(() => ({ rows: document.querySelectorAll('[data-child] .sb-r').length, cards: document.querySelectorAll('[data-child] .sb-card').length, txt: document.querySelector('[data-child] .stack').innerText.slice(0, 200) }))()")
    check(r['rows'] > 0 or (r['cards'] == 0 and ('did not load' in r['txt'] or 'Loading' in r['txt'] or r['txt'].strip() != '')), '[r5 standings real] the board has rows or says why (%s)' % r)
    ctx.close()


# ---------- round 5, stream N: the Plays tab as Sofascore's play-by-play ----------
PBP_READ = r"""(() => {
  const d = document.querySelector('[data-child]:not([hidden])'); const pbp = d.querySelector('.pbp'); if (!pbp) return null;
  const rgb = (c) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const lum = (c) => { const v = rgb(c).map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const cs = (e) => getComputedStyle(e); const R = (e) => e.getBoundingClientRect();
  const ground = cs(document.body).backgroundColor;
  const bar = d.querySelector('.pbp-bar'), tabs = d.querySelector('.mh-tabs');
  const segs = [...d.querySelectorAll('.pbp-seg .seg-i')]; const on = segs.find((b) => b.getAttribute('aria-checked') === 'true');
  const track = d.querySelector('.pbp-seg');
  const rows = [...d.querySelectorAll('.pbp-list > .pl')].map((r) => { const k = r.querySelector('.pl-k'), l = r.querySelector('.pl-l'), c = r.querySelector('.pl-c'), x = r.querySelector('.pl-x'), t = r.querySelector('.pl-t'), sc = r.querySelector('.pl-s'), pt = r.querySelector('.pl-p');
    const f = r.querySelector('.pl-f'), b = r.querySelector('.pl-b img'), tm = r.querySelector('.pl-f--team img');
    return { id: r.dataset.id, end: r.classList.contains('is-end'), icon: !!l.querySelector('svg'), clock: c ? c.textContent.trim() : null, text: x.textContent.trim(), title: t ? t.textContent.trim() : null,
      score: sc ? sc.textContent.trim() : null, pts: pt ? pt.textContent.trim() : null, ptsAbove: pt && c ? R(pt).bottom <= R(c).top + 1 : null,
      outside: c ? R(c).right <= R(k).left : R(l).right <= R(k).left, cardBg: cs(k).backgroundColor, radius: parseFloat(cs(k).borderTopLeftRadius), top: Math.round(R(r).top), bottom: Math.round(R(r).bottom),
      face: !!(f && f.querySelector('.av')), ini: !!(f && f.querySelector('.face-ini')), badge: b ? b.getAttribute('src') : null, mark: tm ? tm.getAttribute('src') : null, faceRight: f ? R(f).right <= R(k).right && R(f).left > R(x).left : null,
      badgeLL: f && b ? R(b).left < R(f).left + R(f).width / 2 && R(b).top > R(f).top + R(f).height / 2 : null,
      fs: parseFloat(cs(x).fontSize), fw: +cs(x).fontWeight, tfs: t ? parseFloat(cs(t).fontSize) : null, tfw: t ? +cs(t).fontWeight : null, cfs: c ? parseFloat(cs(c).fontSize) : null,
      cRatio: c ? ratio(cs(c).color, ground) : null, xRatio: ratio(cs(x).color, cs(k).backgroundColor), sRatio: sc ? ratio(cs(sc).color, cs(k).backgroundColor) : null, kept: !!r.__kept }; });
  return { labels: segs.map((b) => b.textContent.trim()), on: on ? on.textContent.trim() : null, onBg: on ? cs(on).backgroundColor : null, onInk: on ? cs(on).color : null, onW: on ? +cs(on).fontWeight : 0,
    onRatio: on ? ratio(cs(on).color, cs(on).backgroundColor) : 0, offRatio: segs.filter((b) => b !== on).every((b) => ratio(cs(b).color, cs(track).backgroundColor) >= 4.5), segH: Math.round(R(track).height),
    barBg: cs(bar).backgroundColor, cardBg: cs(d.querySelector('.pl-k') || bar).backgroundColor, ground, underTabs: Math.abs(R(bar).top - R(tabs).bottom) <= 1, barFull: Math.round(R(bar).width) === innerWidth,
    rows, y: Math.round(scrollY), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
})()"""
PBP_FIX = """((id) => { const g = window.RVFIX.vm.game[id]; return g.plays.map((p) => ({ id: p.id, period: p.period, points: p.points, scoring: p.scoring, type: p.type, kind: p.kind, three: p.three, side: p.side, a: p.awayScore, h: p.homeScore, ids: p.playerIds, text: p.text })); })"""
PBP_ALL = """(async () => { const d = document.querySelector('[data-child]:not([hidden])'); const out = [];
  for (const b of [...d.querySelectorAll('.pbp-seg .seg-i')]) { b.click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    d.querySelectorAll('.pbp-list > .pl').forEach((r) => out.push({ p: b.textContent.trim(), id: r.dataset.id, t: r.querySelector('.pl-x').textContent.trim(), badge: (r.querySelector('.pl-b img, .pl-f--team img') || { getAttribute: () => '' }).getAttribute('src'), mark: !!r.querySelector('.pl-f--team .logo img') })); }
  return out; })()"""
PBP_INJECT = """(() => { const G = window.RVFIX.vm.game; const g = JSON.parse(JSON.stringify(G['nba/401910201'])); g.id = g.header.id = 'pbp1'; G['nba/pbp1'] = g; return g.plays.length; })()"""
PBP_ADD = """((n, period) => { const g = window.RVFIX.vm.game['nba/pbp1']; const last = g.plays[g.plays.length - 1]; const who = g.box.away.players[0].player;
  for (let i = 0; i < n; i++) { const pts = i === 0 ? 3 : 0; const a = last.awayScore + pts;
    g.plays.push({ id: 'pbp-new-' + period + '-' + i + '-' + g.plays.length, period, periodLabel: 'Q' + period, clock: '4:0' + i, text: i === 0 ? who.name.full + ' makes 25-foot three point jumper' : who.name.full + ' defensive rebound',
      scoring: i === 0, points: i === 0 ? 3 : null, homeScore: last.homeScore, awayScore: a, side: 'away', teamId: String(g.header.away.id), playerIds: [who.id], type: i === 0 ? 'Jump Shot' : 'Defensive Rebound', kind: i === 0 ? 'shot' : 'rebound', made: i === 0 ? true : null, three: i === 0 }); }
  return import(new URL('core/data.js', document.baseURI).href).then((m) => m.refresh()); })"""


def _pbp_title(p):
    t = p['type'] or ''
    if p['kind'] == 'freeThrow' or 'Free Throw' in t or p['points'] == 1:
        return 'Free throw made'
    if p['three'] or p['points'] == 3:
        return '3-pointer made'
    for k, v in [('dunk', 'Dunk made'), ('layup', 'Layup made'), ('finger roll', 'Layup made'), ('hook', 'Hook shot made'), ('tip', 'Tip shot made')]:
        if k in t.lower():
            return v
    return 'Jump shot made' if re.search(r'jump|fade|floating|bank|heave', t, re.I) else ('2-pointer made' if p['points'] == 2 else 'Basket made')


def r5_plays(browser):
    """Round 5, stream N: Plays copies Sofascore's play-by-play. A white strip under the tabs with a grey segmented control
    Q1 to Q4 (latest period by default, near-black selected capsule, white bold text); each play a white rounded card on
    the grey page with the clock outside on the left (a clock icon for a period end); a scoring play has a bold title from
    the real play type, the text, the running score "ABBR away - home" in grey and the points in bold above the clock;
    the player's face at the right with his team's logo at its lower left; newest first; a live refresh prepends new plays
    without moving what the person reads; dark mode keeps 4.5:1. ?fx=1 and ?fx=real."""
    shots = '/home/claude/audit/r5-shots/n'
    os.makedirs(shots, exist_ok=True)
    for theme in ['light', 'dark']:
        t = '[r5 plays %s]' % theme
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#game/nba/401909952/plays'); settle(page)
        page.wait_for_selector('[data-child]:not([hidden]) .pbp-list .pl', timeout=5000)
        A = page.evaluate(PBP_READ)
        fx = {p['id']: p for p in page.evaluate(PBP_FIX + "('nba/401909952')")}
        check(A['labels'] == ['Q1', 'Q2', 'Q3', 'Q4'] and A['on'] == 'Q4', t + ' the period control is Q1 to Q4, the latest picked (%s, %s)' % (A['labels'], A['on']))
        check(A['underTabs'] and A['barFull'] and A['barBg'] == A['cardBg'] and A['barBg'] != A['ground'], t + ' a full-width strip in the card colour right under the tabs, on the grey page (%s %s %s)' % (A['barBg'], A['cardBg'], A['ground']))
        dark_on = _lum_css(A['onBg']) < 0.25
        check((dark_on if theme == 'light' else True) and A['onW'] >= 700 and A['onRatio'] >= 4.5 and A['offRatio'] and A['segH'] >= 36, t + ' selected period: solid capsule, bold, 4.5:1; the others 4.5:1 on the track (%s on %s, %.1f)' % (A['onInk'], A['onBg'], A['onRatio']))
        R = A['rows']
        check(len(R) == sum(1 for p in fx.values() if p['period'] == 4), t + ' Q4 lists every Q4 play (%d)' % len(R))
        order = [r['id'] for r in R]; q4 = [p['id'] for p in fx.values() if p['period'] == 4][::-1]
        check(order == q4, t + ' newest first')
        check(all(r['cardBg'] == A['cardBg'] and r['radius'] >= 8 and r['outside'] for r in R), t + ' each play its own rounded card, the clock outside it on the left')
        gaps = [R[i + 1]['top'] - R[i]['bottom'] for i in range(len(R) - 1)]
        check(gaps and min(gaps) >= 6, t + ' gaps between the cards (min %s)' % (min(gaps) if gaps else None))
        ends = [r for r in R if r['end']]
        check(ends and all(r['icon'] and not r['clock'] for r in ends) and any(r['text'] == 'End of the 4th Quarter' for r in ends), t + ' a period end shows the clock icon, no time (%s)' % [r['text'] for r in ends])
        sc = [r for r in R if r['title']]
        ok_sc = [r for r in sc if fx[r['id']]['scoring'] and r['title'] == _pbp_title(fx[r['id']]) and r['pts'] == str(fx[r['id']]['points']) and r['ptsAbove']
                 and r['score'] == '%s %d - %d' % ({'away': 'LAL', 'home': 'ATL'}[fx[r['id']]['side']], fx[r['id']]['a'], fx[r['id']]['h'])]
        check(sc and len(ok_sc) == len(sc) == sum(1 for p in fx.values() if p['period'] == 4 and p['scoring']), t + ' scoring plays: title from the play type, points above the clock, "ABBR away - home" (%d of %d) %s' % (len(ok_sc), len(sc), [r for r in sc if r not in ok_sc][:2]))
        check({'Free throw made', '3-pointer made'} <= {r['title'] for r in sc}, t + ' the titles seen in Q4 (%s)' % sorted({r['title'] for r in sc}))
        check(all(not fx[r['id']]['scoring'] for r in R if not r['title']), t + ' only scoring plays carry a title')
        check(all(r['fs'] >= 14 and r['fw'] < 600 and r['cfs'] >= 14 for r in R if not r['end']) and all(r['tfs'] >= 18 and r['tfw'] >= 700 for r in sc), t + ' text as big as Sofascore: plays 14+ regular, titles 18+ bold, clock 14+')
        withp = [r for r in R if fx[r['id']]['ids']]
        check(withp and all(r['face'] and r['ini'] and r['faceRight'] and r['badge'] and r['badgeLL'] for r in withp), t + ' a play with a player: face at the right (initials beneath), team logo badge at its lower left (%d)' % len(withp))
        named = [r for r in R if re.match(r'^(Hawks|Lakers) ', r['text'])]
        check(all(not r['face'] and not r['mark'] for r in named), t + ' a team play that names its team has no picture (%s)' % [r['text'] for r in named][:3])
        dk = next((r for r in withp if fx[r['id']]['ids'][0] == '3945274' and 'blocks' not in r['text']), None)
        check(dk is None or '/lal.png' in dk['badge'], t + ' Doncic carries the Lakers badge')
        check(all(r['cRatio'] >= 4.5 and r['xRatio'] >= 4.5 and (r['sRatio'] is None or r['sRatio'] >= 4.5) for r in R), t + ' contrast 4.5:1: clock on the page, text and score on the card')
        check(A['overflow'] <= 0, t + ' no sideways overflow')
        tr = page.evaluate(TEXT_RULES)
        check(not tr['small'] and not tr['dash'] and not tr['betting'], t + ' text rules (%s)' % tr)
        page.screenshot(path='%s/plays-390-%s.png' % (shots, theme))
        page.evaluate('scrollTo(0, 900)'); page.wait_for_timeout(100)
        page.screenshot(path='%s/plays-390-%s-scrolled.png' % (shots, theme))
        # another period
        page.click('[data-child]:not([hidden]) .pbp-seg .seg-i:has-text("Q2")'); page.wait_for_timeout(150)
        B = page.evaluate(PBP_READ)
        check(B['on'] == 'Q2' and B['rows'] and all(fx[r['id']]['period'] == 2 for r in B['rows']) and len(B['rows']) == sum(1 for p in fx.values() if p['period'] == 2), t + ' Q2 shows only Q2 plays')
        sc2 = {r['title'] for r in B['rows'] if r['title']} | {r['title'] for r in sc}
        check(len(sc2 & {'Layup made', 'Dunk made', 'Jump shot made'}) >= 2, t + ' layups, dunks and jump shots named (%s)' % sorted(sc2))
        errors_clear(log, t)

        # live: opens on the current period; new plays arrive at the top without moving the card being read
        page.evaluate(PBP_INJECT)
        go(page, '#game/nba/pbp1/plays')
        page.wait_for_selector('[data-child]:not([hidden]) .pbp-list .pl', timeout=5000)
        L = page.evaluate(PBP_READ)
        check(L['on'] == 'Q3' and L['labels'][-1] == 'Q3', t + ' live: opens on the current period (%s of %s)' % (L['on'], L['labels']))
        page.evaluate("""(() => { const d = document.querySelector('[data-child]:not([hidden])'); const rows = d.querySelectorAll('.pbp-list > .pl'); rows.forEach((r) => { r.__kept = 1; });
          const r = rows[6]; scrollTo(0, r.getBoundingClientRect().top + scrollY - 300); })()""")
        page.wait_for_timeout(150)
        before = page.evaluate("(() => { const r = document.querySelectorAll('[data-child]:not([hidden]) .pbp-list > .pl'); const a = [...r].find((x) => x.getBoundingClientRect().top >= 250); return { id: a.dataset.id, top: Math.round(a.getBoundingClientRect().top), y: Math.round(scrollY) }; })()")
        page.evaluate(PBP_ADD + '(2, 3)')
        page.wait_for_function("document.querySelectorAll('[data-child]:not([hidden]) .pbp-list > .pl.is-new').length === 2", timeout=5000)
        after = page.evaluate("((id) => { const a = document.querySelector('[data-child]:not([hidden]) .pbp-list > .pl[data-id=\"' + id + '\"]'); return { top: Math.round(a.getBoundingClientRect().top), y: Math.round(scrollY) }; })", before['id'])
        L2 = page.evaluate(PBP_READ)
        check(abs(after['top'] - before['top']) <= 1 and after['y'] > before['y'], t + ' live: the card being read stays put while plays are added above (%s to %s)' % (before, after))
        check([r['id'] for r in L2['rows']][:2] == [r for r in page.evaluate("(() => window.RVFIX.vm.game['nba/pbp1'].plays.slice(-2).map((p) => p.id).reverse())()")] and L2['rows'][1]['title'] == '3-pointer made' and L2['rows'][1]['pts'] == '3',
              t + ' live: the new plays lead the list, newest first, the three scored (%s)' % [(r['id'], r['title']) for r in L2['rows'][:2]])
        check(all(r['kept'] for r in L2['rows'][2:]), t + ' live: the cards already drawn are the same elements (no flicker)')
        page.screenshot(path='%s/plays-390-%s-live.png' % (shots, theme))
        page.evaluate(PBP_ADD + '(1, 4)')
        page.wait_for_function("(() => { const b = document.querySelector('[data-child]:not([hidden]) .pbp-seg [aria-checked=true]'); return b && b.textContent.trim() === 'Q4'; })()", timeout=5000)
        check(True, t + ' live: a new period is followed when none was picked')
        page.click('[data-child]:not([hidden]) .pbp-seg .seg-i:has-text("Q2")'); page.wait_for_timeout(100)
        page.evaluate(PBP_ADD + '(1, 4)'); page.wait_for_timeout(400)
        check(page.evaluate(PBP_READ)['on'] == 'Q2', t + ' live: a picked period stays picked on a refresh')
        errors_clear(log, t + ' live')

        # ?fx=real: the live capture
        page.goto(BASE.replace('fx=1', 'fx=real') + '#game/nba/401909453/plays'); settle(page)
        page.wait_for_selector('[data-child]:not([hidden]) .pbp-seg', timeout=8000)
        X = page.evaluate(PBP_READ)
        none = page.evaluate("(document.querySelector('[data-child]:not([hidden]) .pbp-none') || {}).textContent || null")
        # round 10: it opens on the latest period that HAS plays (the capture kept 11 Q1 plays), never on an empty one
        check(X['labels'] == ['Q1', 'Q2', 'Q3', 'Q4'] and X['on'] == 'Q1' and X['rows'], t + ' fx=real: every period played (live in Q4) is offered, the latest with plays (Q1) picked (%s, %s)' % (X['labels'], X['on']))
        page.click('[data-child]:not([hidden]) .pbp-seg .seg-i:has-text("Q4")'); page.wait_for_timeout(150)
        none = page.evaluate("""(() => { const e = document.querySelector('[data-child]:not([hidden]) .pbp-none'); if (!e) return null; const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect();
          return { text: e.textContent, mid: Math.abs((r.left + r.right) / 2 - (p.left + p.right) / 2) }; })()""")
        check(none and none['text'] == 'No plays in Q4 yet' and none['mid'] <= 1, t + ' fx=real: a period whose plays are not in yet says so, centred (%s)' % none)
        page.click('[data-child]:not([hidden]) .pbp-seg .seg-i:has-text("Q1")'); page.wait_for_timeout(150)
        X = page.evaluate(PBP_READ)
        check(X['on'] == 'Q1' and X['rows'] and all(r['outside'] for r in X['rows']), t + ' fx=real: Q1 plays drawn (%d)' % len(X['rows']))
        check(all(re.match(r'^[A-Z]{2,4} \d+ - \d+$', r['score'] or '') and r['pts'] in ('1', '2', '3') for r in X['rows'] if r['title']), t + ' fx=real: scoring plays with score line and points %s' % [(r['title'], r['score']) for r in X['rows'] if r['title']])
        tr = page.evaluate(TEXT_RULES)
        check(not tr['small'] and not tr['dash'] and not tr['betting'] and X['overflow'] <= 0, t + ' fx=real: text rules (%s)' % tr)
        page.screenshot(path='%s/plays-390-%s-real.png' % (shots, theme))
        miss = page.evaluate("(window.RVREAL && RVREAL.misses || []).filter((u) => /summary\\?event=401909453/.test(u)).length")
        check(miss == 0, t + ' fx=real: the game summary came from the capture')
        errors_clear([x for x in log if 'status of 404' not in x], t + ' real')   # feeds not in the capture (scoreboards of other days) answer 404
        ctx.close()


# ---------- round 5, stream O: Sofascore's player and team pages ----------
def r5_player_team(browser):
    """Round 5, stream O: the dark slate header (back, compare for players, bell, follow star; the uncircled photo or the
    logo, the name, the team or the scope line; the tabs on the same paint), the dropdown chips, the player's Season
    (Average RIVL Rating from the game log's box scores, four stat boxes with league ranks, Season Shotmap, stat groups),
    Games (stat pills, compact rows, a value box per game), Career with its legend, Media, Info; the team's Details (game
    card with no odds, Recent form, videos, Info), Standings (the board), Roster views, Top players, Statistics with rank
    badges, Media. Light and dark, 390 and 360, no overflow, no betting words; ?fx=real fails softly."""
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme=theme)
        log = []
        page = new_page(ctx, log)
        where = '[r5 o %s]' % theme
        page.goto(BASE + '#today'); settle(page)
        go(page, '#player/nba/3945274'); page.wait_for_selector('[data-child] .sh .sh-name')
        h = page.evaluate("""(() => { const c = document.querySelector('[data-child]:not([hidden])'), sh = c.querySelector('.sh'), r = (e) => e.getBoundingClientRect();
          const ph = sh.querySelector('.sh-ph');
          return { name: sh.querySelector('.sh-name').textContent.trim(), team: (sh.querySelector('.sh-sub') || {}).textContent, bg: getComputedStyle(sh).backgroundColor,
            tabs: [...sh.querySelectorAll('[role=tab]')].map((t) => t.textContent.trim()), sel: (sh.querySelector('[role=tab][aria-selected=true]') || {}).textContent,
            star: !!sh.querySelector('.sh-star[aria-pressed]'), bell: !!sh.querySelector('[aria-label=Notifications]'), cmp: (sh.querySelector('[aria-label=Compare]') || {}).getAttribute && sh.querySelector('[aria-label=Compare]').getAttribute('href'),
            phH: ph ? r(ph).height : 0, phRound: ph ? getComputedStyle(ph).borderRadius : null, followers: /followers/i.test(sh.textContent), fb: !!sh.querySelector('.fb'),
            chips: [...c.querySelectorAll('.fch')].map((x) => x.querySelector('.fch-t').textContent.trim()), selects: c.querySelectorAll('.fch select').length,
            over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
        check(h['name'] == 'Luka Doncic' and (h['team'] or '').startswith('Lakers'), where + ' player header: name, and the team first on the line under it (round 10, Player Option A) (%s)' % h)
        check(h['tabs'] == ['Season', 'Games', 'Career', 'News', 'Info'] and h['sel'].strip() == 'Season', where + ' player tabs Season, Games, Career, News, Info (round 6 AD: News, not Media) (%s)' % h['tabs'])
        check(h['star'] and not h['bell'] and h['cmp'] == '#compare/3945274' and not h['fb'] and not h['followers'], where + ' star and compare, no bell until alerts exist (round 6 AD); no Follow pill, no followers (%s)' % h)
        check(h['phH'] == 64 and h['phRound'] not in ('0px', None), where + ' the photo is a small 64 px circle (round 10, Player Option A) (%s, %s)' % (h['phH'], h['phRound']))
        check(page.evaluate("document.querySelector('[data-child] .sh').classList.contains('sh--tc')"), where + ' header paints the team colour, not the slate (round 5 V, Ray; contrast in r5_v) (%s)' % h['bg'])
        check(h['chips'][:3] == ['NBA', '2026/2027', 'All'] and h['selects'] >= 3, where + ' chips NBA, 2026/2027, All, each a real select (%s)' % h['chips'])
        check(h['over'] <= 0, where + ' player page has no sideways overflow')
        s = page.evaluate("""(() => { const c = document.querySelector('[data-child]:not([hidden])'); const rt = c.querySelector('.rtc');
          return { title: rt && rt.querySelector('.rtc-t').textContent, avg: rt && rt.querySelector('.rtc-v').textContent.trim(), boxes: rt ? rt.querySelectorAll('.rtc-b').length : 0,
            logos: rt ? rt.querySelectorAll('.rtc-c').length : 0, legend: rt ? rt.querySelectorAll('.rtc-leg i').length : 0, note: !!(rt && rt.querySelector('.rtc-n')),
            sbx: [...c.querySelectorAll('.sbx-i')].map((i) => i.querySelector('dt').textContent + ' ' + i.querySelector('b').textContent + ' ' + ((i.querySelector('dd span') || {}).textContent || '')),
            shot: [...c.querySelectorAll('.clp-t')].map((x) => x.textContent), groups: [...c.querySelectorAll('.rwc-t')].map((x) => x.textContent),
            played: [...c.querySelectorAll('.rwc-r')].filter((r) => r.querySelector('dt').textContent === 'Total played').map((r) => r.querySelector('dd').textContent)[0] }; })()""")
        check(s['title'] == 'Average RIVL Rating' and re.match(r'^\d+\.\d\d$', s['avg'] or '') and s['boxes'] == 5 and s['logos'] == 5 and s['legend'] == 6 and s['note'], where + ' Average RIVL Rating: 2 decimals, 5 games, the legend, the note (%s)' % s)
        check(s['sbx'][:4] == ['POINTS 36.3 #4', 'REBOUNDS 6.6 #10', 'ASSISTS 7.9 #17', 'STEALS 2 '] or [x.upper() for x in s['sbx'][:4]] == ['POINTS 36.3 #4', 'REBOUNDS 6.6 #10', 'ASSISTS 7.9 #17', 'STEALS 2 '],
              where + ' stat boxes with real league ranks, none for steals (ESPN sends no steals rank) (%s)' % s['sbx'])
        check('Season Shotmap' in s['shot'] and 'Games' in s['groups'] and s['played'] == '20', where + ' Season Shotmap and stat groups (%s)' % s)
        # the average is the mean of the box score game ratings (models/game.js gameRating) over the log
        avg = page.evaluate("""(async () => { const p = await RV.player('nba', '3945274'); const { gameRating } = await import('./models/game.js');
          const v = p.gameLog.rows.filter((r) => r.stats).map((r) => gameRating(r.stats)).filter((x) => x != null); return (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2); })()""")
        check(avg == s['avg'], where + ' the average is the log\'s mean game rating (%s vs %s)' % (avg, s['avg']))
        # Home / Away filters the season from the log
        page.select_option('[data-child]:not([hidden]) .fch select[aria-label=Games]', 'away'); page.wait_for_timeout(300)
        a = page.evaluate("(() => { const c = document.querySelector('[data-child]:not([hidden])'); return { t: c.querySelector('.fch:nth-child(3) .fch-t').textContent, ranks: c.querySelectorAll('.sbx-i dd span').length, played: [...c.querySelectorAll('.rwc-r')].filter((r) => r.querySelector('dt').textContent === 'Total played').map((r) => r.querySelector('dd').textContent)[0] }; })()")
        check(a['t'] == 'Away' and a['ranks'] == 0 and a['played'] and int(a['played']) < 20, where + ' Away: away games only, no league ranks (%s)' % a)
        page.select_option('[data-child]:not([hidden]) .fch select[aria-label=Games]', 'all'); page.wait_for_timeout(200)
        page.click('[data-child]:not([hidden]) .clp-h'); page.wait_for_selector('[data-child]:not([hidden]) .clp-b .shc', timeout=5000)
        check(page.locator('[data-child]:not([hidden]) .clp-b .spl-i').count() == 3, where + ' Season Shotmap opens with Made, Total, Missed and the court')
        # Games
        page.click('[data-child]:not([hidden]) .sh [role=tab]:has-text("Games")'); page.wait_for_timeout(500)
        g = page.evaluate("""(() => { const c = document.querySelector('[data-child]:not([hidden])');
          return { hash: location.hash, pills: [...c.querySelectorAll('.spl-i')].map((x) => x.textContent), rows: c.querySelectorAll('.pgl .gr').length, cmp: c.querySelectorAll('.pgl .gr--s').length,
            vals: c.querySelectorAll('.pgl .gr .gr-x .rbx').length, head: (c.querySelector('.pgl-h') || {}).textContent }; })()""")
        check(g['hash'].endswith('/games') and g['pills'][:4] == ['Rating', 'Points', 'Rebounds', 'Assists'] and g['rows'] >= 5 and g['vals'] == g['rows'] and 'NBA' in (g['head'] or ''), where + ' Games: pills, rows under the NBA header, a rating box per game (%s)' % g)
        page.click('[data-child]:not([hidden]) .spl-i:has-text("Points")'); page.wait_for_timeout(200)
        check(page.locator('[data-child]:not([hidden]) .pgl .gr .gr-x .vbx').count() == g['rows'], where + ' Points: a plain value per game')
        for tab, sel in [('Career', '#pf-legend'), ('Info', '.fg, .inf')]:
            page.click('[data-child]:not([hidden]) .sh [role=tab]:has-text("%s")' % tab); page.wait_for_timeout(400)
            check(page.locator('[data-child]:not([hidden]) ' + sel.split(',')[0]).count() >= 1 or page.locator('[data-child]:not([hidden]) ' + sel.split(',')[-1].strip()).count() >= 1, where + ' %s tab shows its content' % tab)
        page.click('[data-child]:not([hidden]) .sh [role=tab]:has-text("News")'); page.wait_for_timeout(400)
        check(page.locator('[data-child]:not([hidden]) .mdc, [data-child]:not([hidden]) .nwc').count() >= 1, where + ' News tab shows clips or news')
        # star follows instantly
        before = page.get_attribute('[data-child]:not([hidden]) .sh-star', 'aria-pressed')
        page.click('[data-child]:not([hidden]) .sh-star'); page.wait_for_timeout(150)
        check(page.get_attribute('[data-child]:not([hidden]) .sh-star', 'aria-pressed') != before, where + ' the star toggles follow')
        page.click('[data-child]:not([hidden]) .sh-star'); page.wait_for_timeout(100)

        # ---- team
        go(page, '#team/nba/13'); page.wait_for_selector('[data-child]:not([hidden]) .sh--team .sh-name')
        t = page.evaluate("""(() => { const c = document.querySelector('[data-child]:not([hidden])'), sh = c.querySelector('.sh');
          return { name: sh.querySelector('.sh-name').textContent, scope: sh.querySelector('.sh-sub').textContent.trim(), flag: !!sh.querySelector('.sh-flag'),
            tabs: [...sh.querySelectorAll('[role=tab]')].map((x) => x.textContent.trim()), star: !!sh.querySelector('.sh-star'),
            game: !!c.querySelector('.bg'), gh: (c.querySelector('.bg-h') || {}).textContent, form: c.querySelectorAll('.rf-c').length, formT: (c.querySelector('.rf-t') || {}).textContent,
            dots: c.querySelectorAll('.rf-dot').length, ex: c.querySelectorAll('.ex-v').length, more: (c.querySelector('.ex-more') || {}).textContent,
            bet: /odds|gambl|1-800|spread|moneyline/i.test(c.textContent), over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
        check(t['name'] == 'Los Angeles Lakers' and t['scope'] == 'NBA \u00b7 Western Conference' and t['star'], where + ' team header: name, "NBA \u00b7 Western Conference", star (round 10, Team mockup) (%s)' % t)
        check(t['tabs'] == ['Details', 'Games', 'Standings', 'Roster', 'Top players', 'Stats', 'News'], where + ' team tabs (%s)' % t['tabs'])
        check(t['game'] and re.sub(r'^NBA', '', (t['gh'] or '').strip()) in ('Live now', 'Next game') and t['formT'] == 'Recent form' and 1 <= t['form'] <= 5 and t['dots'] == 0, where + ' Details: the live or next game card first (round 11), Recent form with no stray carousel dot (round 10) (%s)' % t)
        check(t['ex'] == 2 and (t['more'] or '').startswith('+'), where + ' Details: two real team clips and a +N tile (%s)' % t)
        check(not t['bet'] and t['over'] <= 0, where + ' no betting words, no overflow')
        for tab, sel in [('Standings', '.sb-card'), ('Roster', '.rr'), ('Top players', '.see'), ('Stats', '.rkb'), ('News', '.mdc')]:
            page.click('[data-child]:not([hidden]) .sh [role=tab]:has-text("%s")' % tab); page.wait_for_timeout(500)
            check(page.locator('[data-child]:not([hidden]) ' + sel).count() >= 1, where + ' team %s tab shows %s' % (tab, sel))
        page.click('[data-child]:not([hidden]) .sh [role=tab]:has-text("Roster")'); page.wait_for_timeout(300)
        page.click('[data-child]:not([hidden]) .spl-i:has-text("Age")'); page.wait_for_timeout(200)
        check(re.match(r'^Average age\s*[\d.]+ yrs$', page.inner_text('[data-child]:not([hidden]) .rr-avg').replace('\n', ' ').strip()) is not None, where + ' Roster Age: average age card')
        k = page.evaluate("(() => [...document.querySelectorAll('[data-child]:not([hidden]) .rkb')].map((b) => [+b.textContent, b.className]))()")
        page.click('[data-child]:not([hidden]) .sh [role=tab]:has-text("Stats")'); page.wait_for_timeout(300)
        k = page.evaluate("(() => [...document.querySelectorAll('[data-child]:not([hidden]) .rkb')].map((b) => [+b.textContent, b.className]))()")
        check(k and all(('top' in c) == (n <= 10) for n, c in k) and all(('low' in c) == (n > 20) for n, c in k), where + ' rank badges: green top 10, red past 20 (%s)' % k[:5])
        errors_clear(log, where)
        ctx.close()
    # 360 wide: nothing runs off the side
    ctx = browser.new_context(viewport={'width': 360, 'height': 780}); log = []; page = new_page(ctx, log)
    page.goto(BASE + '#today'); settle(page)
    for h in ['#player/nba/3945274', '#player/nba/3945274/games', '#player/nba/3945274/career', '#team/nba/13', '#team/nba/13/statistics', '#team/nba/13/top']:
        go(page, h); page.wait_for_timeout(500)
        check(page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 0, '[r5 o 360] no overflow on ' + h)
    errors_clear(log, '[r5 o 360]')
    ctx.close()
    # ?fx=real: the shell has no ESPN, so the page says it could not load (no crash, no blank)
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}); page = ctx.new_page()
    page.route(lambda u: not u.startswith('http://127.0.0.1:%d/' % PORT), lambda r: r.abort())
    for h in ['#player/nba/3945274', '#team/nba/13']:
        page.goto(BASE.replace('fx=1', 'fx=real') + h); page.wait_for_timeout(4000)
        txt = page.evaluate("(() => { const c = document.querySelector('[data-child]:not([hidden])'); return c ? c.innerText : ''; })()")
        check(page.locator('[data-child]:not([hidden]) .sh').count() == 1 and len(txt.strip()) > 0, '[r5 o real] %s draws the header and a message or the page (%r)' % (h, txt[:80]))
    ctx.close()




def r5_compare(browser):
    """Round 5, stream Q: Sofascore's player compare (#compare/<lk>/<id>[/<id2>]). Route loads with the slate header and
    the empty Player 2 slot; the "Search player" sheet (Suggested from the league list, typing filters) picks player 2;
    the better figure gets the blue box (higher wins, turnovers and personal fouls lower); the season dropdown switches a
    side's numbers; the left name field replaces player 1; the shot map shows with shot data and its Made / Total /
    Missed control filters; WNBA and college pairs; text at least Sofascore's size; dark mode 4.5:1; ?fx=real renders
    from data/leaders.json. Screenshots at 390 light and dark."""
    shots = '/home/claude/audit/r5-shots/q/'
    os.makedirs(shots, exist_ok=True)
    INFO = """(() => { const root = document.querySelector('[data-child]:not([hidden]) .pcx, .pcx'); if (!root) return null; const q = (s) => [...root.querySelectorAll(s)];
      const lum = (c) => { const m = c.match(/[\\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const bgOf = (e) => { if (e.closest('.pcx-h') && !e.closest('.pcx-fld:not(.is-off):not(.is-empty)')) return 'rgb(41, 51, 60)'; while (e) { const b = getComputedStyle(e).backgroundColor; if (b && !/rgba\\(0, 0, 0, 0\\)|transparent/.test(b) && !/, 0\\.[0-9]+\\)$/.test(b)) return b; e = e.parentElement; } return 'rgb(255, 255, 255)'; };
      const rows = {}; q('.pcx-r').forEach((r) => { const v = [...r.children]; rows[r.dataset.row] = { l: v[0].textContent.trim(), r: v[2].textContent.trim(), best: v[0].classList.contains('is-best') ? 'l' : v[2].classList.contains('is-best') ? 'r' : null }; });
      return { hash: location.hash, names: q('.pcx-name .pcx-fld-t').map((e) => e.textContent.trim()), add: q('[data-add]').length, seasons: q('.pcx-season').map((s) => s.options[s.selectedIndex].text),
        cards: q('[data-card]').map((c) => c.dataset.card), titles: q('h2.pcx-ct').map((e) => e.textContent.trim()), rows, heat: q('.shm-heat circle').length,
        bestBg: q('.pcx-v.is-best')[0] ? getComputedStyle(q('.pcx-v.is-best')[0]).backgroundColor : null,
        labelPx: q('.pcx-l')[0] ? parseFloat(getComputedStyle(q('.pcx-l')[0]).fontSize) : 0, valPx: q('.pcx-v')[0] ? parseFloat(getComputedStyle(q('.pcx-v')[0]).fontSize) : 0,
        low: q('.pcx-v, .pcx-l, .pcx-tn, .pcx-ct, .pcx-fld-t, .pcx-season, .pcx-add span, .pcx-rt').filter((e) => e.textContent.trim() && ratio(getComputedStyle(e).color, bgOf(e)) < 4.5).map((e) => e.textContent.trim() + ' ' + ratio(getComputedStyle(e).color, bgOf(e)).toFixed(2)).slice(0, 5),
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()"""
    num = lambda t: float(re.match(r'[-+]?[\d.]+', t).group(0)) if re.match(r'[-+]?[\d.]+', t) else None

    def best_ok(info, tag):
        for k, r in info['rows'].items():
            a, b = num(r['l']), num(r['r'])
            if k in ('age', 'height', 'rating') or a is None or b is None:
                continue
            lower = k in ('to', 'pf')
            want = None if a == b else (('l' if a < b else 'r') if lower else ('l' if a > b else 'r'))
            check(r['best'] == want, '%s row %s: %s vs %s highlights %s, wants %s' % (tag, k, r['l'], r['r'], r['best'], want))

    def wait_rows(page):
        page.wait_for_function("document.querySelector('.pcx [data-card=games]')", timeout=15000)
        page.wait_for_timeout(250)

    for theme in ['light', 'dark']:
        tag = '[r5 compare 390 %s]' % theme
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme=theme)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify('%s'))" % theme)
        log = []
        page = new_page(ctx, log)
        # 1. one player: the empty Player 2 slot, no Add player yet
        page.goto(BASE + '#compare/nba/3945274')
        settle(page); wait_rows(page)
        i = page.evaluate(INFO)
        check(i and i['names'] == ['Luka Doncic', 'Player 2'], '%s names %s' % (tag, i and i['names']))
        check(i['add'] == 0, '%s no Add player before player 2' % tag)
        check(i['seasons'] and i['seasons'][0] == '26/27', '%s season field 26/27: %s' % (tag, i['seasons']))
        check(state(page)['page'] == 'compare', '%s route is compare' % tag)
        if theme == 'light':
            page.screenshot(path=shots + 'one-player-%s.png' % theme)
        # 2. the sheet: Suggested, then typing, then a pick fills player 2
        page.click('[data-pick="1"]')
        page.wait_for_selector('.ov--cmp [data-group="suggested"] .pcx-sp', timeout=8000)
        page.wait_for_timeout(300)
        sug = page.evaluate("[...document.querySelectorAll('.ov--cmp [data-group=suggested] .pcx-sp-n')].map(e => e.textContent)")
        check(len(sug) >= 8 and 'Luka Doncic' not in sug, '%s Suggested lists the league stars without player 1: %s' % (tag, sug[:4]))
        check(page.evaluate("document.querySelectorAll('.ov--cmp [data-group=suggested] .pcx-sp-s .logo').length") >= 8, '%s Suggested rows carry the team logo' % tag)
        page.screenshot(path=shots + 'sheet-%s.png' % theme)
        page.fill('.pcx-sin', 'brun')
        page.wait_for_selector('.ov--cmp .pcx-sp[data-pid="3934672"]', timeout=5000)
        page.click('.ov--cmp .pcx-sp[data-pid="3934672"]')
        page.wait_for_function("location.hash === '#compare/nba/3945274/3934672'", timeout=5000)
        wait_rows(page)
        page.wait_for_timeout(400)
        i = page.evaluate(INFO)
        check(i['names'] == ['Luka Doncic', 'Jalen Brunson'], '%s player 2 picked: %s' % (tag, i['names']))
        check(i['add'] == 1, '%s Add player shows once player 2 is chosen' % tag)
        check(page.evaluate("document.querySelectorAll('.ov--cmp').length") == 0, '%s the sheet closes on a pick' % tag)
        check(i['titles'][:5] == ['Games', 'Points (per game)', 'Rebounds (per game)', 'Other (per game)', 'Extra'], '%s card titles %s' % (tag, i['titles']))
        for k in ['age', 'height', 'rating', 'gp', 'min', 'pts', 'ft', 'two', 'three', 'fg', 'reb', 'dreb', 'oreb', 'ast', 'to', 'stl', 'ato', 'blk', 'pf', 'dd', 'td']:
            check(k in i['rows'], '%s row %s present' % (tag, k))
        check('pm' not in i['rows'], '%s Plus/minus hidden (the feed has none)' % tag)
        check(re.match(r'^[\d.]+ \(\d+%\)$', i['rows'].get('ft', {}).get('l', '')), '%s free throws read "8.4 (87%%)": %s' % (tag, i['rows'].get('ft')))
        best_ok(i, tag)
        check(i['rows']['pts']['best'] == 'l', '%s Luka scores more: left boxed' % tag)
        to = i['rows']['to']; check(to['best'] == ('l' if num(to['l']) < num(to['r']) else 'r'), '%s turnovers: lower is boxed %s' % (tag, to))
        check(i['bestBg'] and i['bestBg'] not in ('rgba(0, 0, 0, 0)', 'transparent'), '%s the better figure has a tinted box' % tag)
        check(i['labelPx'] >= 13 and i['valPx'] >= 13, '%s text as big as Sofascore: label %s value %s' % (tag, i['labelPx'], i['valPx']))
        check(not i['low'], '%s contrast 4.5:1: %s' % (tag, i['low']))
        check(i['over'] <= 0, '%s no sideways overflow' % tag)
        # 3. the shot map (Luka has shots in the fixtures): Made shows fewer marks than Total
        check('shotmap' in i['cards'], '%s Season Shotmap card with shot data' % tag)
        if 'shotmap' in i['cards']:
            tot = i['heat']
            page.click('[data-card=shotmap] .seg-i:has-text("Made")'); page.wait_for_timeout(150)
            made = page.evaluate(INFO)['heat']
            check(0 < made < tot, '%s Made filters the shot map: %s of %s' % (tag, made, tot))
            page.click('[data-card=shotmap] .seg-i:has-text("Total")'); page.wait_for_timeout(150)
        page.screenshot(path=shots + 'compare-%s.png' % theme)
        page.screenshot(path=shots + 'compare-full-%s.png' % theme, full_page=True)
        # 4. season switch: Luka's 2025-26 line
        page.select_option('[data-season="0"]', '2026'); page.wait_for_timeout(250)
        i2 = page.evaluate(INFO)
        check(i2['seasons'][0] == '25/26' and i2['rows']['pts']['l'] == '33.5', '%s season switch: %s %s' % (tag, i2['seasons'], i2['rows'].get('pts')))
        check('shotmap' not in i2['cards'], '%s no shot map for a past season' % tag)
        best_ok(i2, tag + ' 25/26')
        # 5. replace player 1 from its name field (the swap icon)
        page.click('[data-pick="0"]')
        page.wait_for_selector('.ov--cmp .pcx-sp[data-pid="4278073"]', timeout=8000)
        page.click('.ov--cmp .pcx-sp[data-pid="4278073"]')
        page.wait_for_function("location.hash === '#compare/nba/4278073/3934672'", timeout=5000)
        wait_rows(page)
        i3 = page.evaluate(INFO)
        check(i3['names'] == ['Shai Gilgeous-Alexander', 'Jalen Brunson'], '%s player 1 replaced: %s' % (tag, i3['names']))
        best_ok(i3, tag + ' SGA')
        # Recent keeps the picks, with a remove button
        page.click('[data-pick="1"]')
        page.wait_for_selector('.ov--cmp [data-group="recent"] .pcx-rm', timeout=5000)
        rec = page.evaluate("[...document.querySelectorAll('.ov--cmp [data-group=recent] .pcx-sp-n')].map(e => e.textContent)")
        check('Jalen Brunson' in rec and 'Shai Gilgeous-Alexander' in rec, '%s Recent lists earlier picks: %s' % (tag, rec))
        n0 = len(rec); page.click('.ov--cmp [data-group="recent"] .pcx-rm >> nth=0'); page.wait_for_timeout(150)
        check(page.evaluate("document.querySelectorAll('.ov--cmp [data-group=recent] .pcx-sp').length") == n0 - 1, '%s Recent x removes one' % tag)
        page.keyboard.press('Escape'); page.wait_for_timeout(300)
        # 6. WNBA and college pairs
        for hsh, lk in [('#compare/wnba/3149391', 'wnba'), ('#compare/ncaaw/5174674', 'ncaaw')]:
            page.goto(BASE + hsh); settle(page); wait_rows(page)
            page.click('[data-pick="1"]')
            page.wait_for_selector('.ov--cmp [data-group="suggested"] .pcx-sp', timeout=8000)
            pid = page.evaluate("document.querySelector('.ov--cmp [data-group=suggested] .pcx-sp').dataset.pid")
            page.click('.ov--cmp [data-group="suggested"] .pcx-sp >> nth=0')
            page.wait_for_function("location.hash.split('/').length === 4", timeout=5000)
            wait_rows(page)
            iw = page.evaluate(INFO)
            check(len(iw['names']) == 2 and iw['names'][1] != 'Player 2' and 'pts' in iw['rows'], '%s %s pair: %s' % (tag, lk, iw['names']))
            best_ok(iw, tag + ' ' + lk)
            if theme == 'light' and lk == 'ncaaw':
                page.screenshot(path=shots + 'college-%s.png' % theme)
        errors_clear(log, tag)
        ctx.close()
    # 7. ?fx=real: the saved answers and data/leaders.json; the player feed is out of reach here, the page still draws
    ctx = browser.new_context(viewport={'width': 390, 'height': 844})
    log = []
    page = new_page(ctx, log)
    page.goto(BASE.replace('fx=1', 'fx=real') + '#compare/nba/3945274/4278073')
    page.wait_for_function("document.querySelector('.pcx [data-card=games]')", timeout=20000)
    page.wait_for_timeout(400)
    i = page.evaluate(INFO)
    check(i['names'] == ['Luka Doncic', 'Shai Gilgeous-Alexander'] and 'pts' in i['rows'] and 'dd' in i['rows'], '[r5 compare fx=real] draws from data/leaders.json: %s %s' % (i['names'], list(i['rows'])[:6]))
    best_ok(i, '[r5 compare fx=real]')
    page.select_option('[data-season="0"]', '2026'); page.wait_for_timeout(200)
    check(page.evaluate(INFO)['seasons'][0] == '25/26', '[r5 compare fx=real] last season from the file')
    check(not [l for l in log if not l.startswith('external request') and 'ERR_FAILED' not in l and 'Failed to load resource' not in l], '[r5 compare fx=real] no page errors: %s' % log[:3])
    ctx.close()
    # 8. Search: a two-player comparison links to the full compare screen
    ctx = browser.new_context(viewport={'width': 390, 'height': 844})
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#search'); settle(page)
    page.fill('[data-child]:not([hidden]) .ss-in', 'Tyrese Maxey vs Jaylen Brown')
    page.wait_for_selector('[data-compare-link] a', timeout=8000)
    hr = page.evaluate("document.querySelector('[data-compare-link] a').getAttribute('href')")
    check(re.match(r'^#compare/nba/\d+/\d+$', hr or ''), '[r5 compare search] the comparison links to #compare: %s' % hr)
    page.click('[data-compare-link] a')
    page.wait_for_function("document.querySelector('.pcx [data-card=games]')", timeout=15000)
    nm = page.evaluate(INFO)['names']
    check(nm == ['Tyrese Maxey', 'Jaylen Brown'], '[r5 compare search] opens the pair: %s' % nm)
    errors_clear(log, '[r5 compare search]')
    ctx.close()

def r5_league(browser):
    """Round 5, stream U league pages, round 6 AA (Ray: no Leagues tab, no league page): the league's sections live on the
    Games tab's LEAGUES side (#league/<lk>[/<section>]): Standings (the whole board), Leaders (Players / Teams, a card per
    category, See all), Injuries, News (the old Media address), Bracket, Recruits; #league/<lk>/games is GAMES for that
    league; links in from the Games league card header and the old addresses. ?fx=1 and ?fx=real. 390 light and dark."""
    T = "main > section[data-tab=leagues]"   # round 11: the Leagues tab
    TG = "main > section[data-tab=today]"
    for theme in ['light', 'dark']:
        tag = '[r5 league 390 %s]' % theme
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme=theme)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify('%s'))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#league/nba/stats'); settle(page)
        page.wait_for_selector(T + ' .lgs .lz-nm')
        r = page.evaluate("""(() => { const root = document.querySelector('%s'); return { pills: [...root.querySelectorAll('.lgs > .spl .spl-i')].map(t => t.textContent.trim()),
            cards: root.querySelectorAll('.lgs .lz').length, season: ((root.querySelector('.lgs .fch-row .fch-t') || {}).textContent || '').trim(), visible: !root.hidden,
            over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""" % T)
        check(r['visible'] and r['pills'] == ['Standings', 'Leaders', 'Injuries', 'News', 'Bracket'], tag + ' NBA sections on the Leagues tab (%s)' % r)
        check(r['cards'] >= 3 and r['season'] == '2026-27' and r['over'] <= 0, tag + ' Leaders: a card per category, the season chip, no overflow (%s)' % r)
        page.screenshot(path='/home/claude/audit/r6-shots/aa/r5league-stats-390-%s.png' % theme)
        page.click(T + ' .lgs-b .spl-i:has-text("Teams")'); page.wait_for_timeout(300)
        t = page.evaluate("[...document.querySelectorAll('%s .lgs .lz-t')].map(e => e.textContent.trim())" % T)
        check('Points per game' in t and 'Point margin' in t, tag + ' Leaders Teams: team leaders from the standings (%s)' % t)
        page.click(T + ' .lgs .lgp-all >> nth=0'); page.wait_for_timeout(200)
        k = page.evaluate("document.querySelectorAll('%s .lgs section.lz:first-of-type .lr').length" % T)
        check(k > 3, tag + ' Leaders Teams: See all opens the whole list (%d)' % k)
        page.goto(BASE + '#league/nba/games'); settle(page)
        g = page.evaluate("[location.hash, !!document.querySelector('%s .dr5'), (document.querySelector('%s .ls-i[aria-selected=true]') || {}).dataset.lk]" % (TG, TG))
        check(g == ['#nba', True, 'nba'], tag + ' #league/nba/games: GAMES for NBA (%s)' % g)
        page.goto(BASE + '#league/nba/standings'); settle(page)
        page.wait_for_selector(T + ' .lgs .sb-pill')
        check(page.evaluate("document.querySelectorAll('%s .lgs .sb-r').length" % T) >= 30, tag + ' standings: the whole board')
        page.goto(BASE + '#league/nba/media'); settle(page); page.wait_for_timeout(800)
        sel = page.evaluate("[...document.querySelectorAll('%s .lgs > .spl .spl-i[aria-selected=true]')].map(e => e.textContent.trim())" % T)
        check(sel == ['News'] and page.locator(T + ' .lgs .nwc').count() > 0 and page.evaluate('location.hash') == '#league/nba/news', tag + ' the old Media address opens News with story cards (%s)' % sel)
        page.goto(BASE + '#league/ncaam'); settle(page)
        check(page.evaluate("[...document.querySelectorAll('%s .lgs > .spl .spl-i')].map(t => t.textContent.trim())" % T) == ['Standings', 'Leaders', 'News', 'Bracket', 'Recruits'], tag + ' ncaam: no Injuries (colleges publish none), Recruits')
        page.goto(BASE + '#league/wnba'); settle(page)
        check(page.evaluate("[...document.querySelectorAll('%s .lgs > .spl .spl-i')].map(t => t.textContent.trim())" % T).count('Bracket') == 0, tag + ' wnba: no Bracket without a bracket event')
        # links in: the Games league card header, the old Leagues list address, Unrivaled
        page.goto(BASE + '#today'); settle(page)
        page.click(TG + ' .ls-i[data-lk=all]'); page.wait_for_timeout(200)
        hrefs = page.evaluate("[...document.querySelectorAll('%s .lc-hl')].map(a => a.getAttribute('href'))" % TG)
        check('#league/nba' in hrefs, tag + ' Games: the league card header links to its LEAGUES side (%s)' % hrefs)
        page.goto(BASE + '#stats'); settle(page)
        sl = page.evaluate("[...document.querySelectorAll('%s .lgl-r')].map(a => a.getAttribute('href'))" % T)
        check(sl == ['#league/nba', '#league/wnba', '#unr', '#league/ncaam', '#league/ncaaw', '#leagues/recruits'], tag + ' #stats with All: a link to every league (%s)' % sl)
        page.goto(BASE + '#stats/nba'); settle(page)
        check(page.evaluate("location.hash") == '#league/nba/stats', tag + ' the old #stats/nba address opens NBA Leaders')
        page.goto(BASE + '#league/unrivaled'); settle(page)
        check(page.evaluate("document.documentElement.dataset.page") == 'unrivaled', tag + ' #league/unrivaled is the Unrivaled hub')
        check(not [e for e in log if 'Failed to load resource' not in e], tag + ' no console errors (%s)' % log[:3])
        ctx.close()
    # ?fx=real: the sections draw, and a feed that is not in the capture never breaks the page
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}); log = []
    page = new_page(ctx, log)
    page.goto(BASE.replace('fx=1', 'fx=real') + '#league/nba'); settle(page); page.wait_for_timeout(1500)
    r = page.evaluate("(() => { const root = document.querySelector('%s'); return { pills: root.querySelectorAll('.lgs > .spl .spl-i').length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()" % T)
    check(r['pills'] >= 4 and r['over'] <= 0, '[r5 league fx=real] sections draw, no overflow (%s)' % r)
    page.screenshot(path='/home/claude/audit/r6-shots/aa/r5league-nba-real-390-light.png', full_page=True)
    ctx.close()


def r5_bracket(browser):
    """Round 5, stream U: brackets (#bracket/<nba|nbacup|ncaam|ncaaw>). Rounds side by side with column headers, a
    round pill row, seeds, series wins (NBA) or game scores, winner bold, lines between rounds, the latest finished
    edition with its season before this one starts, If the playoffs started today from real standings. ?fx=1 (2025
    playoffs, 2024 Cup, 2025 tournaments) and ?fx=real (the 2026 NBA Cup quarterfinals in the Dec 5 capture)."""
    BK = """(() => { const root = document.querySelector('[data-child]:not([hidden])'); const q = (s) => [...root.querySelectorAll(s)];
      return { heads: q('.bk-h').map(e => e.textContent.trim()), pills: q('.bk-pills .pill').map(e => e.textContent.trim()), cols: q('.bk-col').map(c => c.querySelectorAll('.bk-m').length),
        first: q('.bk-col:first-child .bk-s').slice(0, 2).map(s => [...s.querySelectorAll('.bk-seed, .bk-n, .bk-sc')].map(e => e.textContent.trim())),
        win: q('.bk-s.is-win .bk-n').map(e => e.textContent.trim()), winW: q('.bk-s.is-win .bk-n').map(e => getComputedStyle(e).fontWeight)[0],
        lines: q('.bk-col:not(.is-last) .bk-pair').filter(p => getComputedStyle(p, '::after').borderLeftWidth !== '0px').length, sub: (root.querySelector('.band-sub') || {}).textContent,
        tbd: q('.bk-m.is-tbd').length, live: q('.bk-m.is-live').length, proj: q('.bk-list .bk-m').length, font: q('.bk-n').map(e => parseFloat(getComputedStyle(e).fontSize))[0],
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()"""
    for theme in ['light', 'dark']:
        tag = '[r5 bracket 390 %s]' % theme
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme=theme)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify('%s'))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#bracket/nba'); settle(page)
        page.wait_for_selector('[data-child]:not([hidden]) .bk-m')
        page.wait_for_timeout(500)
        r = page.evaluate(BK)
        check(r['heads'] == ['First round', 'Conf semis', 'Conf finals', 'Finals'] and r['pills'] == r['heads'], tag + ' nba: four rounds, headers and pills (%s)' % r['heads'])
        check(r['cols'] == [8, 4, 2, 1], tag + ' nba: 8, 4, 2, 1 matchups (%s)' % r['cols'])
        check(r['first'] == [['1', 'Thunder', '4'], ['8', 'Grizzlies', '0']], tag + ' nba: seeds and series wins (%s)' % r['first'])
        check('Thunder' in r['win'] and int(r['winW']) >= 700 and r['lines'] == 7, tag + ' nba: winners bold, a line joining each pair (%s %s)' % (r['winW'], r['lines']))
        check(r['sub'] == '2025, Thunder won' and r['proj'] == 12 and r['font'] <= 15 and r['over'] <= 0, tag + ' nba: last finished season labelled, If the playoffs started today, small type, no overflow (%s)' % r)
        page.screenshot(path='/home/claude/audit/r5-shots/u/bracket-nba-390-%s.png' % theme, full_page=True)
        page.click('[data-child]:not([hidden]) .bk-pills .pill:has-text("Finals")'); page.wait_for_timeout(700)
        sl = page.evaluate("document.querySelector('[data-child]:not([hidden]) .bk-scroll').scrollLeft")
        check(sl > 200, tag + ' nba: a round pill jumps the bracket (%s)' % sl)
        page.screenshot(path='/home/claude/audit/r5-shots/u/bracket-nba-finals-390-%s.png' % theme)
        for ev, heads, cols in [('nbacup', ['Quarterfinals', 'Semifinals', 'Final'], [4, 2, 1]), ('ncaam', ['Elite Eight', 'Final Four', 'Final'], [4, 2, 1]), ('ncaaw', ['Final Four', 'Final'], [2, 1])]:
            page.goto(BASE + '#bracket/' + ev); settle(page)
            page.wait_for_selector('[data-child]:not([hidden]) .bk-m'); page.wait_for_timeout(300)
            r = page.evaluate(BK)
            check(r['heads'] == heads and r['cols'] == cols and r['tbd'] == 0 and r['over'] <= 0, tag + ' %s: rounds %s (%s)' % (ev, heads, r))
            page.screenshot(path='/home/claude/audit/r5-shots/u/bracket-%s-390-%s.png' % (ev, theme), full_page=True)
        check(not [e for e in log if 'Failed to load resource' not in e], tag + ' no console errors (%s)' % log[:3])
        ctx.close()
        # ?fx=real: the 2026 Cup quarterfinals from the Dec 5 capture, one final and one live, the rest to be decided
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme=theme)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify('%s'))" % theme)
        page = new_page(ctx, [])
        page.goto(BASE.replace('fx=1', 'fx=real') + '#bracket/nbacup'); settle(page)
        page.wait_for_selector('[data-child]:not([hidden]) .bk-m'); page.wait_for_timeout(300)
        r = page.evaluate(BK)
        check(r['sub'] == '2026, in progress' and r['first'] == [['', 'Celtics', '117'], ['', 'Pistons', '103']] and r['live'] == 1 and r['tbd'] == 5, tag + ' fx=real nbacup: real quarterfinals, live one marked, open slots to be decided (%s)' % r)
        page.screenshot(path='/home/claude/audit/r5-shots/u/bracket-nbacup-real-390-%s.png' % theme, full_page=True)
        ctx.close()


EXTRAS = """(() => { const d = document.querySelector('[data-child]:not([hidden])'); const txt = (e) => (e ? e.textContent.replace(/\\s+/g, ' ').trim() : null);
  const card = (t) => [...d.querySelectorAll('.card')].find((c) => txt(c.querySelector('.card-t')) === t) || null;
  const tf = card('Team form'), hh = card('Head to head'), mp = card('Missing players'), pg = card('Player of the game'), ev = card('Event info');
  const css = (e, k) => (e ? getComputedStyle(e)[k] : null);
  return {
    titles: [...d.querySelectorAll('.stack > .card .card-t, .stack > section .card-t')].map(txt),
    tf: tf && [...tf.querySelectorAll('.gxf-r')].map((r) => ({ n: r.querySelectorAll('.gxf-c').length, chips: [...r.querySelectorAll('.gxf-s')].map((c) => ({ t: txt(c), w: c.classList.contains('is-w'), bg: css(c, 'backgroundColor'), h: c.getBoundingClientRect().height })),
      logos: r.querySelectorAll('.gxf-c .logo').length, tap: [...r.querySelectorAll('.gxf-c')].every((c) => c.getBoundingClientRect().height >= 44) })),
    hh: hh && { rows: [...hh.querySelectorAll('.gxh-l .gr')].map(txt), wins: [...hh.querySelectorAll('.gxh-s b')].map(txt), hrefs: [...hh.querySelectorAll('.gxh-l .gr')].map((a) => a.getAttribute('href')) },
    mp: mp && [...mp.querySelectorAll('.gxm-col')].map((c) => [...c.querySelectorAll('.gxm')].map((r) => ({ n: txt(r.querySelector('.gxm-n')), l: txt(r.querySelector('.gxm-l')), k: r.querySelector('.gxm-x').className, bg: css(r.querySelector('.gxm-x'), 'backgroundColor'), h: r.getBoundingClientRect().height }))),
    pg: pg && { n: txt(pg.querySelector('.gxp-n')), r: txt(pg.querySelector('.rat')), band: (pg.querySelector('.rat') || {}).className, l: txt(pg.querySelector('.gxp-l')), img: !!pg.querySelector('.av img') },
    ev: ev && { rows: [...ev.querySelectorAll('.evi-r .evi-t')].map(txt), cal: ev.querySelector('.evi-cal') ? ev.querySelector('.evi-cal').getBoundingClientRect().height : null },
    cardT: css(d.querySelector('.stack .card-t'), 'fontSize'),
    all: txt(d.querySelector('.stack')), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
})()"""
BOX_RT = """(() => { const d = document.querySelector('[data-child]:not([hidden])'); const t = d.querySelector('.bx-t'); if (!t) return null;
  const heads = [...t.tHead.querySelectorAll('th')].map((h) => h.textContent.trim());
  const rows = [...t.tBodies[0].querySelectorAll('tr')];
  const rt = rows.map((r) => r.querySelector('td .rat')).filter((b) => b && !b.classList.contains('rat--none')).map((b) => [parseFloat(b.textContent), b.className]);
  const sortBtn = !!t.querySelector('thead .bx-so'); const tap = [...t.querySelectorAll('thead .bx-so')].every((b) => b.getBoundingClientRect().height >= 44);
  const g = window.RVFIX && RVFIX.vm.game[location.hash.split('/').slice(1, 3).join('/')]; const want = g ? ['away', 'home'].reduce((n, s) => n + g.box[s].players.filter((p) => p.stats && p.stats.min >= 6).length, 0) : null;
  return { heads, rt, want, sortBtn, tap, sorted: (t.querySelector('th.is-sort') || {}).textContent || null, aria: t.querySelector('th.is-sort') ? t.querySelector('th.is-sort').getAttribute('aria-sort') : null };
})()"""


def r5_game_extras(browser):
    """Round 5, stream T: Sofascore's Details cards on the game page (Team form, Head to head with the shared compact rows,
    Missing players with red and orange crosses, Player of the game after a final, Event info with Add to calendar as an
    .ics), and RIVL's game rating box per player in the Box score (sortable) and on the Lineup court and bench. ?fx=1 and
    ?fx=real; every card hides without data; no betting words, no em dash."""
    shots = '/home/claude/audit/r5-shots/t'
    os.makedirs(shots, exist_ok=True)
    band = re.compile(r'rat--(top|great|good|fair|mid|low)')
    for theme in ['light', 'dark']:
        t = '[r5 game extras 390 %s]' % theme
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, reduced_motion='reduce', accept_downloads=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page)
        # live, Lakers at Hawks: form (the Lakers' schedule is in the fixtures; the Hawks' is not, so one row), h2h, missing
        go(page, '#game/nba/401910201/summary')
        page.wait_for_selector('[data-child]:not([hidden]) .gxf-r', timeout=10000)
        E = page.evaluate(EXTRAS)
        check(E['tf'] and len(E['tf']) == 1 and E['tf'][0]['n'] == 4 and E['tf'][0]['logos'] == 4 and [c['t'] for c in E['tf'][0]['chips']] == ['117-104', '115-112', '105-110', '129-123'],
              t + ' team form: the Lakers\' results before this game, oldest first, opponent logos over score chips; the Hawks (no schedule) left out (%s)' % E['tf'])
        ch = E['tf'][0]['chips'] if E['tf'] else []
        check(ch and [c['w'] for c in ch] == [True, True, False, True] and len(set(c['bg'] for c in ch if c['w'])) == 1 and ch[2]['bg'] != ch[0]['bg'] and all(c['h'] <= 24 for c in ch) and E['tf'][0]['tap'],
              t + ' team form: wins green, the loss grey, chips at the badge height (24 px, round 10), each result a 44 px link (%s)' % [(c['bg'], c['h']) for c in ch])
        check(E['hh'] and len(E['hh']['rows']) == 2 and E['hh']['wins'] == ['1', '0'] and '124' in E['hh']['rows'][0] and '114' in E['hh']['rows'][0] and E['hh']['hrefs'][0].endswith('401909952'),
              t + ' head to head: this season\'s other meetings as compact rows (the Nov 9 final, the March game), LAL 1 win (%s)' % E['hh'])
        mp = E['mp'] or [[], []]
        check([r['n'] for r in mp[0]] == ['A. Reaves', 'Q. Grimes'] and all('gxm-x--doubt' in r['k'] for r in mp[0]) and len(mp[1]) == 4 and all('gxm-x--out' in r['k'] for r in mp[1]) and mp[1][0]['l'] == 'Out · Left Toe' and mp[0][0]['bg'] != mp[1][0]['bg'] and all(r['h'] >= 44 for c in mp for r in c),
              t + ' missing players: day-to-day orange cross, out red cross, status and reason (%s)' % mp)
        check('Injuries' not in E['titles'] and 'Game info' not in E['titles'] and E['pg'] is None, t + ' Missing players and Event info replace Injuries and Game info; no player of the game before the final (%s)' % E['titles'])
        check(E['ev'] and 'State Farm Arena' in E['ev']['rows'] and 'Atlanta, GA' in E['ev']['rows'] and E['ev']['rows'][0] == 'Basketball, USA, NBA' and re.match(r'^\d\d/\d\d/\d{4} \u2022 \d', E['ev']['rows'][1]) and E['ev']['cal'] is None,
              t + ' event info: competition, date, arena, city, attendance; no calendar for a game already on (%s)' % E['ev'])
        check(not re.search(r'\b(odds|spread|moneyline|over/under|bet|betting)\b', E['all'], re.I) and '—' not in E['all'] and E['overflow'] <= 0, t + ' no betting words, no em dash, no sideways scroll')
        page.screenshot(path='%s/summary-live-390-%s.png' % (shots, theme), full_page=True)
        # box score: the rating column first, every head sorts
        go(page, '#game/nba/401910201/box')
        B = page.evaluate(BOX_RT)
        check(B and B['heads'][1] == 'SR' and B['heads'][0].startswith('Legend') and len(B['rt']) == B['want'] and all(r and band.search(r[1]) for r in B['rt']) and B['sortBtn'] and B['tap'], t + ' box score: SR column first, a coloured rating box for every player with 6 minutes or more, sortable heads, 44 px (%s)' % (B and [B['heads'][:4], len(B['rt']), B['want']]))
        page.click('[data-child]:not([hidden]) .bx-t thead .bx-so >> text=SR')
        page.wait_for_timeout(200)
        B2 = page.evaluate(BOX_RT)
        v = [r[0] for r in B2['rt']]
        check(v == sorted(v, reverse=True) and B2['sorted'] == 'SR' and B2['aria'] == 'descending', t + ' box score: SR sorts high to low (%s)' % v)
        page.click('[data-child]:not([hidden]) .bx-t thead .bx-so >> text=SR')
        page.wait_for_timeout(200)
        v = [r[0] for r in page.evaluate(BOX_RT)['rt']]
        check(v == sorted(v), t + ' box score: SR again sorts low to high (%s)' % v)
        page.click('[data-child]:not([hidden]) .bx-t thead .bx-so >> text=SR')
        page.screenshot(path='%s/box-390-%s.png' % (shots, theme), full_page=True)
        # lineup: the rating box on every court photo and bench row, the court itself unchanged
        go(page, '#game/nba/401910201/lineup')
        L = page.evaluate("""(() => { const d = document.querySelector('[data-child]:not([hidden])'); return { court: [...d.querySelectorAll('.pn')].map((n) => (n.querySelector('.pn-ph .rat') || {}).className || null),
          bench: [...d.querySelectorAll('.bn')].map((b) => (b.querySelector('.bn-r .rat') || {}).textContent || null), st: d.querySelectorAll('.pn .pn-st').length }; })()""")
        check(len(L['court']) == 10 and all(c and band.search(c) for c in L['court']) and L['st'] == 10 and any(L['bench']), t + ' lineup: a rating box on all ten court photos and the bench rows, stat lines kept (%s)' % L)
        page.screenshot(path='%s/lineup-390-%s.png' % (shots, theme), full_page=True)
        # final: player of the game; no team form (no Lakers final before Nov 9 in the fixtures, the Hawks have no schedule)
        go(page, '#game/nba/401909952/summary')
        page.wait_for_timeout(600)
        F = page.evaluate(EXTRAS)
        check(F['pg'] and F['pg']['n'] == 'Luka Doncic' and F['pg']['r'] == '9.0' and 'rat--top' in F['pg']['band'] and 'rat--l' in F['pg']['band'] and F['pg']['l'] == '39 MIN · 32 PTS · 8 REB · 10 AST' and F['pg']['img'],
              t + ' final: player of the game with headshot, rating box and stat line (%s)' % F['pg'])
        check(F['tf'] is None and F['hh'] and len(F['hh']['rows']) == 1 and F['hh']['wins'] == [] and F['ev'] and 'Attendance 15,561' in F['ev']['rows'] and F['ev']['cal'] is None,
              t + ' final: team form hidden without results, head to head lists the game still to come, event info with attendance (%s)' % [F['tf'], F['hh'], F['ev']])
        page.screenshot(path='%s/summary-final-390-%s.png' % (shots, theme), full_page=True)
        # before tip: Add to calendar downloads a real .ics
        go(page, '#game/nba/401910203')
        P = page.evaluate(EXTRAS)
        check(P['ev'] and P['ev']['cal'] and P['ev']['cal'] >= 44 and P['mp'] and [r['n'] for r in P['mp'][1]] == ['K. Irving'] and P['hh'] is None and P['pg'] is None,
              t + ' preview: event info with Add to calendar (44 px), Kyrie Irving missing, no head to head without meetings (%s)' % [P['ev'], P['mp']])
        with page.expect_download() as dl:
            page.click('[data-child]:not([hidden]) .evi-cal')
        f = dl.value
        body = open(f.path(), newline='').read()
        ds = re.search(r'DTSTART:(\d{8})T013000Z', body); de = re.search(r'DTEND:(\d{8})T040000Z', body)
        check(f.suggested_filename.endswith('.ics') and 'BEGIN:VCALENDAR' in body and ds and de and ds.group(1) == de.group(1) and 'SUMMARY:Oklahoma City Thunder at Dallas Mavericks' in body and 'LOCATION:American Airlines Center\\, Dallas\\, TX' in body and '\r\n' in body,
              t + ' Add to calendar downloads an .ics with the tip time (7:30 PM CT), two and a half hours, the teams and the arena (%s: %s)' % (f.suggested_filename, body[:200]))
        page.screenshot(path='%s/preview-390-%s.png' % (shots, theme), full_page=True)
        errors_clear(log, t)
        # ?fx=real: the captured live game (Portland, 4th quarter)
        page.goto(BASE.replace('fx=1', 'fx=real') + '#game/nba/401909453/summary'); settle(page)
        page.wait_for_selector('[data-child]:not([hidden]) .card', timeout=10000)
        page.wait_for_timeout(800)
        R = page.evaluate(EXTRAS)
        check(R['ev'] and 'Moda Center' in R['ev']['rows'] and 'Portland, OR' in R['ev']['rows'] and R['pg'] is None and not re.search(r'\b(odds|spread|moneyline|bet|betting)\b', R['all'], re.I) and '—' not in R['all'],
              t + ' real: event info from the summary (Moda Center, Portland), no betting words (%s)' % (R['ev'],))
        check(R['mp'] is None or all(r['l'] for c in R['mp'] for r in c), t + ' real: missing players from ESPN injuries, each with a status (%s)' % (R['mp'],))
        page.screenshot(path='%s/real-summary-390-%s.png' % (shots, theme), full_page=True)
        go(page, '#game/nba/401909453/box')
        RB = page.evaluate(BOX_RT)
        check(RB and RB['heads'][1] == 'SR' and RB['rt'] and all(r and band.search(r[1]) for r in RB['rt']), t + ' real: every player with 6 minutes or more has a game rating box (%s)' % (RB and RB['rt'][:3]))
        errors_clear([x for x in log if '404' not in x], t + ' real')
        ctx.close()




SHM_INFO = """(() => { const c = [...document.querySelectorAll('[data-child]:not([hidden]) .clp')].find((x) => x.querySelector('.shm, .clp-c') && /Shotmap/.test(x.textContent)); if (!c) return null;
  const q = (s) => [...c.querySelectorAll(s)];
  const lum = (col) => { const m = col.match(/[\\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const t0 = c.querySelector('.shz-t'), z0 = c.querySelector('.shz-z');
  const tip = c.querySelector('.shm-tip'); let bg = tip; while (bg && /rgba\\(0, 0, 0, 0\\)|transparent/.test(getComputedStyle(bg).backgroundColor)) bg = bg.parentElement;
  return { open: c.classList.contains('is-open'), title: c.querySelector('.clp-t').textContent.trim(), icon: !!c.querySelector('.clp-h .clp-ic'),
    pills: q('.shm-modes .spl-i').map((e) => e.textContent.trim()), sel: q('.shm-modes .spl-i[aria-selected=true]').map((e) => e.textContent.trim()),
    heat: q('.shm-heat circle').length, levels: q('.shm-heat circle').map((e) => e.getAttribute('class')), floor: c.querySelector('.shm-floor') ? getComputedStyle(c.querySelector('.shm-floor')).fill : null,
    zones: q('.shz-z').map((e) => e.dataset.zone), steps: q('.shz-z').map((e) => e.getAttribute('class').split(' ').pop()), labels: q('.shz-t').map((e) => e.textContent),
    icons: q('.shz-b').length, iconOn: q('.shz-b[aria-checked=true]').map((e) => e.getAttribute('aria-label')), key: q('.shz-key .shz-k').length,
    cap: (c.querySelector('.shm-cap') || {}).textContent, tip: tip ? tip.textContent : null, tipRatio: tip && bg ? ratio(getComputedStyle(tip).color, getComputedStyle(bg).backgroundColor) : 0,
    zoneRatio: t0 && z0 ? ratio(getComputedStyle(t0).fill, getComputedStyle(z0).fill) : 0, labelPx: t0 ? parseFloat(getComputedStyle(t0).fontSize) * c.querySelector('.shz-svg').getBoundingClientRect().width / 252 : 0,
    notes: q('.shm-note').map((e) => e.textContent), neutral: !!c.querySelector('[data-neutral]'),
    made: q('.shc-key .w-semi').map((e) => +e.textContent), courtW: c.querySelector('.shm-one') ? c.querySelector('.shm-one').getBoundingClientRect().width : 0,
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()"""


def r5_shotmap(browser):
    """Round 5, stream W: Sofascore's Season Shotmap, one component (ui/components/shotmap.js) on the player page (collapsed
    by default), the game Shots tab (open, team pills and a player picker) and compare. Made / Total / Missed (Total
    first), the sand court with the heat (one soft spot per shot, hotter where shots crowd), the nine-zone court with the
    three value icons (percent, made/attempts, share; a tap on the court cycles them) and the legend bar, the caption and
    the green tip. League average per zone from every loaded shot answer (models/shotmap.js): neutral, and said so, when
    there is too little; shaded against it when there is enough (checked on synthetic answers). Zone maths checked on
    known points. Light and dark, 4.5:1; ?fx=real fails softly. Screenshots at 390 into /home/claude/audit/r5-shots/w/."""
    out = '/home/claude/audit/r5-shots/w/'
    os.makedirs(out, exist_ok=True)
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme=theme)
        log = []
        page = new_page(ctx, log)
        where = '[r5 shotmap %s]' % theme
        page.goto(BASE + '#today'); settle(page)
        if theme == 'light':
            u = page.evaluate("""(async () => { const M = await import('./models/shotmap.js');
              const z = (x, y, three) => M.zoneOf('nba', { x, y, three });
              const zs = [z(25, 0), z(10, 3), z(40, 3), z(1, 2, true), z(49, 2, true), z(25, 16), z(5, 25, true), z(25, 25, true), z(45, 25, true), z(10, 10)];
              const shots = []; for (let g = 0; g < 4; g++) for (let i = 0; i < 120; i++) shots.push({ gameId: 'g' + g, x: 25 + (i % 7) - 3, y: (i % 5), made: i % 2 === 0 }, { gameId: 'g' + g, x: 5, y: 25, three: true, made: i % 3 === 0 });
              const few = M.leagueZones('nba', [{ fn: 'playerShots', args: ['nba', '1'], data: { list: shots.slice(0, 50) }, updatedAt: 'a' }]);
              const lots = M.leagueZones('nba', [0, 1, 2, 3].map((g) => ({ fn: 'game', args: ['nba', 'g' + g], data: { shots: { list: shots.filter((x) => x.gameId === 'g' + g) } }, updatedAt: 'b' })).concat([{ fn: 'playerShots', args: ['nba', '9'], data: { list: shots.map((s) => Object.assign({}, s, { gameId: 'g1' })) }, updatedAt: 'b' }]));
              const v = M.zoneView('nba', [{ x: 25, y: 1, made: true }, { x: 25, y: 2, made: true }, { x: 5, y: 25, three: true, made: false }], lots);
              return { zs, few: [few.enough, few.zones.paint.pct], lots: [lots.enough, lots.shots, lots.zones.paint.attempts, Math.round(lots.zones.paint.pct * 100), Math.round(lots.zones.wingL.pct * 100), lots.zones.top.pct],
                steps: v.map((x) => x.step), shade: [M.shade(0.3, 0.5), M.shade(0.5, 0.5), M.shade(0.7, 0.5), M.shade(null, 0.5)],
                txt: [M.valueText(v[2], 'pct'), M.valueText(v[2], 'made'), M.valueText(v[2], 'freq')] }; })()""")
            check(u['zs'] == ['paint', 'baseL', 'baseR', 'cornerL', 'cornerR', 'top', 'wingL', 'top3', 'wingR', 'baseL'], where + ' zones of known points (%s)' % u['zs'])
            check(u['few'] == [False, None], where + ' too little data: no league average (%s)' % u['few'])
            check(u['lots'][0] and u['lots'][1] == 960 and u['lots'][2] == 480 and u['lots'][3] == 50 and u['lots'][4] == 33 and u['lots'][5] is None,
                  where + ' league average: one game counted once (its game answer, not the player answer again), per zone, a zone under 25 attempts stays empty (%s)' % u['lots'])
            check(u['steps'][2] == 6 and u['steps'][6] == 1 and u['steps'][5] == 0, where + ' shading: 100%% in the paint against 50%% is the brightest, 0%% on the wing the darkest, no league figure neutral (%s)' % u['steps'])
            check(u['shade'] == [1, 4, 6, 0] and u['txt'] == ['100.0%', '2/2', '66.7%'], where + ' shade steps and value texts (%s, %s)' % (u['shade'], u['txt']))
        # player page: collapsed by default, then open
        go(page, '#player/nba/3945274'); page.wait_for_selector('[data-child] .sh .sh-name')
        i0 = page.evaluate(SHM_INFO)
        check(i0 and not i0['open'] and i0['title'] == 'Season Shotmap' and i0['icon'] and i0['heat'] == 0, where + ' player: Season Shotmap with the court icon, collapsed by default (%s)' % (i0 and {k: i0[k] for k in ('open', 'title', 'icon')}))
        page.click('[data-child]:not([hidden]) .clp:has-text("Season Shotmap") .clp-h'); page.wait_for_selector('[data-child]:not([hidden]) .shz', timeout=8000)
        page.wait_for_timeout(400)
        i = page.evaluate(SHM_INFO)
        n = page.evaluate("(async () => { const d = await RV.playerShots('nba', '3945274'); return d.list.length; })()")
        check(i['pills'] == ['Made', 'Total', 'Missed'] and i['sel'] == ['Total'], where + ' player: Made, Total, Missed with Total picked (%s %s)' % (i['pills'], i['sel']))
        lv = sorted(int(c[5:]) for c in i['levels'] if c.startswith('shm-h'))
        check(i['heat'] == n and len(lv) == n and lv[0] <= 2 and lv[-1] >= lv[0] + 2, where + ' player: one heat spot per shot (%s of %s), a lone shot cool and a crowd hotter (levels %s to %s)' % (i['heat'], n, lv[:1], lv[-1:]))
        check(i['zones'] == ['cornerL', 'baseL', 'paint', 'baseR', 'cornerR', 'top', 'wingL', 'top3', 'wingR'] and len(i['labels']) == 9 and all(re.match(r'^(\d+\.\d%|-)$', x) for x in i['labels']), where + ' player: nine zones in percent (%s)' % i['labels'])
        check(i['icons'] == 3 and i['iconOn'] == ['Field goal percent'] and i['key'] == 6, where + ' player: three value icons, percent on, six step legend (%s)' % i['iconOn'])
        check(i['cap'] == 'The colors represent the players shooting average compared to the league average by each area.' and i['tip'] == 'Tap image or icons to swap values', where + ' player: caption and tip (%s / %s)' % (i['cap'], i['tip']))
        check(i['neutral'] and set(i['steps']) == {'shz-0'} and any(re.match(r'^From \d+ games?$', x) for x in i['notes']), where + ' player: one game of league data: neutral zones, said so, and the From N games note (%s %s)' % (i['notes'], set(i['steps'])))
        check(i['tipRatio'] >= 4.5 and i['zoneRatio'] >= 4.5 and i['labelPx'] >= 12 and i['over'] <= 0 and 240 <= i['courtW'] <= 256, where + ' player: tip %.1f:1, zone label %.1f:1, label %.1f px, court %d wide, no overflow' % (i['tipRatio'], i['zoneRatio'], i['labelPx'], i['courtW']))
        page.click('[data-child]:not([hidden]) .shm-modes .spl-i:has-text("Made")'); page.wait_for_timeout(150)
        mk = page.evaluate(SHM_INFO)
        check(0 < mk['heat'] < n and mk['sel'] == ['Made'], where + ' player: Made shows fewer spots (%s of %s)' % (mk['heat'], n))
        page.click('[data-child]:not([hidden]) .shz-b[aria-label="Made and attempts"]'); page.wait_for_timeout(150)
        m2 = page.evaluate(SHM_INFO)
        check(all(re.match(r'^\d+/\d+$', x) for x in m2['labels']), where + ' player: the made icon swaps labels to made/attempts (%s)' % m2['labels'])
        page.click('[data-child]:not([hidden]) .shz-court'); page.wait_for_timeout(150)
        m3 = page.evaluate(SHM_INFO)
        check(m3['iconOn'] == ['Share of shots'] and abs(sum(float(x[:-1]) for x in m3['labels']) - 100) < 0.6, where + ' player: a tap on the court moves to share of shots, adding to 100 (%s)' % m3['labels'])
        page.click('[data-child]:not([hidden]) .shm-modes .spl-i:has-text("Total")'); page.click('[data-child]:not([hidden]) .shz-b[aria-label="Field goal percent"]'); page.wait_for_timeout(150)
        page.evaluate("document.querySelector('[data-child]:not([hidden]) .clp.is-open').scrollIntoView()"); page.wait_for_timeout(200)
        page.screenshot(path=out + 'player-390-%s.png' % theme)
        page.evaluate("window.scrollBy(0, 400)"); page.wait_for_timeout(150)
        page.screenshot(path=out + 'player-390-%s-zones.png' % theme)
        # game (round 6 AC: Sofascore's Team Event Shotmap on Statistics): open, the same zone court per team, the period
        # pills narrow the shots (made/attempts per zone: a quarter holds fewer than the game)
        go(page, '#game/nba/401909952/shots'); page.wait_for_selector('[data-child] .shz', timeout=8000); page.wait_for_timeout(300)
        TES = "(() => { const c = document.querySelector('[data-child]:not([hidden]) .tes'); return { open: c.querySelector('.tes-h').getAttribute('aria-expanded') === 'true', title: c.querySelector('.tes-t').textContent.trim(), courts: [...c.querySelectorAll('.tes-c')].map(x => [x.querySelectorAll('.shz-z').length, [...x.querySelectorAll('.shz-t')].map(e => e.textContent.trim())]) }; })()"
        page.click('[data-child]:not([hidden]) .tes-c[data-side=away] .shz-b >> nth=1'); page.wait_for_timeout(150)
        g = page.evaluate(TES)
        att = lambda c: sum(int(z.split('/')[1]) for z in c[1] if re.match(r'^\d+/\d+$', z))
        check(g['open'] and g['title'] == 'Team Event Shotmap' and len(g['courts']) == 2 and all(c[0] == 9 for c in g['courts']) and all(att(c) > 0 for c in g['courts']), where + ' game: Team Event Shotmap open, nine zones a team (%s)' % [att(c) for c in g['courts']])
        page.click('[data-child]:not([hidden]) .sts-bar .seg-i >> nth=1'); page.wait_for_timeout(200)
        g2 = page.evaluate(TES)
        check(all(0 < att(g2['courts'][i]) < att(g['courts'][i]) for i in [0, 1]), where + ' game: Q1 shows the first quarter\'s shots only (%s of %s)' % ([att(c) for c in g2['courts']], [att(c) for c in g['courts']]))
        page.screenshot(path=out + 'game-390-%s.png' % theme)
        page.click('[data-child]:not([hidden]) .sts-bar .seg-i >> nth=0'); page.wait_for_timeout(150)
        page.evaluate("document.querySelector('[data-child] .shz').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(150)
        page.screenshot(path=out + 'game-390-%s-zones.png' % theme)
        tr = page.evaluate(TEXT_RULES)
        check(not tr['dash'] and not tr['betting'], where + ' game: text rules (%s)' % tr)
        errors_clear(log, where)
        ctx.close()
    # ?fx=real: the saved answers; the shot feeds may be out of reach here, the page still draws without errors
    ctx = browser.new_context(viewport={'width': 390, 'height': 844})
    log = []
    page = new_page(ctx, log)
    page.goto(BASE.replace('fx=1', 'fx=real') + '#player/nba/3945274')
    page.wait_for_timeout(4000)
    has = page.evaluate("!!document.querySelector('[data-child] .clp-h')")
    if page.evaluate("[...document.querySelectorAll('[data-child] .clp')].some((c) => /Shotmap/.test(c.textContent))"):
        page.click('[data-child]:not([hidden]) .clp:has-text("Season Shotmap") .clp-h'); page.wait_for_timeout(2500)
    check(page.evaluate("!!document.querySelector('[data-child] .sh')"), '[r5 shotmap fx=real] the player page draws (shotmap card %s)' % has)
    check(not [l for l in log if not l.startswith('external request') and 'ERR_FAILED' not in l and 'Failed to load resource' not in l], '[r5 shotmap fx=real] no page errors: %s' % log[:3])
    ctx.close()


def r6_leagues_switch(browser):
    """Round 6, stream AA (Ray, Dec 6), round 11 (Ray, Dec 7): the bar is Games, Leagues, For you, Watch. No GAMES / LEAGUES
    switch: the Leagues tab is the old LEAGUES side. Leagues shows the strip's league directly: Standings,
    Leaders, Injuries (pro), News, Bracket, Recruits (college) as pills, reopening on the last one used; with All a short
    league list whose rows pick the league. The strip's league is one shared choice (prefs.league). College Standings
    opens on AP Top 25 / Coaches / Conferences. The Games card head's name opens Leagues, its chevron only closes the card.
    The old Stats addresses land on the Leagues tab with Leagues lit. 390 light and dark."""
    T = "main > section[data-tab=today]"
    TL = "main > section[data-tab=leagues]"
    LT = "#tabbar a[data-tab=leagues]"
    GT = "#tabbar a[data-tab=today]"
    for theme in ['light', 'dark']:
        tag = '[r6 leagues 390 %s]' % theme
        shots = '/home/claude/audit/r6-shots/aa/'
        os.makedirs(shots, exist_ok=True)
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme=theme)
        ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify('%s')) } catch (e) {}" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page)
        bar = page.evaluate("[...document.querySelectorAll('#tabbar a')].map(a => [a.dataset.tab, a.querySelector('.tab-label').textContent, !!a.querySelector('svg path, svg circle, svg rect')])")
        check([b[1] for b in bar] == ['Games', 'Leagues', 'For you', 'Watch'] and [b[0] for b in bar] == ['today', 'leagues', 'foryou', 'watch'] and all(b[2] for b in bar), tag + ' the bar: Games, Leagues, For you, Watch with icons (%s)' % bar)
        sw = page.evaluate("[!!document.querySelector('main .gsw'), !!document.querySelector('%s .dr5'), !!document.querySelector('%s .rh-strip .ls')]" % (T, T))
        check(sw == [False, True, True], tag + ' round 11: no GAMES / LEAGUES switch; the strip and the day row (%s)' % sw)
        page.screenshot(path=shots + 'games-390-%s.png' % theme)
        # the Games card head: the name (with >) opens LEAGUES, the chevron only closes the card
        hd = page.evaluate("""(() => { const h = document.querySelector('%s .lc--one[aria-label=NBA] .lc-h--link'); if (!h) return null; const a = h.querySelector('a.lc-hl'); const t = h.querySelector('button.lc-tog');
          return { href: a && a.getAttribute('href'), go: !!(a && a.querySelector('.lc-go')), name: a && a.querySelector('.lc-t').textContent, tog: !!t, tw: t ? t.getBoundingClientRect().width : 0, th: t ? t.getBoundingClientRect().height : 0, ah: a ? a.getBoundingClientRect().height : 0 }; })()""" % T)
        check(hd and hd['href'] == '#league/nba' and hd['go'] and hd['name'] == 'NBA' and hd['tog'] and hd['tw'] >= 40 and hd['th'] >= 44 and hd['ah'] >= 44, tag + ' NBA head: name with > links to Leagues, a 40 x 44 px chevron button (round 12 B: beside the 40 x 44 pin) (%s)' % hd)
        page.click(T + ' .lc--one[aria-label=NBA] .lc-tog'); page.wait_for_timeout(250)
        shut = page.evaluate("[location.hash, document.querySelectorAll('%s .lc--one[aria-label=NBA] .gr').length, document.querySelector('%s .lc--one[aria-label=NBA] .lc-tog').getAttribute('aria-expanded')]" % (T, T))
        check(shut[0] == '#today' and shut[1] == 0 and shut[2] == 'false', tag + ' the chevron closes the card and stays on Games (%s)' % shut)
        page.click(T + ' .lc--one[aria-label=NBA] .lc-tog'); page.wait_for_timeout(200)
        page.click(T + ' .lc--one[aria-label=NBA] .lc-hl'); settle(page)
        s = state(page)
        check(s['hash'] == '#league/nba' and s['visible'] == ['leagues'] and s['current'] == ['leagues'], tag + ' the NBA name opens the Leagues tab on NBA, Leagues lit (%s)' % s)
        page.goto(BASE + '#today'); settle(page)
        page.click(T + ' .ls-i[data-lk=all]'); page.wait_for_timeout(200)
        # Leagues with All: the league list (the strip's choice is shared)
        page.click(LT); settle(page)
        L = page.evaluate("""(() => ({ hash: location.hash, rows: [...document.querySelectorAll('%s .lgl-r')].map(r => [r.querySelector('.lgl-nm').textContent, r.getAttribute('href'), Math.round(r.getBoundingClientRect().height), r.classList.contains('is-sub')]),
          sel: (document.querySelector('%s .ls-i[aria-selected=true]') || {}).dataset ? document.querySelector('%s .ls-i[aria-selected=true]').dataset.lk : null, day: !!document.querySelector('%s .dr5'), over: document.documentElement.scrollWidth - document.documentElement.clientWidth }))()""" % (TL, TL, TL, TL))
        check(L['hash'] == '#leagues' and L['sel'] == 'all' and not L['day'], tag + ' Leagues with All: #leagues, no day row (%s)' % L)
        check([r[0] for r in L['rows']] == ['NBA', 'WNBA', 'Unrivaled', 'NCAAM', 'NCAAW', 'High school recruits'] and all(r[2] >= 44 for r in L['rows']) and [r[0] for r in L['rows'] if r[3]] == ['Unrivaled'] and L['over'] <= 0,
              tag + ' the league list: NBA, WNBA, Unrivaled under it, NCAAM, NCAAW, High school recruits (%s)' % L['rows'])
        page.screenshot(path=shots + 'leagues-all-390-%s.png' % theme)
        page.click(TL + ' .lgl-r[data-league=nba]'); settle(page)
        page.wait_for_selector(TL + ' .lgs .sb-r')
        N = page.evaluate("""(() => ({ hash: location.hash, strip: document.querySelector('%s .ls-i[aria-selected=true]').dataset.lk, pills: [...document.querySelectorAll('%s .lgs > .spl .spl-i')].map(b => b.textContent.trim()),
          on: [...document.querySelectorAll('%s .lgs > .spl .spl-i[aria-selected=true]')].map(b => b.textContent.trim()), rows: document.querySelectorAll('%s .lgs .sb-r').length,
          ph: Math.round(document.querySelector('%s .lgs > .spl .spl-i').getBoundingClientRect().height), pref: (JSON.parse(localStorage.getItem('hw:app:prefs') || '{}')).league,
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth }))()""" % (TL, TL, TL, TL, TL))
        check(N['hash'] == '#league/nba' and N['strip'] == 'nba' and N['pref'] == 'nba', tag + ' a list row picks that league in the strip (shared choice) (%s)' % N)
        check(N['pills'] == ['Standings', 'Leaders', 'Injuries', 'News', 'Bracket'] and N['on'] == ['Standings'] and N['rows'] > 10 and N['ph'] == 32 and N['over'] <= 0, tag + ' NBA: its sections as 32 px pills, no Overview or Games, Standings first (%s)' % N)
        page.screenshot(path=shots + 'leagues-nba-standings-390-%s.png' % theme)
        page.click(TL + ' .lgs > .spl .spl-i:has-text("Leaders")'); settle(page)
        page.wait_for_selector(TL + ' .lgs .lz-nm')
        check(page.evaluate("[location.hash, localStorage.getItem('rivl:leagues:section')]") == ['#league/nba/stats', 'stats'], tag + ' Leaders: its address, remembered')
        page.screenshot(path=shots + 'leagues-nba-leaders-390-%s.png' % theme)
        # Games keeps the league (one shared choice); back on Leagues, Leaders again
        page.click(GT); settle(page)
        g = page.evaluate("[document.querySelector('%s .ls-i[aria-selected=true]').dataset.lk, !!document.querySelector('%s .dr5')]" % (T, T))
        check(g == ['nba', True], tag + ' Games shows NBA in the strip (%s)' % g)
        page.goto(BASE + '#leagues'); settle(page)
        r = page.evaluate("[location.hash, document.querySelector('%s .ls-i[aria-selected=true]').dataset.lk, [...document.querySelectorAll('%s .lgs > .spl .spl-i[aria-selected=true]')].map(b => b.textContent.trim())]" % (TL, TL))
        check(r == ['#leagues', 'nba', ['Leaders']], tag + ' #leagues opens on the strip\'s league and the last section used (%s)' % r)
        # the strip on LEAGUES: NCAAM, college sections; Standings opens on the polls
        page.click(TL + ' .ls-i[data-lk=ncaam]'); settle(page)
        c = page.evaluate("[location.hash, [...document.querySelectorAll('%s .lgs > .spl .spl-i')].map(b => b.textContent.trim())]" % TL)
        check(c[0] == '#league/ncaam' and c[1] == ['Standings', 'Leaders', 'News', 'Bracket', 'Recruits'], tag + ' NCAAM: Recruits, no Injuries (%s)' % c)
        page.click(TL + ' .lgs > .spl .spl-i:has-text("Standings")'); settle(page)
        page.wait_for_selector(TL + ' .lgs .pol-r')
        P = page.evaluate("""(() => { const sub = [...document.querySelectorAll('%s .lgs-b .spl-i')]; const rows = [...document.querySelectorAll('%s .pol-r')];
          return { pills: sub.map(b => b.textContent.trim()), on: sub.filter(b => b.getAttribute('aria-selected') === 'true').map(b => b.textContent.trim()), title: (document.querySelector('%s .pol .lz-t') || {}).textContent,
            rows: rows.length, ranks: rows.map(r => r.querySelector('.pol-n').textContent.trim()).slice(0, 3), logo: rows.every(r => r.querySelector('.logo')), team: rows.every(r => r.querySelector('.pol-nm').textContent.trim()),
            rec: rows.every(r => /^[0-9]+-[0-9]+$/.test(r.querySelector('.pol-rec').textContent.trim())), pts: rows.filter(r => /[0-9]/.test(r.querySelector('.pol-pts').textContent)).length, mv: rows.every(r => r.querySelector('.pol-mv')),
            arrows: rows.filter(r => r.querySelector('.pol-mv.is-up .gly, .pol-mv.is-down .gly')).length, h: Math.min(...rows.map(r => r.getBoundingClientRect().height)) }; })()""" % (TL, TL, TL))
        check(P['pills'] == ['AP Top 25', 'Coaches', 'Conferences'] and P['on'] == ['AP Top 25'] and P['title'] == 'AP Top 25', tag + ' college Standings: AP Top 25, Coaches, Conferences, the AP poll first (%s)' % P)
        check(P['rows'] >= 5 and P['ranks'] == ['1', '2', '3'] and P['logo'] and P['team'] and P['rec'] and P['pts'] == P['rows'] and P['mv'] and P['arrows'] >= 1 and P['h'] >= 44, tag + ' poll rows: rank, logo, team, record, points, a movement arrow (%s)' % P)
        page.screenshot(path=shots + 'leagues-ncaam-ap-390-%s.png' % theme)
        page.click(TL + ' .lgs-b .spl-i:has-text("Coaches")'); page.wait_for_timeout(300)
        check(page.evaluate("(document.querySelector('%s .pol .lz-t') || {}).textContent" % TL) == 'Coaches Poll', tag + ' Coaches shows the Coaches Poll')
        page.click(TL + ' .lgs-b .spl-i:has-text("Conferences")'); page.wait_for_timeout(500)
        check(page.evaluate("document.querySelectorAll('%s .lgs .sb-r').length" % TL) > 5, tag + ' Conferences shows the conference tables')
        page.screenshot(path=shots + 'leagues-ncaam-conf-390-%s.png' % theme)
        # the shared choice: Games opens on it after a reload, Settings' Open Games on reads it
        page.goto(BASE + '#today'); settle(page)
        check(page.evaluate("document.querySelector('%s .ls-i[aria-selected=true]').dataset.lk" % T) == 'ncaam', tag + ' Games opens on the strip\'s last league')
        page.goto(BASE + '#settings'); settle(page)
        v = page.evaluate("((document.getElementById('set-league') || {}).textContent || '').trim()")
        check('NCAAM' in v or "Men's college" in v or 'college' in v.lower(), tag + ' Settings: Open Games on shows the strip\'s league (%s)' % v)
        page.goto(BASE + '#today'); settle(page)
        page.click(T + ' .ls-i[data-lk=all]'); page.wait_for_timeout(200)
        # old addresses land on the Leagues tab (rewritten in place), Leagues lit
        for old, new in [('#stats', '#leagues'), ('#stats/ncaam', '#league/ncaam/stats'), ('#stats/nba/ast', '#league/nba/stats/ast'), ('#record/wnba', '#league/wnba/standings'),
                         ('#record', '#leagues/standings'), ('#standings', '#leagues/standings'), ('#stats/unrivaled', '#unr'), ('#stats/injuries', '#leagues/injuries'), ('#league/nba/media', '#league/nba/news')]:
            page.goto(BASE + old); settle(page)
            s = state(page)
            lit = 'today' if new == '#unr' else 'leagues'   # the Unrivaled hub is a page under Games
            check(s['hash'] == new and s['current'] == [lit], tag + ' %s lands on %s with %s lit (%s)' % (old, new, lit, s))
        page.goto(BASE + '#today'); settle(page)
        page.click(T + ' .ls-i[data-lk=all]'); page.wait_for_timeout(200)   # an address's league became the shared choice: back to All
        page.goto(BASE + '#stats/injuries'); settle(page)
        hs = page.evaluate("[...document.querySelectorAll('%s .lgl-r')].map(a => a.getAttribute('href'))" % TL)
        check(hs == ['#league/nba/injuries', '#league/wnba/injuries'], tag + ' #stats/injuries with All picks NBA or WNBA (%s)' % hs)
        # High school recruits: commitments, stories and the rankings, Boys / Girls
        page.goto(BASE + '#stats/recruits'); settle(page)
        page.wait_for_selector(TL + ' .sr')
        g0 = page.evaluate("[...document.querySelectorAll('%s .card-t')].map(e => e.textContent).find(t => /class of/.test(t)) || null" % TL)
        page.click(TL + ' .pill:has-text("Girls")'); page.wait_for_timeout(500)
        g1 = page.evaluate("[...document.querySelectorAll('%s .card-t')].map(e => e.textContent).find(t => /class of/.test(t)) || null" % TL)
        check(g0 and g1 and g0.startswith('Boys') and g1.startswith('Girls'), tag + ' High school recruits: Boys then Girls rankings (%s, %s)' % (g0, g1))
        page.screenshot(path=shots + 'leagues-hs-recruits-390-%s.png' % theme)
        # every NBA section and a full list: no overflow
        for sec in ['/standings', '/stats', '/injuries', '/news', '/bracket', '/stats/rating']:
            page.goto(BASE + '#league/nba' + sec); settle(page); page.wait_for_timeout(600)
            over = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            check(over <= 0, tag + ' #league/nba%s: no overflow (%d)' % (sec, over))
            page.screenshot(path=shots + 'league-nba%s-390-%s.png' % (sec.replace('/', '-'), theme))
        rows = page.evaluate("document.querySelectorAll('[data-child] .lz-r').length")
        check(rows >= 30 and state(page)['current'] == ['leagues'], tag + ' a full RIVL rating list, a child page under Leagues (%d)' % rows)
        page.goto(BASE + '#league/ncaam/recruits'); settle(page)
        page.wait_for_selector(TL + ' .sr')
        t = page.evaluate("[...document.querySelectorAll('%s .card-t')].map(e => e.textContent).find(t => /class of/.test(t)) || null" % TL)
        check(t and t.startswith('Boys'), tag + ' NCAAM Recruits: the boys class rankings (%s)' % t)
        tr = page.evaluate(TEXT_RULES)
        check(not tr['dash'] and not tr['betting'], tag + ' text rules (%s)' % tr)
        errors_clear(log, tag)
        ctx.close()


def r5_x(browser):
    """Round 5, stream X (Ray's Sofascore feedback): the league strip in the band (all five at 360 without scrolling, no
    counts), the bottom bar out of view on every child page and back on the tab roots, its capsule sliding to a new tab,
    Following's header back on any scroll up, Watch with no search band, and the Unrivaled hub's look on Games: a grey
    card head band with a chevron that closes the card, one-line rows in regular weight with a hairline between them
    (Games, Following, team schedule)."""
    for w, theme in [(360, 'light'), (390, 'dark')]:
        tag = '[r5 x %d %s]' % (w, theme)
        ctx = browser.new_context(viewport={'width': w, 'height': 760}, device_scale_factor=2, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(400)
        st = page.evaluate("""(() => { const row = document.querySelector('[data-tab=today] .rh .rh-strip .ls'); const it = [...row.querySelectorAll('.ls-i')];
          return { n: it.length, labels: it.map(i => i.querySelector('.ls-l').textContent), digits: it.filter(i => /[0-9]/.test(i.textContent)).length,
            inView: it.every(i => { const r = i.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.width > 0; }), scroll: row.scrollWidth - row.clientWidth,
            logos: it.filter(i => i.querySelector('.ls-m svg.ls-ball, .ls-m .ls-lg img')).length, sel: it.filter(i => i.getAttribute('aria-selected') === 'true').map(i => i.textContent.trim()),
            pillRow: document.querySelectorAll('[data-tab=today] .pills--lg').length,
            flush: Math.abs(it[0].getBoundingClientRect().bottom - document.querySelector('[data-tab=today] .rh-strip').getBoundingClientRect().bottom) }; })()""")   # round 10: the strip is the band's sliding piece
        check(st['n'] == 5 and st['labels'] == ['All', 'NBA', 'WNBA', 'NCAAM', 'NCAAW'] and st['digits'] == 0 and st['inView'] and st['scroll'] <= 0 and st['logos'] == 5,
              tag + ' the strip: five leagues, each a mark (round 12 B: the real league logo, All the filled ball) and its name, no counts, all in view without scrolling %s' % st)
        check(st['sel'] == ['All'] and st['pillRow'] == 0 and st['flush'] <= 1, tag + ' All selected on a tab flush with the band bottom; no grey pill row %s' % st)
        page.click('[data-tab=today] .ls-i[data-lk=ncaam]'); page.wait_for_timeout(300)
        check(state(page)['hash'] == '#today/ncaam' and page.evaluate("document.querySelector('[data-tab=today] .ls-i[aria-selected=true]').dataset.lk") == 'ncaam', tag + ' a tap on NCAAM picks it')
        page.click('[data-tab=today] .ls-i[data-lk=all]'); page.wait_for_timeout(300)   # round 6 AA: the strip's choice is kept (shared), back to All
        # round 10: a team schedule is the one game row family: names on one line in regular weight (a final's winner
        # bold), 20 px logos, a hairline between rows, no record line, nothing past the row, a W or L chip at the right
        for h in ['#team/nba/13/games']:   # Games and Following: r7_rows
            go(page, h); page.wait_for_timeout(500)
            r = page.evaluate("""(() => { const rows = [...document.querySelectorAll('[data-child]:not([hidden]) .sch-l .gr')];
              const names = rows.flatMap(r => [...r.querySelectorAll('.gr-n')]); const lh = (e) => parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.3;
              return { rows: rows.length, two: names.filter(e => e.getBoundingClientRect().height > lh(e) * 1.4).map(e => e.textContent.trim()),
                bold: names.filter(e => !e.closest('.is-won') && +getComputedStyle(e).fontWeight > 400).map(e => e.textContent.trim()),
                won: names.filter(e => e.closest('.is-won')).map(e => +getComputedStyle(e).fontWeight),
                recs: rows.filter(r => r.querySelector('.mr-rec, .sr-rec')).length,
                lines: rows.filter(r => r.previousElementSibling && r.previousElementSibling.matches('.gr')).filter(r => !/inset/.test(getComputedStyle(r).boxShadow)).length,
                logos: [...new Set(rows.flatMap(r => [...r.querySelectorAll('.gr-tm .logo')]).map(e => Math.round(e.getBoundingClientRect().width)))],
                chips: rows.filter(r => r.classList.contains('gr--final')).map(r => (r.querySelector('.gr-wl') || {}).textContent || ''),
                inside: rows.every(r => r.scrollWidth <= r.clientWidth + 1 && [...r.querySelectorAll('.gr-tm, .gr-scs, .gr-wl')].every(c => c.getBoundingClientRect().left >= r.getBoundingClientRect().left - 0.5 && c.getBoundingClientRect().right <= r.getBoundingClientRect().right + 0.5)) }; })()""")
            check(r['rows'] > 0 and not r['two'] and r['logos'] and min(r['logos']) >= 20 and r['inside'], '%s %s: names on one line, 20 px logos, nothing past the row %s' % (tag, h, r))
            check(not r['bold'] and r['won'] and min(r['won']) >= 700 and r['recs'] == 0, '%s %s: names in regular weight (a final\'s winner bold), no record line %s' % (tag, h, r))
            check(r['lines'] == 0 and r['chips'] and all(c in ('W', 'L') for c in r['chips']), '%s %s: a hairline between rows; every final has its W or L chip %s' % (tag, h, r))
        # the card head band with a chevron that closes the card
        go(page, '#today'); page.wait_for_timeout(400)
        hb = page.evaluate("""(() => { const c = [...document.querySelectorAll('[data-tab=today] .lc--one')].find(x => x.querySelector('.lc-t').textContent === 'NBA'); const h = c.querySelector('.lc-h--band');
          return { band: !!h, bg: h ? getComputedStyle(h).backgroundColor : '', card: getComputedStyle(c).backgroundColor, w: h ? +getComputedStyle(h.querySelector('.lc-t')).fontWeight : 0, k: h ? (h.querySelector('.lc-k') || {}).textContent : '',
            chev: !!(h && h.querySelector('.lc-chev')), rows: c.querySelectorAll('.sr, .gr').length, sub: c.querySelectorAll('.lc-sc').length }; })()""")
        check(hb['band'] and hb['bg'] != hb['card'] and hb['w'] >= 700 and hb['k'] == 'USA' and hb['chev'] and hb['rows'] > 0 and hb['sub'] == 0, tag + ' the NBA card head: a grey band, bold name, USA at the right, a chevron %s' % hb)
        page.click('[data-tab=today] .lc--one[aria-label=NBA] .lc-tog'); page.wait_for_timeout(300)   # round 6 AA: the chevron is its own button (the name opens LEAGUES)
        shut = page.evaluate("(() => { const c = [...document.querySelectorAll('[data-tab=today] .lc--one')].find(x => x.querySelector('.lc-t').textContent === 'NBA'); return [c.querySelector('.lc-tog').getAttribute('aria-expanded'), c.querySelectorAll('.sr, .gr').length, document.querySelectorAll('[data-tab=today] .lc--one .gr').length, location.hash]; })()")
        check(shut[0] == 'false' and shut[1] == 0 and shut[2] > 0 and shut[3] == '#today', tag + ' the chevron closes that card only %s' % shut)
        page.click('[data-tab=today] .lc--one[aria-label=NBA] .lc-tog'); page.wait_for_timeout(300)
        # the bar: out of view on every child page, back on a tab root
        for h in ['#game/nba/401910201', '#team/nba/13', '#player/nba/3945274', '#compare/nba/3945274', '#league/nba/stats/pts', '#bracket/nba', '#article/nba/990101', '#settings', '#search', '#unr']:
            go(page, h); page.wait_for_timeout(450)
            b = page.evaluate("(() => { const n = document.getElementById('tabbar'); const r = n.getBoundingClientRect(); const hit = document.elementFromPoint(innerWidth / 2, innerHeight - 30); return { vis: getComputedStyle(n).visibility, top: Math.round(r.top), vh: innerHeight, hit: !!(hit && hit.closest('#tabbar')) }; })()")
            check(b['vis'] == 'hidden' and b['top'] >= b['vh'] and not b['hit'], '%s %s: no bottom bar on a child page %s' % (tag, h, b))
        for h in ['#today', '#league/nba', '#following', '#foryou', '#watch']:   # round 11: Leagues and For you are tabs (#following opens For you)
            go(page, h); page.wait_for_timeout(450)
            b = page.evaluate("(() => { const n = document.getElementById('tabbar'); const r = n.getBoundingClientRect(); return { vis: getComputedStyle(n).visibility, bottom: Math.round(r.bottom), vh: innerHeight }; })()")
            check(b['vis'] == 'visible' and b['bottom'] <= b['vh'], '%s %s: the bar is back on a tab root %s' % (tag, h, b))
        # Watch: no search band
        go(page, '#watch'); page.wait_for_timeout(300)
        check(page.evaluate("!document.querySelector('[data-tab=watch] .topb, [data-tab=watch] .topb-sf, [data-tab=watch] [href=\"#search\"]')"), tag + ' Watch has no search band')
        # For you (round 10's Following; round 11 F: no league pills here, they live in the Edit sheet): the search row and
        # the view pills For you / Popular stay pinned on the way down and up
        go(page, '#foryou'); page.wait_for_timeout(900)
        hd = """(() => { const h = document.querySelector('[data-tab=foryou] .fy-head'), pin = h.querySelector('.rv-pin').getBoundingClientRect();
          return { pinTop: Math.round(pin.top), tabs: h.querySelectorAll('.rv-pin [role=tab]').length, slides: h.querySelectorAll('[data-slide]').length, y: Math.round(scrollY) }; })()"""
        page.mouse.move(w / 2, 500)
        for _ in range(4):
            page.mouse.wheel(0, 160); page.wait_for_timeout(120)
        page.wait_for_timeout(400)
        down = page.evaluate(hd)
        check(down['pinTop'] == 0 and down['tabs'] == 2 and down['slides'] == 0 and down['y'] > 300, tag + ' For you: scrolling down keeps the search row and the For you / Popular pills pinned %s' % down)
        page.mouse.wheel(0, -60); page.wait_for_timeout(500)
        up = page.evaluate(hd)
        check(up['pinTop'] == 0 and up['tabs'] == 2, tag + ' For you: and on the way up %s' % up)
        errors_clear(log, tag)
        ctx.close()
    # the capsule slides to the new tab (motion allowed)
    ctx = browser.new_context(viewport={'width': 390, 'height': 760}, is_mobile=True, has_touch=True)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(400)
    page.evaluate("window.__cap = []; new MutationObserver(() => { const g = document.querySelector('#tabbar .bar-cap'); if (g) window.__cap.push(g.getAnimations().length); }).observe(document.getElementById('tabbar'), { childList: true })")
    page.tap('#tabbar a[data-tab=leagues]'); page.wait_for_timeout(600)
    cap = page.evaluate("[window.__cap, document.querySelectorAll('#tabbar .bar-cap, #tabbar .is-capin').length]")
    check(cap[0] and cap[0][0] >= 1 and cap[1] == 0, '[r5 x] a tab tap slides the capsule to the new tab, then the copy goes %s' % cap)
    errors_clear(log, '[r5 x motion]')
    ctx.close()


# ---------- round 6, stream AC: Sofascore's game page ----------
R6_TABS = "[...document.querySelectorAll('[data-child]:not([hidden]) .mh-tabs [role=tab]')].map(e => e.textContent.trim())"
def r6_game(browser):
    """Round 6, stream AC: the game page copies Sofascore's (a.mp4 0:40 to 2:00): tabs Details, Lineup, Box score,
    Statistics, Play-by-play, Standings, Games (old addresses still open their section); Details: the Time left chart,
    the court card with dots, the quarter table, scoring plays by quarter, Compare teams, Event info, Where to watch, Team
    form and the extras; Box score: team switch, Detailed view, Legend, Starter badges, the ratings note, Injuries and
    suspensions; Statistics: pills, rings, bars, Team Event Shotmap; Games: away | H2H | home with filters and streaks;
    timeouts under the header logos when ESPN sends them; Compare teams. No odds or votes. Screenshots 390 light and dark."""
    out = '/home/claude/audit/r6-shots/ac/'
    os.makedirs(out, exist_ok=True)
    V = '[data-child]:not([hidden]) '
    for theme in ['light', 'dark']:
        t = '[r6 game 390 %s]' % theme
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, reduced_motion='reduce')
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        # the live game with ESPN's timeouts (the capture of a live summary carries them; the fixture gets them here)
        ctx.add_init_script("""(() => { const add = () => { const G = window.RVFIX && RVFIX.vm && RVFIX.vm.game; const g = G && G['nba/401910201'];
          if (g && g.header && !g.header.timeouts) g.header.timeouts = { away: { left: 3, total: 7 }, home: { left: 5, total: 7 } }; else if (!g) setTimeout(add, 5); }; add(); })()""")
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#game/nba/401909952'); settle(page); page.wait_for_timeout(300)
        tabs = page.evaluate(R6_TABS)
        check(tabs == ['Details', 'Lineup', 'Box score', 'Statistics', 'Play-by-play', 'Standings', 'Games'], t + ' final: Sofascore\'s tabs in order (%s)' % tabs)
        D = page.evaluate("""(() => { const r = document.querySelector('[data-child]:not([hidden]) .stack'); const kids = [...r.children].map(e => e.getAttribute('aria-label') || e.className.split(' ').slice(-1)[0]);
          return { kids, wp: !!r.querySelector('.gwp .gwp-a'), slides: [...r.querySelectorAll('.ct-s')].map(e => e.dataset.slide), dots: r.querySelectorAll('.ct-dot').length,
            sq: [...r.querySelectorAll('.gsq-h')].map(e => [e.textContent.trim(), e.getAttribute('aria-expanded')]), sqRows: r.querySelectorAll('.gsq-r').length,
            cmp: (r.querySelector('.cmpb-a') || r.querySelector('section[aria-label="Team comparison"] .card-ha') || {}).hash || null, ev: [...r.querySelectorAll('.evi .evi-t')].map(e => e.textContent.trim()), evHref: (r.querySelector('.evi-lk') || {}).hash || null,
            tv: [...r.querySelectorAll('.wtw .evi-t')].map(e => e.textContent.trim()), text: r.innerText }; })()""")
        check(D['wp'], t + ' Details opens with the Time left chart')
        check('summary' not in D['slides'] and D['slides'][0] in ('form', 'standings'), t + ' the court card has no Game summary slide (round 11: it repeated the header) (%s)' % D['slides'])
        check({'scoring', 'general', 'leaders', 'lead'} <= set(D['slides']) and D['dots'] == len(D['slides']), t + ' court card: scoring, general, leaders, time in lead, one dot each (%s, %d dots)' % (D['slides'], D['dots']))
        check(len(D['sq']) == 4 and D['sq'][0][0].startswith('Q4 124 - 114') and all(x[1] == 'false' for x in D['sq']), t + ' scoring plays by quarter on a final, every quarter closed (round 11: reference, not a first read) (%s)' % D['sq'])
        check(D['cmp'] == '#compare-teams/nba/13/1', t + ' Compare teams links the two teams (%s)' % D['cmp'])
        check(D['ev'][0] == 'Basketball, USA, NBA' and D['evHref'] == '#league/nba' and 'State Farm Arena' in D['ev'] and 'Atlanta, GA' in D['ev'], t + ' Event info: league with its link, arena, city (%s)' % D['ev'])
        check(D['tv'] == ['Spectrum Sports Net', 'Spectrum Sports Net +'], t + ' Where to watch: the broadcasters (%s)' % D['tv'])
        check(not re.search(r'(?i)\b(odds|spread|moneyline|bet|gambl|vote|who will win)', D['text']), t + ' no odds, no votes')
        order = [k for k in D['kids'] if k in ('Player of the game', 'Top performers', 'Scoring by quarter', 'Game flow', 'Team comparison', 'Play-by-play', 'Scoring plays', 'Game card', 'Event info')]
        check(order == ['Player of the game', 'Top performers', 'Scoring by quarter', 'Game flow', 'Team comparison', 'Play-by-play', 'Scoring plays', 'Game card', 'Event info'], t + ' final Details in the round 11 order (%s)' % order)
        page.screenshot(path=out + 'details-final-%s.png' % theme, full_page=True)
        # the carousel: a dot tap moves to its slide
        page.click(V + '.ct-dot >> nth=2'); page.wait_for_timeout(300)
        cur = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .ct-dot')].findIndex(d => d.getAttribute('aria-current') === 'true')")
        check(cur == 2, t + ' a dot tap shows its slide (%s)' % cur)
        page.screenshot(path=out + 'court-slide3-%s.png' % theme)
        # old addresses still open their sections
        for old, want in [('summary', 'Details'), ('plays', 'Play-by-play'), ('shots', 'Statistics'), ('stats', 'Statistics'), ('meetings', 'Games'), ('h2h', 'Games'), ('play-by-play', 'Play-by-play')]:
            go(page, '#game/nba/401909952/' + old)
            sel = page.evaluate("(document.querySelector('[data-child]:not([hidden]) .mh-tabs [aria-selected=true]') || {}).textContent")
            check((sel or '').strip() == want, t + ' #.../%s opens %s (%s)' % (old, want, sel))
        # Box score
        go(page, '#game/nba/401909952/box')
        B = page.evaluate("""(() => { const r = document.querySelector('[data-child]:not([hidden]) .bx'); const q = (s) => [...r.querySelectorAll(s)];
          return { sw: q('.bx-swi').map(e => e.getAttribute('aria-checked')), heads: q('thead th').map(e => e.textContent.trim()), rows: q('tbody tr').length, starters: q('.bx-st').length,
            sub: (r.querySelector('.bx-s') || {}).textContent, note: (r.querySelector('.bx-note') || {}).textContent, scroll: getComputedStyle(r.querySelector('.bx-nm')).position,
            inj: !!document.querySelector('[data-child]:not([hidden]) section[aria-label="Injuries and suspensions"]') }; })()""")
        check(B['sw'] == ['false', 'true', 'false'], t + ' box score: away | both | home, both picked (%s)' % B['sw'])
        check(B['heads'][1:] == ['SR', 'PTS', 'REB', 'AST'] and B['heads'][0].startswith('Legend'), t + ' box score: Legend, SR, PTS, REB, AST (%s)' % B['heads'])
        check(B['starters'] == 10 and B['rows'] >= 20 and re.match(r'^\d+ (Guard|Forward|Center)', (B['sub'] or '').strip()), t + ' box score: ten Starter badges, number and position (%s, %s)' % (B['starters'], B['sub']))
        check('Ratings reflect a player' in (B['note'] or '') and B['scroll'] == 'sticky' and B['inj'], t + ' box score: the ratings note, the name column pinned, Injuries and suspensions')
        page.screenshot(path=out + 'box-%s.png' % theme, full_page=True)
        page.click(V + '.bx-tg'); page.wait_for_timeout(200)
        wide = page.evaluate("(() => { const s = document.querySelector('[data-child]:not([hidden]) .bx-sc'); return { heads: s.querySelectorAll('thead th').length, over: s.scrollWidth > s.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()")
        check(wide['heads'] >= 15 and wide['over'] and wide['page'] <= 0, t + ' Detailed view: every column, scrolled inside the card (%s)' % wide)
        page.evaluate("document.querySelector('[data-child]:not([hidden]) .bx-sc').scrollLeft = 200"); page.wait_for_timeout(100)
        page.screenshot(path=out + 'box-detailed-%s.png' % theme)
        page.click(V + '.bx-swi >> nth=0'); page.wait_for_timeout(200)
        n1 = page.evaluate("document.querySelectorAll('[data-child]:not([hidden]) .bx tbody tr').length")
        check(0 < n1 < B['rows'], t + ' the away logo shows one team (%d of %d rows)' % (n1, B['rows']))
        page.click(V + '.bx-tg'); page.click(V + '.bx-swi >> nth=1'); page.wait_for_timeout(100)
        # Statistics
        go(page, '#game/nba/401909952/statistics')
        St = page.evaluate("""(() => { const r = document.querySelector('[data-child]:not([hidden]) .stack'); const q = (s) => [...r.querySelectorAll(s)];
          return { pills: q('.sts-bar .seg-i').map(e => e.textContent.trim()), rings: q('.rgp').map(e => e.innerText.replace(/\\s+/g, ' ').trim()), bars: q('.cb-r').map(e => e.dataset.stat),
            best: q('.cb-v.is-best').length, courts: q('.tes .shz').length, cap: (r.querySelector('.tes .shm-cap') || {}).textContent }; })()""")
        check(St['pills'] == ['ALL', 'Q1', 'Q2', 'Q3', 'Q4'], t + ' Statistics: ALL and the quarters (%s)' % St['pills'])
        check(len(St['rings']) == 4 and St['rings'][0].startswith('19/23 83% Free throws 74% 17/23'), t + ' Statistics: four ring pairs, made/attempts outside (%s)' % St['rings'][:1])
        check(St['bars'][:8] == ['rebounds', 'defensiveRebounds', 'offensiveRebounds', 'assists', 'turnovers', 'steals', 'blocks', 'fouls'] and 'timeLed' in St['bars'] and 'biggestLead' in St['bars'] and St['best'] >= 6, t + ' Statistics: comparison bars, the leader highlighted (%s)' % St['bars'])
        check(St['courts'] == 2 and 'teams shooting' in (St['cap'] or ''), t + ' Team Event Shotmap: a zone court per team and the caption')
        page.screenshot(path=out + 'statistics-%s.png' % theme, full_page=True)
        page.click(V + '.sts-bar .seg-i >> nth=1'); page.wait_for_timeout(200)
        q1 = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .rgp')].map(e => e.innerText.replace(/\\s+/g, ' ').trim())")
        check(q1 != St['rings'] and len(q1) == 4, t + ' Q1: the rings read the first quarter (%s)' % q1[:1])
        page.click(V + '.sts-bar .seg-i >> nth=0')
        # Games
        go(page, '#game/nba/401909952/games')
        G = page.evaluate("""(() => { const r = document.querySelector('[data-child]:not([hidden]) .stack'); const q = (s) => [...r.querySelectorAll(s)];
          return { sw: q('.gm-sw .bx-swi').map(e => e.textContent.trim() || e.getAttribute('aria-label')), on: q('.gm-sw [aria-checked=true]').map(e => e.textContent.trim()), cks: q('.gm-ck').map(e => e.textContent.trim()),
            cards: q('.card-t').map(e => e.textContent.trim()), rows: q('.gxh-l > *').length, rec: (r.querySelector('.h2r') || {}).innerText }; })()""")
        check(G['on'] == ['H2H'] and G['cks'] == ['At Hawks', 'This competition'], t + ' Games: H2H picked, the two filters (%s, %s)' % (G['on'], G['cks']))
        check('Head-to-head' in G['cards'] and 'Meetings' in G['cards'] and G['rows'] >= 2, t + ' Games: the record and the meetings (%s, %d rows)' % (G['cards'], G['rows']))
        page.screenshot(path=out + 'games-h2h-%s.png' % theme, full_page=True)
        page.click(V + '.gm-ck >> nth=0'); page.wait_for_timeout(200)
        n2 = page.evaluate("document.querySelectorAll('[data-child]:not([hidden]) .gxh-l > *').length")
        check(n2 < G['rows'], t + ' "At Hawks" keeps only the games in Atlanta (%d of %d)' % (n2, G['rows']))
        page.click(V + '.gm-ck >> nth=0')
        page.click(V + '.gm-sw .bx-swi >> nth=0'); page.wait_for_timeout(400)
        side = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .card-t')].map(e => e.textContent.trim())")
        check('Recent games' in side or 'Los Angeles Lakers' in side, t + ' the Lakers logo shows their recent games (%s)' % side)
        page.screenshot(path=out + 'games-team-%s.png' % theme, full_page=True)
        # live: timeouts under the logos, tabs, the chart up to now
        go(page, '#game/nba/401910201')
        L = page.evaluate("""(() => { const r = document.querySelector('[data-child]:not([hidden])'); return { to: [...r.querySelectorAll('.mh .to')].map(e => [e.querySelectorAll('.to-b').length, e.querySelectorAll('.to-b.is-on').length, e.getAttribute('aria-label')]),
          now: !!r.querySelector('.gwp-now') }; })()""")
        check(L['to'] == [[7, 3, '3 timeouts left'], [7, 5, '5 timeouts left']], t + ' live: timeouts left under each logo (%s)' % L['to'])
        check(L['now'], t + ' live: the chart marks now')
        page.screenshot(path=out + 'details-live-%s.png' % theme)
        go(page, '#game/nba/401909952')
        check(page.evaluate("document.querySelectorAll('[data-child]:not([hidden]) .mh .to').length") == 0, t + ' a final has no timeout bars')
        # before tip
        go(page, '#game/nba/401910203')
        tabs = page.evaluate(R6_TABS)
        check(tabs[0] == 'Details' and tabs[-1] == 'Games' and 'Box score' not in tabs and 'Play-by-play' not in tabs, t + ' before tip: Details ... Games (%s)' % tabs)
        pre = page.evaluate("(() => { const r = document.querySelector('[data-child]:not([hidden]) .stack'); return { cal: !!r.querySelector('.evi-cal'), wp: !!r.querySelector('.gwp'), text: r.innerText }; })()")
        check(pre['cal'] and not pre['wp'] and not re.search(r'(?i)\b(odds|vote|who will win)', pre['text']), t + ' before tip: Add to calendar, no chart, no vote')
        page.screenshot(path=out + 'details-pre-%s.png' % theme, full_page=True)
        # Compare teams
        go(page, '#compare-teams/nba/13/1')
        C = page.evaluate("""(() => { const r = document.querySelector('[data-child]:not([hidden]) .ctx'); if (!r) return null; return { cards: [...r.querySelectorAll('.pcx-card')].map(e => e.dataset.card),
          rows: r.querySelectorAll('.pcx-r').length, best: r.querySelectorAll('.pcx-v.is-best').length, names: [...r.querySelectorAll('.pcx-name')].map(e => e.textContent.trim()), rs: r.querySelectorAll('.pcx-rs').length }; })()""")
        check(C and C['cards'] == ['summary', 'offense', 'rebounds', 'defense', 'other'] and C['rows'] >= 10 and C['rs'] == 2 and C['names'][0] == 'Los Angeles Lakers', t + ' Compare teams: logos, names, Regular season, the five cards (%s)' % C)
        page.screenshot(path=out + 'compare-teams-%s.png' % theme, full_page=True)
        errors_clear(log, t)
        ctx.close()


def r6_foryou(browser):
    """Round 6 AB: the For you tab (#foryou), Sofascore's Never Miss. ?fx=1 and ?fx=real, 390 light and dark: the band
    and the pills For you / Popular (round 11 F: the Following lists left the pills); a two-column grid of today's game
    tiles (league mark, two logos, the score or tip time), then the feed's cards (clips in a sideways row, stories as
    cards; never ads or betting words); For you puts followed teams' games first; a tile opens its game; a clip opens
    Watch on that clip, not the top of the feed; 44 px targets, 4.5:1 text, no sideways overflow, no errors."""
    t = '[r6 foryou]'
    V = 'main > section:not([hidden]) '
    shots = '/home/claude/audit/r6-shots/ab/'
    os.makedirs(shots, exist_ok=True)
    GRID = """(() => { const g = document.querySelector('main > section:not([hidden]) .fy-grid'); if (!g) return null;
      const cells = [...g.children].map((c) => { const r = c.getBoundingClientRect(); return { k: c.classList.contains('fy-g') ? 'g' : '?',
        w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), mine: c.classList.contains('is-mine'), live: c.classList.contains('is-live'), lg: c.dataset.league || null, txt: c.textContent.replace(/\\s+/g, ' ').trim() }; });
      const feed = [...document.querySelectorAll('main > section:not([hidden]) .fd-w')].map((w) => w.dataset.kind);
      return { gw: Math.round(g.getBoundingClientRect().width), cells, feed, words: (document.querySelector('main > section:not([hidden]) .fd-feed') || { textContent: '' }).textContent }; })()"""
    SMALL = """(() => { const out = []; document.querySelectorAll('main > section:not([hidden]) .fy a, main > section:not([hidden]) .fy button').forEach((e) => {
      const r = e.getBoundingClientRect(); if (!r.width) return; let h = r.height; const a = getComputedStyle(e, '::after'); if (a && a.content !== 'none') { h = Math.max(h, r.height + 2 * Math.max(0, -parseFloat(a.top) || 0)); }
      if (Math.min(r.width, h) < 43.5 && !e.closest('.topb') && !e.closest('.lu') && !e.matches('.sc-show')) out.push((e.className || e.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(h)); }); return out; })()"""
    for fx in ['1', 'real']:
        base = BASE if fx == '1' else BASE.replace('fx=1', 'fx=real')
        for theme in ['light', 'dark']:
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce', color_scheme=theme)
            log = []
            page = new_page(ctx, log)
            tag = '%s fx=%s %s' % (t, fx, theme)
            page.goto(base + '#foryou'); settle(page)
            page.wait_for_selector(V + '.fy-grid .fy-g', timeout=15000); page.wait_for_selector(V + '.fd-feed .fd-w', timeout=15000); page.wait_for_timeout(600)
            st = state(page)
            check(st['visible'] == ['foryou'] and page.locator(V + '.fy-head .topb-sf').count() == 1, '%s #foryou shows the For you root with the search band (%s)' % (tag, st['visible']))
            pills = page.locator(V + '.fy-pills .pill').all_inner_texts()
            check(pills == ['For you', 'Popular'], '%s round 11 F pills: For you, Popular (%s)' % (tag, pills))
            G = page.evaluate(GRID)
            games = [c for c in G['cells'] if c['k'] == 'g']
            half = (G["gw"] - 16 - 8) / 2
            check(games and len(games) == len(G['cells']) and all(abs(c['w'] - half) <= 2 and c['h'] == 100 for c in games), '%s game tiles sit two to a row, 100 tall (round 7: 40 px logos), games only (%s)' % (tag, [(c['w'], c['h']) for c in games[:3]]))
            if fx == '1':
                for i in range(12):
                    page.evaluate('scrollTo(0, document.documentElement.scrollHeight)'); page.wait_for_timeout(150)
                G = page.evaluate(GRID)
                check('clips' in G['feed'] and 'story' in G['feed'] and 'recap' in G['feed'], '%s clips, stories and recaps are cards of the feed (%s)' % (tag, G['feed'][:12]))
                mine = [c['mine'] for c in games]
                check(mine and mine[0] and mine == sorted(mine, reverse=True), '%s For you: followed teams\' games come first (%s)' % (tag, mine))
                page.evaluate('scrollTo(0, 0)'); page.wait_for_timeout(300)
            words = ' '.join(c['txt'] for c in G['cells']) + ' ' + G['words']
            check(not re.search(r'\b(odds|spread|moneyline|o/u|parlay|sponsored|vote|votes)\b', words, re.I), tag + ' no betting words, no ads, no votes')
            check(state(page)['overflow'] <= 0, tag + ' no sideways overflow')
            small = page.evaluate(SMALL)
            check(not small, '%s every target is 44 px or more (%s)' % (tag, small[:4]))
            low = page.evaluate(CONTRAST)
            check(not low, '%s text at 4.5:1 or more (%s)' % (tag, low[:4]))
            page.screenshot(path=shots + 'foryou-%s-390-%s.png' % (fx, theme))
            page.screenshot(path=shots + 'foryou-%s-390-%s-full.png' % (fx, theme), full_page=True)
            # Popular: biggest games, no followed-first rule, no follows row
            page.click(V + '.fy-pills .pill[data-view=popular]'); page.wait_for_timeout(400)
            G2 = page.evaluate(GRID)
            check(G2 and any(c['k'] == 'g' for c in G2['cells']) and page.evaluate('location.hash') == '#foryou/popular' and page.locator(V + '.fd-fol').count() == 0, '%s Popular shows the biggest games, no follows row' % tag)
            page.screenshot(path=shots + 'popular-%s-390-%s.png' % (fx, theme))
            page.click(V + '.fy-pills .pill[data-view=foryou]'); page.wait_for_timeout(300)
            # a tile opens its game
            g = page.locator(V + '.fy-g').first; want = g.get_attribute('href')
            g.click(); settle(page)
            check(page.evaluate('location.hash') == want and state(page)['page'] == 'game', '%s a tile opens its game (%s)' % (tag, want))
            page.go_back(); settle(page); page.wait_for_timeout(300)
            # a clip opens Watch on that clip
            if page.locator(V + '.fd-cl-i').count():
                c = page.locator(V + '.fd-cl-i').nth(min(1, page.locator(V + '.fd-cl-i').count() - 1)); cid = c.get_attribute('data-clip')
                c.scroll_into_view_if_needed(); c.click(); settle(page); page.wait_for_timeout(700)
                on = page.evaluate("""(() => { const p = document.querySelector('section[data-tab="watch"] .wp'); if (!p) return null; const i = Math.round(p.scrollTop / (p.clientHeight || 1));
                  const s = p.querySelectorAll('.wv')[i]; return { i, title: s ? s.getAttribute('aria-label') : null, hash: location.hash }; })()""")
                want_t = page.evaluate("(id) => { const a = document.querySelector('section[data-tab=\"foryou\"] .fd-cl-i[data-clip=\"' + id + '\"]'); return a ? a.getAttribute('aria-label').replace(/^Play clip: /, '') : null; }", cid)
                check(on and on['hash'] == '#watch/' + cid and on['title'] == want_t, '%s a clip opens Watch on that clip, at #watch/<clip id> (round 10) (%s, %s)' % (tag, on, want_t))
                page.screenshot(path=shots + 'clip-watch-%s-390-%s.png' % (fx, theme))
            elif fx == '1':
                check(False, tag + ' the fixture feed has a clip row')
            errors_clear([x for x in log if not (fx == 'real' and 'status of 404' in x)], tag)   # fx=real: earlier days' scoreboards are not in the capture
            ctx.close()
    # nothing followed: For you says how to start, still shows the big games
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    page = new_page(ctx, [])
    page.goto(BASE + '#today'); settle(page)
    page.evaluate("RV.follows.all = () => ({ teams: [], players: [], clubs: [] })")
    page.goto(BASE + '#foryou'); settle(page); page.wait_for_selector(V + '.fy-grid .fy-g', timeout=15000)
    check(page.locator(V + '.fy-note .fy-btn').count() == 1 and page.locator(V + '.fd-fol').count() == 0, t + ' nothing followed: a Find teams note (no follows row), then the biggest games')
    page.screenshot(path=shots + 'foryou-none-390-light.png')


def r6_following(browser):
    """Round 6 AD: Following copies Sofascore's Favorites (round 11 F: on For you, the follows row and the Edit sheet with
    My teams, My players, My leagues; tile grids with a filled star at the top right and an Add tile that opens Search on
    that kind; Trending lists with outlined stars); the dead links fixed (a video card opens that clip in Watch, Settings
    My teams / My players, the recruit class card, no bell on game, team and player headers); the game and team headers
    link to the league; the Unrivaled hub's words."""
    t = '[r6 following]'
    V = 'main > section:not([hidden]) '
    ED = '.ov .fy-ed '
    TAB = ED + '.fy-ed-p [role=tab]'   # round 11 F: Following's lists are the Edit sheet's
    for theme in ['light', 'dark']:
        tag = '%s %s' % (t, theme)
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce', color_scheme=theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#following')
        settle(page)
        fo = page.evaluate("[location.hash, document.documentElement.dataset.page, (document.querySelector('%s.fy-pills [aria-selected=true]') || {}).textContent, !!document.querySelector('%s.fd-fol')]" % (V, V))
        check(fo == ['#foryou', 'foryou', 'For you', True], '%s #following moves to For you, the follows row on top (%s)' % (tag, fo))
        page.click(V + '.fd-fol-e'); page.wait_for_selector(ED + '.fw-grid')
        check(page.locator(TAB).all_inner_texts() == ['My teams', 'My players', 'My leagues'], '%s the Edit sheet: My teams, My players, My leagues (%s)' % (tag, page.locator(TAB).all_inner_texts()))
        for i, kind, chip, pop in [('teams', 'team', 'Teams', 'Trending teams'), ('players', 'player', 'Players', 'Trending players')]:
            if page.locator('.ov .fy-ed').count() == 0:
                page.click(V + '.fd-fol-e'); page.wait_for_selector(ED + '.fw-grid')
            page.click(TAB + '[data-view=%s]' % i); page.wait_for_selector(ED + '.fw-pop .fw-row'); page.wait_for_timeout(200)
            g = page.evaluate("""(() => { const q = (s) => [...document.querySelectorAll('.ov .fy-ed ' + s)];
              const tiles = q('.fw-grid .fw-tile'); const last = tiles[tiles.length - 1];
              const starAtTopRight = q('.fw-grid .fw-tile:not(.fw-tile--add)').every(c => { const r = c.getBoundingClientRect(); const s = c.querySelector('.fw-star.is-on').getBoundingClientRect(); return s.right >= r.right - 4 && s.top <= r.top + 4; });
              const cols = new Set(tiles.map(c => Math.round(c.getBoundingClientRect().left))).size;
              return { n: tiles.length, cols, starAtTopRight, add: last && last.classList.contains('fw-tile--add') ? last.textContent.trim() : null,
                heads: q('.fw-st-t').map(e => e.textContent.trim()), pop: q('.fw-pop .fw-row').length, popOff: q('.fw-pop .fw-star:not(.is-on)').length }; })()""")
            check(g['n'] >= 2 and g['cols'] == 2 and g['starAtTopRight'] and g['add'] == 'Add', '%s %s: a two-column grid, filled star at the top right of each tile, Add last (%s)' % (tag, chip, g))
            check(pop in g['heads'] and g['pop'] >= 3 and g['popOff'] == g['pop'], '%s %s: %s with outlined stars (%s)' % (tag, chip, pop, g))
            page.click(ED + '.fw-add'); page.wait_for_selector('[data-child]:not([hidden]) .ss-page'); page.wait_for_timeout(300)   # round 12 Q2: Search is a full page
            on = page.evaluate("(() => { const c = [...document.querySelectorAll('[data-child]:not([hidden]) .ss-chip')].find(e => e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true' || e.classList.contains('is-on')); return c ? c.textContent.trim() : null; })()")
            check(on == chip, '%s Add on %s opens Search on %s (%s)' % (tag, chip, chip, on))
            page.go_back(); settle(page); page.wait_for_timeout(350)
        if page.locator('.ov .fy-ed').count() == 0:
            page.click(V + '.fd-fol-e'); page.wait_for_selector(ED + '.fw-grid')
        page.click(TAB + '[data-view=leagues]'); page.wait_for_selector(ED + '.fw-grid .fw-add')
        check(page.locator(ED + '.fw-grid .fw-tile--add').count() == 1 and 'Trending leagues' in page.locator(ED + '.fw-st-t').all_inner_texts(), tag + ' Leagues: followed league tiles, Add, Trending leagues')
        page.screenshot(path='/home/claude/audit/r6-shots/ad/t-leagues-%s.png' % theme)
        page.click('.ov .sheet-done'); page.wait_for_selector('.ov', state='detached')
        check(state(page)['overflow'] <= 0, tag + ' no sideways overflow')
        errors_clear(log, tag)
        ctx.close()

    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    # a video card opens the clip that was tapped, in Watch, playing
    for h in ['#player/nba/3945274/media', '#team/nba/13/media', '#league/nba/news']:
        page.goto(BASE + h); settle(page)
        V6 = '[data-child]:not([hidden]), main > section:not([hidden])'   # #league/<lk>/news is the Games tab's LEAGUES side (round 6 AA)
        page.wait_for_selector(':is(%s) a[href^="#watch/"] >> nth=2' % V6)
        hrefs = page.evaluate("[...document.querySelectorAll(':is(%s) a[href^=\"#watch\"]')].map(a => a.getAttribute('href'))" % V6)
        check(hrefs and all(re.match(r'^#watch/[A-Za-z0-9]+$', x) for x in hrefs), '%s %s: every video card links to its clip (%s)' % (t, h, hrefs[:3]))
        want = hrefs[2]
        page.click(':is(%s) a[href="%s"] >> nth=0' % (V6, want)); page.wait_for_timeout(1500)
        w = page.evaluate("""(() => { const el = document.querySelector('section[data-tab=watch] .wp'); const slides = [...el.querySelectorAll('.wv')]; const on = el.querySelector('.wv.is-on'); const v = on && on.querySelector('video');
          return { hash: location.hash, idx: slides.indexOf(on), at: Math.round(el.scrollTop / (el.clientHeight || 1)), vid: v ? v.dataset.id : null, tab: [...document.querySelectorAll('#tabbar [aria-current=page]')].map(a => a.dataset.tab) }; })()""")
        check(w['hash'] == want and w['idx'] == w['at'] and w['vid'] == want.split('/')[1] and w['tab'] == ['watch'], '%s %s: the tapped clip shows and plays in Watch (%s)' % (t, h, w))
        page.go_back(); settle(page)
    page.goto(BASE + '#game/nba/401910203'); settle(page)
    hl = page.evaluate("[...document.querySelectorAll('[data-child] a.hl')].map(a => a.getAttribute('href'))")
    check(all(x.startswith('#watch/') for x in hl), '%s game highlights link to their clips (%s)' % (t, hl[:3]))
    # no bell on game, team, player headers; the competition and scope lines link to the league
    for h, sel, want in [('#game/nba/401910201', '.mh-note a.mh-comp', '#league/nba'), ('#team/nba/13', '.sh-sub a', '#league/nba'), ('#team/ncaaw/2579', '.sh-sub a', '#league/ncaaw'), ('#player/nba/3945274', None, None)]:
        page.goto(BASE + h); settle(page); page.wait_for_timeout(300)
        check(page.locator('[data-child] [aria-label=Notifications]').count() == 0, '%s %s: no bell until alerts exist' % (t, h))
        if sel and sel.startswith('.mh') and page.locator('[data-child] .mh.gh--live').count():
            # round 7 (Ray): a live game's header has no date and no competition line (Sofascore); Details carries the league
            check(page.locator('[data-child] .mh-date, [data-child] .mh-comp').count() == 0, '%s %s: live header without the date or competition line' % (t, h))
        elif sel:
            a = page.locator('[data-child] ' + sel).first
            box = a.bounding_box()
            check(a.get_attribute('href') == want and box and box['height'] >= 43.5, '%s %s: the header line links to %s, 44 px to tap (%s)' % (t, h, want, box))
            a.click(); settle(page)
            check(state(page)['page'] in ('league', 'leagues') and page.evaluate('location.hash').startswith(want), '%s %s: the link opens the league (round 11: the Leagues tab)' % (t, h))
    # Settings My teams / My players
    page.goto(BASE + '#settings'); settle(page)
    links = page.evaluate("[document.querySelector('#set-teams').getAttribute('href'), document.querySelector('#set-players').getAttribute('href')]")
    check(links == ['#foryou/teams', '#foryou/players'], '%s Settings My teams / My players open For you My teams / My players (%s)' % (t, links))
    page.click('#set-players'); settle(page); page.wait_for_selector(ED + '.fw-grid'); page.wait_for_timeout(300)
    check(page.locator(TAB + '[aria-selected=true]').inner_text() == 'My players' and page.evaluate('location.hash') == '#foryou', t + ' My players lands on For you with the Edit sheet on My players (round 11 F)')
    page.click('.ov .sheet-done'); page.wait_for_selector('.ov', state='detached')
    # the recruit class card opens the college league's Recruits on that class
    page.goto(BASE + '#recruit/girls/2028/sydney-douglas'); settle(page)
    page.click('[data-child] [role=tab]:has-text("Rankings")'); page.wait_for_timeout(300)
    page.click('[data-child] a[href="#league/ncaaw/recruits"]'); settle(page); page.wait_for_timeout(800)
    cls = page.evaluate("[...document.querySelectorAll('[data-child] .card-t')].map(e => e.textContent.trim()).filter(x => /class of/.test(x))")
    check(page.evaluate('location.hash') == '#league/ncaaw/recruits' and cls and '2028' in cls[0], '%s the recruit class card opens NCAAW Recruits on the class of 2028 (%s)' % (t, cls))
    # Unrivaled hub: the standard header, the app's words, old words still open their tab
    page.goto(BASE + '#unr'); settle(page)
    tabs = page.locator('[data-child] .sh-tabs [role=tab]').all_inner_texts()
    check(tabs == ['Overview', 'Games', 'Standings', 'Teams', 'Players'] and page.locator('[data-child] header.sh .sh-star').count() == 1, '%s Unrivaled hub: dark header with the star, tabs %s' % (t, tabs))
    page.evaluate("history.replaceState({ ...(history.state || {}), section: 'table' }, '')"); page.goto(BASE + '#today'); page.go_back(); settle(page)
    check(page.locator('[data-child] .sh-tabs [aria-selected=true]').inner_text() == 'Standings', t + ' the old word Table still opens Standings')
    # team and player: Stats and News, old words still open them
    for h, want in [('#team/nba/13/statistics', 'Stats'), ('#team/nba/13/media', 'News'), ('#team/nba/13/news', 'News'), ('#player/nba/3945274/videos', 'News'), ('#player/nba/3945274/news', 'News')]:
        page.goto(BASE + h); settle(page)
        check(page.locator('[data-child] .sh [role=tab][aria-selected=true]').inner_text().strip() == want, '%s %s opens %s' % (t, h, want))
    errors_clear(log, t)
    ctx.close()


def r7_rows(browser):
    """Round 7 (Ray, Dec 6), the band green since round 12 (B): the band and status bar; the GAMES / LEAGUES switch in the band; Sofascore's stacked rows
    on Games and Following (time over state at the left, teams stacked, scores stacked, a live score in the text colour
    and the clock in red); the red mark when a team scores; Live on hides the day pill; 12 px pills; For you pills clear
    the band and the league mark has no disc; no story circles on Following; a live header has no date; one rating card."""
    t = '[r7]'
    for theme in ['light', 'dark']:
        tag = '%s %s' % (t, theme)
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, color_scheme=theme)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(400)
        g = page.evaluate("""(() => { const R = document.querySelector('[data-tab=today]'); const cs = (e) => getComputedStyle(e);
          const rows = [...R.querySelectorAll('.lc--one .gr')]; const live = R.querySelector('.gr--live');
          const band = R.querySelector('.topb'), strip = R.querySelector('.rh-strip'), sw = R.querySelector('.rh-sw'), gsw = R.querySelector('.gsw'), cap = R.querySelector('.gsw-i[aria-selected=true]');
          return { rows: rows.length, stacked: rows.every(r => r.querySelectorAll('.gr-tm').length === 2 && r.querySelector('.gr-when')),
            liveSc: live ? cs(live.querySelector('.gr-v')).color : null, liveSt: live ? cs(live.querySelector('.gr-st')).color : null, ink: live ? cs(live.querySelector('.gr-n')).color : cs(R.querySelector('.lc-t')).color,
            band: cs(band).backgroundColor, swIn: !!sw && Math.abs(sw.getBoundingClientRect().top - strip.getBoundingClientRect().bottom) < 1, swBg: sw ? cs(sw).backgroundColor : '', page: cs(document.body).backgroundColor,
            stripBg: strip ? cs(strip).backgroundColor : '', track: gsw ? Math.round(gsw.getBoundingClientRect().height) : 0, capH: cap ? Math.round(cap.getBoundingClientRect().height) : 0, capBg: cap ? cs(cap).backgroundColor : '',
            pill: parseFloat(cs(R.querySelector('.livep')).fontSize), pillH: Math.round(R.querySelector('.livep').getBoundingClientRect().height),
            meta: (document.querySelector('meta[name=theme-color]') || {}).content }; })()""")
        check(g['rows'] > 0 and g['stacked'], '%s Games: stacked rows (%s)' % (tag, g))
        check(g['liveSc'] is None or (g['liveSc'] == g['ink'] and g['liveSt'] != g['liveSc']), '%s a live score is the row\'s text colour (round 12 B: white on the glow), the clock red (%s)' % (tag, g))
        band = 'rgb(14, 90, 62)' if theme == 'light' else 'rgb(11, 74, 51)'
        check(g['band'] == band and g['meta'] == g['band'] and g['stripBg'] == g['band'], '%s the green band (round 12 B) with the league strip in it, the status bar the same green (%s)' % (tag, g))
        check(g['track'] == 0 and g['capH'] == 0 and not g['swIn'], '%s round 11: no GAMES / LEAGUES switch under the band (Leagues is a tab) (%s)' % (tag, g))
        check(g['pill'] == 12 and g['pillH'] == 32, '%s pills 32 tall with 12 px text (%s)' % (tag, g))
        page.click('[data-tab=today] .livep'); page.wait_for_timeout(300)
        check(page.locator('[data-tab=today] .dsw').count() == 0, tag + ' Live on: no day pill')
        page.click('[data-tab=today] .livep'); page.wait_for_timeout(300)
        check(page.locator('[data-tab=today] .dsw').count() == 1, tag + ' Live off: the day pill is back')
        # a team scores: the row turns red and the score is boxed (the next draw with a higher score)
        f = page.evaluate("""(async () => { const m = await import('./core/scoreflash.js'); const a = m.scored('t7', 'home', '10'); const b = m.scored('t7', 'home', '10'); const c = m.scored('t7', 'home', '12'); const d = m.scored('t7', 'home', '12'); return [a, b, c, d]; })()""")
        check(f == [False, False, True, True], '%s a score that goes up is marked, the first sight is not (%s)' % (tag, f))
        page.goto(BASE + '#foryou'); settle(page); page.wait_for_timeout(400)
        y = page.evaluate("""(() => { const R = document.querySelector('[data-tab=foryou]'); const b = R.querySelector('.topb').getBoundingClientRect(); const p = R.querySelector('.fy-pills .pill, .fy-pills [role=tab]').getBoundingClientRect();
          const mk = R.querySelector('.fy-mk'); return { gap: Math.round(p.top - b.bottom), disc: mk ? getComputedStyle(mk).backgroundColor : 'none' }; })()""")
        check(y['gap'] >= 8 and y['disc'] in ('none', 'rgba(0, 0, 0, 0)'), '%s For you: the pills clear the band, no disc behind the league logo (%s)' % (tag, y))
        page.goto(BASE + '#following'); settle(page); page.wait_for_timeout(400)
        check(page.locator('[data-tab=foryou] .fw-circles').count() == 0, tag + ' For you (Following\'s lists): no story circles')
        errors_clear(log, tag)
        ctx.close()
    ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today'); settle(page)
    href = page.evaluate("(document.querySelector('[data-tab=today] .gr--live') || {}).getAttribute ? document.querySelector('[data-tab=today] .gr--live').getAttribute('href') : null")
    if href:
        page.goto(BASE + href); settle(page); page.wait_for_timeout(500)
        h = page.evaluate("({ date: document.querySelectorAll('[data-child]:not([hidden]) .mh-date').length, meta: (document.querySelector('meta[name=theme-color]') || {}).content })")
        check(h['date'] == 0 and h['meta'] and h['meta'] not in ('rgb(14, 90, 62)', 'rgb(11, 74, 51)'), '%s a live game: no date in the header, the status bar takes the header colour, not the band (%s)' % (t, h))
    page.goto(BASE + '#player/nba/3945274'); settle(page); page.wait_for_timeout(600)
    r = page.evaluate("({ cards: [...document.querySelectorAll('[data-child]:not([hidden]) .card-t')].map(e => e.textContent.trim()).filter(x => /rating|traits/i.test(x)), rt: !!document.querySelector('[data-child]:not([hidden]) .trc-rt') })")
    check(r['cards'] == ['RIVL rating'] and r['rt'], '%s the player page has one RIVL rating card with the traits in it (%s)' % (t, r))
    errors_clear(log, t)
    ctx.close()



R10_ROUTES = ['#today', '#today/ncaam', '#following', '#team/nba/13', '#team/nba/13/games', '#team/ncaam/150/games', '#player/nba/3945274',
              '#player/nba/3945274/games', '#game/nba/401909952/games', '#unr', '#article/nba/990101', '#league/nba/games']
R10_ROWS = r"""(() => { const root = [...document.querySelectorAll('main > section:not([hidden]), [data-child]:not([hidden])')];
  const q = (s) => root.flatMap(r => [...r.querySelectorAll(s)]);
  const rows = q('.gr'); const clear = (c) => /rgba\(0, 0, 0, 0\)|transparent/.test(c);
  return { rows: rows.length, old: document.querySelectorAll('.mr, .sr--h, .sr--c, .bg-row, .nc, .pgl-r').length,
    games: q('[data-game]').filter(e => !e.matches('.gr') && !e.closest('.gr') && !e.closest('.fy-g, .fy-grid, .rtc, .mh, .gh, .cl-d')).map(e => e.className.toString().slice(0, 30)),
    filled: rows.flatMap(r => [...r.querySelectorAll('.gr-v')]).filter(v => !v.classList.contains('is-hit') && !clear(getComputedStyle(v).backgroundColor)).map(v => v.textContent),
    labels: rows.filter(r => !(r.getAttribute('aria-label') || '').trim()).length,
    over: rows.filter(r => r.scrollWidth > r.clientWidth + 1).length,
    wrap: rows.flatMap(r => [...r.querySelectorAll('.gr-n, .gr-t, .gr-st')]).filter(e => e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) + 2).map(e => e.textContent),
    dash: rows.filter(r => r.classList.contains('gr--pre')).map(r => { const st = r.querySelector('.gr-st'); return st ? [st.textContent.trim(), getComputedStyle(st).color] : null; }) }; })()"""


def r10_rows(browser):
    """Round 10, stream B2: ONE game row family everywhere (Main.dc.html): every game list on every route is the stacked
    row (.gr) with an accessible label; no FotMob row (.mr), one-line row (.sr--h), old featured cards (.bg-row, .nc) or
    player log wrapper left in the DOM; no filled coloured score; a "-" in grey under a not-started time; nothing wraps or
    overflows at 360, 384 and 430 with long college names (?fx=real and ?fx=1); the score flash is a filled live box over
    the row's live tint, never on the first open of a game page (the page's own data newer than the list's)."""
    for w in [360, 384, 430]:
        for theme in (['light', 'dark'] if w == 384 else ['light']):
            tag = '[r10 rows %d %s]' % (w, theme)
            ctx = browser.new_context(viewport={'width': w, 'height': 832}, is_mobile=True, has_touch=True, color_scheme=theme)
            ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
            log = []
            page = new_page(ctx, log)
            for h in R10_ROUTES:
                page.goto(BASE + h); settle(page); page.wait_for_timeout(350)
                r = page.evaluate(R10_ROWS)
                check(r['rows'] > 0 and r['old'] == 0 and not r['games'], '%s %s: every game is the one row (.gr), nothing of the old rows (%s)' % (tag, h, r))
                check(not r['filled'] and r['labels'] == 0, '%s %s: no filled coloured score; every row has a label (%s)' % (tag, h, r))
                check(r['over'] == 0 and not r['wrap'], '%s %s: no row wraps or overflows (%s)' % (tag, h, r))
                check(state(page)['overflow'] <= 0, '%s %s: no sideways overflow' % (tag, h))
                if h == '#today':
                    dash = [d for d in r['dash'] if d]
                    check(dash and all(d[0] == '-' for d in dash) and len(set(d[1] for d in dash)) == 1, '%s a "-" in grey under every not-started time (%s)' % (tag, dash))
            if w == 384:   # Search results: the games group is the same row
                page.goto(BASE + '#search'); settle(page)
                page.fill('[data-child] .ss-in', 'lakers'); page.wait_for_timeout(1200)
                r = page.evaluate("(() => { const g = document.querySelector('[data-child] .sg[data-group=games]'); return g ? { rows: g.querySelectorAll('.gr').length, old: g.querySelectorAll('.mr, .sr').length, dated: [...g.querySelectorAll('.gr-t')].map(e => e.textContent) } : null; })()")
                check(r and r['rows'] > 0 and r['old'] == 0, '%s Search: the games group is the one row with a date line (%s)' % (tag, r))
            errors_clear(log, tag)
            ctx.close()
    # ?fx=real: real ESPN names at the narrow width
    for w in [360, 430]:
        tag = '[r10 rows real %d]' % w
        ctx = browser.new_context(viewport={'width': w, 'height': 832}, is_mobile=True, has_touch=True)
        page = ctx.new_page()
        for h in ['#today', '#team/nba/13/games', '#game/nba/401909453/games']:
            page.goto(BASE.replace('fx=1', 'fx=real') + h); page.wait_for_timeout(2200)
            r = page.evaluate(R10_ROWS)
            check(r['old'] == 0 and r['over'] == 0 and not r['wrap'] and not r['filled'], '%s %s: the one row, nothing wraps, overflows or fills (%s)' % (tag, h, r))
        ctx.close()
    # the score flash: a filled live box over the live tint; no flash on the first open of a game page
    for motion in ['no-preference', 'reduce']:
        tag = '[r10 flash %s]' % motion
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion=motion)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(400)
        page.evaluate("(() => { const T = RVFIX.vm.today.default; const g = T.leagues.find(l => l.league === 'nba').games.find(x => x.id === '401910201'); g.home.score += 3; return import(new URL('core/data.js', document.baseURI).href).then((m) => m.refresh()); })()")
        page.wait_for_timeout(250)
        f = page.evaluate("""(() => { const r = document.querySelector('[data-tab=today] .lc--one:not(.lc--following) .gr[data-game="401910201"]'); if (!r) return null; const v = r.querySelector('.gr-v.is-hit'); const cs = (e) => getComputedStyle(e);
          const root = getComputedStyle(document.documentElement); return { scored: r.classList.contains('is-scored'), hits: r.querySelectorAll('.gr-v.is-hit').length, text: v ? v.textContent : null,
            box: v ? cs(v).backgroundColor : null, ink: v ? cs(v).color : null, row: cs(r).backgroundColor, anim: v ? cs(v).animationName : null }; })()""")
        check(f and f['scored'] and f['hits'] == 1 and f['box'] == 'rgb(196, 38, 27)' and f['ink'] == 'rgb(255, 255, 255)' and f['row'] == 'rgb(253, 236, 236)', '%s a basket: the row takes the live tint, the new score sits in a filled live box with white figures (%s)' % (tag, f))
        if motion == 'reduce':
            check(f and f['anim'] == 'gr-box', '%s reduced motion: the tint and box hold, then go, with no fade (%s)' % (tag, f))
        page.wait_for_timeout(1700)
        gone = page.evaluate("(() => { const v = document.querySelector('[data-tab=today] .gr[data-game=\"401910201\"] .gr-v.is-hit'); return v ? getComputedStyle(v).backgroundColor : 'none'; })()")
        check(gone in ('none', 'rgba(0, 0, 0, 0)'), '%s the box is gone after about 1.5 s (%s)' % (tag, gone))
        # the game page's own answer is newer than the list's: opening it never flashes
        page.evaluate("(() => { const g = RVFIX.vm.game['nba/401910201']; g.header.home.score += 5; g.header.away.score += 2; })()")
        page.click('[data-tab=today] .lc--one:not(.lc--following) .gr[data-game="401910201"]'); settle(page); page.wait_for_timeout(500)
        o = page.evaluate("({ hits: document.querySelectorAll('[data-child]:not([hidden]) .gh-n.is-hit, [data-child]:not([hidden]) .gr.is-scored').length, sc: [...document.querySelectorAll('[data-child]:not([hidden]) .gh-n')].map(e => e.textContent) })")
        check(o['hits'] == 0 and len(o['sc']) == 2, '%s the first open of a game page flashes nothing (%s)' % (tag, o))
        # a basket while the page is open flashes its header score (same stream, seen just now)
        page.evaluate("(() => { const g = RVFIX.vm.game['nba/401910201']; g.header.away.score += 3; return import(new URL('core/data.js', document.baseURI).href).then((m) => m.refresh()); })()")
        page.wait_for_timeout(250)
        hh = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .gh-n.is-hit')].map(e => [e.textContent, getComputedStyle(e).backgroundColor])")
        check(len(hh) == 1 and hh[0][1] == 'rgb(196, 38, 27)', '%s a basket on the open game page boxes the header score in the filled live box (%s)' % (tag, hh))
        errors_clear(log, tag)
        ctx.close()
    # the rule itself: one stream, a value seen less than about 60 s ago; the first sight never flashes
    ctx = browser.new_context(viewport={'width': 384, 'height': 832})
    page = new_page(ctx, [])
    page.goto(BASE + '#today'); settle(page)
    u = page.evaluate("""(async () => { const m = await import('./core/scoreflash.js'); m.forgetScores(); const now = Date.now; let t = now(); Date.now = () => t;
      const out = [m.scored('g1', 'home', 10, 'list'), m.scored('g1', 'home', 12, 'page'), m.scored('g1', 'home', 12, 'list')];
      t += 61000; out.push(m.scored('g1', 'home', 15, 'list'));
      t += 30000; out.push(m.scored('g1', 'home', 17, 'list')); t += 1000; out.push(m.scored('g1', 'home', 17, 'list')); t += 1000; out.push(m.scored('g1', 'home', 17, 'list'));
      Date.now = now; return out; })()""")
    check(u == [False, False, True, False, True, True, False], '[r10 flash] a rise counts only against the same stream seen under 60 s ago; first sight never; the mark lasts about 1.5 s (%s)' % u)
    ctx.close()


R10_SPEC = {'light': {'--page': '#EEF0F4', '--card': '#FFFFFF', '--sunk': '#F3F4F7', '--hairline': '#E6E8EC', '--ink': '#1B1C20', '--ink2': '#62646B', '--live': '#C4261B', '--band': '#0E5A3E', '--accent': '#0E5A3E', '--win': '#12874F'},   # round 12 B: the green brand
            'dark': {'--page': '#0E0F12', '--card': '#1A1C20', '--sunk': '#23262B', '--hairline': '#2B2E34', '--ink': '#FFFFFF', '--ink2': '#A3A7AE', '--live': '#FF5A4D', '--band': '#0B4A33', '--accent': '#4ADE80', '--win': '#12874F'}}
R10_SCAN = r"""(() => { const BLUES = ['rgb(55, 78, 246)', 'rgb(44, 107, 237)', 'rgb(29, 95, 224)', 'rgb(15, 27, 61)', 'rgb(122, 139, 255)'];
  const SIZES = [12, 14, 16, 18, 20, 28]; const out = { blue: [], size: [] };
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.offsetParent !== null; };
  document.querySelectorAll('main section:not([hidden]) *, main [data-child]:not([hidden]) *, #tabbar *').forEach((e) => {
    if (!vis(e)) return; const c = getComputedStyle(e);
    for (const k of ['color', 'backgroundColor', 'borderTopColor', 'fill', 'stroke']) if (BLUES.some((b) => (c[k] || '').startsWith(b))) out.blue.push(e.className.toString().slice(0, 30) + ' ' + k);
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (own && !e.closest('svg')) { const fs = parseFloat(c.fontSize); const bar = !!e.closest('#tabbar');
      if (!(SIZES.includes(fs) || (bar && fs === 11))) out.size.push(e.className.toString().slice(0, 30) + ' ' + fs); } });
  out.size = [...new Set(out.size)].slice(0, 12); out.blue = [...new Set(out.blue)].slice(0, 12); return out; })()"""


def r10_system(browser):
    """Round 10 (stream A): the one system's tokens per theme, no banned blue painted anywhere, the seven text sizes (11 on
    the bottom bar only), light cards with their 1px edge, links in ink at 600, the selected pill in ink."""
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce')
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        t = '[r10 %s]' % theme
        page.goto(BASE + '#today'); settle(page)
        page.wait_for_selector('[data-tab=today] .gr')
        got = page.evaluate("(names) => Object.fromEntries(names.map((n) => [n, getComputedStyle(document.documentElement).getPropertyValue(n).trim().toUpperCase()]))", list(R10_SPEC[theme]))
        check(got == {k: v.upper() for k, v in R10_SPEC[theme].items()}, t + ' the system tokens match the brief (%s)' % got)
        bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
        check(bg == page.evaluate("(() => { const e = document.createElement('i'); e.style.color = 'var(--page)'; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; })()"), t + ' the page is the one ground (%s)' % bg)
        edge = page.evaluate("getComputedStyle(document.querySelector('[data-tab=today] .lc')).boxShadow")
        check(('1px' in edge and '225, 228, 234' in edge and '16px' in edge) if theme == 'light' else ('36, 39, 44' in edge and '20px' in edge), t + ' Games cards (round 12 B): a 1px edge and a soft shadow in light, a faint edge and a deep soft shadow in dark (%s)' % edge)
        for h in ['#today', '#following', '#game/nba/401909453', '#team/nba/13', '#player/nba/3945274', '#league/nba', '#settings']:
            go(page, h); page.wait_for_timeout(500)
            r = page.evaluate(R10_SCAN)
            check(not r['blue'], '%s %s: no banned blue painted (%s)' % (t, h, r['blue']))
            check(not r['size'], '%s %s: text only at 12, 14, 16, 18, 20 or 28 px (11 on the bottom bar) (%s)' % (t, h, r['size']))
        go(page, '#settings'); page.wait_for_timeout(300)
        sel = page.evaluate("(() => { const e = document.querySelector('[data-child] [aria-checked=true], [data-child] [aria-selected=true], [data-child] [aria-pressed=true]'); if (!e) return null; const c = getComputedStyle(e); return [c.backgroundColor, c.color]; })()")
        ink, card = page.evaluate("['--ink', '--card'].map((n) => { const e = document.createElement('i'); e.style.color = 'var(' + n + ')'; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; })")
        check(sel is not None and sel == [ink, card], t + ' the selected segment is ink with card-colour text (%s)' % sel)
        go(page, '#today'); page.wait_for_timeout(300)
        more = page.evaluate("(() => { const e = document.querySelector('[data-tab=today] .lc-more'); if (!e) return null; const c = getComputedStyle(e); return [c.color, +c.fontWeight]; })()")
        if more:
            check(more[0] == ink and more[1] >= 600, t + ' a link (More games) is ink at 600, never red or blue (%s)' % more)
        errors_clear(log, t)
        ctx.close()

def r10_headers(browser):
    """Round 10, stream B3: one header family and how the bars move. Games: on a scroll down the league strip and GAMES /
    LEAGUES slide away (transform only, by their own height), the search row and the Live / day row stay pinned with no
    strip behind them, and a clear scroll up brings them back; the same on LEAGUES. Team and player: after 700 px a compact
    bar with Back and the name stays at the top with the tab row under it. A live game: TO and 7 bars per team, fouls in
    words, no date. Bottom tabs never pile up in Back: Back from a tab root goes to Games. The bottom bar ignores a short
    reversal."""
    for theme in ['light', 'dark']:
        t = '[r10 headers %s]' % theme
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page); page.wait_for_selector('[data-tab=today] .gr'); page.wait_for_timeout(300)
        G = """(() => { const R = document.querySelector('main > section:not([hidden])'), h = R.querySelector('.rh'), rc = (e) => e ? e.getBoundingClientRect() : null;
          const pin = rc(h.querySelector('.rv-pin')), dr = rc(h.querySelector('.dr5')), slides = [...h.querySelectorAll('[data-slide]')], cs = (e) => getComputedStyle(e);
          return { off: +(h.dataset.rvOff || 0), cap: slides.reduce((a, e) => a + e.offsetHeight, 0), pinTop: Math.round(pin.top), pinBottom: Math.round(pin.bottom),
            drTop: dr ? Math.round(dr.top) : null, liveVis: dr ? dr.bottom > pin.bottom : null, slidHidden: slides.every((e) => rc(e).bottom <= pin.bottom + 1),
            mv: cs(h.querySelector('.rv-move')).transform, bg: [h, h.querySelector('.rv-move'), h.querySelector('.dr5')].filter(Boolean).map((e) => cs(e).backgroundColor),
            blur: h.querySelector('.dr5') ? getComputedStyle(h.querySelector('.dr5'), '::before').backdropFilter : null,
            y: Math.round(scrollY), bar: document.documentElement.dataset.bar || '' }; })()"""
        top = page.evaluate(G)
        # round 11 (Ray): no card text may read through the pinned Live / day row; round 12 (Ray): not as a grey bar either,
        # so the row is clear and the list blurs behind it
        check(top['off'] == 0 and top['pinTop'] == 0 and top['bg'] == ['rgba(0, 0, 0, 0)'] * 3 and 'blur' in (top['blur'] or ''),
              t + ' Games at the top: the whole header, no bar behind Live and the day, the list blurred under them %s' % top)
        page.mouse.move(192, 600)
        for _ in range(5):
            page.mouse.wheel(0, 140); page.wait_for_timeout(90)
        page.wait_for_timeout(450)
        dn = page.evaluate(G)
        check(dn['off'] == dn['cap'] and dn['slidHidden'] and dn['pinTop'] == 0 and abs(dn['drTop'] - dn['pinBottom']) <= 1 and 'matrix' in dn['mv'],
              t + ' Games scrolled down: the strip and the switch slide away by their height, the search row and Live / day stay pinned %s' % dn)
        page.mouse.wheel(0, -18); page.wait_for_timeout(450)
        small = page.evaluate(G)
        check(small['off'] == dn['off'] and small['bar'] == 's', t + ' a short reversal: the header follows it, then finishes closed (the nearer end); the bottom bar stays small %s' % small)
        page.mouse.wheel(0, -70); page.wait_for_timeout(500)
        up = page.evaluate(G)
        check(up['off'] == 0 and up['y'] > 300 and up['bar'] == '', t + ' a clear scroll up brings the strip, the switch and the full bottom bar back %s' % up)
        # LEAGUES: the same rule, its section pills never under the band
        go(page, '#league/nba'); page.wait_for_timeout(600)
        page.mouse.move(192, 600)
        for _ in range(5):
            page.mouse.wheel(0, 140); page.wait_for_timeout(90)
        page.wait_for_timeout(450)
        lg = page.evaluate(G)
        check(lg['off'] == lg['cap'] and lg['slidHidden'] and lg['pinTop'] == 0, t + ' LEAGUES scrolled down: the strip and the switch slide away too %s' % lg)
        # team and player: the compact bar and the tab row stay after 700 px
        for h in ['#team/nba/13', '#player/nba/3945274']:
            go(page, h); page.wait_for_selector('[data-child]:not([hidden]) .sh .sh-name'); page.wait_for_timeout(400)
            page.mouse.move(192, 600)
            for _ in range(5):
                page.mouse.wheel(0, 140); page.wait_for_timeout(90)
            page.wait_for_timeout(500)
            e = page.evaluate("""(() => { const c = document.querySelector('[data-child]:not([hidden])'), sh = c.querySelector('.sh'), rc = (x) => x.getBoundingClientRect();
              const bar = sh.querySelector('.eh-bar'), back = bar.querySelector('[aria-label=Back]'), tabs = sh.querySelector('.sh-tabs'), hit = document.elementFromPoint(rc(back).left + 20, rc(back).top + 20);
              return { y: Math.round(scrollY), barTop: Math.round(rc(bar).top), backTop: Math.round(rc(back).top), backHit: !!(hit && hit.closest('[aria-label=Back]')), tabsTop: Math.round(rc(tabs).top), barBottom: Math.round(rc(bar).bottom),
                tabs: tabs.querySelectorAll('[role=tab]').length, mini: sh.classList.contains('is-mini'), name: c.querySelector('.eh-mini-n').textContent.trim(), star: !!bar.querySelector('.sh-star'),
                barBg: getComputedStyle(bar).backgroundColor }; })()""")
            check(e['y'] >= 690 and e['barTop'] == 0 and e['backTop'] >= 0 and e['backHit'] and abs(e['tabsTop'] - e['barBottom']) <= 1 and e['tabs'] >= 4 and e['mini'] and e['name'] and e['barBg'] != 'rgba(0, 0, 0, 0)',
                  '%s %s after 700 px: the compact bar with Back, the name and the star, the tab row pinned under it %s' % (t, h, e))
        hd = page.evaluate("(() => { const sh = document.querySelector('[data-child]:not([hidden]) .sh'); return { lines: [...sh.querySelectorAll('.sh-sub')].map((x) => x.textContent.trim()), cells: [...sh.querySelectorAll('.eh-cell')].map((x) => x.textContent.trim()), badge: (sh.querySelector('.eh-badge') || {}).textContent }; })()")
        check(len(hd['cells']) == 4 and hd['cells'][0].startswith('PTS') and hd['badge'] and len(hd['lines']) == 2, t + ' player header: two lines, the rating badge, the 4-cell season strip %s' % hd)
        # Back from a tab root goes to Games, then leaves
        go(page, '#today'); page.wait_for_timeout(300)
        n0 = page.evaluate('history.length')
        for tab in ['leagues', 'foryou', 'watch', 'leagues']:   # round 11: Leagues, not Following
            page.tap('#tabbar a[data-tab=%s]' % tab); page.wait_for_timeout(350)
        grew = page.evaluate('history.length') - n0
        page.go_back(); page.wait_for_timeout(600)
        check(grew <= 1 and state(page)['hash'] in ('#today', '') , t + ' four tab taps add at most one Back entry, and Back goes to Games (%d, %s)' % (grew, state(page)['hash']))
        page.tap('#tabbar a[data-tab=foryou]'); page.wait_for_timeout(350)
        page.evaluate("(() => { const a = document.createElement('a'); a.href = '#team/nba/13'; document.body.append(a); a.click(); a.remove(); })()"); settle(page); page.wait_for_timeout(400)   # an in-app link: a new entry
        page.tap('#tabbar a[data-tab=leagues]') if page.evaluate("getComputedStyle(document.getElementById('tabbar')).visibility") == 'visible' else page.evaluate("document.querySelector('#tabbar a[data-tab=leagues]').click()")
        page.wait_for_timeout(600)
        page.go_back(); page.wait_for_timeout(600)
        check(state(page)['hash'] in ('#today', ''), t + ' a tab switch from a child page still leaves Games right under it (%s)' % state(page)['hash'])
        errors_clear(log, t)
        ctx.close()
    # a live game (the saved ESPN answer): TO and always 7 bars, fouls in words, no date and no competition line
    ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE.replace('fx=1', 'fx=real') + '#game/nba/401909453'); settle(page)
    page.wait_for_selector('[data-child]:not([hidden]) .mh .mh-score'); page.wait_for_timeout(600)
    L = page.evaluate("""(() => { const m = document.querySelector('[data-child]:not([hidden]) .mh');
      return { to: [...m.querySelectorAll('.gh-court .to')].map((e) => [e.querySelectorAll('.to-b').length, e.querySelectorAll('.to-b.is-on').length]), lab: m.querySelectorAll('.gh-to-l').length,
        fouls: [...m.querySelectorAll('.gh-fl')].map((e) => e.textContent.replace(/\\s+/g, ' ').trim()), date: !!m.querySelector('.mh-date'), comp: !!m.querySelector('.mh-note'),
        live: getComputedStyle(m.querySelector('.mh-st.is-live')).color, score: getComputedStyle(m.querySelector('.mh-score')).fontWeight, size: getComputedStyle(m.querySelector('.mh-score')).fontSize }; })()""")
    check(L['to'] == [[7, 4], [7, 3]] and L['lab'] == 2, '[r10 headers] live game: TO and 7 bars at each outer edge, the timeouts left in green %s' % L)
    check(all(f.startswith('Fouls this quarter 1') and '3 to give' in f for f in L['fouls']) and len(L['fouls']) == 2, '[r10 headers] live game: fouls this quarter and fouls to give in words %s' % L)
    check(not L['date'] and not L['comp'] and L['live'] == 'rgb(255, 90, 77)' and L['score'] == '700' and L['size'] == '28px', '[r10 headers] live game: no date or competition line, the clock in live red, the score 28/700 %s' % L)
    log[:] = [x for x in log if '404' not in x]   # the saved real answers do not hold every side feed this page asks for
    errors_clear(log, '[r10 headers live]')
    ctx.close()


R10_CONTROL_ROUTES = ['#today', '#today/nba', '#league/nba', '#league/nba/leaders', '#league/nba/injuries', '#league/nba/news', '#league/ncaam',
    '#following', '#following/teams', '#following/leagues', '#following/players', '#foryou',
    '#game/nba/401909952', '#game/nba/401909952/lineup', '#game/nba/401909952/box', '#game/nba/401909952/stats', '#game/nba/401909952/plays',
    '#game/nba/401909952/standings', '#game/nba/401909952/meetings', '#game/nba/401910203',
    '#team/nba/13', '#team/nba/13/games', '#team/nba/13/roster', '#team/nba/13/stats', '#team/nba/13/standings',
    '#player/nba/3945274', '#player/nba/3945274/games', '#player/nba/3945274/career', '#player/nba/3945274/info',
    '#compare/nba/3945274', '#settings', '#search', '#unr', '#bracket/nba']
R10_CONTROLS = r"""(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 4 && r.height > 4 && c.visibility !== 'hidden' && c.display !== 'none' && e.offsetParent !== null; };
  const rgb = (s) => { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(s || ''); return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null; };
  const behind = (e) => { let p = e.parentElement; while (p) { const c = rgb(getComputedStyle(p).backgroundColor); if (c && c[3] > 0.9) return c; if (getComputedStyle(p).backgroundImage !== 'none') return null; p = p.parentElement; } return rgb(getComputedStyle(document.body).backgroundColor); };
  const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  const over = (c, b) => [0, 1, 2].map((i) => c[i] * c[3] + b[i] * (1 - c[3]));
  const sel = (e) => ['aria-selected', 'aria-pressed', 'aria-checked'].some((a) => e.getAttribute(a) === 'true') || e.classList.contains('is-on');
  const root = document.querySelector('[data-child]:not([hidden])') || document.querySelector('main > section:not([hidden])');
  const name = (e) => e.className.toString().slice(0, 30) + ' "' + (e.textContent || '').trim().slice(0, 14) + '"';
  const out = { flat: [], pill: [], seg: [], badge: [], title: [], brand: [], n: 0 };
  /* an unselected control must differ from what is behind it: a fill at least 18 apart (summed RGB), or a visible edge */
  const differs = (e) => { const bh = behind(e); if (!bh) return true; const cs = getComputedStyle(e); const own = rgb(cs.backgroundColor);
    if (own && own[3] > 0.05 && dist(over(own, bh), bh) >= 18) return true;
    const edges = (cs.boxShadow.match(/rgba?\([^)]*\)/g) || []).map(rgb).filter((c) => c && c[3] > 0.1 && dist(over(c, bh), bh) >= 18);
    if (edges.length) return true;
    const bw = parseFloat(cs.borderTopWidth), bc = rgb(cs.borderTopColor); return bw > 0 && bc && bc[3] > 0.1 && dist(over(bc, bh), bh) >= 18; };
  root.querySelectorAll('.pill, .seg, .btn--tonal, .pcx-fld, .fch, .fw-tile--add').forEach((e) => {
    if (!vis(e) || sel(e)) return; out.n++;
    if (!differs(e)) out.flat.push(name(e)); });
  const ink = (() => { const i = document.createElement('i'); i.style.color = 'var(--ink)'; document.body.append(i); const v = getComputedStyle(i).color; i.remove(); return v; })();
  root.querySelectorAll('.pill').forEach((e) => { if (!vis(e)) return; const c = getComputedStyle(e); const h = Math.round(e.getBoundingClientRect().height);
    if (h !== 32 || c.fontSize !== '12px' || c.fontWeight !== '600') out.pill.push(name(e) + ' ' + h + ' ' + c.fontSize + '/' + c.fontWeight);
    if (sel(e) && c.backgroundColor !== ink) out.pill.push(name(e) + ' selected ' + c.backgroundColor); });
  root.querySelectorAll('.seg').forEach((e) => { if (!vis(e)) return; const h = Math.round(e.getBoundingClientRect().height);
    const items = [...e.querySelectorAll('.seg-i')].filter(vis); const bad = items.filter((i) => Math.round(i.getBoundingClientRect().height) !== 30);
    const on = items.filter(sel); if (h !== 36 || bad.length || on.length !== 1 || getComputedStyle(on[0]).backgroundColor !== ink) out.seg.push(name(e) + ' ' + h + ' items ' + items.length + ' bad ' + bad.length + ' on ' + on.length); });
  root.querySelectorAll('.badge').forEach((e) => { if (!vis(e)) return; const c = getComputedStyle(e); const h = Math.round(e.getBoundingClientRect().height);
    const said = (e.textContent || '').trim() || e.querySelector('svg');
    if (h !== 24 || c.borderTopLeftRadius !== '6px' || c.fontSize !== '12px' || c.fontWeight !== '700' || !said) out.badge.push(name(e) + ' ' + h + ' ' + c.borderTopLeftRadius + ' ' + c.fontSize + '/' + c.fontWeight); });
  root.querySelectorAll('.card-t').forEach((e) => { if (!vis(e)) return; const c = getComputedStyle(e);
    if (c.fontSize !== '18px' || c.fontWeight !== '700' || !['left', 'start'].includes(c.textAlign)) out.title.push(name(e) + ' ' + c.fontSize + '/' + c.fontWeight + ' ' + c.textAlign); });
  const brand = document.documentElement.dataset.theme === 'dark' ? 'rgb(74, 222, 128)' : 'rgb(14, 90, 62)';   /* round 12 B: the green primary button */
  root.querySelectorAll('.btn--brand').forEach((e) => { if (vis(e) && getComputedStyle(e).backgroundColor !== brand) out.brand.push(name(e)); });
  for (const k of ['flat', 'pill', 'seg', 'badge', 'title', 'brand']) out[k] = [...new Set(out[k])].slice(0, 8);
  return out; })()"""
R10_BOTTOM = r"""(() => { const root = document.querySelector('[data-child]:not([hidden])'); if (!root) return null;
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const last = [...root.querySelectorAll('*')].filter(vis).reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom + scrollY), 0);
  const bar = document.getElementById('tabbar'); const cs = (e) => getComputedStyle(e).backgroundColor;
  return { gap: Math.round(document.documentElement.scrollHeight - last), pad: parseFloat(getComputedStyle(document.body).paddingBottom), barVis: !!bar && getComputedStyle(bar).visibility !== 'hidden',
    same: cs(document.documentElement) === cs(document.body) && cs(document.body) === cs(root), tall: document.documentElement.scrollHeight > innerHeight + 4 }; })()"""


def r10_controls(browser):
    """Round 10 (stream B1): one pill (32 tall, 12 / 600, ink when selected), one segmented control (36 track, 30 capsules,
    one ink capsule), one badge set (24 tall, radius 6, 12 / 700, never colour alone), card titles 18 / 700 left, the brand
    button in brand red; no unselected control may have no fill difference from what is behind it and no edge (round 8:
    play-by-play quarters, Statistics ALL / Q1, Settings theme, Compare fields in dark); child pages without the bottom
    bar keep no room for it and show one ground under the last card (round 8: the band under the box score Legend)."""
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce')
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        t = '[r10 controls %s]' % theme
        page.goto(BASE + '#today'); settle(page)
        seen = 0
        for h in R10_CONTROL_ROUTES:
            go(page, h); page.wait_for_timeout(450)
            r = page.evaluate(R10_CONTROLS)
            seen += r['n']
            check(not r['flat'], '%s %s: every unselected control has a fill or an edge (%s)' % (t, h, r['flat']))
            check(not r['pill'], '%s %s: pills 32 tall, 12 / 600, ink when selected (%s)' % (t, h, r['pill']))
            check(not r['seg'], '%s %s: segmented controls 36 with 30 capsules, one in ink (%s)' % (t, h, r['seg']))
            check(not r['badge'], '%s %s: badges 24 tall, radius 6, 12 / 700, with a word, letter or icon (%s)' % (t, h, r['badge']))
            check(not r['title'], '%s %s: card titles 18 / 700, left (%s)' % (t, h, r['title']))
            check(not r['brand'], '%s %s: the primary button is the brand green (round 12 B) (%s)' % (t, h, r['brand']))
            b = page.evaluate(R10_BOTTOM)
            if b and not b['barVis'] and b['tall']:
                page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)"); page.wait_for_timeout(150)
                b = page.evaluate(R10_BOTTOM)
                check(b['pad'] <= 1 and b['gap'] <= 32 and b['same'], '%s %s: no empty band under the last card of a page without the bar (%s)' % (t, h, b))
        check(seen > 60, '%s the walk met the controls (%d)' % (t, seen))
        # the check itself bites: a Settings track painted the page colour is caught
        go(page, '#settings'); page.wait_for_timeout(300)
        page.evaluate("(() => { const s = document.createElement('style'); s.id = 't-flat'; s.textContent = '.seg { background: var(--card); }'; document.head.append(s); })()")
        r = page.evaluate(R10_CONTROLS)
        page.evaluate("document.getElementById('t-flat').remove()")
        check(any('seg' in x for x in r['flat']), '%s a flat control is caught by the check (%s)' % (t, r['flat']))
        # Hide scores on: For you tiles and their spoken labels show no score; a clip tile opens that clip (#watch/<id>)
        page.evaluate("localStorage.setItem('hw:app:prefs', JSON.stringify({ hideScores: true }))")
        page.goto(BASE + '#foryou'); settle(page); page.wait_for_selector('[data-tab=foryou] .fd-cl-i'); page.wait_for_timeout(600)
        fy = page.evaluate("""(() => { const R = document.querySelector('[data-tab=foryou]'); const st = [...R.querySelectorAll('.fy-g')].filter((g) => /Final|Live|Q\\d|OT|Half/i.test(g.textContent));
          const rc = [...R.querySelectorAll('.fd-rc')];
          return { n: st.length, nums: st.filter((g) => g.querySelector('.fy-sc')).length, said: st.filter((g) => /\\d+ \\D+ \\d+, /.test(g.getAttribute('aria-label') || '') && !/hidden/.test(g.getAttribute('aria-label'))).length,
            shows: R.querySelectorAll('.fy-g .sc-show').length, clips: [...R.querySelectorAll('.fd-cl-i')].map((c) => [c.getAttribute('href'), c.dataset.clip]),
            recaps: rc.length, recapNums: rc.filter((c) => c.querySelector('.fd-rc-s') || !/hidden/.test(c.getAttribute('aria-label') || '')).length, recapShows: rc.filter((c) => c.querySelector('.sc-show')).length,
            lines: R.querySelectorAll('[data-card=line], [data-card=milestone]').length }; })()""")
        check(fy['n'] > 0 and fy['nums'] == 0 and fy['said'] == 0 and fy['shows'] == fy['n'], '%s For you with Hide scores: no score shown or spoken, "Show" on each started game (%s)' % (t, fy))
        check(fy['recaps'] > 0 and fy['recapNums'] == 0 and fy['recapShows'] == fy['recaps'] and fy['lines'] == 0, '%s round 11 F: recap cards hide the score behind "Show", no stat lines of hidden games (%s)' % (t, fy))
        check(fy['clips'] and all(hr == '#watch/' + cid for hr, cid in fy['clips']), '%s For you clip tiles link to the clip tapped (%s)' % (t, fy['clips'][:2]))
        page.evaluate("localStorage.removeItem('hw:app:prefs')")
        errors_clear(log, t)
        ctx.close()

R10C_COL = "(n) => { const e = document.createElement('i'); e.style.color = 'var(' + n + ')'; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; }"


def r10_fixes(browser):
    """Round 10 (stream C, the final audit's list): the selected bottom tab (round 12 B: Sofascore's grey pill with the
    accent icon and label; light, dark, Watch); Watch pills read unselected in both themes; the court card keeps its wood; the box score switch
    has a visible track; only the head-to-head leader is win green; leaders marked by weight, no filled box; play-by-play
    opens on a period with plays; Team Games' List / Calendar bar sticks under the pinned tab row; Compare fields radius 12
    with the compact title; no lone dash on a bracket matchup; Recent form has no stray dot; Settings tiles neutral."""
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce')
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        t = '[r10 fixes %s]' % theme
        page.goto(BASE + '#today'); settle(page)
        col = lambda n: page.evaluate(R10C_COL, n)
        cap, accent, white, ink2, card = col('--bb-cap'), col('--accent'), 'rgb(255, 255, 255)', col('--ink2'), col('--card')
        BAR = "(() => { const a = document.querySelector('#tabbar a[aria-current=page]'); return [getComputedStyle(a, '::before').backgroundColor, getComputedStyle(a).color, getComputedStyle(a.querySelector('.tab-label')).color]; })()"
        check(page.evaluate(BAR) == [cap, accent, accent], t + ' Games: the selected tab on the light grey pill with the accent icon and label (round 12 B) (%s)' % page.evaluate(BAR))
        go(page, '#watch'); page.wait_for_timeout(600)
        check(page.evaluate(BAR) == ['rgb(46, 50, 56)', 'rgb(74, 222, 128)', 'rgb(74, 222, 128)'], t + ' Watch: the selected tab on the lighter grey pill of the dark capsule, the soft green icon and label (round 12 B) (%s)' % page.evaluate(BAR))
        wp = page.evaluate("[...document.querySelectorAll('.wt-pills .pill')].map((e) => [e.getAttribute('aria-selected') === 'true', getComputedStyle(e).backgroundColor])")
        check(wp and all((bg == white) == on for on, bg in wp), t + ' Watch: only the selected league pill is solid white (%s)' % wp[:3])
        go(page, '#game/nba/401909952'); page.wait_for_timeout(500)
        wood = page.evaluate("getComputedStyle(document.querySelector('[data-child]:not([hidden]) .ct')).backgroundImage")
        check('gradient' in wood and '199, 122, 68' in wood, t + ' the court card keeps its wood (%s)' % wood[:60])
        go(page, '#game/nba/401909952/box'); page.wait_for_timeout(400)
        tg = page.evaluate("(() => { const e = document.querySelector('[data-child]:not([hidden]) .bx-tg'); return [getComputedStyle(e).backgroundColor, Math.round(e.getBoundingClientRect().height)]; })()")
        check(tg[0] != card and tg[1] >= 30, t + ' box score: the Detailed view switch has a visible track (%s on %s)' % (tg, card))
        go(page, '#game/nba/401909952/meetings'); page.wait_for_timeout(500)
        h2 = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .h2r-t b')].map((e) => [e.textContent.trim(), e.className, getComputedStyle(e).color])")
        lead = [x for x in h2 if 'is-lead' in x[1]]; trail = [x for x in h2 if 'is-trail' in x[1]]
        check(len(lead) <= 1 and all(x[2] == ink2 for x in trail) and (not trail or len(lead) == 1), t + ' head to head: the leader alone in the win colour, the other ink2 (%s)' % h2)
        names = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .stk-r')].filter((r) => /Average points scored/.test(r.textContent)).map((r) => (r.querySelector('.stk-tn') || {}).textContent)")
        check(names and all(names) and len(set(names)) == len(names), t + ' streaks: each points row names its team (%s)' % names)
        go(page, '#game/nba/401909952/stats'); page.wait_for_timeout(500)
        best = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .cb-v.is-best')].map((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).fontWeight])")
        check(best and all(b[0] in ('rgba(0, 0, 0, 0)', 'transparent') and b[1] == '700' for b in best), t + ' Statistics: the leader is weight 700, no filled box (%s)' % best[:2])
        go(page, '#team/nba/13/games'); page.wait_for_timeout(600)
        page.evaluate("scrollTo(0, 600)"); page.wait_for_timeout(300)
        pin = page.evaluate("(() => { const c = document.querySelector('[data-child]:not([hidden])'); const h = c.querySelector('[data-eh] > .sh-tabs').getBoundingClientRect(); const b = c.querySelector('.sch-bar').getBoundingClientRect(); return [Math.round(h.bottom), Math.round(b.top)]; })()")
        check(abs(pin[0] - pin[1]) <= 1, t + ' Team Games: the List / Calendar bar sticks right under the pinned tab row (%s)' % pin)
        go(page, '#team/nba/13'); page.wait_for_timeout(500)
        check(page.evaluate("document.querySelectorAll('[data-child]:not([hidden]) .rf-dot').length") == 0, t + ' Recent form: no stray carousel dot')
        go(page, '#compare/nba/3945274'); page.wait_for_timeout(600)
        rad = page.evaluate("[...new Set([...document.querySelectorAll('[data-child]:not([hidden]) .pcx-fld')].map((e) => getComputedStyle(e).borderTopLeftRadius))]")
        check(rad == ['12px'], t + ' Compare: every field radius 12 (%s)' % rad)
        rs = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .pcx-rs')].map((e) => getComputedStyle(e).color + getComputedStyle(e).backgroundColor)")
        check(len(rs) == 2 and rs[0] == rs[1], t + ' Compare: both Regular season fields alike (%s)' % rs)
        check(page.evaluate("(document.querySelector('[data-child]:not([hidden]) .eh-mini-n') || {}).textContent || ''") != '', t + ' Compare: the compact bar has a title')
        go(page, '#settings'); page.wait_for_timeout(300)
        tiles = page.evaluate("[...new Set([...document.querySelectorAll('[data-child]:not([hidden]) .sr2-ic')].map((e) => getComputedStyle(e).backgroundColor))]")
        check(tiles == [col('--sunk')], t + ' Settings: one neutral sunk icon tile (%s)' % tiles)
        errors_clear(log, t)
        ctx.close()

R11Q_GEO = """(() => { const c = document.querySelector('.qc-cut'), b = document.querySelector('.qc-box'), q = document.querySelector('.qc');
  if (!c || !b || getComputedStyle(c).display === 'none') return null; const C = c.getBoundingClientRect(), B = b.getBoundingClientRect(), Q = q.getBoundingClientRect();
  return { l: C.left - B.left, r: B.right - C.right, tuck: C.bottom - B.top, inSheet: C.right <= Q.right && C.left >= Q.left,
    zCut: +getComputedStyle(c).zIndex, zBox: +getComputedStyle(b).zIndex }; })()"""
R11Q_INJ = "(() => { const e = document.querySelector('.qc .qc-inj'); return e ? [e.querySelector('.badge').className, e.textContent.trim()] : null; })()"


def r11_q(browser):
    """Round 11, stream Q: the quick card photo sits on the season box (inside its left and right edges, right-aligned,
    the bottom tucked a few px behind the box, never cut by the sheet); every injury row (team Details, league Injuries)
    opens the quick card in place (44 px touch, pressed state); the quick card and the player page header show the
    injury badge (Day to day amber, Out red) and the short line only for a player on the report."""
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce')
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        t = '[r11 q %s]' % theme
        page.goto(BASE + '#team/nba/13'); settle(page)
        rows = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) a.ij')].map((e) => [e.hasAttribute('data-qc'), Math.round(e.getBoundingClientRect().height)])")
        check(rows and all(a and h >= 44 for a, h in rows), t + ' team Injuries: every row is a 44 px link marked for the quick card (%s)' % rows)
        press = page.evaluate("(() => { const sels = []; const walk = (rules) => [...rules].forEach((r) => { if (r.selectorText) sels.push(r.selectorText); if (r.cssRules) walk(r.cssRules); }); [...document.styleSheets].forEach((x) => { try { walk(x.cssRules); } catch (e) { /* other origin */ } }); return ['a.ij:active', 'a.lz-ir:active'].every((k) => sels.some((t) => t.includes(k))); })()")
        check(press, t + ' injury rows have a pressed state')
        page.click('[data-child]:not([hidden]) a.ij'); page.wait_for_selector('.ov--qc .qc'); page.wait_for_timeout(500)
        inj = page.evaluate(R11Q_INJ)
        check(state(page)['hash'] == '#team/nba/13' and inj and 'badge--dtd' in inj[0] and 'Illness' in inj[1], t + ' team Injuries: a tap opens the quick card in place, with the Day to day badge and line (%s)' % inj)
        page.keyboard.press('Escape'); page.wait_for_timeout(500)
        for pid, hurt in [('4278104', 'Ankle'), ('3945274', None), ('3934672', None)]:
            page.evaluate("(id) => import('./ui/components/quickcard.js').then((m) => m.openPlayerCard('nba', id))", pid)
            page.wait_for_selector('.ov--qc .qc-box:not(.qc-box--sk)'); page.wait_for_timeout(400)
            g = page.evaluate(R11Q_GEO); inj = page.evaluate(R11Q_INJ)
            check(g and g['l'] >= -0.5 and g['r'] >= -0.5 and g['r'] <= 0.5 and 0 < g['tuck'] <= 12 and g['inSheet'] and g['zCut'] < g['zBox'],
                  t + ' quick card %s: the photo is right-aligned inside the season box and tucks behind its top edge (%s)' % (pid, g))
            check((inj is not None and hurt in inj[1] and 'until' not in inj[1].lower().split(hurt.lower())[0]) if hurt else inj is None, t + ' quick card %s: injury line only for a player on the report (%s)' % (pid, inj))
            page.keyboard.press('Escape'); page.wait_for_timeout(500)
        go(page, '#league/nba/injuries'); page.wait_for_timeout(500)
        page.locator('a.lz-ir:visible').first.click(); page.wait_for_selector('.ov--qc .qc'); page.wait_for_timeout(500)
        check(state(page)['hash'] == '#league/nba/injuries', t + ' league Injuries: a tap opens the quick card in place (%s)' % state(page)['hash'])
        inj = page.evaluate(R11Q_INJ)
        check(inj and 'badge' in inj[0], t + ' m3: league Injuries hands its injury to the card, the badge shows (%s)' % inj)
        page.keyboard.press('Escape'); page.wait_for_timeout(500)
        # m3: every injury row (news Injuries, following) seeds its injury like team Details does
        ns = page.evaluate("""(async () => { const { render, html } = await import('./core/html.js'); const n = await import('./ui/components/news.js'); const f = await import('./ui/components/following.js');
          const d = document.createElement('div'); const team = { name: 'Lakers', short: 'LAL', color: '5C2F83' };
          render(html`${n.injuryRow({ player: { name: { full: 'A B' } }, team, name: 'A B', status: 'Out', severe: true, href: '#player/nba/1', injury: { statusText: 'Out', severity: 3, line: 'Knee' } })}${f.followInjury({ player: { name: 'C D' }, team, detail: 'Ankle', status: 'Day to day', severe: false, ret: 'Back tomorrow', href: '#player/nba/2' })}`, d);
          return [...d.querySelectorAll('a[data-qc]')].map((a) => a.rvSeed && a.rvSeed.injury ? [a.rvSeed.injury.statusText, a.rvSeed.injury.severity, a.rvSeed.injury.line] : null); })()""")
        check(ns == [['Out', 3, 'Knee'], ['Day to day', 1, 'Ankle, Back tomorrow']], t + ' m3: news and following injury rows hand their injury to the card (%s)' % ns)
        go(page, '#player/nba/4278104'); page.wait_for_timeout(500)
        h = page.evaluate("(() => { const e = document.querySelector('[data-child]:not([hidden]) .eh .eh-inj'); return e ? [e.querySelector('.badge').className, e.textContent.trim()] : null; })()")
        check(h and 'badge--dtd' in h[0] and 'Ankle' in h[1], t + ' player header: the injury badge and line (%s)' % h)
        sc = page.evaluate("(() => { const r = document.querySelector('[data-child]:not([hidden]) .stack'); const n = r.querySelector('.pf-inj'); const lg = r.querySelector('section[aria-label=\"Last game\"]');"
                           " return { cards: [...r.children].map((e) => e.getAttribute('aria-label')).filter(Boolean), injRows: r.querySelectorAll('.ij').length, note: n ? n.textContent.trim() : null, after: !!(n && lg && lg.nextElementSibling === n) }; })()")
        check('Injury' not in sc['cards'] and sc['injRows'] == 0 and (sc['note'] is None or sc['after']), t + ' m5: Season has no Injury card repeating the header; any report comment is one line under Last game (%s)' % sc)
        go(page, '#player/nba/3945274'); page.wait_for_timeout(500)
        check(page.evaluate("document.querySelectorAll('[data-child]:not([hidden]) .eh .eh-inj').length") == 0, t + ' player header: no injury line for a healthy player')
        errors_clear(log, t)
        ctx.close()


R11M_REC = """() => { window.__f = []; window.__stop = false; const tick = () => { const h = document.querySelector('main > section:not([hidden]) [data-reveal]'); if (h) {
  const mv = h.querySelector('.rv-move'), pin = h.querySelector('.rv-pin');
  window.__f.push({ y: scrollY, mv: mv.getBoundingClientRect().top, pin: pin.getBoundingClientRect().bottom, off: +(h.dataset.rvOff || 0) }); }
  if (!window.__stop) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }"""
R11M_SWIPE = """() => { const SIG = ((r) => [...r.querySelectorAll('[data-game]')].map((e) => e.dataset.game).join() + '|' + r.textContent.replace(/\\s+/g, ' ').trim().slice(0, 80)); window.__s = []; window.__stop = false; const R = () => document.querySelector('main > section:not([hidden])');
  const tick = () => { const r = R(), st = r.querySelector('.stack'), g = document.querySelector('.swg'), l = r.querySelector('.dsw-l'), t = l.firstElementChild, gl = l.querySelector('.swl');
    const imgs = [...st.querySelectorAll('img')].filter((i) => { const b = i.getBoundingClientRect(); return !i.hidden && b.width && b.top < innerHeight && b.bottom > 0 && b.right > 0 && b.left < innerWidth; });
    window.__s.push({ lab: t.textContent.trim(), labX: Math.round(t.getBoundingClientRect().left - l.getBoundingClientRect().left), ghostLab: gl ? gl.textContent.trim() : null,
      ids: SIG(st), skel: !!st.querySelector('.sks'), tx: Math.round(st.getBoundingClientRect().left),
      gx: g ? Math.round(g.firstChild.getBoundingClientRect().left) : null, gids: g ? SIG(g) : null,
      /* round 12: a logo drawn from a srcset with w descriptors reports naturalWidth 0 for the 1 px test picture, so "loaded" is complete, with a picked source, not hidden by its error handler */
      imgs: imgs.length, loaded: imgs.filter((i) => i.complete && !!i.currentSrc && !i.hidden).length });
    if (!window.__stop) requestAnimationFrame(tick); };
  requestAnimationFrame(tick); }"""


def r11_m(browser):
    """Round 11, stream M (Ray's video, Dec 7). 1. Games and Leagues: across a slow finger scroll, down and back up, the
    collapsing part of the root header moves as one piece with the page: no frame moves it more than the page moved, it
    never goes above the search row's bottom by more than its sliding height, and after the finger lifts it rests fully
    open or fully closed. The pinned Live / day row has no bar (round 12: clear, the list blurred under it). 2. The day swipe: the day before and
    after load (with their logos) while the day shows; on a swipe the incoming page holds the new day's own games from its
    first frame (never the old day), its logos are already loaded, the label rolls with the panes (the old label going
    out, the new coming in, no jump ahead of the page) and the release takes 240 ms; a day not loaded yet comes in as its
    skeleton. A short drag springs back to the old day and label."""
    t = '[r11 m]'
    for fx, theme in [('1', 'light'), ('real', 'dark')]:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        tag = '%s fx=%s %s' % (t, fx, theme)
        # m8: Games loads with no layout shift (a game row not drawn yet holds its real height); its own context, so the
        # day cache the swipe checks below rely on starts empty
        cx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
        cx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        cx.add_init_script("window.__cls = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls.push([e.value, (e.sources || []).map((s) => s.node && s.node.className).join('|')]); }).observe({ type: 'layout-shift', buffered: true });")
        pc = new_page(cx, log)
        pc.goto(BASE.replace('fx=1', 'fx=' + fx) + '#today'); settle(pc); pc.wait_for_timeout(2500)
        cls = pc.evaluate('window.__cls')
        check(sum(v for v, _ in cls) < 0.005, tag + ' m8: Games loads with no layout shift (%s)' % cls[:3])
        cx.close()
        page = new_page(ctx, log)
        cdp = ctx.new_cdp_session(page)
        def touch(kind, x, y):
            cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x, 'y': y}]})
        for h in ['#today', '#league/nba']:
            page.goto(BASE.replace('fx=1', 'fx=' + fx) + h); settle(page); page.wait_for_timeout(900)
            page.evaluate('scrollTo(0, 0)'); page.wait_for_timeout(200)
            page.evaluate(R11M_REC)
            y = 700; touch('touchStart', 200, y)
            for _ in range(60): y -= 4; touch('touchMove', 200, y); page.wait_for_timeout(16)
            touch('touchEnd', 200, y); page.wait_for_timeout(500)
            y = 300; touch('touchStart', 200, y)
            for _ in range(22): y += 3; touch('touchMove', 200, y); page.wait_for_timeout(16)
            touch('touchEnd', 200, y); page.wait_for_timeout(600)
            f = page.evaluate('window.__stop = true, window.__f')
            cap = page.evaluate("[...document.querySelectorAll('main > section:not([hidden]) [data-reveal] [data-slide]')].reduce((a, e) => a + e.offsetHeight, 0)")
            jumps = [(a, c) for a, c in zip(f, f[1:]) if c['y'] != a['y'] and abs(c['mv'] - a['mv']) > abs(c['y'] - a['y']) + 0.6]
            moved = [(a, c) for a, c in zip(f, f[1:]) if c['y'] != a['y'] and abs(c['mv'] - a['mv']) > 0.5]
            span = [x['pin'] - x['mv'] for x in f]
            check(len(f) > 60 and not jumps, '%s %s: no frame moves the header more than the page scrolled (%d frames, %d moving, jumps %s)' % (tag, h, len(f), len(moved), jumps[:2]))
            mx = page.evaluate('document.documentElement.scrollHeight - innerHeight')
            if mx >= cap:
                check(len(moved) >= 10, '%s %s: the header moves with the finger over many frames, not in a step (%d)' % (tag, h, len(moved)))
            else:   # audit 2 M1: a page too short to scroll the whole slide (fx=real offline states) keeps the header still
                check(not moved, '%s %s: a page that scrolls %d of the %d px slide keeps the header open and still (%d moving)' % (tag, h, mx, cap, len(moved)))
            check(min(span) >= -0.6 and max(span) <= cap + 0.6, '%s %s: it stays between whole and slid by its own height (%s..%s, cap %d)' % (tag, h, round(min(span), 1), round(max(span), 1), cap))
            check(f[-1]['off'] in (0, cap), '%s %s: after the finger lifts it rests whole or slid away (%d of %d)' % (tag, h, f[-1]['off'], cap))
        # audit 2 M1: a short page (Games with Live on, Leagues with All) never leaves the header cut in half: a page that
        # cannot scroll the whole sliding height keeps it open and still; after the finger lifts it is open or closed
        for h, live in [('#today', True), ('#leagues', False)]:
            page.goto(BASE.replace('fx=1', 'fx=' + fx) + h); settle(page); page.wait_for_timeout(900)
            if live:
                page.click('main > section:not([hidden]) .livep'); page.wait_for_timeout(400)
            else:
                page.click('main > section:not([hidden]) .ls-i[data-lk=all]'); settle(page); page.wait_for_timeout(600)
            page.evaluate('scrollTo(0, 0)'); page.wait_for_timeout(200)
            mx = page.evaluate('document.documentElement.scrollHeight - innerHeight')
            cap = page.evaluate("[...document.querySelectorAll('main > section:not([hidden]) [data-reveal] [data-slide]')].reduce((a, e) => a + e.offsetHeight, 0)")
            page.evaluate(R11M_REC)
            y = 700; touch('touchStart', 200, y)
            for _ in range(30): y -= 4; touch('touchMove', 200, y); page.wait_for_timeout(16)
            touch('touchEnd', 200, y); page.wait_for_timeout(600)
            f = page.evaluate('window.__stop = true, window.__f')
            sy = max(x['y'] for x in f) if f else 0
            if mx < cap:
                check(sy > 0 and all(x['off'] == 0 for x in f), '%s M1 %s%s: the page scrolls %d of the %d px slide, so the header stays open and still (offsets %s)' % (tag, h, ' Live on' if live else '', sy, cap, sorted(set(x['off'] for x in f))[:6]))
            check(bool(f) and f[-1]['off'] in (0, cap) and min(abs(f[-1]['pin'] - f[-1]['mv']), abs(f[-1]['pin'] - f[-1]['mv'] - cap)) < 0.6, '%s M1 %s%s: after the finger lifts the header rests fully open or fully closed (off %s of %d, max scroll %d)' % (tag, h, ' Live on' if live else '', f and f[-1]['off'], cap, mx))
            if live:
                page.click('main > section:not([hidden]) .livep'); page.wait_for_timeout(300)
            else:   # back to NBA, the league the day swipe below expects
                page.click('main > section:not([hidden]) .ls-i[data-lk=nba]'); settle(page); page.wait_for_timeout(300)
        page.goto(BASE.replace('fx=1', 'fx=' + fx) + '#today'); settle(page); page.wait_for_timeout(300)
        bg = page.evaluate("(() => { const d = document.querySelector('[data-tab=today] .dr5'); return [getComputedStyle(d).backgroundColor, getComputedStyle(d, '::before').backdropFilter]; })()")
        check(bg[0] == 'rgba(0, 0, 0, 0)' and 'blur' in bg[1], '%s the pinned Live / day row has no bar; the list blurs behind it (round 12) (%s)' % (tag, bg))
        # 2. the day swipe, after the neighbours have loaded
        page.wait_for_timeout(2500)
        pre = page.evaluate("""async () => { const D = await import('./core/data.js'); return D._entries().filter((e) => e.fn === 'today' && e.args[0] && e.args[0].date && e.data).map((e) => e.args[0].date); }""")
        check(len(pre) >= 2, '%s the day before and after are loaded while Today shows (%s)' % (tag, pre))
        old = page.evaluate("((r) => [...r.querySelectorAll('[data-game]')].map((e) => e.dataset.game).join() + '|' + r.textContent.replace(/\\s+/g, ' ').trim().slice(0, 80))(document.querySelector('[data-tab=today] .stack'))")
        page.evaluate(R11M_SWIPE)
        x = 300; touch('touchStart', x, 600)
        for _ in range(12): x -= 15; touch('touchMove', x, 600); page.wait_for_timeout(16)
        page.wait_for_timeout(40)
        t0 = page.evaluate('performance.now()'); touch('touchEnd', x, 600)
        page.wait_for_function("!document.querySelector('.swg')", timeout=3000)
        took = page.evaluate('performance.now()') - t0
        page.wait_for_timeout(200)
        s = page.evaluate('window.__stop = true, window.__s')
        inc = [z for z in s if z['gx'] is not None]
        check(inc and all(z['ids'] != old and not z['skel'] and len(z['ids']) > 8 for z in inc), '%s every frame of the swipe: the incoming page holds the new day, never the old (%s)' % (tag, [z['ids'][:30] for z in inc[:3]]))
        check(inc and all(z['gids'] == old for z in inc), '%s the page going out is the old day' % tag)
        shown = [z for z in inc if z['tx'] < 384 and z['imgs']]
        check(shown and all(z['loaded'] == z['imgs'] for z in shown), '%s the incoming day\'s logos are loaded in every frame it shows (%s)' % (tag, [(z['loaded'], z['imgs']) for z in shown[:4]]))
        check(inc and all(z['ghostLab'] == 'Today' and z['lab'] == 'Tomorrow' for z in inc), '%s the label rolls: the old one goes out as the new comes in (%s)' % (tag, [(z['ghostLab'], z['lab'], z['labX']) for z in inc[:2]]))
        lx = [z['labX'] for z in inc]
        check(lx and lx[0] > 20 and all(b <= a for a, b in zip(lx, lx[1:])) and s[-1]['labX'] == 0, '%s the new label slides in with the panes, never ahead of them (%s)' % (tag, lx[:6]))
        check(200 <= took <= 420, '%s the release takes the page time, 240 ms (%d ms to the end)' % (tag, took))
        check(s[-1]['lab'] == 'Tomorrow' and s[-1]['tx'] == 0, '%s it lands on Tomorrow' % tag)
        # a short drag springs back to Today, label and games
        page.evaluate(R11M_SWIPE)
        x = 300; touch('touchStart', x, 600)
        for _ in range(10): x += 3; touch('touchMove', x, 600); page.wait_for_timeout(30)
        touch('touchEnd', x, 600); page.wait_for_timeout(700)
        s = page.evaluate('window.__stop = true, window.__s')
        check(s[-1]['lab'] == 'Tomorrow' and not page.evaluate("!!document.querySelector('.swg, .swl')"), '%s a short drag springs back to the same day, label and all (%s)' % (tag, s[-1]['lab']))
        errors_clear(log, tag)
        ctx.close()
    # a day that has not loaded yet comes in as its skeleton, never as the old day
    ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
    log = []
    page = new_page(ctx, log)
    cdp = ctx.new_cdp_session(page)
    page.goto(BASE.replace('fx=1', 'fx=real') + '#today'); settle(page); page.wait_for_selector('[data-tab=today] .stack [data-game]')
    old = page.evaluate("((r) => [...r.querySelectorAll('[data-game]')].map((e) => e.dataset.game).join() + '|' + r.textContent.replace(/\\s+/g, ' ').trim().slice(0, 80))(document.querySelector('[data-tab=today] .stack'))")
    page.evaluate("""async () => { const D = await import('./core/data.js'); D._reset(); const f = window.fetch; window.fetch = (...a) => new Promise((r) => setTimeout(r, 600)).then(() => f(...a)); }""")   # the new day's answer is slow, so the incoming page must show its skeleton
    page.evaluate(R11M_SWIPE)
    x = 300; cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': 600}]})
    for _ in range(12): x -= 15; cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': 600}]}); page.wait_for_timeout(16)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); page.wait_for_timeout(800)
    s = page.evaluate('window.__stop = true, window.__s')
    inc = [z for z in s if z['gx'] is not None]
    check(inc and inc[0]['skel'] and all(z['ids'] != old for z in inc), '[r11 m] a day not loaded yet comes in as its skeleton, never the old day (%s)' % [(z['skel'], z['ids'][:20]) for z in inc[:3]])
    errors_clear(log, '[r11 m skeleton]')
    ctx.close()
    # reduced motion: nothing follows the finger, the header has no finishing move
    ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(300)
    page.mouse.move(192, 600)
    for _ in range(3): page.mouse.wheel(0, 40); page.wait_for_timeout(60)
    page.wait_for_timeout(400)
    r = page.evaluate("(() => { const m = document.querySelector('[data-tab=today] .rv-move'); return [getComputedStyle(m).transitionDuration, m.classList.contains('is-snap')]; })()")
    check(r[0] in ('0s', '') , '[r11 m reduce] the header has no finishing move (%s)' % r)
    errors_clear(log, '[r11 m reduce]')
    ctx.close()


def r11_i(browser):
    """Round 11, stream I (the information order): the game rating curve (6 + 4 tanh(gs / 30), held 0 to 10, a star no
    longer maxes at 10.0); game Details per state (live: Right now, Game flow, Top performers, quarter table with the live
    quarter marked, Latest plays, Team comparison; final: Player of the game, Top performers, quarter table, Game flow,
    Team comparison, the plays link; before tip: no chart, no court summary, leaders and the pregame cards first); player
    Season order (live or next, Last game, last 5, averages, Shooting, traits) with rating boxes at their real height;
    team Details order (live or next, last, Injuries, Team leaders, Form, own conference) and Standings on the own
    conference first. Light and dark, ?fx=1; the real live game with ?fx=real."""
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        t = '[r11 i %s]' % theme
        page.goto(BASE + '#today'); settle(page)
        R = page.evaluate("""(async () => { const { gameRating } = await import('./models/game.js'); const p = await RV.player('nba', '3945274');
          const v = p.gameLog.rows.filter((r) => r.stats).map((r) => gameRating(r.stats)).filter((x) => x != null);
          return { zero: gameRating({ min: 10, pts: 0 }), star: gameRating({ min: 36, pts: 30, fg: '11-20', ft: '6-7', oreb: 1, dreb: 6, stl: 1, ast: 6, blk: 1, pf: 2, to: 3 }),
            huge: gameRating({ min: 40, pts: 60, fg: '20-25', ft: '15-15', reb: 12, stl: 3, ast: 10, blk: 2, pf: 1, to: 1 }), log: v }; })()""")
        check(R['zero'] == 6 and R['star'] == 8.7 and R['huge'] == 9.9, t + ' rating curve: nothing done 6.0, a 30 point night 8.7, a 60 point night 9.9 (%s)' % R)
        check(R['log'] and max(R['log']) < 10 and len(set(R['log'])) > 3, t + ' a star\'s log is no longer a row of 10.0 (%s)' % R['log'])
        CARDS = "[...document.querySelector('[data-child]:not([hidden]) .stack').children].map(e => e.getAttribute('aria-label')).filter(Boolean)"
        # live
        go(page, '#game/nba/401910201'); page.wait_for_timeout(600)
        L = page.evaluate("""(() => { const r = document.querySelector('[data-child]:not([hidden]) .stack'); const c = (l) => r.querySelector('section[aria-label="' + l + '"]');
          return { cards: [...r.children].map(e => e.getAttribute('aria-label')).filter(Boolean), slides: [...r.querySelectorAll('.ct-s')].map(e => e.dataset.slide),
            tiles: [...c('Right now').querySelectorAll('.rn-i dt')].map(e => e.textContent.trim()), rows: [...c('Right now').querySelectorAll('.rn-l dt')].map(e => e.textContent.trim()),
            flowT: c('Game flow').querySelector('.gwp-t').textContent.trim(), wc: (c('Game flow').querySelector('.gwp-wc') || {}).textContent || '', bands: [...c('Game flow').querySelectorAll('.gwp-qt')].map(e => [e.textContent.trim(), e.classList.contains('is-now')]),
            y: [...c('Game flow').querySelectorAll('.gwp-y span')].map(e => e.textContent.trim()), perf: c('Top performers').querySelectorAll('.tpf-r').length,
            liveQ: [...r.querySelectorAll('.qt th.is-live, .qt td.is-live')].map(e => e.textContent.trim()), qDot: r.querySelectorAll('.qt th.is-live .live-dot').length + r.querySelectorAll('.gwp-qt.is-now .live-dot').length,
            qInk: (() => { const q = r.querySelector('.qt'); const ink = getComputedStyle(q.querySelector('.ls-tot')).color; return [...q.querySelectorAll('td'), ...q.querySelectorAll('th.is-live'), ...r.querySelectorAll('.gwp-qt.is-now')].every(e => getComputedStyle(e).color === ink); })(), plays: c('Latest plays').querySelectorAll('.lpl-r').length,
            playsHref: (c('Latest plays').querySelector('.card-ha') || {}).hash, cmp: (c('Team comparison').querySelector('.card-ha') || {}).hash, cmpRows: c('Team comparison').querySelectorAll('.tcm-r').length,
            tSize: getComputedStyle(c('Game flow').querySelector('.gwp-t')).fontSize, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })()""")
        check(L['cards'][:6] == ['Right now', 'Game flow', 'Top performers', 'Scoring by quarter', 'Latest plays', 'Team comparison'], t + ' live Details order (%s)' % L['cards'])
        check('summary' not in L['slides'] and 'Win probability' not in L['cards'], t + ' live: no court summary slide, no separate win probability chart (%s)' % L['slides'])
        check(L['tiles'] == ['Q3 so far', 'Biggest lead', 'Lead changes'] and L['rows'] == ['Run', 'Last play'], t + ' Right now: this quarter, biggest lead, lead changes, run, last play (%s %s)' % (L['tiles'], L['rows']))
        check(L['flowT'] == 'Game flow' and 'LAL 77%' in L['wc'] and L['y'] == ['LAL +20', '0', 'ATL +20'] and [b[0] for b in L['bands']] == ['Q1', 'Q2', 'Q3 · 4:39', 'Q4'] and [b[1] for b in L['bands']] == [False, False, True, False] and L['tSize'] == '18px',
              t + ' Game flow: the lead chart, win chance in the head, team axis, quarters under it with the live one (%s)' % L)
        check(L['perf'] == 4 and L['liveQ'] == ['Q3, live'] and L['qDot'] == 2 and L['qInk'] and L['plays'] == 5 and L['playsHref'] == '#game/nba/401910201/play-by-play' and L['cmp'] == '#compare-teams/nba/13/1' and L['cmpRows'] >= 7 and L['over'] <= 0,
              t + ' live: two performers a side, the live quarter marked by its dot with ink scores (M1), five latest plays linking the tab, team comparison linking Compare teams (%s)' % L)
        # final
        go(page, '#game/nba/401909952'); page.wait_for_timeout(500)
        F = page.evaluate(CARDS)
        check(F[:6] == ['Player of the game', 'Top performers', 'Scoring by quarter', 'Game flow', 'Team comparison', 'Play-by-play'] and 'Right now' not in F and 'Latest plays' not in F, t + ' final Details order (%s)' % F)
        # before tip
        go(page, '#game/nba/401910203'); page.wait_for_timeout(500)
        P = page.evaluate("""(() => { const r = document.querySelector('[data-child]:not([hidden]) .stack'); return { cards: [...r.children].map(e => e.getAttribute('aria-label')).filter(Boolean),
          slides: [...r.querySelectorAll('.ct-s')].map(e => e.dataset.slide), chart: !!r.querySelector('.gwp'), tip: /\\bTip\\b/.test(r.innerText), leaders: r.querySelectorAll('.gld-r').length,
          ldVals: [...r.querySelectorAll('.gld-p b')].map(e => e.textContent.trim()), ldAside: (() => { const c = r.querySelector('section[aria-label="Season leaders"]'); return c ? c.textContent : ''; })() }; })()""")
        # m6: pre-game leaders are season averages per game: one decimal on both sides and labelled so
        check(P['ldVals'] and all(re.match(r'^\d+\.\d$', v) for v in P['ldVals']) and 'Per game averages' in P['ldAside'], t + ' m6: Season leaders read as per game averages, one decimal both sides (%s)' % P['ldVals'])
        check(not ('Team form' in P['cards'] and 'form' in P['slides']), t + ' m6: before tip the form shows once: the Team form card, else the form slide (%s %s)' % (P['cards'], P['slides']))
        lead = [x for x in P['cards'] if x in ('Head to head', 'Team form', 'Missing players', 'Season leaders')]
        check(lead and P['cards'][:len(lead)] == lead and 'Season leaders' in lead and P['leaders'] >= 3 and P['cards'].index('Season leaders') < P['cards'].index('Event info'), t + ' before tip: head to head, form, missing, leaders first (%s)' % P['cards'])
        check(not P['chart'] and 'summary' not in P['slides'] and not P['tip'], t + ' before tip: no chart, no court card repeating the tip time (%s)' % P['slides'])
        # player Season
        go(page, '#player/nba/3945274'); page.wait_for_timeout(700)
        S = page.evaluate("""(() => { const r = document.querySelector('[data-child]:not([hidden]) .stack'); const lg = r.querySelector('section[aria-label="Last game"]');
          const bx = [...r.querySelectorAll('.rtc-b')].map(g => [+g.querySelector('text').textContent, +g.querySelector('rect').getAttribute('y')]);
          return { cards: [...r.children].map(e => (e.getAttribute('aria-label') || '').replace(/,.*$/, '')).filter(Boolean), lgHref: lg && (lg.querySelector('.lgc-h') || {}).hash,
            lgBoxes: lg ? [...lg.querySelectorAll('.lgc-b dt')].map(e => e.textContent) : [], lgMore: lg ? lg.querySelector('.lgc-m').textContent : '',
            shoot: [...r.querySelectorAll('.shc-t > span:first-child')].map(e => e.textContent), bx }; })()""")
        want = ['Live now', 'Last game', 'Average RIVL Rating', 'Season averages', 'Shooting', 'RIVL rating and player traits']
        check([c for c in S['cards'] if c in want] == want and S['cards'][:2] == ['Live now', 'Last game'], t + ' player Season order (%s)' % S['cards'])
        check(S['lgHref'] == '#game/nba/401909952' and S['lgBoxes'] == ['PTS', 'REB', 'AST', 'STL'] and '11-22 FG' in S['lgMore'] and 'double-double' in S['lgMore'] and S['shoot'] == ['Field goals', '3 pointers', 'Free throws'],
              t + ' Last game in full, opening the game; Shooting rows (%s)' % S)
        ok = len(S['bx']) == 5 and all((a[0] > b[0]) == (a[1] < b[1]) for a in S['bx'] for b in S['bx'] if a[0] != b[0]) and max(v for v, _ in S['bx']) < 10
        check(ok, t + ' rating chart: boxes sit at their real height (higher rating higher), none at 10.0 (%s)' % S['bx'])
        go(page, '#player/nba/3945274/info'); page.wait_for_timeout(400)
        check(page.evaluate("document.querySelectorAll('[data-child]:not([hidden]) .trc').length") == 0, t + ' Info no longer holds the traits (moved to Season)')
        # team
        go(page, '#team/nba/13'); page.wait_for_timeout(700)
        T = page.evaluate("[...document.querySelector('[data-child]:not([hidden]) .stack').children].map(e => e.getAttribute('aria-label') || (e.querySelector('.sb-card') || {getAttribute: () => null}).getAttribute('aria-label')).filter(Boolean)")
        tw = ['Live now', 'Last game', 'Injuries', 'Team leaders', 'Recent form', 'Western Conference']
        check([c for c in T if c in tw] == tw and T[:2] == ['Live now', 'Last game'] and 'Info' not in T, t + ' team Details order, no Info card (%s)' % T)
        lt = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .tld-k')].map(e => e.textContent)")
        check(lt[:3] == ['Points', 'Rebounds', 'Assists'], t + ' Team leaders: points, rebounds, assists (%s)' % lt)
        go(page, '#team/nba/13/standings'); page.wait_for_selector('[data-child]:not([hidden]) .sb-card'); page.wait_for_timeout(300)
        g = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .sb-card')].map(e => e.getAttribute('aria-label'))")
        check(g and g[0] == 'Western Conference', t + ' team Standings open on the own conference (%s)' % g[:2])
        errors_clear(log, t)
        ctx.close()
    # the real live game (?fx=real): Details opens on what the header does not say
    ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE.replace('fx=1', 'fx=real') + '#game/nba/401909453'); settle(page); page.wait_for_timeout(800)
    cards = page.evaluate("[...((document.querySelector('[data-child]:not([hidden]) .stack') || {}).children || [])].map(e => e.getAttribute('aria-label')).filter(Boolean)")
    check(cards[:2] == ['Right now', 'Game flow'] and 'Top performers' in cards and not page.evaluate("document.querySelectorAll('[data-child]:not([hidden]) .ct-s[data-slide=summary]').length"), '[r11 i real] live Details on real data: Right now, Game flow, Top performers, no summary slide (%s)' % cards)
    ctx.close()


def r11_p(browser):
    """Round 11, stream P: the team and player headers are near-black with one faint glow (the game header's Option A);
    an NBA roster opens on the depth chart (Starters to 5th, PG to C, an injured player ringed with a cross, the key under
    it), General has the coach card on top and each row's round flag with its country code; college has no depth chart;
    standings zone heads stick under the pinned header while their zone scrolls past (opaque, column titles on every head)
    and the next head pushes them out; a highlighted team's row is a soft tint of its own colour, not green; on the game
    page the two teams each get their own tint. Light and dark, 384 wide."""
    for theme in ['light', 'dark']:
        t = '[r11 P %s]' % theme
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce')
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#team/nba/13/roster'); settle(page); page.wait_for_timeout(400)
        V = '[data-child]:not([hidden]) '
        d = page.evaluate("""(() => { const V = '[data-child]:not([hidden]) ';
          const sel = document.querySelector(V + '.spl-i[aria-selected="true"], ' + V + '.spl-i.is-on'); const heads = [...document.querySelectorAll(V + '.dc-hc')].map(e => e.textContent.trim());
          const pos = [...document.querySelectorAll(V + '.dc-p[role=rowheader]')].map(e => e.textContent.trim());
          const cells = document.querySelectorAll(V + '.dc-r:not(.dc-r--h) [role=cell]').length; const out = document.querySelectorAll(V + '.dc-c.is-out, ' + V + '.dc-c.is-dtd');
          const inj = [...out].map(e => ({ x: !!e.querySelector('.dc-x'), ring: getComputedStyle(e.querySelector('.av')).boxShadow, nm: getComputedStyle(e.querySelector('.dc-n')).color }));
          const ok = document.querySelector(V + '.dc-c:not(.is-out):not(.is-dtd) .dc-n'); const key = [...document.querySelectorAll(V + '.dc-k')].map(e => e.textContent.trim());
          const disc = getComputedStyle(document.querySelector(V + '.dc-c .av')).backgroundColor;
          return { sel: sel ? sel.textContent.trim() : null, heads, pos, cells, inj, okInk: ok ? getComputedStyle(ok).color : null, key, empty: document.querySelectorAll(V + '.dc-c--none').length, disc,
            first: (document.querySelector(V + '.dc-r:not(.dc-r--h) .dc-n') || {}).textContent }; })()""")
        check(d['sel'] == 'Depth chart' and d['heads'] == ['Starters', '2nd', '3rd', '4th', '5th'] and d['pos'] == ['PG', 'SG', 'SF', 'PF', 'C'] and d['cells'] == 25,
              '%s NBA roster opens on the depth chart: Starters to 5th, PG to C, 25 slots %s' % (t, {k: d[k] for k in ['sel', 'heads', 'pos', 'cells']}))
        check(d['first'] == 'L. Doncic' and d['empty'] >= 1, '%s short names ("L. Doncic") and a dash for an empty slot (%s, %d empty)' % (t, d['first'], d['empty']))
        check(len(d['inj']) >= 1 and all(i['x'] and i['ring'] != 'none' and i['nm'] != d['okInk'] for i in d['inj']), '%s an injured player: ring, cross badge, greyed name %s' % (t, d['inj'][:2]))
        check(d['key'] == ['Out', 'Day to day'], '%s the key under the grid (%s)' % (t, d['key']))
        check(d['disc'] == 'rgb(255, 255, 255)', '%s headshots sit on a white disc (%s)' % (t, d['disc']))
        cf = page.evaluate("(() => { const V = '[data-child]:not([hidden]) '; const c = document.querySelector(V + '.rr-coach'); return { coach: c ? c.textContent : '', first: !!c && c === document.querySelector(V + '.stack > .card') }; })()")
        check('JJ Redick' in cf['coach'] and cf['first'], '%s m1: the coach card on top of the Depth chart view too (%s)' % (t, cf))
        # m2: a roster tap opens the card already filled (the row's name and the team colour), before the player loads
        for sel in ['.dc-c:not(.dc-c--none)', None]:
            if sel is None:
                page.click(V + '.spl-i:has-text("General")'); page.wait_for_timeout(250); sel = '.rr a.rr-a'
            page.evaluate("(s) => { window.__qc = null; new MutationObserver((l, o) => { const q = document.querySelector('.ov--qc .qc'); if (q) { const h = q.querySelector('.qc-hero');"
                          " window.__qc = { name: q.querySelector('.qc-name').textContent.trim(), team: !h.classList.contains('is-noteam'), style: h.getAttribute('style') || '' }; o.disconnect(); } }).observe(document.body, { childList: true, subtree: true }); }", sel)
            page.locator(V + sel).first.click(); page.wait_for_selector('.ov--qc .qc'); page.wait_for_timeout(200)
            q = page.evaluate('window.__qc')
            check(q and len(q['name']) > 3 and q['team'] and '--team-l:#' in q['style'], '%s m2: a roster tap (%s) opens the card at once with the name and the team colour (%s)' % (t, sel, q))
            page.keyboard.press('Escape'); page.wait_for_timeout(450)
        # m2: a failed load keeps the passed name and offers Try again
        page.evaluate("import('./ui/components/quickcard.js').then((m) => m.openPlayerCard('nba', '9999999991', { name: 'Test Player', team: null }))")
        page.wait_for_selector('.ov--qc .qc-retry', timeout=8000)
        fl = page.evaluate("(() => { const q = document.querySelector('.ov--qc .qc'); return { name: q.querySelector('.qc-name').textContent.trim(), retry: Math.round(q.querySelector('.qc-retry').getBoundingClientRect().height) }; })()")
        check(fl['name'] == 'TestPlayer' or fl['name'] == 'Test Player' or fl['name'].replace(' ', '') == 'TestPlayer', '%s m2: a failed load still shows the passed name (%s)' % (t, fl))
        check(fl['retry'] >= 44, '%s m2: a failed load offers a 44 px Try again (%s)' % (t, fl))
        page.keyboard.press('Escape'); page.wait_for_timeout(450)
        g = page.evaluate("""(() => { const V = '[data-child]:not([hidden]) '; const c = document.querySelector(V + '.rr-coach');
          const row = [...document.querySelectorAll(V + '.rr')].find(e => /Luka Doncic/.test(e.textContent));
          return { coach: c ? c.textContent.replace(/\\s+/g, ' ').trim() : null, first: c && c === document.querySelector(V + '.stack > .card'), luka: row ? row.querySelector('.rr-s').textContent.replace(/\\s+/g, ' ').trim() : null,
            flag: row ? !!row.querySelector('.rr-flg') : false, groups: [...document.querySelectorAll(V + '.rr-h')].map(e => e.textContent.trim()) }; })()""")
        check(g['coach'] and 'JJ Redick' in g['coach'] and 'Coach' in g['coach'] and g['first'], '%s General: the coach card on top (%s)' % (t, g['coach']))
        check(g['luka'] and '#3' in g['luka'] and 'Guard' in g['luka'] and g['luka'].endswith('SLO') and g['flag'], '%s a row: number, position, round flag with the country code (%s)' % (t, g['luka']))
        check(g['groups'][:3] == ['Guard', 'Forward', 'Center'], '%s grouped by position (%s)' % (t, g['groups']))
        go(page, '#team/ncaam/150/roster'); page.wait_for_timeout(300)
        c = page.evaluate("(() => { const V = '[data-child]:not([hidden]) '; return { dc: document.querySelectorAll(V + '.dc-r').length, pills: [...document.querySelectorAll(V + '.spl-i')].map(e => e.textContent.trim()), coach: (document.querySelector(V + '.rr-coach') || {}).textContent || '', groups: [...document.querySelectorAll(V + '.rr-h')].map(e => e.textContent.trim()) }; })()")
        check(c['dc'] == 0 and 'Depth chart' not in c['pills'] and 'Jon Scheyer' in c['coach'] and 'Guard' in c['groups'], '%s college: no depth chart, coach on top, grouped by position %s' % (t, c))
        # m4: a team colour too close to the card (white, yellows, very light) takes the second colour, else the grey highlight
        tn = page.evaluate("""(async () => { const c = await import('./ui/color.js'); const card = { light: '#FFFFFF', dark: '#1A1C20' };
          const vis = (t, th) => (t[th][0] === '#' ? c.distance(t[th], card[th]) : 1);
          const cases = [['FFFFFF', null], ['FFFFFF', '00843D'], ['FDB927', '552583'], ['FFCD00', null], ['C4CED4', '0C2340'], ['5C2F83', null], ['000000', null]];
          return cases.map(([color, altColor]) => { const t = c.rowTint({ color, altColor }); return [color, t.light, t.dark, Math.min(vis(t, 'light'), vis(t, 'dark')) >= c.TINT_MIN, c.contrast(t.light[0] === '#' ? t.light : '#E6E8EC', '#1B1C20') >= 4.5]; }); })()""")
        check(all(x[3] and x[4] for x in tn) and tn[0][1] == 'var(--sb-hi-home)' and tn[1][1] != tn[0][1] and tn[1][1][0] == '#' and tn[3][1] == 'var(--sb-hi-home)' and tn[5][1][0] == '#',
              '%s m4: every row tint is visible on the card in both themes (second colour, then grey) %s' % (t, tn))
        # standings: zone heads stick and hand over; the team's own tint
        go(page, '#team/nba/13/standings'); page.wait_for_timeout(400)
        st = page.evaluate("""async () => { const V = '[data-child]:not([hidden]) '; const secs = [...document.querySelectorAll(V + '.sb-card')][0].querySelectorAll('.sb-sec');
          const pi = secs[1]; const h = pi.querySelector('.sb-h'); const pin = parseFloat(getComputedStyle(h).top);
          const rows = pi.querySelectorAll('.sb-r'); const mid = rows[1].getBoundingClientRect().top + scrollY;
          scrollTo(0, mid - pin - 4); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const hr = h.getBoundingClientRect(); const first = secs[0].querySelector('.sb-h').getBoundingClientRect();
          const bg = getComputedStyle(h).backgroundColor; const cols = [...h.querySelectorAll('[role=columnheader]')].map(e => e.textContent.trim()).filter(Boolean);
          return { pin, top: Math.round(hr.top), firstBottom: Math.round(first.bottom), bg, cols }; }""")
        check(abs(st['top'] - st['pin']) <= 1 and st['firstBottom'] <= st['pin'] + 1, '%s Play-In head sticks under the pinned tabs, the Playoffs head pushed out %s' % (t, st))
        check(not st['bg'].startswith('rgba') or st['bg'].endswith(', 1)'), '%s the stuck head is opaque (%s)' % (t, st['bg']))
        check(st['cols'][:4] == ['Play-In', 'W-L', 'PCT', 'STR'], '%s every zone head carries the column titles (%s)' % (t, st['cols']))
        mine = page.evaluate("(() => { const r = document.querySelector('[data-child]:not([hidden]) .sb-r.is-mine'); return r ? { tint: r.classList.contains('is-tint'), bg: getComputedStyle(r).backgroundColor } : null; })()")
        green = page.evaluate("(() => { const e = document.createElement('i'); e.style.color = 'var(--sb-hi-away)'; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; })()")
        check(mine and mine['tint'] and mine['bg'] != green, '%s the team row is a tint of its own colour, not the green (%s, green %s)' % (t, mine, green))
        go(page, '#game/nba/401910201/standings'); page.wait_for_timeout(500)
        gm = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .sb-r.is-away, [data-child]:not([hidden]) .sb-r.is-home')].map(r => [r.className.match(/is-(away|home)/)[1], r.classList.contains('is-tint'), getComputedStyle(r).backgroundColor])")
        check(len(gm) == 2 and len(set(x[2] for x in gm)) == 2, '%s game page: each team its own row tint %s' % (t, gm))
        errors_clear(log, t)
        ctx.close()


R11W_MP4 = {}


def r11_w(browser):
    """Round 11, stream W (Ray's Watch video, Dec 7): a pool of three players. The next and last clips wait in their own
    slides paused on frame 0, so a swipe drags in the clip's real first frame (a canvas still over ESPN's thumbnail);
    nothing switches while the finger is down; the clip plays the moment the page snaps (under 100 ms here, from frame
    0); a caption leaving upward is hidden before it reaches the tabs; no spinner on a ready clip. Clips are the local
    test files (tests/ui/*.mp4), cycled by address."""
    files = ['vert', 'fake_up', 'test']
    for f in files:
        if f not in R11W_MP4:
            R11W_MP4[f] = open(os.path.join(ROOT, 'tests', 'ui', f + '.mp4'), 'rb').read()
    for motion in ['no-preference', 'reduce']:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion=motion)
        log = []
        page = new_page(ctx, log)
        seen = {}
        def clips(route):
            u = route.request.url
            if u not in seen:
                seen[u] = files[len(seen) % 3]
            route.fulfill(status=200, content_type='video/mp4', body=R11W_MP4[seen[u]], headers={'access-control-allow-origin': '*'})
        page.route(lambda u: u.split('?')[0].endswith(('.mp4', '.m3u8')), clips)
        t = '[r11 w %s]' % motion
        page.goto(BASE.replace('fx=1', 'fx=real') + '#watch'); settle(page)
        page.wait_for_selector('[data-tab=watch] .wv-slot video')
        page.wait_for_function("[...document.querySelectorAll('[data-tab=watch] .wv')].slice(0, 2).every((s) => s.querySelector('.wv-slot.has-still'))", timeout=8000)
        POOL = """(() => { const sl = [...document.querySelectorAll('[data-tab=watch] .wv')];
          return sl.slice(0, 4).map((s) => { const v = s.querySelector('video'); const c = s.querySelector('.wv-still');
            return v ? { on: s.classList.contains('is-on'), paused: v.paused, t: Math.round(v.currentTime * 100) / 100, muted: v.muted, still: !!c } : { on: s.classList.contains('is-on'), still: !!c, none: 1 }; }); })()"""
        p0 = page.evaluate(POOL)
        check(p0[0].get('on') and not p0[0].get('paused') and p0[1].get('paused') and p0[1].get('t') == 0 and p0[1].get('muted') and p0[2].get('none'),
              t + ' first clip plays; the next waits in its own slide, paused on frame 0 and muted (%s)' % p0)
        check(p0[1].get('still'), t + ' the next clip shows its own first frame (a canvas still), not the thumbnail')
        cdp = ctx.new_cdp_session(page)
        h = page.evaluate("document.querySelector('[data-tab=watch] .wp').clientHeight")
        # round 12 W2: the clips run under the floating bottom bar, so the finger starts on the clip just above the bar
        y0 = min(h - 60, page.evaluate("Math.round(document.querySelector('#tabbar').getBoundingClientRect().top)") - 16)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 190, 'y': y0}]})
        for i in range(1, 13):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 190, 'y': y0 - h * 0.5 * i / 12}]}); page.wait_for_timeout(16)
        page.wait_for_timeout(350)
        mid = page.evaluate(POOL)
        gone = page.evaluate("document.querySelector('[data-tab=watch] .wv .wv-cap').classList.contains('is-gone')")
        check(mid[0].get('on') and mid[1].get('paused') and mid[1].get('t') == 0, t + ' a finger held mid-swipe switches nothing; the incoming clip still sits on frame 0 (%s)' % mid[:2])
        check(gone, t + ' the leaving caption is hidden past a quarter screen (no overlap with the tabs)')
        def arm(k):
            # listeners for the clip at slide k: the snap (scroll reaching it), play() asked, its first playing frame
            page.evaluate("""(k) => { window.__w = {}; const p = document.querySelector('[data-tab=watch] .wp');
              p.addEventListener('scroll', () => { if (!window.__w.at && Math.abs(p.scrollTop - k * p.clientHeight) < 1) window.__w.at = performance.now(); });
              const v = document.querySelectorAll('[data-tab=watch] .wv')[k].querySelector('video');
              const P = HTMLMediaElement.prototype.play; v.play = function () { if (!window.__w.call) window.__w.call = performance.now(); return P.call(this); };
              const cb = (now, md) => { if (!v.paused && !window.__w.play) { window.__w.play = now; window.__w.mt = md.mediaTime; window.__w.pres = md.presentationTime; } else if (!window.__w.play) v.requestVideoFrameCallback(cb); };
              v.requestVideoFrameCallback(cb); }""", k)
        def lift(k):
            page.evaluate("window.__w.end = performance.now()")
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            page.wait_for_function("window.__w.play", timeout=5000)
            m = page.evaluate("window.__w")
            page.wait_for_function("(k) => document.querySelectorAll('[data-tab=watch] .wv')[k].classList.contains('is-on')", arg=k, timeout=3000)   # the page has landed
            # m7: from the moment the clip should start (the snap; under reduced motion the lift, since the clip does not wait for
            # the browser's glide) to the first playing frame's presentation time (rVFC presentationTime, not the later callback)
            t0 = m.get('end') if motion == 'reduce' else m.get('at')
            ms = (m.get('pres') or m.get('play')) - t0 if t0 is not None and m.get('play') else None
            ask = m['call'] - t0 if t0 is not None and m.get('call') else None
            return m, ms, ask
        arm(1)
        for i in range(13, 19):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 190, 'y': y0 - h * 0.5 * i / 12}]}); page.wait_for_timeout(16)
        m, ms, ask = lift(1)
        p1 = page.evaluate(POOL)
        check(m.get('mt') is not None and m['mt'] < 0.1, t + ' it starts from its first frame (first playing frame at %s s)' % m.get('mt'))
        check(p1[1].get('on') and not p1[1].get('paused') and p1[0].get('paused') and p1[0].get('t') == 0 and p1[2].get('paused') and p1[2].get('t') == 0,
              t + ' after the swipe: last and next clips wait on frame 0 in their slides (%s)' % p1[:3])
        check(page.evaluate("document.querySelectorAll('[data-tab=watch] video').length") == 3, t + ' three players in all (the pool)')
        check(not page.evaluate("document.querySelector('[data-tab=watch] .wv-slot.is-wait')"), t + ' no spinner on a clip that is ready')
        # two more swipes (1 to 2, 2 to 3): play() asked for at once every time; the first frame within 100 ms (median of three,
        # so one slow decode on a loaded machine does not decide it)
        times, asks = [ms], [ask]
        for k in (2, 3):
            page.wait_for_function("(k) => { const v = document.querySelectorAll('[data-tab=watch] .wv')[k].querySelector('video'); return v && v.readyState >= 2; }", arg=k, timeout=8000)
            page.wait_for_timeout(500)
            arm(k)
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 190, 'y': y0}]})
            for i in range(1, 19):
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 190, 'y': y0 - h * 0.5 * i / 12}]}); page.wait_for_timeout(16)
            _, mk, ak = lift(k)
            times.append(mk); asks.append(ak)
        where = 'lift' if motion == 'reduce' else 'snap'
        check(all(a is not None and a < (60 if motion == 'reduce' else 16) for a in asks), t + ' play() is asked for on the %s every swipe, not after a wait (%s ms)' % (where, [round(a, 1) if a is not None else None for a in asks]))
        ok = [x for x in times if x is not None]
        check(len(ok) == 3 and sorted(ok)[1] < 100, t + ' the clip plays within 100 ms of the %s (median of three swipes, %s ms)' % (where, [round(x, 1) for x in ok]))
        tr = page.evaluate("getComputedStyle(document.querySelector('[data-tab=watch] .wv-cap')).transitionDuration")
        check((tr == '0s') == (motion == 'reduce'), t + ' the caption fade is off under reduced motion (%s)' % tr)
        # the clip viewer an article opens shares the players' first-frame stills (a copy; the Watch slide keeps its own)
        page.evaluate("""(async () => { const w = await import('./screens/watch.js'); const m = await import('./models/watch.js');
          const a = await RV.watch({ feed: 'forYou', limit: 200 }); const items = m.watch(a, {}).items.slice(0, 3);
          window.__sv = w.openStory([{ key: 'r11w', kind: 'game', label: 'Clips', items }], 0, {}); })()""")
        page.wait_for_selector('.ly .sv')
        sv = page.evaluate("[!!document.querySelector('.ly .sv-slot.has-still .wv-still'), !!document.querySelector('[data-tab=watch] .wv .wv-slot.has-still .wv-still'), [...document.querySelectorAll('[data-tab=watch] video')].every((v) => v.paused)]")
        check(sv == [True, True, True], t + ' story viewer: the first clip shows its own first frame, Watch keeps its still and pauses (%s)' % sv)
        page.keyboard.press('Escape')
        page.wait_for_selector('.ly', state='detached')
        page.click('#tabbar [data-tab=today]'); settle(page)
        check(page.evaluate("[...document.querySelectorAll('video')].every((v) => v.paused)"), t + ' leaving Watch pauses every player')
        errors_clear(log, t)
        ctx.close()


R12W_SLIDE = """(k) => { const s = document.querySelectorAll('[data-tab=watch] .wv')[k]; if (!s) return null; const v = s.querySelector('video'); const f = s.querySelector('.wv-fill');
  const R = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
  const cap = s.querySelector('.wv-cap'), game = s.querySelector('.wv-game'), bar = document.querySelector('#tabbar');
  const fs = getComputedStyle(f); const scrim = getComputedStyle(s, '::after');
  return { cls: s.className, whole: s.classList.contains('wv--whole'), v: v ? R(v) : null, fit: v ? getComputedStyle(v).objectFit : null, size: v ? [v.videoWidth, v.videoHeight] : null,
    fill: fs.display, fillR: R(f), filter: fs.filter, hasFill: s.classList.contains('has-fill'), slide: R(s), wrap: R(document.querySelector('[data-tab=watch] .wp-wrap')),
    cap: R(cap), capShadow: getComputedStyle(cap).textShadow, game: game ? R(game) : null, gameBlur: game ? getComputedStyle(game).backdropFilter : null,
    bar: R(bar), barBg: getComputedStyle(bar).backgroundColor, barShadow: getComputedStyle(bar, '::before').boxShadow, barZ: +getComputedStyle(bar).zIndex,
    scrimH: parseFloat(scrim.height), scrimBg: scrim.backgroundImage, top: R(document.querySelector('[data-tab=watch] .wt')), topBg: getComputedStyle(document.querySelector('[data-tab=watch] .wt')).backgroundImage,
    tabShadow: getComputedStyle(document.querySelector('[data-tab=watch] .wt-row')).textShadow, tab: getComputedStyle(document.querySelector('[data-tab=watch] .wt-tab')).color }; }"""


def r12_w(browser):
    """Round 12, stream W2 (Ray, Dec 7, 7:17 AM): Watch fills the whole screen like Reels. The clip runs from the very top
    (behind the tabs and pills) to the very bottom (behind the floating bottom bar): no black strip. Upright clips cover;
    a wide clip (by its file's size, or wide or talk by its data) shows whole, centred, over a blurred and darkened copy of
    the same clip that fills the rest. Tabs, pills, caption and Go to game float on scrims with a text shadow; the caption
    sits above the bar; the bar floats over the clip with a soft shadow. 384x832 and 412x915, light and dark. Clips are
    the local test files: vert (406x720), fake_up (1080x1920) and test (640x360, a wide file)."""
    from PIL import Image
    shots = '/home/claude/audit/r12/w/'
    os.makedirs(shots, exist_ok=True)
    for f in ['vert', 'fake_up', 'test']:
        if f not in R11W_MP4:
            R11W_MP4[f] = open(os.path.join(ROOT, 'tests', 'ui', f + '.mp4'), 'rb').read()
    order = ['vert', 'fake_up', 'test', 'test']
    def black_rows(path):
        im = Image.open(path).convert('L'); w, h = im.size; px = im.load()
        return [y for y in range(h) if max(px[x, y] for x in range(0, w, 3)) < 4]
    def luma(path, box):
        im = Image.open(path).convert('L').crop(box); d = list(im.tobytes()); return sum(d) / max(1, len(d))
    for vw, vh in [(384, 832), (412, 915)]:
        for theme in ['light', 'dark']:
            t = '[r12 w %dx%d %s]' % (vw, vh, theme)
            ctx = browser.new_context(viewport={'width': vw, 'height': vh}, is_mobile=True, has_touch=True, color_scheme=theme, reduced_motion='reduce')
            ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify(%r)) } catch (e) {}" % theme)
            log = []
            page = new_page(ctx, log)
            files = {}   # each slide's own file, by its source address (read from the page first)
            def clips(route):
                u = route.request.url
                f = 'test' if 'r12wide' in u else files.get(u, 'vert')
                route.fulfill(status=200, content_type='video/mp4', body=R11W_MP4[f], headers={'access-control-allow-origin': '*'})
            page.route(lambda u: u.split('?')[0].endswith(('.mp4', '.m3u8')), clips)
            page.goto(BASE.replace('fx=1', 'fx=real') + '#watch'); settle(page)
            urls = page.evaluate("""(async () => { const w = await import('./screens/watch.js'); const m = await import('./models/watch.js');
              const a = await RV.watch({ feed: 'forYou', limit: 200 }); return m.watch(a, {}).items.slice(0, 4).map((i) => w.sourcesOf(i.clip)); })()""")
            for i, l in enumerate(urls):
                for u in l:
                    files[u] = order[i]
            page.reload(); settle(page)
            page.wait_for_selector('[data-tab=watch] .wv-slot video')
            for k, kind in [(0, 'upright 406x720'), (1, 'upright 1080x1920'), (2, 'wide file 640x360')]:
                page.evaluate("(k) => { const p = document.querySelector('[data-tab=watch] .wp'); p.scrollTop = k * p.clientHeight; }", k)
                page.wait_for_function("(k) => { const s = document.querySelectorAll('[data-tab=watch] .wv')[k]; const v = s && s.querySelector('video'); return s.classList.contains('is-on') && v && !v.paused && v.readyState >= 2; }", arg=k, timeout=8000)
                page.wait_for_timeout(400)
                S = page.evaluate(R12W_SLIDE, k)
                full = [0, 0, vw, vh]
                path = shots + 'r12w-%dx%d-%s-%d.png' % (vw, vh, theme, k)
                page.screenshot(path=path)
                check(S['wrap'] == full and S['slide'] == full, '%s %s: the pager and the slide fill the viewport, top to bottom (%s %s)' % (t, kind, S['wrap'], S['slide']))
                check(S['v'] == full, '%s %s: the video element covers the whole viewport, under the bar (%s)' % (t, kind, S['v']))
                if k < 2:
                    check(not S['whole'] and S['fit'] == 'cover' and S['fill'] == 'none', '%s %s: an upright clip covers (fit %s, fill %s)' % (t, kind, S['fit'], S['fill']))
                else:
                    check(S['whole'] and S['fit'] == 'contain', '%s %s: a wide file shows whole (fit %s, %s)' % (t, kind, S['fit'], S['cls']))
                    fr = S['fillR']
                    check(S['fill'] == 'block' and S['hasFill'] and fr[0] <= 0 and fr[1] <= 0 and fr[2] >= vw and fr[3] >= vh, '%s %s: a blurred copy of the clip fills the viewport (%s %s)' % (t, kind, S['fill'], fr))
                    check('blur' in S['filter'] and 'brightness' in S['filter'], '%s %s: the fill is blurred and darkened (%s)' % (t, kind, S['filter']))
                br = black_rows(path)
                if k == 2:
                    # the band between the scrims and the whole picture shows the blurred clip, not black (the canvas
                    # cannot be read back: the clip comes from another host)
                    y = int((vh - vw * 9 / 16) / 2)
                    fb = luma(path, (0, y - 80, vw, y - 20))
                    check(fb > 20, '%s %s: above the whole picture the blurred clip shows (mean luma %.0f)' % (t, kind, fb))
                check(not br, '%s %s: no black strip anywhere on screen (%d black rows %s)' % (t, kind, len(br), br[:4]))
                check(S['cap'][3] <= S['bar'][1] - 8 and S['game'] and S['game'][3] <= S['bar'][1] - 8, '%s %s: caption and Go to game sit above the bar (%s %s, bar %s)' % (t, kind, S['cap'], S['game'], S['bar']))
                check(S['capShadow'] != 'none' and S['tabShadow'] != 'none' and 'blur' in (S['gameBlur'] or ''), '%s %s: caption and tabs carry a text shadow, Go to game a frosted pill (%s)' % (t, kind, S['gameBlur']))
                check(S['scrimH'] >= vh * 0.45 and S['scrimBg'].count('gradient') == 2 and S['top'][1] == 0 and S['topBg'].count('gradient') == 2, '%s %s: soft scrims top and bottom (bottom %s px)' % (t, kind, S['scrimH']))
                check(S['tab'] in ('rgb(255, 255, 255)', 'rgba(255, 255, 255, 0.72)') or S['tab'].startswith('rgba(255, 255, 255'), '%s %s: the tabs are white over the clip (%s)' % (t, kind, S['tab']))
                check(S['bar'][3] < vh and S['barBg'] in ('rgba(0, 0, 0, 0)', 'transparent') and S['barShadow'] != 'none' and S['barZ'] > 0, '%s %s: the bar floats over the clip with a shadow and nothing behind it (%s %s)' % (t, kind, S['barBg'], S['barShadow'][:40]))
                # legibility: the scrim darkens the band the caption sits in (left margin, no text) and the band under the tabs
                cb = luma(path, (2, S['cap'][1], 10, S['cap'][3])); tb = luma(path, (2, 48, 10, 60))
                check(cb < 110, '%s %s: the caption band is darkened by the scrim (mean luma %.0f)' % (t, kind, cb))
            # a clip that is wide by its data (no upright file) shows whole from its first paint, before the file says so;
            # opened the way a video card opens it (#watch/<clip id>, the clip kept by core/cliplink.js)
            page.evaluate("""(async () => { const l = await import('./core/cliplink.js'); const a = await RV.watch({ feed: 'forYou', limit: 200 });
              const raw = a.clips ? a.clips[5] : null; const c = Object.assign({}, raw || {}, { id: 'r12wide', mp4: 'https://example.invalid/r12wide.mp4', sources: [], vertical: null, mp4Vertical: null, kind: 'play', title: 'Wide test clip' });
              location.hash = l.clipHref(c); })()""")
            page.wait_for_timeout(300)
            page.wait_for_selector('[data-tab=watch] .wv.wv--whole[data-i="0"]', timeout=5000)
            page.wait_for_function("(() => { const v = document.querySelector('[data-tab=watch] .wv[data-i=\"0\"] video'); return v && !v.paused && v.readyState >= 2; })()", timeout=8000)
            page.wait_for_timeout(400)
            S = page.evaluate(R12W_SLIDE, 0)
            path = shots + 'r12w-%dx%d-%s-datawide.png' % (vw, vh, theme)
            page.screenshot(path=path)
            check(S['whole'] and S['fit'] == 'contain' and S['fill'] == 'block' and S['hasFill'], '%s a wide clip by its data: whole over the blurred fill (%s)' % (t, S['cls']))
            check(not black_rows(path), '%s a wide clip by its data: no black strip' % t)
            errors_clear(log, t)
            ctx.close()


R11N_STRIP = """(() => { const S = document.querySelector('main > section:not([hidden]) .rh-strip .ls'); if (!S) return null; const sb = S.getBoundingClientRect();
  return [...S.querySelectorAll('.ls-i')].map((b) => { const r = b.getBoundingClientRect(); const a = getComputedStyle(b, '::after'); const svg = b.querySelector('svg.ls-ball'); const im = b.querySelector('.ls-m img'); const mk = b.querySelector('.ls-m');
    return { lk: b.dataset.lk, sel: b.getAttribute('aria-selected') === 'true', color: getComputedStyle(b).color, bg: getComputedStyle(b).backgroundColor, img: im ? im.getAttribute('src') : null,
      mark: mk ? [Math.round(mk.getBoundingClientRect().width), Math.round(mk.getBoundingClientRect().height)] : null, lift: getComputedStyle(im || svg || b).filter,
      svg: svg ? svg.innerHTML.replace(/\\s+/g, ' ') : null, gw: svg ? Math.round(svg.getBoundingClientRect().width) : 0, stroke: svg ? getComputedStyle(svg).stroke : null, fill: svg ? getComputedStyle(svg).fill : null,
      ul: a.content !== 'none' && a.content !== 'normal' ? { h: parseFloat(a.height), w: parseFloat(a.width), bg: a.backgroundColor, bottom: Math.round(r.bottom - parseFloat(a.bottom || 0)) } : null,
      w: Math.round(r.width), stripBottom: Math.round(sb.bottom), itemBottom: Math.round(r.bottom) }; }); })()"""


def r11_n(browser):
    """Round 11, stream N (Ray's video, Dec 7), with round 12's strip (Ray picked B, Deep green). 1. The strip: the
    selected league sits on the darker rounded-top block with the neon bar 3 px tall along its bottom edge at the band's
    bottom (round 11's short white bar and no block are replaced). 2. The marks are the real league logos on a soft shadow
    (All the filled ball), all labels white, 28 px; men's and women's college have different marks (round 11's white
    line drawings are replaced). 3. Bottom tabs Games, Leagues, For you, Watch; no Following tab and no GAMES / LEAGUES switch; Leagues opens on
    the strip's league, a choice shared with Games; Following's lists (teams, players, games, leagues, with Edit and Add)
    are For you's views; old addresses redirect in place; the bar's capsule slides and the bar shrinks on the new tab set.
    384x832, light and dark, ?fx=1 and ?fx=real."""
    shots = '/home/claude/audit/r11/n/'
    os.makedirs(shots, exist_ok=True)
    for fx in ['1', 'real']:
        base = BASE if fx == '1' else BASE.replace('fx=1', 'fx=real')
        for theme in ['light', 'dark']:
            tag = '[r11 n fx=%s %s]' % (fx, theme)
            ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce', color_scheme=theme)
            ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify(%r)) } catch (e) {}" % theme)
            log = []
            page = new_page(ctx, log)
            page.goto(base + '#today'); settle(page); page.wait_for_timeout(300)
            bar = page.evaluate("[...document.querySelectorAll('#tabbar a')].map(a => [a.dataset.tab, a.querySelector('.tab-label').textContent, a.getAttribute('href')])")
            check(bar == [['today', 'Games', '#today'], ['leagues', 'Leagues', '#leagues'], ['foryou', 'For you', '#foryou'], ['watch', 'Watch', '#watch']], tag + ' bottom tabs Games, Leagues, For you, Watch (%s)' % bar)
            check(page.locator('main > section[data-tab=following], main .gsw').count() == 0, tag + ' no Following tab root and no GAMES / LEAGUES switch')
            for h in ['#today', '#leagues']:
                page.goto(base + h); settle(page); page.wait_for_timeout(200)
                S = page.evaluate(R11N_STRIP)
                check(S and [x['lk'] for x in S] == ['all', 'nba', 'wnba', 'ncaam', 'ncaaw'], '%s %s: the strip All, NBA, WNBA, NCAAM, NCAAW (%s)' % (tag, h, S and [x['lk'] for x in S]))
                if not S:
                    continue
                sel = [x for x in S if x['sel']]; off = [x for x in S if not x['sel']]
                check(len(sel) == 1 and all(x['color'] == 'rgb(255, 255, 255)' for x in S),
                      '%s %s: every label white on the band (round 12 B) (%s)' % (tag, h, [(x['lk'], x['color']) for x in S]))
                blk = 'rgb(10, 68, 48)' if theme == 'light' else 'rgb(7, 48, 31)'
                check(sel and sel[0]['bg'] == blk and all(x['bg'] in ('rgba(0, 0, 0, 0)', 'transparent') for x in off), '%s %s: the selected league on the darker block, the others on the band (%s)' % (tag, h, [x['bg'] for x in S]))
                u = sel[0]['ul'] if sel else None
                check(u and abs(u['h'] - 3) < 0.5 and abs(u['w'] - sel[0]['w']) <= 1 and u['bg'] == 'rgb(46, 242, 122)' and abs(sel[0]['itemBottom'] - sel[0]['stripBottom']) <= 1,
                      '%s %s: the neon bar 3 px tall along the selected block\'s bottom edge at the strip\'s bottom (%s)' % (tag, h, sel and sel[0]))
                check(not any(x['ul'] for x in off), '%s %s: no bar under the others' % (tag, h))
                check(S[0]['svg'] and not S[0]['img'] and all(x['img'] and not x['svg'] for x in S[1:]) and all(x['mark'] == [28, 28] and 'drop-shadow' in (x['lift'] or '') for x in S),
                      '%s %s: All the filled ball, the others the real league logos, 28 px on a soft shadow (%s)' % (tag, h, [(x['lk'], x['img'], x['mark'], x['lift']) for x in S]))
                check(len(set(x['svg'] or x['img'] for x in S)) == 5, '%s %s: five different marks; men\'s and women\'s college differ' % (tag, h))
            page.goto(base + '#today'); settle(page)
            page.screenshot(path=shots + 'r11n-games-%s-fx%s.png' % (theme, fx))
            # Leagues: its own tab on the strip's league; the choice is shared with Games
            page.click('#tabbar a[data-tab=leagues]'); settle(page)
            page.click('main > section[data-tab=leagues] .ls-i[data-lk=wnba]'); settle(page); page.wait_for_timeout(300)
            L = page.evaluate("[location.hash, document.documentElement.dataset.page, [...document.querySelectorAll('#tabbar [aria-current=page]')].map(a => a.dataset.tab), !!document.querySelector('main > section[data-tab=leagues] .lgs[data-league=wnba]'), !!document.querySelector('main > section[data-tab=leagues] .dr5'), JSON.parse(localStorage.getItem('hw:app:prefs') || '{}').league]")
            check(L == ['#league/wnba', 'leagues', ['leagues'], True, False, 'wnba'], tag + ' Leagues: the strip picks WNBA, its sections, no day row, Leagues lit, the choice stored (%s)' % L)
            page.screenshot(path=shots + 'r11n-leagues-%s-fx%s.png' % (theme, fx))
            page.click('#tabbar a[data-tab=today]'); settle(page); page.wait_for_timeout(200)
            g = page.evaluate("document.querySelector('main > section[data-tab=today] .ls-i[aria-selected=true]').dataset.lk")
            check(g == 'wnba', tag + ' Games shows the league picked on Leagues (%s)' % g)
            page.click('main > section[data-tab=today] .ls-i[data-lk=all]'); settle(page)
            page.click('#tabbar a[data-tab=leagues]'); settle(page); page.wait_for_timeout(200)
            l2 = page.evaluate("[location.hash, document.querySelector('main > section[data-tab=leagues] .ls-i[aria-selected=true]').dataset.lk, document.querySelectorAll('main > section[data-tab=leagues] .lgl-r').length]")
            check(l2[1] == 'all' and l2[2] >= 5, tag + ' back on Leagues, the strip\'s All from Games wins: the league list (%s)' % l2)
            # For you: the personal tab, with Following's lists (round 11 F: the follows row on the feed and the Edit sheet)
            page.click('#tabbar a[data-tab=foryou]'); settle(page)
            page.wait_for_selector('main > section[data-tab=foryou] .fd-fol-e' if fx == '1' else 'main > section[data-tab=foryou] .fy-btn')
            if fx == '1':
                page.click('main > section[data-tab=foryou] .fd-fol-e'); page.wait_for_selector('.ov .fy-ed .fw-grid'); page.wait_for_timeout(400)
                F = page.evaluate("[location.hash, document.querySelectorAll('.ov .fy-ed .fw-grid .fw-tile:not(.fw-tile--add)').length, !!document.querySelector('.ov .fy-ed .fw-add'), [...document.querySelectorAll('.ov .fy-ed .fw-st-a')].map(e => e.textContent.trim()), !!document.querySelector('.ov .fy-ed .fy-ed-l .pill')]")
                check(F[0] == '#foryou' and F[1] >= 1 and F[2] and 'Edit' in F[3] and F[4], tag + ' For you, the Edit sheet on My teams: the followed teams, Add, Edit, the league pills (%s)' % F)
                page.click('.ov .fw-st-a'); page.wait_for_timeout(200)
                check(page.locator('.ov .fw-er-b').count() >= 2, tag + ' Edit shows the move buttons')
                page.screenshot(path=shots + 'r11n-foryou-teams-%s-fx%s.png' % (theme, fx))
                page.click('.ov .sheet-done'); page.wait_for_selector('.ov', state='detached')
            else:
                page.screenshot(path=shots + 'r11n-foryou-teams-%s-fx%s.png' % (theme, fx))
            # round 11 audit 2 minors
            page.goto(base + '#today'); settle(page); page.wait_for_timeout(300)
            A = page.evaluate("""(() => { const R = document.querySelector('main > section[data-tab=today]');
              const live = [...R.querySelectorAll('.gr-st.is-live')].map((e) => { const d = e.querySelector('.live-dot'); return [e.textContent.trim(), !!d && getComputedStyle(d).display !== 'none' && d.getBoundingClientRect().width > 3]; });
              const box = (lk) => { const g = R.querySelector('.ls-i[data-lk=' + lk + '] .ls-m'); const b = g.getBoundingClientRect(); return [Math.round(b.width * 10) / 10, Math.round(b.height * 10) / 10]; };
              const tx = [...document.querySelectorAll('.lm img[hidden] + .lm-tx')].filter((e) => e.offsetParent).map((e) => { const g = e.querySelector('svg'), a = e.getBoundingClientRect(), b = g && g.getBoundingClientRect();
                return { text: e.textContent.trim(), g: b ? Math.round(b.width) : 0, inside: !!b && b.left >= a.left && b.right <= a.right + 0.5 && b.top >= a.top && b.bottom <= a.bottom + 0.5 }; });
              return { live, marks: ['all', 'nba', 'wnba', 'ncaam', 'ncaaw'].map(box), tx }; })()""")
            if fx == '1':
                check(A['live'] and all(d and not re.match(r'^0\d:', t) for t, d in A['live']), tag + ' m1: every live clock in a game row has its live dot, minutes with no leading zero (%s)' % A['live'])
            check(all(m == [28, 28] for m in A['marks']), tag + ' m2: every strip mark in the same 28 px box (round 12 B: real logos) (%s)' % A['marks'])
            page.goto(base + '#league/ncaam/recruits'); settle(page); page.wait_for_timeout(800)
            P = page.evaluate("""(() => { const R = document.querySelector('main > section:not([hidden])'); const row = R.querySelector('.lgs > .spl'), on = row && row.querySelector('[aria-selected=true]');
              const c = R.querySelector('.lgs .strip .strip-i');
              return { pill: on ? [on.textContent.trim(), Math.round(on.getBoundingClientRect().left), Math.round(on.getBoundingClientRect().right)] : null, card: c ? Math.round(c.getBoundingClientRect().left) : null }; })()""")
            check(P['pill'] and P['pill'][0] == 'Recruits' and P['pill'][1] >= 0 and P['pill'][2] <= 384, tag + ' m3: the selected section pill opens in view (%s)' % P['pill'])
            check(P['card'] is None or P['card'] >= 8, tag + ' m5: the Top commitments carousel starts at the page margin (%s)' % P['card'])
            page.goto(base + '#league/nba/injuries'); settle(page); page.wait_for_timeout(800)
            sm = page.evaluate("""(() => { const e = document.querySelector('main > section:not([hidden]) .lz-sum'); if (!e) return null; const r = document.createRange(); r.selectNodeContents(e); return Math.round(r.getBoundingClientRect().left); })()""")
            check(sm is None or sm >= 16, tag + ' m5: the Injuries summary line has the row side padding (%s)' % sm)
            # old addresses redirect in place
            for old, new, pg_ in [('#following', '#foryou', 'foryou'), ('#following/players', '#foryou', 'foryou'), ('#following/leagues', '#foryou', 'foryou'),
                                  ('#leagues', '#leagues', 'leagues'), ('#league/nba/standings', '#league/nba/standings', 'leagues'), ('#stats', '#leagues', 'leagues')]:
                page.goto(base + '#watch'); settle(page)
                n0 = page.evaluate('history.length')
                page.evaluate('location.hash = %r' % old); settle(page)
                s2 = state(page); page.wait_for_timeout(200); sheet = page.locator('.ov .fy-ed').count(); dn = page.evaluate('history.length') - n0 - sheet   # round 11 F: the old lists open the Edit sheet, whose own entry lets Back close it
                check(s2['hash'] == new and s2['page'] == pg_ and s2['current'] == [pg_] and dn == 1 and sheet == (1 if old in ('#following/players', '#following/leagues') else 0),
                      '%s %s opens %s on %s, rewritten in place (one entry: %d; the Edit sheet: %d) (%s)' % (tag, old, new, pg_, dn, sheet, s2))
            check(state(page)['overflow'] <= 0, tag + ' no sideways overflow')
            errors_clear([x for x in log if not (fx == 'real' and 'status of 404' in x)], tag)
            ctx.close()
    # audit 2 m6, round 12: a league logo that fails to load leaves its letters (12 px or more, inside its box), never a
    # disc and never cut off ("NCA"); the NCAA marks are the app's own files and always load
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce', color_scheme=theme)
        ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify(%r)) } catch (e) {}" % theme)
        log = []
        page = new_page(ctx, log)
        page.route(re.compile(r'.*/leagues/500/(nba|wnba)\.png.*'), lambda r: r.abort())   # after new_page's own route, so it wins
        seen = 0
        for h in ['#today', '#leagues', '#foryou']:
            page.goto(BASE + h); settle(page); page.wait_for_timeout(600)
            if h == '#leagues':
                page.click('main > section:not([hidden]) .ls-i[data-lk=all]'); settle(page); page.wait_for_timeout(400)
            tx = page.evaluate("""[...document.querySelectorAll('main > section:not([hidden]) .lm img[hidden] + .lm-tx, main > section:not([hidden]) .ls-lg img[hidden] + .ls-tx')].filter((e) => e.offsetParent).map((e) => { const a = e.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect();
              return { text: e.textContent.trim(), fs: parseFloat(getComputedStyle(e).fontSize), disc: getComputedStyle(e).borderTopLeftRadius, inside: b.left >= a.left - 0.5 && b.right <= a.right + 0.5 }; })""")
            seen += len(tx)
            check(all(x['text'] in ('N', 'W') and x['fs'] >= 12 and x['inside'] and not x['disc'].endswith('%') and float(x['disc'][:-2] or 0) < 12 for x in tx), '[r11 n %s] m6 %s: a failed league logo leaves its letter, 12 px or more, uncut, never on a disc (%s)' % (theme, h, tx[:4]))
        check(seen >= 4, '[r11 n %s] m6: the failed league logos were drawn (%d)' % (theme, seen))
        errors_clear([x for x in log if not x.startswith('requestfailed') and 'net::' not in x], '[r11 n m6 %s]' % theme)
        ctx.close()
    # the bar's capsule slides between the new tabs, and the bar shrinks on Leagues and For you (motion on)
    ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
    log = []
    page = new_page(ctx, log)
    page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(400)
    for tab in ['leagues', 'foryou', 'today']:
        cap = page.evaluate("""(t) => new Promise((res) => { const a = document.querySelector('#tabbar a[data-tab=' + t + ']'); a.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); a.click();
          let n = 0; const look = () => { if (document.querySelector('#tabbar .bar-cap')) res(true); else if (++n > 30) res(false); else requestAnimationFrame(look); }; requestAnimationFrame(look); })""", tab)
        page.wait_for_timeout(900); settle(page)   # the page's own scrolls for 500 ms after a tab change leave the bar alone (barshrink QUIET)
        check(cap and state(page)['current'] == [tab], '[r11 n] the selected capsule slides to %s (%s)' % (tab, cap))
        if tab != 'today':
            page.evaluate("window.dispatchEvent(new WheelEvent('wheel')); scrollTo(0, 600)"); page.wait_for_timeout(250)
            sm = page.evaluate("[document.documentElement.dataset.bar, scrollY]")
            check(sm[1] < 100 or sm[0] == 's', '[r11 n] %s: scrolling down shrinks the bar (%s)' % (tab, sm))
            page.evaluate("window.dispatchEvent(new WheelEvent('wheel')); scrollTo(0, 0)"); page.wait_for_timeout(250)
    errors_clear(log, '[r11 n motion]')
    ctx.close()


R11F_FEED = """(() => { const R = document.querySelector('main > section[data-tab=foryou]');
  const days = [...R.querySelectorAll('.fd-dayb')].map((d) => ({ ymd: d.dataset.day, head: (d.querySelector('.fd-day') || {}).textContent || null,
    cards: [...d.querySelectorAll(':scope > .fd-w')].map((w) => ({ kind: w.dataset.kind, key: w.dataset.key, mine: w.dataset.mine === '1' })) }));
  return { days, end: (R.querySelector('.fd-end') || {}).textContent || null, skel: R.querySelectorAll('.fd-sk').length, h: document.documentElement.scrollHeight }; })()"""


R11F2_LOOK = """(() => { const R = document.querySelector('main > section[data-tab=foryou]'); const out = { leads: [], oneLead: [], noIcon: [], flat: [], tallLineup: [], clip: [], tileRecap: [], oldRec: [] };
  R.querySelectorAll('.fd-dayb').forEach((d, di) => { const ws = [...d.querySelectorAll(':scope > .fd-w')]; if (!ws.length) return; const l = ws.map((w) => w.dataset.lead);
    out.leads.push(d.dataset.day + ':' + l.join('')); const leads = ws.filter((w) => w.dataset.lead === '1');
    out.oneLead.push(leads.length <= 1 && (!leads.length || ws[0] === leads[0]) && ws.slice(1).every((w) => !['recap', 'line', 'story'].includes(w.dataset.kind) || w.firstElementChild.classList.contains('fd--c')));
    ws.forEach((w) => { const c = w.firstElementChild; if (!c.querySelector('.fd-h .fd-ic')) out.noIcon.push(w.dataset.key);
      if (['recap', 'line', 'milestone'].includes(w.dataset.kind) && getComputedStyle(c).backgroundColor !== 'rgb(13, 14, 17)') out.flat.push(w.dataset.key + ' ' + getComputedStyle(c).backgroundColor);
      if (w.dataset.kind === 'lineup' && c.getBoundingClientRect().height > 420) out.tallLineup.push(Math.round(c.getBoundingClientRect().height));
      if (w.dataset.kind === 'recap' && di > 0 && w.dataset.key !== 'rc:nba:401909952' && c.querySelector('.fd-rc-r, .fd-rr-r')) out.oldRec.push(w.dataset.key); });
  });
  R.querySelectorAll('.fd-cl-t').forEach((t) => { const lh = parseFloat(getComputedStyle(t).lineHeight); const h = t.clientHeight; if (t.scrollHeight > h + 1 && Math.abs(h / lh - Math.round(h / lh)) > 0.05) out.clip.push(t.textContent.slice(0, 20) + ' ' + h); if (h > 3 * lh + 1) out.clip.push('tall ' + h); });
  const tiles = new Set([...R.querySelectorAll('.fy-grid .fy-g')].map((g) => g.dataset.league + ':' + g.dataset.game));
  const today = R.querySelector('.fd-dayb'); if (today) today.querySelectorAll('[data-card=recap]').forEach((a) => { const w = a.closest('.fd-w'); if (tiles.has(w.dataset.key.replace(/^rc:/, ''))) out.tileRecap.push(w.dataset.key); });
  return out; })()"""


R11F_TO_END = """(async () => { let last = -1, same = 0; window.__paused = window.__paused || 0; for (let i = 0; i < 160 && same < 6; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => setTimeout(r, 120));
  const b = document.querySelector('main > section[data-tab=foryou] .fd-earlier-b'); if (b) { window.__paused++; b.click(); await new Promise((r) => setTimeout(r, 120)); }
  const h = document.documentElement.scrollHeight; const end = !!document.querySelector('main > section[data-tab=foryou] .fd-end'); if (h === last && end) same++; else same = 0; last = h; } return last; })()"""


def r11_f(browser):
    """Round 11, stream F (Ray, Dec 7): For you is an endless, rich feed. 384x832, light and dark, ?fx=1 and ?fx=real.
    The follows row (logos and photos, Add, Edit) on top, today's tiles, then the cards: game recaps, stat lines, a lineup
    on the court, top news, a clip row, injury updates, a standings move (against an earlier reading), recruit
    commitments; the follows' cards first in each day, then the rest; no two cards of one kind back to back where another
    kind is left; every card shown once; near the bottom the day before loads (skeleton cards meanwhile) back to the
    season start, where a quiet note ends it; stat lines carry the box score's own numbers; taps open the game, the box
    score, the lineup, the clip; Popular is the same feed with no follows row; no blue, no betting words, 44 px targets,
    4.5:1 text, lazy pictures in fixed boxes, nothing above moves as days load, skeletons still under reduced motion."""
    t = '[r11 f]'
    shots = '/home/claude/audit/r11/f/'
    os.makedirs(shots, exist_ok=True)
    V = 'main > section[data-tab=foryou] '
    BLUE = ['rgb(55, 78, 246)', 'rgb(44, 107, 237)', 'rgb(29, 95, 224)', 'rgb(15, 27, 61)', 'rgb(122, 139, 255)']
    for fx in ['1', 'real']:
        base = BASE if fx == '1' else BASE.replace('fx=1', 'fx=real')
        for theme in ['light', 'dark']:
            tag = '%s fx=%s %s' % (t, fx, theme)
            ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce', color_scheme=theme)
            ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify(%r)) } catch (e) {}" % theme)
            log = []
            page = new_page(ctx, log)
            page.goto(base + '#today'); settle(page)
            page.evaluate("window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput && document.documentElement.dataset.page === 'foryou') window.__cls += e.value; }).observe({ type: 'layout-shift' })")
            # an earlier standings reading (yesterday) where two teams sat elsewhere: today's reading finds the moves
            seeded = page.evaluate("""(async () => { const st = await RV.standings('nba'); const z = {}; (st.groups || []).forEach((g) => (g.rows || []).forEach((r) => { z[r.team.id] = r.zone || null; }));
              const ids = Object.keys(z); const a = ids.find((id) => z[id] === 'playoff'), b = ids.find((id) => z[id] === 'play-in'); if (!a || !b) return null;
              const prev = Object.assign({}, z, { [a]: 'play-in', [b]: null }); const d = new Date(); d.setDate(d.getDate() - 1);
              const ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
              localStorage.setItem('rivl:fy:zones', JSON.stringify({ nba: { ymd, prev: null, zones: prev } })); localStorage.removeItem('rivl:fy:moves'); return [a, b]; })()""")
            page.evaluate("window.__skel = 0; new MutationObserver(() => { if (document.querySelector('main > section[data-tab=foryou] .fd-sk')) window.__skel++; }).observe(document.getElementById('main'), { childList: true, subtree: true })")
            page.evaluate("location.hash = '#foryou'"); settle(page)
            page.wait_for_selector(V + '.fd-feed .fd-w', timeout=15000); page.wait_for_timeout(500)
            st = state(page)
            check(st['page'] == 'foryou' and page.locator(V + '.fy-pills [role=tab]').all_inner_texts() == ['For you', 'Popular'], '%s For you opens on the feed; pills For you and Popular (%s)' % (tag, st))
            # the follows row, then today's tiles, then the feed
            order = page.evaluate("""(() => { const R = document.querySelector('main > section[data-tab=foryou]'); const top = (s) => { const e = R.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; };
              return { row: top('.fd-fol'), grid: top('.fy-grid'), feed: top('.fd-feed .fd-w > *'), tiles: R.querySelectorAll('.fd-fol .fd-ft:not(.fd-ft--add)').length,
                marks: [...R.querySelectorAll('.fd-fol .fd-ft:not(.fd-ft--add)')].every((e) => e.querySelector('.logo, .av')), add: R.querySelectorAll('.fd-fol .fd-ft--add button').length, edit: (R.querySelector('.fd-fol-e') || {}).textContent }; })()""")
            if fx == '1':
                check(order['row'] is not None and order['row'] < order['grid'] < order['feed'] and order['tiles'] == 10 and order['marks'] and order['add'] == 1 and order['edit'] == 'Edit',
                      '%s the follows row (10 logos and photos, Add, Edit) on top, then today\'s tiles, then the feed (%s)' % (tag, order))
            else:
                check(order['row'] is None and order['grid'] is not None and order['grid'] < order['feed'], '%s nothing followed (the capture): no row, today\'s tiles, then the feed (%s)' % (tag, order))
            page.screenshot(path=shots + 'r11f-%s-fx%s-0.png' % (theme, fx))
            # round 11 F2 M2: the first load does not shift the page (the skeleton holds the tiles and their link)
            cls = page.evaluate('window.__cls || 0')
            check(cls < 0.02, '%s M2: the first load shifts the page less than 0.02 (CLS %.3f)' % (tag, cls))
            # m1: a live tile's red clock has its dot
            lv = page.evaluate("[...document.querySelectorAll('main > section[data-tab=foryou] .fy-g.is-live')].filter((g) => !g.querySelector('.sc-show')).map((g) => { const d = g.querySelector('.fy-st .live-dot'); return !!d && d.getBoundingClientRect().width > 0; })")
            check(all(lv), '%s m1: every live tile shows the live dot by its red clock (%s)' % (tag, lv))
            # nothing above moves as days load: a card's place on the page holds while the feed grows under it
            anchor = page.evaluate("(() => { const w = document.querySelector('main > section[data-tab=foryou] .fd-w'); return [w.dataset.key, Math.round(w.firstElementChild.getBoundingClientRect().top + scrollY)]; })()")
            for i, y in enumerate([900, 2200, 4200]):
                page.evaluate('scrollTo(0, %d)' % y); page.wait_for_timeout(700)
                page.screenshot(path=shots + 'r11f-%s-fx%s-%d.png' % (theme, fx, i + 1))
            page.evaluate(R11F_TO_END)
            page.wait_for_timeout(300)
            page.screenshot(path=shots + 'r11f-%s-fx%s-end.png' % (theme, fx))
            F = page.evaluate(R11F_FEED)
            moved = page.evaluate("(k) => { const w = document.querySelector('main > section[data-tab=foryou] .fd-w[data-key=\"' + k + '\"]'); return w ? Math.round(w.firstElementChild.getBoundingClientRect().top + scrollY) : null; }", anchor[0])
            check(moved == anchor[1], '%s nothing above moves while the days load (%s: %s then %s)' % (tag, anchor[0], anchor[1], moved))
            ymds = [d['ymd'] for d in F['days']]
            check(ymds == sorted(ymds, reverse=True) and len(ymds) >= 30, '%s the feed goes back a day at a time (%d days, %s to %s)' % (tag, len(ymds), ymds[0], ymds[-1]))
            check(F['end'] and 'season started' in F['end'] and F['skel'] == 0, '%s a quiet note ends the feed at the season start (%r)' % (tag, F['end']))
            check(page.evaluate('window.__skel') > 0, '%s skeleton cards show while a day loads' % tag)
            # round 11 F2: the look, the density and the fixes, on everything the scroll loaded
            G = page.evaluate(R11F2_LOOK)
            check(all(G['oneLead']) , '%s each day leads with one large card, the rest compact rows (%s)' % (tag, G['leads'][:6]))
            check(not G['noIcon'], '%s every card has its small icon header (%s)' % (tag, G['noIcon'][:3]))
            check(not G['flat'], '%s recap and stat cards take the team treatment: the near-black base (%s)' % (tag, G['flat'][:3]))
            check(not G['tallLineup'], '%s M1: a lineup card is at most 420 px (%s)' % (tag, G['tallLineup']))
            check(not G['clip'], '%s M3: clip titles show whole lines only (%s)' % (tag, G['clip'][:3]))
            check(not G['tileRecap'], '%s m6: a final on today\'s tiles has no recap card under them (%s)' % (tag, G['tileRecap']))
            check(not G['oldRec'], '%s m3: an older day\'s recap prints no record but the one at the time of its game (%s)' % (tag, G['oldRec'][:3]))
            if fx == 'real':
                check(page.evaluate('window.__paused || 0') > 0, '%s m8: after 7 empty days in a row the feed stops and offers Show earlier days' % tag)
            keys = [c['key'] for d in F['days'] for c in d['cards']]
            check(len(keys) == len(set(keys)), '%s every card shows once (%d cards)' % (tag, len(keys)))
            bad = []
            for d in F['days']:
                cs = d['cards']
                for i in range(1, len(cs)):
                    if cs[i]['kind'] == cs[i - 1]['kind']:
                        part = [c for c in cs[i - 1:] if c['mine'] == cs[i]['mine']]
                        if any(c['kind'] != cs[i]['kind'] for c in part): bad.append((d['ymd'], i, cs[i]['kind']))
            check(not bad, '%s no two cards of one kind back to back where another kind is left (%s)' % (tag, bad[:4]))
            mixed = [d['ymd'] for d in F['days'] if [c['mine'] for c in d['cards']] != sorted([c['mine'] for c in d['cards']], reverse=True)]
            check(not mixed, '%s each day puts the follows\' cards first (%s)' % (tag, mixed))
            heads = [d['head'] for d in F['days'][1:] if d['cards']]
            check(all(heads) and not F['days'][0]['head'], '%s an earlier day has its quiet label; today has none (%s)' % (tag, heads[:3]))
            kinds = set(c['kind'] for d in F['days'] for c in d['cards'])
            if fx == '1':
                want = {'recap', 'line', 'lineup', 'story', 'clips', 'injury', 'move', 'recruit'}
                check(want <= kinds, '%s every card kind: %s (missing %s)' % (tag, sorted(kinds), sorted(want - kinds)))
                # M4: an older day with a final whose summary is there is as mixed as a recent one (recap, its story, its clips, lines)
                past = [d for d in F['days'][2:] if any(c['key'] == 'rc:nba:401909952' for c in d['cards'])]
                pk = set(c['kind'] for c in past[0]['cards']) if past else set()
                check(past and {'recap', 'line', 'clips', 'story'} <= pk, '%s M4: the past day of the Lakers final holds recap, line, clips and its recap story (%s)' % (tag, sorted(pk)))
                rs = page.evaluate("(() => { const a = document.querySelector('main > section[data-tab=foryou] [data-card=story][data-story=\"50438366\"]'); return a ? [a.getAttribute('href'), a.textContent] : null; })()")
                check(rs and rs[0] == '#article/nba/50438366' and 'Doncic' in rs[1] and '\u2014' not in rs[1], '%s M4: the recap story from the game summary opens its article (%s)' % (tag, rs and rs[0]))
                # M1: the compact court: five starters a side with short names, the injury mark on a starter the report lists
                lu = page.evaluate("(() => { const c = document.querySelector('main > section[data-tab=foryou] [data-card=lineup]'); return { h: Math.round(c.getBoundingClientRect().height), away: c.querySelectorAll('.fd-lc-h--away .fd-lc-p').length, home: c.querySelectorAll('.fd-lc-h--home .fd-lc-p').length, marks: c.querySelectorAll('.fd-lc-x').length, key: !!c.querySelector('.fd-key'), names: [...c.querySelectorAll('.fd-lc-n')].every((n) => n.scrollWidth <= n.clientWidth + 1 || getComputedStyle(n).textOverflow === 'ellipsis') }; })()")
                check(lu['h'] <= 420 and lu['away'] == 5 and lu['home'] == 5 and lu['marks'] >= 1 and lu['key'] and lu['names'], '%s M1: the lineup card: a compact court, five a side, the injured starter marked, the key (%s)' % (tag, lu))
                # m2 (app-wide): the quick card of a followed player says Following
                qc = page.locator(V + '[data-card=line] .fd-ln-who').first; qc.scroll_into_view_if_needed(); qc.click(); page.wait_for_selector('.ov.is-in .ov--qc, .ov--qc', timeout=5000); page.wait_for_timeout(900)
                pressed = page.evaluate("(() => { const b = document.querySelector('.ov--qc [aria-pressed]'); return b ? b.getAttribute('aria-pressed') : null; })()")
                check(pressed == 'true', '%s m2: the quick card of a followed player (Luka Doncic) shows Following (%s)' % (tag, pressed))
                page.keyboard.press('Escape'); page.wait_for_timeout(300)
                if page.locator('.ov--qc').count(): page.go_back(); page.wait_for_timeout(300)
                mv = page.evaluate("[...document.querySelectorAll('main > section[data-tab=foryou] [data-card=move]')].map((a) => a.textContent.replace(/\\s+/g, ' ').trim())")
                check(seeded and len(mv) == 2 and any('Moved into the playoff places' in x for x in mv) and any('Moved into the play-in places' in x for x in mv), '%s standings moves against the earlier reading (%s)' % (tag, mv))
                # the stat line carries the box score's own numbers
                ln = page.evaluate("""(async () => { const c = document.querySelector('main > section[data-tab=foryou] [data-card=line]'); if (!c) return null;
                  const cells = [...c.querySelectorAll('.fd-ln-c')].map((e) => [e.querySelector('.fd-ln-l').textContent, e.querySelector('.fd-ln-v').textContent]);
                  const href = c.querySelector('.fd-more-l').getAttribute('href'); const m = /#game\\/(\\w+)\\/(\\w+)\\/box/.exec(href); const pid = /#player\\/\\w+\\/(\\d+)/.exec(c.querySelector('.fd-ln-who').getAttribute('href'))[1];
                  const { game } = await import('./models/game.js'); const g = game(await RV.game(m[1], m[2])); const row = g.box.teams.flatMap((t) => t.starters.concat(t.bench)).find((r) => r.player.id === pid);
                  const col = (k) => row.cells[g.box.columns.findIndex((x) => x.key === k)];
                  return { cells, box: [['MIN', col('min')], ['PTS', col('pts')], ['REB', col('reb')], ['AST', col('ast')]], rating: (c.querySelector('.rat') || {}).textContent, want: row.rating && row.rating.text, href }; })()""")
                check(ln and ln['cells'] == ln['box'] and ln['rating'] == ln['want'], '%s a stat line shows the box score\'s numbers and the game rating (%s)' % (tag, ln))
                # taps: View all stats opens the box; a recap opens the game; See full lineups opens the lineup; a clip opens Watch on it
                for sel, pat in [(V + '[data-card=line] .fd-more-l', r'^#game/\w+/\w+/box$'), (V + '[data-card=recap]', r'^#game/\w+/\w+$'), (V + '[data-card=lineup] .fd-more-l', r'^#game/\w+/\w+/lineup$')]:
                    el = page.locator(sel).first; hr = el.get_attribute('href')
                    el.scroll_into_view_if_needed(); el.click(); settle(page); page.wait_for_timeout(300)
                    check(re.match(pat, page.evaluate('location.hash') or '') and page.evaluate('location.hash') == hr and state(page)['page'] == 'game', '%s %s opens %s' % (tag, sel.split(' ')[-1], hr))
                    page.go_back(); settle(page); page.wait_for_timeout(300)
                back = page.evaluate("scrollY")
                check(back > 400, '%s Back returns to the feed where it was (%d)' % (tag, back))
                c = page.locator(V + '.fd-cl-i').first; cid = c.get_attribute('data-clip')
                c.scroll_into_view_if_needed(); c.click(); settle(page); page.wait_for_timeout(500)
                check(page.evaluate('location.hash') == '#watch/' + cid and state(page)['page'] == 'watch', '%s a clip in the row opens Watch on it (%s)' % (tag, cid))
                page.go_back(); settle(page); page.wait_for_timeout(300)
            else:
                fin = page.evaluate("document.querySelectorAll('main > section[data-tab=foryou] .fy-grid .fy-g .fy-sc').length > 0")
                check('recap' in kinds or fin, '%s the capture\'s final is a recap card, or (m6) its tile when it is one of today\'s (%s)' % (tag, sorted(kinds)))
            # the round 10 system: no blue, no betting or vote words, 44 px targets, 4.5:1 text, lazy pictures in fixed boxes
            sysr = page.evaluate("""((blue) => { const R = document.querySelector('main > section[data-tab=foryou] .fd-feed'); const out = { blue: [], small: [], eager: [], box: [] };
              R.querySelectorAll('*').forEach((e) => { const cs = getComputedStyle(e); [cs.color, cs.backgroundColor, cs.borderTopColor].forEach((c) => { if (blue.includes(c)) out.blue.push(e.className); }); });
              R.querySelectorAll('a, button').forEach((e) => { const r = e.getBoundingClientRect(); if (!r.width || e.closest('.lu') || e.matches('.sc-show')) return; if (Math.min(r.width, r.height) < 43.5) out.small.push(e.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
              R.querySelectorAll('img').forEach((i) => { if (i.loading !== 'lazy' && !i.closest('.lm') && !(i.closest('.logo') && i.complete)) out.eager.push(i.className);   /* round 12: a logo the app already holds (warmLogos) draws at once */ const p = i.parentElement; const ps = getComputedStyle(p);
                if (!(p.classList.contains('fd-st-im') ? ps.aspectRatio !== 'auto' : true)) out.box.push(p.className); });
              out.words = /\\b(odds|spread|moneyline|parlay|sponsored|vote|votes|poll)\\b/i.test(R.textContent); return out; })""", BLUE)
            check(not sysr['blue'] and not sysr['words'], '%s no blue, no betting or vote words (%s)' % (tag, sysr['blue'][:3]))
            check(not sysr['small'], '%s every target in the feed is 44 px or more (%s)' % (tag, sysr['small'][:4]))
            check(not sysr['eager'] and not sysr['box'], '%s pictures load lazily into fixed boxes (%s %s)' % (tag, sysr['eager'][:3], sysr['box'][:3]))
            page.evaluate('scrollTo(0, 1400)'); page.wait_for_timeout(300)
            low = page.evaluate(CONTRAST)
            check(not low, '%s text at 4.5:1 or more (%s)' % (tag, low[:4]))
            check(state(page)['overflow'] <= 0, tag + ' no sideways overflow')
            # Popular: the same feed, no follows row, no personal ranking
            page.evaluate('scrollTo(0, 0)'); page.click(V + '.fy-pills [data-view=popular]'); page.wait_for_timeout(600)
            P = page.evaluate(R11F_FEED)
            check(page.evaluate('location.hash') == '#foryou/popular' and page.locator(V + '.fd-fol').count() == 0 and P['days'] and P['days'][0]['cards'] and all(not c['mine'] for d in P['days'] for c in d['cards']),
                  '%s Popular: the same feed with no follows row and no personal ranking' % tag)
            page.screenshot(path=shots + 'r11f-popular-%s-fx%s.png' % (theme, fx))
            page.click(V + '.fy-pills [data-view=foryou]'); page.wait_for_timeout(300)
            # skeletons stay still under reduced motion
            an = page.evaluate("(() => { const e = document.createElement('span'); e.className = 'card fd-sk fd-sk--a'; document.querySelector('main > section[data-tab=foryou] .fd-feed').append(e); const a = getComputedStyle(e).animationName; e.remove(); return a; })()")
            check(an == 'none', '%s reduced motion: the skeletons do not pulse (%s)' % (tag, an))
            errors_clear([x for x in log if not (fx == 'real' and 'status of 404' in x)], tag)
            ctx.close()
    # the old addresses: #following and #foryou/<old list> open #foryou in place; My teams opens the Edit sheet
    ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    for old, sheet in [('#foryou/games', None), ('#foryou/teams', 'My teams'), ('#foryou/players', 'My players'), ('#foryou/leagues', 'My leagues'), ('#following', None)]:
        page.goto(BASE + '#watch'); settle(page)
        page.evaluate('location.hash = %r' % old); settle(page); page.wait_for_timeout(300)
        s2 = state(page); on = page.evaluate("(document.querySelector('.ov .fy-ed-p [aria-selected=true]') || {}).textContent || null")
        check(s2['hash'] == '#foryou' and s2['page'] == 'foryou' and on == sheet, '%s %s opens #foryou%s (%s, %s)' % (t, old, ', the Edit sheet on ' + sheet if sheet else '', s2['hash'], on))
    # motion on: the skeleton pulses, and the sheet opens from the row
    # round 11 F2 M2: a cold load straight onto For you (nothing cached) shifts the page less than 0.02, both captures
    for fx in ['1', 'real']:
        c3 = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
        c3.add_init_script("window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true })")
        p3 = new_page(c3, [])
        p3.goto((BASE if fx == '1' else BASE.replace('fx=1', 'fx=real')) + '#foryou'); settle(p3); p3.wait_for_selector(V + '.fd-feed .fd-w', timeout=15000); p3.wait_for_timeout(1500)
        cls = p3.evaluate('window.__cls')
        check(cls < 0.02, '%s M2: a cold load of For you (fx=%s) shifts the page less than 0.02 (CLS %.3f)' % (t, fx, cls))
        if fx == '1':
            # m7: a followed Unrivaled club opens its own club page; m5: Popular puts a live game before any upcoming one
            clubs = p3.evaluate("[...document.querySelectorAll('main > section[data-tab=foryou] .fd-ft')].filter((a) => /#unr/.test(a.getAttribute('href') || '')).map((a) => a.getAttribute('href'))")
            check(clubs and all(re.match(r'^#unr/club/[a-z0-9-]+$', h) for h in clubs), '%s m7: a followed club tile opens its club page (%s)' % (t, clubs))
            p3.click(V + '.fy-pills [data-view=popular]'); p3.wait_for_timeout(800)
            st = p3.evaluate("[...document.querySelectorAll('main > section[data-tab=foryou] .fy-grid .fy-g')].map((g) => g.classList.contains('is-live') ? 'live' : g.querySelector('.fy-v--t') ? 'pre' : 'final')")
            first_pre = st.index('pre') if 'pre' in st else len(st)
            check('live' in st and all(x != 'live' for x in st[first_pre:]), '%s m5: Popular ranks every live game before the upcoming ones (%s)' % (t, st))
        c3.close()
    ctx2 = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
    p2 = new_page(ctx2, log)
    p2.goto(BASE + '#foryou'); settle(p2); p2.wait_for_selector(V + '.fd-fol-e')
    an = p2.evaluate("(() => { const e = document.createElement('span'); e.className = 'card fd-sk fd-sk--a'; document.querySelector('main > section[data-tab=foryou] .fd-feed').append(e); const a = getComputedStyle(e).animationName; e.remove(); return a; })()")
    check(an == 'fd-pulse', '%s motion on: a loading card pulses (%s)' % (t, an))
    p2.click(V + '.fd-fol-e'); p2.wait_for_selector('.ov.is-in .fy-ed'); p2.wait_for_timeout(400)
    p2.screenshot(path=shots + 'r11f-edit-sheet.png')
    errors_clear(log, t + ' addresses')
    ctx2.close(); ctx.close()


def r12_r(browser):
    """Round 12, stream R (Ray, Dec 7): (3) every face sits on the same white disc in both themes, the picture clipped
    inside it (overflow hidden) with the ring drawn outside, never inset under the picture; (4) the coach card on the
    Roster opens a coach sheet (record this season, career, playoffs, seasons with the team, age) and RV.coach keeps
    ESPN's coach photo only for the exact name and team; (7) a Transactions pill after the Roster views with Arrivals and
    Departures (ESPN's transactions feed for the NBA, last season's roster against this one for college, "Roster change"
    with no dates), rows of face, name, from logo, arrow, to logo, date, move. 384x832, light and dark, ?fx=1."""
    t = '[r12 r]'
    for theme in ['light', 'dark']:
        tag = '%s %s' % (t, theme)
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, color_scheme=theme)
        ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify(%r)) } catch (e) {}" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page)
        # 3. the white disc everywhere a face sits
        DISCS = """(() => [...document.querySelectorAll('[data-child]:not([hidden]) .av, main > section:not([hidden]) .av')].filter(e => e.getBoundingClientRect().width > 4)
          .map(e => { const c = getComputedStyle(e); return { bg: c.backgroundColor, ov: c.overflow, inset: /inset/.test(c.boxShadow), cls: e.className }; }))()"""
        for h in ['#team/nba/13/roster', '#team/nba/13/top', '#game/nba/401910201/box', '#league/nba/leaders', '#league/nba/injuries']:
            go(page, h); page.wait_for_timeout(300)
            d = page.evaluate(DISCS)
            bad = [x for x in d if x['bg'] != 'rgb(255, 255, 255)' or x['ov'] != 'hidden' or x['inset']]
            check(len(d) > 0 and not bad, '%s %s: every face on a white disc, clipped, ring outside (%d faces, bad %s)' % (tag, h, len(d), bad[:2]))
        # 4. the coach card
        go(page, '#team/nba/13/roster')
        row = page.evaluate("(() => { const b = document.querySelector('[data-child]:not([hidden]) .rr-coach .co-row'); if (!b) return null; const r = b.getBoundingClientRect(); return { tag: b.tagName, h: r.height, text: b.textContent.replace(/\\s+/g, ' ').trim() }; })()")
        check(row and row['tag'] == 'BUTTON' and row['h'] >= 44 and 'JJ Redick' in row['text'], '%s the roster coach card is a 44 px button (%s)' % (tag, row))
        page.click('[data-child]:not([hidden]) .rr-coach .co-row'); page.wait_for_timeout(900)
        card = page.evaluate("(() => { const c = document.querySelector('.ov .co'); if (!c) return null; return { stats: [...c.querySelectorAll('.qc-qs > div')].map(d => [d.querySelector('dt').textContent.trim(), d.querySelector('dd').textContent.trim()]), about: [...c.querySelectorAll('.qc-bio dt')].map(d => d.textContent.trim()), img: !!c.querySelector('.qc-disc img'), ini: (c.querySelector('.qc-disc .face-num') || {}).textContent || null, name: c.querySelector('.qc-ln').textContent.trim() }; })()")
        check(card and card['name'] == 'Redick' and card['stats'] == [['This season', '17-5'], ['Career', '121-66'], ['Playoffs', '5-10'], ['Seasons here', '3']], '%s coach sheet: this season (the header record when the two ESPN answers are a game apart, audit m2), career, playoffs, seasons here from ESPN (%s)' % (tag, card and card['stats']))
        check(card and card['about'] == ['Age', 'Born in'] and not card['img'] and card['ini'] == 'JR', '%s coach sheet: age and birthplace; no ESPN photo for Redick, so initials (%s)' % (tag, card))
        page.keyboard.press('Escape'); page.wait_for_timeout(400)
        rv = page.evaluate("""(async () => { await new Promise(r => { const s = document.createElement('script'); s.src = '../next/people.js'; s.onload = r; document.head.append(s); });
          const a = await RV.coach('nba', '20', '52085', 'Nick Nurse'), b = await RV.coach('nba', '20', '52085', 'Nick Nurses'), c = await RV.coach('nba', '13', '52085', 'Nick Nurse');
          const P = RV._people.parse("Re-signed F Andrew Wiggins to a veteran extension. Acquired Fs Giannis Antetokounmpo and Bobby Portis from the Milwaukee Bucks in exchange for Gs Tyler Herro, Jaime Jaquez Jr. and Kasparas Jakucionis, C Kel'el Ware and draft considerations. Signed G Tim Hardaway Jr. to a contract.");
          return { a: [a.photo, a.yearsWithTeam, a.season && a.season.text, a.career && a.career.text, a.age], b: b.photo, c: c.photo, P: P.map(m => m.dir + ':' + m.name + ':' + (m.fromText || m.toText || '')) }; })()""")
        check(rv['a'] == ['https://a.espncdn.com/i/headshots/nba/coaches/65/52085.jpg', 4, '18-6', '364-301', 59], '%s RV.coach: Nurse with his ESPN photo, 4 seasons with PHI, records (%s)' % (tag, rv['a']))
        check(rv['b'] is None and rv['c'] is None, '%s RV.coach: no photo when the name or the team does not match exactly (%s, %s)' % (tag, rv['b'], rv['c']))
        check(rv['P'] == ['in:Giannis Antetokounmpo:Milwaukee Bucks', 'in:Bobby Portis:Milwaukee Bucks', 'out:Tyler Herro:Milwaukee Bucks', 'out:Jaime Jaquez Jr.:Milwaukee Bucks', 'out:Kasparas Jakucionis:Milwaukee Bucks', "out:Kel'el Ware:Milwaukee Bucks", 'in:Tim Hardaway Jr.:'],
              '%s transactions parser reads a trade, a re-signing (left out) and a signing (%s)' % (tag, rv['P']))
        # 7. Transactions
        go(page, '#team/nba/13/roster')
        pills = page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .spl [role=tab]')].map(b => b.textContent.trim())")
        check(pills and pills[-1] == 'Transactions', '%s Transactions is the last Roster pill (%s)' % (tag, pills))
        page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .spl [role=tab]')].find(b => b.textContent.trim() === 'Transactions').click()"); page.wait_for_timeout(1200)
        ROWS = """(() => [...document.querySelectorAll('[data-child]:not([hidden]) .tx .tx-r')].map(r => ({ n: r.querySelector('.rr-n').textContent.trim(), ty: r.querySelector('.tx-ty').textContent.trim(),
          d: (r.querySelector('.tx-d') || {}).textContent || null, img: !!r.querySelector('.av img.shot'), href: r.getAttribute('href'), logos: r.querySelectorAll('.tx-m .logo').length, none: r.querySelectorAll('.tx-t--none').length, tt: [...r.querySelectorAll('.tx-tt')].map((e) => e.textContent.trim()), h: Math.round(r.getBoundingClientRect().height) })))()"""
        a = page.evaluate(ROWS)
        check([x['n'] for x in a] == ['Ziairie Williams', 'Walker Kessler', 'Jaden Hardy', 'Luke Kennard', 'Kobe Bufkin'] and [x['ty'] for x in a] == ['Signed', 'Traded', 'Traded', 'Traded', 'Signed'], '%s Arrivals: newest first, the move named (%s)' % (tag, [(x['n'], x['ty']) for x in a]))
        k = {x['n']: x for x in a}
        check(k.get('Walker Kessler', {}).get('img') and k['Walker Kessler']['href'] == '#player/nba/4433136' and k['Walker Kessler']['logos'] == 2 and k['Walker Kessler']['d'] == 'Jul 8, 2026', '%s Kessler: photo (on the roster), from Utah to the Lakers, the date (%s)' % (tag, k.get('Walker Kessler')))
        check(not k.get('Luke Kennard', {}).get('img') and not k.get('Ziairie Williams', {}).get('img') and k['Ziairie Williams']['none'] == 0 and 'FA' in k['Ziairie Williams']['tt'], '%s no photo without an exact name on the same team; a signing from nowhere reads FA, no grey shield (audit m9) (%s)' % (tag, [k.get('Luke Kennard'), k.get('Ziairie Williams')]))
        check(all(x['h'] >= 44 for x in a), '%s transaction rows are at least 44 px' % tag)
        page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .tx-sw .seg-i')][1].click()"); page.wait_for_timeout(300)
        o = page.evaluate(ROWS)
        check([(x['n'], x['ty']) for x in o] == [('Anton Watson', 'Waived'), ('Kobe Bufkin', 'Waived'), ('Gabe Vincent', 'Traded')] and o[2]['logos'] == 2, '%s Departures: waived and traded, Vincent to Atlanta (%s)' % (tag, o))
        # college: roster against last season's
        go(page, '#team/ncaam/150/roster')
        page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .spl [role=tab]')].find(b => b.textContent.trim() === 'Transactions').click()"); page.wait_for_timeout(1500)
        page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .tx-sw .seg-i')][1].click()"); page.wait_for_timeout(300)
        c = page.evaluate(ROWS)
        boo = [x for x in c if x['n'] == 'Cameron Boozer']
        check(boo and boo[0]['ty'] == 'Roster change' and boo[0]['d'] is None and boo[0]['logos'] == 2 and all(x['d'] is None for x in c), '%s college departures: Roster change, no dates, Boozer to Memphis (%s)' % (tag, c))
        note = page.evaluate("(document.querySelector('[data-child]:not([hidden]) .tx + .pf-note') || {}).textContent || ''")
        check('last season' in note, '%s college transactions say where they come from (%r)' % (tag, note))
        errs = [x for x in log if 'pageerror' in x]
        check(not errs, '%s no page errors (%s)' % (tag, errs[:2]))
        ctx.close()


R12S_SLOW = """(() => { let v; Object.defineProperty(window, 'RV', { configurable: true, get() { return v; }, set(x) { v = x; const o = x.team;
  if (typeof o === 'function') x.team = (...a) => new Promise((r) => setTimeout(() => r(o.apply(x, a)), 2200)); } });
  window.__ls = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__ls.push(e.value); }).observe({ type: 'layout-shift', buffered: true }); })();"""


R12S_PINNED = """(() => {
  const opaque = (c) => { const m = /rgba?\\(([^)]+)\\)/.exec(c); if (!m) return false; const p = m[1].split(',').map(Number); return p.length < 4 || p[3] > 0.05; };
  const skip = '.topb, .rh-strip, .eh, .sh, .gh-bg, .sb-h, .wv, .wp-wrap, .tabbar, #tabbar, [role=dialog]';
  const roots = [...document.querySelectorAll('main *')].filter((e) => { const cs = getComputedStyle(e); if (cs.position !== 'sticky' && cs.position !== 'fixed') return false;
    const r = e.getBoundingClientRect(); return r.height > 0 && r.top < 420 && r.bottom > 0 && !e.closest(skip); });
  const bars = []; roots.forEach((root) => [root, ...root.querySelectorAll('*')].forEach((e) => { if (e.closest(skip)) return; const r = e.getBoundingClientRect();
    if (r.height < 20 || r.width < 300 || r.bottom <= 0) return; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return;
    if (parseFloat(cs.borderTopLeftRadius) >= 12) return;   // a control itself (a pill, a segmented track), not a bar behind one
    if (opaque(cs.backgroundColor)) bars.push(e.className.toString().slice(0, 40) + ' ' + cs.backgroundColor); }));
  const rows = [...document.querySelectorAll('main > section:not([hidden]) :is(.dr5, .rv-pin .fy-pills, .sch-bar)')].filter((e) => e.getBoundingClientRect().height > 0)
    .map((e) => [e.className.toString().slice(0, 20), getComputedStyle(e).backgroundColor, getComputedStyle(e).backdropFilter + ' ' + getComputedStyle(e, '::before').backdropFilter]);
  return { bars, rows }; })()"""


def r12_s(browser):
    """Round 12, stream S. 1. No grey or solid bar behind any pinned control row (Games Live / day, For you pills, team
    Games bar, anything sticky): clear backing with a backdrop blur. 6. Leagues > Injuries lists the NBA report when ESPN
    sends athletes with no id (?fx=real), college says it has no report. 8. An overtime final in a game log keeps its
    score and Final/OT. 9. Logos: ESPN's resized copies in a srcset (transparent), dark-page art offered, no disc, 20
    percent bigger. 10. Game Details: no layout shift while the team answers land late (pre-game, live, final)."""
    for theme in ['light', 'dark']:
        t = '[r12 S %s]' % theme
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        # 1. pinned rows, scrolled so content passes under them
        for h in ['#today', '#foryou', '#team/nba/13/games', '#league/nba']:
            page.goto(BASE + h); settle(page); page.wait_for_timeout(600)
            page.mouse.move(192, 600)
            for _ in range(6):
                page.mouse.wheel(0, 200); page.wait_for_timeout(100)
            page.wait_for_timeout(600)
            pin = page.evaluate(R12S_PINNED)
            check(not pin['bars'], '%s %s: no solid bar in any pinned row %s' % (t, h, pin['bars']))
            check(all(r[1] == 'rgba(0, 0, 0, 0)' and 'blur' in r[2] for r in pin['rows']), '%s %s: each pinned control row is clear with a blur behind it %s' % (t, h, pin['rows']))
        # 8. the game log's score reader
        ot = page.evaluate("""async () => { const M = await import('./models/player.js'); return [M.logScore({ score: '151-145 OT' }), M.logScore({ score: '131-129 2OT' }), M.logScore({ score: '', homeScore: 145, awayScore: 151 })]; }""")
        check(ot[0] == {'hi': 151, 'lo': 145, 'ot': 'OT'} and ot[1]['ot'] == '2OT' and ot[2]['hi'] == 151, '%s an overtime final keeps its score and OT %s' % (t, ot))
        # 9. logos
        page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(500)
        lg = page.evaluate("""(() => { const imgs = [...document.querySelectorAll('main > section:not([hidden]) .gr .logo img.logo-l')];
          const probe = document.createElement('span'); probe.className = 'logo logo--list'; probe.innerHTML = '<img class="logo-l" alt="">';   // lint-allow html
          document.querySelector('main > section:not([hidden]) .gr').appendChild(probe); const z = getComputedStyle(probe.firstChild); const zoom = z.transform, lift = z.filter; probe.remove();
          const i = imgs[0]; const box = i.parentElement; return { n: imgs.length, set: imgs.filter((x) => /combiner\\/i\\?img=\\/i\\/teamlogos\\/.+transparent=true 48w.*500w$/.test(x.getAttribute('srcset') || '')).length,
            dark: document.querySelectorAll('main > section:not([hidden]) .gr .logo img.logo-d').length, bg: [getComputedStyle(i).backgroundColor, getComputedStyle(box).backgroundColor],
            zoom, lift,
            marks: [...document.querySelectorAll('main > section:not([hidden]) .lc-mark .lm')].map((e) => getComputedStyle(e).backgroundColor) }; })()""")
        check(lg['n'] > 0 and lg['set'] == lg['n'], '%s every ESPN logo has the resized copies in a srcset (%d of %d)' % (t, lg['set'], lg['n']))
        check(lg['dark'] > 0, '%s the dark-page art is offered beside the light art (%d)' % (t, lg['dark']))
        check(all(b in ('rgba(0, 0, 0, 0)', 'transparent') for b in lg['bg'] + lg['marks']), '%s no disc behind a logo or league mark %s %s' % (t, lg['bg'], lg['marks']))
        check(lg['zoom'].startswith('matrix(1.2') and 'drop-shadow' in lg['lift'], '%s logos 20 percent bigger with a soft shadow (%s, %s)' % (t, lg['zoom'], lg['lift']))
        errors_clear(log, t)
        ctx.close()
        # 6. injuries on ESPN's real answer (athletes with no id), and college
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        page = new_page(ctx, [])
        page.goto(BASE.replace('fx=1', 'fx=real') + '#league/nba/injuries'); settle(page); page.wait_for_timeout(1200)
        inj = page.evaluate("[...document.querySelectorAll('main > section:not([hidden]) .lz-ir')].map((a) => a.getAttribute('href'))")
        check(len(inj) >= 5 and all(h and h.startswith('#player/nba/') and h.split('/')[-1].isdigit() for h in inj), '%s Leagues > Injuries lists the NBA report with player ids from the links %s' % (t, inj[:3]))
        page.goto(BASE + '#league/ncaam/injuries'); settle(page); page.wait_for_timeout(800)
        txt = page.evaluate("(document.querySelector('main > section:not([hidden]) .lgs-b') || document.body).textContent")
        check('no official injury report' in txt, '%s college says plainly it has no injury report' % t)
        ctx.close()
        # 10. game Details: no layout shift while the team answers land 2.2 s late (round 12 audit m4: the final is a real
        # fixture final, 401909952, and 412 wide too, scrolled down to the court card, waiting until both teams landed)
        for w, hh in [(384, 832), (412, 915)]:
            ctx = browser.new_context(viewport={'width': w, 'height': hh}, is_mobile=True, has_touch=True)
            ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme); ctx.add_init_script(R12S_SLOW)
            for gid, state in [('401910203', 'pre-game'), ('401910201', 'live'), ('401909952', 'final')]:
                for sc in [0, 1200]:
                    page = new_page(ctx, [])
                    page.goto(BASE + '#game/nba/' + gid); page.wait_for_timeout(1200)
                    if state == 'final':
                        check('could not be found' not in page.evaluate('document.body.innerText'), '%s the final fixture game %s exists' % (t, gid))
                    if sc:
                        page.mouse.move(w // 2, 500)
                        for _ in range(sc // 200 or 1): page.mouse.wheel(0, min(sc, 200)); page.wait_for_timeout(100)
                    page.wait_for_timeout(6500)
                    cls = page.evaluate('window.__ls.reduce((a, b) => a + b, 0)')
                    check(cls < 0.001, '%s %s %d Details%s: no layout shift while late cards land (%.4f)' % (t, state, w, ' scrolled %d' % sc if sc else '', cls))
                    page.close()
            ctx.close()


R12H_REC = r"""(() => { window.__rec = []; const tok = window.__recTok = (window.__recTok || 0) + 1;
  const h = document.querySelector('[data-child]:not([hidden]) [data-eh]'); const q = (x) => h.querySelector(x);
  const lead = q(':scope > .sh-id > :first-child:not(.sh-tx)'), nl = q('.eh-nl'), bar = q(':scope > .eh-bar'), tabs = q(':scope > .sh-tabs');
  const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
  const vis = (e) => { if (!e) return 0; const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && +c.opacity > 0.05 ? 1 : 0; };
  const loop = () => { if (window.__recTok !== tok) return; const b = getComputedStyle(bar);
    window.__rec.push({ y: scrollY, lead: R(lead), nl: R(nl), bar: R(bar), tabs: R(tabs), lv: vis(lead), nv: vis(nl), paint: b.backgroundColor + b.backgroundImage + b.backgroundSize });
    if (window.__rec.length < 3000) requestAnimationFrame(loop); };
  requestAnimationFrame(loop); return !!(h && nl && bar); })()"""


R12H_SB = r"""(() => { const root = document.querySelector('[data-child]:not([hidden])') || document.querySelector('main > section:not([hidden])');
  const tb = document.getElementById('tabbar'); const tr = tb && getComputedStyle(tb).visibility !== 'hidden' ? tb.getBoundingClientRect() : null;
  const vh = tr && tr.height ? Math.floor(tr.top) : innerHeight; let pin = 0;
  root.querySelectorAll('[data-eh], .rh .rv-pin, .rh .rv-move, .gh-tabs, .mh-top').forEach((e) => { const host = e.closest('[data-eh], .rh, .gh-tabs, .mh-top'); const cs = getComputedStyle(host);
    if (cs.position !== 'sticky' && cs.position !== 'fixed') return; const r = e.getBoundingClientRect(); if (!r.height) return;
    if (host.getBoundingClientRect().top <= 1 + (parseFloat(cs.top) || 0)) pin = Math.max(pin, r.bottom); });
  const zones = [...root.querySelectorAll('.sb-sec')].filter((z) => z.offsetParent).map((z) => { const r = z.getBoundingClientRect(), h = z.querySelector(':scope > .sb-h'), hr = h && h.getBoundingClientRect();
    const b = getComputedStyle(z, '::before'); return { top: r.top, bottom: r.bottom, head: hr ? [hr.top, hr.bottom] : null, x: z.closest('.sb-card').getBoundingClientRect().left,
      col: b.content !== 'none' ? b.borderLeftColor : null, bw: parseFloat(b.borderLeftWidth) || 0 }; });
  return { y: scrollY, pin, vh, zones }; })()"""


def r12_h(browser):
    """Round 12, stream H (Ray's videos, Dec 7). 1) Team and player headers collapse like Sofascore's: the picture and the
    name move up and shrink with the finger into the bar beside Back, recorded frame by frame while scrolling slowly, fast
    and back up: every frame continuous (no move larger than the scroll's own distance), the picture and the name never
    vanish, the bar never moves and never changes paint (no black bar dropping in), the tab row ends pinned under the bar;
    a scroll stopped part way rests fully open or fully compact. Reduced motion: nothing moves, the small name shows in
    the bar. 2) Standings zone heads hand over exactly: at each scroll position (down and back up, slow and fast) each
    zone's head sits at the pinned line (or the zone's top) and leaves with its zone, never below its place; the zone's
    green line on screen is exactly as tall as the zone on screen (pixels counted) and never shows above the pinned
    header; team page, Leagues (its header slides with the finger) and the game page, light and dark."""
    import io
    from PIL import Image
    V = '[data-child]:not([hidden]) '
    for theme in ['light', 'dark']:
        for motion in ['no-preference', 'reduce']:
            t = '[r12 H %s %s]' % (theme, motion)
            ctx = browser.new_context(viewport={'width': 384, 'height': 832}, reduced_motion=motion)
            ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
            log = []
            page = new_page(ctx, log)
            for rt in ['#player/nba/3945274', '#team/nba/13']:
                page.goto(BASE + rt); settle(page); page.wait_for_timeout(500)
                page.mouse.move(190, 500)
                check(page.evaluate(R12H_REC), '%s %s: the header has its picture/name, bar and tabs' % (t, rt))
                for d in [3] * 40 + [-3] * 40 + [40] * 8 + [-40] * 8 + [200, -200]:
                    page.mouse.wheel(0, d); page.wait_for_timeout(18)
                page.wait_for_timeout(300)
                fr = page.evaluate('window.__rec'); bad = []
                for a, b in zip(fr, fr[1:]):
                    dy = abs(b['y'] - a['y'])
                    for k in ('lead', 'nl'):
                        if a[k] and b[k]:
                            for i in (0, 1):
                                if abs(b[k][i] - a[k][i]) > dy + 1.01: bad.append('%s jumps %.1f on a %.1f scroll at y=%s' % (k, abs(b[k][i] - a[k][i]), dy, b['y']))
                            if abs(b[k][2] - a[k][2]) > 2 * dy + 1.01: bad.append('%s size jumps at y=%s' % (k, b['y']))
                    for k in ('lv', 'nv'):
                        if a[k] and not b[k]: bad.append('%s vanished at y=%s' % (k, b['y']))
                    if abs(b['bar'][1]) > 0.5: bad.append('bar moved to %s at y=%s' % (b['bar'][1], b['y']))
                    if a['paint'] != b['paint']: bad.append('bar paint changed at y=%s' % b['y'])
                check(len(fr) > 100 and not bad, '%s %s: %d frames continuous, nothing vanishes, the bar keeps its place and paint %s' % (t, rt, len(fr), bad[:3]))
                D = -float(page.evaluate("document.querySelector(%r).dataset.ehTop" % (V + '[data-eh]')))
                g = page.evaluate("""(() => { const h = document.querySelector(%r); const bar = h.querySelector(':scope > .eh-bar').getBoundingClientRect(), tabs = h.querySelector(':scope > .sh-tabs').getBoundingClientRect();
                  scrollTo(0, %d); return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => { const nl = h.querySelector('.eh-nl').getBoundingClientRect(), b = h.querySelector(':scope > .eh-bar').getBoundingClientRect(), tb = h.querySelector(':scope > .sh-tabs').getBoundingClientRect(), bk = h.querySelector('.nav-back').getBoundingClientRect();
                    ok({ mid: nl.top + nl.height / 2, bmid: b.top + b.height / 2, nlLeft: nl.left, back: bk.right, tabsTop: tb.top, barBottom: b.bottom, mini: h.classList.contains('is-mini'), miniOp: +getComputedStyle(h.querySelector('.eh-mini')).opacity }); }))); })()""" % (V + '[data-eh]', int(D) + 300))
                if motion == 'reduce':
                    check(g['mini'] and g['miniOp'] == 1, '%s %s compact: the small name shows in the bar (%s)' % (t, rt, g))
                else:
                    check(abs(g['mid'] - g['bmid']) <= 2 and g['nlLeft'] > g['back'] and abs(g['tabsTop'] - g['barBottom']) <= 1,
                          '%s %s compact: the name sits in the bar beside Back, the tab row pinned under the bar (%s)' % (t, rt, g))
                for stop, want in [(60, 0), (110, D if D > 110 else None)]:
                    page.evaluate('scrollTo(0, 0)'); page.wait_for_timeout(200)
                    for _ in range(stop // 10): page.mouse.wheel(0, 10); page.wait_for_timeout(18)
                    page.wait_for_timeout(1000)
                    y = page.evaluate('scrollY')
                    exp = (0 if stop * 2 < D else D) if want is None or stop < D else want
                    check(abs(y - exp) <= 1, '%s %s: a scroll stopped at %d rests at %s (got %s, D %s)' % (t, rt, stop, exp, y, D))
            errors_clear(log, t)
            ctx.close()
    # standings sticky heads and the zone line
    for theme in ['light', 'dark']:
        t = '[r12 H standings %s]' % theme
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, reduced_motion='reduce')
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        for rt in ['#team/nba/13/standings', '#league/nba', '#game/nba/401909453/standings']:
            page.goto(BASE + rt); settle(page); page.wait_for_timeout(500); page.mouse.move(190, 500)
            maxy = page.evaluate('document.documentElement.scrollHeight - innerHeight')
            for step in [37, 150]:
                page.evaluate('scrollTo(0, 0)'); page.wait_for_timeout(200)
                n = int(min(maxy, 2000) / step) + 1; bad = []; frames = 0
                for k in range(2 * n):
                    page.mouse.wheel(0, step if k < n else -step); page.wait_for_timeout(60)
                    st = page.evaluate(R12H_SB); img = Image.open(io.BytesIO(page.screenshot())).convert('RGB'); frames += 1
                    pin, vh = st['pin'], st['vh']
                    for i, z in enumerate(st['zones']):
                        if z['head']:
                            ht, hb = z['head']
                            if z['bottom'] <= pin + 0.5:
                                if hb > pin + 0.6: bad.append('y=%s zone %d gone, its head still shows' % (st['y'], i))
                            elif abs(ht - max(z['top'], min(pin, z['bottom'] - (hb - ht)))) > 1: bad.append('y=%s zone %d head at %.0f, pinned line %.0f' % (st['y'], i, ht, pin))
                        if z['col']:
                            c = tuple(int(float(v)) for v in re.findall(r'[\d.]+', z['col'])[:3]); x = int(z['x'] + max(0, z['bw'] / 2))
                            near = lambda yy: sum(abs(a - b) for a, b in zip(img.getpixel((x, yy))[:3], c)) < 40
                            y0, y1 = max(0, int(round(max(z['top'], pin)))), min(vh, int(round(z['bottom'])))
                            got = sum(1 for yy in range(y0, max(y0, y1)) if near(yy))
                            top = z['top'] + ((z['head'][1] - z['head'][0]) / 2 if z['head'] else 0)
                            want = max(0, min(vh, z['bottom']) - max(top, pin))
                            if abs(got - want) > 3: bad.append('y=%s zone %d line %dpx on screen, zone %.0fpx' % (st['y'], i, got, want))
                            if any(near(yy) for yy in range(0, max(0, int(pin) - 1))): bad.append('y=%s zone %d line shows above the pinned header' % (st['y'], i))
                check(frames >= 2 and not bad, '%s %s step %d: %d positions, one head per zone at the pinned line, the line as tall as the zone %s' % (t, rt, step, frames, bad[:3]))
        errors_clear(log, t)
        ctx.close()


R12Q_ROWS = "(() => { const r = document.querySelector('[data-child]:not([hidden]) .ss-page'); if (!r) return null; return { names: [...r.querySelectorAll('[data-group=local] .sr-name, [data-group=local] .lr-title')].map((e) => e.textContent.trim()), skel: !!r.querySelector('.sks:not(.spx-sk)'), dym: (r.querySelector('[data-dym]') || {}).textContent || null, answer: !!r.querySelector('[data-answer]'), q: (r.querySelector('.ss-in') || {}).value }; })()"


R12Q_STALL = """(() => { const f = window.fetch; window.fetch = (u, o) => { const s = String((u && u.url) || u); if (/^https?:/.test(s) && !s.includes('127.0.0.1')) return new Promise((res, rej) => { if (o && o.signal) o.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))); }); return f(u, o); }; })()"""


def r12_q(browser):
    """Round 12, stream Q2: Search. "steph" answers from the local index within 150 ms with Stephen Curry first (then
    Stephon Castle and the rest, with "Did you mean"); fast typing, deleting and retyping never leaves a skeleton, and a
    stalled network still shows the names and ends in an answer or a Try again (the endless loading's root cause:
    names waited on the network, the answer waited on unbounded feeds). "ucon" puts UConn's men and women side by side at
    the top with record, rank, conference place, last and next game where the data has them. Search opens full screen
    (Sofascore: the band stays, the page cross-fades), clears on leaving, and Back from a result returns to the same
    results. A vs B compares; "injuries" lists injuries. Sofascore's straight back arrow is the one back glyph."""
    for theme in ['light', 'dark']:
        t = '[r12 q %s]' % theme
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE.replace('fx=1', 'fx=real') + '#today'); settle(page)
        types = []
        page.evaluate("document.addEventListener('rivl:route', (e) => (window.__r12t = window.__r12t || []).push(e.detail.type))")
        page.locator('a.topb-sf:visible').first.click(); page.wait_for_function("(window.__r12t || []).length > 0", timeout=5000); page.wait_for_timeout(300)
        fs = page.evaluate("""(() => { const p = document.querySelector('[data-child]:not([hidden]) .ss-page'); const b = p.querySelector('.ss-band').getBoundingClientRect(); const i = p.querySelector('.ss-in');
          return { hash: location.hash, sheet: document.querySelectorAll('.ss-sheet, .ss-dim').length, top: Math.round(b.top), w: Math.round(p.getBoundingClientRect().width), h: Math.round(p.getBoundingClientRect().height), focus: document.activeElement === i, value: i.value,
            back: !!p.querySelector('.ss-band .ss-back'), pills: [...p.querySelectorAll('.ss-chip')].map((e) => e.textContent.trim()), types: window.__r12t }; })()""")
        check(fs['hash'] == '#search' and fs['sheet'] == 0 and fs['top'] == 0 and fs['w'] == 384 and fs['h'] >= 832 and fs['back'] and fs['value'] == '' and fs['focus'], t + ' Search opens full screen under the band, back arrow beside the field, empty (%s)' % fs)
        check(fs['pills'] == ['All', 'Teams', 'Players', 'Games', 'Leagues'] and fs['types'] == ['fade'], t + ' pills under the band; the open is a cross-fade, not a slide (%s)' % fs)
        page.wait_for_function("!!(window.RV && RV.searchLocal && RV.searchLocal.ready())", timeout=8000); page.wait_for_timeout(300)
        ms = page.evaluate("""(() => new Promise((res) => { const i = document.querySelector('[data-child]:not([hidden]) .ss-in'); const t0 = performance.now(); i.value = 'steph'; i.dispatchEvent(new Event('input', { bubbles: true }));
          const done = () => { const n = document.querySelector('[data-child]:not([hidden]) [data-group=local] .sr-name'); if (n) res({ ms: performance.now() - t0, first: n.textContent.trim() }); else requestAnimationFrame(done); }; requestAnimationFrame(done); }))()""")
        check(ms['first'] == 'Stephen Curry' and ms['ms'] < 150, t + ' "steph": Stephen Curry first from the local index within 150 ms (%s)' % ms)
        r = page.evaluate(R12Q_ROWS)
        check(r['names'][:2] == ['Stephen Curry', 'Stephon Castle'] and r['dym'] and 'Stephen Curry' in r['dym'] and not r['skel'], t + ' "steph": Curry, then Castle, with Did you mean (%s)' % r)
        # type fast, delete, retype: the answer always lands and no skeleton is left behind
        i = page.locator('[data-child]:not([hidden]) .ss-in')
        i.fill(''); page.wait_for_timeout(50)
        i.type('steph', delay=15)
        for _ in range(5): page.keyboard.press('Backspace', delay=10)
        i.type('ste', delay=15); page.keyboard.press('Backspace'); i.type('eph', delay=15)
        page.wait_for_timeout(120)
        r1 = page.evaluate(R12Q_ROWS)
        check(r1['q'] == 'steph' and r1['names'][:1] == ['Stephen Curry'] and not r1['skel'], t + ' fast type, delete, retype: the names follow the field at once (%s)' % r1)
        page.wait_for_function("(() => { const r = document.querySelector('[data-child]:not([hidden]) .ss-page'); return r && r.querySelector('[data-answer], [data-slow]'); })()", timeout=12000)
        r2 = page.evaluate(R12Q_ROWS)
        check(r2['answer'] and not r2['skel'], t + ' fast typing ends in the answer, never an endless skeleton (%s)' % r2)
        page.screenshot(path='/home/claude/audit/r12/q/search-steph-%s.png' % theme)
        page.locator('[data-child]:not([hidden]) .ss-back').click(); settle(page); page.wait_for_timeout(300)
        check(state(page)['hash'] in ('#today', ''), t + ' the arrow closes Search (%s)' % state(page)['hash'])
        page.locator('a.topb-sf:visible').first.click(); page.wait_for_timeout(500)
        check(page.evaluate(R12Q_ROWS)['q'] == '', t + ' Search opens empty after leaving it')
        page.screenshot(path='/home/claude/audit/r12/q/search-empty-%s.png' % theme)
        # the back glyph: Sofascore's straight arrow everywhere
        d = page.evaluate("document.querySelector('[data-child]:not([hidden]) .ss-back path').getAttribute('d')")
        check(d.startswith('M20.5 10.8H8.9'), t + ' the back glyph is the straight arrow (%s)' % d)
        log[:] = [x for x in log if 'File not found' not in x and '404' not in x]
        errors_clear(log, t + ' steph')
        ctx.close()

        # fixture world: the school pair, A vs B, injuries
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        page = new_page(ctx, log)
        page.goto(BASE + '#search'); settle(page)
        page.wait_for_function("!!(window.RV && RV.searchLocal && RV.searchLocal.ready())", timeout=8000); page.wait_for_timeout(300)
        page.locator('[data-child]:not([hidden]) .ss-in').type('ucon', delay=20)
        page.wait_for_function("(() => { const p = document.querySelector('[data-child]:not([hidden]) [data-pair]'); return p && /No\\. 15/.test(p.textContent); })()", timeout=12000); page.wait_for_timeout(300)
        u = page.evaluate("""(() => { const b = document.querySelector('[data-child]:not([hidden]) .ss-body'); const p = b.querySelector('[data-pair]'); const cells = [...p.querySelectorAll('.spx-c')]; const rc = cells.map((c) => c.getBoundingClientRect());
          const facts = (c) => Object.fromEntries([...c.querySelectorAll('.spx-f')].map((f) => [f.querySelector('.spx-k').textContent, f.querySelector('.spx-v').textContent]));
          const first = [...b.children].find((x) => !x.matches('.s-dym, .s-cor'));
          return { top: first === p, side: rc.length === 2 && Math.abs(rc[0].top - rc[1].top) < 1 && rc[0].right <= rc[1].left, labels: cells.map((c) => c.dataset.side), names: cells.map((c) => c.querySelector('.spx-n').textContent),
            rec: cells.map((c) => c.querySelector('.spx-rec').textContent.trim()), facts: cells.map(facts), below: [...b.querySelectorAll('.sg .ss-h')].map((h) => h.textContent) }; })()""")
        check(u['top'] and u['side'] and u['labels'] == ['Men', 'Women'] and u['names'] == ['UConn Men', 'UConn Women'], t + ' "ucon": UConn men and women side by side at the top (%s)' % u)
        check(u['rec'][0] == 'No. 15 Coaches, 4-2' and u['rec'][1].endswith('9-0') and u['facts'][1].get('Conference') == '1st in the Big East' and 'Last' in u['facts'][1], t + ' "ucon": each side has the record and rank, conference place and last game the data holds (%s)' % u)
        page.screenshot(path='/home/claude/audit/r12/q/search-ucon-%s.png' % theme)
        i = page.locator('[data-child]:not([hidden]) .ss-in')
        i.fill('Tyrese Maxey vs Jaylen Brown'); page.wait_for_selector('[data-child]:not([hidden]) .cmp', timeout=8000)
        check(page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .cmp-top .cmp-ln')].map((e) => e.textContent)") == ['Maxey', 'Brown'], t + ' A vs B: the comparison card')
        i.fill('injuries'); page.wait_for_selector('[data-child]:not([hidden]) [data-group=injuries]', timeout=8000)
        n = page.evaluate("document.querySelectorAll('[data-child]:not([hidden]) [data-group=injuries] .sr-name').length")
        check(n >= 3, t + ' "injuries" lists injured players (%d)' % n)
        # Back from a result returns to the same query and results; the query is kept in Recent, each removable
        i.fill('lakers'); page.wait_for_selector('[data-child]:not([hidden]) [data-group=local] a[href^="#team/"]', timeout=8000); page.wait_for_timeout(300)
        page.locator('[data-child]:not([hidden]) [data-group=local] a[href^="#team/"]').first.click(); settle(page); page.wait_for_timeout(300)
        h1 = state(page)['hash']
        page.go_back(); settle(page); page.wait_for_timeout(400)
        rb = page.evaluate(R12Q_ROWS)
        check(h1 == '#team/nba/13' and state(page)['hash'] == '#search' and rb and rb['q'] == 'lakers' and 'Los Angeles Lakers' in rb['names'], t + ' Back from a result returns to the same query and results (%s, %s)' % (h1, rb))
        i.fill(''); page.wait_for_timeout(200)
        e = page.evaluate("(() => { const r = document.querySelector('[data-child]:not([hidden]) .ss-page'); return { recent: [...r.querySelectorAll('.rs .lr-title')].map((x) => x.textContent.trim()), x: r.querySelectorAll('.rs-x').length, tryg: r.querySelectorAll('[data-try]').length }; })()")
        check('lakers' in e['recent'] and e['x'] == len(e['recent']) and e['tryg'] >= 4, t + ' empty field: Recent (each removable) and Try asking (%s)' % e)
        page.screenshot(path='/home/claude/audit/r12/q/search-empty-%s.png' % theme)
        page.locator('[data-child]:not([hidden]) .rs-x').first.click(); page.wait_for_timeout(200)
        check(page.evaluate("[...document.querySelectorAll('[data-child]:not([hidden]) .rs .lr-title')].map((x) => x.textContent.trim())").count('lakers') == 0, t + ' a recent search is removed by its X')
        errors_clear(log, t + ' fixtures')
        ctx.close()

    # a stalled network (the phone's case): the names still come at once, and the answer ends (a deadline), no endless skeleton
    ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
    ctx.add_init_script(R12Q_STALL)
    page = ctx.new_page()
    page.route(lambda url: not url.startswith('http://127.0.0.1:%d/' % PORT) and not url.startswith('data:'), lambda r: None)   # never answered
    page.goto('http://127.0.0.1:%d/rivl/app/index.html#search' % PORT); page.wait_for_timeout(1500)
    page.wait_for_function("!!(window.RV && RV.searchLocal && RV.searchLocal.ready())", timeout=10000)
    page.locator('[data-child]:not([hidden]) .ss-in').type('steph', delay=60); page.wait_for_timeout(200)
    s1 = page.evaluate(R12Q_ROWS)
    check(s1 and s1['names'][:1] == ['Stephen Curry'] and not s1['skel'], '[r12 q stall] with the network stalled, "steph" shows Stephen Curry at once (%s)' % s1)
    page.wait_for_function("(() => { const r = document.querySelector('[data-child]:not([hidden]) .ss-page'); return r && r.querySelector('[data-answer], [data-slow]'); })()", timeout=15000)
    s2 = page.evaluate(R12Q_ROWS)
    check(not s2['skel'], '[r12 q stall] the answer ends within its deadline, never an endless skeleton (%s)' % s2)
    page.screenshot(path='/home/claude/audit/r12/q/search-stalled.png')
    ctx.close()


R12G = {'light': {'--band': '#0E5A3E', '--band-sel': '#0A4430', '--band-bar': '#2EF27A', '--accent': '#0E5A3E', '--btn-brand': '#0E5A3E', '--on-btn-brand': '#FFFFFF', '--bb-cap': '#E6E9EE', '--bb-bg': '#FFFFFF'},
        'dark': {'--band': '#0B4A33', '--band-sel': '#07301F', '--band-bar': '#2EF27A', '--accent': '#4ADE80', '--btn-brand': '#4ADE80', '--on-btn-brand': '#0E0F12', '--bb-cap': '#2E3238', '--bb-bg': '#17191C'}}


R12G_JS = r"""(() => {
  const rgb = (s) => { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(s || ''); return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hex = (c) => c ? '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase() : null;
  const css = (e, p, pe) => e ? getComputedStyle(e, pe || null)[p] : null;
  const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }; };
  const root = document.documentElement; const tok = (n) => getComputedStyle(root).getPropertyValue(n).trim().toUpperCase();
  const S = document.querySelector('[data-tab=today]');
  const items = [...S.querySelectorAll('.ls-i')];
  const sel = S.querySelector('.ls-i[aria-selected=true]');
  const bar = document.getElementById('tabbar'); const cur = bar.querySelector('a[aria-current=page]'); const off = bar.querySelector('a:not([aria-current=page])');
  const cards = [...S.querySelectorAll('.lc--one')];
  const heads = cards.map((c) => { const h = c.querySelector('.lc-h'); const p = c.querySelector('.lc-pin');
    return { lk: c.dataset.lk || null, h: box(h).h, bg: hex(rgb(css(h, 'backgroundColor'))), shadow: css(c, 'boxShadow'), pin: p ? p.getAttribute('aria-pressed') : null, pinC: p ? hex(rgb(css(p, 'color'))) : null, title: (c.querySelector('.lc-t') || {}).textContent }; });
  const gaps = cards.slice(1).map((c, i) => box(c).t - box(cards[i]).b);
  const rows = [...S.querySelectorAll('.lc--one .gr')];
  const big = [...S.querySelectorAll('.lc--one .gr--big')].map((r) => ({ lk: r.closest('.lc--one').dataset.lk, h: box(r).h, recs: [...r.querySelectorAll('.gr-rec')].map((x) => x.textContent), logo: box(r.querySelector('.gr-tm .logo')).w }));
  const bigPer = {}; big.forEach((b) => { bigPer[b.lk] = (bigPer[b.lk] || 0) + 1; });
  const glow = [...S.querySelectorAll('.lc--one .gr--glow')].map((r) => { const st = r.querySelector('.gr-st'); const a = /--team-glow-a:\s*([^;]+)/.exec(r.getAttribute('style') || ''); const g = a && a[1] !== 'transparent' ? a[1] : null;
    const gc = g ? [parseInt(g.slice(1, 3), 16), parseInt(g.slice(3, 5), 16), parseInt(g.slice(5, 7), 16)] : rgb(css(r, 'backgroundColor'));
    return { live: r.classList.contains('gr--live'), bg: hex(rgb(css(r, 'backgroundColor'))), img: /radial-gradient/.test(css(r, 'backgroundImage')), name: hex(rgb(css(r.querySelector('.gr-n'), 'color'))),
      clock: hex(rgb(css(st, 'color'))), dot: !!st.querySelector('.live-dot'), crClock: cr(rgb(css(st, 'color')), gc), crTime: cr(rgb(css(r.querySelector('.gr-t'), 'color')), gc) }; });
  const liveRows = rows.filter((r) => r.classList.contains('gr--live')).length;
  const plain = rows.find((r) => !r.classList.contains('gr--live') && !r.classList.contains('gr--big'));
  const allColours = new Set(); [...document.querySelectorAll('body *')].forEach((e) => { const c = getComputedStyle(e); [c.color, c.backgroundColor, c.borderTopColor, c.fill].forEach((v) => allColours.add(v)); });
  return {
    tok: Object.fromEntries(['--band', '--band-sel', '--band-bar', '--accent', '--btn-brand', '--on-btn-brand', '--bb-cap', '--bb-bg', '--brand'].map((n) => [n, tok(n)])),
    band: hex(rgb(css(S.querySelector('.topb'), 'backgroundColor'))), stripBg: hex(rgb(css(S.querySelector('.rh-strip'), 'backgroundColor'))),
    meta: (document.querySelector('meta[name=theme-color]') || {}).content || null,
    strip: items.map((i) => ({ k: i.dataset.lk, img: (i.querySelector('.ls-m img') || {}).getAttribute ? i.querySelector('.ls-m img').getAttribute('src') : null, ball: !!i.querySelector('svg.ls-ball circle[fill=currentColor]'),
      line: !!i.querySelector('.gly--line, .ls-g'), filter: css(i.querySelector('.ls-m img, .ls-ball'), 'filter'), label: (i.querySelector('.ls-l') || {}).textContent, ink: hex(rgb(css(i, 'color'))) })),
    sel: sel ? { k: sel.dataset.lk, bg: hex(rgb(css(sel, 'backgroundColor'))), r: css(sel, 'borderTopLeftRadius'), bar: hex(rgb(css(sel, 'backgroundColor', '::after'))), barH: parseFloat(css(sel, 'height', '::after')), barW: parseFloat(css(sel, 'width', '::after')), w: box(sel).w, barBottom: css(sel, 'bottom', '::after') } : null,
    stripH: box(S.querySelector('.rh .ls')).h, rowH: box(S.querySelector('.rh .topb-row')).h,
    bar: { box: box(bar), vh: innerHeight, bg: hex(rgb(css(bar, 'backgroundColor', '::before'))), shadow: css(bar, 'boxShadow', '::before'), cap: hex(rgb(css(cur, 'backgroundColor', '::before'))), curC: hex(rgb(css(cur, 'color'))), curL: hex(rgb(css(cur.querySelector('.tab-label'), 'color'))), offC: hex(rgb(css(off, 'color'))),
      filled: [...bar.querySelectorAll('svg')].every((s) => !s.classList.contains('gly--line')), ico: box(bar.querySelector('svg')).w },
    heads, gaps, big, bigPer, glow, liveRows,
    plain: plain ? { time: hex(rgb(css(plain.querySelector('.gr-t'), 'color'))), h: box(plain).h, logo: box(plain.querySelector('.gr-tm .logo')).w, logoFilter: css(plain.querySelector('.gr-tm .logo img'), 'filter'), card: hex(rgb(css(plain.closest('.card'), 'backgroundColor'))) } : null,
    oldRed: [...allColours].filter((v) => /rgba?\(200, 16, 46/.test(v || '')),
    pins: (JSON.parse(localStorage.getItem('hw:app:prefs') || '{}').pins) || [],
  }; })()"""


def r12_g(browser):
    """Round 12, stream G (Ray picked B, Deep green, Dec 7): the green system and the Games look of
    /home/claude/rivlgreen/project/B.dc.html, light and dark, fixtures and the saved real answers. The band, its darker
    selected block and the neon bar; the strip's real league logos (All a filled ball) with a soft shadow; Sofascore's
    floating bottom bar raised off the bottom with the selected tab on a light grey (dark: lighter grey) pill in the
    accent; Games cards with a soft shadow 14 px apart, 48 px tinted heads with a pin; pinned leagues right under Following
    in pin order (prefs), a long press drags them; the night's featured game larger with records (at most one a card);
    live games on the near-black glow with the clock at 4.5:1 or more; no old brand red anywhere."""
    shots = '/home/claude/audit/r12/g/'
    os.makedirs(shots, exist_ok=True)
    for fx in ['1', 'real']:
        for theme in ['light', 'dark']:
            t = '[r12 g fx=%s %s]' % (fx, theme)
            ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, color_scheme=theme, reduced_motion='reduce')
            ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify(%r)) } catch (e) {}" % theme)
            log = []
            page = new_page(ctx, log)
            page.goto(BASE.replace('fx=1', 'fx=' + fx) + '#today'); settle(page); page.wait_for_timeout(300)
            g = page.evaluate(R12G_JS)
            page.screenshot(path=shots + 'r12g-games-%s-%s.png' % (fx, theme))
            want = R12G[theme]
            check(all(g['tok'][k] == v for k, v in want.items()) and not g['tok']['--brand'], t + ' tokens: band, block, neon bar, accent, primary button, bar capsule as B; no --brand left (%s)' % g['tok'])
            check(g['band'] == want['--band'] and g['stripBg'] == want['--band'], t + ' the band and the strip in the band green (%s %s)' % (g['band'], g['stripBg']))
            bh = want['--band']; mrgb = 'rgb(%d, %d, %d)' % (int(bh[1:3], 16), int(bh[3:5], 16), int(bh[5:7], 16))
            check(g['meta'] == mrgb, t + ' the status bar follows the band (%s)' % g['meta'])
            st = g['strip']
            check([s['k'] for s in st] == ['all', 'nba', 'wnba', 'ncaam', 'ncaaw'] and st[0]['ball'] and not any(s['line'] for s in st), t + ' strip: All a filled ball, no line drawings (%s)' % st)
            imgs = [s['img'] for s in st[1:]]
            check('leagues/500/nba.png' in (imgs[0] or '') and 'leagues/500/wnba.png' in (imgs[1] or '') and (imgs[2] or '').endswith('img/ncaam.png') and (imgs[3] or '').endswith('img/ncaaw.png'),
                  t + ' strip: the real league logos, ESPN 500 px for NBA and WNBA, the chosen NCAA men\'s and women\'s marks (%s)' % imgs)
            check(all('drop-shadow' in (s['filter'] or '') for s in st), t + ' strip marks on a soft shadow (%s)' % [s['filter'] for s in st])
            check(all(s['ink'] == '#FFFFFF' for s in st), t + ' strip labels white on the band (%s)' % [s['ink'] for s in st])
            sl = g['sel']
            check(sl and sl['bg'] == want['--band-sel'] and sl['r'] == '12px' and sl['bar'] == '#2EF27A' and sl['barH'] == 3 and abs(sl['barW'] - sl['w']) <= 1 and sl['barBottom'] == '0px',
                  t + ' selected league: the darker rounded-top block with the neon bar along its whole bottom edge (%s)' % sl)
            check(g['rowH'] == 62 and g['stripH'] == 62, t + ' band: a 62 px search row and a 62 px strip, as B (%s %s)' % (g['rowH'], g['stripH']))
            b = g['bar']
            check(b['box']['h'] == 64 and b['vh'] - b['box']['b'] >= 18 and b['box']['l'] == 10 and b['bg'] == want['--bb-bg'] and b['shadow'] != 'none',
                  t + ' bottom bar: a 64 px floating capsule 10 px in, 18 px or more off the bottom, %s with a soft shadow (%s)' % (want['--bb-bg'], b))
            check(b['cap'] == want['--bb-cap'] and b['curC'] == want['--accent'] and b['curL'] == want['--accent'] and b['offC'] == ('#62646B' if theme == 'light' else '#A3A7AE') and b['filled'] and b['ico'] == 24,
                  t + ' bottom bar: the selected tab on the grey pill with the accent icon and label, the others grey, filled 24 px icons (%s)' % b)
            hd = g['heads']
            check(len(hd) >= 2 and all(h['h'] == 48 and h['bg'] == ('#F5F6F9' if theme == 'light' else '#202328') and h['shadow'] != 'none' for h in hd), t + ' cards: 48 px tinted heads, a soft shadow (%s)' % hd[:3])
            check(g['gaps'] and all(x == 14 for x in g['gaps']), t + ' cards 14 px apart (%s)' % g['gaps'])
            check(all((h['pin'] is None) == (h['lk'] == 'following') for h in hd) and all(h['pinC'] == (want['--accent'] if h['pin'] == 'true' else ('#62646B' if theme == 'light' else '#A3A7AE')) for h in hd if h['pin']),
                  t + ' a pin on every league card head (none on Following), grey off, the accent on (%s)' % [(h['lk'], h['pin'], h['pinC']) for h in hd])
            check(all(v == 1 for v in g['bigPer'].values()) and all(x['h'] >= 84 and x['logo'] == 30 and len(x['recs']) == 2 for x in g['big']) and all(x['lk'] != 'following' for x in g['big']),
                  t + ' the featured game: at most one a card, never in Following, 84 px, 30 px logos, both records (%s)' % g['big'])
            if fx == '1':
                check(len(g['big']) >= 1, t + ' fixtures: a featured game shows (%s)' % g['big'])
            check(len(g['glow']) == g['liveRows'] and g['liveRows'] >= 1 and all(x['bg'] == '#0D0E11' and x['img'] and x['name'] == '#FFFFFF' and x['clock'] == '#FF5A4D' and x['dot'] and x['crClock'] >= 4.5 and x['crTime'] >= 4.5 for x in g['glow']),
                  t + ' live games on the near-black glow, white names, the clock in live red with its dot at 4.5:1 or more on the glow (%s)' % g['glow'])
            p = g['plain']
            check(p and p['time'] == ('#6E7178' if theme == 'light' else '#8E9299') and p['h'] >= 66 and p['logo'] == 26 and 'drop-shadow' in (p['logoFilter'] or ''),
                  t + ' rows: 66 px, the lighter time column, 26 px logos with depth (%s)' % p)
            check(not g['oldRed'], t + ' no old brand red (#C8102E) anywhere on the page (%s)' % g['oldRed'][:3])
            # pins: pin WNBA then NCAAM (or the last two league cards here): they move right under Following in pin order
            keys = [h['lk'] for h in hd if h['pin'] is not None]
            a, z = keys[-1], keys[-2]
            page.click('.lc--one[data-lk=%s] .lc-pin' % a); page.wait_for_timeout(150)
            page.click('.lc--one[data-lk=%s] .lc-pin' % z); page.wait_for_timeout(250)
            g2 = page.evaluate(R12G_JS); order = [h['lk'] for h in g2['heads']]
            lead = 1 if order and order[0] == 'following' else 0
            check(g2['pins'] == [a, z] and order[lead:lead + 2] == [a, z], t + ' pins: pinned leagues sit right under Following in pin order, stored in prefs (%s %s)' % (g2['pins'], order))
            check([h['pin'] for h in g2['heads'] if h['lk'] in (a, z)] == ['true', 'true'], t + ' pins: the pinned heads say so (aria-pressed)')
            # long press on the second pinned card's head, drag it above the first
            page.evaluate("(k) => { const r = document.querySelector('.lc--one[data-lk=' + k + '] .lc-h').getBoundingClientRect(); scrollBy(0, r.top - 560); }", z); page.wait_for_timeout(300)
            hb = page.evaluate("(k) => { const r = document.querySelector('.lc--one[data-lk=' + k + '] .lc-h').getBoundingClientRect(); return [r.left + r.width * 0.3, r.top + r.height / 2, 120]; }", z)
            page.mouse.move(hb[0], hb[1]); page.mouse.down(); page.wait_for_timeout(650)
            lifted = page.evaluate("(k) => document.querySelector('.lc--one[data-lk=' + k + ']').classList.contains('is-lifted')", z)
            for i in range(1, 11):
                page.mouse.move(hb[0], hb[1] - hb[2] * i / 10); page.wait_for_timeout(16)
            page.mouse.up(); page.wait_for_timeout(300)
            g3 = page.evaluate(R12G_JS); order3 = [h['lk'] for h in g3['heads']]
            check(lifted and g3['pins'] == [z, a] and order3[lead:lead + 2] == [z, a] and state(page)['hash'] in ('', '#today'), t + ' a long press lifts a pinned card; the drag reorders the pins and stays on Games (%s %s %s)' % (lifted, g3['pins'], order3))
            page.click('.lc--one[data-lk=%s] .lc-pin' % z); page.wait_for_timeout(200)
            check(page.evaluate(R12G_JS)['pins'] == [a], t + ' unpin takes a league off the pinned list')
            errors_clear(log, t)
            ctx.close()
    # the near-black headers carry the accent: a soft green Follow star and the neon tab underline; the primary button
    for theme in ['light', 'dark']:
        t = '[r12 g headers %s]' % theme
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, color_scheme=theme, reduced_motion='reduce')
        ctx.add_init_script("try { localStorage.setItem('hw:v5:theme', JSON.stringify(%r)) } catch (e) {}" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#team/nba/13'); settle(page)
        h = page.evaluate("""(() => { const tab = document.querySelector('[data-child] .sh-tabs .tab[aria-selected=true]') || document.querySelector('.eh .tab[aria-selected=true]');
          return { ul: tab ? getComputedStyle(tab, '::after').backgroundColor : null }; })()""")
        check(h['ul'] == 'rgb(46, 242, 122)', t + ' team page: the selected tab underline is the neon (%s)' % h)
        page.evaluate("document.querySelector('[data-child] .sh-star') && document.querySelector('[data-child] .sh-star').click()"); page.wait_for_timeout(200)
        sc = page.evaluate("(() => { const s = document.querySelector('[data-child] .sh-star.is-on'); return s ? getComputedStyle(s).color : null; })()")
        check(sc in (None, 'rgb(74, 222, 128)'), t + ' team page: the Follow star when on is the soft green on the near-black (%s)' % sc)
        page.goto(BASE + '#foryou'); settle(page)
        btn = page.evaluate("(() => { const b = [...document.querySelectorAll('.btn--brand')].find((e) => e.offsetParent); return b ? [getComputedStyle(b).backgroundColor, getComputedStyle(b).color] : null; })()")
        want = ['rgb(14, 90, 62)', 'rgb(255, 255, 255)'] if theme == 'light' else ['rgb(74, 222, 128)', 'rgb(14, 15, 18)']
        check(btn is None or btn == want, t + ' the primary button: the band green with white text (light), soft green with near-black text (dark) (%s)' % btn)
        errors_clear(log, t)
        ctx.close()
    # a league logo that cannot load leaves its letters on a faint square, never a disc
    ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    log = []
    page = new_page(ctx, log)
    page.route(re.compile(r'.*/leagues/500/(nba|wnba)\.png.*'), lambda r: r.abort())
    page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(300)
    tx = page.evaluate("[...document.querySelectorAll('[data-tab=today] .ls-i')].slice(1, 3).map((i) => { const x = i.querySelector('.ls-tx'); const r = x.getBoundingClientRect(); return [x.textContent, getComputedStyle(x).display, Math.round(r.width), getComputedStyle(x).borderTopLeftRadius]; })")
    check(all(x[1] == 'grid' and x[0] in ('N', 'W') and x[2] >= 24 and x[3] == '6px' for x in tx), '[r12 g] a strip logo that fails leaves its first letter on a faint square (%s)' % tx)
    del log[:]
    ctx.close()


R12X_HEAD = r"""(() => { window.__hx = []; const tok = window.__hxTok = (window.__hxTok || 0) + 1;
  const h = document.querySelector('[data-child]:not([hidden]) [data-eh]'); const nl = h.querySelector('.eh-nl'), bar = h.querySelector(':scope > .eh-bar');
  const subs = [...h.querySelectorAll('.sh-tx > :not(.eh-nl)')];
  const R = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
  const loop = () => { if (window.__hxTok !== tok) return;
    window.__hx.push({ y: scrollY, t: +(h.dataset.ehT || 0), nl: R(nl), bar: R(bar), subs: subs.map((e) => ({ r: R(e), op: +getComputedStyle(e).opacity })) });
    if (window.__hx.length < 2000) requestAnimationFrame(loop); };
  requestAnimationFrame(loop); return subs.length; })()"""


def r12_x(browser):
    """Round 12 fix round (audits r12/audit.md and r12/audit2.md). M1: on team and player headers the lines under the name
    move and shrink with the name as one block (their offset from the name scales with it) and fade out under it, gone by
    half way, so no line is ever cut by the bar; m6: the same touch drag rests the same way with and without reduced
    motion. M2: no disc or ring behind team marks in the For you Following row. M3: faces on the lineup card sit on the
    white disc in dark. M4: team Games opens with no competition head under the clear pinned bar. M5: the widest live
    clocks fit the time column at 384 and 412. m2 the coach card's season record, m3 log scores without W/L, m5 the dark
    logo lift has no outline, m7 Watch never dates a clip Tomorrow, m8 a pro team sent by id has its logo. Audit 2: one
    Did you mean; UConn women carry the AP rank; one Back size and place on every page; a win chance for two teams that
    meet today is that game's own; steph finds Stephen Curry under ?fx=1; the Unrivaled row lines up; the day pill reads
    Today, <date>; the round 11 strip tokens are gone; a game not found has no skeleton."""
    t = '[r12 x]'
    V = '[data-child]:not([hidden]) '
    # M1: the header block, frame by frame
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832})
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []; page = new_page(ctx, log)
        for rt in ['#player/nba/3945274', '#team/nba/13']:
            page.goto(BASE + rt); settle(page); page.wait_for_timeout(500); page.mouse.move(190, 500)
            n = page.evaluate(R12X_HEAD)
            check(n >= 1, '%s %s %s: the header has lines under the name (%d)' % (t, theme, rt, n))
            for d in [3] * 60 + [-3] * 60:
                page.mouse.wheel(0, d); page.wait_for_timeout(16)
            page.wait_for_timeout(300)
            fr = page.evaluate('window.__hx'); bad = []
            r0 = fr[0]
            for f in fr:
                k = f['nl'][2] / r0['nl'][2] if r0['nl'][2] else 1
                for i, s in enumerate(f['subs']):
                    if s['op'] <= 0.02: continue
                    gap0 = r0['subs'][i]['r'][1] - r0['nl'][1]; gap = s['r'][1] - f['nl'][1]
                    if abs(gap - gap0 * k) > 1.5: bad.append('y=%s line %d moved apart from the name (%.1f, want %.1f)' % (f['y'], i, gap, gap0 * k))
                    if f['t'] >= 0.5: bad.append('y=%s line %d still shows at t=%.2f' % (f['y'], i, f['t']))
                    if s['r'][1] < f['bar'][1] + f['bar'][3] and s['r'][1] + s['r'][3] > f['bar'][1] + f['bar'][3] and f['t'] == 0 and f['y'] > 0: bad.append('y=%s line %d cut by the bar edge' % (f['y'], i))
            check(len(fr) > 60 and not bad, '%s %s %s: the lines move with the name as one block and fade out by half way, never cut (%d frames) %s' % (t, theme, rt, len(fr), bad[:3]))
            g = page.evaluate("""(() => { const h = document.querySelector(%r); scrollTo(0, 2000); return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() =>
              ok([...h.querySelectorAll('.sh-tx > :not(.eh-nl)')].map((e) => +getComputedStyle(e).opacity))))); })()""" % (V + '[data-eh]'))
            check(all(o == 0 for o in g), '%s %s %s compact: the lines are gone (%s)' % (t, theme, rt, g))
        errors_clear(log, '%s %s header' % (t, theme))
        ctx.close()
    # m6: the same touch drag rests the same way with and without reduced motion
    rests = {}
    for motion in ['no-preference', 'reduce']:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True, reduced_motion=motion)
        log = []; page = new_page(ctx, log)
        for rt in ['#player/nba/3945274/games', '#team/nba/13/roster']:
            page.goto(BASE + rt); settle(page); page.wait_for_timeout(600)
            cdp = ctx.new_cdp_session(page); out = []
            for dist in [40, 110]:
                page.evaluate('scrollTo(0, 0)'); page.wait_for_timeout(300)
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 192, 'y': 650}]})
                for i in range(1, 9): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 192, 'y': 650 - dist * i / 8}]}); page.wait_for_timeout(16)
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); page.wait_for_timeout(1800)
                out.append(page.evaluate('scrollY'))
            rests[(motion, rt)] = out
        ctx.close()
    for rt in ['#player/nba/3945274/games', '#team/nba/13/roster']:
        a, b = rests[('no-preference', rt)], rests[('reduce', rt)]
        check([x > 0 for x in a] == [x > 0 for x in b] == [False, True], '%s %s: a short drag rests open and a long one compact, the same with reduced motion (%s, %s)' % (t, rt, a, b))
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 384, 'height': 832}, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []; page = new_page(ctx, log)
        # M2, M3
        page.goto(BASE + '#foryou'); settle(page); page.wait_for_timeout(800)
        fy = page.evaluate("""(() => { const s = document.querySelector('main > section:not([hidden])') || document;
          const marks = [...s.querySelectorAll('.fd-ft-m')].filter((m) => m.querySelector('.logo')).map((m) => { const c = getComputedStyle(m); return [c.backgroundColor, c.boxShadow]; });
          const faces = [...s.querySelectorAll('.fd-lc-av .av')].map((e) => getComputedStyle(e).backgroundColor);
          const lg = [...s.querySelectorAll('.fd-ft-m .logo')].map((e) => Math.round(e.getBoundingClientRect().width)); return { marks, faces, lg }; })()""")
        check(fy['marks'] and all(b == 'rgba(0, 0, 0, 0)' and s == 'none' for b, s in fy['marks']) and min(fy['lg']) >= 48, '%s %s For you Following: team marks with no disc or ring, 48 px (%s)' % (t, theme, fy['marks'][:2] + fy['lg'][:2]))
        check(fy['faces'] and all(f == 'rgb(255, 255, 255)' for f in fy['faces']), '%s %s lineup card faces on the white disc (%s)' % (t, theme, sorted(set(fy['faces']))))
        # m5
        lift = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--logo-lift')")
        check('255 255 255' not in lift and '255, 255, 255' not in lift, '%s %s the logo lift is a soft shadow, no white outline (%s)' % (t, theme, lift.strip()))
        # M4
        page.goto(BASE + '#team/nba/13/games'); settle(page); page.wait_for_timeout(900)
        tg = page.evaluate("""(() => { const s = document.querySelector('[data-child]:not([hidden])'); const bar = s.querySelector('.sch-bar').getBoundingClientRect(); const h = s.querySelector('[data-eh]');
          const pin = h.querySelector(':scope > .eh-bar').offsetHeight + h.querySelector(':scope > .sh-tabs').offsetHeight;
          return { pin, bar: [bar.top, bar.bottom], heads: [...s.querySelectorAll('.sch-l .sr-h')].map((e) => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; }), y: scrollY }; })()""")
        under = [h for h in tg['heads'] if h[0] < tg['bar'][1] - 0.5 and h[1] > tg['pin'] + 0.5]
        check(tg['heads'] and not under, '%s %s team Games opens with no competition head under the pinned bar (%s)' % (t, theme, tg))
        # m7
        page.goto(BASE + '#watch'); settle(page); page.wait_for_timeout(1200)
        meta = page.evaluate("[...document.querySelectorAll('.wv-meta, .sv-when')].map((e) => e.textContent)")
        check(meta and not any('Tomorrow' in m for m in meta), '%s %s Watch dates no clip Tomorrow (%s)' % (t, theme, meta[:3]))
        errors_clear(log, '%s %s screens' % (t, theme))
        ctx.close()
    # M5: the widest live clocks fit at both sizes
    for w, hh in [(384, 832), (412, 915)]:
        ctx = browser.new_context(viewport={'width': w, 'height': hh}, is_mobile=True, has_touch=True)
        log = []; page = new_page(ctx, log)
        page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(800)
        cut = page.evaluate("""(() => { const st = document.querySelector('[data-tab=today] .gr-st.is-live'); if (!st) return null; const d = st.querySelector('.live-dot'); const keep = st.innerHTML; const out = [];
          for (const s of ['10:28 Q4', '12:00 Q1', '19:59 2H', '4:59 OT2', 'OT2 33.9', 'End OT2']) { st.innerHTML = (d ? d.outerHTML : '') + s; if (st.scrollWidth > st.clientWidth + 0.5) out.push(s); }
          st.innerHTML = keep; return out; })()""")
        check(cut == [], '%s %d: the widest live clocks fit the time column whole (cut: %s)' % (t, w, cut))
        ctx.close()
    # pure helpers in the page: m2, m3, m7, m8
    ctx = browser.new_context(viewport={'width': 384, 'height': 832})
    log = []; page = new_page(ctx, log)
    page.goto(BASE + '#today'); settle(page)
    u = page.evaluate("""(async () => { const ppl = await import('./ui/components/people.js'), pl = await import('./screens/player.js'), wa = await import('./models/watch.js');
      const s = (w, l) => ({ label: 'This season', text: w + '-' + l, wins: w, losses: l });
      const now = Date.parse('2026-12-05T22:00:00-06:00');
      return { co: [ppl.seasonText(s(18, 5), '17-5'), ppl.seasonText(s(10, 5), '17-5'), ppl.seasonText(s(17, 5), '17-5'), ppl.seasonText(Object.assign(s(30, 20), { label: 'Last season' }), '17-5')],
        sc: [pl.sideScores({ resultText: null, isHome: true, homeScore: 145, awayScore: 151 }, { hi: 151, lo: 145 }), pl.sideScores({ resultText: 'W 151-145', won: true }, { hi: 151, lo: 145 }), pl.sideScores({ resultText: null, homeScore: null, awayScore: null }, { hi: 151, lo: 145 })],
        fa: [ppl.sideWord('Signed'), ppl.sideWord('Roster change')],
        pub: [wa.pubDay({ ms: now + 2 * 36e5, day: 'Tomorrow' }, '2026-12-05', now), wa.pubDay({ ms: now - 36e5, day: 'Today' }, '2026-12-05', now)],
        logo: RV._util.teamModel(HW.LEAGUES.nba, { id: '1', name: 'Atlanta Hawks' }, null).logo }; })()""")
    check(u['co'] == ['17-5', '10-5', '17-5', '30-20'], '%s m2: the coach card follows the header record when one or two games apart, else keeps its own (%s)' % (t, u['co']))
    check(u['sc'] == [[145, 151, False], [151, 145, True], [None, None, None]], '%s m3: a log score with no W or L takes each side from home and away, never guessed (%s)' % (t, u['sc']))
    check(u['fa'] == ['FA', 'Unknown'], '%s m9: an unknown side reads FA for a signing, else Unknown (%s)' % (t, u['fa']))
    check(u['pub'] == ['Today', 'Today'], '%s m7: a clip stamped ahead of the clock reads Today, never Tomorrow (%s)' % (t, u['pub']))
    check(u['logo'] and u['logo'].endswith('/nba/500/atl.png'), '%s m8: a pro team sent by id alone has its logo (%s)' % (t, u['logo']))
    errors_clear(log, t + ' helpers')
    # audit 2: search, Back, Leagues, the day pill, tokens, a game not found
    log = []; page = new_page(ctx, log)
    def ask(q):
        page.goto(BASE + '#search'); settle(page); page.wait_for_timeout(300)
        page.locator(V + '.ss-in').type(q, delay=20); page.wait_for_timeout(3500)
        return page.evaluate("""(() => { const b = document.querySelector('[data-child]:not([hidden]) .ss-body') || document.body; const p = b.querySelector('[data-pair]');
          return { dym: [...b.querySelectorAll('h3')].filter((h) => /did you mean/i.test(h.textContent)).length, pair: p ? [...p.querySelectorAll('.spx-c')].map((c) => c.innerText) : null,
            names: [...b.querySelectorAll('[data-group=local] .sr-name, [data-group=local] .lr-title')].map((e) => e.textContent.trim()), ans: (b.querySelector('[data-answer]') || {}).innerText || '' }; })()""")
    for q in ['stefen cury', 'zzqx', 'jamse']:
        r = ask(q); check(r['dym'] <= 1, '%s search "%s": at most one Did you mean heading (%d)' % (t, q, r['dym']))
    r = ask('ucon'); check(r['pair'] and 'No. 1' in r['pair'][1] and 'No. 15 Coaches' in r['pair'][0], '%s "ucon": the women carry their AP rank from the game rows, the men the named Coaches rank (%s)' % (t, r['pair']))
    r = ask('steph'); check(r['names'][:1] == ['Stephen Curry'], '%s "steph" gives Stephen Curry first under ?fx=1 (%s)' % (t, r['names'][:3]))
    r = ask('who will win lakers hawks'); check('77%' in r['ans'] and 'neutral floor' not in r['ans'], '%s "who will win lakers hawks" answers with the live game, its own chance (%s)' % (t, r['ans'][:120]))
    pos = {}
    for rt in ['#game/nba/401909952', '#team/nba/13', '#player/nba/3945274', '#search', '#compare/nba/3945274/4278073', '#compare-teams/nba/13/1', '#settings']:
        page.goto(BASE + rt); settle(page); page.wait_for_timeout(400)
        pos[rt] = page.evaluate("""(() => { const s = document.querySelector('[data-child]:not([hidden])'); const b = [...s.querySelectorAll('.nav-back, .pcx-back')].find((e) => e.getClientRects().length);
          const r = b.getBoundingClientRect(), g = b.querySelector('svg').getBoundingClientRect(); return [r.left, r.top, g.width].map(Math.round); })()""")
    check(len(set(map(tuple, pos.values()))) == 1, '%s Back is one size and place on every page (%s)' % (t, pos))
    page.goto(BASE + '#leagues'); settle(page); page.wait_for_timeout(500)
    xs = page.evaluate("[...document.querySelectorAll('main > section:not([hidden]) .lgl-r')].map((a) => Math.round(a.querySelector('.lgl-mk').nextElementSibling.getBoundingClientRect().left))")
    check(len(set(xs)) == 1, '%s Leagues: every row title lines up, Unrivaled included (%s)' % (t, xs))
    page.goto(BASE + '#today'); settle(page); page.wait_for_timeout(400)
    day = page.evaluate("(() => { const e = document.querySelector('[data-tab=today] .dsw-t'); return e.textContent.trim() + getComputedStyle(e, '::after').content.replace(/^\"|\"$/g, ''); })()")
    check(re.match(r'^Today, [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}$', day) is not None, '%s the day pill reads Today with the date (%s)' % (t, day))
    toks = open(os.path.join(ROOT, 'app/ui/tokens.css')).read()
    check(not re.search(r'--ls-(ul-w|ul-h|ul-r|off|g):', toks), '%s the round 11 strip tokens are gone' % t)
    page.goto(BASE + '#game/nba/401910205'); settle(page); page.wait_for_timeout(600)
    nf = page.evaluate("[document.body.innerText.includes('could not be found'), document.querySelectorAll('[data-child]:not([hidden]) .mh-row--sk').length]")
    check(nf == [True, 0], '%s a game not found shows the message and no header skeleton (%s)' % (t, nf))
    errors_clear(log, t + ' audit 2')
    ctx.close()


def main():
    srv = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        if os.environ.get('RV_ONLY'):
            name, _, motion = os.environ['RV_ONLY'].partition(':')   # RV_ONLY=flows:reduce runs one function with that motion
            globals()[name](b, motion) if motion else globals()[name](b)
            b.close(); srv.shutdown(); print('FAILED %d' % len(fails) if fails else 'all passed'); sys.exit(1 if fails else 0)
        for motion in ['no-preference', 'reduce']:
            deep_links(b, motion)
            flows(b, motion)
            stats_search_settings(b, motion)
            stats_fixes(b, motion)


            profiles(b, motion)

            news_watch(b, motion)

            games_screens(b, motion)

            feeds_fixes(b, motion)

        stats_round2(b)

        profiles_r2(b)
        bottom_bar(b)
        bar_ownership(b)
        game_page(b)
        overlays_back(b)
        back_keeps_place(b)
        busy_night(b)
        contrast(b)
        safe_area(b)
        small_text(b)
        unrivaled_header(b)
        game_minors(b)
        tap_targets(b)

        r2_feeds(b)
        hide_scores(b)
        off_season(b)
        last5_fit(b)
        player_ranks_news(b)
        r3_data(b)
        r4_game(b)
        r4_player(b)
        r4_following(b)
        r4_swipe(b)
        r4_shell_games(b)
        r5_d(b)
        r5_c(b)
        r5_speed(b)
        r5_news(b)
        r5_games(b)
        r5_following_tabs(b)
        r5_schedule(b)
        r5_live_lineup(b)
        r5_standings(b)
        r5_plays(b)
        r5_player_team(b)
        r5_compare(b)
        r5_league(b)
        r5_bracket(b)
        r5_game_extras(b)
        r5_v(b)
        r5_shotmap(b)
        r6_leagues_switch(b)
        r5_x(b)
        r6_game(b)
        r6_foryou(b)
        r6_following(b)
        r7_rows(b)
        r10_system(b)
        r10_rows(b)
        r10_headers(b)
        r10_controls(b)
        r10_fixes(b)
        r11_q(b)
        r11_m(b)
        r11_i(b)
        r11_p(b)
        r11_w(b)
        r12_w(b)
        r11_n(b)
        r11_f(b)
        r12_r(b)
        r12_s(b)
        r12_h(b)
        r12_q(b)
        r12_g(b)
        r12_x(b)
        b.close()
    srv.shutdown()
    print('FAILED %d' % len(fails) if fails else 'all passed')
    sys.exit(1 if fails else 0)


main()
