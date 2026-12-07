"""Browser unit tests for app/core: runs app/tests/index.html?t=<name> in headless Chrome and prints each result.

  python3 tools/test_unit.py            # every suite
  python3 tools/test_unit.py html       # one suite

Serves the repo itself on RV_PORT (default 8891). Exit code 1 on any failure."""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('RV_PORT', '8891'))
SUITES = sys.argv[1:] or ['html', 'router', 'data', 'follows', 'swipe', 'reveal']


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
        for suite in SUITES:
            page = b.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.goto(f'http://127.0.0.1:{PORT}/app/tests/index.html?t={suite}')
            try:
                page.wait_for_function('window.RVTEST && window.RVTEST.done', timeout=20000)
                res = page.evaluate('window.RVTEST.results')
            except Exception as e:
                res = [{'name': 'suite finished', 'ok': False, 'error': 'timed out: ' + page.evaluate("document.getElementById('out').textContent")}]
            for r in res:
                print(('ok   ' if r['ok'] else 'FAIL ') + suite + ': ' + r['name'])
                if not r['ok']:
                    failed += 1
                    print('     ' + r['error'].replace('\n', '\n     '))
            for e in errors:
                print('CONSOLE ERROR ' + suite + ': ' + e)
                failed += 1
            page.close()
        b.close()
    srv.shutdown()
    print('FAILED %d' % failed if failed else 'all passed')
    sys.exit(1 if failed else 0)


main()
