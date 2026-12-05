# v516: the page never grows wider than the phone after a league tap.
# On Scores (and Standings) each league tab is tapped in turn, in both designs and in light and dark, and after every
# tap, during the slide and after it, the document must be exactly as wide as the screen. One more pass switches the
# fix off (.app back to overflow-x: visible) to show this script does catch the fault: there the page must grow.
# Run from tests/ui: python3 p516_wide.py
from p516_lib import *
E = []; C = Check()
WIDTH = "Math.max(document.documentElement.scrollWidth, document.body.scrollWidth, window.innerWidth)"   # innerWidth: on a phone the layout itself widens
def taps(pg, screen):
    pg.goto(BASE + '#' + screen); pg.wait_for_timeout(3000)
    worst = pg.evaluate(WIDTH); n = pg.evaluate("document.querySelectorAll('#lgtabs .lgt').length")
    for i in list(range(1, n)) + list(range(n - 2, -1, -1)):          # out to the last league and back again
        pg.tap(f'#lgtabs .lgt:nth-child({i + 1})')
        for wait in (90, 120, 200, 900):                              # mid-slide, as it lands, and at rest
            pg.wait_for_timeout(wait); worst = max(worst, pg.evaluate(WIDTH))
    return n, worst, pg.evaluate(WIDTH), pg.evaluate("document.getElementById('tabs') ? Math.round(document.getElementById('tabs').getBoundingClientRect().right) : 0")

with sync_playwright() as p:
    b = launch(p)
    for legacy in (False, True):
        for scheme in ('light', 'dark'):
            tag = f"{'legacy' if legacy else '2027'} {scheme}"
            reset(); ctx = context(b, legacy=legacy, scheme=scheme); pg = page(ctx, E)
            for screen in ('scores', 'standings'):
                n, worst, rest, bar = taps(pg, screen)
                C.ok(n >= 4, f'[{tag}] {screen}: found the league tabs', n)
                C.ok(worst == VW['width'] and rest == VW['width'], f'[{tag}] {screen}: document stays {VW["width"]}px wide through {2 * (n - 1)} league taps', (worst, rest))
                C.ok(bar <= VW['width'], f'[{tag}] {screen}: the bottom bar ends at the screen edge', bar)
            C.ok(pg.evaluate("getComputedStyle(document.querySelector('.app')).overflowX") == 'clip', f'[{tag}] the container the page slides in clips sideways overflow')
            # clip must not have made a scroll box: the page scrolls, and every sticky or fixed bar sits exactly where it does with the clip off
            pg.goto(BASE + '#stats'); pg.wait_for_timeout(2500)
            BARS = "(() => { window.scrollTo(0, 0); window.scrollTo(0, 300); return [window.scrollY, ...[...document.querySelectorAll('.app *')].filter(e => /sticky|fixed/.test(getComputedStyle(e).position) && e.offsetWidth).map(e => e.tagName + '.' + String(e.className).slice(0, 20) + '@' + Math.round(e.getBoundingClientRect().top))].join(' '); })()"
            on = pg.evaluate(BARS); pg.wait_for_timeout(500); on = pg.evaluate(BARS)
            pg.evaluate("(() => { const s = document.createElement('style'); s.id = 'p516off'; s.textContent = '.app{overflow-x:visible!important}'; document.head.appendChild(s); })()")
            off = pg.evaluate(BARS); pg.wait_for_timeout(500); off = pg.evaluate(BARS)
            C.ok(on.startswith('300 ') and on == off and '@' in on, f'[{tag}] the page scrolls and the sticky bars sit where they did without the clip', (on[:200], off[:200]))
            ctx.close()
    # the control: with the fix off, the same taps must widen the page, or this script proves nothing
    reset(); ctx = context(b); ctx.add_init_script("addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.app{overflow-x:visible!important}'; document.head.appendChild(s); })"); pg = page(ctx, E)
    n, worst, rest, bar = taps(pg, 'scores')
    C.ok(worst > VW['width'], 'control: with the fix switched off the page does grow (the test can see the fault)', (worst, rest))
    print('control widths, worst and at rest:', worst, rest)
    ctx.close(); b.close()
C.done(E)
