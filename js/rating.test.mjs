/* RIVL rating against players whose shooting everyone knows. Run: node --test js/rating.test.mjs
   The population is frozen in tests/model/rating-pool.json (data/leaders.json on Dec 5 2026), so the percentiles are
   stable. The Dec 5 audit found Sarah Strong (51.1 FG%, 40.0 3P%, 72.4 FT%) at the 99th percentile for Shooting. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

globalThis.HW = {};
createRequire(import.meta.url)('./rating.js');
const R = globalThis.HW.rating;
const pool = JSON.parse(readFileSync(new URL('../tests/model/rating-pool.json', import.meta.url), 'utf8'));

/* the same rows rating.js builds from the data file (js/rating.js get()) */
const row = (p, s) => ({ id: String(p.id), name: p.n, pos: p.pos, teamId: p.team, gp: s.gp || 0, min: s.min || 0, pts: s.pts || 0, reb: s.reb || 0, ast: s.ast || 0, stl: s.stl || 0, blk: s.blk || 0, tov: s.to || 0,
  fga: s.fga, fta: s.fta, fgm: s.fgm, ftm: s.ftm, tpm: s.tpm, tpa: s.tpa, pf: s.pf, oreb: s.oreb, dreb: s.dreb, fg: s.fg, tp: s.tp, ft: s.ft });
function rate(lk, strip = null) {
  const ps = pool.leagues[lk].players;
  const cut = (r) => { if (strip) strip.forEach((k) => { delete r[k]; }); return r; };
  const prev = ps.filter((p) => p.prev && p.prev.fga != null).map((p) => cut(row(p, p.prev)));
  const out = R.compute(ps.map((p) => cut(row(p, p.s))), prev.length ? prev : null, {});
  return (name) => { const p = ps.find((x) => x.n === name); const r = p && out.byId[p.id]; return r ? { ovr: r.ovr, ...Object.fromEntries(r.traits.map((t) => [t.key, t.pct])) } : null; };
}
const nba = rate('nba'), ncaaw = rate('ncaaw');

test('Sarah Strong: a very good shooter, not the best in the country', () => {
  const s = ncaaw('Sarah Strong');
  assert.ok(s.shooting < 95 && s.shooting >= 70, `shooting ${s.shooting}`);
  assert.ok(s.scoring >= 90, `scoring ${s.scoring}`);          // 20.6 points, 19th in the country
  assert.ok(s.ovr >= 88 && s.ovr <= 99, `overall ${s.ovr}`);
});

test('women\'s college: an 88.6% free throw guard outshoots a 72.4% forward', () => {
  assert.ok(ncaaw('Hannah Hidalgo').shooting > ncaaw('Sarah Strong').shooting);
  assert.ok(ncaaw('JuJu Watkins').shooting < 90);              // 45.5 FG%, 34.7 3P%
});

test('NBA shooters land where fans would put them', () => {
  assert.ok(nba('Stephen Curry').shooting >= 95, 'Curry');
  const brunson = nba('Jalen Brunson').shooting; assert.ok(brunson >= 50 && brunson < 90, `Brunson ${brunson}`);
  assert.ok(nba('Giannis Antetokounmpo').shooting <= 50, 'Giannis');
  assert.ok(nba('Rudy Gobert').shooting <= 20, 'Gobert');
  assert.ok(nba('Luka Doncic').shooting < 97, 'Luka: 35% from three is not the very top');
});

test('the best players are still rated as the best', () => {
  assert.ok(nba('Nikola Jokic').ovr >= 95);
  assert.ok(nba('Luka Doncic').ovr >= 95);
  assert.ok(nba('Rudy Gobert').ovr < 85);
});

test('rows without shot attempts are left unrated, never rated as perfect shooters', () => {
  const bare = rate('ncaaw', ['fga', 'fta', 'fgm', 'ftm', 'tpa']);
  assert.equal(bare('Sarah Strong'), null);
});

test('only the shooting trait is judged league-wide; the detail line says so', () => {
  const ps = pool.leagues.ncaaw.players;
  const out = R.compute(ps.map((p) => row(p, p.s)), null, {});
  const strong = out.byId[ps.find((x) => x.n === 'Sarah Strong').id];
  assert.match(R.detail(strong, 'shooting'), /of qualified players\.$/);
  assert.match(R.detail(strong, 'rebounding'), /of forwards\.$/);
});
