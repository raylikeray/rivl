# v516: a team's record moves the moment its game ends.
# The stand-in scoreboard flips a game from live to final between two polls while the stand-in standings keep the old
# record. Checked without a reload: the team page, Standings, You's team tiles, the record Home's feed holds, and a
# Search record answer. Then the standings catch up and the game must not be counted twice. Also: a final that happened
# while the app was closed, the re-check half a minute after a final, and the rules that stop a double count.
# Run from tests/ui: python3 p516_final.py   (add "quick" to skip the 32 s re-check wait)
import sys
from p516_lib import *
E = []; C = Check(); QUICK = 'quick' in sys.argv
TXT = "document.querySelector('#main').innerText.replace(/\\s+/g, ' ')"
go = lambda pg, h, ms=2600: (pg.evaluate("location.hash = '%s'" % h), pg.wait_for_timeout(ms))
REC = """async (a) => { const [lk, id, drop] = a; if (drop) HW.cache.clear(); const st = await HW.standings(HW.LEAGUES[lk]); const r = st.byId[id]; return r.w + '-' + r.l + (r.prov ? '*' : ''); }"""
def pull(pg):
    # a real pull down from the top of the page, with the finger
    pg.evaluate("window.scrollTo(0, 0)"); cdp = pg.context.new_cdp_session(pg)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 195, 'y': 260}]})
    for i in range(1, 11): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 195, 'y': 260 + i * 16}]}); pg.wait_for_timeout(16)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); pg.wait_for_timeout(3000)

with sync_playwright() as p:
    b = launch(p)

    # ---- 1. NBA, both designs: live to final between two polls, the standings feed still on the old record ----
    for legacy in (False, True):
        tag = 'legacy' if legacy else '2027'
        reset(); ctx = context(b, legacy=legacy); pg = page(ctx, E)
        pg.goto(BASE + '#team/nba/25'); pg.wait_for_timeout(3500)
        t = pg.evaluate(TXT); C.ok(has_rec(t, '5-0') and not has_rec(t, '6-0'), f'[{tag}] team page starts at 5-0', t[:120])
        pg.evaluate("window.__mark = 1"); h0 = W['hits']['standings:nba']
        g = W['games']['nba'][0]; g.update(state='post', hs=103, as_=99)      # final; the scoreboard still prints 5-0 and 3-2
        poll(pg, 2500)
        t = pg.evaluate(TXT)
        C.ok(has_rec(t, '6-0') and not has_rec(t, '5-0'), f'[{tag}] team page shows 6-0 after the final, no reload', t[:160])
        C.ok('W3' in t[:200], f'[{tag}] the streak moved with it (W2 to W3)', t[:200])
        C.ok(W['stand']['nba']['25'] == [5, 0] and pg.evaluate("window.__mark") == 1, f'[{tag}] the standings feed still said 5-0 and the page was not reloaded')
        C.ok(W['hits']['standings:nba'] - h0 <= 1, f'[{tag}] at most one standings request for the final', W['hits']['standings:nba'] - h0)
        go(pg, '#standings'); t = pg.evaluate(TXT)
        C.ok(re.search(r'Thunder\D{0,4}6-0', t) and re.search(r'Nuggets\D{0,4}3-3', t), f'[{tag}] Standings: Thunder 6-0, Nuggets 3-3 (the loser too)', t[:140])
        if not legacy:
            go(pg, '#settings'); t = pg.evaluate("[...document.querySelectorAll('#main .tc27')].map(e => e.innerText.replace(/\\s+/g, ' ')).join(' | ')")
            C.ok(has_rec(t, '6-0') and not has_rec(t, '5-0'), '[2027] You: the Thunder tile says 6-0', t)
        go(pg, '#home'); r = pg.evaluate("(HW.v5.feedSrc.nba.out.myTeams.find(t => t.id === '25') || {}).rec")
        C.ok(r == '6-0', f'[{tag}] Home: the record its feed holds for the Thunder is 6-0', r)
        go(pg, '#search', 1500); pg.fill('#xq', 'thunder record'); pg.wait_for_timeout(3000); t = pg.evaluate("document.querySelector('#xres').innerText.replace(/\\s+/g, ' ')")
        C.ok('are 6-0' in t and not has_rec(t, '5-0'), f'[{tag}] Search "thunder record" answers 6-0', t[:120])
        C.ok(pg.evaluate("window.__mark") == 1, f'[{tag}] still the same page load after all of that')
        # the standings feed catches up: the game must not be added a second time
        W['stand']['nba'].update({'25': [6, 0], '7': [3, 3]}); g.update(rh='6-0', ra='3-3')
        go(pg, '#standings'); h1 = W['hits']['standings:nba']; pull(pg)
        C.ok(W['hits']['standings:nba'] == h1 + 1, f'[{tag}] pull to refresh asks for the standings again', W['hits']['standings:nba'] - h1)
        t = pg.evaluate(TXT)
        C.ok(re.search(r'Thunder\D{0,4}6-0', t) and re.search(r'Nuggets\D{0,4}3-3', t) and not has_rec(t, '7-0') and not has_rec(t, '3-4'), f'[{tag}] caught up: still 6-0 and 3-3, not counted twice', t[:140])
        C.ok(pg.evaluate(REC, ['nba', '25', False]) == '6-0', f'[{tag}] and the row is the feed\'s own again (not marked provisional)', pg.evaluate(REC, ['nba', '25', False]))
        go(pg, '#team/nba/25', 3000); t = pg.evaluate(TXT); C.ok(has_rec(t, '6-0') and not has_rec(t, '7-0'), f'[{tag}] team page after the catch-up: 6-0', t[:120])
        ctx.close()

    # ---- 2. college, staying on one screen: Duke (home) loses to UConn ----
    reset(); ctx = context(b, extra="localStorage.setItem('hw:v5:lk','\"ncaam\"');"); pg = page(ctx, E)
    pg.goto(BASE + '#standings'); pg.wait_for_timeout(3500)
    pg.tap('#main .stcf[data-tab="Atlantic"]'); pg.wait_for_timeout(1200)      # college standings open on the list of conferences; this is the ACC's table
    t = pg.evaluate(TXT); C.ok(re.search(r'Duke\D{0,4}9-0', t) is not None, '[college] the ACC table starts with Duke 9-0', t[:160])
    pg.evaluate("window.__mark = 1"); hc = W['hits']['standings:ncaam']
    g = W['games']['ncaam'][0]; g.update(state='post', hs=70, as_=75); poll(pg, 2500)
    t = pg.evaluate(TXT)
    C.ok(re.search(r'Duke\D{0,4}9-1', t) and not has_rec(t, '9-0') and pg.evaluate("window.__mark") == 1, '[college] the ACC table repaints in place: Duke 9-1', t[:200])
    C.ok(pg.evaluate(REC, ['ncaam', '41', False]) == '9-1*', '[college] and UConn, the away winner, is 9-1', pg.evaluate(REC, ['ncaam', '41', False]))
    C.ok(W['hits']['standings:ncaam'] == hc, '[college] no new standings request for it: the several-megabyte college answer in hand is under five minutes old', W['hits']['standings:ncaam'] - hc)
    go(pg, '#team/ncaam/150', 3200); t = pg.evaluate(TXT)[:110]; C.ok(has_rec(t, '9-1') and not has_rec(t, '9-0'), '[college] Duke team page: the record at the top is 9-1', t)
    ctx.close()

    # ---- 2a. the re-check: the standings feed catches up, and 30 s after the final the app asks once, sees it agrees, and stops ----
    if not QUICK:
        reset(); ctx = context(b); pg = page(ctx, E)
        pg.goto(BASE + '#standings'); pg.wait_for_timeout(3500)
        W['games']['nba'][0].update(state='post', hs=103, as_=99); poll(pg, 2500)
        t = pg.evaluate(TXT); C.ok(re.search(r'Thunder\D{0,4}6-0', t) is not None, '[re-check] Standings left open: Thunder 6-0 in place', t[:120])
        W['stand']['nba'].update({'25': [6, 0], '7': [3, 3]}); h1 = W['hits']['standings:nba']
        pg.wait_for_timeout(32000)
        C.ok(W['hits']['standings:nba'] == h1 + 1, '[re-check] one standings request 30 s after the final', W['hits']['standings:nba'] - h1)
        C.ok(pg.evaluate("HW.finals.prov.nba") == 0, '[re-check] the feed agreed, nothing is provisional any more', pg.evaluate("HW.finals.prov.nba"))
        t = pg.evaluate(TXT); C.ok(re.search(r'Thunder\D{0,4}6-0', t) and not has_rec(t, '7-0'), '[re-check] still 6-0 after the catch-up', t[:120])
        pg.wait_for_timeout(8000); C.ok(W['hits']['standings:nba'] == h1 + 1, '[re-check] and no further standings requests', W['hits']['standings:nba'] - h1)
        ctx.close()

    # ---- 2b. You, left open while the game ends ----
    reset(); ctx = context(b); pg = page(ctx, E)
    pg.goto(BASE + '#settings'); pg.wait_for_timeout(3500)
    tiles = "[...document.querySelectorAll('#main .tc27')].map(e => e.innerText.replace(/\\s+/g, ' ')).join(' | ')"
    t = pg.evaluate(tiles); C.ok(has_rec(t, '9-0') and has_rec(t, '5-0'), '[You] tiles start at Thunder 5-0, Duke 9-0', t)
    W['games']['ncaam'][0].update(state='post', hs=70, as_=75); W['games']['nba'][0].update(state='post', hs=103, as_=99); poll(pg, 3000)
    t = pg.evaluate(tiles); C.ok(has_rec(t, '9-1') and has_rec(t, '6-0') and not has_rec(t, '9-0') and not has_rec(t, '5-0'), '[You] tiles move in place: Thunder 6-0, Duke 9-1', t)
    ctx.close()

    # ---- 3. a final that happened while the app was closed ----
    # 3a: the app saw the game in play, was closed, and is opened after the final (scoreboard and standings both still print the old record)
    reset(); ctx = context(b); pg = page(ctx, E)
    pg.goto(BASE + '#home'); pg.wait_for_timeout(3000); pg.close()
    W['games']['nba'][0].update(state='post', hs=103, as_=99)
    pg = page(ctx, E); pg.goto(BASE + '#team/nba/25'); pg.wait_for_timeout(4500)
    t = pg.evaluate(TXT); C.ok(has_rec(t, '6-0') and not has_rec(t, '5-0'), '[closed] seen live, closed, opened after the final: 6-0', t[:140])
    ctx.close()
    # 3b: never seen before the final; the scoreboard prints the new record, the standings feed the old one
    reset(); W['games']['nba'][0].update(state='post', hs=103, as_=99, rh='6-0', ra='3-3'); ctx = context(b); pg = page(ctx, E)
    pg.goto(BASE + '#team/nba/25'); pg.wait_for_timeout(4500)
    t = pg.evaluate(TXT); C.ok(has_rec(t, '6-0') and not has_rec(t, '5-0'), '[closed] never seen live, scoreboard already at 6-0: 6-0', t[:140])
    go(pg, '#standings'); t = pg.evaluate(TXT); C.ok(re.search(r'Nuggets\D{0,4}3-3', t) is not None, '[closed] and the Nuggets 3-3', t[:140])
    ctx.close()
    # 3c: never seen before the final and no feed has moved: there is nothing to work a new record out from, so none is invented
    reset(); W['games']['nba'][0].update(state='post', hs=103, as_=99); ctx = context(b); pg = page(ctx, E)
    pg.goto(BASE + '#team/nba/25'); pg.wait_for_timeout(4500)
    t = pg.evaluate(TXT); C.ok(has_rec(t, '5-0') and not has_rec(t, '6-0'), '[closed] never seen live and no feed has the result: the record is left as sent (5-0)', t[:140])

    # ---- 4. the rules against a double count, asked of standings() directly ----
    NOW = int(datetime.datetime.now().timestamp() * 1000)   # review: a record worked out here is believed for half an hour after the final, so the stand-in finals are fresh ones
    day = TODAY; yday = (datetime.datetime.strptime(TODAY, '%Y-%m-%d') - datetime.timedelta(days=1)).strftime('%Y-%m-%d')
    def rec(ledger, stand, lk='nba', tid='25'):
        W['stand'][lk].update(stand)
        pg.evaluate("m => { HW.finals.m = m; HW.finals.dirty = true; }", ledger)
        return pg.evaluate(REC, [lk, tid, True])
    G = lambda **k: dict(dict(h='25', a='7', d=day + 'T23:00Z', f=1, hs=103, as_=99, t=NOW, c=0, n=0, x=0), **k)
    fix = lambda e: {('as' if k == 'as_' else k): v for k, v in e.items()}
    L1 = lambda **k: {day: {'nba': {'9001': fix(G(**k))}}}
    C.ok(rec(L1(ph='5-0', pa='3-2'), {'25': [5, 0]}) == '6-0*', 'rule: feed behind, pregame 5-0 plus a win: 6-0, marked provisional')
    C.ok(rec(L1(ph='5-0', pa='3-2'), {'25': [6, 0]}) == '6-0', 'rule: feed already has the game: left alone')
    C.ok(rec(L1(ph='5-0', pa='3-2', qh='6-0', qa='3-3'), {'25': [6, 0]}) == '6-0', 'rule: feed and scoreboard both have it: left alone')
    C.ok(rec(L1(ph='5-0', pa='3-2', qh='6-0', qa='3-3'), {'25': [5, 0]}) == '6-0*', 'rule: pregame plus result and the scoreboard agree: one game added, not two')
    C.ok(rec(L1(ph='5-0', pa='3-2'), {'25': [7, 0]}) == '7-0', 'rule: feed ahead of everything the ledger knows: the feed stands')
    C.ok(rec(L1(ph='5-0', pa='3-2'), {'25': [4, 0]}) == '6-0*', 'rule: feed two games behind: the pregame record plus the result')
    C.ok(rec(L1(ph='5-0', pa='3-2'), {'7': [3, 2]}, tid='7') == '3-3*', 'rule: the away side, a loss: 3-3')
    C.ok(rec(L1(ph='5-0', pa='3-2', x=1), {'25': [5, 0]}) == '5-0', 'rule: a game that does not count (preseason, playoffs) is not added')
    two = {yday: {'nba': {'8001': fix(G(a='4', d=yday + 'T23:00Z', ph='4-0', pa='1-3', hs=110, as_=100))}}, day: {'nba': {'9001': fix(G(ph='5-0', pa='3-2'))}}}
    C.ok(rec(two, {'25': [4, 0]}) == '6-0*', 'rule: two games on two days, feed behind both: 6-0')
    C.ok(rec(two, {'25': [5, 0]}) == '6-0*', 'rule: two games, feed has the first: 6-0')
    C.ok(rec(two, {'25': [6, 0]}) == '6-0', 'rule: two games, feed has both: 6-0, nothing added')
    two[day]['nba']['9001']['ph'] = '4-0'   # the second game's pregame record was itself a game behind
    C.ok(rec(two, {'25': [4, 0]}) == '6-0*', 'rule: two games, the second snapshot a game behind: still 6-0')
    C.ok(rec(two, {'25': [6, 0]}) == '6-0', 'rule: same, feed has both: 6-0')
    # the detector itself: a pro game outside the regular season is recorded but marked as not counting
    x = pg.evaluate("""() => { HW.finals.m = {}; const g = s => ({ lk: 'nba', id: '77', state: s, stype: 3, date: new Date().toISOString(), note: '', home: { id: '25', score: 100, rec: '5-0' }, away: { id: '7', score: 90, rec: '3-2' } });
      const a = HW.finals.see('nba', g('in')), b = HW.finals.see('nba', g('post')), c = HW.finals.see('nba', g('post')); return [a, b, c, HW.finals.find('nba', '77').x]; }""")
    C.ok(x == [False, True, False, 1], 'detector: a playoff game is announced once and marked as not counting', x)
    ctx.close(); b.close()
C.done(E)
