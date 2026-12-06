/* Player compare model (round 5, stream Q): Sofascore's player compare screen.

   compareSide({league, id, hub, pool, player, season}) -> null or side
     hub:    the league's raw list from data/leaders.json ({label, year, players:[{id, n, team, teamName, age, img, s, prev}]})
     pool:   RV.leaders(league, {stat: 'min', limit: 2000}) (team objects with logos for the hub's players), optional
     player: RV.player(league, id), optional (height, the rebound split and past seasons from the career table)
     season: the season year asked for (2027 is 2026-27); null is the newest the player has
   side: {league, id, name, photo, team, ageText, heightText, seasons:[{year, label}] (newest first), season (year),
          seasonLabel ("26/27"), line (per game, RIVL keys) or null, rating (number) or null}

   compareRows(a, b) -> [{key, title, rows:[{key, label, left, right, better ('l' | 'r' | null), lower}]}]
     Only rows with a figure on at least one side; a side without one reads "-". The better figure is the higher one,
     or the lower one where lower is better (turnovers, personal fouls). Free throws and the shooting rows compare makes
     per game, as Sofascore does, and show the rate after them: "1.7 (86%)".

   rating: this season with a game log, the average of the game ratings (models/game.js gameRating), as the player page's
     Average RIVL Rating; otherwise lineRating(line), the Average RIVL Rating of a season line. The game rating's formula (models/game.js gameRating) on the
     season's per game figures: 6.0 + 0.17 x game score, held between 3.0 and 10.0. */
import { isNum } from './util.js';
import { gameRating } from './game.js';

export const SEASON_LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
export const seasonLabel = (lk, year) => (!isNum(+year) ? '' : lk === 'wnba' ? String(year) : String(year - 1).slice(2) + '/' + String(year).slice(2));

const n = (v) => (v == null || v === '' || !isFinite(+v) ? null : +v);
const ma = (t) => { const m = /^([\d.]+)-([\d.]+)$/.exec(String(t == null ? '' : t).trim()); return m ? [+m[1], +m[2]] : [null, null]; };

/* data/leaders.json's short keys in one shape */
function fromHub(s) {
  if (!s) return null;
  return { gp: n(s.gp), min: n(s.min), pts: n(s.pts), reb: n(s.reb), oreb: n(s.oreb), dreb: n(s.dreb), ast: n(s.ast), stl: n(s.stl), blk: n(s.blk), to: n(s.to), pf: n(s.pf),
    fgm: n(s.fgm), fga: n(s.fga), fgPct: n(s.fg), tpm: n(s.tpm), tpa: n(s.tpa), tpPct: n(s.tp), ftm: n(s.ftm), fta: n(s.fta), ftPct: n(s.ft), dd: n(s.dd), td: n(s.td), pm: n(s.pm) };
}
/* a career row (RV.player career.seasons[].perGame) in the same shape */
function fromCareer(g) {
  if (!g) return null;
  const [fgm, fga] = ma(g.fg), [tpm, tpa] = ma(g.tp), [ftm, fta] = ma(g.ft);
  return { gp: n(g.gp), min: n(g.min), pts: n(g.pts), reb: n(g.reb), oreb: n(g.oreb), dreb: n(g.dreb), ast: n(g.ast), stl: n(g.stl), blk: n(g.blk), to: n(g.to), pf: n(g.pf),
    fgm, fga, fgPct: n(g.fgPct), tpm, tpa, tpPct: n(g.tpPct), ftm, fta, ftPct: n(g.ftPct), dd: null, td: null, pm: null };
}
/* the hub's figures win (it is the fresher file); the career row fills what the hub lacks (the rebound split) */
function merge(a, b) {
  if (!a) return b; if (!b) return a;
  const o = Object.assign({}, b); Object.keys(a).forEach((k) => { if (a[k] != null) o[k] = a[k]; }); return o;
}

export function lineRating(l) {
  if (!l || !isNum(l.min) || l.min <= 0 || !isNum(l.pts) || !isNum(l.fga)) return null;
  const z = (v) => (isNum(v) ? v : 0);
  const boards = isNum(l.oreb) && isNum(l.dreb) ? 0.7 * l.oreb + 0.3 * l.dreb : 0.4 * z(l.reb);
  const gs = l.pts + 0.4 * z(l.fgm) - 0.7 * l.fga - 0.4 * (z(l.fta) - z(l.ftm)) + boards + z(l.stl) + 0.7 * z(l.ast) + 0.7 * z(l.blk) - 0.4 * z(l.pf) - z(l.to);
  return Math.round(Math.max(3, Math.min(10, 6 + gs * 0.17)) * 100) / 100;
}

function logRating(pv, hub, year) {
  if (!pv || !hub || year !== +hub.year || !pv.gameLog) return null;
  const r = (pv.gameLog.rows || []).filter((x) => !/post|play|pre/i.test(x.seasonType || '')).map((x) => gameRating(x.stats)).filter(isNum);
  return r.length ? Math.round((r.reduce((a, b) => a + b, 0) / r.length) * 100) / 100 : null;
}
const heightOf = (bio) => { const b = (bio || []).find((x) => x.key === 'height'); if (!b || !b.value) return null; const m = /(\d+)'\s*(\d+)/.exec(b.value); return m ? `${m[1]}'${m[2]}"` : String(b.value); };


export function compareSide({ league, id, hub, pool, player, season }) {
  id = String(id);
  const hp = hub && Array.isArray(hub.players) ? hub.players.find((p) => String(p.id) === id) : null;
  const pv = player && player.header && player.header.player ? player : null;
  if (!hp && !pv) return null;
  const row = pool && Array.isArray(pool.rows) ? pool.rows.find((r) => r.player && String(r.player.id) === id) : null;
  const team = (pv && pv.header.team) || (row && row.team) || (hp ? { id: null, name: hp.teamName, short: hp.teamName, abbr: hp.team, logo: null } : null);
  const by = new Map();
  const put = (year, line) => { if (!isNum(+year) || !line) return; by.set(+year, merge(line, by.get(+year))); };
  ((pv && pv.career && pv.career.seasons) || []).forEach((s) => put(s.year, fromCareer(s.perGame)));
  if (hp && hub && isNum(+hub.year)) { put(+hub.year, fromHub(hp.s)); if (hp.prev) put(+hub.year - 1, fromHub(hp.prev)); }
  const years = [...by.keys()].filter((y) => { const l = by.get(y); return l && (l.gp || l.pts != null); }).sort((a, b) => b - a);
  const year = years.includes(+season) ? +season : years[0] != null ? years[0] : null;
  const line = year != null ? by.get(year) : null;
  const bioAge = pv ? (pv.bio || []).find((b) => b.key === 'age') : null;
  const age = hp && isNum(hp.age) ? hp.age : bioAge ? n(bioAge.value) : null;
  const name = hp ? hp.n : pv.header.player.name.full;
  const photo = (pv && pv.header.player.photo) || (row && row.player && row.player.photo) || (hp && hp.img) || null;
  return {
    league, id, name, player: { name: { full: name }, photo, jersey: null }, photo, team,
    ageText: isNum(age) ? String(age) : null, age, heightText: pv ? heightOf(pv.bio) : null,
    seasons: years.map((y) => ({ year: y, label: seasonLabel(league, y) })), season: year, seasonLabel: year != null ? seasonLabel(league, year) : null,
    current: hub && isNum(+hub.year) && year === +hub.year,
    line, rating: logRating(pv, hub, year) != null ? logRating(pv, hub, year) : lineRating(line),
  };
}

const one = (v) => (isNum(v) ? (Math.round(v * 10) / 10).toFixed(1) : null);
const pctText = (m, a, pct) => { const p = isNum(pct) ? pct : isNum(m) && isNum(a) && a > 0 ? (m / a) * 100 : null; return isNum(m) ? one(m) + (isNum(p) ? ` (${Math.round(p)}%)` : '') : null; };
const two = (l) => { if (!l || !isNum(l.fgm) || !isNum(l.tpm)) return [null, null]; const m = l.fgm - l.tpm, a = isNum(l.fga) && isNum(l.tpa) ? l.fga - l.tpa : null; return [Math.round(m * 10) / 10, a]; };

/* key, label, value(line), text(line), lower is better */
const GROUPS = [
  ['games', 'Games', [
    ['gp', 'Total played', (l) => l.gp, (l) => (isNum(l.gp) ? String(Math.round(l.gp)) : null)],
    ['min', 'Minutes per game', (l) => l.min, (l) => one(l.min)]]],
  ['points', 'Points (per game)', [
    ['pts', 'Total', (l) => l.pts, (l) => one(l.pts)],
    ['ft', 'Free throws', (l) => l.ftm, (l) => pctText(l.ftm, l.fta, l.ftPct)],
    ['two', '2 pointers', (l) => two(l)[0], (l) => { const [m, a] = two(l); return pctText(m, a, null); }],
    ['three', '3 pointers', (l) => l.tpm, (l) => pctText(l.tpm, l.tpa, l.tpPct)],
    ['fg', 'Field goals', (l) => l.fgm, (l) => pctText(l.fgm, l.fga, l.fgPct)]]],
  ['rebounds', 'Rebounds (per game)', [
    ['reb', 'Total', (l) => l.reb, (l) => one(l.reb)],
    ['dreb', 'Defensive', (l) => l.dreb, (l) => one(l.dreb)],
    ['oreb', 'Offensive', (l) => l.oreb, (l) => one(l.oreb)]]],
  ['other', 'Other (per game)', [
    ['ast', 'Assists', (l) => l.ast, (l) => one(l.ast)],
    ['to', 'Turnovers', (l) => l.to, (l) => one(l.to), true],
    ['stl', 'Steals', (l) => l.stl, (l) => one(l.stl)],
    ['ato', 'Assist to Turnover Ratio', (l) => (isNum(l.ast) && isNum(l.to) && l.to > 0 ? Math.round((l.ast / l.to) * 100) / 100 : null), (l) => (isNum(l.ast) && isNum(l.to) && l.to > 0 ? (l.ast / l.to).toFixed(2) : null)],
    ['blk', 'Blocks', (l) => l.blk, (l) => one(l.blk)],
    ['pf', 'Personal fouls', (l) => l.pf, (l) => one(l.pf), true],
    ['pm', 'Plus/minus', (l) => l.pm, (l) => (isNum(l.pm) ? (l.pm > 0 ? '+' : '') + one(l.pm) : null)]]],
  ['extra', 'Extra', [
    ['dd', 'Double doubles', (l) => l.dd, (l) => (isNum(l.dd) ? String(l.dd) : null)],
    ['td', 'Triple doubles', (l) => l.td, (l) => (isNum(l.td) ? String(l.td) : null)]]],
];

export function better(a, b, lower) {
  if (!isNum(a) || !isNum(b) || a === b) return null;
  return (lower ? a < b : a > b) ? 'l' : 'r';
}

export function compareRows(a, b) {
  const la = (a && a.line) || null, lb = (b && b.line) || null;
  return GROUPS.map(([key, title, defs]) => ({ key, title, rows: defs.map(([k, label, val, text, lower]) => {
    const va = la ? val(la) : null, vb = lb ? val(lb) : null, ta = la ? text(la) : null, tb = lb ? text(lb) : null;
    if (ta == null && tb == null) return null;
    return { key: k, label, left: ta || '-', right: tb || '-', better: better(va, vb, !!lower), lower: !!lower };
  }).filter(Boolean) })).filter((g) => g.rows.length);
}

/** The top rows (Age, Height): shown when either side has the figure; no highlight, as Sofascore. */
export function bioRows(a, b) {
  return [['age', 'Age', (s) => s.ageText], ['height', 'Height', (s) => s.heightText]]
    .map(([key, label, f]) => ({ key, label, left: (a && f(a)) || null, right: (b && f(b)) || null }))
    .filter((r) => r.left || (b && r.right)).map((r) => Object.assign(r, { left: r.left || '-', right: b ? r.right || '-' : '-' }));
}
