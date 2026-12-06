/* Runs RV.search on a list of queries in Node, against a stand-in world, and prints the answers as JSON.
   Used by next/tools/test_search.py. Run from the repo root:
     TZ=America/Chicago node next/tools/search-run.mjs < queries.json > answers.json
   queries.json: {"profiles": {"name": {"favs": {...}, "players": [...]}}, "queries": [{"id", "q", "profile"}]}

   How: the app's engine (config.js, js/core.js) and next/vm.js and next/search.js are loaded with the clock frozen at
   8:40 PM Central on Dec 4 2026, fetch replaced by a stand-in ESPN built here, and the profile's follows in storage.
   The LIVE code path of RV.search runs, so what this prints is what the app would show if ESPN answered this way.

   The stand-in world:
     real      data/champions.json, data/injuries.json (the log), data/night.json; next/fixtures/data.js (leaders,
               recruits, Unrivaled: trimmed copies of the real files), with Stephen Curry added to the NBA list.
     built     every ESPN answer (teams, standings, polls, scoreboards for three days, schedules, rosters, injuries,
               game summaries, player bios and careers, news, a Wikipedia article). Schools and records follow the
               v516 search tests (tests/ui/p516_search.py and p516_review.py) so their cases carry over. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), NEXTDIR = path.join(HERE, '..'), REPO = path.join(NEXTDIR, '..');
const clone = v => JSON.parse(JSON.stringify(v));
const readRepo = p => JSON.parse(fs.readFileSync(path.join(REPO, p), 'utf8'));

/* ---------- frozen clock, browser-like floor ---------- */
const ANCHOR = '2026-12-04', NOW = Date.parse('2026-12-05T02:40:00Z');
const RealDate = Date;
class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
globalThis.Date = FakeDate;
const mem = {};
globalThis.window = globalThis;
globalThis.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
globalThis.HW = require(path.join(REPO, 'config.js'));
const HW = globalThis.HW, LG = HW.LEAGUES;

/* ---------- the data files ---------- */
globalThis.RVFIX = { data: {} };
vm.runInThisContext(fs.readFileSync(path.join(NEXTDIR, 'fixtures/data.js'), 'utf8'), { filename: 'fixtures/data.js' });
const DATA = clone(globalThis.RVFIX.data); delete globalThis.RVFIX;
const LEAD = DATA['leaders.json'];
if (!LEAD.leagues.nba.players.some(p => p.n === 'Stephen Curry')) LEAD.leagues.nba.players.push({ id: '3975', n: 'Stephen Curry', pos: 'G', team: 'GS', teamName: 'Warriors', age: 38, img: 'https://a.espncdn.com/i/headshots/nba/players/full/3975.png', s: { gp: 20, min: 31.8, pts: 24.6, reb: 4.1, ast: 5.8, stl: 1.1, blk: 0.3, to: 2.9, fgm: 8.4, fga: 18.0, fg: 46.7, tpm: 4.4, tpa: 11.1, tp: 39.6, ftm: 3.4, fta: 3.7, ft: 91.9, pf: 1.6, dd: 1, td: 0 } });
DATA['champions.json'] = readRepo('data/champions.json'); DATA['injuries.json'] = readRepo('data/injuries.json'); DATA['night.json'] = readRepo('data/night.json');
/* the nightly file is moved so its newest night is the night before the frozen clock */
{ const N = DATA['night.json']; Object.values(N.lg).forEach(l => { const ds = l.days.map(d => d.d).sort(); if (!ds.length) return; const shift = (Date.parse(ANCHOR) - 864e5 - Date.parse(ds[ds.length - 1])) / 864e5; l.days.forEach(d => { d.d = new RealDate(Date.parse(d.d) + shift * 864e5).toISOString().slice(0, 10); }); }); }

/* ---------- teams ---------- */
const NBA = `1 ATL Atlanta|Hawks E;2 BOS Boston|Celtics E;3 NO New Orleans|Pelicans W;4 CHI Chicago|Bulls E;5 CLE Cleveland|Cavaliers E;6 DAL Dallas|Mavericks W;7 DEN Denver|Nuggets W;8 DET Detroit|Pistons E;9 GS Golden State|Warriors W;10 HOU Houston|Rockets W;11 IND Indiana|Pacers E;12 LAC LA|Clippers W;13 LAL Los Angeles|Lakers W;14 MIA Miami|Heat E;15 MIL Milwaukee|Bucks E;16 MIN Minnesota|Timberwolves W;17 BKN Brooklyn|Nets E;18 NY New York|Knicks E;19 ORL Orlando|Magic E;20 PHI Philadelphia|76ers E;21 PHX Phoenix|Suns W;22 POR Portland|Trail Blazers W;23 SAC Sacramento|Kings W;24 SA San Antonio|Spurs W;25 OKC Oklahoma City|Thunder W;26 UTAH Utah|Jazz W;27 WSH Washington|Wizards E;28 TOR Toronto|Raptors E;29 MEM Memphis|Grizzlies W;30 CHA Charlotte|Hornets E`;
const WNBA = `20 ATL Atlanta|Dream E;19 CHI Chicago|Sky E;18 CON Connecticut|Sun E;3 DAL Dallas|Wings W;5 IND Indiana|Fever E;17 LV Las Vegas|Aces W;6 LA Los Angeles|Sparks W;8 MIN Minnesota|Lynx W;9 NY New York|Liberty E;11 PHX Phoenix|Mercury W;14 SEA Seattle|Storm W;16 WSH Washington|Mystics E;129689 GS Golden State|Valkyries W;131 TOR Toronto|Tempo E;132 POR Portland|Fire W`;
const T = { nba: {}, wnba: {}, ncaam: {}, ncaaw: {} };
[['nba', NBA], ['wnba', WNBA]].forEach(([lk, s]) => s.split(';').forEach(x => { const m = /^(\d+) (\S+) (.+)\|(.+) ([EW])$/.exec(x); T[lk][m[1]] = { id: m[1], abbr: m[2], loc: m[3], nick: m[4], conf: m[5] }; }));
/* id: abbr, school, mascot, conference[, short] */
const COL = {
  2579: ['SC', 'South Carolina', 'Gamecocks', 'SEC'], 30: ['USC', 'USC', 'Trojans', 'Big Ten'], 2633: ['TENN', 'Tennessee', 'Volunteers', 'SEC'], 251: ['TEX', 'Texas', 'Longhorns', 'SEC'], 249: ['UNT', 'North Texas', 'Mean Green', 'American'],
  245: ['TA&M', 'Texas A&M', 'Aggies', 'SEC'], 153: ['UNC', 'North Carolina', 'Tar Heels', 'ACC'], 151: ['ECU', 'East Carolina', 'Pirates', 'American'], 324: ['CCU', 'Coastal Carolina', 'Chanticleers', 'Sun Belt'], 150: ['DUKE', 'Duke', 'Blue Devils', 'ACC'],
  41: ['CONN', 'UConn', 'Huskies', 'Big East'], 2390: ['MIA', 'Miami', 'Hurricanes', 'ACC'], 264: ['WASH', 'Washington', 'Huskies', 'Big Ten'], 55: ['JVST', 'Jacksonville State', 'Gamecocks', 'Conference USA', 'Jax State'], 2710: ['WIU', 'Western Illinois', 'Leathernecks', 'Ohio Valley', 'W Illinois'],
  258: ['UVA', 'Virginia', 'Cavaliers', 'ACC'], 2335: ['LIB', 'Liberty', 'Flames', 'Conference USA'], 26: ['UCLA', 'UCLA', 'Bruins', 'Big Ten'], 87: ['ND', 'Notre Dame', 'Fighting Irish', 'ACC'], 2305: ['KU', 'Kansas', 'Jayhawks', 'Big 12'], 12: ['ARIZ', 'Arizona', 'Wildcats', 'Big 12'],
  24: ['STAN', 'Stanford', 'Cardinal', 'ACC'], 25: ['CAL', 'California', 'Golden Bears', 'ACC'], 96: ['UK', 'Kentucky', 'Wildcats', 'SEC'], 99: ['LSU', 'LSU', 'Tigers', 'SEC'], 2294: ['IOWA', 'Iowa', 'Hawkeyes', 'Big Ten'], 130: ['MICH', 'Michigan', 'Wolverines', 'Big Ten'],
  152: ['NCSU', 'NC State', 'Wolfpack', 'ACC'], 145: ['MISS', 'Ole Miss', 'Rebels', 'SEC'], 344: ['MSST', 'Mississippi State', 'Bulldogs', 'SEC', 'Mississippi St'], 2: ['AUB', 'Auburn', 'Tigers', 'SEC'], 228: ['CLEM', 'Clemson', 'Tigers', 'ACC'],
  235: ['MEM', 'Memphis', 'Tigers', 'American'], 142: ['MIZ', 'Missouri', 'Tigers', 'SEC'], 163: ['PRIN', 'Princeton', 'Tigers', 'Ivy'], 119: ['TOW', 'Towson', 'Tigers', 'Coastal'], 222: ['VILL', 'Villanova', 'Wildcats', 'Big East'], 61: ['UGA', 'Georgia', 'Bulldogs', 'SEC'],
  2086: ['BUT', 'Butler', 'Bulldogs', 'Big East'], 2181: ['DRKE', 'Drake', 'Bulldogs', 'Missouri Valley'], 278: ['FRES', 'Fresno State', 'Bulldogs', 'Mountain West', 'Fresno St'], 43: ['YALE', 'Yale', 'Bulldogs', 'Ivy'], 2803: ['BRY', 'Bryant', 'Bulldogs', 'America East'],
  2535: ['SAM', 'Samford', 'Bulldogs', 'Southern'], 2010: ['AAMU', 'Alabama A&M', 'Bulldogs', 'SWAC'], 2569: ['SCST', 'South Carolina State', 'Bulldogs', 'MEAC', 'SC State'], 2448: ['NCAT', 'North Carolina A&T', 'Aggies', 'Coastal', 'NC A&T'],
  2428: ['NCCU', 'North Carolina Central', 'Eagles', 'MEAC', 'NC Central'], 2717: ['WCU', 'Western Carolina', 'Catamounts', 'Southern'], 2608: ['SMC', "Saint Mary's", 'Gaels', 'West Coast'], 2599: ['SJU', "St. John's", 'Red Storm', 'Big East'],
  62: ['HAW', "Hawai'i", 'Rainbow Warriors', 'Big West'], 197: ['OKST', 'Oklahoma State', 'Cowboys', 'Big 12', 'Oklahoma St'], 66: ['ISU', 'Iowa State', 'Cyclones', 'Big 12', 'Iowa St'], 248: ['HOU', 'Houston', 'Cougars', 'Big 12'], 84: ['IU', 'Indiana', 'Hoosiers', 'Big Ten'],
  193: ['M-OH', 'Miami (OH)', 'RedHawks', 'Mid-American', 'Miami OH'], 113: ['MASS', 'UMass', 'Minutemen', 'Atlantic 10'], 2641: ['TTU', 'Texas Tech', 'Red Raiders', 'Big 12'], 2507: ['PROV', 'Providence', 'Friars', 'Big East'], 2241: ['WEBB', 'Gardner-Webb', "Runnin' Bulldogs", 'Big South'], 2029: ['UAPB', 'Arkansas-Pine Bluff', 'Golden Lions', 'SWAC', 'AR-Pine Bluff'], 357: ['AMCC', 'Texas A&M-Corpus Christi', 'Islanders', 'Southland', 'Texas A&M-CC'], 2460: ['UNI', 'Northern Iowa', 'Panthers', 'Missouri Valley'], 46: ['GTWN', 'Georgetown', 'Hoyas', 'Big East'], 156: ['CREI', 'Creighton', 'Bluejays', 'Big East'] };
const MEN_ONLY = { 2250: ['GONZ', 'Gonzaga', 'Bulldogs', 'West Coast'], 2643: ['CIT', 'The Citadel', 'Bulldogs', 'Southern'] };
const WNAME = { 2633: 'Lady Volunteers', 2641: 'Lady Raiders', 62: 'Rainbow Wahine', 197: 'Cowgirls', 2569: 'Lady Bulldogs', 2010: 'Lady Bulldogs', 113: 'Minutewomen' };
const W_ID = { 2507: '92507', 46: '90046' }, W_ABBR = { 90046: 'GU' };
const CONFNAME = { SEC: 'Southeastern Conference', ACC: 'Atlantic Coast Conference', 'Big Ten': 'Big Ten Conference', 'Big 12': 'Big 12 Conference', 'Big East': 'Big East Conference', American: 'American Athletic Conference' };
Object.entries(COL).forEach(([id, [abbr, loc, nick, conf, short]]) => { T.ncaam[id] = { id, abbr, loc, nick, conf, short: short || loc };
  const wid = W_ID[id] || id; T.ncaaw[wid] = { id: wid, abbr: W_ABBR[wid] || abbr, loc, nick: WNAME[id] || nick, conf, short: short || loc }; });
Object.entries(MEN_ONLY).forEach(([id, [abbr, loc, nick, conf]]) => { T.ncaam[id] = { id, abbr, loc, nick, conf, short: loc }; });
T.ncaaw['156'] = { id: '156', abbr: 'STONE', loc: 'Stonehill', nick: 'Skyhawks', conf: 'Northeast', short: 'Stonehill' };   // two schools under one id
const college = lk => /^ncaa/.test(lk), K = { nba: '1', wnba: '2', ncaam: '3', ncaaw: '4' };
const logoOf = (lk, t) => (college(lk) ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${t.id}.png` : `https://a.espncdn.com/i/teamlogos/${lk}/500/${t.abbr.toLowerCase()}.png`);
const espnTeam = (lk, id, kind = 'list') => { const t = T[lk][id]; const o = { id, abbreviation: t.abbr, location: t.loc, name: t.nick, displayName: `${t.loc} ${t.nick}`, color: '224488', alternateColor: 'ffffff' };
  if (kind !== 'own') o.shortDisplayName = college(lk) ? t.short : t.nick; const lg = logoOf(lk, t); if (kind === 'list') o.logos = [{ href: lg, rel: ['full', 'default'] }]; else o.logo = lg; return o; };

/* ---------- records, ranks, opponents ---------- */
const REC = { ncaam: { 2579: [7, 1], 30: [8, 1], 2633: [6, 2], 251: [5, 3], 150: [7, 2], 153: [6, 3], 41: [5, 4], 2390: [4, 4], 264: [3, 5] },
  ncaaw: { 2579: [10, 0], 30: [9, 2], 2633: [4, 4], 251: [11, 1], 150: [8, 3], 153: [9, 1], 41: [12, 0], 2390: [6, 1], 264: [7, 3] },
  nba: { 13: [17, 5], 12: [9, 13], 25: [11, 11], 14: [14, 7], 27: [4, 17], 18: [13, 8], 5: [15, 6], 2: [12, 9], 4: [8, 12] }, wnba: { 6: [21, 23], 9: [26, 18], 16: [14, 30], 17: [31, 13] } };
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };
const recOf = (lk, id) => { if (REC[lk][id]) return REC[lk][id]; const h = hash(lk + id); if (!college(lk)) { const w = 4 + h % 15; return [w, (lk === 'wnba' ? 44 : 22) - w]; } return [2 + h % 7, 1 + (h >> 3) % 4]; };
const RANK = { ncaaw: { 2579: 1, 41: 2, 251: 3, 26: 4, 30: 6 }, ncaam: { 150: 5, 2305: 2, 12: 1, 96: 9, 153: 14 } };
const NEXT = { ncaam: { 2579: '2710', 30: '264', 2633: '251', 251: '249', 150: '153', 153: '150', 41: '258', 2390: '151', 264: '30', 25: '24' },
  ncaaw: { 2579: '251', 30: '41', 2633: '153', 251: '2579', 150: '2390', 153: '2633', 41: '30', 2390: '150', 264: '324' }, nba: { 13: '25', 12: '14', 25: '13', 14: '12', 27: '18', 18: '27', 5: '14', 2: '4' }, wnba: {} };
const at = (day, hhmmZ) => `${addDays(ANCHOR, day + 1)}T${hhmmZ}Z`;   // an evening game, Central day ANCHOR+day, written in UTC (the next UTC day)
function addDays(ymd, n) { const [y, m, d] = ymd.split('-').map(Number); return new RealDate(RealDate.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); }
const compact = ymd => ymd.replace(/-/g, '');

/* ---------- games ---------- */
const GAMES = {};   // id -> {lk, id, home, away, iso, st, score:[h, a], tv, period, clock}
const game = (lk, id, home, away, iso, st, o = {}) => (GAMES[id] = Object.assign({ lk, id, home, away, iso, st }, o));
/* today, Dec 4 (8:40 PM Central on the frozen clock) */
game('nba', '1901', '13', '25', at(0, '01:30'), 'in', { score: [78, 74], period: 3, clock: '4:39', tv: ['ESPN'] });
game('nba', '1902', '14', '12', at(0, '03:30'), 'pre', { tv: ['NBA TV'] });
game('nba', '1903', '18', '27', at(0, '00:00'), 'post', { score: [118, 104] });
game('nba', '1904', '2', '4', at(0, '03:00'), 'pre', { tv: ['ESPN'], local: ['NBC Sports Boston'] });
game('ncaam', '3901', '251', '249', at(0, '03:00'), 'pre', { tv: ['Longhorn Network'] });
game('ncaam', '3902', '150', '153', at(0, '03:30'), 'pre', { tv: ['ESPN2'] });
game('ncaaw', '4901', '41', '30', at(0, '02:00'), 'in', { score: [51, 47], period: 3, clock: '6:12', tv: ['FOX'] });
game('ncaaw', '4902', '2579', '251', at(0, '03:00'), 'pre', { tv: ['SEC Network'] });
/* last night, Dec 3 */
game('nba', '1801', '13', '3', at(-1, '03:30'), 'post', { score: [129, 123] });
game('nba', '1802', '24', '6', at(-1, '01:00'), 'post', { score: [129, 122] });
game('nba', '1803', '20', '1', at(-1, '00:30'), 'post', { score: [98, 107] });
game('ncaaw', '4801', '87', '2390', at(-1, '00:00'), 'post', { score: [88, 71] });
/* tomorrow, Dec 5 */
game('nba', '1951', '9', '21', at(1, '03:00'), 'pre', { tv: ['ABC'] });
game('ncaam', '3951', '96', '2305', at(1, '01:00'), 'pre', { tv: ['CBS'] });
const onDay = ymd => Object.values(GAMES).filter(g => g.iso.slice(0, 10) === addDays(ymd, 1));
function scheduleIds(lk, id) {
  const mine = Object.values(GAMES).filter(g => g.lk === lk && (g.home === id || g.away === id) && (!g.own || g.own === id)).map(g => g.id);   // a filler game belongs to the schedule that made it
  const opps = Object.keys(T[lk]).filter(x => x !== id), opp = n => opps[(hash(id) + n * 7) % opps.length];
  const nx = NEXT[lk][id] || opp(9); const hasToday = mine.some(gid => GAMES[gid].iso.slice(0, 10) === addDays(ANCHOR, 1)), hasYday = mine.some(gid => GAMES[gid].iso.slice(0, 10) === ANCHOR);
  [[-9, opp(1)], [-6, opp(2)], hasYday ? null : [-3, opp(3)], hasToday ? null : [2, nx], [5, hasToday ? nx : opp(5)], [8, opp(6)]].filter(Boolean).forEach(([d, o], n) => {
    const gid = `${K[lk]}${id}${n}`; if (GAMES[gid]) { mine.push(gid); return; } const home = (hash(id) + n) % 2 === 0; const done = d < 0;
    game(lk, gid, home ? id : o, home ? o : id, at(d, '01:00'), done ? 'post' : 'pre', Object.assign({ own: id }, done ? { score: [80 + hash(gid) % 25, 68 + hash(gid + 'a') % 25] } : {})); mine.push(gid); });
  return [...new Set(mine)].sort((a, b) => (GAMES[a].iso < GAMES[b].iso ? -1 : 1));
}
const rec = (lk, id) => { const [w, l] = recOf(lk, id); return `${w}-${l}`; };
function comp(g, side) {
  const id = side === 'home' ? g.home : g.away; const sc = g.score ? g.score[side === 'home' ? 0 : 1] : null; const rk = (RANK[g.lk] || {})[id];
  return { id, homeAway: side, team: espnTeam(g.lk, id, 'board'), score: sc == null ? '0' : String(sc), winner: g.st === 'post' ? (side === 'home' ? g.score[0] > g.score[1] : g.score[1] > g.score[0]) : undefined, records: [{ summary: rec(g.lk, id) }], curatedRank: rk ? { current: rk } : undefined };
}
function event(g) {
  const type = g.st === 'in' ? { state: 'in', name: 'STATUS_IN_PROGRESS', completed: false, shortDetail: `${g.clock} - ${g.period}rd`, detail: `${g.clock} - ${g.period}rd Quarter` } : g.st === 'post' ? { state: 'post', name: 'STATUS_FINAL', completed: true, shortDetail: 'Final', detail: 'Final' } : { state: 'pre', name: 'STATUS_SCHEDULED', completed: false, shortDetail: 'Scheduled', detail: 'Scheduled' };
  const bc = [...(g.tv || []).map(n => ({ market: 'national', names: [n] })), ...(g.local || []).map(n => ({ market: 'home', names: [n] }))];
  return { id: g.id, date: g.iso, season: { type: 2, year: 2027 }, competitions: [{ id: g.id, date: g.iso, timeValid: true, neutralSite: false, conferenceCompetition: false, competitors: [comp(g, 'home'), comp(g, 'away')], status: { type, period: g.period || 0, displayClock: g.clock || '0:00' }, broadcasts: bc, notes: [] }] };
}
/* ---------- standings and polls ---------- */
const stat = (name, value, dv) => ({ name, value, displayValue: dv == null ? String(value) : dv });
function entry(lk, id, w, l, seed, top) {
  const pf = 70 + hash(id) % 15 + (college(lk) ? 0 : 38), pa = pf - (w - l) * (college(lk) ? 1.6 : 0.6), gp = w + l;
  const s = [stat('wins', w), stat('losses', l), stat('winPercent', gp ? w / gp : 0, gp ? (w / gp).toFixed(3).replace(/^0/, '') : '.000'), stat('gamesBehind', 0, top ? (((top[0] - w) + (l - top[1])) / 2 || '-') + '' : '-'), stat('streak', 0, w >= l ? 'W2' : 'L1'), stat('playoffSeed', seed), stat('avgPointsFor', pf), stat('avgPointsAgainst', +pa.toFixed(1))];
  if (college(lk)) s.push(stat('differential', Math.round((pf - pa) * gp))); else s.push(stat('differential', +(pf - pa).toFixed(1)));
  return { team: espnTeam(lk, id), stats: s };
}
function standings(lk) {
  const groups = {}; Object.values(T[lk]).forEach(t => { (groups[t.conf] = groups[t.conf] || []).push(t.id); });
  return { seasonDisplayName: '2026-27', children: Object.entries(groups).map(([c, ids]) => { const rs = ids.map(id => [id, ...recOf(lk, id)]).sort((a, b) => (b[1] - b[2]) - (a[1] - a[2]) || b[1] - a[1]);
    const name = college(lk) ? (CONFNAME[c] || c) : c === 'E' ? 'Eastern Conference' : 'Western Conference'; const abbr = college(lk) ? c : c === 'E' ? 'East' : 'West';
    return { name, abbreviation: abbr, standings: { entries: rs.map(([id, w, l], i) => entry(lk, id, w, l, i + 1, [rs[0][1], rs[0][2]])) } }; }) };
}
const poll = lk => ({ rankings: [{ name: 'AP Top 25', headline: 'Week 5', ranks: Object.entries(RANK[lk]).sort((a, b) => a[1] - b[1]).map(([id, r]) => { const t = T[lk][id]; return { current: r, previous: r, trend: '-', team: { id, location: t.loc, name: t.nick, nickname: t.short, abbreviation: t.abbr, logos: [{ href: logoOf(lk, t) }] }, recordSummary: rec(lk, id), points: 1500 - r * 50, firstPlaceVotes: r === 1 ? 40 : 0 }; }) }] });

/* ---------- players: the league list gives each team its players ---------- */
const hubOf = (lk, abbr) => ((LEAD.leagues[lk] || {}).players || []).filter(p => String(p.team).toUpperCase() === String(abbr).toUpperCase());
const teamByAbbr = (lk, abbr) => Object.values(T[lk]).find(t => t.abbr === abbr);
function roster(lk, id) { const t = T[lk][id]; if (!t) return { athletes: [], coach: [] }; return { team: espnTeam(lk, id, 'own'), coach: [{ firstName: 'Pat', lastName: `Coach${hash(id) % 90}` }], athletes: hubOf(lk, t.abbr).map((p, i) => ({ id: p.id, displayName: p.n, firstName: p.n.split(' ')[0], lastName: p.n.split(' ').slice(1).join(' '), jersey: String(i + 1), position: { abbreviation: p.pos }, displayHeight: `6' ${5 + i % 6}"`, displayWeight: `${190 + i * 5} lbs`, age: p.age || 22, headshot: p.img ? { href: p.img } : undefined, experience: { years: 1 + i % 4, displayValue: ['Freshman', 'Sophomore', 'Junior', 'Senior'][i % 4] } })) }; }
/* injuries: real names from the league list, invented statuses */
function injuries(lk) {
  if (lk !== 'nba') return { injuries: [] };
  const one = (abbr, n, status, type, side, ret, comment) => { const p = typeof n === 'string' ? hubOf('nba', abbr).find(x => x.n === n) : hubOf('nba', abbr)[n]; return p && { status, date: `${addDays(ANCHOR, -10 - (typeof n === 'number' ? n : 4))}T18:00Z`, athlete: { id: p.id, displayName: p.n, headshot: { href: p.img }, position: { abbreviation: p.pos }, links: [] }, details: { type, side, returnDate: ret }, shortComment: comment }; };
  const list = [['LAL', 1, 'Out', 'Hamstring', 'Left', addDays(ANCHOR, 9), 'Reaves will miss at least another week.'], ['LAL', 3, 'Day-To-Day', 'Ankle', 'Right', null, 'Day to day with a sprained ankle.'], ['OKC', 'Jalen Williams', 'Out', 'Leg', 'Left', '2027-03-02', 'Recovering from left ankle surgery.'],
    ['BOS', 0, 'Out For Season', 'Achilles', 'Right', '2027-10-20', 'Torn Achilles.'], ['DAL', 1, 'Out', 'Knee', 'Left', addDays(ANCHOR, 20), 'Knee surgery.'], ['MIA', 3, 'Day-To-Day', 'Rest', 'Not Specified', null, 'Rest.'], ['NY', 2, 'Questionable', 'Back', 'Not Specified', addDays(ANCHOR, 1), 'Back spasms.'], ['LAC', 1, 'Doubtful', 'Hip', 'Right', addDays(ANCHOR, 3), 'Hip soreness.']];
  const by = {}; list.forEach(([abbr, n, ...r]) => { const t = teamByAbbr('nba', abbr), x = one(abbr, n, ...r); if (!x) return; (by[t.id] = by[t.id] || { id: t.id, displayName: `${t.loc} ${t.nick}`, injuries: [] }).injuries.push(x); });
  return { injuries: Object.values(by) };
}
/* a game summary: header, a box score from the league list for a played game, a predictor before tip */
const LABELS = ['MIN', 'FG', '3PT', 'FT', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-', 'PTS'];
function summary(lk, gid) {
  const g = GAMES[gid]; if (!g) return null; const ev = event(g); const c = ev.competitions[0];
  const out = { header: { id: gid, season: { year: 2027, type: 2 }, competitions: [Object.assign({}, c, { competitors: c.competitors.map(x => Object.assign({}, x, { team: espnTeam(lk, x.id, 'list'), record: [{ type: 'total', summary: rec(lk, x.id) }] })) })] }, gameInfo: { venue: { fullName: `${T[lk][g.home].loc} Arena`, address: { city: T[lk][g.home].loc } } }, boxscore: { teams: [], players: [] }, plays: [], leaders: [], injuries: [], winprobability: [] };
  if (g.st === 'pre') { out.predictor = { homeTeam: { gameProjection: String(50 + (recOf(lk, g.home)[0] - recOf(lk, g.away)[0]) * 2.5 + 3) } }; return out; }
  const f = g.st === 'in' ? 0.7 : 1;
  ['home', 'away'].forEach((side, si) => { const id = g[side], t = T[lk][id], ps = hubOf(lk, t.abbr).slice(0, 9), pts = g.score[si];
    const sum = ps.reduce((a, p) => a + (p.s.pts || 0), 0) || 1; let given = 0;
    const ath = ps.map((p, i) => { const s = p.s, k = pts / sum; const pp = i === ps.length - 1 ? Math.max(0, pts - given) : Math.round(s.pts * k); given += pp; const fga = Math.max(1, Math.round(s.fga * k * f)), fgm = Math.min(fga, Math.round(fga * (s.fg || 45) / 100)), tpa = Math.round((s.tpa || 0) * k * f), tpm = Math.min(tpa, Math.round(tpa * (s.tp || 33) / 100)), fta = Math.round((s.fta || 0) * k * f), ftm = Math.min(fta, Math.round(fta * (s.ft || 75) / 100));
      return { athlete: { id: p.id, displayName: p.n, headshot: { href: p.img }, position: { abbreviation: p.pos } }, starter: i < 5, didNotPlay: false, stats: [String(Math.round(s.min * f)), `${fgm}-${fga}`, `${tpm}-${tpa}`, `${ftm}-${fta}`, '1', String(Math.round(s.reb * f) - 1), String(Math.round(s.reb * f)), String(Math.round(s.ast * f)), String(Math.round(s.stl * f)), String(Math.round(s.blk * f)), String(Math.round(s.to * f)), '2', String(si ? -5 : 5), String(pp)] }; });
    const tot = k => ath.reduce((a, x) => { const v = x.stats[LABELS.indexOf(k)]; if (/-/.test(v) && k !== '+/-') { const [m, n] = v.split('-').map(Number); return [a[0] + m, a[1] + n]; } return [a[0] + (+v || 0), 0]; }, [0, 0]);
    const ma = k => tot(k).join('-'), pc = k => { const [m, n] = tot(k); return n ? (100 * m / n).toFixed(1) : '0'; };
    out.boxscore.players.push({ team: { id }, statistics: [{ labels: LABELS, athletes: ath, totals: LABELS.map(l => (['FG', '3PT', 'FT'].includes(l) ? ma(l) : l === 'MIN' ? '240' : String(tot(l)[0]))) }] });
    out.boxscore.teams.push({ team: { id }, statistics: [{ name: 'fieldGoalsMade-fieldGoalsAttempted', displayValue: ma('FG') }, { name: 'fieldGoalPct', displayValue: pc('FG') }, { name: 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', displayValue: ma('3PT') }, { name: 'threePointFieldGoalPct', displayValue: pc('3PT') }, { name: 'freeThrowsMade-freeThrowsAttempted', displayValue: ma('FT') }, { name: 'totalRebounds', displayValue: String(tot('REB')[0]) }, { name: 'assists', displayValue: String(tot('AST')[0]) }, { name: 'turnovers', displayValue: String(tot('TO')[0]) }] }); });
  if (g.st === 'in') out.winprobability = [{ homeWinPercentage: 0.5, playId: '1' }, { homeWinPercentage: 0.61, playId: '2' }];
  return out;
}
/* player bios and careers */
const BIO = { 1966: { dateOfBirth: '1984-12-30T08:00Z', age: 41, displayHeight: "6' 9\"", displayWeight: '250 lbs', birthPlace: { city: 'Akron', state: 'OH' }, displayDraft: '2003: Rd 1, Pk 1 (CLE)', experience: { years: 23 }, college: null },
  3975: { dateOfBirth: '1988-03-14T08:00Z', age: 38, displayHeight: "6' 2\"", displayWeight: '185 lbs', birthPlace: { city: 'Akron', state: 'OH' }, displayDraft: '2009: Rd 1, Pk 7 (GS)', experience: { years: 17 }, college: { name: 'Davidson' } },
  5104157: { dateOfBirth: '2004-01-04T08:00Z', age: 22, displayHeight: "7' 4\"", displayWeight: '235 lbs', birthPlace: { city: 'Le Chesnay', country: 'France' }, displayDraft: '2023: Rd 1, Pk 1 (SA)', experience: { years: 3 } } };
function athlete(lk, id) {
  const p = ((LEAD.leagues[lk] || {}).players || []).find(x => x.id === String(id)); if (!p) return null; const t = teamByAbbr(lk, p.team);
  return { athlete: Object.assign({ id: String(id), displayName: p.n, firstName: p.n.split(' ')[0], lastName: p.n.split(' ').slice(1).join(' '), headshot: p.img ? { href: p.img } : undefined, position: { abbreviation: p.pos, displayName: { G: 'Guard', F: 'Forward', C: 'Center' }[p.pos] || p.pos }, team: t ? espnTeam(lk, t.id, 'own') : undefined, injuries: [], displayHeight: `6' ${3 + hash(id) % 7}"`, displayWeight: `${185 + hash(id) % 50} lbs`, age: p.age || 21 }, BIO[id] || {}) };
}
function careerStats(lk, id) {
  const p = ((LEAD.leagues[lk] || {}).players || []).find(x => x.id === String(id)); if (!p) return null; const seasons = id === '1966' ? 23 : 1 + hash(id) % 6;
  const labels = ['GP', 'GS', 'MIN', 'FG', 'FG%', '3PT', '3P%', 'FT', 'FT%', 'OR', 'DR', 'REB', 'AST', 'BLK', 'STL', 'PF', 'TO', 'PTS'];
  const per = s => ['70', '70', String(s.min), `${s.fgm}-${s.fga}`, String(s.fg), `${s.tpm}-${s.tpa}`, String(s.tp), `${s.ftm}-${s.fta}`, String(s.ft), '1.0', '5.0', String(s.reb), String(s.ast), String(s.blk), String(s.stl), String(s.pf), String(s.to), String(s.pts)];
  const pts = id === '1966' ? 43021 : Math.round(p.s.pts * 70 * seasons); const totals = ['1562', '1561', '59000', '15600-30500', '50.6', '2500-7000', '34.9', '9000-12200', '73.6', '1700', '9400', String(id === '1966' ? 11800 : Math.round(p.s.reb * 70 * seasons)), String(id === '1966' ? 11900 : Math.round(p.s.ast * 70 * seasons)), '1100', '2300', '2700', '5300', String(pts)];
  const rows = Array.from({ length: seasons }, (_, i) => ({ season: { year: 2027 - seasons + 1 + i, displayName: `${2026 - seasons + 1 + i}-${String(27 - seasons + 1 + i).padStart(2, '0')}` }, teamSlug: 'x', stats: per(p.s) }));
  return { categories: [{ name: 'averages', labels, statistics: rows, totals: per(Object.assign({}, p.s, { pts: id === '1966' ? 26.9 : p.s.pts })) }, { name: 'totals', labels, statistics: rows.map(r => Object.assign({}, r, { stats: per(p.s) })), totals }], teams: {} };
}
/* news, and one Wikipedia article for the personal-life questions */
const NEWS = { ncaam: ['Bradley holds off North Texas 71-64 in overtime', 'Texas A&M rolls past Rice', 'Texas tops Kansas 80-70 behind 22 from its freshman', 'Tennessee State stuns Belmont', 'Tennessee beats Syracuse by 12', "Kentucky's freshman scores 30", 'Miami (OH) stays unbeaten with win over Akron', 'Miami tops Florida State 70-61', 'Northern Iowa edges Drake', 'Iowa beats Iowa State in the Cy-Hawk game'],
  ncaaw: ['No. 1 South Carolina wins 77-65 at Duke', 'Texas women stay unbeaten in the SEC', 'Sarah Strong posts double-double as UConn rolls'], nba: ['Thunder win again', 'Lakers hold off the Pelicans 129-123', 'LeBron James passes another milestone'], wnba: ['Liberty sign a veteran guard'] };
const news = lk => ({ articles: (NEWS[lk] || []).map((h, i) => ({ id: String(i), headline: h, description: '', published: '2026-12-03T20:00:00Z', images: [] })) });
const WIKI_LBJ = "LeBron Raymone James Sr. (born December 30, 1984) is an American professional basketball player.\n== Early life ==\nJames was born in Akron, Ohio, to Gloria Marie James, who was 16 at the time of his birth.\n== Personal life ==\nJames married his high school sweetheart Savannah Brinson in 2013. They have three children: sons LeBron Jr. (born 2004) and Bryce (born 2007), and daughter Zhuri (born 2014). His son Bronny was selected in the 2024 NBA draft.\n";

/* ---------- the stand-in network ---------- */
const LKOF = [['womens-college-basketball', 'ncaaw'], ['mens-college-basketball', 'ncaam'], ['/wnba', 'wnba'], ['/nba', 'nba']];
const asked = [];
function answer(u) {
  const d = /\/data\/([\w.-]+\.json)/.exec(u); if (d && /rv\.local/.test(u)) return DATA[d[1]] || null;
  if (/wikipedia\.org/.test(u)) { if (/list=search/.test(u) && /lebron/i.test(decodeURIComponent(u))) return { query: { search: [{ title: 'LeBron James', snippet: 'American basketball player' }] } }; if (/prop=extracts/.test(u) && /LeBron/.test(decodeURIComponent(u))) return { query: { pages: { 1: { title: 'LeBron James', extract: WIKI_LBJ, pageprops: {} } } } }; return { query: { search: [] } }; }
  if (/wikidata/.test(u)) return { entities: {} };
  const lk = (LKOF.find(([p]) => u.includes(p)) || [])[1]; if (!lk) return null;
  let m;
  if (/\/scoreboard/.test(u)) { m = /dates=(\d{8})/.exec(u); const ymd = m ? `${m[1].slice(0, 4)}-${m[1].slice(4, 6)}-${m[1].slice(6)}` : ANCHOR; return { events: onDay(ymd).filter(g => g.lk === lk).map(event) }; }
  if (/\/standings/.test(u)) return /season=/.test(u) ? {} : standings(lk);
  if (/\/rankings/.test(u)) return college(lk) ? poll(lk) : null;
  if (/\/teams\?limit/.test(u)) return { sports: [{ leagues: [{ teams: Object.keys(T[lk]).map(id => ({ team: espnTeam(lk, id) })) }] }] };
  if ((m = /\/teams\/(\d+)\/schedule/.exec(u))) { const id = m[1]; if (!T[lk][id]) return null; return { team: Object.assign(espnTeam(lk, id, 'own'), { recordSummary: rec(lk, id) }), events: SCHED[lk + id].map(gid => event(GAMES[gid])) }; }
  if ((m = /\/teams\/(\d+)\/roster/.exec(u))) return /season=/.test(u) ? null : roster(lk, m[1]);
  if (/\/injuries/.test(u)) return injuries(lk);
  if ((m = /\/summary\?event=(\w+)/.exec(u))) return summary(lk, m[1]);
  if (/\/news/.test(u)) return news(lk);
  if ((m = /\/athletes\/(\d+)\/stats/.exec(u))) return careerStats(lk, m[1]);
  if ((m = /\/athletes\/(\d+)\/(overview|gamelog)/.exec(u))) return {};
  if ((m = /\/athletes\/(\d+)(\?|$)/.exec(u))) return /sports\.core/.test(u) ? null : athlete(lk, m[1]);
  return null;
}
Object.keys(T).forEach(lk => Object.keys(T[lk]).forEach(id => scheduleIds(lk, id)));   // every schedule up front, so the scoreboards never depend on the order of questions
const SCHED = {}; Object.keys(T).forEach(lk => Object.keys(T[lk]).forEach(id => { SCHED[lk + id] = scheduleIds(lk, id); }));
globalThis.fetch = async url => { url = String(url); const hit = answer(url); asked.push((hit ? '200 ' : '404 ') + url); return hit ? { ok: true, status: 200, headers: { get: () => null }, json: async () => clone(hit) } : { ok: false, status: 404, headers: { get: () => null }, json: async () => null }; };
for (const f of ['js/core.js', 'next/vm.js', 'next/search.js']) vm.runInThisContext(fs.readFileSync(path.join(REPO, f), 'utf8'), { filename: f });
const RV = globalThis.RV; RV.config.root = 'http://rv.local/'; RV.config.softMs = 2500;

/* ---------- run ---------- */
const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const out = {};
for (const [name, prof] of Object.entries(input.profiles)) {
  Object.keys(mem).forEach(k => { delete mem[k]; }); mem['hw:favs'] = JSON.stringify(prof.favs || {}); mem['hw:v5:players'] = JSON.stringify(prof.players || []);
  for (const c of input.queries.filter(x => (x.profile || 'follow') === name)) {
    const t0 = RealDate.now(); let v, err = null;
    try { v = await RV.search(c.q); } catch (e) { err = String(e && e.stack || e); }
    /* the game page's own win chance for the answer's game, so the test can hold the answer's percent to it */
    const ag = v && v.answer && v.answer.game; let page = null;
    if (ag && ag.id && ag.league) { try { const gp = await RV.game(ag.league, ag.id); page = gp && gp.winChance ? { homePct: gp.winChance.homePct, awayPct: gp.winChance.awayPct, homeId: gp.header && gp.header.home.id } : null; } catch (e) { page = null; } }
    out[c.id] = { q: c.q, ms: RealDate.now() - t0, err, v, page, check: v ? RV.check('search', v).filter(k => !k.ok) : null, strays: v ? RV.strays(v) : null };
  }
}
process.stdout.write(JSON.stringify(out));
