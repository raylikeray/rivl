# v516 review: the finals ledger and the record overlay, asked the awkward questions.
# Every case drives HW.finals.see() with scoreboard games as parseEvent would hand them over, then reads the record back
# through HW.standings() against a stand-in standings feed. Nothing reaches the network.
# Run from tests/ui: python3 p516_ledger.py
import sys
from p516_lib import *
E = []; C = Check()

# s(lk, id, state, o): one sighting of a game. o: h, a (team ids), hs, as, rh, ra (records printed), gh, ga (the record
# carries ESPN's "Game" mark), stype, note, off, conf, neutral, date
JS = r"""
window.T = {
  g(lk, id, state, o) { o = o || {}; const side = (tid, sc, rec, inc) => ({ id: String(tid), score: state === 'pre' ? null : sc, rec: rec || '', recIn: !!inc });
    return { lk, id: String(id), state, date: o.date || new Date().toISOString(), stype: o.stype == null ? 2 : o.stype, note: o.note || '', off: o.off || '', tbd: false,
      detail: o.detail || (state === 'post' ? 'Final' : ''), confGame: !!o.conf, neutral: !!o.neutral,
      home: side(o.h || '25', o.hs == null ? 100 : o.hs, o.rh, o.gh), away: side(o.a || '7', o.as == null ? 90 : o.as, o.ra, o.ga) }; },
  s(lk, id, state, o) { return HW.finals.see(lk, this.g(lk, id, state, o)); },
  wipe() { HW.finals.m = {}; HW.finals.dirty = true; HW.cache.clear(); },
  age(lk, id, min) { const e = HW.finals.find(lk, String(id)); e.t = Date.now() - min * 60000; },
  async rec(lk, id, f) { HW.cache.clear(); const st = await HW.standings(HW.LEAGUES[lk]); const r = st.byId[String(id)]; if (!r) return null; return f ? r[f] : r.w + '-' + r.l + (r.prov ? '*' : ''); }
};"""

with sync_playwright() as p:
    b = launch(p)
    reset(); W['games'] = {'nba': [], 'ncaam': []}          # no games on the stand-in scoreboard: the test is the only one talking to the ledger
    ctx = context(b); pg = page(ctx, E)
    cons = []; pg.on('console', lambda m: cons.append(m.text[:300]) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.goto(BASE + '#scores'); pg.wait_for_timeout(3000); pg.evaluate(JS)
    def run(steps, stand, lk='nba', tid='25', f=None):
        W['stand'][lk].update(stand)
        return pg.evaluate("async a => { const [steps, lk, tid, f] = a; T.wipe(); for (const s of steps) { if (s[0] === 'age') T.age(s[1], s[2], s[3]); else T.s(...s); } return T.rec(lk, tid, f); }", [steps, lk, tid, f])
    PRE = dict(rh='5-0', ra='3-2'); N = {'25': [5, 0], '7': [3, 2]}

    # ---- wins and losses, home and away ----
    live = [['nba', 1, 'pre', PRE], ['nba', 1, 'in', PRE], ['nba', 1, 'post', dict(PRE, hs=103, **{'as': 99})]]
    C.ok(run(live, N) == '6-0*', 'home win: 5-0 to 6-0')
    C.ok(run(live, N, tid='7') == '3-3*', 'away loss: 3-2 to 3-3')
    lose = [['nba', 1, 'pre', PRE], ['nba', 1, 'post', dict(PRE, hs=90, **{'as': 99})]]
    C.ok(run(lose, N) == '5-1*', 'home loss: 5-0 to 5-1')
    C.ok(run(lose, N, tid='7') == '4-2*', 'away win: 3-2 to 4-2')
    C.ok(run(live, N, f='strk') == 'W3' and run(lose, N, f='strk') == 'L1', 'streak: W2 to W3 on a win, to L1 on a loss')
    C.ok(run(live, N, f='home') == '6-0' and run(live, N, tid='7', f='road') == '0-3', 'home and road splits move by the one game', [run(live, N, f='home'), run(live, N, tid='7', f='road')])
    neu = [['nba', 1, 'pre', dict(PRE, neutral=1)], ['nba', 1, 'post', dict(PRE, neutral=1, hs=103, **{'as': 99})]]
    C.ok(run(neu, N, f='home') == '5-0', 'a neutral-site game leaves the home split alone', run(neu, N, f='home'))
    ot = [['nba', 1, 'pre', PRE], ['nba', 1, 'post', dict(PRE, hs=121, detail='Final/OT', **{'as': 119})]]
    C.ok(run(ot, N) == '6-0*', 'overtime final counts once')

    # ---- no double count once the feed catches up, whichever source moved first ----
    C.ok(run(live, {'25': [6, 0]}) == '6-0', 'feed caught up: row stands, not provisional')
    both = live + [['nba', 1, 'post', dict(rh='6-0', ra='3-3', gh=1, ga=1, hs=103, **{'as': 99})]]
    C.ok(run(both, N) == '6-0*' and run(both, {'25': [6, 0]}) == '6-0', 'scoreboard prints 6-0 too: one game, not two')

    # ---- ended while the app was closed ----
    closed = [['nba', 1, 'post', dict(rh='6-0', ra='3-3', gh=1, ga=1, hs=103, **{'as': 99})]]
    C.ok(run(closed, N) == '6-0*', 'first seen already final, scoreboard at 6-0, feed at 5-0: 6-0')
    C.ok(run(closed, {'25': [6, 0]}) == '6-0', 'same, feed caught up: 6-0')
    C.ok(run([['nba', 1, 'post', dict(PRE, hs=103, **{'as': 99})]], N) == '5-0', 'first seen final and the scoreboard record has not moved: nothing invented', run([['nba', 1, 'post', dict(PRE, hs=103, **{'as': 99})]], N))
    C.ok(run([['nba', 1, 'pre', PRE]], {'25': [6, 0]}) == '6-0', 'seen before the tip only, opened next day after the feed caught up: 6-0')
    C.ok(run([['nba', 1, 'pre', PRE]], N) == '5-0', 'seen before the tip only, never seen final: nothing added')

    # ---- risk 1: a pregame snapshot that already held the game ----
    bad = [['nba', 1, 'pre', dict(rh='6-0', ra='3-3')], ['nba', 1, 'post', dict(rh='6-0', ra='3-3', gh=1, ga=1, hs=103, **{'as': 99})]]
    C.ok(run(bad, N) == '6-0*', 'RISK 1: snapshot already at 6-0, scoreboard says 6-0 including this game: 6-0, never 7-0', run(bad, N))
    C.ok(run(bad, {'25': [6, 0]}) == '6-0', 'RISK 1: and with the feed caught up: 6-0, never 7-0', run(bad, {'25': [6, 0]}))
    bad2 = [['nba', 1, 'pre', dict(rh='6-0', ra='3-3')], ['nba', 1, 'post', dict(rh='6-0', ra='3-3', hs=103, **{'as': 99})], ['age', 'nba', 1, 45]]
    C.ok(run(bad2, {'25': [6, 0]}) == '6-0', 'RISK 1 without the Game mark: wrong for the grace period at most, right after it', run(bad2, {'25': [6, 0]}))

    # ---- a final that steps back to live and ends the other way (ESPN corrections) ----
    flip = [['nba', 1, 'pre', PRE], ['nba', 1, 'post', dict(PRE, hs=100, **{'as': 99})], ['nba', 1, 'in', dict(PRE, hs=100, **{'as': 100})], ['nba', 1, 'post', dict(rh='5-1', ra='4-2', gh=1, ga=1, hs=108, **{'as': 110})]]
    C.ok(run(flip, N) == '5-1*', 'final, back to live, final with the other winner: the last final counts (5-1)', run(flip, N))
    C.ok(pg.evaluate("async () => { T.wipe(); const a = T.s('nba', 1, 'post', { rh: '5-0', ra: '3-2', hs: 100, as: 99 }), b = T.s('nba', 1, 'in', { hs: 100, as: 100 }), c = T.s('nba', 1, 'post', { hs: 108, as: 110 }); return [a, b, c]; }") == [True, False, False], 'and it is announced once only')
    fix = [['nba', 1, 'pre', PRE], ['nba', 1, 'post', dict(PRE, hs=100, **{'as': 99})], ['nba', 1, 'post', dict(PRE, hs=99, **{'as': 100})]]
    C.ok(run(fix, N) == '5-1*', 'a corrected final score that changes the winner is followed', run(fix, N))

    # ---- games that are off, tied, or not decided ----
    C.ok(run([['nba', 1, 'pre', PRE], ['nba', 1, 'post', dict(PRE, off='Postponed')]], N) == '5-0', 'postponed: nothing added')
    C.ok(run([['nba', 1, 'pre', PRE], ['nba', 1, 'post', dict(PRE, off='Cancelled')]], N) == '5-0', 'cancelled: nothing added')
    C.ok(run([['nba', 1, 'pre', PRE], ['nba', 1, 'post', dict(PRE, hs=99, **{'as': 99})]], N) == '5-0', 'a "final" with level scores: nothing added')

    # ---- games that do not move the standings ----
    for nm, o in [('preseason (type 1)', dict(stype=1)), ('playoffs (type 3)', dict(stype=3)), ('play-in (type 5)', dict(stype=5)),
                  ('Cup championship', dict(note='Emirates NBA Cup - Championship')), ('Cup final by another wording', dict(note='NBA Cup Final'))]:
        st = [['nba', 1, 'pre', dict(PRE, **o)], ['nba', 1, 'post', dict(PRE, hs=103, **dict(o, **{'as': 99}))]]
        C.ok(run(st, N) == '5-0', f'{nm}: not added', run(st, N))
    for nm, o in [('Cup group game', dict(note='Emirates NBA Cup - Group Play')), ('Cup quarterfinal', dict(note='NBA Cup - Quarterfinals')), ('Cup semifinal', dict(note='NBA Cup - Semifinals'))]:
        st = [['nba', 1, 'pre', dict(PRE, **o)], ['nba', 1, 'post', dict(PRE, hs=103, **dict(o, **{'as': 99}))]]
        C.ok(run(st, N) == '6-0*', f'{nm}: counts in the standings, so it is added', run(st, N))
    star = [['nba', 1, 'pre', dict(h='900', a='901')], ['nba', 1, 'post', dict(h='900', a='901', hs=180, **{'as': 170})]]
    C.ok(run(star, N) == '5-0' and not cons, 'All-Star game (teams with no standings row): nothing moves, nothing thrown', cons[:2])

    # ---- college ----
    CN = {'150': [9, 0], '41': [8, 1]}; CP = dict(h='150', a='41', rh='9-0', ra='8-1')
    cg = [['ncaam', 5, 'pre', dict(CP, conf=1)], ['ncaam', 5, 'post', dict(CP, conf=1, hs=80, **{'as': 70})]]
    C.ok(run(cg, CN, 'ncaam', '150') == '10-0*' and run(cg, CN, 'ncaam', '41') == '8-2*', 'college: both sides move')
    nd = [['ncaam', 6, 'pre', dict(h='150', a='99999', rh='9-0', ra='')], ['ncaam', 6, 'post', dict(h='150', a='99999', rh='9-0', ra='', hs=101, **{'as': 55})]]
    C.ok(run(nd, CN, 'ncaam', '150') == '10-0*' and not cons, 'college against a school with no standings row (not Division I): the Division I side moves, nothing thrown', cons[:2])
    # risk 2: an exhibition. The scoreboard never adds it to the record; neither does the feed
    ex = [['ncaam', 7, 'pre', dict(h='150', a='99999', rh='9-0')], ['ncaam', 7, 'post', dict(h='150', a='99999', rh='9-0', hs=101, **{'as': 55})], ['age', 'ncaam', 7, 45], ['ncaam', 7, 'post', dict(h='150', a='99999', rh='9-0', hs=101, **{'as': 55})]]
    C.ok(run(ex, CN, 'ncaam', '150') == '9-0', 'RISK 2: a game no feed ever counts is dropped after the grace period, not shown for two days', run(ex, CN, 'ncaam', '150'))

    # ---- two games: consecutive days, and two in one day ----
    y = (datetime.datetime.strptime(TODAY, '%Y-%m-%d') - datetime.timedelta(days=1)).strftime('%Y-%m-%d')
    two = [['nba', 1, 'pre', dict(PRE, a='4', ra='1-3', date=y + 'T23:00Z')], ['nba', 1, 'post', dict(PRE, a='4', ra='1-3', date=y + 'T23:00Z', hs=110, **{'as': 100})],
           ['nba', 2, 'pre', dict(rh='6-0', ra='3-2')], ['nba', 2, 'post', dict(rh='6-0', ra='3-2', hs=103, **{'as': 99})]]
    C.ok(run(two, N) == '7-0*' and run(two, {'25': [6, 0]}) == '7-0*' and run(two, {'25': [7, 0]}) == '7-0', 'two days running: feed behind both, behind one, behind none', [run(two, N), run(two, {'25': [6, 0]}), run(two, {'25': [7, 0]})])
    dh = [['nba', 1, 'pre', dict(PRE, a='4', ra='1-3', date=TODAY + 'T18:00Z')], ['nba', 2, 'pre', dict(PRE, date=TODAY + 'T23:30Z')],
          ['nba', 1, 'post', dict(PRE, a='4', ra='1-3', date=TODAY + 'T18:00Z', hs=110, **{'as': 100})], ['nba', 2, 'post', dict(PRE, date=TODAY + 'T23:30Z', hs=90, **{'as': 99})]]
    C.ok(run(dh, N) == '6-1*' and run(dh, N, f='strk') == 'L1', 'two games in one day, second snapshot a game behind: 6-1, streak L1', [run(dh, N), run(dh, N, f='strk')])

    # ---- the ledger itself: pruned at the day roll, survives a reload, quiet when storage is gone ----
    old = (datetime.datetime.strptime(TODAY, '%Y-%m-%d') - datetime.timedelta(days=3)).strftime('%Y-%m-%d')
    r = pg.evaluate("a => { const [old, y] = a; HW.finals.m = { [old]: { nba: { 1: { h: '25', a: '7', f: 1 } } }, [y]: { nba: { 2: { h: '25', a: '7', f: 1 } } } }; HW.finals.load(); HW.finals.save(); return Object.keys(JSON.parse(localStorage.getItem('hw:v5:finals'))); }", [old, y])
    C.ok(r == [y], 'only today and yesterday are kept; older days are dropped and the drop is saved', r)
    W['stand']['nba'].update(N); pg.evaluate("async () => { T.wipe(); T.s('nba', 1, 'pre', { rh: '5-0', ra: '3-2' }); T.s('nba', 1, 'post', { rh: '5-0', ra: '3-2', hs: 103, as: 99 }); HW.finals.save(); }")
    pg.reload(); pg.wait_for_timeout(2500); pg.evaluate(JS)
    C.ok(pg.evaluate("T.rec('nba', '25')") == '6-0*', 'the ledger survives a reload')
    big = pg.evaluate("() => { T.wipe(); for (let d = 0; d < 1; d++) for (let i = 0; i < 350; i++) { T.s('ncaam', 40190000 + i, 'pre', { h: 1000 + i, a: 2000 + i, rh: '10-10', ra: '10-10' }); T.s('ncaam', 40190000 + i, 'post', { h: 1000 + i, a: 2000 + i, rh: '11-10', ra: '10-11', gh: 1, ga: 1 }); } HW.finals.save(); return localStorage.getItem('hw:v5:finals').length; }")
    C.ok(big < 80000, 'a 350-game college day costs under 80 KB of storage', big)
    ctx.close()

    # storage that throws on every write (private browsing on old iOS, or full)
    ctx = context(b); pg = page(ctx, E); cons2 = []; pg.on('console', lambda m: cons2.append(m.text[:300]) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.goto(BASE + '#scores'); pg.wait_for_timeout(2500); pg.evaluate(JS)
    pg.evaluate("() => { Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); }; }")
    W['stand']['nba'].update(N)
    r = pg.evaluate("async () => { T.wipe(); T.s('nba', 1, 'pre', { rh: '5-0', ra: '3-2' }); const f = T.s('nba', 1, 'post', { rh: '5-0', ra: '3-2', hs: 103, as: 99 }); HW.finals.save(); return [f, await T.rec('nba', '25')]; }")
    C.ok(r == [True, '6-0*'] and not cons2, 'storage refusing writes: the overlay still works for this visit, no error', [r, cons2[:2]])
    ctx.close()

    # two tabs on one ledger
    ctx = context(b); a = page(ctx, E); a.goto(BASE + '#scores'); a.wait_for_timeout(2500); a.evaluate(JS)
    W['stand']['nba'].update(N)
    a.evaluate("() => { T.wipe(); T.s('nba', 1, 'pre', { rh: '5-0', ra: '3-2' }); HW.finals.save(); }")
    t2 = page(ctx, E); t2.goto(BASE + '#scores'); t2.wait_for_timeout(2500); t2.evaluate(JS)
    f2 = t2.evaluate("() => { const f = T.s('nba', 1, 'post', { rh: '5-0', ra: '3-2', hs: 103, as: 99 }); HW.finals.save(); return f; }")
    f1 = a.evaluate("() => { const f = T.s('nba', 1, 'post', { rh: '5-0', ra: '3-2', hs: 103, as: 99 }); HW.finals.save(); return f; }")
    C.ok(f1 and f2 and a.evaluate("T.rec('nba', '25')") == '6-0*' and t2.evaluate("T.rec('nba', '25')") == '6-0*', 'two tabs: each announces the final to itself, both show 6-0 (the pregame snapshot one tab took serves the other)')
    ctx.close()

    # another time zone: the day key follows the device clock, the ledger still holds together
    for tz in ('Pacific/Honolulu', 'Europe/London', 'Asia/Tokyo'):
        ctx = b.new_context(viewport=VW, service_workers='block', timezone_id=tz); ctx.add_init_script(init_js()); pg = page(ctx, E)
        pg.goto(BASE + '#scores'); pg.wait_for_timeout(2500); pg.evaluate(JS); W['stand']['nba'].update(N)
        r = pg.evaluate("async () => { T.wipe(); T.s('nba', 1, 'pre', { rh: '5-0', ra: '3-2' }); T.s('nba', 1, 'post', { rh: '5-0', ra: '3-2', hs: 103, as: 99 }); HW.finals.save(); HW.finals.m = null; return [await T.rec('nba', '25'), Object.keys(HW.finals.load()).length]; }")
        C.ok(r == ['6-0*', 1], f'{tz}: recorded, saved, read back', r)
        ctx.close()
    # ---- a final redraws a Search answer only when the answer is about one of the two teams ----
    reset(); ctx = context(b); pg = page(ctx, E); pg.goto(BASE + '#search'); pg.wait_for_timeout(2500)
    pg.fill('#xq', 'celtics'); pg.wait_for_timeout(3000); pg.evaluate("() => { document.activeElement.blur(); document.querySelector('#xres').dataset.mark = '1'; }")
    W['games']['nba'][0].update(state='post', hs=103, as_=99); poll(pg, 2500)
    C.ok(pg.evaluate("document.querySelector('#xres') && document.querySelector('#xres').dataset.mark") == '1', 'Search showing the Celtics is left alone when the Thunder and Nuggets finish')
    reset(); pg.goto(BASE + '#home'); pg.wait_for_timeout(1500); pg.goto(BASE + '#search'); pg.wait_for_timeout(1500); pg.evaluate("() => { HW.finals.m = {}; HW.finals.dirty = true; HW.cache.clear(); }"); poll(pg, 1500)
    pg.fill('#xq', 'thunder record'); pg.wait_for_timeout(3000); pg.evaluate("() => { document.activeElement.blur(); document.querySelector('#xres').dataset.mark = '1'; }")
    W['games']['nba'][0].update(state='post', hs=103, as_=99); poll(pg, 3000)
    t = pg.evaluate("document.querySelector('#xres').innerText.replace(/\\s+/g, ' ')")
    C.ok(has_rec(t, '6-0') and pg.evaluate("document.querySelector('#xres').dataset.mark") != '1', 'Search showing the Thunder is asked again and answers 6-0', t[:120])
    ctx.close()
    # ---- the polls answering with an empty list (ESPN does this) must not take the college Standings and team screens down ----
    for rk in ({'rankings': []}, {'rankings': [{}]}, {'rankings': None}):
        reset(); W['rankings'] = rk; ctx = context(b); pg = page(ctx, E); pg.goto(BASE + '#standings/ncaam'); pg.wait_for_timeout(3500)
        pg.evaluate("() => { localStorage.setItem('hw:v5:lk', JSON.stringify('ncaam')); location.hash = '#standings'; }"); pg.wait_for_timeout(3000)
        t = pg.evaluate("document.querySelector('#main').innerText.replace(/\\s+/g, ' ')")
        C.ok('Something went wrong' not in t and 'Duke' in t, f'college Standings with polls = {json.dumps(rk)}: the table is drawn', t[:160])
        pg.evaluate("location.hash = '#team/ncaam/150'"); pg.wait_for_timeout(3000); t = pg.evaluate("document.querySelector('#main').innerText.replace(/\\s+/g, ' ')")
        C.ok('Something went wrong' not in t and 'Duke' in t, f'and the Duke page', t[:160])
        ctx.close()
    b.close()
C.done(E)
