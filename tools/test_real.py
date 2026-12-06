"""The app's main screens on real ESPN answers (?fx=real), offline.

  python3 tools/test_real.py [-v] [--routes '#today,#watch']

Serves a temp folder holding a link named rivl to this repo on RV_PORT (default 8897) and opens /rivl/app/?fx=real#<route>
at 360, 390 and 430 px wide, in light and dark. next/fixtures/real/loader.js answers ESPN from next/fixtures/real/espn/
and sets the clock to the capture moment. Pictures are answered with a blank image; any other request outside the local
server fails the run. Checks on every screen:
  - no console errors and no page errors
  - no horizontal overflow
  - every percent shown next to its made-attempted pair equals made / attempted rounded to one decimal
  - no betting text (odds, spread, moneyline, over/under, sportsbook names)
  - no em dashes
Checks on the data the screens draw (RV answers in the same page):
  - every percent in a game's team stats and box score equals made / attempted to one decimal
  - box score totals equal the sum of the players and the team stats, and points equal the score
  - a team's record is the same on Games, on the game page and on the team page
  - Watch: each clip's team chips are the clip's own teams (the teams of its game when it has one)
ESPN addresses with no saved answer are listed (they answer 404, as a missing feed would), not failed.
Prints one line per failure; exit code 1 when there is any."""
import base64, functools, http.server, json, os, re, sys, tempfile, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('RV_PORT', '8897'))
VERBOSE = '-v' in sys.argv
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=')
GAME = ('nba', '401909453')   # the live game in the set (MEM at POR, NBA Cup quarterfinal)
ROUTES = ['#today', '#today/nba', f'#game/nba/{GAME[1]}', f'#game/nba/{GAME[1]}/box', f'#game/nba/{GAME[1]}/stats',
          '#team/nba/22', '#team/nba/29', '#watch', '#stats', '#news', '#today?d=2026-12-06']
if '--routes' in sys.argv: ROUTES = sys.argv[sys.argv.index('--routes') + 1].split(',')
WIDTHS = [int(x) for x in os.environ.get('RV_WIDTHS', '360,390,430').split(',')]
THEMES = os.environ.get('RV_THEMES', 'light,dark').split(',')
FOLLOWS = {'favs': {'nba': ['13', '25', '22'], 'wnba': [], 'ncaam': ['150', '25', '30'], 'ncaaw': ['30', '41', '2579']},
           'v5:players': [{'lk': 'nba', 'id': '3945274', 'name': 'Luka Doncic'}, {'lk': 'nba', 'id': '4278073', 'name': 'Shai Gilgeous-Alexander'}]}
BETTING = r'\b(odds|spread|moneyline|money line|over/under|o/u|sportsbook|draft ?kings|fanduel|betmgm|espn ?bet|parlay|wager|gambl\w*|\+\d{3}\b|-1[1-9]\d\b(?= ))'

# ---- in-page checks on what is drawn ----
DOM_JS = r'''() => {
  const out = [];
  const de = document.documentElement;
  if (de.scrollWidth > window.innerWidth + 1) out.push(`overflow: page is ${de.scrollWidth}px wide in a ${window.innerWidth}px window`);
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  document.querySelectorAll('body *').forEach(el => {
    if (!vis(el) || el.children.length) return;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible' && el.getBoundingClientRect().right > window.innerWidth + 1)
      out.push(`overflow: "${(el.textContent || '').trim().slice(0, 40)}" runs past the window edge`);
  });
  const text = document.body.innerText;
  if (text.includes('—')) { const i = text.indexOf('—'); out.push(`em dash: "${text.slice(Math.max(0, i - 40), i + 40).replace(/\s+/g, ' ')}"`); }
  const bet = new RegExp(BETTING, 'i'); const bm = text.match(bet);
  if (bm) { const i = bm.index; out.push(`betting text: "${text.slice(Math.max(0, i - 40), i + 40).replace(/\s+/g, ' ')}"`); }
  const pctOk = (m, a, p) => { if (!(a > 0)) return true; const want = Math.round(m / a * 1000) / 10; return Math.abs(want - p) < 0.051; };
  const bad = (what, m, a, p) => out.push(`percent: ${what} shows ${p} for ${m}-${a} (want ${Math.round(m / a * 1000) / 10})`);
  /* tables: a column headed X% right after a made-attempted column */
  document.querySelectorAll('table, [role=table], [role=grid]').forEach(t => {
    if (!vis(t)) return;
    const rows = [...t.querySelectorAll('tr, [role=row]')]; if (!rows.length) return;
    const cellsOf = r => [...r.children].map(c => (c.innerText || '').trim());
    const head = cellsOf(rows[0]);
    rows.slice(1).forEach(r => { const c = cellsOf(r); head.forEach((h, i) => {
      if (!/%$/.test(h) || i === 0) return; const mm = /^(\d+)-(\d+)$/.exec(c[i - 1] || ''); const pv = /^(\d+(?:\.\d+)?)%?$/.exec(c[i] || '');
      if (mm && pv && !pctOk(+mm[1], +mm[2], +pv[1])) bad(`${h} in "${c[0]}"`, +mm[1], +mm[2], +pv[1]); }); });
  });
  /* comparison rows: a label row "FG%" with both sides' numbers, and the matching "FG" row with made-attempted */
  const PAIRS = { 'FG%': ['FG', 'Field goals'], '3P%': ['3PT', '3-pointers', 'Three pointers', '3P'], 'FT%': ['FT', 'Free throws'], 'Field goal %': ['Field goals', 'FG'], 'Three point %': ['Three pointers', '3PT'], 'Free throw %': ['Free throws', 'FT'] };
  const labelled = {};
  document.querySelectorAll('body *').forEach(el => { if (!vis(el) || el.children.length) return; const t = (el.textContent || '').trim(); if (t.length > 14) return;
    const k = Object.keys(PAIRS).concat(...Object.values(PAIRS)).find(x => x.toLowerCase() === t.toLowerCase()); if (!k) return;
    let row = el.parentElement; for (let up = 0; up < 3 && row && (row.innerText || '').split(/\s+/).length < 3; up++) row = row.parentElement;
    if (!row) return; const nums = (row.innerText || '').replace(t, ' ').trim().split(/\s+/); labelled[k.toLowerCase()] = labelled[k.toLowerCase()] || nums; });
  Object.entries(PAIRS).forEach(([p, mas]) => { const pv = labelled[p.toLowerCase()]; if (!pv) return; const ma = mas.map(m => labelled[m.toLowerCase()]).find(Boolean); if (!ma) return;
    const P = pv.map(x => /^(\d+(?:\.\d+)?)%?$/.exec(x)).filter(Boolean).map(m => +m[1]); const MA = ma.map(x => /^(\d+)[-\/](\d+)$/.exec(x)).filter(Boolean);
    if (P.length === 2 && MA.length === 2) MA.forEach((m, i) => { if (!pctOk(+m[1], +m[2], P[i])) bad(`${p} (side ${i + 1})`, +m[1], +m[2], P[i]); }); });
  /* inline "5-12 (41.7%)" or "5/12, 41.7%" */
  const re = /\b(\d+)[-\/](\d+)\s*(?:\(|,)\s*(\d+(?:\.\d+)?)%/g; let m;
  while ((m = re.exec(text))) if (!pctOk(+m[1], +m[2], +m[3])) bad(`"${m[0]}"`, +m[1], +m[2], +m[3]);
  return out;
}'''.replace('BETTING', json.dumps(BETTING))

# ---- checks on the RV answers the screens draw ----
DATA_JS = r'''async ([lk, id]) => {
  const out = []; const RV = window.RV;
  const val = s => s == null ? null : (typeof s === 'object' ? (s.value ?? s.text) : s);
  const txt = s => s == null ? null : (typeof s === 'object' ? (s.text ?? (s.value == null ? null : String(s.value))) : String(s));
  const ma = s => { const t = txt(s); const m = /^(\d+)-(\d+)$/.exec(t || ''); return m ? [+m[1], +m[2]] : null; };
  const pctWant = (m, a) => a > 0 ? Math.round(m / a * 1000) / 10 : null;
  const g = await RV.game(lk, id);
  if (g.error) out.push(`data: RV.game(${lk}, ${id}) error ${JSON.stringify(g.error)}`);
  else {
    /* team stats: a percent beside its made-attempted pair */
    const ts = g.teamStats || []; const by = {}; ts.forEach(s => { by[s.key] = s; });
    [['fieldGoalPct', 'fieldGoals'], ['threePointFieldGoalPct', 'threePointFieldGoals'], ['freeThrowPct', 'freeThrows']].forEach(([pk, mk]) => { const p = by[pk], q = by[mk]; if (!p || !q) { out.push(`data: game team stats have no ${!p ? pk : mk}`); return; }
      ['home', 'away'].forEach(side => { const x = ma(q[side]); const pv = val(p[side]); if (!x) return; const want = pctWant(x[0], x[1]);
        if (want != null && Math.abs(+pv - want) > 0.051) out.push(`data: game team stat ${pk} ${side} is ${txt(p[side])} for ${x[0]}-${x[1]} (want ${want})`);
        if (want != null && txt(p[side]) && !/\.\d/.test(txt(p[side]))) out.push(`data: game team stat ${pk} ${side} text "${txt(p[side])}" has no decimal`); }); });
    /* box: rows, totals, team stats and score agree */
    const box = g.box || {}; const cols = (box.columns || []).map(c => c.key);
    ['home', 'away'].forEach(side => { const b = box[side]; if (!b) { out.push(`data: box has no ${side}`); return; } const pl = (b.players || []).filter(p => p.played !== false);
      const tot = b.totals || {}; const sum = k => pl.reduce((a, p) => a + (+val((p.stats || {})[k]) || 0), 0);
      ['pts', 'reb', 'ast', 'stl', 'blk', 'to', 'oreb', 'dreb', 'pf'].filter(k => cols.includes(k)).forEach(k => { const t = +val(tot[k]); const s = sum(k);
        if (Number.isFinite(t) && t !== s) out.push(`data: box ${side} ${k}: players add to ${s}, totals say ${t}`); });
      ['fg', 'tp', 'ft'].filter(k => cols.includes(k)).forEach(k => { const t = ma(tot[k]); const s = pl.reduce((a, p) => { const x = ma((p.stats || {})[k]); return x ? [a[0] + x[0], a[1] + x[1]] : a; }, [0, 0]);
        if (t && (t[0] !== s[0] || t[1] !== s[1])) out.push(`data: box ${side} ${k}: players add to ${s.join('-')}, totals say ${t.join('-')}`);
        const tk = { fg: 'fieldGoals', tp: 'threePointFieldGoals', ft: 'freeThrows' }[k]; const tsx = by[tk] && ma(by[tk][side]); if (t && tsx && (t[0] !== tsx[0] || t[1] !== tsx[1])) out.push(`data: box ${side} ${k} totals ${t.join('-')} but team stats ${tsx.join('-')}`); });
      ['fgPct', 'tpPct', 'ftPct'].filter(k => cols.includes(k)).forEach(k => { const mk = k.replace('Pct', ''); [...pl.map(p => [p.player && p.player.name && p.player.name.full, p.stats || {}]), ['totals', tot]].forEach(([who, st]) => {
        const x = ma(st[mk]); const pv = val(st[k]); if (!x || pv == null || !x[1]) return; const want = pctWant(x[0], x[1]);
        if (Math.abs(+pv - want) > 0.051) out.push(`data: box ${side} ${who} ${k} ${txt(st[k])} for ${x[0]}-${x[1]} (want ${want})`); }); });
      const score = g.header && g.header[side] && g.header[side].score; const tp = +val(tot.pts);
      if (score != null && Number.isFinite(tp) && +score !== tp) out.push(`data: box ${side} points ${tp} but the score is ${score}`); });
  }
  /* records: Games row, game page header, team page */
  const t = await RV.today({}); const rows = []; (t.leagues || []).forEach(l => (l.games || []).forEach(r => rows.push(r)));
  const row = rows.find(r => String(r.id) === String(id));
  if (!row) out.push(`data: game ${id} is not on Games`);
  for (const side of ['home', 'away']) {
    const gh = g.header && g.header[side]; if (!gh) continue; const tid = gh.id;
    const onRow = row && row[side] && row[side].record; const onGame = gh.record;
    const tm = await RV.team(lk, tid); const onTeam = tm && tm.record && tm.record.text;
    const r = [['Games', onRow], ['game page', onGame], ['team page', onTeam]];
    const shown = r.filter(x => x[1]); const vals = [...new Set(shown.map(x => String(x[1])))];
    if (vals.length > 1) out.push(`data: ${gh.abbr || tid} record differs: ${shown.map(x => x[0] + ' ' + x[1]).join(', ')}`);
    r.filter(x => !x[1]).forEach(x => out.push(`data: ${gh.abbr || tid} has no record on the ${x[0]}`));
  }
  /* Watch: a clip's chips are its own teams */
  const w = await RV.watch({ limit: 60 }); const gamesById = {}; rows.forEach(r => { gamesById[r.id] = r; });
  (w.clips || []).forEach(c => { const chips = (c.teams || []).map(x => String(x.id)); const own = (c.teamIds || []).map(String);
    chips.filter(x => !own.includes(x)).forEach(x => out.push(`data: watch clip "${(c.title || '').slice(0, 50)}" shows team ${x}, clip teams are ${own.join(',') || 'none'}`));
    const gm = c.gameId && gamesById[c.gameId]; if (gm) chips.filter(x => x !== String(gm.home.id) && x !== String(gm.away.id)).forEach(x => out.push(`data: watch clip "${(c.title || '').slice(0, 50)}" shows team ${x}, not in its game`)); });
  return out;
}'''


def serve():
    tmp = tempfile.mkdtemp(); os.symlink(ROOT, os.path.join(tmp, 'rivl'))
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(H, directory=tmp))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main():
    serve(); fails = []; misses = set(); seen = set()
    init = ''.join(f'localStorage.setItem({json.dumps("hw:" + k)}, {json.dumps(json.dumps(v))});' for k, v in FOLLOWS.items())
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for theme in THEMES:
            for w in WIDTHS:
                ctx = b.new_context(viewport={'width': w, 'height': 800}, color_scheme=theme, timezone_id='America/Chicago', service_workers='block')
                ctx.add_init_script(init)
                outside = []
                def route(r, *_a):
                    u = r.request.url
                    if u.startswith(f'http://127.0.0.1:{PORT}/'): return r.continue_()
                    if r.request.resource_type in ('image', 'media') or re.search(r'\.(png|jpe?g|webp|gif|svg)(\?|$)', u): return r.fulfill(status=200, content_type='image/png', body=PNG)
                    outside.append(u); return r.fulfill(status=404, body='')
                ctx.route('**/*', route)
                for rt in ROUTES:
                    pg = ctx.new_page(); errs = []
                    pg.on('console', lambda m, errs=errs: errs.append(m.text) if m.type == 'error' else None)
                    pg.on('pageerror', lambda e, errs=errs: errs.append(str(e)))
                    where = f'{rt} {w} {theme}'
                    try:
                        pg.goto(f'http://127.0.0.1:{PORT}/rivl/app/?fx=real{rt}')
                        pg.wait_for_function('window.RVREAL && window.RV', timeout=15000)
                        pg.wait_for_timeout(3500)
                        for f in pg.evaluate(DOM_JS): fails.append(f'{where}: {f}')
                        for m in pg.evaluate('RVREAL.misses'): misses.add(m)
                        if (rt, 'data') not in seen:   # the data checks do not depend on width or theme
                            seen.add((rt, 'data'))
                            if rt == ROUTES[0]:
                                for f in pg.evaluate(DATA_JS, list(GAME)): fails.append(f'data: {f[6:]}' if f.startswith('data: ') else f)
                    except Exception as e:
                        fails.append(f'{where}: did not load ({str(e).splitlines()[0]})')
                    for e in errs:
                        if 'not in the real fixture set' in e: continue
                        fails.append(f'{where}: console error: {e[:200]}')
                    if outside: fails.append(f'{where}: requests outside the local server: {sorted(set(outside))[:3]}'); outside.clear()
                    pg.close()
                ctx.close()
        b.close()
    uniq = list(dict.fromkeys(fails))
    if VERBOSE or misses:
        print(f'ESPN addresses with no saved answer ({len(misses)}):'); [print('  ' + m) for m in sorted(misses)]
    print(f'{len(uniq)} failure(s)'); [print('FAIL ' + f) for f in uniq]
    sys.exit(1 if uniq else 0)


if __name__ == '__main__':
    main()
