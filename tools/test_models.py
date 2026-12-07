"""Browser unit tests for the screen models (app/models): runs app/models/tests/index.html?t=models in headless Chrome
against RV's fixtures, once in the default time zone and once with the phone set to Tokyo and once to Los Angeles, and
prints each result.

  python3 tools/test_models.py          # every zone
  python3 tools/test_models.py -q       # one line per run

Serves the repo itself on RV_PORT (default 8895). Exit code 1 on any failure."""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('RV_PORT', '8895'))
ZONES = [None, 'Asia/Tokyo', 'America/Los_Angeles']
SUITES = ['models', 'models2', 'models3', 'following', 'searchindex', 'news5', 'schedule', 'foryou']   # models2: stats, search, watch, news, settings, Unrivaled; following: the Following tab and round 4 Settings
QUIET = '-q' in sys.argv


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    failed = 0
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for suite, tz in [(s, z) for s in SUITES for z in ZONES]:
            ctx = b.new_context(timezone_id=tz) if tz else b.new_context()
            page = ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.goto(f'http://127.0.0.1:{PORT}/app/models/tests/index.html?t={suite}')
            label = suite + (' [' + tz + ']' if tz else '')
            try:
                page.wait_for_function('window.RVTEST && window.RVTEST.done', timeout=60000)
                res = page.evaluate('window.RVTEST.results')
            except Exception:
                res = [{'name': 'suite finished', 'ok': False, 'error': 'timed out: ' + page.evaluate("document.getElementById('out').textContent")}]
            bad = [r for r in res if not r['ok']]
            for r in res:
                if not QUIET or not r['ok']:
                    print(('ok   ' if r['ok'] else 'FAIL ') + label + ': ' + r['name'])
                if not r['ok']:
                    print('     ' + r['error'].replace('\n', '\n     '))
            if QUIET:
                print('%s: %d passed, %d failed' % (label, len(res) - len(bad), len(bad)))
            failed += len(bad)
            for e in errors:
                print('CONSOLE ERROR ' + label + ': ' + e)
                failed += 1
            ctx.close()
        b.close()
    srv.shutdown()
    print('FAILED %d' % failed if failed else 'all passed')
    sys.exit(1 if failed else 0)


main()
