# v516: what the Search field holds, and when.
# 1. Opened fresh it is empty, at the zero state and ready to type, even with a query an older version left in storage.
# 2. Opening a result and pressing Back returns to the same query and the same results.
# 3. Leaving Search for another bottom tab and coming back shows an empty field at the zero state.
# 4. A relaunch (a reload, or a new window on #search) opens empty.
# 5. The clear X has a touch area of at least 44 by 44 px, clears the field and keeps it ready to type.
# Also: Recent searches still fill and still run, Cancel (2027) leaves nothing behind, and a query handed over by another
# screen (the compare chip on Stats) still opens. Both designs.
# Run from tests/ui: python3 p516_field.py
from p516_lib import *
E = []; C = Check()
ST = """(() => { const i = document.querySelector('#xq'), b = document.querySelector('#xbrowse'), r = document.querySelector('#xres'), x = document.querySelector('.xbox .xclr');
  return i ? { v: i.value, zero: !!b && !b.hidden, res: (r ? r.innerText : '').replace(/\\s+/g, ' ').slice(0, 80), focus: document.activeElement === i, xHidden: !x || x.hidden } : null; })()"""
OLD = "localStorage.setItem('hw:v5:xq','\"OKC\"');localStorage.setItem('hw:v5:xrecent', JSON.stringify(['Luka vs Shai']));"
def open_search(pg, legacy):
    pg.tap('#tabs .tab[data-tab="search"]' if legacy else '.sf27'); pg.wait_for_timeout(1500)
def typeq(pg, q):
    pg.fill('#xq', q); pg.wait_for_timeout(3000)

with sync_playwright() as p:
    b = launch(p)
    for legacy in (False, True):
        tag = 'legacy' if legacy else '2027'
        reset(); ctx = context(b, legacy=legacy, extra=OLD); pg = page(ctx, E)
        pg.goto(BASE + '#home'); pg.wait_for_timeout(3000)
        # 1. fresh
        open_search(pg, legacy); s = pg.evaluate(ST)
        C.ok(s and s['v'] == '' and s['zero'] and s['res'] == '', f'[{tag}] 1. opened fresh: empty field, zero state (storage held "OKC" from an older version)', s)
        C.ok(s and s['focus'], f'[{tag}] 1. and the field is ready to type', s)
        C.ok(pg.evaluate("JSON.parse(localStorage.getItem('hw:v5:xq') || '\"\"')") == '', f'[{tag}] 1. the old stored query is gone')
        # 2. a result, then Back
        typeq(pg, 'thunder'); s0 = pg.evaluate(ST)
        C.ok(s0['v'] == 'thunder' and 'Thunder' in s0['res'] and not s0['zero'], f'[{tag}] 2. typing "thunder" answers', s0)
        C.ok(pg.evaluate("localStorage.getItem('hw:v5:xq')") in ('""', None), f'[{tag}] 2. what is typed is not written to storage', pg.evaluate("localStorage.getItem('hw:v5:xq')"))
        pg.tap('#xres a.xwho'); pg.wait_for_timeout(2800)
        C.ok('#team/nba/25' in pg.url, f'[{tag}] 2. the result opens the team', pg.url)
        pg.go_back(); pg.wait_for_timeout(3200); s = pg.evaluate(ST)
        C.ok(s and s['v'] == 'thunder' and s['res'] == s0['res'], f'[{tag}] 2. Back: the same query and the same results', s)
        # Recent: the query that led to a tap is remembered
        C.ok('thunder' in pg.evaluate("JSON.parse(localStorage.getItem('hw:v5:xrecent') || '[]')"), f'[{tag}] recent searches got "thunder"')
        # 3. another bottom tab and back
        if legacy:
            pg.tap('#tabs .tab[data-tab="scores"]'); pg.wait_for_timeout(2200); pg.tap('#tabs .tab[data-tab="search"]'); pg.wait_for_timeout(1800)
        else:
            pg.tap('#tb27 a[data-t27="scores"]'); pg.wait_for_timeout(2200); pg.tap('#tb27 a[data-t27="home"]'); pg.wait_for_timeout(2200)
            if '#search' not in pg.url: open_search(pg, legacy)      # the 2027 bar has no Search tab: Home, then its search field
        s = pg.evaluate(ST)
        C.ok(s and s['v'] == '' and s['zero'] and s['res'] == '', f'[{tag}] 3. to Scores by the bottom bar and back to Search: empty, zero state', s)
        rec = pg.evaluate("[...document.querySelectorAll('#xbrowse .xrqb')].map(e => e.innerText.trim())")
        C.ok('thunder' in rec and 'Luka vs Shai' in rec, f'[{tag}] 3. Recent lists the earlier searches', rec)
        pg.tap('#xbrowse .xrqb[data-xq="thunder"]'); pg.wait_for_timeout(3000); s = pg.evaluate(ST)
        C.ok(s['v'] == 'thunder' and 'Thunder' in s['res'], f'[{tag}] 3. tapping a Recent row runs it', s)
        # 5. the X
        box = pg.evaluate("(() => { const r = document.querySelector('.xbox .xclr').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })()")
        C.ok(box[0] >= 44 and box[1] >= 44, f'[{tag}] 5. the clear X is at least 44 by 44', box)
        mic = pg.evaluate("(() => { const m = document.querySelector('.xbox .xmic'), x = document.querySelector('.xbox .xclr'); if (!m) return null; const a = m.getBoundingClientRect(), c = x.getBoundingClientRect(); return Math.round(Math.max(c.left - a.right, a.left - c.right)); })()")
        C.ok(mic is None or mic >= 0, f'[{tag}] 5. and does not overlap the microphone (gap {mic})', mic)
        pg.tap('.xbox .xclr'); pg.wait_for_timeout(800); s = pg.evaluate(ST)
        C.ok(s['v'] == '' and s['zero'] and s['focus'] and s['xHidden'], f'[{tag}] 5. X clears the field, shows the zero state, keeps the field ready', s)
        # 4. relaunch
        typeq(pg, 'duke'); pg.reload(); pg.wait_for_timeout(3000); s = pg.evaluate(ST)
        C.ok(s and s['v'] == '' and s['zero'], f'[{tag}] 4. reload on Search: empty', s)
        typeq(pg, 'duke'); pg.close(); pg = page(ctx, E); pg.goto(BASE + '#search'); pg.wait_for_timeout(3000); s = pg.evaluate(ST)
        C.ok(s and s['v'] == '' and s['zero'], f'[{tag}] 4. the app opened again on Search: empty', s)
        # a query handed over by another screen still opens (the compare chip on Stats does this)
        pg.goto(BASE + '#stats'); pg.wait_for_timeout(2000); pg.evaluate("HW.xqSeed = 'Duke vs UNC'; location.hash = '#search'"); pg.wait_for_timeout(3200); s = pg.evaluate(ST)
        C.ok(s and s['v'] == 'Duke vs UNC' and 'Duke' in s['res'], f'[{tag}] a query handed over from Stats opens with its answer', s)
        if not legacy:
            # Cancel goes back a page and leaves nothing on the Search entry: Forward finds it empty
            pg.tap('.qcx27'); pg.wait_for_timeout(2000); C.ok('#search' not in pg.url, '[2027] Cancel leaves Search', pg.url)
            pg.go_forward(); pg.wait_for_timeout(2500); s = pg.evaluate(ST)
            C.ok(s and s['v'] == '', '[2027] and the query went with it', s)
        ctx.close()
    b.close()
C.done(E)
