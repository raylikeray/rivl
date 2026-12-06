// One game, one win chance: the Games row (RV.today) and the game page (RV.game) must show the same percent for every
// game, whichever is opened first, through the live path (not fixtures). ESPN is stood in by a table of answers: a
// scoreboard of eight NBA games (some with a line on the scoreboard, some without, two live), ESPN's predictor for most
// of them (the core API answer for rows, and a slightly different figure in each game summary, as the two can differ),
// and summaries whose own line differs from the scoreboard's. Each order runs in a fresh copy of the app.
// Run from the repo root: node tests/model/same-chance.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = f => fs.readFileSync(path.join(REPO, f), 'utf8');
const NOW = Date.parse('2026-12-05T00:40:00Z');   // 6:40 PM Central

const TEAMS = { 1: ['ATL', 'Atlanta', 'Hawks'], 2: ['BOS', 'Boston', 'Celtics'], 6: ['DAL', 'Dallas', 'Mavericks'], 25: ['OKC', 'Oklahoma City', 'Thunder'], 8: ['DET', 'Detroit', 'Pistons'],
  13: ['LAL', 'Los Angeles', 'Lakers'], 10: ['HOU', 'Houston', 'Rockets'], 23: ['SAC', 'Sacramento', 'Kings'], 9: ['GS', 'Golden State', 'Warriors'], 7: ['DEN', 'Denver', 'Nuggets'],
  18: ['NY', 'New York', 'Knicks'], 20: ['PHI', 'Philadelphia', '76ers'], 14: ['MIA', 'Miami', 'Heat'], 15: ['MIL', 'Milwaukee', 'Bucks'], 21: ['PHX', 'Phoenix', 'Suns'], 22: ['POR', 'Portland', 'Trail Blazers'] };
const team = id => { const [abbr, loc, nick] = TEAMS[id]; return { id: String(id), abbreviation: abbr, location: loc, name: nick, displayName: `${loc} ${nick}`, shortDisplayName: nick, color: '123456', alternateColor: 'abcdef' }; };
// [id, home, away, state, scoreboard line, summary line, core predictor (home %), summary predictor (home %), scores, period, clock]
const GAMES = [
  ['501', 6, 25, 'pre', 'OKC -6.5', 'OKC -7', 31.2, 31.4],
  ['502', 8, 2, 'pre', 'BOS -5.5', 'BOS -5.5', 44.0, 43.6],
  ['503', 10, 23, 'pre', null, 'HOU -11', 81.5, 81.9],
  ['504', 9, 7, 'pre', null, null, null, 52.2],
  ['505', 18, 20, 'pre', 'NY -3', 'NY -2.5', null, null],
  ['506', 14, 15, 'pre', null, 'MIL -1', 47.0, null],
  ['507', 1, 13, 'in', 'ATL -2.5', 'ATL -2.5', 54.0, 54.0, [61, 68], 3, '4:39'],
  ['508', 21, 22, 'in', null, null, 58.8, 58.1, [20, 31], 2, '9:12'],
];
const ymd = '2026-12-04', compact = ymd.replace(/-/g, '');
const iso = h => new Date(Date.parse(`${ymd}T${h}:00-06:00`)).toISOString().replace('.000Z', 'Z');
function comp(g, home) {
  const [, h, a, st, , , , , sc] = g; const id = home ? h : a;
  return { id: String(id), homeAway: home ? 'home' : 'away', team: team(id), score: st === 'in' ? String(home ? sc[0] : sc[1]) : '0', records: [{ type: 'total', summary: '10-10' }] };
}
function status(g) {
  const [, , , st, , , , , , per, clock] = g;
  return st === 'in' ? { type: { state: 'in', name: 'STATUS_IN_PROGRESS', completed: false, detail: `${clock} - ${per}rd Quarter`, shortDetail: `${clock} - ${per}` }, period: per, displayClock: clock }
    : { type: { state: 'pre', name: 'STATUS_SCHEDULED', completed: false, detail: 'Fri, December 4th at 8:30 PM EST', shortDetail: '12/4 - 8:30 PM EST' }, period: 0, displayClock: '0:00' };
}
const evOf = g => ({ id: g[0], date: iso('19:30'), season: { type: 2, year: 2027 }, competitions: [{ id: g[0], date: iso('19:30'), timeValid: true, neutralSite: false, competitors: [comp(g, true), comp(g, false)], status: status(g),
  odds: g[4] ? [{ provider: { name: 'ESPN BET' }, details: g[4], overUnder: 226.5 }] : [] }] });
const pickOf = g => g[5] ? [{ provider: { name: 'ESPN BET' }, details: g[5], overUnder: 227.5 }] : [];

function standIns(HW) {
  const L = HW.LEAGUES.nba, NET = {};
  NET[`${HW.API(L)}/scoreboard?dates=${compact}${L.sbParams}`] = { events: GAMES.map(evOf) };
  const elo = {}; Object.keys(TEAMS).forEach((id, i) => { elo[id] = { elo: 1420 + ((i * 37) % 160), gp: 20, prior: 'last season' }; });
  NET.ratings = { teams: elo }; NET.params = { hca: 0.5, b2b: 0.5, sd: 13.8, calib: { a: 0.99, b: 0.012 } };
  GAMES.forEach(g => {
    const [id, , , , , , core, summ] = g;
    if (core != null) NET[`${HW.ESPN.core}sports/basketball/leagues/nba/events/${id}/competitions/${id}/predictor`] = { homeTeam: { statistics: [{ name: 'gameProjection', value: core }] }, awayTeam: { statistics: [{ name: 'gameProjection', value: 100 - core }] } };
    const e = evOf(g); const c = Object.assign({}, e.competitions[0]); delete c.odds;
    NET[`${HW.API(L)}/summary?event=${id}`] = { header: { id, season: { year: 2027, type: 2 }, competitions: [c] }, boxscore: { teams: [], players: [] }, plays: [], videos: [], winprobability: [], injuries: [],
      pickcenter: pickOf(g), predictor: summ != null ? { homeTeam: { gameProjection: String(summ) }, awayTeam: { gameProjection: String(100 - summ) } } : undefined };
  });
  return NET;
}

/* a fresh copy of the app (config, engine, view model) in its own context, with ESPN answered from the table */
function app() {
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
  const mem = {};
  const ctx = { console, setTimeout, clearTimeout, Promise, URL, URLSearchParams, Intl, Math, JSON, AbortController, Date: FakeDate,
    localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } } };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  const mod = { exports: {} }; vm.runInContext(`(function(module, exports){${src('config.js')}\n})`, ctx)(mod, mod.exports);
  ctx.HW = mod.exports; let NET = null;
  ctx.fetch = async url => { url = String(url); let hit = NET[url];
    if (!hit && /\/nba\/ratings\.json/.test(url)) hit = NET.ratings; if (!hit && /\/nba\/params\.json/.test(url)) hit = NET.params;
    return hit ? { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(hit)) } : { ok: false, status: 404, headers: { get: () => null }, json: async () => null }; };
  for (const f of ['js/core.js', 'next/vm.js']) vm.runInContext(src(f), ctx, { filename: f });
  NET = standIns(ctx.HW); ctx.RV.config.root = 'http://rv.local/'; ctx.RV.config.softMs = 1500;
  return ctx.RV;
}
const rowPcts = t => { const out = {}; (t.leagues || []).forEach(l => l.games.forEach(g => { if (g.winChance) out[g.id] = [g.winChance.homePct, g.winChance.awayPct]; })); return out; };
const pagePct = v => (v && v.winChance ? [v.winChance.homePct, v.winChance.awayPct] : null);

let fail = 0; const ok = (name, cond, got) => { if (!cond) fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${cond ? '' : '  got ' + JSON.stringify(got)}`); };
const ids = GAMES.map(g => g[0]);
// rows first, then each game page
{ const RV = app(); const rows = rowPcts(await RV.today({ league: 'nba', date: ymd }));
  ok('rows first: every game on the board has a row chance', ids.every(id => rows[id]), rows);
  for (const id of ids) { const p = pagePct(await RV.game('nba', id)); ok(`rows first: game ${id} row ${rows[id]} equals page ${p}`, p && rows[id] && p[0] === rows[id][0] && p[1] === rows[id][1], [rows[id], p]); } }
// each game page first, then the rows
{ const RV = app(); const pages = {}; for (const id of ids) pages[id] = pagePct(await RV.game('nba', id));
  const rows = rowPcts(await RV.today({ league: 'nba', date: ymd }));
  for (const id of ids) ok(`page first: game ${id} page ${pages[id]} equals row ${rows[id]}`, pages[id] && rows[id] && pages[id][0] === rows[id][0] && pages[id][1] === rows[id][1], [pages[id], rows[id]]); }
// ESPN's number and the line do reach the number (so the check above is not passing on a model that ignores them)
{ const RV = app(); const rows = rowPcts(await RV.today({ league: 'nba', date: ymd }));
  ok('the line and ESPN move the number: Thunder favoured on the road in Dallas', rows['501'] && rows['501'][1] > 55, rows['501']); }
console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
