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
import base64, functools, http.server, os, sys, tempfile, threading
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
    ('#news', 'news', 'news', True),
    ('#news/injuries', 'news', 'news', True),
    ('#article/nba/12345', 'article', 'news', False),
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
    ('#recruit/girls/2028/sydney-douglas', 'recruit', 'today', False),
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
            return route.fulfill(status=200, content_type='image/png', body=PNG)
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
        page.click('[data-child] .back')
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
    page.click('[data-child] .back')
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


TEXT_RULES = """(() => {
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


def games_screens(browser, motion):
    tag = '[%s games]' % motion
    for theme in ['light', 'dark']:
        ctx = browser.new_context(viewport={'width': 390, 'height': 800}, reduced_motion=motion)
        ctx.add_init_script("localStorage.setItem('hw:v5:theme', JSON.stringify(%r))" % theme)
        log = []
        page = new_page(ctx, log)
        page.goto(BASE + '#today')
        settle(page)
        page.wait_for_selector('[data-tab=today] .mr[data-game]')
        t = '%s [%s]' % (tag, theme)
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


def main():
    srv = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for motion in ['no-preference', 'reduce']:
            deep_links(b, motion)
            flows(b, motion)
            games_screens(b, motion)
        b.close()
    srv.shutdown()
    print('FAILED %d' % len(fails) if fails else 'all passed')
    sys.exit(1 if fails else 0)


main()
