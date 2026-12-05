# v517: the win chance model's edge cases (tests/model/cases.js), run inside the app's own page in Chrome, so the numbers
# checked are the ones the phone works out. Also: a game page's "Why" box no longer prints the betting line.
# Run from tests/ui: python3 p517_model.py   (serves the folder above the repo on 8777 unless something answers there)
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import srv  # noqa: F401  (starts the static server)
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
CASES = open(os.path.join(HERE, '..', 'model', 'cases.js')).read()
CHROME = os.environ.get('RIVL_CHROME')
E = []; fails = 0
with sync_playwright() as p:
    kw = {'executable_path': CHROME, 'args': ['--no-sandbox']} if CHROME else {}
    b = p.chromium.launch(**kw)
    ctx = b.new_context(viewport={'width': 412, 'height': 915}, service_workers='block')
    pg = ctx.new_page(); pg.on('pageerror', lambda e: E.append(str(e)[:300]))
    # keep the page off the network: every feed answers empty, so only the model is exercised
    pg.route('**/*', lambda r, q: r.continue_() if '127.0.0.1' in q.url or 'localhost' in q.url else r.fulfill(status=200, content_type='application/json', body='{}'))
    pg.goto('http://127.0.0.1:8777/rivl/#settings'); pg.wait_for_function('!!(window.HW && window.HW.winChance)', timeout=15000)
    pg.add_script_tag(content=CASES)
    res = pg.evaluate('RIVL_MODEL_CASES(window.HW)')
    for c in res:
        if not c['ok']: fails += 1
        print(('ok  ' if c['ok'] else 'FAIL') + ' [chrome] ' + c['name'] + ('' if c['ok'] else '  got ' + str(c['got'])[:300]))
    # the legacy explainer: never a "Market line" row, whatever the forecast holds
    src = pg.evaluate("fetch('screens.js').then(r => r.text())")
    ok = 'Market line' not in src and 'starts from the market line' not in src
    if not ok: fails += 1
    print(('ok  ' if ok else 'FAIL') + ' the game page explainer never prints the line')
    ctx.close(); b.close()
print('errs', E)
n = len(res) + 1
print(f'{n - fails}/{n} checks passed')
sys.exit(1 if fails or E else 0)
