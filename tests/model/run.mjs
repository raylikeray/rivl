// The win chance model, without a browser: the edge cases in cases.js, and (with a path to the tipoff data folder) the
// season replayed through the Record page's formula, scored against the old one.
// Run from the repo root: node tests/model/run.mjs [path/to/tipoff/data]
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
globalThis.window = { HW: require('../../config.js') };
// Node 21+ has its own navigator; older ones need none (core.js only reads its userAgent when it is there)
require('../../js/core.js');
const HW = window.HW;
const cases = require('./cases.js');
let fail = 0;
for (const c of cases(HW)) { if (!c.ok) fail++; console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.ok ? '' : '  got ' + JSON.stringify(c.got)}`); }

const dir = process.argv[2];
if (dir) {
  console.log('\nThe season replayed (Brier, lower is better; right side %):');
  for (const lk of ['nba', 'wnba', 'ncaam', 'ncaaw']) {
    const f = n => { try { return JSON.parse(fs.readFileSync(`${dir}/${lk}/${n}.json`, 'utf8')); } catch { return null; } };
    const rec = f('record'), params = f('params'), ratings = f('ratings'); if (!rec) continue;
    const L = HW.LEAGUES[lk]; const games = rec.games.filter(g => g.hs !== g.as && g.p != null);
    const P = HW.paramsOf(L, { params }); const sd = P.sd;
    const seen = {}; games.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(g => { g.early = (seen[g.hid] || 0) < 8 || (seen[g.aid] || 0) < 8; seen[g.hid] = (seen[g.hid] || 0) + 1; seen[g.aid] = (seen[g.aid] || 0) + 1; });
    const old = g => { const mk = HW.spreadFromText(g.line0 || g.line, g.h, g.a); if (mk == null || g.m == null) return g.p; const early = g.gh != null ? (g.gh < 8 || g.ga < 8) : g.early; const w = early ? 0.9 : 0.6; return HW.calibrate(HW.Phi((w * -mk + (1 - w) * g.m) / sd), P.calib); };
    const nw = g => HW.recordChance(L, g, params, ratings);
    const score = fn => { let n = 0, b = 0, r = 0; games.forEach(g => { const p = fn(g); if (p == null) return; const y = g.hs > g.as ? 1 : 0; n++; b += (p - y) ** 2; r += (p > .5) === (y === 1) ? 1 : p === .5 ? .5 : 0; }); return `${(b / n).toFixed(4)} (${(r / n * 100).toFixed(1)}%, n=${n})`; };
    console.log(`  ${lk.padEnd(6)} old formula ${score(old)}   new formula ${score(nw)}   ratings only ${score(g => g.p)}`);
  }
}
// one game, one number: Games rows and the game page through the live path (same-chance.mjs)
{ const { spawnSync } = await import('child_process'); console.log('\nSame chance on every surface:');
  const r = spawnSync(process.execPath, [new URL('./same-chance.mjs', import.meta.url).pathname], { stdio: 'inherit' }); if (r.status) fail++; }
console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
