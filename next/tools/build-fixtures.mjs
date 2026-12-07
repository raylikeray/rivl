/* Builds next/fixtures/*.js.  Run from the repo root:  TZ=America/Chicago node next/tools/build-fixtures.mjs

   How: the app's real engine (config.js, js/core.js, js/rating.js) and next/vm.js are loaded into Node with the clock
   frozen at the anchor moment. fetch is replaced by a table of stand-in ESPN answers, and the app's own storage keys
   are filled with the fixture follows. Then the LIVE code path of every RV function is run, and what it returns is
   saved as the fixture. So a fixture is exactly what the live path produces when ESPN answers with the stand-ins.

   Where the stand-ins come from:
     real      tests/ui/gsum.json (an ESPN game summary captured Nov 9 2026, Lakers at Hawks),
               tests/ui/pw/brunson-stats.json (ESPN career stats), and data/*.json (leaders, recruits, unrivaled,
               feed, stories, night) trimmed for size.
     built     everything else ESPN-shaped (scoreboards, schedules, rosters, standings, player bios and game logs)
               is put together here from those real files plus invented scores and dates. See README.md. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), NEXT = path.join(HERE, '..'), REPO = path.join(NEXT, '..');
const read = p => JSON.parse(fs.readFileSync(path.join(REPO, p), 'utf8'));
const clone = v => JSON.parse(JSON.stringify(v));

/* ---------- the frozen clock ---------- */
const ANCHOR = '2026-12-04', NOW = Date.parse('2026-12-05T02:40:00Z');   // 8:40 PM Central on the anchor day
const RealDate = Date;
class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
globalThis.Date = FakeDate;

/* ---------- a browser-like floor for the engine ---------- */
const mem = {};
globalThis.window = globalThis;
globalThis.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
const NET = {}, asked = [];
const lookup = url => { if (NET[url]) return NET[url]; const m = /\/data\/([\w.-]+\.json)/.exec(url); return m ? (m[1] === 'leaders.json' ? LEAD : DATA[m[1]] || null) : null; };   // the full league list while building, so the rating has last season to work with
globalThis.fetch = async url => { url = String(url); const hit = lookup(url); asked.push((hit ? '200 ' : '404 ') + url.replace(/\?v=\d+$/, '')); return hit ? { ok: true, status: 200, headers: { get: () => null }, json: async () => clone(hit) } : { ok: false, status: 404, headers: { get: () => null }, json: async () => null }; };
globalThis.HW = require(path.join(REPO, 'config.js'));
for (const f of ['js/core.js', 'js/rating.js', 'next/vm.js', 'next/search.js']) vm.runInThisContext(fs.readFileSync(path.join(REPO, f), 'utf8'), { filename: f });
const { HW, RV } = globalThis; const L = HW.LEAGUES;
RV.config.root = 'http://rv.local/'; RV.config.softMs = 1500;
const SITE = lk => HW.API(L[lk]), V2 = lk => HW.API2(L[lk]), WEB = lk => HW.WEB(L[lk]);

/* ---------- real files ---------- */
const LEAD = read('data/leaders.json'), REC = read('data/recruits.json'), UNR = read('data/unrivaled.json'), FEED = read('data/feed.json'), STO = read('data/stories.json'), NIGHT = read('data/night.json');
const GSUM = read('tests/ui/gsum.json'), BRUNSON = read('tests/ui/pw/brunson-stats.json');
['news', 'standings', 'againstTheSpread', 'format', 'meta'].forEach(k => { delete GSUM[k]; });   // seasonseries is kept: RV.game reads it; round 11 F2: so is article (the recap story)
(GSUM.seasonseries || []).forEach(q => (q.events || []).forEach(e => (e.competitors || []).forEach(c => { if (c.team) { delete c.team.links; c.team.logos = (c.team.logos || []).slice(0, 2); } })));   // parts of the capture no view model reads
GSUM.videos.forEach(v => { delete v.geoRestrictions; delete v.deviceRestrictions; delete v.timeRestrictions; });

/* ---------- teams ---------- */
const NBA = `1 ATL Atlanta|Hawks c8102e fdb927 E;2 BOS Boston|Celtics 008348 ffffff E;3 NO New Orleans|Pelicans 0a2240 b4975a W;4 CHI Chicago|Bulls ce1141 000000 E;5 CLE Cleveland|Cavaliers 860038 bc945c E;6 DAL Dallas|Mavericks 0c479d bbc4ca W;7 DEN Denver|Nuggets 0e2240 fec524 W;8 DET Detroit|Pistons 1d428a c8102e E;9 GS Golden State|Warriors fdb927 1d428a W;10 HOU Houston|Rockets ce1141 000000 W;11 IND Indiana|Pacers 0c2340 ffd520 E;12 LAC LA|Clippers 12173f c8102e W;13 LAL Los Angeles|Lakers 5c2f83 fdb927 W;14 MIA Miami|Heat 98002e 000000 E;15 MIL Milwaukee|Bucks 00471b eee1c6 E;16 MIN Minnesota|Timberwolves 266092 79bc43 W;17 BKN Brooklyn|Nets 000000 ffffff E;18 NY New York|Knicks 1d428a f58426 E;19 ORL Orlando|Magic 0150b5 9ca0a3 E;20 PHI Philadelphia|76ers 1d428a e01234 E;21 PHX Phoenix|Suns 29127a e56020 W;22 POR Portland|Trail Blazers e03a3e 000000 W;23 SAC Sacramento|Kings 5a2d81 6a7a82 W;24 SA San Antonio|Spurs 000000 c4ced4 W;25 OKC Oklahoma City|Thunder 007ac1 ef3b24 W;26 UTAH Utah|Jazz 4e008e 79a3dc W;27 WSH Washington|Wizards e31837 002b5c E;28 TOR Toronto|Raptors d91244 000000 E;29 MEM Memphis|Grizzlies 5d76a9 12173f W;30 CHA Charlotte|Hornets 008ca8 1d1060 E`;
const T = { nba: {}, wnba: {}, ncaam: {}, ncaaw: {} };
NBA.split(';').forEach(s => { const m = /^(\d+) (\w+) (.+)\|(.+) (\w{6}) (\w{6}) ([EW])$/.exec(s); T.nba[m[1]] = { id: m[1], abbr: m[2], loc: m[3], nick: m[4], color: m[5], alt: m[6], conf: m[7], logo: `https://a.espncdn.com/i/teamlogos/nba/500/${m[2].toLowerCase()}.png` }; });
const col = (lk, id, abbr, loc, nick, color, alt, logo) => { T[lk][id] = { id, abbr, loc, nick, color, alt, logo: logo === false ? null : `https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png` }; };
col('ncaam', '150', 'DUKE', 'Duke', 'Blue Devils', '013088', 'ffffff'); col('ncaam', '25', 'CAL', 'California', 'Golden Bears', '031522', 'ffc423'); col('ncaam', '12', 'ARIZ', 'Arizona', 'Wildcats', '0c234b', 'ab0520');
col('ncaam', '24', 'STAN', 'Stanford', 'Cardinal', '8c1515', 'ffffff'); col('ncaam', '153', 'UNC', 'North Carolina', 'Tar Heels', '7bafd4', 'ffffff'); col('ncaam', '2305', 'KU', 'Kansas', 'Jayhawks', '0051ba', 'e8000d');
col('ncaam', '96', 'UK', 'Kentucky', 'Wildcats', '0033a0', 'ffffff'); col('ncaam', '228', 'CLEM', 'Clemson', 'Tigers', 'f56600', '522d80'); col('ncaam', '258', 'UVA', 'Virginia', 'Cavaliers', '232d4b', 'f84c1e');
col('ncaam', '2385', 'MERC', 'Mercyhurst', 'Lakers', '', '', false); col('ncaam', '2598', 'SFPA', 'Saint Francis', 'Red Flash', '', '', false); col('ncaam', '2168', 'DAY', 'Dayton', 'Flyers', '004b8d', 'd81e05');
col('ncaaw', '30', 'USC', 'USC', 'Trojans', '9e2237', 'ffcc00'); col('ncaaw', '41', 'CONN', 'UConn', 'Huskies', '0c2340', 'ffffff'); col('ncaaw', '2579', 'SC', 'South Carolina', 'Gamecocks', '73000a', 'ffffff');
col('ncaaw', '251', 'TEX', 'Texas', 'Longhorns', 'bf5700', 'ffffff'); col('ncaaw', '26', 'UCLA', 'UCLA', 'Bruins', '2774ae', 'ffd100'); col('ncaaw', '99', 'LSU', 'LSU', 'Tigers', '461d7c', 'fdd023'); col('ncaaw', '87', 'ND', 'Notre Dame', 'Fighting Irish', '0c2340', 'c99700');
/* for search: a school whose name starts two others', schools that share a word, and a second team for a followed school */
col('ncaam', '2579', 'SC', 'South Carolina', 'Gamecocks', '73000a', 'ffffff'); col('ncaam', '2630', 'UTM', 'UT Martin', 'Skyhawks', '0b2341', 'ff6700'); col('ncaaw', '150', 'DUKE', 'Duke', 'Blue Devils', '013088', 'ffffff'); col('ncaaw', '153', 'UNC', 'North Carolina', 'Tar Heels', '7bafd4', 'ffffff');
['ncaam', 'ncaaw'].forEach(lk => { col(lk, '2569', 'SCST', 'South Carolina State', lk === 'ncaaw' ? 'Lady Bulldogs' : 'Bulldogs', '841a2b', '1e4692'); col(lk, '2908', 'SCUP', 'South Carolina Upstate', 'Spartans', '00703c', '000000'); col(lk, '151', 'ECU', 'East Carolina', 'Pirates', '4b1869', 'f0907b'); col(lk, '324', 'CCU', 'Coastal Carolina', 'Chanticleers', '006f71', 'a27752'); });
T.wnba['17'] = { id: '17', abbr: 'LV', loc: 'Las Vegas', nick: 'Aces', color: 'a7a8aa', alt: '000000', logo: 'https://a.espncdn.com/i/teamlogos/wnba/500/lv.png' };
T.wnba['9'] = { id: '9', abbr: 'NY', loc: 'New York', nick: 'Liberty', color: '86cebc', alt: '000000', logo: 'https://a.espncdn.com/i/teamlogos/wnba/500/ny.png' };
const college = lk => /^ncaa/.test(lk);
/* A team as real ESPN sends it (checked Dec 5 2026), which differs by feed:
   'list'  teams?limit=500 and the game summary: shortDisplayName and a `logos` list (default, dark, scoreboard cuts), no `logo`
   'own'   the `team` of teams/{id}/roster and teams/{id}/schedule: one `logo` string, no `logos`, no shortDisplayName
   'board' a scoreboard competitor: shortDisplayName, a `logo` string (the NBA's is the scoreboard cut) and `logoDark` */
const espnTeam = (lk, id, kind = 'list') => { const t = T[lk][id]; const o = { id, abbreviation: t.abbr, location: t.loc, name: t.nick, displayName: `${t.loc} ${t.nick}` }; if (kind !== 'own') o.shortDisplayName = college(lk) ? t.loc : t.nick; if (t.color) { o.color = t.color; o.alternateColor = t.alt; }
  if (t.logo) { const dark = t.logo.replace('/500/', '/500-dark/'), cut = u => (college(lk) ? u : u.replace(/\/(500|500-dark)\//, '/$1/scoreboard/'));
    if (kind === 'list') o.logos = [{ href: t.logo, width: 500, height: 500, rel: ['full', 'default'] }, { href: dark, width: 500, height: 500, rel: ['full', 'dark'] }, { href: cut(t.logo), rel: ['full', 'scoreboard'] }, { href: cut(dark), rel: ['full', 'scoreboard', 'dark'] }];
    else if (kind === 'board') { o.logo = cut(t.logo); o.logoDark = cut(dark); } else o.logo = t.logo; }
  return o; };
['nba', 'wnba', 'ncaam', 'ncaaw'].forEach(lk => { NET[`${SITE(lk)}/teams?limit=500`] = { sports: [{ leagues: [{ teams: Object.keys(T[lk]).map(id => ({ team: espnTeam(lk, id) })) }] }] }; });

/* ---------- ESPN-shaped builders ---------- */
const REC0 = {};   // records printed on the cards
const comp = (lk, id, home, score, o = {}) => ({ id, homeAway: home ? 'home' : 'away', team: espnTeam(lk, id, 'board'), score: score == null ? '0' : String(score)   /* ESPN's scoreboard sends "0", not nothing, for a game that has not started */, winner: o.winner, records: REC0[lk + id] ? [{ summary: REC0[lk + id] }] : [], curatedRank: o.rank ? { current: o.rank } : undefined, linescores: o.lines ? o.lines.map(v => ({ value: v, displayValue: String(v) })) : undefined });
function event(lk, id, home, away, iso, st, o = {}) {
  const type = st === 'in' ? { state: 'in', name: 'STATUS_IN_PROGRESS', completed: false, shortDetail: o.detail, detail: o.detail } : st === 'post' ? { state: 'post', name: 'STATUS_FINAL', completed: true, shortDetail: o.detail || 'Final', detail: o.detail || 'Final' } : { state: 'pre', name: 'STATUS_SCHEDULED', completed: false, shortDetail: 'Scheduled', detail: 'Scheduled' };
  const hs = o.score ? o.score[0] : null, as = o.score ? o.score[1] : null;
  return { id, date: iso, season: { type: 2, year: 2027 }, competitions: [{ id, date: iso, timeValid: o.timeValid !== false, neutralSite: !!o.neutral, conferenceCompetition: !!o.conf,
    competitors: [comp(lk, home, true, hs, { winner: st === 'post' ? hs > as : undefined, rank: o.hr, lines: o.hl }), comp(lk, away, false, as, { winner: st === 'post' ? as > hs : undefined, rank: o.ar, lines: o.al })],
    status: { type, period: o.period || 0, displayClock: o.clock || '0:00' }, venue: o.venue ? { fullName: o.venue[0], address: { city: o.venue[1], state: o.venue[2] } } : undefined,
    broadcasts: o.tv ? [{ market: 'national', names: [o.tv] }] : [], notes: o.note ? [{ headline: o.note }] : [], odds: o.spread ? [{ provider: { name: 'ESPN BET' }, details: o.spread, overUnder: o.total || 150 }] : [] }] };
}
const at = (day, hhmm) => new RealDate(`${RV._util.addDays(ANCHOR, day)}T${hhmm}:00-06:00`).toISOString().replace('.000Z', 'Z');   // a Central clock time, day relative to the anchor
const ymdc = d => RV._util.addDays(ANCHOR, d).replace(/-/g, '');
const stat = (name, value, extra) => Object.assign({ name, value, displayValue: String(value) }, extra || {});
function entry(lk, id, w, l, o = {}) {
  const gp = w + l, pf = o.pf || 0, pa = o.pa || 0; const stats = [stat('wins', w), stat('losses', l), stat('winPercent', gp ? w / gp : 0, { displayValue: gp ? (w / gp).toFixed(3).replace(/^0/, '') : '.000' }), stat('gamesBehind', o.gb || 0, { displayValue: o.gb ? String(o.gb) : '-' }), stat('streak', 0, { displayValue: o.strk || 'W1' }), stat('playoffSeed', o.seed || 0),
    { name: 'Home', displayName: 'Home', displayValue: o.home || '0-0' }, { name: 'Road', displayName: 'Road', displayValue: o.road || '0-0' }, { name: 'Last Ten Games', displayName: 'Last Ten Games', displayValue: o.l10 || '' }, { name: 'vs. Conf.', displayName: 'vs. Conf.', displayValue: o.conf || '0-0' }];
  if (o.total) { stats.push(stat('pointsFor', Math.round(pf * gp)), stat('pointsAgainst', Math.round(pa * gp)), stat('differential', Math.round((pf - pa) * gp))); if (!o.noAvg) stats.push(stat('avgPointsFor', pf), stat('avgPointsAgainst', pa)); }   // the college feed: differential is the season total
  else stats.push(stat('avgPointsFor', pf), stat('avgPointsAgainst', pa), stat('differential', +(pf - pa).toFixed(1)));
  return { team: espnTeam(lk, id), stats };
}

/* ---------- standings ---------- */
const hubTeam = (lk, abbr) => LEAD.leagues[lk].players.filter(p => p.team === abbr);
{ const rows = Object.values(T.nba).map(t => { const gp = Math.max(18, ...hubTeam('nba', t.abbr).map(p => p.s.gp || 0)); const w = Math.round((LEAD.leagues.nba.win[t.abbr] ?? 0.5) * gp); const ppg = hubTeam('nba', t.abbr).reduce((a, p) => a + (p.s.pts || 0) * (p.s.gp || 0), 0) / gp; return { t, w, l: gp - w, ppg: +ppg.toFixed(1) }; });
  const group = c => { const rs = rows.filter(r => r.t.conf === c).sort((a, b) => (b.w - b.l) - (a.w - a.l)); const top = rs[0];
    return { name: c === 'E' ? 'Eastern Conference' : 'Western Conference', abbreviation: c === 'E' ? 'East' : 'West', standings: { entries: rs.map((r, i) => { const mg = +(((r.w / (r.w + r.l)) - 0.5) * 22).toFixed(1); const hw = Math.ceil(r.w * 0.56), hl = Math.floor(r.l * 0.44); REC0['nba' + r.t.id] = `${r.w}-${r.l}`;
      return entry('nba', r.t.id, r.w, r.l, { seed: i + 1, gb: ((top.w - r.w) + (r.l - top.l)) / 2, strk: (i * 7 + r.w) % 3 ? `W${1 + (r.w % 4)}` : `L${1 + (r.l % 3)}`, home: `${hw}-${hl}`, road: `${r.w - hw}-${r.l - hl}`, l10: `${Math.min(10, Math.round(r.w / (r.w + r.l) * 10))}-${10 - Math.min(10, Math.round(r.w / (r.w + r.l) * 10))}`, conf: `${Math.round(r.w * 0.6)}-${Math.round(r.l * 0.6)}`, pf: r.ppg, pa: +(r.ppg - mg).toFixed(1) }); }) } }; };
  NET[`${V2('nba')}/standings`] = { seasonDisplayName: '2026-27', children: [group('E'), group('W')] }; }
const confGroup = (lk, name, abbr, list) => ({ name, abbreviation: abbr, standings: { entries: list.map(([id, w, l, pf, pa, o], i) => { REC0[lk + id] = `${w}-${l}`; return entry(lk, id, w, l, Object.assign({ seed: i + 1, total: true, pf, pa, strk: w > l ? 'W' + Math.min(w, 4) : 'L1', l10: `${w}-${l}`, conf: '0-0' }, o || {})); }) } });
NET[`${V2('ncaam')}/standings?group=50&level=3`] = { seasonDisplayName: '2026-27', children: [confGroup('ncaam', 'Atlantic Coast Conference', 'ACC', [['150', 8, 1, 86.4, 67.3, { home: '5-0', road: '1-1' }], ['153', 7, 2, 82.1, 70.4], ['228', 7, 2, 76.9, 66.8, { noAvg: true }], ['258', 6, 3, 71.2, 64.0], ['25', 5, 4, 74.8, 73.9], ['24', 4, 5, 70.3, 72.6]]), confGroup('ncaam', 'Big 12 Conference', 'Big 12', [['12', 8, 0, 91.3, 68.1], ['2305', 7, 1, 84.0, 66.2]]), confGroup('ncaam', 'Southeastern Conference', 'SEC', [['96', 6, 2, 88.7, 74.5]])] };
NET[`${V2('ncaaw')}/standings?group=50&level=3`] = { seasonDisplayName: '2026-27', children: [confGroup('ncaaw', 'Big Ten Conference', 'Big Ten', [['26', 8, 0, 88.9, 58.2], ['30', 7, 2, 80.6, 63.1]]), confGroup('ncaaw', 'Southeastern Conference', 'SEC', [['2579', 9, 0, 92.4, 55.0], ['251', 8, 1, 86.3, 57.7], ['99', 8, 1, 95.1, 61.9]]), confGroup('ncaaw', 'Big East Conference', 'Big East', [['41', 9, 0, 90.2, 51.8]]), confGroup('ncaaw', 'Atlantic Coast Conference', 'ACC', [['87', 6, 2, 81.5, 66.0]])] };
const apRow = (lk, rank, id, rec, prev) => ({ current: rank, previous: prev ?? rank, trend: prev && prev !== rank ? String(prev - rank) : '-', team: { id, location: T[lk][id].loc, name: T[lk][id].nick, nickname: T[lk][id].loc, abbreviation: T[lk][id].abbr, logos: T[lk][id].logo ? [{ href: T[lk][id].logo }] : [] }, recordSummary: rec, points: 1500 - rank * 55, firstPlaceVotes: rank === 1 ? 48 : 0 });
NET[`${SITE('ncaam')}/rankings`] = { rankings: [{ name: 'AP Top 25', headline: 'Week 5', ranks: [apRow('ncaam', 1, '12', '8-0'), apRow('ncaam', 3, '150', '8-1', 2), apRow('ncaam', 5, '2305', '7-1', 6), apRow('ncaam', 9, '96', '6-2'), apRow('ncaam', 14, '153', '7-2', 17)] }] };
NET[`${SITE('ncaaw')}/rankings`] = { rankings: [{ name: 'AP Top 25', headline: 'Week 5', ranks: [apRow('ncaaw', 1, '41', '9-0'), apRow('ncaaw', 2, '2579', '9-0'), apRow('ncaaw', 3, '26', '8-0'), apRow('ncaaw', 5, '251', '8-1'), apRow('ncaaw', 7, '99', '8-1'), apRow('ncaaw', 8, '30', '7-2', 6)] }] };
REC0.wnba17 = '30-14'; REC0.ncaam2385 = '3-6'; REC0.ncaam2598 = '2-7'; REC0.ncaam2168 = '6-2';

/* ---------- game summaries: the real final, a live game cut from it, a hand-built pregame ---------- */
const G_FINAL = '401909952', G_LIVE = '401910201', G_PRE = '401910203', G_LAL_LAST = '401910081';
NET[`${SITE('nba')}/summary?event=${G_FINAL}`] = GSUM;
/* each highlight is tied to the play it shows: the named player's last make before the clip was published */
const CM = {};
GSUM.videos.forEach(v => { const who = v.headline.replace(/^Luka /, 'Luka Doncic ').split(/ (skies|gets|beats|somehow|fights|knocks)/)[0]; const pub = Date.parse(v.originalPublishDate);
  const assist = /pass/i.test(v.headline); const hit = GSUM.plays.filter(p => p.scoringPlay && p.wallclock && Date.parse(p.wallclock) <= pub && (assist ? new RegExp(`\\(${who} assists\\)`).test(p.text) : p.text.startsWith(who + ' makes'))).pop();
  if (hit) CM[v.id] = { v: 2, e: G_FINAL, p: String(hit.id), a: [String(hit.participants[0].athlete.id)], t: 'OnePlay', ts: pub }; });
function liveCut(d) {
  const o = clone(d); const cutI = o.plays.findIndex(p => p.period.number === 3 && /^4:\d\d$/.test(p.clock.displayValue)); const cut = o.plays[cutI]; const hc = o.header.competitions[0];
  o.plays = o.plays.slice(0, cutI + 1); const ids = new Set(o.plays.map(p => String(p.id))); o.winprobability = o.winprobability.filter(w => ids.has(String(w.playId)));
  o.videos = o.videos.filter(v => Date.parse(v.originalPublishDate) <= Date.parse(cut.wallclock)); o.header.id = G_LIVE; hc.id = G_LIVE; hc.date = at(0, '18:30');
  hc.status = { type: { id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false, description: 'In Progress', detail: `${cut.clock.displayValue} - 3rd Quarter`, shortDetail: `${cut.clock.displayValue} - 3rd` }, period: 3, displayClock: cut.clock.displayValue };
  hc.competitors.forEach(c => { const home = c.homeAway === 'home', fin = +c.score, now = home ? cut.homeScore : cut.awayScore, f = now / fin; c.winner = false; c.score = String(now);
    const q = [1, 2, 3].map(n => { const last = o.plays.filter(p => p.period.number <= n).pop(); return home ? last.homeScore : last.awayScore; }); c.linescores = [q[0], q[1] - q[0], q[2] - q[1]].map(v => ({ displayValue: String(v) }));
    const bp = o.boxscore.players.find(b => String(b.team.id) === String(c.team.id)), st = bp.statistics[0]; const scale = s => (/^\d+-\d+$/.test(s) ? s.split('-').map(x => Math.round(+x * f)).join('-') : /^[+-]?\d+$/.test(s) ? String(Math.round(+s * f)) : s);
    st.athletes.forEach(a => { a.stats = (a.stats || []).map(scale); }); st.totals = (st.totals || []).map(scale); st.totals[st.labels.indexOf('PTS')] = String(now);
    const bt = o.boxscore.teams.find(b => String(b.team.id) === String(c.team.id)); bt.statistics.forEach(s => { if (!/Pct$|Percentage/.test(s.name)) s.displayValue = scale(String(s.displayValue)); }); });
  hc.broadcasts = [{ market: { type: 'National' }, media: { shortName: 'ESPN' } }]; return o;
}
NET[`${SITE('nba')}/summary?event=${G_LIVE}`] = liveCut(GSUM);
const seasonLead = abbr => { const ps = hubTeam('nba', abbr); const top = k => ps.slice().sort((a, b) => b.s[k] - a.s[k])[0]; return [['points', 'Points', 'pts'], ['rebounds', 'Rebounds', 'reb'], ['assists', 'Assists', 'ast']].map(([name, displayName, k]) => { const p = top(k); return { name, displayName, leaders: [{ displayValue: String(p.s[k]), value: p.s[k], athlete: { id: p.id, displayName: p.n, shortName: p.sn, headshot: p.img ? { href: p.img } : null, position: { abbreviation: p.pos } } }] }; }); };
REC0.nba6 = REC0.nba6 || '9-11';
NET[`${SITE('nba')}/summary?event=${G_PRE}`] = { header: { id: G_PRE, season: { year: 2027, type: 2 }, competitions: [{ id: G_PRE, date: at(0, '19:30'), neutralSite: false, competitors: [{ homeAway: 'home', team: espnTeam('nba', '6'), record: [{ type: 'total', summary: REC0.nba6 }] }, { homeAway: 'away', team: espnTeam('nba', '25'), record: [{ type: 'total', summary: REC0.nba25 }] }],
  status: { type: { id: '1', name: 'STATUS_SCHEDULED', state: 'pre', completed: false, detail: 'Fri, December 4th at 8:30 PM EST', shortDetail: '12/4 - 8:30 PM EST' } }, broadcasts: [{ market: { type: 'National' }, media: { shortName: 'ESPN' } }] }] },
  gameInfo: { venue: { fullName: 'American Airlines Center', address: { city: 'Dallas', state: 'TX' } } }, boxscore: { teams: [], players: [] }, plays: [], videos: [], winprobability: [],
  leaders: [{ team: { id: '6' }, leaders: seasonLead('DAL') }, { team: { id: '25' }, leaders: seasonLead('OKC') }], injuries: [{ team: { id: '6' }, injuries: [{ status: 'Out', date: at(-2, '15:00'), athlete: (() => { const p = hubTeam('nba', 'DAL')[1]; return { id: p.id, displayName: p.n, headshot: { href: p.img }, position: { abbreviation: p.pos } }; })(), details: { type: 'Knee', side: 'Left', returnDate: RV._util.addDays(ANCHOR, 6) }, shortComment: 'Out through next week.' }] }, { team: { id: '25' }, injuries: [] }],
  rosters: [['6', 'DAL'], ['25', 'OKC']].map(([tid, ab]) => ({ team: { id: tid }, roster: hubTeam('nba', ab).slice(0, 8).map((p, i) => ({ starter: i < 5, athlete: { id: p.id, displayName: p.n, headshot: p.img ? { href: p.img } : undefined, position: { abbreviation: p.pos } } })) })),
  pickcenter: [{ provider: { name: 'ESPN BET' }, details: 'OKC -6.5', overUnder: 229.5, spread: 6.5, homeTeamOdds: { favorite: false, moneyLine: 215 }, awayTeamOdds: { favorite: true, moneyLine: -265 } }], predictor: { homeTeam: { gameProjection: '31.2' }, awayTeam: { gameProjection: '68.8' } } };

/* ---------- scoreboards for the anchor day ---------- */
const liveHc = NET[`${SITE('nba')}/summary?event=${G_LIVE}`].header.competitions[0]; const lv = s => liveHc.competitors.find(c => c.homeAway === s);
const NBA_BOARD = [
  event('nba', G_LIVE, '1', '13', at(0, '18:30'), 'in', { detail: liveHc.status.type.shortDetail, period: 3, clock: liveHc.status.displayClock, score: [+lv('home').score, +lv('away').score], hl: lv('home').linescores.map(x => +x.displayValue), al: lv('away').linescores.map(x => +x.displayValue), tv: 'ESPN', venue: ['State Farm Arena', 'Atlanta', 'GA'], spread: 'ATL -2.5', total: 233.5 }),
  event('nba', G_PRE, '6', '25', at(0, '19:30'), 'pre', { tv: 'ESPN', venue: ['American Airlines Center', 'Dallas', 'TX'], spread: 'OKC -6.5', total: 229.5 }),
  event('nba', '401910204', '9', '7', at(0, '21:00'), 'pre', { tv: 'Prime Video', venue: ['Chase Center', 'San Francisco', 'CA'], note: 'NBA Cup - Quarterfinal' }),
  event('nba', '401910205', '2', '18', at(0, '17:00'), 'post', { score: [118, 121], detail: 'Final/OT', hl: [28, 26, 30, 25, 9], al: [30, 27, 24, 28, 12], venue: ['TD Garden', 'Boston', 'MA'] }),
  event('nba', '401910206', '15', '14', at(0, '18:00'), 'pre', { timeValid: false, venue: ['Fiserv Forum', 'Milwaukee', 'WI'] })];
NET[`${SITE('nba')}/scoreboard?dates=${ymdc(0)}${L.nba.sbParams}`] = { events: NBA_BOARD };
const DUKE_TONIGHT = event('ncaam', '401820301', '12', '150', at(0, '20:00'), 'pre', { neutral: true, hr: 1, ar: 3, tv: 'ESPN', venue: ['Madison Square Garden', 'New York', 'NY'], note: 'Jimmy V Classic', spread: 'ARIZ -1.5', total: 158.5 });
const CAL_FINAL = event('ncaam', '401820302', '24', '25', at(0, '16:00'), 'post', { score: [68, 74], conf: true, hl: [31, 37], al: [36, 38], venue: ['Maples Pavilion', 'Stanford', 'CA'], tv: 'ACCN' });
NET[`${SITE('ncaam')}/scoreboard?dates=${ymdc(0)}${L.ncaam.sbParams}`] = { events: [DUKE_TONIGHT, CAL_FINAL,
  event('ncaam', '401820303', '2598', '2385', at(0, '18:00'), 'in', { detail: '7:41 - 1st', period: 1, clock: '7:41', score: [21, 24], hl: [21], al: [24], venue: ['DeGol Arena', 'Loretto', 'PA'] }),
  event('ncaam', '401820304', '2305', '96', at(0, '21:30'), 'pre', { hr: 5, ar: 9, tv: 'ESPN2', venue: ['Allen Fieldhouse', 'Lawrence', 'KS'] }),
  event('ncaam', '401820305', '2168', '258', at(0, '18:00'), 'post', { score: [61, 59], hl: [27, 34], al: [30, 29], venue: ['UD Arena', 'Dayton', 'OH'] })] };
const USC_FINAL = event('ncaaw', '401830401', '41', '30', at(0, '17:00'), 'post', { score: [79, 71], hr: 1, ar: 8, hl: [20, 19, 22, 18], al: [16, 21, 15, 19], tv: 'FOX', venue: ['Gampel Pavilion', 'Storrs', 'CT'] });
NET[`${SITE('ncaaw')}/scoreboard?dates=${ymdc(0)}${L.ncaaw.sbParams}`] = { events: [USC_FINAL, event('ncaaw', '401830402', '251', '2579', at(0, '20:30'), 'pre', { hr: 5, ar: 2, conf: true, tv: 'SECN', venue: ['Moody Center', 'Austin', 'TX'] })] };
NET[`${SITE('wnba')}/scoreboard?dates=${ymdc(0)}${L.wnba.sbParams}`] = { events: [] };
['nba', 'wnba', 'ncaam', 'ncaaw'].forEach(lk => { NET[`${SITE(lk)}/scoreboard?dates=${ymdc(3)}${L[lk].sbParams}`] = { events: [] }; });   // a quiet day, for the "nothing on" case

/* ---------- schedules and rosters ---------- */
const nightGame = id => { for (const D of NIGHT.lg.nba.days) for (const b of D.bp || []) if (b.e === id) return { d: D.d, b }; return null; };
const lalLast = nightGame(G_LAL_LAST), lalPrev = nightGame('401910064');   // real results from data/night.json
const nbaFinal = (ng, day) => event('nba', ng.b.e, ng.b.h.id, ng.b.a.id, at(day, '19:00'), 'post', { score: [ng.b.h.sc, ng.b.a.sc] });
const sched = (lk, id, events, rec) => { NET[`${SITE(lk)}/teams/${id}/schedule`] = { team: Object.assign(espnTeam(lk, id, 'own'), { recordSummary: rec || REC0[lk + id] || '' }), events }; };
sched('nba', '13', [event('nba', '401910031', '13', '23', at(-9, '21:30'), 'post', { score: [117, 104] }), event('nba', '401910048', '21', '13', at(-6, '20:00'), 'post', { score: [112, 115] }), nbaFinal(lalPrev, -4), nbaFinal(lalLast, -2), clone(NBA_BOARD[0]),
  event('nba', '401910220', '13', '7', at(2, '20:30'), 'pre', { tv: 'NBA TV' }), event('nba', '401910233', '13', '25', at(4, '21:00'), 'pre', { tv: 'ESPN' }), event('nba', '401910247', '26', '13', at(6, '20:00'), 'pre', {})]);
sched('ncaam', '150', [event('ncaam', '401820101', '150', '2168', at(-24, '19:00'), 'post', { score: [88, 61] }), event('ncaam', '401820119', '150', '2305', at(-17, '20:00'), 'post', { score: [78, 75], neutral: true, note: 'Champions Classic', venue: ['United Center', 'Chicago', 'IL'] }),
  event('ncaam', '401820140', '96', '150', at(-10, '18:30'), 'post', { score: [84, 80], hr: 9, ar: 2 }), event('ncaam', '401820161', '150', '228', at(-4, '19:00'), 'post', { score: [91, 70], conf: true }), clone(DUKE_TONIGHT),
  event('ncaam', '401820330', '150', '153', at(5, '18:00'), 'pre', { conf: true, tv: 'ESPN' }), event('ncaam', '401820351', '258', '150', at(8, '23:00'), 'pre', { conf: true, timeValid: false })   /* no time set: filed at midnight Eastern on Dec 13, which is still Dec 12 on a Central clock */]);
sched('ncaam', '25', [event('ncaam', '401820150', '25', '258', at(-6, '21:00'), 'post', { score: [66, 70], conf: true }), clone(CAL_FINAL), event('ncaam', '401820340', '25', '150', at(7, '21:00'), 'pre', { conf: true, tv: 'ACCN' })]);
sched('ncaaw', '30', [event('ncaaw', '401830320', '30', '26', at(-5, '21:00'), 'post', { score: [70, 77], conf: true, hr: 6, ar: 3 }), clone(USC_FINAL), event('ncaaw', '401830450', '30', '87', at(3, '15:00'), 'pre', { tv: 'NBC', neutral: true, venue: ['Crypto.com Arena', 'Los Angeles', 'CA'] })]);
sched('ncaaw', '2579', [event('ncaaw', '401830310', '2579', '99', at(-3, '19:00'), 'post', { score: [84, 73], conf: true, hr: 2, ar: 7 }), clone(NET[`${SITE('ncaaw')}/scoreboard?dates=${ymdc(0)}${L.ncaaw.sbParams}`].events[1])]);
sched('wnba', '17', [], '30-14');
sched('ncaam', '2385', [event('ncaam', '401820111', '2168', '2385', at(-12, '19:00'), 'post', { score: [81, 58] }), event('ncaam', '401820133', '2385', '2598', at(-7, '14:00'), 'post', { score: [70, 66], neutral: true }), clone(NET[`${SITE('ncaam')}/scoreboard?dates=${ymdc(0)}${L.ncaam.sbParams}`].events[2])]);
const rosterFrom = (lk, id, extra = []) => { const ps = hubTeam(lk, T[lk][id].abbr); NET[`${SITE(lk)}/teams/${id}/roster`] = { team: espnTeam(lk, id, 'own'), season: { year: 2027 }, athletes: [...ps.map((p, i) => Object.assign({ id: p.id, displayName: p.n, shortName: p.sn, jersey: String((i * 7 + 3) % 56), position: { abbreviation: p.pos }, displayHeight: `6' ${(i * 5) % 12}"`, displayWeight: `${185 + (i * 13) % 70} lbs`, age: p.age || null, experience: college(lk) ? { displayValue: ['Freshman', 'Sophomore', 'Junior', 'Senior'][i % 4] } : { years: i % 12 }, }, p.img ? { headshot: { href: p.img, alt: p.n } } : {})), ...extra] }; };   // real ESPN leaves `headshot` out altogether for a player with no picture
rosterFrom('nba', '13');
/* round 11: as ESPN sent them (Lakers roster and depth chart, read Nov and Sep 2026): the head coach, each player's
   birthplace country, and the depth chart's positions with athletes by rank (athletes are $refs, as in the real feed) */
{ const R = NET[`${SITE('nba')}/teams/13/roster`]; R.coach = [{ id: '3024', firstName: 'JJ', lastName: 'Redick', experience: 2 }];
  const C = { '3945274': 'Slovenia', '4278580': 'Georgia' }; const US = '5113969 5105817 4397014 4868423 4683774 4433599 4433136 4592691 3155535 4702972 5114350 4066457 4277811 5060631 3907498 4278077 4433137'.split(' ');
  R.athletes.forEach(a => { const c = C[a.id] || (US.includes(a.id) ? 'USA' : null); if (c) a.birthPlace = { country: c }; }); }
{ const ref = id => ({ $ref: `http://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/2027/athletes/${id}?lang=en&region=us` });
  const pos = (k, ab, name, ids) => [k, { position: { abbreviation: ab, displayName: name }, athletes: ids.map((id, i) => ({ athlete: ref(id), rank: i + 1 })) }];
  NET[`${HW.ESPN.core}sports/basketball/leagues/nba/seasons/2027/teams/13/depthcharts`] = { count: 1, items: [{ id: '1', name: 'Depth Chart', positions: Object.fromEntries([
    pos('pg', 'PG', 'Point Guard', ['3945274', '4277811', '4066457', '4397014', '4683774']),
    pos('sg', 'SG', 'Shooting Guard', ['4066457', '4277811', '5113969', '3907498', '4433137', '4397014', '4592691', '4683774', '4868423', '4897943', '4702972']),
    pos('sf', 'SF', 'Small Forward', ['4397014', '5113969', '3907498', '4433137', '4897943', '5060631', '4592691', '4868423', '4702972', '4433599', '5114350']),
    pos('pf', 'PF', 'Power Forward', ['4592691', '4278580', '4278077', '3907498', '4433137', '5060631', '4433599', '5114350']),
    pos('c', 'C', 'Center', ['4433136', '3155535', '4278580'])]) }] }; }
/* South Carolina women as the real roster feed read on Dec 5 2026: a flat list, three newcomers with no `headshot` key */
rosterFrom('ncaaw', '2579', ['Kelsi Andrews', 'Oliviyah Edwards', 'Kaeli Wynn'].map((n, i) => ({ id: String(5455223 + i), displayName: n, jersey: String(23 + i), position: { id: '2', name: 'Forward', displayName: 'Forward', abbreviation: 'F' }, experience: { years: 1, displayValue: 'Freshman', abbreviation: 'FR' } })));
NET[`${SITE('ncaaw')}/teams/2579/roster`].coach = [{ firstName: 'Dawn', lastName: 'Staley' }];   // round 11: the head coach
/* South Carolina men: not followed, last game yesterday, next game tomorrow (the case a search tile must get right) */
sched('ncaam', '2579', [event('ncaam', '401921821', '2579', '228', at(-1, '19:00'), 'post', { score: [77, 61] }), event('ncaam', '401921822', '2579', '2630', at(1, '11:00'), 'pre', { tv: 'SECN+' })], '7-1');
rosterFrom('ncaam', '150', [{ id: '5290011', displayName: 'Darren Okafor-Whitfield III', jersey: '44', position: { abbreviation: 'F' }, displayHeight: `6' 9"`, displayWeight: '230 lbs', experience: { displayValue: 'Freshman' } }, { id: '5290012', displayName: 'Sam Lee', jersey: '0', position: { abbreviation: 'G' }, displayHeight: `6' 1"`, displayWeight: '175 lbs', experience: { displayValue: 'Senior' } }]);
NET[`${SITE('ncaam')}/teams/150/roster`].coach = [{ firstName: 'Jon', lastName: 'Scheyer', experience: 4 }];   // round 11: the head coach, as the roster feed sends it
NET[`${SITE('ncaam')}/teams/2385/roster`] = { team: espnTeam('ncaam', '2385', 'own'), athletes: ['Jake Lemelman', 'Bernie Blunt Jr.', 'Mykolas Ivanauskas', 'Qadir Martin', 'Aidan Reichert', 'Shemani Fuller', 'Jeff Planutis'].map((n, i) => ({ id: String(5300100 + i), displayName: n, jersey: String(i + 1), position: { abbreviation: 'GGFFGCG'[i] }, displayHeight: `6' ${i + 1}"`, displayWeight: `${180 + i * 8} lbs`, experience: { displayValue: ['Junior', 'Senior', 'Sophomore', 'Freshman'][i % 4] } })) };
NET[`${SITE('nba')}/injuries`] = { injuries: GSUM.injuries.map(t => ({ id: String(t.team.id), displayName: t.team.displayName, injuries: t.injuries })) };
/* team news as ESPN's news feed sends it: headlines with a picture; nothing links out, the app reads a story inside */
NET[`${SITE('nba')}/news?limit=10&team=13`] = { articles: [{ id: 47120001, type: 'Story', headline: 'Doncic scores 41 as the Lakers hold off the Hawks', description: 'A late run decided it.', published: at(-1, '23:10'), images: [{ url: 'https://a.espncdn.com/photo/2026/1205/r1600000_1296x729_16-9.jpg' }] }, { id: 47120002, type: 'Story', headline: 'Lakers injury report: who is out tonight', description: 'Two names on the list.', published: at(0, '09:00'), images: [] }, { id: 47120003, type: 'Media', headline: 'Premium breakdown', premium: true, published: at(0, '10:00') }] };

/* ---------- players ---------- */
const hubP = (lk, id) => LEAD.leagues[lk].players.find(p => p.id === id);
const teamIdOf = (lk, abbr) => (Object.values(T[lk]).find(t => t.abbr === abbr) || {}).id;
const ensureTeam = (lk, p) => { let id = teamIdOf(lk, p.team); if (!id && p.team) { id = String(9000 + Object.keys(T[lk]).length); T[lk][id] = { id, abbr: p.team, loc: p.team, nick: p.teamName || '', color: '', alt: '', logo: null }; } return id; };
const GL_LABELS = ['MIN', 'FG', 'FG%', '3PT', '3P%', 'FT', 'FT%', 'REB', 'AST', 'BLK', 'STL', 'PF', 'TO', 'PTS'];
function playerNet(lk, id, o = {}) {
  const p = hubP(lk, id), s = p.s, tid = ensureTeam(lk, p), W = WEB(lk); const [first, ...rest] = p.n.split(' ');
  NET[`${W}/athletes/${id}`] = { athlete: Object.assign({ id, displayName: p.n, firstName: first, lastName: rest.join(' '), shortName: p.sn, jersey: o.jersey || '7', position: { displayName: { G: 'Guard', F: 'Forward', C: 'Center' }[p.pos] || p.pos, abbreviation: p.pos }, displayHeight: o.ht || `6' 6"`, displayWeight: 'wt' in o ? o.wt : '215 lbs', age: p.age || null, dateOfBirth: o.dob || null, birthPlace: o.from || null, displayDraft: o.draft || null,
    experience: college(lk) ? { displayValue: o.cls || 'Junior' } : { years: o.exp ?? 5, displayValue: o.expText || null }, college: o.college ? { name: o.college } : null, headshot: p.img ? { href: p.img } : null, team: tid ? espnTeam(lk, tid) : null, status: { name: 'Active' }, injuries: o.injury ? [o.injury] : [],
    /* as the real web athlete feed sends them (read for Giannis Antetokounmpo, Dec 5 2026) */
    citizenship: o.country || (o.from && o.from.country) || (college(lk) ? null : 'USA'), displayBirthPlace: o.from ? [o.from.city, o.from.state || o.from.country].filter(Boolean).join(', ') : null, debutYear: college(lk) ? null : 2026 - (o.exp ?? 5), displayJersey: '#' + (o.jersey || '7'),
    statsSummary: { displayName: '2026-27 regular season stats', statistics: [['avgPoints', 'PTS', s.pts], ['avgRebounds', 'REB', s.reb], ['avgAssists', 'AST', s.ast], ['fieldGoalPct', 'FG%', s.fg]].map(([name, abbreviation, value], i) => ({ name, abbreviation, value, displayValue: String(value), rank: 3 + i * 7, rankDisplayValue: ['4th', 'Tied-10th', '17th', '24th'][i] })) } }) };
  NET[`${W}/athletes/${id}/overview`] = { statistics: { labels: ['GP', 'MIN', 'FG%', '3P%', 'FT%', 'REB', 'AST', 'BLK', 'STL', 'PF', 'TO', 'PTS'], splits: [{ displayName: 'Regular Season', stats: [s.gp, s.min, s.fg, s.tp, s.ft, s.reb, s.ast, s.blk, s.stl, s.pf ?? 2, s.to, s.pts].map(String) }] } };
  /* a game log around the real season averages (the games themselves are invented) */
  const opp = Object.values(T[lk]).filter(t => t.id !== tid).slice(0, 9); const wob = (v, i, k) => Math.max(0, Math.round(v * (0.62 + ((i * 37 + k * 11) % 9) * 0.095)));
  const games = opp.map((t, i) => { const fga = wob(s.fga || 12, i, 1), fgm = Math.min(fga, wob(s.fgm || 5, i, 2)), tpa = Math.min(fga, wob(s.tpa || 3, i, 3)), tpm = Math.min(tpa, fgm, wob(s.tpm || 1, i, 4)), fta = wob(s.fta || 3, i, 5), ftm = Math.min(fta, wob(s.ftm || 2, i, 6)); const pc = (m, a) => (a ? (m / a * 100).toFixed(1) : '0.0');
    return { id: `gl${id}${i}`, date: at(-2 - i * 2, '19:00'), opp: t, atVs: i % 2 ? '@' : 'vs', res: (i * 5 + 1) % 3 ? 'W' : 'L', score: `${104 + (i * 7) % 19}-${98 + (i * 5) % 17}`, stats: [wob(s.min, i, 7), `${fgm}-${fga}`, pc(fgm, fga), `${tpm}-${tpa}`, pc(tpm, tpa), `${ftm}-${fta}`, pc(ftm, fta), wob(s.reb, i, 8), wob(s.ast, i, 9), wob(s.blk, i, 10), wob(s.stl, i, 11), wob(s.pf ?? 2, i, 12), wob(s.to, i, 13), fgm * 2 + tpm + ftm].map(String) }; });
  if (o.real) games.unshift(o.real);
  NET[`${W}/athletes/${id}/gamelog`] = { labels: GL_LABELS, events: Object.fromEntries(games.map(g => [g.id, { gameDate: g.date, opponent: { id: g.opp.id, abbreviation: g.opp.abbr, displayName: `${g.opp.loc} ${g.opp.nick}`.trim(), logo: g.opp.logo }, atVs: g.atVs, gameResult: g.res, score: g.score }])), seasonTypes: [{ displayName: '2026-27 Regular Season', categories: [{ displayName: 'games', events: games.map(g => ({ eventId: g.id, stats: g.stats })) }] }] };
  if (o.stats) { NET[`${W}/athletes/${id}/stats`] = o.stats; return; }
  const slugT = tid ? `${T[lk][tid].loc} ${T[lk][tid].nick}`.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'team'; const AL = ['GP', 'GS', 'MIN', 'FG', 'FG%', '3PT', '3P%', 'FT', 'FT%', 'OR', 'DR', 'REB', 'AST', 'BLK', 'STL', 'PF', 'TO', 'PTS'], TL = AL.slice(3);
  const avg = x => [x.gp, x.gp, x.min, `${x.fgm}-${x.fga}`, x.fg, `${x.tpm}-${x.tpa}`, x.tp, `${x.ftm}-${x.fta}`, x.ft, +(x.reb * 0.2).toFixed(1), +(x.reb * 0.8).toFixed(1), x.reb, x.ast, x.blk, x.stl, x.pf ?? 2, x.to, x.pts].map(String);
  const tot = x => { const n = v => Math.round((v || 0) * x.gp); return [`${n(x.fgm)}-${n(x.fga)}`, x.fg, `${n(x.tpm)}-${n(x.tpa)}`, x.tp, `${n(x.ftm)}-${n(x.fta)}`, x.ft, n(x.reb * 0.2), n(x.reb * 0.8), n(x.reb), n(x.ast), n(x.blk), n(x.stl), n(x.pf ?? 2), n(x.to), n(x.pts)].map(String); };
  const yrs = [p.prev ? [2026, '2025-26', p.prev] : null, [2027, '2026-27', s]].filter(Boolean); const row = f => yrs.map(([year, displayName, x]) => ({ teamId: tid, teamSlug: slugT, season: { year, displayName }, stats: f(x) }));
  const sum = p.prev ? { gp: s.gp + p.prev.gp } : { gp: s.gp }; const mix = k => (p.prev ? +(((s[k] || 0) * s.gp + (p.prev[k] || 0) * p.prev.gp) / sum.gp).toFixed(1) : s[k]); const career = Object.fromEntries(Object.keys(s).map(k => [k, k === 'gp' ? sum.gp : mix(k)]));
  NET[`${W}/athletes/${id}/stats`] = { teams: { [slugT]: tid ? espnTeam(lk, tid) : {} }, categories: [{ name: 'averages', displayName: 'Regular Season Averages', labels: AL, statistics: row(avg), totals: avg(career) }, { name: 'totals', displayName: 'Regular Season Totals', labels: TL, statistics: row(tot), totals: tot(career) }] };
}
playerNet('nba', '3934672', { jersey: '11', ht: `6' 2"`, wt: '190 lbs', dob: '1996-08-31T07:00Z', from: { city: 'New Brunswick', state: 'NJ' }, college: 'Villanova', draft: '2018: Rd 2, Pk 33 (DAL)', exp: 8, expText: '9th Season', stats: BRUNSON });
playerNet('nba', '3032977', { jersey: '34', ht: `6' 11"`, wt: '243 lbs', dob: '1994-12-06T08:00Z', from: { city: 'Athens', country: 'Greece' }, draft: '2013: Rd 1, Pk 15 (MIL)', exp: 13, expText: '14th Season' });
playerNet('nba', '4278073', { jersey: '2', ht: `6' 6"`, wt: '195 lbs', dob: '1998-07-12T07:00Z', from: { city: 'Toronto', state: 'ON' }, college: 'Kentucky', draft: '2018: Rd 1, Pk 11 (CHA)', exp: 8, expText: '9th Season' });
playerNet('nba', '4278104', { jersey: '17', ht: `6' 10"`, wt: '218 lbs', dob: '1998-06-29T07:00Z', from: { city: 'Columbia', state: 'MO' }, college: 'Missouri', draft: '2018: Rd 1, Pk 14 (DEN)', exp: 7, expText: '8th Season', injury: { status: 'Day-To-Day', date: at(-1, '14:00'), details: { type: 'Ankle' }, shortComment: 'Questionable for the next game.' } });
{ const bx = GSUM.boxscore.players.find(b => String(b.team.id) === '13').statistics[0]; const a = bx.athletes.find(x => String(x.athlete.id) === '3945274'); const v = l => a.stats[bx.labels.indexOf(l)]; const pc = s2 => { const [m, t] = s2.split('-').map(Number); return t ? (m / t * 100).toFixed(1) : '0.0'; };
  const hc = GSUM.header.competitions[0], us = hc.competitors.find(c => String(c.team.id) === '13'), them = hc.competitors.find(c => String(c.team.id) !== '13');
  playerNet('nba', '3945274', { jersey: '77', ht: `6' 6"`, wt: '230 lbs', dob: '1999-02-28T08:00Z', from: { city: 'Ljubljana', country: 'Slovenia' }, draft: '2018: Rd 1, Pk 3 (ATL)', exp: 8, expText: '9th Season',
    real: { id: G_FINAL, date: at(-1, '18:00') /* moved to the newest slot so the shot chart call reads the captured summary */, opp: T.nba['1'], atVs: '@', res: +us.score > +them.score ? 'W' : 'L', score: `${us.score}-${them.score}`, stats: [v('MIN'), v('FG'), pc(v('FG')), v('3PT'), pc(v('3PT')), v('FT'), pc(v('FT')), v('REB'), v('AST'), v('BLK'), v('STL'), v('PF'), v('TO'), v('PTS')].map(String) } }); }
sched('nba', '25', [event('nba', '401910150', '25', '9', at(-2, '19:00'), 'post', { score: [121, 109] }), clone(NBA_BOARD[1]), event('nba', '401910240', '7', '25', at(2, '20:00'), 'pre', { tv: 'TNT' })]);
T.ncaaw['87'] = T.ncaaw['87'] || { id: '87', abbr: 'ND', loc: 'Notre Dame', nick: 'Fighting Irish', color: '0c2340', alt: 'c99700', logo: 'https://a.espncdn.com/i/teamlogos/ncaa/500/87.png' };
sched('ncaaw', '87', [event('ncaaw', '401830330', '87', '99', at(-2, '18:00'), 'post', { score: [82, 77] }), event('ncaaw', '401830450', '30', '87', at(3, '15:00'), 'pre', { tv: 'NBC', neutral: true, venue: ['Crypto.com Arena', 'Los Angeles', 'CA'] })]);
/* team statistics as ESPN's core feed sends them (read for the Miami Heat, Dec 5 2026): categories of stats, each with a
   value, a per-game value and the league rank; figures here are built from the league list */
const coreStats = (lk, id) => { const ps = hubTeam(lk, T[lk][id].abbr); const sum = k => ps.reduce((a, p) => a + (p.s[k] || 0), 0); const gp = Math.max(1, ...ps.map(p => p.s.gp || 0)); const rk = n => ({ rank: 1 + (n * 7 + +id) % 29, rankDisplayValue: `${1 + (n * 7 + +id) % 29}th` });
  const st = (name, displayName, value, perGame, n) => Object.assign({ name, displayName, value, displayValue: String(value) }, perGame == null ? {} : { perGameValue: perGame, perGameDisplayValue: String(perGame) }, n == null ? {} : rk(n));
  const fgPct = sum('fga') ? sum('fgm') / sum('fga') * 100 : 45, tpPct = sum('tpa') ? sum('tpm') / sum('tpa') * 100 : 35, ftPct = sum('fta') ? sum('ftm') / sum('fta') * 100 : 75;
  return { splits: { id: '0', name: 'All Splits', categories: [
    { name: 'defensive', stats: [st('blocks', 'Blocks', Math.round(sum('blk') * gp), +sum('blk').toFixed(1), 1), st('steals', 'Steals', Math.round(sum('stl') * gp), +sum('stl').toFixed(1), 2), st('defensiveRebounds', 'Defensive Rebounds', Math.round(sum('reb') * 0.75 * gp), +(sum('reb') * 0.75).toFixed(1), 3)] },
    { name: 'general', stats: [st('gamesPlayed', 'Games Played', gp, null), st('fouls', 'Fouls', Math.round(sum('pf') * gp), +sum('pf').toFixed(1), 4), st('reboundRate', 'Rebound Rate', 49.1, null, 5), st('totalRebounds', 'Rebounds', Math.round(sum('reb') * gp), +sum('reb').toFixed(1), 6), st('assistTurnoverRatio', 'Assist To Turnover Ratio', +(sum('ast') / Math.max(1, sum('to'))).toFixed(2), null, 7), st('minutes', 'Minutes', 0, null)] },
    { name: 'offensive', stats: [st('points', 'Points', Math.round(sum('pts') * gp), +sum('pts').toFixed(1), 8), st('assists', 'Assists', Math.round(sum('ast') * gp), +sum('ast').toFixed(1), 9), st('fieldGoalPct', 'Field Goal Percentage', +fgPct.toFixed(1), null, 10), st('threePointFieldGoalPct', '3-Point Field Goal Percentage', +tpPct.toFixed(1), null, 11), st('freeThrowPct', 'Free Throw Percentage', +ftPct.toFixed(1), null, 12),
      st('effectiveFGPct', 'Effective Field Goal Percentage', +(fgPct + 4.2).toFixed(1), null, 13), st('trueShootingPct', 'True Shooting Percentage', +(fgPct + 8.1).toFixed(1), null, 14), st('turnovers', 'Turnovers', Math.round(sum('to') * gp), +sum('to').toFixed(1), 15), st('offensiveRebounds', 'Offensive Rebounds', Math.round(sum('reb') * 0.25 * gp), +(sum('reb') * 0.25).toFixed(1), 16), st('paceFactor', 'Pace Factor', 99.4, null, 17), st('possessions', 'Possessions', Math.round(99.4 * gp), null, 19), st('pointsInPaint', 'Points in the Paint', 1016, 48, 18)] }] } }; };
[['nba', '13', 2027], ['ncaam', '150', 2027], ['ncaaw', '2579', 2027]].forEach(([lk, id, yr]) => { NET[`${HW.ESPN.core}sports/basketball/leagues/${L[lk].path.split('/')[1]}/seasons/${yr}/types/2/teams/${id}/statistics`] = coreStats(lk, id); });
const NOPHOTO = LEAD.leagues.ncaaw.players.find(p => !p.img).id;
playerNet('ncaaw', NOPHOTO, { jersey: '12', ht: `5' 8"`, wt: null, cls: 'Sophomore', from: { city: 'St. Louis', state: 'MO' } });
playerNet('ncaaw', '5174674', { jersey: '3', ht: `5' 6"`, wt: null, cls: 'Junior', from: { city: 'Haddonfield', state: 'NJ' } });
['nba', 'wnba', 'ncaam', 'ncaaw'].forEach(lk => { NET[`${SITE(lk)}/teams?limit=500`] = { sports: [{ leagues: [{ teams: Object.keys(T[lk]).map(id => ({ team: espnTeam(lk, id) })) }] }] }; });

/* ---------- the data files a fixture page reads, trimmed ---------- */
const FOLLOW = { favs: { nba: ['13'], wnba: ['17'], ncaam: ['150', '25'], ncaaw: ['30', '2579'] }, players: [{ lk: 'nba', id: '3945274', name: 'Luka Doncic', short: 'L. Doncic', img: hubP('nba', '3945274').img, team: 'LAL', teamId: '13', color: '#5c2f83' }, { lk: 'nba', id: '4278073', name: 'Shai Gilgeous-Alexander', short: 'S. Gilgeous-Alexander', img: hubP('nba', '4278073').img, team: 'OKC', teamId: '25', color: '#007ac1' }, { lk: 'ncaaw', id: '5174674', name: 'Hannah Hidalgo', short: 'H. Hidalgo', img: hubP('ncaaw', '5174674').img, team: 'ND', teamId: '87', color: '#0c2340' }] };
const keep = {}; ['nba', 'wnba', 'ncaam', 'ncaaw'].forEach(lk => { const ps = LEAD.leagues[lk].players, ids = new Set(); const maxG = Math.max(...ps.map(p => p.s.gp || 0));
  ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm', 'fg', 'tp', 'ft'].forEach(k => { ps.filter(p => p.s.gp >= maxG / 2 && p.s.min >= 10).sort((a, b) => (b.s[k] || 0) - (a.s[k] || 0)).slice(0, 30).forEach(p => ids.add(p.id)); ps.filter(p => p.rookie && p.s.gp >= maxG / 2).sort((a, b) => (b.s[k] || 0) - (a.s[k] || 0)).slice(0, 15).forEach(p => ids.add(p.id)); });
  Object.values(T[lk]).filter(t => lk !== 'nba' || ['13', '25', '6', '1'].includes(t.id)).forEach(t => hubTeam(lk, t.abbr).forEach(p => ids.add(p.id))); ps.filter(p => !p.img).slice(0, 3).forEach(p => ids.add(p.id)); keep[lk] = ids; });
const clipWanted = c => c.e === G_LAL_LAST || c.e === '401910086' || (c.tm || []).some(t => (FOLLOW.favs[c.lk] || []).includes(t)) || (c.a || []).some(a => FOLLOW.players.some(p => p.id === a && p.lk === c.lk));
const feedT = { updated: FEED.updated, items: FEED.items.filter(clipWanted), more: FEED.more.filter(clipWanted) };
feedT.items.concat(feedT.more).forEach(c => (c.a || []).forEach(a => { if (keep[c.lk]) keep[c.lk].add(a); }));
keep.nba.add('3975');   // round 12 audit 2 m6: Stephen Curry, so "steph" and "lebron vs curry" find him under ?fx=1 too
const leadT = { updated: LEAD.updated, source: LEAD.source, leagues: {} };
Object.keys(LEAD.leagues).forEach(lk => { const g = LEAD.leagues[lk]; leadT.leagues[lk] = Object.assign({}, g, { players: g.players.filter(p => keep[lk].has(p.id)).map(p => { const q = Object.assign({}, p); delete q.prev; delete q.hd; delete q.sn; return q; }) }); });
const kept = new Set(feedT.items.concat(feedT.more).map(c => String(c.id)));
const stoT = { ver: STO.ver, updated: STO.updated, items: STO.items.filter(p => (p.teams || []).some(t => (FOLLOW.favs[p.lk] || []).includes(t)) || (p.aths || []).some(a => FOLLOW.players.some(f => f.id === a && f.lk === p.lk))), cm: Object.assign({}, CM, Object.fromEntries(Object.entries(STO.cm).filter(([k]) => kept.has(k)))) };
const recT = clone(REC); ['boys', 'girls'].forEach(g => Object.values(recT[g]).forEach(list => list.forEach(r => { delete r.ph; })));   // no article links: these are minors
const unrIn = clone(UNR); unrIn.games.slice().sort((a, b) => (a.ymd < b.ymd ? -1 : 1)).slice(0, 10).forEach((g, i) => { const day = i < 8 ? -8 + Math.floor(i / 2) * 2 : 0; g.ymd = RV._util.addDays(ANCHOR, day); g.at = at(day, i % 2 ? '20:15' : '19:00'); g.time = i % 2 ? '8:15 PM' : '7:00 PM'; g.tz = 'CT'; if (i < 8) { g.final = true; g.score = [62 + (i * 7) % 15, 58 + (i * 11) % 17]; if (g.score[0] === g.score[1]) g.score[0] += 3; } });
const INJ = read('data/injuries.json'); const injT = { updated: INJ.updated, source: INJ.source, leagues: {} };
Object.keys(INJ.leagues).forEach(lk => { const g = INJ.leagues[lk]; const cur = (g.current || []).slice(0, lk === 'nba' ? 40 : 12); const all = {}; cur.forEach(k => { all[k] = g.all[k]; }); injT.leagues[lk] = { all, current: cur, count: cur.length }; });
const DATA = { 'leaders.json': leadT, 'recruits.json': recT, 'unrivaled.json': UNR, 'unrivaled-inseason.json': unrIn, 'feed.json': feedT, 'stories.json': stoT, 'injuries.json': injT };

/* ---------- run the live path ---------- */
const setFollows = on => { if (on) { mem['hw:favs'] = JSON.stringify(FOLLOW.favs); mem['hw:v5:players'] = JSON.stringify(FOLLOW.players); mem['hw:v5:unrfav'] = JSON.stringify(['Breeze']); } else { mem['hw:favs'] = JSON.stringify({ nba: [], wnba: [], ncaam: [], ncaaw: [] }); delete mem['hw:v5:players']; delete mem['hw:v5:unrfav']; } };
const VM = { today: {}, game: {}, team: {}, player: {}, standings: {}, gameReel: {}, search: {}, playerShots: {} }, cases = [];
const put = (fn, key, v, label, args) => { VM[fn][key] = v; cases.push({ fn, key, args, label }); };
setFollows(true); const before = asked.length;
put('today', 'default', await RV.today(), 'A game night: a live game, finals, pregames, a neutral site, a team with no logo', [{}]);
setFollows(false); put('today', 'quiet', await RV.today({ date: RV._util.addDays(ANCHOR, 3) }), 'Nothing followed and no games that day', [{ fixture: 'quiet' }]); setFollows(true);
put('game', `nba/${G_FINAL}`, await RV.game('nba', G_FINAL), 'Final. Real ESPN capture (Lakers at Hawks, Nov 9 2026)', ['nba', G_FINAL]);
put('game', `nba/${G_LIVE}`, await RV.game('nba', G_LIVE), 'Live, third quarter. Cut from the real capture', ['nba', G_LIVE]);
put('game', `nba/${G_PRE}`, await RV.game('nba', G_PRE), 'Pregame. Built by hand', ['nba', G_PRE]);
put('team', 'nba/13', await RV.team('nba', '13'), 'Lakers: live game tonight, last game has highlights', ['nba', '13']);
put('team', 'ncaam/150', await RV.team('ncaam', '150'), 'Duke men: a neutral-site win, a neutral game next, two players with no photo', ['ncaam', '150']);
put('team', 'ncaam/2385', await RV.team('ncaam', '2385'), 'Mercyhurst: no logo, no colour, no photos, not in the standings', ['ncaam', '2385']);
put('player', 'nba/3934672', await RV.player('nba', '3934672'), 'Jalen Brunson: real career table', ['nba', '3934672']);
put('player', 'nba/3032977', await RV.player('nba', '3032977'), 'Giannis Antetokounmpo: a long name', ['nba', '3032977']);
put('player', 'nba/4278073', await RV.player('nba', '4278073'), 'Shai Gilgeous-Alexander: a long hyphenated name, followed', ['nba', '4278073']);
put('player', 'nba/4278104', await RV.player('nba', '4278104'), 'Michael Porter Jr.: a suffix, and an injury', ['nba', '4278104']);
put('player', `ncaaw/${NOPHOTO}`, await RV.player('ncaaw', NOPHOTO), 'A college player with no photo and no rating', ['ncaaw', NOPHOTO]);
put('team', 'ncaaw/2579', await RV.team('ncaaw', '2579'), 'South Carolina women: followed, three newcomers with no photo', ['ncaaw', '2579']);
for (const [q, label] of [['South Carolina', 'A school with two teams: the pair, followed Women first, then the schools that only start the same'], ['Carolina', 'A word several schools share; the followed one leads'], ['Duke', 'Two teams, Men followed so Men first'], ['Wildcats', 'Which one? Two schools answer to it and neither is followed'], ['Luka Doncic', 'A player by name'], ['zzqx', 'Nothing matches']])
  put('search', q.toLowerCase(), await RV.search(q), label, [q]);
put('standings', 'nba', await RV.standings('nba'), 'NBA, two conferences, play-in zones', ['nba']);
put('standings', 'ncaam', await RV.standings('ncaam'), "Men's college: conferences, the margin corrected to per game, AP Top 25", ['ncaam']);
put('standings', 'ncaaw', await RV.standings('ncaaw'), "Women's college", ['ncaaw']);
put('gameReel', `nba/${G_FINAL}`, await RV.gameReel('nba', G_FINAL), 'Six clips in game order with quarter, clock and score', ['nba', G_FINAL]);
put('player', 'nba/3945274', await RV.player('nba', '3945274'), 'Luka Doncic: followed, clips in the feed, a real game at the top of his log', ['nba', '3945274']);
put('playerShots', 'nba/3945274', await RV.playerShots('nba', '3945274'), 'Luka Doncic shot chart: his shots from the captured final', ['nba', '3945274']);
const liveAsked = asked.slice(before);
[['leaders', ['nba'], 'NBA scoring'], ['leaders', ['nba', { stat: 'reb', rookies: true }], 'NBA rookies, rebounds'], ['leaders', ['ncaaw', { stat: 'fgPct' }], "Women's college, a percent stat"], ['leaders', ['wnba'], 'WNBA: last season, finished'],
  ['recruits', [{}], 'Boys, nearest class'], ['recruits', [{ gender: 'girls', cls: '2028' }], 'Girls 2028 (tied ranks in the source)'], ['unrivaled', [{}], 'Unrivaled before the season: no results, times to be announced'], ['unrivaled', [{ fixture: 'inseason', club: 'breeze' }], 'Unrivaled in season (scores invented) with one club'],
  ['stories', [], 'Followed teams and players that have video'], ['recruit', ['girls-2028-sydney-douglas'], 'One recruit by id (girls 2028, tied ranks in the source)'], ['recruit', ['lewis-uvwo'], 'One recruit by name slug'], ['recruits', [{ cls: '2027' }], 'Boys 2027 (the source skips ranks 5 and 16)'],
  ['injuries', [{ league: 'nba' }], 'NBA injury report with the log'], ['injuries', [{}], 'NBA and WNBA together'], ['injuries', [{ league: 'ncaaw' }], 'College: no report at ESPN'], ['watch', [{}], 'Watch, For you'], ['watch', [{ feed: 'following' }], 'Watch, Following'], ['watch', [{ feed: 'top' }], 'Watch, Top plays'], ['watch', [{ feed: 'player:nba:3945274' }], 'Watch, one player'], ['watch', [{ limit: 20, page: 1 }], 'Watch, For you, second page of 20'], ['gameReel', ['nba', '401910086'], 'A real game with 16 clips, time order (no captions offline)'], ['gameReel', ['nba', G_LAL_LAST], "The Lakers' last game"]].forEach(([fn, args, label]) => cases.push({ fn, key: null, args, label }));
cases.push({ fn: 'search', key: 'empty', args: [''], label: 'Empty state' });
['today', 'game', 'team', 'player', 'leaders', 'standings', 'recruits', 'unrivaled', 'stories', 'gameReel', 'recruit', 'injuries', 'watch', 'playerShots'].forEach(fn => cases.push({ fn, key: 'empty', args: fn === 'today' ? [{ fixture: 'empty' }] : ['recruits', 'unrivaled', 'stories', 'injuries', 'watch'].includes(fn) ? [{ fixture: 'empty' }] : fn === 'recruit' ? ['empty'] : fn === 'leaders' || fn === 'standings' ? ['empty'] : ['nba', 'empty'], label: 'Empty state' }));

/* ---------- write ---------- */
const teamsIdx = {}; Object.keys(T).forEach(lk => { teamsIdx[lk] = {}; Object.values(T[lk]).forEach(t => { teamsIdx[lk][t.id] = { id: t.id, abbr: t.abbr, name: `${t.loc} ${t.nick}`.trim(), short: college(lk) ? t.loc : t.nick, loc: t.loc, color: t.color ? '#' + t.color : null, alt: t.alt ? '#' + t.alt : null, logo: t.logo }; }); });
const fol = { teams: [], players: FOLLOW.players.map(p => ({ league: p.lk, id: p.id, name: p.name, short: p.short, photo: p.img, teamAbbr: p.team, teamId: p.teamId, color: p.color })), clubs: ['Breeze'] };
['nba', 'wnba', 'ncaam', 'ncaaw'].forEach(lk => FOLLOW.favs[lk].forEach(id => fol.teams.push({ league: lk, id })));
const OUT = path.join(NEXT, 'fixtures'); fs.mkdirSync(OUT, { recursive: true });
const head = what => `/* RIVL next fixtures: ${what}. Generated by next/tools/build-fixtures.mjs. Do not edit by hand. */\n`;
const js = v => JSON.stringify(v).split(String.fromCharCode(0x2028)).join('').split(String.fromCharCode(0x2029)).join('');
fs.writeFileSync(path.join(OUT, 'index.js'), head('the registry, follows, team index and list of cases') + `window.RVFIX = { anchorDay: ${js(ANCHOR)}, nowMs: ${NOW}, complete: false, follows: ${js(fol)}, seen: {}, teams: ${js(teamsIdx)}, cases: ${js(cases)}, data: {}, vm: {} };\n`);
fs.writeFileSync(path.join(OUT, 'data.js'), head('trimmed copies of data/*.json') + Object.keys(DATA).map(k => `RVFIX.data[${js(k)}] = ${js(DATA[k])};`).join('\n') + '\n');
const last = 'standings';
['today', 'game', 'team', 'player', 'search', 'standings'].forEach(fn => { const body = fn === 'game' ? { game: VM.game, gameReel: VM.gameReel } : fn === 'player' ? { player: VM.player, playerShots: VM.playerShots } : { [fn]: VM[fn] };
  fs.writeFileSync(path.join(OUT, fn + '.js'), head(`RV.${fn} answers` + (fn === 'game' ? ' and the captioned game reel' : '')) + Object.keys(body).map(k => `RVFIX.vm[${js(k)}] = ${js(body[k])};`).join('\n') + (fn === last ? '\nRVFIX.complete = true;' : '') + '\n'); });
/* the stand-in ESPN answers, for the browser test of the live path */
fs.writeFileSync(path.join(HERE, 'standin.json'), JSON.stringify({ now: NOW, anchorDay: ANCHOR, follows: { favs: FOLLOW.favs, players: FOLLOW.players }, net: NET }).split(String.fromCharCode(0x2014)).join('-'));
fs.writeFileSync(path.join(HERE, 'live-calls.txt'), [...new Set(liveAsked)].sort().join('\n') + '\n');
for (const f of fs.readdirSync(OUT)) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + ' KB');
console.log('cases', cases.length, '| stand-in URLs', Object.keys(NET).length, '| live calls made', new Set(liveAsked).size);
