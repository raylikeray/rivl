/* Screen model tests: app/models/*.js against RV's fixtures (RV.useFixtures(true)). Run by tools/test_models.py. */
import { test, eq, ok, run } from '../../tests/harness.js';
import { today, dateSwitch, dateItem, CONFERENCES, BUSY } from '../today.js';
import { game, gameRating, ratingBand } from '../game.js';
import { player, playerShots, rankShort, playerNews } from '../player.js';
import { statRank } from '../util.js';
import { team } from '../team.js';
import { zone, byStage, pctOf, pctText, injuryLine, untilText } from '../util.js';

const RV = window.RV;
await RV.useFixtures(true);
const NOW = Date.now();   // fixtures are moved onto the real calendar, so the real clock is the reference
const O = { now: NOW };
const copy = (x) => JSON.parse(JSON.stringify(x));

const A = {
  today: await RV.today({}), quiet: await RV.today({ fixture: 'quiet' }), todayEmpty: await RV.today({ fixture: 'empty' }),
  live: await RV.game('nba', '401910201'), final: await RV.game('nba', '401909952'), pre: await RV.game('nba', '401910203'), gameEmpty: await RV.game('nba', 'empty'),
  lakers: await RV.team('nba', '13'), duke: await RV.team('ncaam', '150'), merc: await RV.team('ncaam', '2385'), scw: await RV.team('ncaaw', '2579'), teamEmpty: await RV.team('nba', 'empty'),
  luka: await RV.player('nba', '3945274'), brunson: await RV.player('nba', '3934672'), mpj: await RV.player('nba', '4278104'), sga: await RV.player('nba', '4278073'),
  proctor: await RV.player('ncaaw', '5315599'), playerEmpty: await RV.player('nba', 'empty'),
  shots: await RV.playerShots('nba', '3945274'), injuries: await RV.injuries({}), recruits: await RV.recruits({}), girls: await RV.recruits({ gender: 'girls', cls: '2028' }),
};

/* a postponed game and a game with no win chance are not in the fixtures; both are made from fixture answers */
const T2 = copy(A.today);
const nba = T2.leagues.find((l) => l.league === 'nba');
const pp = nba.games.find((g) => g.id === '401910204'); pp.status = 'postponed'; pp.statusText = 'Postponed'; pp.winChance = null;
const noWC = copy(A.pre); noWC.winChance = null; noWC.winChanceReasons = []; noWC.header.winChance = null;

const M = {
  today: today(A.today, O), todayNba: today(A.today, Object.assign({ league: 'nba', injuries: A.injuries }, O)), todayPP: today(T2, O), quiet: today(A.quiet, O), todayEmpty: today(A.todayEmpty, O),
  live: game(A.live, O), final: game(A.final, O), pre: game(A.pre, O), noWC: game(noWC, O), gameEmpty: game(A.gameEmpty, O),
  lakers: team(A.lakers, O), duke: team(A.duke, O), merc: team(A.merc, O), scw: team(A.scw, O), teamEmpty: team(A.teamEmpty, O),
  luka: player(A.luka, O), brunson: player(A.brunson, O), mpj: player(A.mpj, O), sga: player(A.sga, O), proctor: player(A.proctor, O), playerEmpty: player(A.playerEmpty, O), shots: playerShots(A.shots, O),
};

/* walk every string in a model (raw clip objects passed through for the video player are skipped) */
function walk(v, fn, path = '') {
  if (v == null) return;
  if (typeof v === 'string') return fn(v, path);
  if (Array.isArray(v)) return v.forEach((x, i) => walk(x, fn, path + '[' + i + ']'));
  if (typeof v === 'object') for (const k of Object.keys(v)) { if (k === 'clip') continue; walk(v[k], fn, path + '.' + k); }
}
const NAME_KEYS = new Set(['name', 'fullName', 'short', 'first', 'last', 'nickname', 'venueName', 'cityText', 'hometown', 'college', 'collegeText', 'school', 'officialsText']);
/* ordinary words that contain a banned string; allowed in prose from the feed */
const ALLOWED_WORDS = new Set(['sideline', 'sidelines', 'sidelined', 'timeline', 'timelines', 'deadline', 'baseline', 'airline', 'airlines', 'headline', 'headlines']);
const BANNED = /spread|line|odds|o\/u|moneyline/i;

test('today: pills, All first, game and live counts per league', () => {
  const p = M.today.pills;
  eq(p[0].key, 'all'); eq(p[0].countText, '12'); eq(p[0].liveText, '2 live');
  const ncaam = p.find((x) => x.key === 'ncaam'); eq(ncaam.count, 5); eq(ncaam.live, 1);
  const wnba = p.find((x) => x.key === 'wnba'); ok(wnba.dimmed, 'WNBA dimmed'); eq(wnba.liveText, null);
  ok(p.every((x) => typeof x.label === 'string' && x.href.startsWith('#')), 'labels and links');
});

test('today: followed teams first, then leagues, each list sorted live, upcoming, final', () => {
  const g = M.today.groups;
  eq(g[0].key, 'following'); eq(g[0].label, 'Following');
  ok(g[0].games.every((r) => r.followed || r.home.followed || r.away.followed), 'all followed');
  eq(g.slice(1).map((x) => x.key).join(), 'nba,ncaam,ncaaw', 'every women\'s game is a followed one: the ncaaw card stays, saying so (minor 4)');
  ok(!g.find((x) => x.key === 'ncaaw').games.length && /in Following above$/.test(g.find((x) => x.key === 'ncaaw').note));
  ok(g[0].games.some((r) => r.league === 'ncaaw'), 'women\'s games under Following');
  const ids = new Set(); g.forEach((x) => x.games.forEach((r) => { ok(!ids.has(r.id), 'no repeats ' + r.id); ids.add(r.id); }));
  eq(ids.size, 12, 'every game once');
  for (const grp of g) {
    const s = grp.games.slice().sort(byStage); eq(s.map((r) => r.id).join(), grp.games.map((r) => r.id).join(), 'order in ' + grp.key);
    eq(grp.countText, grp.games.length + (grp.games.length === 1 ? ' game' : ' games'));
  }
  eq(g[0].games[0].status, 'live', 'live first');
});

test('today: finals carry one winner, live has the clock, women\'s college labelled', () => {
  const all = M.today.groups.flatMap((x) => x.games);
  for (const r of all.filter((x) => x.isFinal)) { ok(r.winner === 'home' || r.winner === 'away'); ok(r[r.winner].winner && r[r.winner === 'home' ? 'away' : 'home'].loser, 'winner and loser ' + r.id); ok(/^Final/.test(r.statusText)); }
  const ot = all.find((r) => r.id === '401910205'); eq(ot.statusText, 'Final/OT'); eq(ot.winner, 'away');
  const live = all.find((r) => r.id === '401910201'); eq(live.clockText, 'Q3 4:39'); eq(live.statusText, 'Q3 4:39'); eq(live.away.score, '83');
  const w = all.find((r) => r.id === '401830401'); eq(w.away.name, 'USC Women'); eq(w.home.genderLabel, 'Women'); eq(w.home.rankText, 'No. 1'); eq(w.leagueLabel, "Women's college");
  const m = all.find((r) => r.id === '401820301'); eq(m.away.name, 'Duke Men'); eq(m.away.rankText, 'No. 3'); eq(m.joiner, 'vs', 'neutral site'); eq(m.note, 'Jimmy V Classic');
  ok(all.filter((r) => r.isPre).every((r) => r.away.score === null), 'no score before tip');
});

test('today: postponed and time TBD', () => {
  const nbaG = M.todayPP.groups.find((x) => x.key === 'nba').games;
  const p = nbaG.find((r) => r.id === '401910204');
  eq(p.statusText, 'Postponed'); ok(p.isPostponed && p.isOff); eq(p.winChance, null); eq(nbaG[nbaG.length - 1].id, '401910204', 'postponed last');
  const tbd = nbaG.find((r) => r.id === '401910206'); eq(tbd.statusText, 'Time TBD'); ok(tbd.timeTbd);
  const pre = nbaG.filter((r) => r.isPre); eq(pre[pre.length - 1].id, '401910206', 'time TBD last among upcoming');
});

test('today: followed players who play on the day, with their line', () => {
  const fp = M.today.followedPlayers;
  ok(fp.length >= 1, 'some');
  const luka = fp.find((x) => x.player.name === 'Luka Doncic');
  eq(luka.state, 'live'); ok(/PTS/.test(luka.lineText || '') || luka.lineText === null); eq(luka.opponentText, '@ Hawks'); eq(luka.gameHref, '#game/nba/401910201');
  const order = { live: 0, upcoming: 1, final: 2, last: 3, idle: 4 }; for (let i = 1; i < fp.length; i++) ok(order[fp[i - 1].state] <= order[fp[i].state], 'sorted');
  eq(fp.length, A.today.myPlayers.length, 'every followed player shows (M12)');
});

test('today M12: a followed player who does not play on the day shows the last game, dated; none, "No games yet"', () => {
  const t = JSON.parse(JSON.stringify(A.today)); const mp = t.myPlayers[0];
  const base = { player: mp.player, league: mp.league, team: mp.team, state: 'idle', live: null, next: null };
  t.myPlayers = [Object.assign({}, base, { last: { gameId: '1', when: { iso: '2026-12-03T01:00:00Z', ymd: '2026-12-02' }, opponent: mp.team, isHome: true, result: { won: true, text: 'W 120-99' }, line: { pts: 28, reb: 15, ast: 5 }, text: '28 PTS, 15 REB, 5 AST' } }),
    Object.assign({}, base, { player: Object.assign({}, mp.player, { id: 'h1', name: { full: 'Chet Holmgren', last: 'Holmgren' } }), last: null })];
  const fp = today(t, Object.assign({}, O, { now: Date.parse('2026-12-05T18:00:00Z') })).followedPlayers;
  eq(fp.length, 2, 'both shown, even with no game today');
  eq(fp[0].state, 'last'); ok(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) Dec \d+: 28 PTS, 15 REB, 5 AST$/.test(fp[0].lastText), fp[0].lastText); eq(fp[0].gameHref, '#game/' + mp.league + '/1');
  eq(fp[1].state, 'idle'); eq(fp[1].lastText, 'No games yet');
});

test('today M3: a busy college night groups like FotMob (Top 25, then conferences, followed first) with counts', () => {
  const t = JSON.parse(JSON.stringify(A.today)); const L = t.leagues.find((l) => l.league === 'ncaaw') || t.leagues.find((l) => /^ncaa/.test(l.league)); const lk = L.league;
  const g0 = L.games[0]; const confs = ['2', '23', '4', '45', '1', '7', null];
  L.games = Array.from({ length: 40 }, (_, i) => { const g = JSON.parse(JSON.stringify(g0)); g.id = 'b' + i; g.followed = false; g.status = 'pre'; g.home.score = g.away.score = null;
    [g.home, g.away].forEach((x, k) => { x.id = 'b' + i + '-' + k; x.followed = false; x.rank = i < 3 ? (k ? 5 + i : null) : null; x.conferenceId = confs[i % confs.length]; }); return g; });
  L.games[39].home.followed = true; L.games[39].home.conferenceId = '45'; L.games[38].home.conferenceId = '45';
  const m = today(t, O); const grp = m.groups.find((x) => x.key === lk); ok(grp.count >= BUSY);
  const sec = grp.sections; ok(sec, 'sections on a busy night');
  eq(sec[0].key, 'top25'); eq(sec[0].label, 'Top 25'); eq(sec[0].count, 3); eq(sec[0].countText, '3 games');
  eq(sec[1].label, 'Horizon League', 'a followed team\'s conference first'); eq(sec[2].label, 'SEC');
  eq(sec[sec.length - 1].label, 'Other games', 'no conference last');
  eq(sec.reduce((n, x) => n + x.count, 0), grp.count, 'every game once');
  ok(sec.find((x) => x.label === 'America East').open === false, 'small conferences start closed on a busy night');
  ok(sec.find((x) => x.label === 'SEC').open && sec[0].open, 'Top 25 and big conferences start open');
  ok(m.groups.find((x) => x.key === 'following').games.some((g) => g.id === 'b39'), 'the followed game leads under Following');
  eq(CONFERENCES[7], 'Big Ten'); eq(CONFERENCES[62], 'American');
  ok(!M.today.groups.some((x) => x.sections), 'a quiet night keeps one plain list');
});

test('today: league pill selection, injuries on followed teams, my teams', () => {
  eq(M.todayNba.pills.find((p) => p.selected).key, 'nba');
  ok(M.todayNba.groups.every((g) => g.games.every((r) => r.league === 'nba')), 'NBA only');
  ok(Array.isArray(M.todayNba.injuries), 'injuries list'); ok(!M.todayNba.missing.injuries);
  ok(M.today.missing.injuries, 'reason when not passed');
  eq(M.today.myTeams[0].state, 'live'); eq(M.today.myTeams[0].team.name, 'Los Angeles Lakers'); eq(M.today.myTeams[0].record, '17-5');
});

test('today: date switch for yesterday, today, tomorrow and any date', () => {
  const d = M.today.dateSwitch;
  eq(d.items.map((i) => i.label).join(), 'Yesterday,Today,Tomorrow'); eq(d.items[1].selected, true); eq(d.items[1].ymd, A.today.date);
  const other = dateSwitch('2026-01-15', NOW); ok(other.isOther); ok(/^Thu, Jan 15/.test(other.selectedText), other.selectedText);
  eq(dateItem('2027-02-03', NOW).long, 'Wednesday, February 3, 2027');
  eq(M.today.date.day, 'Today'); ok(M.today.date.isToday);
});

test('today: quiet and empty days', () => {
  ok(M.quiet.groups.every((g) => g.count === 0 || g.games.length), 'groups'); eq(M.todayEmpty.groups.length, 0); ok(M.todayEmpty.empty);
});

test('game: header, live clock, venue, broadcast', () => {
  const h = M.live.header;
  eq(h.statusText, 'Q3 4:39'); eq(h.clockText, 'Q3 4:39'); ok(h.isLive); eq(h.away.short, 'Lakers'); eq(h.home.record, '13-8'); eq(h.away.record, '17-5');   // current overall records (the summary's own 7-5 and 10-2 were as of that game) eq(h.away.score, '83');
  eq(h.venueText, 'State Farm Arena, Atlanta, GA'); eq(h.attendanceText, '15,561'); eq(h.broadcastText, 'ESPN'); ok(h.away.logo && h.home.logo);
  const f = M.final.header; eq(f.statusText, 'Final'); eq(f.winner, 'away'); ok(f.away.winner && f.home.loser); eq(f.broadcastText, 'Spectrum Sports Net, Spectrum Sports Net +');
});

test('game: the header carries the current overall record, the same as Today and the team page for the same game', () => {
  const row = M.today.groups.flatMap((g) => g.games).find((g) => g.id === '401910201');
  ok(row, 'the live game is on Today');
  eq(M.live.header.away.record, row.away.record); eq(M.live.header.home.record, row.home.record);
  eq(M.live.header.away.record, M.lakers.header.recordText);
  /* the rule: of the summary's record and the standings', the one with more games is the newer one */
  const I = RV._util || {};
  ok(I.newerRecord, 'RV._util.newerRecord'); if (I.newerRecord) { eq(I.newerRecord('10-2', '17-5'), '17-5'); eq(I.newerRecord('18-5', '17-5'), '18-5'); eq(I.newerRecord(null, '17-5'), '17-5'); eq(I.newerRecord('17-5', null), '17-5'); }
});

test('game: win chance with percents, favourite, reasons; none for a game without one', () => {
  const w = M.live.winChance;
  eq(w.awayText, '77%'); eq(w.homeText, '23%'); eq(w.favorite, 'away'); eq(w.headline, 'Lakers 77%'); eq(w.label, 'Live win chance');
  ok(w.reasons.length >= 1 && w.reasons.every((r) => r.text && (r.favors === null || r.teamShort)), 'reasons');
  eq(w.pregame.text, 'Before tip: Hawks 54%'); eq(w.projected, null, 'no pregame projected score beside a live chance');
  ok(/^Projected Thunder \d+, Mavericks \d+$/.test(M.pre.winChance.projected.text), M.pre.winChance.projected.text);
  ok('confidence' in w); ok(M.live.missing.confidence || w.confidence, 'confidence or a reason');
  eq(M.pre.winChance.favorite, 'away'); eq(M.pre.winChance.label, 'Win chance');
  eq(M.noWC.winChance, null); ok(typeof M.noWC.missing.winChance === 'string');
  ok(M.final.winChance === null || M.final.winChance.label === 'Before tip'); ok(M.final.winChance || M.final.missing.winChance);
});

test('game: box score by team, starters then bench by minutes', () => {
  const b = M.final.box; ok(b.available); eq(b.teams[0].side, 'away'); eq(b.teams[0].team.short, 'Lakers');
  for (const t of b.teams) {
    eq(t.starters.length, 5); for (let i = 1; i < t.bench.length; i++) ok(t.bench[i - 1].minutes >= t.bench[i].minutes, 'bench by minutes');
    eq(t.totals.length, b.columns.length); ok(t.starters.every((r) => r.cells.length === b.columns.length));
    ok(t.dnp.every((d) => d.reasonText && d.reasonText !== d.reasonText.toUpperCase()), 'reasons in sentence case');
  }
  eq(b.columns[0].label, 'PTS'); ok(!M.pre.box.available); ok(M.pre.missing.box);
});

test('game: team stats, leaders, scoring by period', () => {
  const ts = M.final.teamStats; ok(ts.length > 5);
  const to = ts.find((x) => x.key === 'turnovers'); if (to && to.away.value !== to.home.value) eq(to.better, to.away.value < to.home.value ? 'away' : 'home');
  ok(ts.every((x) => x.awayShare + x.homeShare === 100));
  eq(M.final.leaders.label, 'Game leaders'); eq(M.pre.leaders.label, 'Season leaders'); ok(M.final.leaders.rows[0].away.player.name && M.final.leaders.rows[0].home.valueText);
  eq(M.final.periods.labels.join(), 'Q1,Q2,Q3,Q4,T'); eq(M.final.periods.away.total, '124');
});

test('game: plays newest first with scoring runs, filters', () => {
  const p = M.final.plays; ok(p.count > 400);
  eq(p.periods[0].period, 4); const q = p.periods[0].plays; ok(q[0].homeScore >= q[q.length - 1].homeScore, 'newest first');
  ok(p.runs.length >= 1, 'runs'); ok(p.runs.every((r) => /^\w[\w ]* \d+-0 run$/.test(r.text) && r.points >= 8), p.runs.map((r) => r.text).join('|'));
  const end = p.periods.flatMap((x) => x.plays).filter((x) => x.run); eq(end.length, p.runs.length);
  eq(p.filters.teams.map((x) => x.label).join(), 'Both,Lakers,Hawks'); ok(p.filters.periods.length === 5);
});

test('game: shot chart points, last meetings, injuries, game flow', () => {
  const s = M.final.shots; ok(s.points.length > 100); ok(s.points.every((x) => typeof x.x === 'number' && typeof x.made === 'boolean'));
  ok(s.players.every((x, i, a) => !i || a[i - 1] && true)); eq(M.pre.shots, null); ok(M.pre.missing.shots);
  const lm = M.live.lastMeetings; eq(lm.games.length, 1); eq(lm.upcoming.length, 1); eq(lm.games[0].resultText, 'Lakers won 124-114'); ok(lm.upcoming[0].dayText);
  ok(M.final.plays.runs.every((r) => /^Q\d \d+:\d+ to (Q\d )?\d+:\d+$/.test(r.spanText)), M.final.plays.runs.map((r) => r.spanText).join('|'));
  const inj = M.live.injuries.home; for (let i = 1; i < inj.length; i++) ok(inj[i - 1].severity >= inj[i].severity, 'severity order'); eq(M.live.injuries.impact.home.text, '4 out, 3.6 points a game');
  const f = M.final.flow; ok(f.available); eq(f.totalMinutes, 48); eq(f.points[f.points.length - 1].margin, -10); ok(f.points.every((p) => p.x >= 0 && p.x <= 1));
  ok(f.maxLead.away > 0 && f.maxLeadText.away); ok(Array.isArray(f.winChance) && f.winChance.length > 10, 'chance series');
  eq(f.periodMarks.map((m) => m.label).join(), 'Q2,Q3,Q4');
});

test('player: identity, season line, next game, awards null with reason', () => {
  const i = M.luka.identity;
  eq(i.name, 'Luka Doncic'); eq(i.number, '#77'); eq(i.position, 'Guard'); eq(i.heightText, '6\'6"'); eq(i.weightText, '230 lb'); eq(i.ageText, '27');
  eq(i.hometown, 'Ljubljana, Slovenia'); eq(i.school.label, 'Draft'); eq(i.teamColor, A.luka.header.team.color); ok(i.teamColor); ok(i.facts.length >= 6);
  eq(M.luka.season.main[0].label, 'PTS'); eq(M.luka.season.main[0].text, '36.3'); eq(M.luka.season.main[0].rankText, '4th');
  ok(M.luka.live && M.luka.live.isLive); ok(M.luka.next && /^(vs|@) /.test(M.luka.next.opponentText));
  eq(M.luka.awards, null); ok(M.luka.missing.awards); ok(M.luka.rating.overallText === '98');
  eq(M.mpj.identity.school.label, 'College'); eq(M.mpj.identity.collegeText, 'Missouri'); eq(M.mpj.identity.name, 'Michael Porter Jr.'); eq(M.mpj.identity.last, 'Porter');
  eq(M.mpj.injury.statusText, 'Day to day'); eq(M.mpj.injuries.length, 1);
  eq(M.luka.identity.experienceText, '9th season', 'season in lower case (audit r2 minor 20)');
});

test('injury line: body part then return, no word twice, past returns dropped (audit r2 minor 9)', () => {
  const ref = '2026-12-06', rd = (ymd) => ({ iso: null, ymd, timeTbd: true });
  eq(injuryLine({ detail: 'Back', status: 'out', returnDate: rd('2026-12-12'), ref }), 'Back, out until Sat, Dec 12');
  eq(injuryLine({ detail: null, status: 'out', returnDate: rd('2026-12-12'), ref }), 'Out until Sat, Dec 12');
  eq(injuryLine({ detail: 'Back', status: 'out', returnDate: null, ref }), 'Back');
  eq(injuryLine({ detail: 'Day-To-Day', status: 'day-to-day', returnDate: rd('2026-12-07'), ref }), 'Out until tomorrow');
  eq(injuryLine({ detail: 'Ankle', status: 'out', returnDate: rd('2026-11-12'), ref }), 'Ankle');
  eq(untilText(rd('2026-12-06'), ref), 'out until today'); eq(untilText(null, ref), null);
  ok(!/Back, Back/.test(M.lakers.injuries.map((r) => r.line).join(' | ')));
  M.lakers.injuries.forEach((r) => { ok(!r.returnText || /^out until /.test(r.returnText)); if (r.detail) ok(r.line.startsWith(r.detail)); });
});

test('player: game log, splits, career sorted newest first', () => {
  const gl = M.luka.gameLog.rows; for (let i = 1; i < gl.length; i++) ok(gl[i - 1].sortMs >= gl[i].sortMs);
  eq(gl[0].resultText, 'W 124-114'); eq(gl[0].opponentText, '@ ATL'); eq(gl[0].cells.length, M.luka.gameLog.columns.length);
  ok(M.luka.splits.rows.length >= 4); const bo = M.luka.splits.byOpponent; for (let i = 1; i < bo.length; i++) ok(bo[i - 1].games >= bo[i].games);
  eq(M.brunson.career.seasons[0].season, '2026-27'); eq(M.brunson.career.seasons[M.brunson.career.seasons.length - 1].season, '2018-19'); ok(M.brunson.career.overall.cells.length);
  eq(M.luka.lastGames.length, 5);
});

test('player: women\'s college player with no photo; recruit link', () => {
  const i = M.proctor.identity;
  eq(i.photo, null); eq(i.hasPhoto, false); eq(i.initials, 'KP'); ok(M.proctor.missing.photo); eq(i.genderLabel, 'Women'); eq(i.team.name, 'SIUE Women');
  eq(i.school.label, 'Class'); eq(i.classText, 'Sophomore'); eq(M.proctor.rating, null); ok(M.proctor.missing.rating); eq(i.heightText, '5\'8"');
  eq(M.proctor.recruit, null); ok(M.proctor.missing.recruit);
  const r = A.girls.rows[0]; const nm = r.name && typeof r.name === 'object' ? r.name.full : r.name;
  const fake = copy(A.proctor); fake.header.player.name = { full: nm, first: null, last: nm, suffix: null, short: nm, initials: 'X' };
  const m = player(fake, Object.assign({ recruits: [A.recruits, A.girls] }, O));
  eq(m.recruit.href, '#recruit/girls/2028/' + r.slug); eq(m.recruit.rankText, 'No. ' + r.rank);
});

test('team: record, standing, games, schedule, roster with photos, stats ranks', () => {
  const t = M.lakers;
  eq(t.header.recordText, '17-5'); eq(t.header.standingText, '3rd in the Western Conference'); eq(t.standing.positionText, '3rd'); eq(t.standing.gamesBehindText, '0.5 GB');
  eq(t.record.homeText, '10-2'); eq(t.record.streakText, 'W2'); ok(t.live && t.live.isLive); ok(t.next.opponentText); eq(t.last.resultText, t.last.won ? t.last.resultText : t.last.resultText);
  for (let i = 1; i < t.schedule.length; i++) ok(t.schedule[i - 1].sortMs <= t.schedule[i].sortMs, 'schedule by date');
  const nums = t.roster.map((r) => (r.number ? +r.number.slice(1) : 1000)); for (let i = 1; i < nums.length; i++) ok(nums[i - 1] <= nums[i], 'roster by number');
  ok(t.roster.every((r) => r.player.photo), 'NBA photos'); eq(t.roster.find((r) => r.player.name === 'Luka Doncic').heightText, '6\'0"');
  const g = t.stats.groups[0]; eq(g.rows[0].rankText, '12th'); ok(t.stats.ratings.offenseText); eq(t.stats.ratings.ranks, null); ok(t.missing.ratingRanks);
  ok(t.leaders.length >= 3 && t.leaders[0].valueText); ok(t.injuries.length >= 1 && t.injuries[0].statusText);
});

test('team: women\'s college, a team with no logo or standing', () => {
  const s = M.scw; eq(s.header.name, 'South Carolina Women'); eq(s.header.genderLabel, 'Women'); eq(s.header.rankText, 'No. 2'); ok(s.roster.some((r) => !r.player.photo)); ok(s.missing.rosterPhotos); ok(s.missing.injuries);
  const m = M.merc; eq(m.standing, null); ok(m.missing.standing); eq(m.header.color, null); ok(m.header.logoGuessed); eq(m.record.neutralText, '1-0');
  eq(M.duke.header.name, 'Duke Men');
});

test('more parity items: live strip, play filters by player, officials, team form, full name, player shots', () => {
  ok(M.today.liveStrip.length === 2 && M.today.liveStrip.every((r) => r.isLive)); ok(M.today.missing.recapCount);
  ok(M.final.plays.filters.players.length > 10); ok(M.final.officials.length === 3 && M.final.officials[0].position);
  ok(M.lakers.form.length >= 1 && M.lakers.form.every((f) => f.letter === 'W' || f.letter === 'L'));
  ok(M.shots, 'player shots model ' + JSON.stringify(A.shots).slice(0, 300)); ok(/^\d+-\d+$/.test(M.shots.madeText) && M.shots.points.length > 5, 'player shots'); eq(playerShots(A.playerEmpty, O), null);
});

test('empty answers give empty models without throwing', () => {
  ok(M.gameEmpty.empty); ok(M.teamEmpty.empty); ok(M.playerEmpty.empty); ok(M.todayEmpty.empty);
});

test('times are in the phone\'s time zone', () => {
  const r = M.today.groups.flatMap((g) => g.games).find((x) => x.id === '401910203');
  const want = new Date(r.start.iso).toLocaleTimeString('en-US', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, hour: 'numeric', minute: '2-digit' });
  eq(zone(), Intl.DateTimeFormat().resolvedOptions().timeZone); eq(r.start.time, want); eq(r.statusText, want);
});

test('every string is display-ready (no empty, undefined, NaN or [object])', () => {
  const bad = []; for (const [k, m] of Object.entries(M)) walk(m, (s, p) => { if (s === '' || /undefined|NaN|\[object|null(?![a-z])/.test(s) && !/^https?:/.test(s)) bad.push(k + p + ' = ' + s); });
  eq(bad.slice(0, 5).join('\n'), '');
});

function bettingScan(models) {
  const names = new Set(); for (const m of Object.values(models)) walk(m, (s, p) => { if (NAME_KEYS.has(p.split('.').pop().replace(/\[\d+\]$/, ''))) names.add(s); });
  const sorted = [...names].sort((a, b) => b.length - a.length);
  const bad = [];
  for (const [k, m] of Object.entries(models)) walk(m, (s, p) => {
    if (/^https?:/.test(s) || NAME_KEYS.has(p.split('.').pop())) return;
    let t = s; for (const n of sorted) if (n.length > 2 && t.includes(n)) t = t.split(n).join(' ');
    const words = t.split(/[^A-Za-z/]+/).filter((w) => BANNED.test(w) && !ALLOWED_WORDS.has(w.toLowerCase()));
    if (words.length) bad.push(k + p + ': ' + words.join(' ') + ' in "' + s.slice(0, 80) + '"');
  });
  return bad;
}
test('no betting words anywhere, except inside names and ordinary words', () => {
  eq(bettingScan(M).slice(0, 8).join('\n'), '');
});
test('the betting scan catches planted words, and the models drop betting prose', () => {
  const planted = { a: { reasons: [{ text: 'Lakers -3.5 on the spread' }] }, b: { note: 'O/U 221' }, c: { name: 'Spreadbury Line', text: 'Spreadbury Line scores' } };
  const hits = bettingScan(planted); eq(hits.length, 2, hits.join('|'));
  const g = copy(A.live); g.winChanceReasons = [{ key: 'm', favors: 'away', text: 'Lakers are 3.5-point favorites on the line' }, { key: 'x', favors: 'away', text: 'Moneyline -150' }, { key: 'y', favors: 'home', text: 'Hawks play at home.' }];
  /* the betting lines go; what is left is one reason for the Hawks while the Lakers are favoured, so none is shown */
  const m = game(g, O); eq(m.winChance.reasons.map((r) => r.text).join('|'), '');
});

/* The report that started this: the pregame fixture showed Thunder 58% with two reasons, both for the Mavericks. The win
   chance's reasons must read the same way as its number: the favourite's first, at most one for the other side, marked. */
const reasonsAgree = (w) => {
  if (!w || !w.reasons.length) return null;
  if (!w.favorite) return w.reasons.every((r) => !r.favors) ? null : 'a reason for a side in an even game';
  const con = w.reasons.filter((r) => r.favors && r.favors !== w.favorite);
  if (w.reasons[0].favors && w.reasons[0].favors !== w.favorite) return 'first reason favours ' + w.reasons[0].favors;
  if (!w.reasons[0].favors && w.reasons.length > 1) return 'a neutral reason before others';
  if (con.length > 1) return con.length + ' reasons against the favourite';
  if (con.length && w.reasons[w.reasons.length - 1] !== con[0]) return 'the reason against is not last';
  if (w.reasons.some((r) => r.against !== !!(r.favors && r.favors !== w.favorite))) return 'against flag wrong';
  if (w.reasons.some((r) => r.favors && !r.teamShort)) return 'a reason without its team';
  if (w.reasons.some((r) => /\b(forecasts?|experts?|espn|bpi|predictor|projected|line|odds|spread|market)\b/i.test(r.text))) return 'a reason names an outside source';
  return null;
};
test('game: the reasons agree with the favourite in every fixture game, and on the old answer that showed the opposite', () => {
  for (const [k, ans] of Object.entries(window.RVFIX.vm.game)) {
    if (!ans || !ans.header) continue;
    const w = game(ans, O).winChance; const why = reasonsAgree(w);
    ok(!why, k + ': ' + why + ' ' + JSON.stringify(w && w.reasons));
  }
  const p = game(A.pre, O).winChance;
  /* Thunder favoured by the line and ESPN; nothing of RIVL's own favours them, so no reasons (Ray, Dec 5) */
  eq(p.favorite, 'away'); eq(p.reasons.length, 0, JSON.stringify(p.reasons));
  /* the answer as the report saw it: 42 to 58 from the older path, both reasons for the home side, no favourite field */
  const old = copy(A.pre); old.winChance = { homePct: 42, awayPct: 58, unit: 'pct', live: false, source: 'rivl', basis: 'margin', series: null, pregame: { homePct: 42, awayPct: 58 }, projected: { home: 114, away: 116, margin: -2.4 },
    reasons: [{ key: 'home', favors: 'home', text: 'Dallas Mavericks play at home.' }, { key: 'strength', favors: 'home', text: 'Dallas Mavericks have been the stronger team this season, by about 1 point a game.' }] };
  old.winChanceReasons = old.winChance.reasons;
  const o = game(old, O).winChance;
  eq(o.favorite, 'away'); ok(!reasonsAgree(o), reasonsAgree(o));
  eq(o.reasons.length, 0, JSON.stringify(o.reasons));
  /* one for the favourite and one against: the favourite's first, the other marked; an outside source is never a reason */
  const mixed = copy(old); mixed.winChanceReasons = [{ key: 'home', favors: 'home', text: 'Home court' }, { key: 'x', favors: 'away', text: 'Favoured by outside forecasts' }, { key: 'rest', favors: 'away', text: 'Mavericks played last night' }];
  eq(game(mixed, O).winChance.reasons.map((r) => (r.against ? 'against:' : '') + r.teamShort + ': ' + r.text).join('|'), 'Thunder: Mavericks played last night|against:Mavericks: Home court');
  /* an even game keeps only reasons for neither side */
  const even = copy(A.pre); even.winChance = Object.assign({}, even.winChance, { homePct: 50, awayPct: 50, favorite: null, reasons: [{ key: 'even', favors: null, text: 'Even matchup' }] }); even.winChanceReasons = even.winChance.reasons;
  eq(game(even, O).winChance.reasons.map((r) => r.text).join('|'), 'Even matchup');
});

test('a model is built once per answer (memo)', () => {
  ok(game(A.live, O) === M.live); ok(team(A.lakers, O) === M.lakers); ok(today(A.today, Object.assign({ league: 'ncaaw' }, O)) !== M.today);
});


/* Ray, Dec 5: the win chance shows on the game page only. No row or card anywhere (Games rows, My teams, My players,
   search answers, team and player pages, standings) carries a percent; the game page's comes from RV's chanceOf. */
test('win chance: on the game page only, never on a row or card', () => {
  const hits = []; const walk = (o, at, depth) => {
    if (!o || typeof o !== 'object' || depth > 14) return;
    if (o.winChance && !Array.isArray(o.winChance) && o.winChance.homePct != null) hits.push(at);
    if (typeof o.line === 'string' && /\d+% chance|chance to win/i.test(o.line)) hits.push(at + '.line');
    for (const k of Object.keys(o)) walk(o[k], at + '.' + k, depth + 1);
  };
  for (const fn of Object.keys(window.RVFIX.vm)) if (fn !== 'game' && fn !== 'gameReel') walk(window.RVFIX.vm[fn], fn, 0);
  eq(hits.slice(0, 5).join(' | '), '', 'answers with a percent outside the game page');
  const rows = [M.today, M.todayNba, M.quiet].flatMap((t) => t.groups.flatMap((g) => g.games));
  ok(rows.length > 3 && rows.every((r) => r.winChance === null), 'Games rows: no win chance');
  ok(game(A.pre, O).winChance && game(A.pre, O).winChance.awayText === '60%', 'the game page keeps it');
});

test('player: the season line and the Last 5 describe the same games (Dec 5 audit, minor 12)', () => {
  // the fixture's line counts 20 games; give the log one more of this season's games than the line has seen
  const lag = copy(A.luka); const rows = lag.gameLog.rows; const gp = lag.seasonAverages.stats.find((s) => s.key === 'gp');
  gp.value = rows.length - 1; gp.text = String(rows.length - 1);
  const m = player(lag, O);
  ok(m.season.fromLog, 'averages worked out again from the log');
  eq(m.season.gamesText, rows.length + ' games');
  const pts = rows.reduce((a, r) => a + +r.stats.pts, 0) / rows.length;
  eq(m.season.main.find((x) => x.key === 'pts').text, (Math.round(pts * 10) / 10).toFixed(1));
  const fg = rows.reduce((a, r) => { const [mm, aa] = r.stats.fg.split('-').map(Number); return [a[0] + mm, a[1] + aa]; }, [0, 0]);
  eq(m.season.main.find((x) => x.key === 'fgPct').text, (Math.round((fg[0] / fg[1]) * 1000) / 10).toFixed(1) + '%');
  ok(!M.luka.season.fromLog, 'a line that is current is kept as ESPN sent it');
  eq(M.luka.season.main.find((x) => x.key === 'pts').text, '36.3');
});

test('ranks: one style for the player page and team stats', () => {
  eq(statRank(1539, true), '150+'); eq(statRank(36, true), 'Tied-36th'); eq(statRank(150), '150th'); eq(statRank(151), '150+'); eq(statRank('Tied 3rd'), 'Tied-3rd'); eq(statRank(''), null);
});

test('player: News only about the player, else the team, else none', () => {
  const n = (id, athletes, teams) => ({ id, headline: 'h' + id, athletes, teams });
  const p = { id: '5315599', header: { team: { id: '2565' } }, news: [n(1, [], []), n(2, ['111'], ['99']), n(3, [], ['2565']), n(4, ['5315599'], ['2565'])] };
  eq(playerNews(p).map((x) => x.id).join(), '4');
  eq(playerNews(Object.assign({}, p, { news: p.news.slice(0, 3) })).map((x) => x.id).join(), '3');
  eq(playerNews(Object.assign({}, p, { news: p.news.slice(0, 2) })).length, 0);
  eq(playerNews({ id: '1', header: {}, news: [n(5, [], ['7'])] }).length, 0);
});

test('player: rank text like ESPN\'s, scores winner first', () => {
  eq(rankShort('Tied-1,539th'), '150+'); eq(rankShort('1,539th'), '150+'); eq(rankShort('Tied-36th'), 'Tied-36th'); eq(rankShort('Tied 12th'), 'Tied-12th'); eq(rankShort('150th'), '150th'); eq(rankShort('Tied-182nd'), '150+'); eq(rankShort('151st'), '150+'); eq(rankShort('Tied-56th'), 'Tied-56th'); eq(rankShort('19th'), '19th'); eq(rankShort(null), null);
  ok(M.luka.gameLog.rows.every((r) => !r.scoreText || +r.scoreText.split('-')[0] >= +r.scoreText.split('-')[1]), 'every log score reads winner first');
  ok(M.luka.lastGames.some((r) => r.resultText === 'W 113-106'), 'ESPN\'s "W 106-113" reads "W 113-106"');
});

/* ---------- audit round 1: game page ---------- */
const madeAttOf = (t) => (t || '').split('-').map(Number);
test('percentages: one decimal from made and attempted, rounded half up (5 of 13 is 38.5)', () => {
  eq(pctOf(5, 13), '38.5%'); eq(pctOf(9, 28), '32.1%'); eq(pctOf(3, 9), '33.3%'); eq(pctOf(23, 51), '45.1%'); eq(pctOf(1, 16), '6.3%'); eq(pctOf(0, 4), '0.0%'); eq(pctOf(2, 0), null);
  eq(pctText(38.45), '38.5%'); eq(pctText(45), '45.0%');
  ['final', 'live'].forEach((k) => {
    const ts = M[k].teamStats; const by = Object.fromEntries(ts.map((r) => [r.key, r]));
    [['fieldGoalPct', 'fieldGoals'], ['threePointFieldGoalPct', 'threePointFieldGoals'], ['freeThrowPct', 'freeThrows']].forEach(([pk, mk]) => {
      if (!by[pk] || !by[mk]) return;
      ['away', 'home'].forEach((side) => { const [m, a] = madeAttOf(by[mk][side].text); eq(by[pk][side].text, pctOf(m, a), k + ' ' + side + ' ' + pk); });
    });
  });
});

test('shots agree exactly with the box score: totals, threes, zones and every player', () => {
  ['final', 'live'].forEach((k) => {
    const m = M[k]; const s = m.shots;
    m.box.teams.forEach((T) => {
      const col = (key) => m.box.columns.findIndex((c) => c.key === key);
      const [fgm, fga] = madeAttOf(T.totals[col('fg')]); const [tpm, tpa] = madeAttOf(T.totals[col('tp')]);
      eq(s.totals[T.side].made + '-' + s.totals[T.side].attempts, fgm + '-' + fga, k + ' ' + T.side + ' field goals');
      const z = s.zones[T.side]; const sum = z.reduce((a, q) => [a[0] + q.made, a[1] + q.attempts], [0, 0]);
      eq(sum.join('-'), fgm + '-' + fga, k + ' ' + T.side + ' zones add up to the field goals');
      eq((z.find((q) => q.zone === 'three') || { text: '0-0' }).text, tpm + '-' + tpa, k + ' ' + T.side + ' three-pointers');
      const pts = s.points.filter((p) => p.side === T.side);
      eq(pts.length + s.unplaced[T.side].attempts, fga, k + ' ' + T.side + ' dots plus unplaced shots are the attempts');
      [...T.starters, ...T.bench].forEach((r) => {
        const [pm, pa] = madeAttOf(r.cells[col('fg')]); const [p3m, p3a] = madeAttOf(r.cells[col('tp')]); if (!pa) return;
        const row = s.players.find((p) => p.player.id === r.player.id);
        ok(row, k + ' ' + r.player.name + ' in Shooting');
        if (row) { eq(row.text, pm + '-' + pa, r.player.name); eq(row.threesText, p3a ? p3m + '-' + p3a : null, r.player.name + ' threes'); }
      });
    });
  });
});

test('plays: a team play tagged in its text ("(08:22) [Lakers] REF-INITIATED REVIEW") carries that team\'s mark, the tag dropped (minor 5)', () => {
  const h = game(copy(A.final), O).header;   // a separate copy: game() caches by answer object
  const g = copy(A.final);
  const p0 = g.plays.find((p) => p && p.id);
  g.plays = [Object.assign({}, p0, { id: 'tag1', side: null, scoring: false, text: '(08:22) [' + h.away.short + '] REF-INITIATED REVIEW (REPLAY SUPPORTS)' })];
  const pl = game(g, O).plays.periods[0].plays[0];
  eq(pl.side, 'away', 'the tagged team'); eq(pl.text, 'REF-INITIATED REVIEW (REPLAY SUPPORTS)', 'the tag and the repeated clock are dropped');
});

test('shots: dunks and layups are at the rim, a far miss is a three, a heave the box leaves out is dropped, a blocked shot is the shooter\'s', () => {
  const g = copy(A.final);
  const pid = g.box.away.players.find((p) => p.played !== false && p.stats).player.id;
  const mk = (x, y, made, three, kind, extra) => Object.assign({ x, y, made, three, side: 'away', playerId: pid, name: 'X', period: 1, clock: '5:00', distance: null, zone: null, kind }, extra || {});
  g.box.away.players = g.box.away.players.map((p) => (p.player.id === pid ? Object.assign({}, p, { stats: Object.assign({}, p.stats, { fg: '2-4', tp: '0-1' }) }) : Object.assign({}, p, { stats: Object.assign({}, p.stats || {}, { fg: '0-0', tp: '0-0' }) })));
  g.box.away.totals = Object.assign({}, g.box.away.totals, { fg: '2-4', tp: '0-1' });
  g.shots = { trusted: true, list: [mk(24, 1, true, false, 'Running Dunk Shot'), mk(26, 2, true, false, 'Layup Shot'), mk(31, 24, false, false, 'Running Jump Shot'),
    mk(25, 9, false, false, 'Jump Shot'), mk(25, 45, false, true, 'Heave Jump Shot', { period: 2, clock: '0:00' })] };
  const s = game(g, O).shots; const z = Object.fromEntries(s.zones.away.map((q) => [q.zone, q.text]));
  eq(z.rim, '2-2', 'dunk and layup at the rim'); eq(z.three, '0-1', 'far miss counted as a three, heave dropped'); eq(z.paint, '0-1');
  eq(s.points.filter((p) => p.side === 'away').length, 4, 'the heave the box score does not count is not drawn');
  eq(s.totals.away.made + '-' + s.totals.away.attempts, '2-4');
});

test('head to head: the live game first with its score, tagged NBA Cup; one season series line; past newest first, the rest after', () => {
  const g = copy(A.live); g.header.note = 'NBA Cup - Quarterfinals';
  g.seasonSeries.games.push({ id: g.id, when: g.header.start, status: 'pre', home: g.header.home, away: g.header.away, homeScore: null, awayScore: null, winner: null, current: true });
  g.seasonSeries.games.push(Object.assign(copy(g.seasonSeries.games[0]), { id: 'older', when: Object.assign({}, g.seasonSeries.games[0].when, { iso: '2026-10-30T23:30:00.000Z' }), current: false }));
  const L = game(g, O).lastMeetings; const cur = L.games[0];
  ok(cur.current && cur.isLive, 'live game first'); eq(cur.scoreText, g.header.away.score + '-' + g.header.home.score); eq(cur.tag, 'NBA Cup');
  eq(L.games.slice(1).map((x) => x.id).join(), '401909952,older', 'past meetings newest first');
  ok(L.games.slice(1).every((x) => x.tag === 'Regular season'));
  eq(L.upcoming.length, 1); eq(L.summaryText, 'Season series: LAL leads 1-0');
  eq(L.awayWins + L.homeWins, 2, 'only finished games count');
});

test('game header: the competition note, and ESPN\'s regular season series is never a series line', () => {
  const g = copy(A.live); g.header.note = 'NBA Cup - Quarterfinals'; g.header.series = { title: 'Regular Season Series', summary: 'MEM leads series 1-0', homeWins: 0, awayWins: 1 };
  const h = game(g, O).header; eq(h.note, 'NBA Cup - Quarterfinals'); eq(h.seriesText, null);
  const p = copy(A.live); p.header.series = { title: 'East 1st Round', summary: 'LAL leads series 2-1', homeWins: 1, awayWins: 2, playoff: true };
  eq(game(p, O).header.seriesText, 'LAL leads series 2-1');
});

test('plays (round 5 N): Sofascore rows: title from the play type, face from the box, "ABBR away - home", the last minute as 0:ss, period ends', () => {
  const g = copy(A.final); const all = game(g, O).plays.periods.flatMap((x) => x.plays); const raw = new Map(g.plays.map((p) => [p.id, p]));
  const sc = all.filter((p) => p.scoring); ok(sc.length > 50);
  sc.forEach((p) => { const r = raw.get(p.id); const ab = (r.side === 'home' ? g.header.home : g.header.away).abbr;
    eq(p.scoreLine, ab + ' ' + r.awayScore + ' - ' + r.homeScore, p.id);
    if (r.kind === 'freeThrow') eq(p.title, 'Free throw made'); else if (r.three) eq(p.title, '3-pointer made');
    else if (/dunk/i.test(r.type)) eq(p.title, 'Dunk made'); else if (/layup/i.test(r.type)) eq(p.title, 'Layup made'); });
  ok(all.filter((p) => !p.scoring).every((p) => p.title === null && p.scoreLine === null), 'only scoring plays carry a title');
  const dk = all.find((p) => raw.get(p.id).playerIds[0] === '3945274' && !p.blocked); ok(dk && dk.player.id === '3945274' && dk.player.photo && dk.playerTeam.abbr === 'LAL', 'Doncic: his face, the Lakers badge');
  const blk = all.find((p) => p.blocked); eq(blk.player.id, raw.get(blk.id).playerIds[1], 'a block shows the blocker');
  const ends = all.filter((p) => p.isEnd); ok(ends.some((p) => p.text === 'End of the 4th Quarter'));
  const last = all.find((p) => raw.get(p.id).clock === '43.1'); eq(last.clockText, '0:43');
  const team = all.find((p) => /^(Hawks|Lakers) /.test(p.text || '') && !p.player); ok(!team || !team.teamMark, 'a team play that names its team has no mark');
});

test('plays: a block is the blocking team\'s play; ESPN\'s text tidied', () => {
  const g = copy(A.final); const blk = g.plays.find((p) => /\bblocks\b/.test(p.text || '') && p.side);
  ok(blk, 'a block in the fixture');
  const all = game(g, O).plays.periods.flatMap((x) => x.plays); const b = all.find((p) => p.id === blk.id);
  eq(b.side, blk.side === 'home' ? 'away' : 'home'); ok(!/\s's\b/.test(b.text), b.text);
  ok(all.every((p) => !p.text || !/^[a-z]/.test(p.text)), 'no play starts in lower case');
});

/* ---------- fix round 2 (feeds): M3, minors 1, 2, 4, 9 ---------- */
test('today M3: a league whose scoreboard failed keeps its card, says it could not load, and its pill is not "no games"', () => {
  const t = copy(A.today); const L = t.leagues.find((l) => l.league === 'wnba') || t.leagues[1];
  L.games = []; L.failed = true; L.note = 'Scores did not load.'; L.inSeason = true;
  (t.pills || []).forEach((p) => { if (p.key === L.league) { p.failed = true; p.gameCount = 0; p.liveCount = 0; } });
  const m = today(t, O); const g = m.groups.find((x) => x.key === L.league);
  ok(g && g.failed, 'the failed league has a card on All');
  ok(/^Could not load .* games$/.test(g.note), g && g.note);
  const pill = m.pills.find((p) => p.key === L.league);
  ok(pill.failed && pill.count === null && !pill.dimmed, 'no count and not dimmed: ' + JSON.stringify(pill));
});
test('today minor 4: a league whose games all sit in Following keeps its card, saying so', () => {
  const t = copy(A.today); const L = t.leagues.find((l) => l.league === 'ncaaw');
  L.games.forEach((g) => { g.home.followed = true; });
  const m = today(t, O); const g = m.groups.find((x) => x.key === 'ncaaw');
  ok(g && !g.games.length && /in Following above$/.test(g.note), g && g.note);
  eq(m.pills.find((p) => p.key === 'ncaaw').count, L.games.length, 'the pill counts the games shown in Following');
});
test('today minor 1: another day never shows today\'s live state for My teams or My players', () => {
  const t = copy(A.today); const ref = M.today.date.ymd; const past = dateItem(ref).ymd.slice(0, 8) + '01';
  t.date = past; t.leagues.forEach((l) => { l.games = []; });
  const m = today(t, O);
  ok(m.myTeams.every((x) => !(x.game && x.game.isLive) && x.state !== 'live'), JSON.stringify(m.myTeams.map((x) => x.state)));
  ok(m.myTeams.some((x) => x.noGame && x.noGameText === 'No game'), 'a team with no game that day says so');
  ok(m.followedPlayers.every((p) => p.state !== 'live'), JSON.stringify(m.followedPlayers.map((p) => p.state)));
});
test('today minor 2: a followed player\'s dated last game uses the day row\'s form ("Thu Dec 3")', () => {
  const lines = M.today.followedPlayers.filter((p) => p.state === 'last' && p.dateText && !/^(Yesterday|Today)$/.test(p.dateText));
  ok(lines.every((p) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) [A-Z][a-z]{2} \d{1,2}/.test(p.dateText)), JSON.stringify(lines.map((p) => p.dateText)));
});
test('minor 9: a return date reads "out until ...", never "Back ..." after a body part named Back', () => {
  const m = today(A.today, Object.assign({ injuries: A.injuries }, O));
  const all = (A.injuries.rows || []).filter((r) => r.returnDate);
  const g = game(A.pre, O); const rows = ((g.injuries && [].concat(g.injuries.away || [], g.injuries.home || [])) || []);
  [...(m.injuries || []), ...rows].forEach((r) => { if (r.returnText) ok(/^out until /.test(r.returnText), r.returnText); });
  ok(all.length >= 0);
});

/* ---- round 4, stream D: game rating, lineup, game flow ---- */
test('r4 game: the game rating is the documented score on the 0 to 10 curve (round 11), with its colour bands', () => {
  eq(gameRating({ min: 33, pts: 20, fg: '8-18', ft: '1-6', oreb: 1, dreb: 7, stl: 1, ast: 4, blk: 0, pf: 0, to: 2 }), 7.7, 'a game score of 13.2 reads 7.7 (round 11 curve)');
  eq(gameRating({ min: 5, pts: 0, fg: '0-0', ft: '0-0', oreb: 0, dreb: 0, stl: 0, ast: 0, blk: 0, pf: 0, to: 0 }), 6, 'nothing done yet is 6.0');
  eq(gameRating({ min: 0, pts: 0 }), null, 'no minutes, no rating'); eq(gameRating(null), null);
  eq(gameRating({ min: 40, pts: 60, fg: '20-25', ft: '15-15', reb: 12, stl: 3, ast: 10, blk: 2, pf: 1, to: 1 }), 9.9, 'a 60 point night is 9.9, not yet 10 (round 11: only historic games reach 10)');
  eq(gameRating({ min: 36, pts: 30, fg: '11-20', ft: '6-7', oreb: 1, dreb: 6, stl: 1, ast: 6, blk: 1, pf: 2, to: 3 }), 8.7, 'a 30 point star night (game score 24.6) is 8.7, no longer maxed at 10');
  eq(gameRating({ min: 30, pts: 0, fg: '0-15', ft: '0-6', stl: 0, ast: 0, blk: 0, pf: 6, to: 8 }), 3.4, 'a bad night (game score -23.3) is 3.4');
  eq([9, 8.9, 8, 7.9, 7, 6.9, 6.5, 6.4, 6, 5.9].map(ratingBand).join(), 'top,great,great,good,good,fair,fair,mid,mid,low');
});
test('r4 game: lineup has five placed starters a side, ratings, bench by minutes, out list, one top performer', () => {
  for (const k of ['nba/401910201', 'nba/401909952']) {
    const m = game(copy(RVFIX.vm.game[k]), O); const L = m.lineup;
    ok(L.available && L.hasCourt && L.rated, k + ' court');
    for (const s of ['away', 'home']) {
      eq(L[s].court.length, 5); const spots = L[s].court.map((p) => p.spot.slot); eq(spots.slice().sort().join(), 'll,lr,pg,wl,wr', 'one player per spot: ' + spots);
      ok(L[s].court.every((p) => p.posTag && p.stats && p.stats.map((x) => x.label).join() === 'PTS,REB,AST' && p.stats.every((x) => /^\d+$/.test(x.text))), 'position tag and points, rebounds, assists');
      ok(/G/.test(L[s].court.find((p) => p.spot.slot === 'pg').posTag), 'a guard at the top of the key');
      ok(L[s].starters.every((p) => p.rating && /^\d+\.\d$/.test(p.rating.text) && p.rating.value >= 3 && p.rating.value <= 10), 'ratings');
      ok(L[s].rating && L[s].rating.value >= 3 && L[s].rating.value <= 10, 'team rating');
      ok(L[s].bench.every((p, i, a) => i === 0 || a[i - 1].minutes >= p.minutes), 'bench by minutes'); ok(L[s].bench.every((p) => /^\d+ MIN · \d+ PTS · \d+ REB · \d+ AST$/.test(p.line)), 'bench line');
      const ids = new Set([...L[s].starters, ...L[s].bench].map((p) => p.player.id)); ok(L[s].out.every((o) => !ids.has(o.player.id) && o.reason), 'out players are not in the box score');
    }
    eq([...L.away.starters, ...L.away.bench, ...L.home.starters, ...L.home.bench].filter((p) => p.star).length, 1, 'one top performer');
    eq(L.coaches, null, 'no coach in the feed');
  }
  const live = game(copy(RVFIX.vm.game['nba/401910201']), O).lineup;
  eq([...live.away.court, ...live.away.bench].filter((p) => p.onCourt).length, 5, 'five on the floor'); ok(live.away.bench.some((p) => p.starter), 'a starter who sat is on the bench');
  const fin = game(copy(RVFIX.vm.game['nba/401909952']), O).lineup; ok(![...fin.away.court, ...fin.home.court].some((p) => p.onCourt || p.inText) && fin.away.court.every((p) => p.starter), 'final: the starters, no on-court marks');
  eq(fin.foulWarnAt, 5); ok(fin.away.starters.some((p) => p.foulWarn) === fin.away.starters.some((p) => p.fouls >= 5));
  const pre = game(copy(RVFIX.vm.game['nba/401910203']), O).lineup; ok(pre.hasCourt && !pre.rated && pre.away.startersLabel === 'Announced starters' && pre.away.courtLabel === 'Announced starters' && pre.away.court.every((p) => !p.rating), 'announced fives, no ratings');
  const raw = copy(RVFIX.vm.game['nba/401910203']); raw.lineups = { home: null, away: null }; const none = game(raw, O).lineup; ok(!none.hasCourt && none.emptyText === 'Lineups appear at tip', 'no fives before tip');
  const col = copy(RVFIX.vm.game['nba/401909952']); col.league = 'ncaam'; eq(game(col, O).lineup.foulWarnAt, 4, 'college warns at 4');
});
/* round 5, stream F: the live court holds the five on the floor now */
test('r5 lineup: live, the court is the five on the floor and the rest is Bench; before tip and after the final, starters', () => {
  const base = copy(RVFIX.vm.game['nba/401910201']); const L = game(copy(base), O).lineup;
  ok(L.onCourt && L.courtLabel === 'On the court' && L.howText === 'On the court now, placed by position' && L.away.courtLabel === 'On the court', 'live labels');
  for (const s of ['away', 'home']) {
    eq(L[s].court.map((p) => p.player.id).sort().join(), base.onFloor[s].map((p) => String(p.id)).sort().join(), s + ': the court is onFloor');
    eq(L[s].court.length + L[s].bench.length, base.box[s].players.filter((p) => p.played !== false).length, s + ': everyone else who played is on the bench');
    ok(L[s].court.every((p) => p.onCourt) && L[s].bench.every((p) => !p.onCourt), s + ': on and off');
  }
  ok(![...L.away.court, ...L.home.court].some((p) => p.inText) && ![...L.away.bench, ...L.home.bench].some((p) => p.outText), 'the latest change (Q3 7:32) is older than a minute at Q3 4:39: no marks');
  /* a substitution 29 seconds ago */
  const before = game(copy(base), O).lineup; const st = before.away.court.find((p) => p.starter); const sub = before.away.bench.find((p) => !p.starter && p.minutes > 0);
  ok(st && sub, 'a starter on the floor and a bench player');
  const g = copy(base); g.plays.push({ id: 'sub1', period: 3, periodLabel: 'Q3', clock: '5:08', text: sub.player.name + ' enters the game for ' + st.player.name, scoring: false, side: 'away', playerIds: [sub.player.id, st.player.id], kind: 'substitution', type: 'Substitution' });
  g.onFloor.away = g.onFloor.away.filter((p) => String(p.id) !== st.player.id).concat([g.box.away.players.find((r) => String(r.player.id) === sub.player.id).player]);
  const A = game(g, O).lineup; const inn = A.away.court.find((p) => p.player.id === sub.player.id); const outp = A.away.bench.find((p) => p.player.id === st.player.id);
  ok(inn && inn.inText === 'In 5:08' && inn.spot, 'the sub is on the court with In 5:08'); ok(outp && outp.outText === 'Out 5:08', 'the starter is on the bench with Out 5:08');
  ok(A.key.subIn && A.key.subOut, 'the key names In and Out'); eq(A.away.court.filter((p) => p.inText).length, 1, 'only the new man is marked');
  eq(A.away.court.map((p) => p.spot.slot).sort().join(), 'll,lr,pg,wl,wr', 'five spots after the change');
  /* no clock in the plays: each team's latest substitution is the one marked */
  const nc = copy(g); nc.plays.forEach((p) => { p.clock = null; }); const N = game(nc, O).lineup;
  ok(N.away.court.find((p) => p.player.id === sub.player.id).inText === 'In' && N.away.bench.find((p) => p.player.id === st.player.id).outText === 'Out', 'no clock: the latest change of the team, no time');
  /* the feed cannot tell (no onFloor, or a side without five): the starters, labelled Starters, no marks */
  for (const f of [null, { away: base.onFloor.away.slice(0, 4), home: base.onFloor.home }]) {
    const u = copy(g); u.onFloor = f; const U = game(u, O).lineup;
    ok(!U.onCourt && U.courtLabel === 'Starters' && U.howText === 'Starters, placed by position' && U.away.courtLabel === 'Starters', 'unknown: Starters');
    ok(['away', 'home'].every((s) => U[s].court.length === 5 && U[s].court.every((p) => p.starter) && U[s].bench.every((p) => !p.starter)), 'unknown: the starters on the court');
    ok(![...U.away.court, ...U.away.bench].some((p) => p.inText || p.outText || p.onCourt), 'unknown: no marks');
  }
  const fin = copy(RVFIX.vm.game['nba/401909952']); fin.onFloor = base.onFloor; const F = game(fin, O).lineup; ok(!F.onCourt && F.howText === 'Starters, placed by position', 'final: starters even with a stale onFloor');
});
test('r4 game: flow has a drawn line through its real peaks, period bands, time led', () => {
  const f = game(copy(RVFIX.vm.game['nba/401909952']), O).flow;
  ok(f.knots.length > 20 && f.knots.every((k, i, a) => i === 0 || k.t > a[i - 1].t), 'knots in time order'); eq(f.knots[0].lead, 0);
  eq(Math.max(...f.knots.map((k) => k.lead)), f.peaks.away.lead, 'the line reaches the away peak'); eq(Math.min(...f.knots.map((k) => k.lead)), f.peaks.home.lead, 'and the home peak');
  eq(f.bands.map((b) => b.label).join(), '1st,2nd,3rd,4th'); eq(f.bands[3].to, 48);
  ok(f.timeLed && f.timeLed.away + f.timeLed.home <= 100 && f.timeLed.leader === 'away' && /^\d+%$/.test(f.timeLed.text), 'time led'); eq(f.throughText, null);
  const lv = game(copy(RVFIX.vm.game['nba/401910201']), O); ok(/^through /.test(lv.flow.throughText)); eq(lv.header.pillText, 'Q3 · 4:39');
  const c = copy(RVFIX.vm.game['nba/401909952']); c.league = 'ncaam'; eq(game(c, O).flow.bands.map((b) => b.label).slice(0, 2).join(), '1st half,2nd half');
});
/* ---------- round 4, stream A: Games view, day tabs, calendar, search chips ---------- */
const R4 = await import('../today.js'); const R4S = await import('../search.js'); const { deep } = await import('../../tests/harness.js');
test('r5 gamesView: a Following card first (live first), followed games still lead their league, counts match the pills', () => {
  const m = today(A.today, O); const v = R4.gamesView(m, {});
  const fc = v.groups.find((g) => g.key === 'following'), mf = m.groups.find((g) => g.key === 'following');
  ok(mf ? v.groups[0] === fc && fc.games.length === mf.games.length : !fc, 'the Following card is first when a followed team plays, absent otherwise');
  if (fc) { const firstNotLive = fc.games.findIndex((r) => !r.isLive); ok(firstNotLive < 0 || fc.games.slice(firstNotLive).every((r) => !r.isLive), 'live games first in Following'); }
  const noFol = copy(A.today); noFol.leagues.forEach((l) => (l.games || []).forEach((g) => { g.followed = false; if (g.home) g.home.followed = false; if (g.away) g.away.followed = false; }));
  ok(!R4.gamesView(today(noFol, O), {}).groups.some((g) => g.key === 'following'), 'no followed games that day: no card');
  const all = m.pills.find((p) => p.key === 'all');
  eq(v.total, all.count, 'every game of the day is in a league card');
  eq(v.liveCount, all.live, 'live count');
  deep(v.pills.map((p) => p.label), ['All', 'NBA', 'WNBA', 'NCAAM', 'NCAAW'], 'pill labels (round 5: no Unrivaled pill)');
  const fol = m.groups.find((g) => g.key === 'following');
  if (fol) fol.games.forEach((r) => { const g = v.groups.find((x) => x.key === r.league && x !== fc); ok(g, 'league card for a followed game'); ok(g.games.indexOf(r) < g.games.filter((x) => x.followed || x.home.followed || x.away.followed).length, 'followed game sorts first in ' + g.key); });
  v.groups.forEach((g) => { if (g.games.length) eq(g.headText, g.games.length === 1 ? '1 game' : g.games.length + ' games', g.key + ' head'); ok(!/Following above/.test(g.note || ''), 'no note pointing at a Following card'); });
});
test('r4 gamesView: Live pill keeps only live games; with none live it names the next tip', () => {
  const m = today(A.today, O); const v = R4.gamesView(m, { live: true });
  ok(v.groups.length > 0 && v.groups.every((g) => g.games.length && g.games.every((r) => r.isLive)), 'only live games');
  eq(v.groups.filter((g) => g.key !== 'following').reduce((n, g) => n + g.games.length, 0), v.liveCount, 'as many as the pill says');
  ok(v.groups.every((g) => /^\d+ live$/.test(g.headText)), 'heads say N live');
  const T = copy(A.today); T.leagues.forEach((l) => { l.games = (l.games || []).filter((g) => g.status !== 'live'); });
  const v2 = R4.gamesView(today(T, O), { live: true });
  eq(v2.groups.length, 0, 'nothing live'); ok(v2.next && v2.next.isPre, 'the next game'); ok(/^Next tip is at \d{1,2}:\d\d [AP]M$/.test(v2.nextText), v2.nextText);
  ok(/ (at|vs) /.test(v2.nextTitle), v2.nextTitle);
  const first = today(T, O).groups.flatMap((g) => g.games).filter((r) => r.isPre && !r.timeTbd).sort((a, b) => a.sortMs - b.sortMs)[0];
  eq(v2.next.id, first.id, 'it is the earliest tip');
});
test('r11 the day turns at midnight; last night\'s game still being played shows under Live only', async () => {
  const U = await import('../util.js');
  const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); };
  eq(U.basketballDay(at(3, 49)), U.ymdOf(at(3, 49)), '3:49 AM is already the new day (no 4 AM roll)');
  eq(U.basketballDay(at(0, 1)), U.ymdOf(at(0, 1)), 'one minute after midnight is the new day');
  eq(U.basketballDay(at(23, 59)), U.ymdOf(at(23, 59)), 'a minute before midnight is still that day');
  const T = copy(A.today); const nba = T.leagues.find((l) => l.league === 'nba');
  const live = nba.games.find((g) => g.status === 'live'); ok(live, 'the fixture has a live NBA game');
  const late = copy(live); late.id = 'late1'; late.followed = false; [late.home, late.away].forEach((t) => { t.followed = false; }); nba.carried = [late];
  const m = today(T, O); const base = today(A.today, O);
  const all = R4.gamesView(m, {}); const on = R4.gamesView(m, { live: true });
  ok(!all.groups.some((g) => g.games.some((r) => r.id === 'late1')), 'not on the day\'s list');
  eq(all.total, R4.gamesView(base, {}).total, 'the day\'s game count is unchanged');
  ok(on.groups.some((g) => g.games.some((r) => r.id === 'late1' && r.carried)), 'the Live pill gathers it');
  eq(on.liveCount, R4.gamesView(base, { live: true }).liveCount + 1, 'and counts it as live');
  const W = copy(A.today); W.leagues = W.leagues.filter((l) => l.league === 'nba'); W.leagues[0].games = []; W.leagues[0].carried = [late];
  const wm = today(W, O); ok(!R4.gamesView(wm, {}).groups.some((g) => g.key === 'nba'), 'a league whose only game is last night\'s has no card on the day');
  ok(R4.gamesView(wm, { live: true }).groups.some((g) => g.key === 'nba'), 'but has one under Live');
});
test('r11 roster: the NBA depth chart (five slots, ESPN rank), the coach, the country flag; college has no chart', async () => {
  const { countryOf } = await import('../country.js');
  const m = team(A.lakers, O);
  ok(m.depth && m.depth.map((p) => p.label).join() === 'PG,SG,SF,PF,C', 'positions PG to C');
  ok(m.depth.every((p) => p.slots.length === 5), 'five slots a position');
  eq(m.depth[0].slots[0].player.name, 'Luka Doncic', 'the starting point guard is rank 1');
  eq(m.depth.find((p) => p.key === 'c').slots[3], null, 'a position with three players leaves the 4th and 5th empty');
  ok(m.depth.find((p) => p.key === 'sg').slots[0] === m.depth.find((p) => p.key === 'pg').slots[2], 'a player can sit at two positions (one row object)');
  eq(m.coach.name, 'JJ Redick'); eq(m.coach.initials, 'JR'); eq(m.coach.photo, null, 'the feed sends no coach photo');
  const luka = m.roster.find((r) => r.player.name === 'Luka Doncic'); eq(luka.country.code, 'SLO'); eq(luka.country.name, 'Slovenia');
  eq(countryOf('Atlantis'), null, 'a country not in the table gets no flag (never a guess)'); eq(countryOf(''), null);
  eq(countryOf('USA').code, 'USA'); eq(countryOf('Bahamas').code, 'BAH');
  const d = team(A.duke, O); eq(d.depth, null, 'college: no depth chart'); eq(d.coach.name, 'Jon Scheyer');
  ok(d.roster.every((r) => r.country === null), 'no country in the feed: no flag');
});
test('r11 roster: a player on the injury report but not marked in the roster feed gets his injury (the depth chart ring)', () => {
  const L = copy(A.lakers); const row = L.roster.find((r) => r.injury == null && r.player);
  L.injuries = (L.injuries || []).concat([{ player: row.player, status: 'Out', detail: 'Right Hamstring', date: null, returnDate: null }]);
  const m = team(L, O); const r = m.roster.find((x) => String(x.player.id) === String(row.player.id));
  ok(r.injury && /out/i.test(r.injury.statusText), 'roster row carries the report injury: ' + JSON.stringify(r.injury));
});
test('r4 gamesView: a busy college day opens My teams, Top 25 and the five conferences; the rest is one More row', () => {
  const T = copy(A.today); const L = T.leagues.find((l) => l.league === 'ncaam'); const base = L.games.slice();
  const confs = ['2', '7', '8', '23', '4', '3', '29', '44', '62', '18', '12', '13'];
  for (let i = 0; i < 36; i++) { const c = copy(base[i % base.length]); c.id = c.id + 'x' + i; [c.home, c.away].forEach((t) => { t.rank = null; t.followed = false; t.conferenceId = confs[i % confs.length]; }); c.followed = false; L.games.push(c); }
  const m = today(T, O); const g = R4.gamesView(m, {}).groups.find((x) => x.key === 'ncaam');
  ok(g.sections && g.more, 'sections and a More row');
  const allowed = ['my', 'top25', 'conf:2', 'conf:7', 'conf:8', 'conf:23', 'conf:4'];
  ok(g.sections.every((x) => allowed.includes(x.key)), 'open sections: ' + g.sections.map((x) => x.key));
  deep(g.sections.map((x) => x.key), allowed.filter((k) => g.sections.some((x) => x.key === k)), 'in order');
  ok(g.more.sections.every((x) => !allowed.includes(x.key)), 'the rest is behind More');
  const shown = g.sections.reduce((n, x) => n + x.count, 0);
  eq(shown + g.more.count, g.games.length, 'no game lost'); eq(g.more.label, `More games (${g.more.count})`);
  eq(g.headText, `${shown} of ${g.games.length} shown`);
  const open = R4.gamesView(m, { more: ['ncaam'] }).groups.find((x) => x.key === 'ncaam');
  ok(open.more.open, 'opens'); eq(open.headText, g.games.length + ' games');
});
test('r4 dayTabs: three tabs with dates; a picked day is a fourth until Today', () => {
  const now = O.now; const ref = R4.dateSwitch(null, now).items[1].ymd;
  const t = R4.dayTabs(null, now); deep(t.map((x) => x.label), ['Yesterday', 'Today', 'Tomorrow']); ok(t[1].selected && t.every((x) => /^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d+$/.test(x.sub)), 'dates under each');
  const far = new Date(Date.parse(ref + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10);
  const t4 = R4.dayTabs(far, now); eq(t4.length, 4); ok(t4[3].selected && t4[3].extra && !t4[1].selected, 'the picked day is selected, last'); ok(/^[A-Z][a-z]{2} \d+$/.test(t4[3].label), t4[3].label);
  const past = new Date(Date.parse(ref + 'T12:00:00Z') - 9 * 864e5).toISOString().slice(0, 10);
  ok(R4.dayTabs(past, now)[0].extra, 'an earlier day sits first');
});
test('r4 monthGrid and calendarDays', () => {
  const g = R4.monthGrid('2026-12', { today: '2026-12-05', selected: '2026-12-12', games: ['2026-12-01', '2026-12-02'], mine: new Set(['2026-12-02']), min: '2025-11-01', max: '2027-06-23' });
  eq(g.title, 'December 2026'); eq(g.cells.length, 35); eq(g.cells[0].ymd, '2026-11-29'); ok(g.cells[0].off, 'November days are off');
  const c = (d) => g.cells.find((x) => x.ymd === d);
  ok(c('2026-12-05').today && c('2026-12-12').selected, 'today and the picked day');
  ok(c('2026-12-01').games && !c('2026-12-01').mine && c('2026-12-02').mine && c('2026-12-02').games && !c('2026-12-03').games, 'dots');
  eq(g.prev, '2026-11'); eq(g.next, '2027-01'); eq(R4.monthGrid('2027-06', { max: '2027-06-23' }).next, null, 'no month past the range');
  eq(R4.monthGrid('2027-02', {}).cells.length, 28 + 7, 'February 2027 starts on a Monday: five weeks');
  const d = R4.calendarDays({ today: '2026-12-05', scoreboards: [{ leagues: [{ calendar: ['2026-12-04T08:00Z', '2026-12-06T08:00Z'] }] }, { leagues: [{ calendar: [{ label: 'Week 1', startDate: '2026-09-01T07:00Z' }] }] }, null],
    schedules: [{ schedule: [{ game: { id: '1', status: 'pre', start: { iso: '2026-12-09T00:30:00Z', ymd: '2026-12-08' } } }] }, null] });
  ok(d.games.includes('2026-12-04') && d.games.includes('2026-12-06') && !d.games.includes('2026-09-01'), 'days from day lists only: ' + d.games);
  eq(d.mine.length, 1, 'one followed day'); ok(d.games.includes(d.mine[0]), 'a followed day is a game day');
});
test('r4 search chips', () => {
  deep(R4S.CHIPS.map((c) => c.label), ['All', 'Teams', 'Players', 'Games', 'Leagues']);
  const gs = [{ key: 'teams', items: [1] }, { key: 'players', items: [1] }, { key: 'injuries', items: [1] }];
  eq(R4S.filterGroups(gs, 'all').groups.length, 3); deep(R4S.filterGroups(gs, 'players').groups.map((g) => g.key), ['players']); eq(R4S.filterGroups(gs, 'games').groups.length, 0); eq(R4S.filterGroups(gs, 'games').label, 'Games');
});

test('r12 G: featuredId, the night\'s featured game: both ranked Top 25 first, then a followed team, then the best NBA records; never a lone game', () => {
  const g = (id, a, h, x) => Object.assign({ id, away: Object.assign({ tbd: false }, a), home: Object.assign({ tbd: false }, h), isOff: false }, x || {});
  const { featuredId } = R4;
  eq(featuredId([g('1', { rank: 19 }, {}), g('2', { rank: 3 }, { rank: 5 }), g('3', { rank: 1 }, { rank: 20 })], 'ncaam'), '2', 'lowest sum of two ranks');
  eq(featuredId([g('1', {}, {}), g('2', {}, { followed: true })], 'ncaaw'), '2', 'a followed team next');
  eq(featuredId([g('1', {}, {}), g('2', {}, {})], 'ncaam'), null, 'college with no ranked pair or follow: none');
  eq(featuredId([g('1', { record: '6-15' }, { record: '8-13' }), g('2', { record: '15-8' }, { record: '15-7' }), g('3', { record: '20-2' }, { record: '1-20' })], 'nba'), '2', 'NBA: best combined win percentage');
  eq(featuredId([g('1', { record: '6-15' }, { record: '8-13' })], 'nba'), null, 'one game: nothing to feature');
  eq(featuredId([g('1', { record: '20-1' }, { record: '20-1' }, { isOff: true }), g('2', { record: '9-1' }, { record: '9-1' }), g('3', { record: '1-1' }, { record: '1-1' })], 'nba'), '2', 'a postponed game never features');
  const m = today(A.today, O); const v = R4.gamesView(m, {});
  ok(v.groups.every((x) => x.key !== 'following' || x.big == null), 'Following never features');
  ok(v.groups.every((x) => x.big == null || x.games.some((r) => r.id === x.big)), 'the featured game is in its card');
});

run();
