# v516: college "Margin" is points a game, not the season's total.
# The stand-in college standings are shaped as ESPN sends them: no per-game differential, only pointDifferential as a
# season total (Duke 82.8 for and 63.7 against over nine games: +172). Checked: Duke's team page (the Margin row and the
# NET tile), the Search comparison "Duke vs UNC" (margin and the prediction built on it), the same with the averages
# missing from the feed (total divided by games), and that the NBA's figure is untouched.
# Run from tests/ui: python3 p516_margin.py
from p516_lib import *
E = []; C = Check()
TXT = "document.querySelector('#main').innerText.replace(/\\s+/g, ' ')"
ROW = "async (a) => { HW.cache.clear(); const r = (await HW.standings(HW.LEAGUES[a[0]])).byId[a[1]]; return [r.diff, r.ppg, r.opp, r.w, r.l]; }"
with sync_playwright() as p:
    b = launch(p)
    for legacy in (False, True):
        tag = 'legacy' if legacy else '2027'
        reset(); ctx = context(b, legacy=legacy); pg = page(ctx, E)
        pg.goto(BASE + '#team/ncaam/150'); pg.wait_for_timeout(3800); t = pg.evaluate(TXT)
        C.ok('Margin +19.1' in t and '172' not in t, f'[{tag}] Duke team page: Margin +19.1, no +172.0', re.findall(r'Margin \S+', t))
        C.ok('Points a game 82.8' in t and 'Allowed a game 63.7' in t, f'[{tag}] beside 82.8 scored and 63.7 allowed', t[200:420])
        pg.goto(BASE + '#team/nba/25'); pg.wait_for_timeout(3500); t = pg.evaluate(TXT)
        C.ok('Margin +1.9' in t, f'[{tag}] NBA team page unchanged: Margin +1.9', re.findall(r'Margin \S+', t))
        pg.goto(BASE + '#search'); pg.wait_for_timeout(1500); pg.fill('#xq', 'Duke vs UNC'); pg.wait_for_timeout(3500)
        t = pg.evaluate("document.querySelector('#xres').innerText.replace(/\\s+/g, ' ')")
        C.ok('+19.1 Margin +10.5' in t and '172' not in t, f'[{tag}] Search "Duke vs UNC": margins +19.1 and +10.5', t[:200])
        m = re.search(r'DUKE (\d+)%.*?UNC (\d+)%', t)
        C.ok(m and 55 <= int(m.group(1)) <= 90 and int(m.group(1)) + int(m.group(2)) == 100, f'[{tag}] and the prediction is no longer 100 to 0', m and m.groups())
        ctx.close()
    # the figures standings() hands every screen
    reset(); ctx = context(b); pg = page(ctx, E); pg.goto(BASE + '#home'); pg.wait_for_timeout(2500)
    r = pg.evaluate(ROW, ['ncaam', '150']); C.ok(r[0] == 19.1, 'standings(): Duke diff is 19.1', r)
    r = pg.evaluate(ROW, ['ncaam', '153']); C.ok(r[0] == 10.5, 'standings(): UNC diff is 10.5', r)
    r = pg.evaluate(ROW, ['nba', '25']); C.ok(r[0] == 1.9, 'standings(): the NBA differential is passed through as sent (1.9)', r)
    W['noavg'] = True      # a row with the season total and nothing else: total divided by games played
    r = pg.evaluate(ROW, ['ncaam', '150']); C.ok(r[0] == 19.1 and r[1] is None, 'standings(): with no averages in the feed, +172 over nine games is still 19.1', r)
    W['stand']['ncaam']['150'] = [1, 0]; r = pg.evaluate(ROW, ['ncaam', '150']); C.ok(r[0] == 19.0, 'standings(): one game played, total 19 is 19.0 a game', r)
    ctx.close(); b.close()
C.done(E)
