# v516: pull to refresh forgets everything, coming back to the app refreshes, and Home's feed can no longer hold a record all day.
# 1. HW.flushAll (what pull to refresh calls) empties every store the data audit listed: the request cache, Home's and
#    You's feed sources, the forecast context, the league player list and its copy in localStorage, the data-file memo,
#    the rating memo and the "read it lately" gates. Seen from outside: each is asked for or built again.
# 2. Back after more than a minute away: the screen in view asks for the standings again and repaints; after a few
#    seconds away it does not.
# 3. The feed source's lease runs from when it loaded, so repainting Home cannot renew it: past ten minutes its
#    standings are read again.
# Time away is made by moving the page's clock forward, not by waiting.
# Run from tests/ui: python3 p516_fresh.py
from p516_lib import *
E = []; C = Check()
TXT = "document.querySelector('#main').innerText.replace(/\\s+/g, ' ')"
CLOCK = "(() => { const real = Date.now.bind(Date); let skew = 0; Date.now = () => real() + skew; window.__ahead = ms => { skew += ms; }; let hid = false; Object.defineProperty(document, 'hidden', { get: () => hid }); window.__hide = h => { hid = h; document.dispatchEvent(new Event('visibilitychange')); }; window.__hideQuiet = h => { hid = h; }; })()"
def away(pg, ms, wait=3000):
    pg.evaluate("window.__hide(true)"); pg.evaluate("window.__ahead(%d)" % ms); pg.evaluate("window.__hide(false)"); pg.wait_for_timeout(wait)
with sync_playwright() as p:
    b = launch(p)
    # ---- 1. flushAll ----
    reset(); ctx = context(b); pg = page(ctx, E); local = collections.Counter()
    pg.on('request', lambda q: local.update([re.sub(r'\?.*', '', q.url.split('/rivl/')[-1])]) if '/rivl/data/' in q.url else None)
    pg.goto(BASE + '#home'); pg.wait_for_timeout(4000)
    pg.evaluate("""async () => { const L = HW.LEAGUES.nba; window.__a = { ctx: await HW.forecastCtx(L, HW.todayCT()), lp: await HW.leaguePlayers(L), rt: await HW.rating.league(L), src: HW.v5.feedSrc.nba };
      await HW.hub.file('leaders.json'); HW.cache.set('p516:sentinel', { t: Date.now(), v: 1 }); }""")
    same = pg.evaluate("async () => { const L = HW.LEAGUES.nba, a = window.__a; return [a.ctx === await HW.forecastCtx(L, HW.todayCT()), a.lp === await HW.leaguePlayers(L), a.rt !== null && a.rt === await HW.rating.league(L), a.src === HW.v5.x27.feedSource('nba'), !!localStorage.getItem('hw:v5:lp:nba')]; }")
    C.ok(same == [True, True, True, True, True], 'before: the forecast context, player list, rating memo and feed source are all remembered, and the player list is in localStorage', same)
    h = dict(W['hits']); l0 = dict(local)
    pg.evaluate("HW.v5.refreshAll().then(() => HW.hub.file('leaders.json'))"); pg.wait_for_timeout(4500)
    C.ok(pg.evaluate("HW.cache.has('p516:sentinel')") is False, 'pull to refresh: the request cache is emptied')
    same = pg.evaluate("async () => { const L = HW.LEAGUES.nba, a = window.__a; return [a.ctx === await HW.forecastCtx(L, HW.todayCT()), a.lp === await HW.leaguePlayers(L), a.rt === await HW.rating.league(L), a.src === HW.v5.feedSrc.nba]; }")
    C.ok(same == [False, False, False, False], 'pull to refresh: forecast context, player list, rating memo and feed source are all new', same)
    d = {k: W['hits'][k] - h.get(k, 0) for k in ('standings:nba', 'standings:ncaam', 'team/schedule:nba:25', 'team/schedule:ncaam:150', 'scoreboard:nba')}
    C.ok(all(v >= 1 for v in d.values()), 'pull to refresh on Home: standings (both followed leagues), both team schedules and the scoreboard are asked for again', d)
    dl = {k: local[k] - l0.get(k, 0) for k in ('data/stories.json', 'data/feed.json', 'data/night.json', 'data/leaders.json')}
    C.ok(all(v >= 1 for v in dl.values()), 'pull to refresh: the data files behind the gates and the memo are fetched again', dl)
    ctx.close()

    # ---- 2. coming back ----
    for legacy in (False, True):
        tag = 'legacy' if legacy else '2027'
        reset(); W['games']['nba'][0].update(state='pre'); ctx = context(b, legacy=legacy); ctx.add_init_script(CLOCK); pg = page(ctx, E)
        pg.goto(BASE + '#team/nba/25'); pg.wait_for_timeout(3500); pg.evaluate("window.__mark = 1")
        h0 = W['hits']['standings:nba']; away(pg, 10000)
        C.ok(W['hits']['standings:nba'] == h0, f'[{tag}] back after 10 s: no standings request', W['hits']['standings:nba'] - h0)
        W['stand']['nba']['25'] = [5, 1]; W['games']['nba'][0].update(rh='5-1')      # the feeds moved while the app was away (no final seen by the app)
        s0 = W['hits']['scoreboard:nba']; away(pg, 61000)
        t = pg.evaluate(TXT)[:110]
        C.ok(W['hits']['standings:nba'] == h0 + 1 and W['hits']['scoreboard:nba'] > s0, f'[{tag}] back after 61 s: polled at once, and the standings asked for again', (W['hits']['standings:nba'] - h0, W['hits']['scoreboard:nba'] - s0))
        C.ok(has_rec(t, '5-1') and not has_rec(t, '5-0') and pg.evaluate("window.__mark") == 1, f'[{tag}] and the team page shows the new record without a reload', t)
        # the standings screen, restored from the back-forward cache (pageshow, no visibility event)
        pg.evaluate("location.hash = '#standings'"); pg.wait_for_timeout(2500); W['stand']['nba']['25'] = [5, 2]; h1 = W['hits']['standings:nba']
        pg.evaluate("window.__hide(true)"); pg.evaluate("window.__ahead(61000)"); pg.evaluate("window.__hideQuiet(false); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))"); pg.wait_for_timeout(3000)
        t = pg.evaluate(TXT)
        C.ok(W['hits']['standings:nba'] == h1 + 1 and re.search(r'Thunder\D{0,4}5-2', t), f'[{tag}] Standings restored from the back-forward cache after 61 s: re-read and repainted', (W['hits']['standings:nba'] - h1, t[:80]))
        if not legacy:
            pg.evaluate("location.hash = '#settings'"); pg.wait_for_timeout(2500); W['stand']['nba']['25'] = [5, 3]; away(pg, 61000, 3500)
            t = pg.evaluate("[...document.querySelectorAll('#main .tc27')].map(e => e.innerText.replace(/\\s+/g, ' ')).join(' | ')")
            C.ok(has_rec(t, '5-3'), '[2027] You, back after 61 s: the tile has the new record', t)
        ctx.close()

    # ---- 3. the lease: an open Home keeps repainting, and its standings are still read again after ten minutes ----
    reset(); W['games']['nba'][0].update(state='pre'); ctx = context(b); ctx.add_init_script(CLOCK); pg = page(ctx, E)
    pg.goto(BASE + '#home'); pg.wait_for_timeout(4000)
    rec = "(HW.v5.feedSrc.nba.out.myTeams.find(t => t.id === '25') || {}).rec"
    C.ok(pg.evaluate(rec) == '5-0', 'lease: Home starts with the Thunder at 5-0', pg.evaluate(rec))
    W['stand']['nba']['25'] = [5, 1]; W['games']['nba'][0].update(rh='5-1'); src = pg.evaluate("window.__s = HW.v5.feedSrc.nba, 1")
    for i in range(4):      # four minutes of polls and repaints: inside the lease, so no new standings read
        pg.evaluate("window.__ahead(55000)"); pg.evaluate("HW.v5.refresh && HW.v5.refresh()"); pg.wait_for_timeout(500)
    C.ok(pg.evaluate(rec) == '5-0', 'lease: four minutes of repaints later the source is still inside its lease (5-0)', pg.evaluate(rec))
    for i in range(8):      # past ten minutes since it LOADED, repainting all the while
        pg.evaluate("window.__ahead(55000)"); pg.evaluate("HW.v5.refresh && HW.v5.refresh()"); pg.wait_for_timeout(500)
    pg.wait_for_timeout(1500)
    C.ok(pg.evaluate(rec) == '5-1', 'lease: past ten minutes, repaints did not renew it: the standings were read again (5-1)', pg.evaluate(rec))
    C.ok(pg.evaluate("window.__s === HW.v5.feedSrc.nba"), 'lease: the source reloaded in place (the screen holding it keeps a live one)')
    ctx.close(); b.close()
C.done(E)
