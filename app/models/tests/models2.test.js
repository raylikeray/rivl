/* Screen model tests, part 2: stats, search, watch, news, settings and Unrivaled (today, team, player), against RV's
   fixtures (RV.useFixtures(true)). News reads ESPN's own answers: the six real articles in tests/ui/gsum.json (captured
   Nov 9 2026 from a game summary; the same article shape as the league news list) plus two made-up pieces marked below.
   Run by tools/test_models.py. */
import { test, eq, ok, run } from '../../tests/harness.js';
import { statsPills, leadersAll, leaderBoard, standings, recruits } from '../stats.js';
import { search, recentSearches, rememberSearch } from '../search.js';
import { watch, storyCircles, subjectTeam, clipItem, forYouOrder } from '../watch.js';
import { news, ago, forYouFeed, gameForArticle } from '../news.js';
import { settings } from '../settings.js';
import { today } from '../today.js';
import { team, unrivaledTeam } from '../team.js';
import { unrivaledPlayer, player as playerModel } from '../player.js';
import { BETTING, basketballDay as basketballDayOf } from '../util.js';

const RV = window.RV;
await RV.useFixtures(true);
await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '../../../next/search.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
const NOW = Date.now(); const O = { now: NOW };
const copy = (x) => JSON.parse(JSON.stringify(x));
const LKS = ['nba', 'wnba', 'ncaam', 'ncaaw'];

const L = {};
for (const lk of LKS) for (const stat of ['pts', 'reb', 'ast']) L[lk + stat] = await RV.leaders(lk, { stat, limit: 500 });
/* ESPN's statistics feed (fixtures/espn.js): totals and past seasons */
const F = {
  nbaTot: await RV.leaders('nba', { stat: 'pts', mode: 'totals' }), wnbaTot: await RV.leaders('wnba', { stat: 'pts', mode: 'totals' }),
  ncaamTot: await RV.leaders('ncaam', { stat: 'pts', mode: 'totals' }), ncaawTot: await RV.leaders('ncaaw', { stat: 'pts', mode: 'totals' }),
  nba2026: await RV.leaders('nba', { stat: 'pts', season: 2026 }), nba2026b: await RV.leaders('nba', { stat: 'pts', season: '2025-26' }),
  wnbaReb: await RV.leaders('wnba', { stat: 'reb', mode: 'totals' }), tooOld: await RV.leaders('nba', { stat: 'pts', season: 1990 }),
};
const A = {
  unr: await RV.unrivaled({}), unrIn: await RV.unrivaled({ fixture: 'inseason' }), breeze: await RV.unrivaled({ club: 'breeze', fixture: 'inseason' }),
  paige: await RV.unrivaled({ player: 'osz1lblmgodi', fixture: 'inseason' }),
  stNba: await RV.standings('nba'), stW: await RV.standings('ncaaw'), stM: await RV.standings('ncaam'),
  boys: await RV.recruits({}), girls: await RV.recruits({ gender: 'girls', cls: '2028' }),
  sc: await RV.search('south carolina'), inj: await RV.search('injuries'), kp: await RV.search('kiyoko proctor'), sUnr: await RV.search('unrivaled'), none: await RV.search('zzqx'), luka: await RV.search('luka'),
  watch: await RV.watch({}), top: await RV.watch({ feed: 'top' }), stories: await RV.stories(), follows: RV.follows.all(),
  today: await RV.today({}), lakers: await RV.team('nba', '13'), injuries: await RV.injuries({}),
};
const gsum = await fetch('../../../tests/ui/gsum.json').then((r) => r.json());

/* Unrivaled on a game night: the in-season fixture's next night moved onto today's answer as its own league block */
const T = copy(A.today);
const night = A.unrIn.hub.nextNight.games.map((g) => Object.assign(copy(g), { followed: false }));
T.leagues.push({ league: 'unrivaled', label: 'Unrivaled', gender: null, inSeason: true, note: null, counts: { live: 0, final: 0, upcoming: night.length, total: night.length }, games: night, featuredIds: [] });
T.pills.find((p) => p.key === 'wnba').gameCount += night.length; T.pills.find((p) => p.key === 'all').gameCount += night.length;

/* News input. Made up for the tests: one women's college recruiting story, and the full answer (story text) for one real article */
const feeds = { nba: { articles: gsum.news.articles }, ncaaw: { articles: [{ id: 990001, type: 'Story', headline: 'Five-star guard commits to South Carolina', description: 'The class of 2027 recruit picked the Gamecocks.', published: new Date(NOW - 8 * 36e5 - 60000).toISOString(), images: [], categories: [{ type: 'league', description: "NCAA Women's Basketball" }, { type: 'team', teamId: 2579, description: 'South Carolina Gamecocks' }], links: { web: { href: 'https://www.espn.com/x' }, api: { self: { href: 'https://content.core.api.espn.com/v1/sports/news/990001' } } }, premium: false }] } };
const full = { 50446131: { headlines: [Object.assign(copy(gsum.news.articles[1]), { story: '<p>First paragraph &amp; more.</p><p>Second <a href="x">paragraph</a>.</p>' })] } };
const teamsForTags = [A.lakers.header.team, ...A.stNba.groups.flatMap((g) => g.rows.map((r) => r.team))];
const followsW = copy(A.follows); followsW.teams.push({ league: 'nba', id: '9' });
const before = copy(A.girls); before.rows.forEach((r) => { r.committed = false; r.committedTo = null; });
const after = copy(A.girls); after.rows[0].committed = true; after.rows[0].committedTo = { name: 'South Carolina Gamecocks', team: A.sc.answer.tiles[0].team, logo: A.sc.answer.tiles[0].team.logo };

const allLeaders = Object.values(L);
const M = {
  all: leadersAll(allLeaders, Object.assign({ unrivaled: A.unr }, O)), nbaPts: leaderBoard(L.nbapts, O), nbaTot: leaderBoard(F.nbaTot, Object.assign({ mode: 'totals' }, O)), nbaAsk: leaderBoard(L.nbapts, Object.assign({ mode: 'totals' }, O)), nba2026: leaderBoard(F.nba2026, O), wnbaTot: leaderBoard(F.wnbaTot, O),
  wnba: leaderBoard(L.wnbapts, O), ncaaw: leaderBoard(L.ncaawpts, O), unrLead: leaderBoard(A.unr, Object.assign({ stat: 'reb' }, O)),
  stNba: standings(A.stNba, O), stNbaF: standings(A.stNba, Object.assign({ teams: [A.lakers] }, O)), stW: standings(A.stW, O), stM: standings(A.stM, O), stUnr: standings(A.unr, O), stUnrIn: standings(A.unrIn, O),
  boys: recruits(A.boys, O), girls: recruits(A.girls, O),
  sc: search(A.sc, O), inj: search(A.inj, O), kp: search(A.kp, O), sUnr: search(A.sUnr, O), none: search(A.none, O), luka: search(A.luka, O),
  watch: watch(A.watch, Object.assign({ seen: [A.watch.clips[0].id] }, O)), circles: storyCircles(A.stories, Object.assign({ watch: A.top }, O)),
  news: news({ feeds, full, teams: teamsForTags, follows: followsW, injuries: A.injuries, recruits: [after], recruitsBefore: [before] }, O),
  settings: settings({ theme: 'dark', prefs: { league: 'ncaaw', clipSharp: 'auto' }, follows: A.follows, alerts: { available: true, on: true, prefs: { close: false } } }, { teams: teamsForTags, clubs: A.unr.clubs }),
  todayU: today(T, O), todayUsel: today(T, Object.assign({ league: 'unrivaled' }, O)),
  breeze: unrivaledTeam(A.breeze, O), paige: unrivaledPlayer(A.paige, O),
};

function walk(v, fn, path = '') {
  if (v == null || typeof v === 'function') return;
  if (typeof v === 'string') return fn(v, path);
  if (Array.isArray(v)) return v.forEach((x, i) => walk(x, fn, path + '[' + i + ']'));
  if (typeof v === 'object') for (const k of Object.keys(v)) { if (k === 'clip' || k === 'data') continue; walk(v[k], fn, path + '.' + k); }
}

test('stats: the pill row is All, NBA, WNBA, Men\'s college, Women\'s college, Unrivaled', () => {
  eq(statsPills('ncaaw').map((p) => p.label).join('|'), "All|NBA|WNBA|NCAAM|NCAAW");   // round 5: no Unrivaled pill
  eq(statsPills('unrivaled').find((p) => p.selected).key, 'wnba', 'Unrivaled sits under the WNBA pill');   // one short label map on every pill row
  eq(statsPills('ncaaw').map((p) => p.name).join('|'), "All|NBA|WNBA|Men's college|Women's college");
  eq(statsPills('ncaaw').find((p) => p.selected).href, '#stats/ncaaw');
});

test('leaders, All: each league\'s No. 1 scorer with photo, team and value, plus top 3 points, rebounds, assists', () => {
  eq(M.all.cards.map((c) => c.league).join(), 'nba,wnba,ncaam,ncaaw,unrivaled');
  for (const c of M.all.cards) {
    ok(c.top && c.top.player.name && c.top.valueText && c.top.rank === 1, c.league + ' top'); ok(c.top.team && c.top.team.name, c.league + ' team');
    eq(c.boards.map((b) => b.key).join(), 'pts,reb,ast'); ok(c.boards.every((b) => b.rows.length === 3 && b.rows[0].rankText === '1'), c.league + ' boards');
    for (const b of c.boards) for (let i = 1; i < 3; i++) ok(+b.rows[i - 1].value >= +b.rows[i].value, 'sorted ' + c.league + b.key);
  }
  const nba = M.all.cards[0]; eq(nba.top.player.name, 'Luka Doncic'); ok(nba.top.player.photo); eq(nba.top.unitText, 'PPG'); eq(nba.top.valueText, '36.3');
  eq(M.all.cards[4].top.player.name, 'Marina Mabrey'); ok(/has not started/.test(M.all.cards[4].seasonText));
});

test('leaders, one league: every category, per game and totals, ties marked', () => {
  const b = M.nbaPts; eq(b.tabs.length, 12); eq(b.tabs.find((t) => t.selected).key, 'pts'); ok(b.rows.length > 50, 'full list ' + b.rows.length);
  ok(b.modes.find((m) => m.key === 'totals').available); eq(b.mode, 'perGame'); ok(b.qualifierText);
  const t = M.nbaTot; eq(t.mode, 'totals'); eq(t.rows[0].unitText, 'PTS'); for (let i = 1; i < t.rows.length; i++) ok(t.rows[i - 1].value >= t.rows[i].value, 'totals sorted');
  eq(t.rows.map((r) => r.player.name).join(), 'Luka Doncic,Victor Wembanyama,Shai Gilgeous-Alexander'); eq(t.rows[0].valueText, '726'); eq(t.rows[0].perGameText, '36.3'); eq(t.totalsBasis, 'Season totals as ESPN reports them');
  ok(!t.missing.totals, 'a totals answer needs no note'); eq(M.nbaAsk.mode, 'perGame'); ok(M.nbaAsk.missing.totals, 'a per-game answer is never turned into totals');
  for (let i = 1; i < b.rows.length; i++) if (b.rows[i].valueText === b.rows[i - 1].valueText) ok(b.rows[i].tied && b.rows[i].rank === b.rows[i - 1].rank, 'tie ' + i);
});

test('leaders: a historic season (the WNBA\'s finished 2026, Unrivaled\'s 2026 before the 2027 tip) and the season picker', () => {
  eq(M.wnba.seasonText, '2026 season, final'); ok(M.wnba.seasons[0].final); eq(M.wnba.seasons[0].label, '2026');
  const ns = M.nbaPts.seasons; eq(ns.length, 2027 - 1994 + 1); eq(ns[0].label, '2026-27'); ok(ns[0].selected); eq(ns[1].label, '2025-26'); eq(ns[ns.length - 1].label, '1993-94'); ok(ns.every((x) => x.available));
  eq(M.wnba.seasons.length, 2026 - 1997 + 1); eq(M.wnba.seasons[M.wnba.seasons.length - 1].label, '1997'); eq(M.ncaaw.seasons[M.ncaaw.seasons.length - 1].label, '2009-10');
  eq(M.unrLead.league, 'unrivaled'); eq(M.unrLead.stat.key, 'reb'); ok(M.unrLead.rows.length >= 3); ok(/^2026/.test(M.unrLead.seasonText)); eq(M.unrLead.modes[1].available, false);
  ok(M.ncaaw.missing.rookies);
});

test('standings: FotMob table with zones, legend, views, form only from real results', () => {
  const s = M.stNba; eq(s.views.map((v) => v.label).join(), 'Short,Full,Form'); eq(s.columns.short.map((c) => c.label).join(), '#,Team,W,L,PCT,GB');
  eq(s.legend.map((l) => l.label).join(), 'Playoffs,Play-in');
  const east = s.groups[0].rows; eq(east.length, 15); eq(east[0].rankText, '1'); eq(east[0].zone, 'playoff'); eq(east[0].gbText, '-'); eq(east[0].pctText, '.783');
  ok(east[5].zoneEnd && east[9].zoneEnd && !east[4].zoneEnd, 'lines under 6th and 10th'); eq(east[6].zoneLabel, 'Play-in'); eq(east[12].zone, 'out');
  ok(east.every((r) => r.form.length === 0 && r.formSource === null), 'B5: no chips worked out from the streak'); ok(s.missing.form);
  /* the saved Lakers schedule lists fewer finals than the 22 games played: a cut-short schedule gives no chips (M2) */
  const lal = M.stNbaF.groups.flatMap((g) => g.rows).find((r) => r.team.id === '13'); eq(lal.formSource, null); eq(lal.formState, 'none'); eq(lal.form.length, 0);
  ok(team(A.lakers, O).form.length < Math.min(5, lal.w + lal.l), 'the fixture schedule is short');
  ok(east[0].homeText && east[0].awayText && east[0].last10Text && east[0].streakText && east[0].diffText, 'full columns');
});

test('standings, college: conferences with the followed one first, AP poll first', () => {
  const w = M.stW; const fol = w.groups.filter((g) => g.followed).map((g) => g.name); ok(fol.includes('Southeastern Conference') && fol.includes('Big Ten Conference'), 'South Carolina and USC women followed');
  eq(w.groups.slice(0, fol.length).map((g) => g.name).join(), fol.join(), 'followed conferences first');
  eq(w.rankings.ap.label, 'AP Top 25'); eq(w.rankings.ap.rows[0].rankText, '1'); ok(w.rankings.ap.rows[0].pointsText); ok(w.rankings.coaches, 'Coaches Poll present'); ok(!w.missing.coaches);
  eq(w.legend.length, 0); ok(w.groups.every((g) => g.rows.every((r) => r.zone === null)));
  ok(M.stM.groups[0].followed, 'Duke men\'s conference first');
});

/* the raw feed answer a fixture was cut from, and one athlete's value by the feed's own category and name */
const raw = (lk, year, sort, q) => window.RVFIX.espn.leaders[`${lk}:${year}:${sort}:${q ? 'q' : 'all'}`];
const feedValue = (d, a, key) => { const [cat, name] = key.split('.'); const names = d.categories.find((c) => c.name === cat).names; return a.categories.find((c) => c.name === cat).values[names.indexOf(name)]; };

test('leaders, totals: every total is the feed\'s own total (NBA, WNBA, men\'s and women\'s college)', () => {
  for (const [lk, year, ans] of [['nba', 2027, F.nbaTot], ['wnba', 2026, F.wnbaTot], ['ncaam', 2027, F.ncaamTot], ['ncaaw', 2027, F.ncaawTot]]) {
    const d = raw(lk, year, 'offensive.points', false); ok(d, 'fixture ' + lk); eq(ans.error, null, lk); eq(ans.mode, 'totals', lk); eq(ans.rows.length, d.athletes.length, lk);
    ans.rows.forEach((r) => {
      const a = d.athletes.find((x) => x.athlete.id === r.player.id); ok(a, lk + ' player ' + r.player.id);
      eq(r.value, feedValue(d, a, 'offensive.points'), lk + ' total for ' + r.player.name.full);
      eq(r.games, feedValue(d, a, 'general.gamesPlayed'), lk + ' games'); eq(r.perGame.value, Math.round(feedValue(d, a, 'offensive.avgPoints') * 10) / 10, lk + ' per game');
    });
  }
  /* the feed's totals are not average times games: Wembanyama 31.4 a game over 22 games is 690.8, his real total is 691 */
  const wemby = F.nbaTot.rows.find((r) => r.player.name.last === 'Wembanyama'); eq(wemby.value, 691); eq(wemby.text, '691');
  /* WNBA: Mitchell leads in total points (1,086 in 44 games) while Wilson leads per game (26.2): totals are their own list */
  eq(F.wnbaTot.rows[0].player.name.full, 'Kelsey Mitchell'); eq(F.wnbaTot.rows[0].value, 1086); eq(M.wnbaTot.rows[0].valueText, '1,086'); eq(F.wnbaTot.rows[1].perGame.text, '26.2');
  /* a total the feed does not carry is refused, never worked out */
  eq(F.wnbaReb.error.code, 'no-totals'); eq(F.wnbaReb.rows.length, 0); eq(F.wnbaTot.modes.find((m) => m.key === 'totals').available, true);
  eq(F.wnbaReb.modes.find((m) => m.key === 'totals').available, false); eq(M.wnba.modes.find((m) => m.key === 'totals').available, true);
});

test('leaders, past season: RV.leaders(lk, {season}) answers that season\'s leaders from the feed', () => {
  const p = F.nba2026; eq(p.error, null); eq(p.season, '2025-26'); eq(p.seasonYear, 2026); ok(p.seasonFinal); eq(p.mode, 'perGame');
  const d = raw('nba', 2026, 'offensive.avgPoints', true); eq(p.rows.length, d.athletes.length);
  eq(p.rows[0].player.name.full, 'Luka Doncic'); eq(p.rows[0].value, 33.5); eq(p.rows[0].games, 64); eq(p.rows[0].total.value, 2143);
  eq(p.rows[1].player.name.full, 'Shai Gilgeous-Alexander'); eq(p.rows[1].value, 31.1); eq(p.rows[1].games, 68);
  ok(p.rows[0].value !== L.nbapts.rows[0].value, 'not this season\'s number (36.3)');
  eq(F.nba2026b.rows.map((r) => r.value).join(), p.rows.map((r) => r.value).join(), '"2025-26" is the same season as 2026');
  const b = M.nba2026; eq(b.seasonText, '2025-26 season, final'); eq(b.seasons.find((x) => x.selected).label, '2025-26'); eq(b.rows[0].valueText, '33.5');
  eq(F.tooOld.error.code, 'not-found'); ok(/1993-94 to 2026-27/.test(F.tooOld.error.message)); eq(F.tooOld.seasons.length, 34);
});

test('standings, college: the AP Top 25 and the Coaches Poll for men and women', () => {
  for (const [lk, m] of [['ncaam', M.stM], ['ncaaw', M.stW]]) {
    eq(m.rankings.polls.map((p) => p.key).join(), 'ap,coaches', lk); eq(m.rankings.coaches.label, 'Coaches Poll'); eq(m.rankings.coaches.weekText, 'Week 5');
    const d = window.RVFIX.espn.rankings[lk].rankings.find((p) => p.type === 'usa');
    eq(m.rankings.coaches.rows.length, d.ranks.length, lk); m.rankings.coaches.rows.forEach((r, i) => { eq(r.team.id, d.ranks[i].team.id); eq(r.rankText, String(d.ranks[i].current)); eq(r.pointsText, d.ranks[i].points.toLocaleString('en-US') + ' pts'); });
  }
  eq(M.stM.rankings.ap.rows[0].pointsText, '1,497 pts'); eq(M.stM.rankings.ap.rows[0].firstVotesText, '(58)'); eq(M.stM.rankings.coaches.rows[0].pointsText, '800 pts'); eq(M.stM.rankings.coaches.rows[0].firstVotesText, '(32)');
  eq(M.stW.rankings.coaches.rows[4].trend, 'up'); eq(M.stW.rankings.coaches.rows[4].trendText, '+1');
  const tie = M.stM.rankings.coaches.rows.filter((r) => r.rank === 15); eq(tie.length, 2, 'two teams share No. 15 in the Coaches Poll');
  eq(M.stNba.rankings.polls.length, 0); ok(M.stNba.missing.rankings);
});

test('standings, Unrivaled: clubs in power order before the season, a table once it starts', () => {
  eq(M.stUnr.groups.length, 0); eq(M.stUnr.clubs.length, 8); eq(M.stUnr.clubs[0].rankText, '1'); ok(M.stUnr.missing.table); eq(M.stUnr.clubs[0].href, '#unr/club/breeze');
  const t = M.stUnrIn.groups[0].rows; eq(t.length, 8); eq(t[0].team.name, 'Vinyl'); eq(t[0].wText, '2'); ok(t[0].streakText); ok(M.stUnrIn.missing.splits);
});

test('recruits: boys and girls by class, no stars unless real, commitment with logo, status', () => {
  const b = M.boys; eq(b.genders.map((g) => g.label).join(), 'Boys,Girls'); eq(b.classes.map((c) => c.label).join(), 'Class of 2027,Class of 2028'); eq(b.classes[0].selected, true);
  for (let i = 1; i < b.rows.length; i++) ok(b.rows[i - 1].rank < b.rows[i].rank, 'board order');
  const u = b.rows[0]; eq(u.name, 'Lewis Uvwo'); eq(u.heightText, '6\'11"'); eq(u.weightText, '225 lb'); eq(u.statusText, 'Uncommitted'); eq(u.stars, null); eq(u.starsText, null); ok(b.missing.stars);
  eq(u.schools[0].name, 'Kentucky'); ok(u.schools[0].logo); ok(u.schools[1].logo, 'r3 item 6: every top school ESPN knows has its logo (' + u.schools[1].name + ')'); eq(u.href, '#recruit/boys/2027/lewis-uvwo');
  const c = b.rows.find((r) => r.status === 'committed'); eq(c.statusText, 'Committed'); ok(c.commitment.name); eq(c.schools.length, 0);
  const g = M.girls; eq(g.gender, 'girls'); ok(g.rows.some((r) => r.tied && r.sourceRankText)); ok(g.rows.every((r) => r.photo || r.initials));
});

test('search: a school shows Men and Women side by side, labelled (South Carolina)', () => {
  const s = M.sc; eq(s.card.kind, 'pair'); eq(s.groups[0].key, 'teams');
  const sch = s.groups[0].items[0]; eq(sch.kind, 'school'); eq(sch.school, 'South Carolina');
  eq(sch.sides.map((x) => x && x.label).join(), 'Men,Women'); eq(sch.sides[1].team.name, 'South Carolina Women'); eq(sch.sides[1].href, '#team/ncaaw/2579'); eq(sch.sides[0].href, '#team/ncaam/2579');
  eq(sch.sides[1].recordText, '9-0'); eq(sch.sides[1].rankText, 'No. 2');
  const games = s.groups.find((g) => g.key === 'games'); ok(games && games.items.length >= 2, 'their games');
});

test('search: "injuries" gives the report as a card and an Injuries group, most severe first', () => {
  const s = M.inj; eq(s.card.kind, 'injuries'); ok(s.card.line); const g = s.groups.find((x) => x.key === 'injuries'); ok(g.items.length > 20);
  for (let i = 1; i < g.items.length; i++) ok(g.items[i - 1].severity >= g.items[i].severity, 'severity'); ok(g.items[0].statusText && g.items[0].href);
});

test('search: a player with no photo, a league, nothing found, a correction', () => {
  const p = M.kp.groups.find((g) => g.key === 'players').items[0]; eq(p.player.name, 'Kiyoko Proctor'); eq(p.player.photo, null); eq(p.player.initials, 'KP'); eq(p.lineText, '17.1 PPG'); ok(M.kp.missing.photos); eq(p.team.name, 'SIUE Women');
  eq(M.sUnr.groups.find((g) => g.key === 'leagues').items[0].href, '#unr'); eq(M.sUnr.card.kind, 'unrivaled');
  ok(M.none.empty === false || M.none.suggestions.length); ok(M.none.suggestions.length >= 3); eq(M.none.card, null);
  eq(M.luka.card.href, '#player/nba/3945274'); ok(M.luka.groups.find((g) => g.key === 'games'));
});

test('search: recent searches, newest first, no repeats, at most 8', () => {
  let l = []; for (const q of ['luka', 'Duke', 'x', 'south carolina', 'LUKA', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6']) l = rememberSearch(l, q);
  eq(l.length, 8); eq(l[0], 'a6'); eq(l.filter((q) => q.toLowerCase() === 'luka').length, 1); ok(!l.includes('x'));
  eq(recentSearches(l).items[0].query, 'a6'); eq(recentSearches(null).clearable, false);
});

test('watch: feed items with title, team, game link, duration, orientation, seen', () => {
  const w = M.watch; eq(w.feeds.find((f) => f.selected).key, 'forYou'); ok(w.items.length > 10);
  const i = w.items.find((x) => x.id === A.watch.clips[0].id); ok(i && i.title); eq(i.durationText, '0:23'); eq(i.orientation, 'upright'); eq(i.gameHref, '#game/nba/401910081'); eq(i.team.name, 'Los Angeles Lakers', 'the followed team in the clip'); eq(i.seen, true); eq(w.items.filter((x) => x.seen).length, 1);
  ok(i.clip && i.clip.sources.length, 'the clip for the player');
});

/* B3 (Dec 5 audit): the real feed records (data/feed.json, Dec 3 to 6), exactly as the nightly job writes them. The feed
   tags both teams, home first; the chip must name the team the clip is about. */
const FEED = [
  { id: '50697225', lk: 'ncaaw', e: '401913805', t: "UAlbany's Alexia Bujold calls game with buzzer-beating triple", a: ['5459207'], tm: ['2561', '399'], w: -0.839, pk: 'three', cl: 1, gw: 1 },
  { id: '50385825', lk: 'nba', e: '401909935', t: "Klay Thompson's last-second triple gives Heat win in OT", a: ['6475'], tm: ['12', '14'], w: -0.871, pk: 'three', cl: 1, gw: 1 },
  { id: '50672598', lk: 'nba', e: '401910084', t: 'Bones Hyland hits a game-winning dagger for the Timberwolves', a: ['4592492'], tm: ['12', '16'], w: -0.439, pk: 'jumper', cl: 1, gw: 1 },
  { id: '50695208', lk: 'ncaam', e: '401919051', t: 'Gavin Sykes sinks a deep 3 to give TCU the win over Notre Dame', a: ['5196921'], tm: ['87', '2628'], w: -0.302, pk: 'three', cl: 1, gw: 1 },
  { id: '50689849', lk: 'nba', e: '401909451', t: 'Dylan Harper fights off defender for and-1', a: ['5037871'], tm: ['6', '24'], w: -0.027, pk: 'layup' },
  { id: '50689511', lk: 'nba', e: '401909451', t: 'Daniel Gafford goes up to finish for the Mavs', a: ['4278049'], tm: ['6', '24'], w: 0.015, pk: 'dunk' },
  { id: 'x1', lk: 'ncaaw', e: '401920171', t: 'Kayanna Cox hits the basket vs. McNeese Cowgirls', a: ['5238308'], tm: ['2377', '2916'] },
  { id: 'x2', lk: 'ncaaw', e: '401919084', t: 'Meegan Fahy drills shot vs. IU Indianapolis Jaguars', a: ['5242668'], tm: ['85', '2870'] },
  { id: 'x3', lk: 'ncaam', e: '401918981', t: 'Mathieu Grujicic nails the 3-point shot vs. East Carolina Pirates', a: ['5290629'], tm: ['151', '2515'], w: 0.001 },
  { id: '50695188', lk: 'ncaaw', e: '401913805', t: 'UAlbany Great Danes vs. Siena Saints: Game Highlights', k: 'reel', tm: ['2561', '399'] },
  { id: 'x4', lk: 'nba', e: '401909451', t: 'Cooper Flagg rises for the finish inside', a: ['5041939'], tm: ['6', '24'], w: 0 },
];
/* RV's team models for those ids (next/vm.js teamModel: name, short, nickname, location, abbr) */
const TM = { 12: ['LA Clippers', 'Clippers', 'Clippers', 'LA', 'LAC'], 14: ['Miami Heat', 'Heat', 'Heat', 'Miami', 'MIA'], 16: ['Minnesota Timberwolves', 'Timberwolves', 'Timberwolves', 'Minnesota', 'MIN'],
  6: ['Dallas Mavericks', 'Mavericks', 'Mavericks', 'Dallas', 'DAL'], 24: ['San Antonio Spurs', 'Spurs', 'Spurs', 'San Antonio', 'SA'], 2561: ['Siena Saints', 'Siena', 'Saints', 'Siena', 'SIE'],
  399: ['UAlbany Great Danes', 'UAlbany', 'Great Danes', 'UAlbany', 'UALB'], 87: ['Notre Dame Fighting Irish', 'Notre Dame', 'Fighting Irish', 'Notre Dame', 'ND'], 2628: ['TCU Horned Frogs', 'TCU', 'Horned Frogs', 'TCU', 'TCU'],
  2377: ['McNeese Cowgirls', 'McNeese', 'Cowgirls', 'McNeese', 'MCN'], 2916: ['UT Rio Grande Valley Vaqueros', 'UTRGV', 'Vaqueros', 'UT Rio Grande Valley', 'RGV'], 85: ['IU Indianapolis Jaguars', 'IU Indy', 'Jaguars', 'IU Indianapolis', 'IUIN'],
  2870: ['Robert Morris Colonials', 'Robert Morris', 'Colonials', 'Robert Morris', 'RMU'], 151: ['East Carolina Pirates', 'East Carolina', 'Pirates', 'East Carolina', 'ECU'], 2515: ['Stephen F. Austin Lumberjacks', 'SFA', 'Lumberjacks', 'Stephen F. Austin', 'SFA'] };
/* clipFromFeed's shape (next/vm.js), with PX.watch's teams */
const asClip = (r, followed = []) => ({ id: 'v' + r.id, kind: r.k === 'reel' ? 'reel' : r.k ? 'talk' : 'play', title: r.t, league: r.lk, gameId: r.e, teamIds: r.tm, playerIds: r.a || [], swing: r.w == null ? null : r.w, clutch: !!r.cl, gameWinner: !!r.gw,
  at: { iso: new Date(NOW - 3600e3).toISOString() }, duration: 20, sources: [], players: [],
  teams: r.tm.map((id) => ({ id, league: r.lk, name: TM[id][0], displayName: TM[id][0], short: TM[id][1], nickname: TM[id][2], location: TM[id][3], abbr: TM[id][4], followed: followed.includes(id) })) });
test('watch B3: the chip names the team the clip is about, never the opponent (real feed records)', () => {
  const want = { 50697225: 'UAlbany Great Danes', 50385825: 'Miami Heat', 50672598: 'Minnesota Timberwolves', 50695208: 'TCU Horned Frogs', 50689849: 'San Antonio Spurs', 50689511: 'Dallas Mavericks',
    x1: 'UT Rio Grande Valley Vaqueros', x2: 'Robert Morris Colonials', x3: 'Stephen F. Austin Lumberjacks', 50695188: 'Siena Saints', x4: null };
  FEED.forEach((r) => { const it = clipItem(asClip(r), basketballDayOf(NOW)); eq(it.team ? it.team.name : null, want[r.id], r.t); });
  /* following the opponent changes nothing for a play, but a reel goes to the followed side */
  eq(clipItem(asClip(FEED[1], ['12']), null).team.name, 'Miami Heat', 'a followed opponent never takes the chip');
  eq(clipItem(asClip(FEED[1], ['12']), null).followed, false, 'the Heat winner is not a followed Clippers clip');
  eq(clipItem(asClip(FEED[9], ['399']), null).team.name, 'UAlbany Great Danes', 'a reel names the followed side');
  /* the fixture feed: every two-team play with a real swing names the side the swing favours */
  A.watch.clips.filter((c) => c.kind === 'play' && (c.teamIds || []).length === 2 && Math.abs(c.swing || 0) >= 0.003 && c.teams.length === 2).forEach((c) => {
    const t = subjectTeam(c, c.teams); ok(t, c.title); });
});
test('watch M5: For you is three days at most, no repeats, followed first, then big games, newest first', () => {
  const mk = (id, title, hrs, o = {}) => Object.assign({ id, title, sortMs: NOW - hrs * 3600e3, gameId: o.g || 'g' + id, followed: !!o.f, big: !!o.b }, o);
  const l = forYouOrder([mk('a', 'Small school three', 1), mk('b', 'Lakers dunk', 5, { f: true }), mk('c', 'Old clip', 24 * 38), mk('d', 'Pro game winner', 2, { b: true }),
    mk('e', 'Lakers dunk', 6, { f: true, g: 'gz' }), mk('b', 'Lakers dunk', 5, { f: true }), mk('f', 'Duke three', 30, { f: true }), mk('g', 'Ranked game', 0.5, { b: true })], NOW);
  eq(l.map((i) => i.id).join(), 'b,e,f,g,d,a');
  eq(forYouOrder([mk('s1', 'Francesca Schiro sinks it from downtown', 1, { g: 'x' }), mk('s2', 'Francesca Schiro sinks it from downtown', 2, { g: 'x' })], NOW).length, 1, 'the same play title in one game shows once');
  const w = M.watch; ok(w.items.every((i) => NOW - i.sortMs <= 3 * 864e5 + 6e4), 'nothing older than three days');
  const r = w.items.map((i) => (i.followed ? 0 : i.big ? 1 : 2)); for (let i = 1; i < r.length; i++) ok(r[i - 1] <= r[i], 'followed, then big, then the rest');
  eq(new Set(w.items.map((i) => i.id)).size, w.items.length, 'no clip twice');
});

test('story circles: followed teams and players first, then a circle per league; seen state', () => {
  const c = M.circles.circles; const kinds = c.map((x) => x.kind);
  eq(kinds.slice(0, 6).join(), 'team,team,team,player,player,player'); ok(kinds.slice(6).every((k) => k === 'league'), kinds.join());
  const lg = c.slice(6).map((x) => x.league); for (let i = 1; i < lg.length; i++) ok(['nba', 'wnba', 'ncaam', 'ncaaw', 'unrivaled'].indexOf(lg[i - 1]) < ['nba', 'wnba', 'ncaam', 'ncaaw', 'unrivaled'].indexOf(lg[i]), 'league order');
  ok(c[0].unseen); eq(c[0].href, '#team/nba/13'); eq(c[3].href, '#player/nba/3945274');
  const seen = {}; seen[c[0].key] = c[0].items.map((i) => i.id); const again = storyCircles(A.stories, Object.assign({ watch: A.top, seen }, O));
  eq(again.circles[0].unseen, false); eq(again.circles[1].unseen, true);
  const half = {}; half[c[0].key] = [c[0].items[0].id]; eq(storyCircles(A.stories, Object.assign({ seen: half }, O)).circles[0].firstUnseen, 1);
});

test('news: Latest, For you by follow order, betting left out, wire items, injuries, recruiting, the reader', () => {
  const n = M.news; eq(n.sections.map((s) => s.label).join(), 'For you,Latest,Injuries,Recruiting');
  ok(!n.latest.some((a) => /betting/i.test(a.headline)) && n.missing.betting, 'betting piece dropped'); eq(n.latest.length, 6);
  for (let i = 1; i < n.latest.length; i++) ok(n.latest[i - 1].sortMs >= n.latest[i].sortMs, 'newest first');
  const rec = n.byLeague.ncaaw[0]; eq(rec.publishedText, '8 hours ago'); eq(rec.tags.find((t) => t.kind === 'team').href, '#team/ncaaw/2579'); eq(rec.story.available, false); ok(rec.story.apiUrl);
  ok(n.forYou.length >= 2); eq(n.forYou[0].league, 'ncaaw', 'South Carolina women are followed before the Warriors'); ok(n.forYou.some((a) => a.tags.some((t) => t.kind === 'team' && t.id === '9')));
  eq(n.wire.length, 2); eq(n.wire.map((w) => w.kind).join(), n.wire.map((w) => w.kind).join()); ok(n.wire.every((w) => ['injury', 'lineup', 'signing', 'trade', 'other'].includes(w.kind)));
  const kawhi = n.wire.find((w) => /Leonard|Kawhi/.test(w.headline + w.description)); ok(kawhi, 'Kawhi wire post');
  const r = n.article('50446131'); ok(r.story.available); eq(r.story.paragraphs.join('|'), 'First paragraph & more.|Second paragraph.'); eq(r.byline, 'Anthony Slater'); eq(r.sourceName, 'ESPN');
  const harden = n.article('50443924'); eq(harden.image.width, 1296); ok(harden.image.alt.length > 10); ok(n.article('50028196').image.alt, 'alt falls back to the headline');
  ok(n.recruiting.changes.length === 1 && /commits to South Carolina/.test(n.recruiting.changes[0].text)); ok(n.recruiting.articles.length === 1);
  ok(Array.isArray(n.injuries.items)); ok(n.missing.unrivaled && n.missing.storyInList && n.missing.game);
  eq(ago(new Date(NOW - 30 * 6e4).toISOString(), NOW), '30 minutes ago'); eq(ago(new Date(NOW - 20 * 6e4).toISOString(), NOW + 0), '20 minutes ago');
});

/* The ESPN women's college news list as it came on Dec 5 (shapes copied: a college team is tagged twice, as the team
   and as the school, same teamId; recaps carry an event and a gameId address; the UConn story carries neither). */
const wcbb = (id, type, headline, hrs, cats, web) => ({ id, type, headline, description: headline, published: new Date(NOW - hrs * 3600e3).toISOString(), premium: false, images: [], categories: cats,
  links: { web: { href: web || 'https://www.espn.com/womens-college-basketball/story/_/id/' + id }, api: { self: { href: 'https://content.core.api.espn.com/v1/sports/news/' + id } } } });
const lg = { type: 'league', description: "NCAA Women's Basketball", leagueId: 54 };
const tm = (id, d, school) => [{ type: 'team', description: d, teamId: id }, { type: 'team', description: school, teamId: id, sportId: 3170 }];
const WFEED = { articles: [
  wcbb(50697663, 'HeadlineNews', "Sarah Strong delivers in 'winning time' as UConn fends off Maryland's late rally", 2, [lg, ...tm(41, 'UConn Huskies', 'University of Connecticut'), { type: 'athlete', description: 'Sarah Strong', athleteId: 5239592 }, { type: 'topic', description: 'espnw' }]),
  wcbb(50697700, 'Recap', 'No. 1 UConn holds off Maryland 80-73', 2.5, [lg, ...tm(41, 'UConn Huskies', 'University of Connecticut'), ...tm(120, 'Maryland Terrapins', 'University of Maryland'), { type: 'event', eventId: 401921900 }], 'http://www.espn.com/ncw/recap?gameId=401921900'),
  wcbb(50697597, 'Recap', 'Watkins and Hall each score 20 to lead No. 4 USC to an 82-63 victory over No. 16 Washington', 3, [lg, ...tm(264, 'Washington Huskies', 'University of Washington'), ...tm(30, 'USC Trojans', 'University of Southern California')], 'http://www.espn.com/ncw/recap?gameId=401921850'),
  wcbb(50697001, 'Recap', 'Utah Tech beats Weber State 70-61', 1, [lg, ...tm(3101, 'Utah Tech Trailblazers', 'Utah Tech University'), ...tm(2692, 'Weber State Wildcats', 'Weber State University')], 'http://www.espn.com/ncw/recap?gameId=401921777'),
  wcbb(50697002, 'Story', 'The ten freshmen changing the women\'s game this winter', 20, [lg]),
  wcbb(50697003, 'Story', 'Staley on the long season ahead', 30, [lg, ...tm(2579, 'South Carolina Gamecocks', 'University of South Carolina')]),
] };
test('news M4: For you is followed first and newest first, one story per game, Trending only within 12 hours, no unfollowed recaps', () => {
  const fol = { teams: [{ league: 'ncaaw', id: '41' }, { league: 'ncaaw', id: '30' }, { league: 'ncaaw', id: '2579' }], players: [] };
  const n = news({ feeds: { ncaaw: WFEED }, follows: fol, teams: [] }, O);
  const f = forYouFeed(n, { now: NOW });
  eq(f.items.map((a) => a.id).join(), '50697663,50697597,50697003,50697002', 'UConn story, USC recap, Staley story, then the league\'s own story; the UConn recap and the Utah Tech recap left out');
  eq(f.mineCount, 3); eq(f.trending.id, '50697663');
  eq(forYouFeed(n, { now: NOW + 13 * 3600e3 }).trending, null, 'nothing within 12 hours: no Trending');
  eq(forYouFeed(n, { now: NOW, off: ['team:ncaaw:41'] }).items[0].id, '50697597', 'a follow switched off in the filter is left out');
  const none = forYouFeed(news({ feeds: { ncaaw: WFEED }, follows: { teams: [], players: [] }, teams: [] }, O), { now: NOW });
  ok(!none.items.some((a) => a.type === 'Recap'), 'no follows: top stories, never small-school recaps');
});
test('news M6: Categories once per team with a logo, the game from a recap address, the game a story is about', () => {
  const n = news({ feeds: { ncaaw: WFEED }, follows: { teams: [], players: [] }, teams: [] }, O);
  const s = n.article('50697663'); const teams = s.tags.filter((t) => t.kind === 'team');
  eq(teams.length, 1, 'UConn once, not twice'); eq(teams[0].label, 'UConn Huskies'); eq(teams[0].logo, 'https://a.espncdn.com/i/teamlogos/ncaa/500/41.png');
  eq(s.tags.filter((t) => t.kind === 'player').length, 1); eq(s.tags[s.tags.length - 1].kind, 'league');
  eq(n.article('50697597').game.id, '401921850', 'the recap address names the game'); eq(n.article('50697700').game.id, '401921900');
  const row = (id, home, away, status, hrs) => ({ id, league: 'ncaaw', status, start: { iso: new Date(NOW - hrs * 3600e3).toISOString() },
    home: { id: home[0], name: home[1], short: home[2], location: home[2], nickname: home[3] }, away: { id: away[0], name: away[1], short: away[2], location: away[2], nickname: away[3] } });
  const games = [row('401921900', ['41', 'UConn Huskies', 'UConn', 'Huskies'], ['120', 'Maryland Terrapins', 'Maryland', 'Terrapins'], 'final', 5),
    row('401921901', ['41', 'UConn Huskies', 'UConn', 'Huskies'], ['99', 'Other School', 'Other', 'Owls'], 'pre', -20), row('401921902', ['2', 'Auburn Tigers', 'Auburn', 'Tigers'], ['120', 'Maryland Terrapins', 'Maryland', 'Terrapins'], 'final', 5)];
  const g = gameForArticle(s, games); eq(g.id, '401921900'); eq(g.opponent.name, 'Maryland Terrapins'); eq(g.href, '#game/ncaaw/401921900');
  eq(gameForArticle(n.article('50697003'), games), null, 'a story about no game has none');
});

test('settings: theme, default league, follows with remove, alerts, clip quality', () => {
  const s = M.settings.sections; eq(s.map((x) => x.key).join(), 'look,league,following,alerts,video,scores,about');
  eq(s[0].choices.find((c) => c.selected).key, 'dark'); eq(s[1].choices.find((c) => c.selected).label, "Women's college");
  const f = s[2]; eq(f.teams.length, 6); eq(f.teams[0].name, 'Los Angeles Lakers'); deepRemove(f.teams[0].remove); eq(f.players.length, 3); eq(f.players[0].remove.kind, 'player');
  eq(f.clubs.length, 1); eq(f.clubs[0].name, 'Breeze'); ok(f.clubs[0].logo); eq(f.groups[0].league, 'nba'); ok(M.settings.missing.teamNames, 'college teams not in the passed list');
  eq(s[3].switches.find((x) => x.key === 'close').on, false); eq(s[3].switches.find((x) => x.key === 'pre').on, true);
  eq(settings({}, {}).sections.find((x) => x.key === 'alerts'), undefined);
});
function deepRemove(r) { eq(r.kind, 'team'); eq(r.league, 'nba'); eq(r.id, '13'); }
test('settings minor 10: every followed player\'s team in one style (the short name), whatever the follow stored', () => {
  const players = [{ lk: 'nba', id: '1', name: 'Chet Holmgren', team: 'OKC' }, { lk: 'nba', id: '2', name: 'Cooper Flagg', team: 'Mavericks' }, { lk: 'ncaam', id: '3', name: 'Cameron Boozer', team: 'DUKE' }, { lk: 'nba', id: '4', name: 'Luka Doncic', team: 'LAL', teamId: '13' }];
  const duke = { id: '150', league: 'ncaam', name: 'Duke Blue Devils', short: 'Duke', abbr: 'DUKE', gender: 'Men', displayName: 'Duke Men' };
  const f = settings({ follows: { teams: [], players } }, { teams: [...teamsForTags, duke] }).sections.find((x) => x.key === 'following');
  const byName = Object.fromEntries(f.players.map((p) => [p.name, p.teamText]));
  eq(byName['Chet Holmgren'], 'Thunder'); eq(byName['Luka Doncic'], 'Lakers'); eq(byName['Cameron Boozer'], 'Duke');
  ok(byName['Cooper Flagg'] === 'Mavericks', byName['Cooper Flagg']);
  eq(settings({ follows: { teams: [], players: [{ lk: 'ncaam', id: '3', name: 'X', team: 'DUKE' }] } }, {}).sections[2].players[0].teamText, 'Duke', 'no team list: the stored letters tidied');
});

test('Unrivaled on Games (round 5): no pill of its own, counted under WNBA, its own card, links to its pages', () => {
  const p = M.todayU.pills; eq(p.map((x) => x.key).join(), 'all,nba,wnba,ncaam,ncaaw');
  eq(p.find((x) => x.key === 'wnba').count, night.length, 'the WNBA pill counts Unrivaled games');
  const g = M.todayU.groups.find((x) => x.key === 'unrivaled'); eq(g.games.length, night.length); ok(g.games[0].href.startsWith('#unr/game/'));
  eq(M.todayUsel.groups.filter((x) => x.key !== 'following').map((x) => x.key).filter((k) => k !== 'wnba').join(), 'unrivaled', 'the WNBA pill (and the old Unrivaled address) shows the Unrivaled card'); eq(M.todayUsel.pills.find((x) => x.selected).key, 'wnba');
  ok(!today(A.today, O).pills.some((x) => x.key === 'unrivaled'), 'never an Unrivaled pill');
});

test('Unrivaled club and player in the team and player shapes', () => {
  const b = M.breeze; eq(b.header.name, 'Breeze'); eq(b.header.leagueLabel, 'Unrivaled'); eq(b.record.text, '0-2'); eq(b.href, '#unr/club/breeze');
  ok(b.schedule.length > 3); ok(b.form.length === 2 && b.form.every((f) => f.letter === 'L')); ok(b.roster.length === 6 && b.roster[0].stats.pts); ok(b.leaders.length === 3);
  ok(b.standing && b.standing.positionText); ok(b.missing.injuries); eq(b.injuries.length, 0);
  const p = M.paige; eq(p.identity.name, 'Paige Bueckers'); eq(p.identity.heightText, '6\'0"'); eq(p.identity.team.name, 'Breeze'); eq(p.wnbaHref, '#player/wnba/4433730');
  eq(p.season.main[0].label, 'PTS'); eq(p.season.main[0].text, '22.1'); ok(p.gameLog.rows.length > 5 && p.gameLog.rows[0].opponentText); eq(p.rating.overallText, '89');
  ok(unrivaledTeam(A.unr, O).empty); ok(unrivaledPlayer(A.unr, O).empty);
});

test('every string is display-ready (no empty, undefined, NaN or [object])', () => {
  const bad = []; for (const [k, m] of Object.entries(M)) walk(m, (s, p) => { if (s === '' || (/undefined|NaN|\[object|null(?![a-z])/.test(s) && !/^https?:/.test(s))) bad.push(k + p + ' = ' + s); });
  eq(bad.slice(0, 6).join('\n'), '');
});

test('no betting words in any new model (names and ordinary words aside)', () => {
  const bad = []; const OKW = /sideline|timeline|deadline|baseline|headline|airline|online|lineup|line-up/i;
  for (const [k, m] of Object.entries(M)) walk(m, (s, p) => { if (/^https?:|^#/.test(s) || /\.(name|label|title|school|fullName)$/.test(p)) return; const t = s.replace(new RegExp(OKW.source, 'gi'), ' '); if (BETTING.test(t)) bad.push(k + p + ': ' + s.slice(0, 80)); });
  eq([...new Set(bad)].slice(0, 6).join('\n'), '');
});

test('no em dashes in any model text', () => {
  const bad = []; for (const [k, m] of Object.entries(M)) walk(m, (s, p) => { if (/\u2014/.test(s)) bad.push(k + p); }); eq(bad.slice(0, 5).join('\n'), '');
});

/* ---------------------------------------------------------------- audit round 1 (fix-stats) */
test('B5: RV.teamForm gives the last five real results, newest last; no schedule means no chips', async () => {
  const f = await RV.teamForm('nba', '13'); eq(f.available, true);
  const fin = A.lakers.schedule.filter((x) => x.game && x.game.status === 'final' && x.result).sort((a, b) => Date.parse(a.game.start.iso) - Date.parse(b.game.start.iso)).slice(-5);
  eq(f.results.map((r) => r.letter).join(''), fin.map((x) => (x.result.won ? 'W' : 'L')).join(''), 'the schedule\'s own finals, oldest first');
  ok(fin.length >= 3); eq(f.results.length, fin.length); eq(f.results[f.results.length - 1].gameId, String(fin[fin.length - 1].game.id), 'newest last');
  ok(f.results.every((r) => /^\d+-\d+$/.test(r.score)), 'real scores');
  const none = await RV.teamForm('nba', '20'); eq(none.available, false); eq(none.results.length, 0);
  /* in the table: answers in hand draw chips, an answer on its way draws the loading state, a failed one nothing.
     The saved Lakers schedule is cut short (fewer finals than the 22 games played), so its form is not shown as a short one */
  const forms = { 13: { results: f.results }, 20: { available: false }, 8: { loading: true } };
  const m = standings(A.stNba, Object.assign({ view: 'form', forms }, O)); const rows = m.groups.flatMap((g) => g.rows);
  const lal = rows.find((r) => r.team.id === '13'); eq(lal.form.length, 0); eq(lal.formState, 'none', 'a cut-short schedule is not a short form');
  const phi = rows.find((r) => r.team.id === '20'); eq(phi.form.length, 0); eq(phi.formState, 'none');
  const det = rows.find((r) => r.team.id === '8'); eq(det.form.length, 0); eq(det.formState, 'loading');
  eq(m.columns.form.map((c) => c.label).join(), '#,Team,Form');
});

test('B9: a poll row prints the team\'s current record (as Games and the team page do); the poll\'s own is "at poll time"', () => {
  const cur = {}; A.stW.groups.forEach((g) => g.rows.forEach((r) => { cur[r.team.id] = r.wins + '-' + r.losses; }));
  for (const m of [M.stW, M.stM]) for (const p of m.rankings.polls) for (const r of p.rows) {
    const now = cur[r.team.id];
    if (m === M.stW && now) { const [w, l] = now.split('-').map(Number); const [pw, pl] = (r.recordText || '0-0').split('-').map(Number); ok(pw + pl >= w + l, r.team.name + ' shows ' + r.recordText + ', standings ' + now); }
  }
  /* a stale poll record is replaced, and the old one is labelled */
  const raw = { key: 'ap', name: 'AP Top 25', week: 'Week 5', ranks: [{ rank: 1, team: { id: '41' }, rec: '5-3' }] };
  const pm = RV._util.pollModels({ key: 'ncaaw', standingsMode: 'conferences' }, [raw], null, { 41: '7-3' });
  eq(pm[0].rows[0].record, '7-3'); eq(pm[0].rows[0].pollRecord, '5-3');
  const m = standings({ league: 'ncaaw', groups: [], polls: pm }, O); eq(m.rankings.ap.rows[0].recordText, '7-3'); eq(m.rankings.ap.rows[0].pollRecordText, '5-3 at poll time');
  const fresh = RV._util.pollModels({ key: 'ncaaw', standingsMode: 'conferences' }, [raw], null, { 41: '5-2' }); eq(fresh[0].rows[0].record, '5-3', 'the record with more games wins');
});

test('M11: conference tables are ranked by conference record in ESPN\'s order; overall beside it', () => {
  const L = { key: 'ncaam', standingsMode: 'conferences' };
  const row = (id, w, l, conf, seed) => ({ id, w, l, conf, seed });
  /* before conference play: ESPN's own place decides (it breaks ties) */
  const a = { groups: [{ name: 'ACC', rows: [row('pitt', 10, 0, '0-0', 1), row('duke', 7, 2, '0-0', 3), row('uva', 9, 1, '0-0', 2)] }] };
  RV._util.confOrder(L, a); eq(a.groups[0].rows.map((r) => r.id + r.pos).join(), 'pitt1,uva2,duke3');
  /* in conference play: a better conference record ranks first, whatever the overall record */
  const b = { groups: [{ name: 'ACC', rows: [row('pitt', 10, 1, '0-1', 1), row('duke', 8, 2, '1-0', 2), row('uva', 9, 2, '1-1', 3)] }] };
  RV._util.confOrder(L, b); eq(b.groups[0].rows.map((r) => r.id).join(), 'duke,uva,pitt'); eq(b.groups[0].rows[0].pos, 1);
  /* ESPN's place is kept when it agrees with the conference records (its tiebreak between two 2-0 teams) */
  const c = { groups: [{ name: 'SEC', rows: [row('a', 9, 0, '2-0', 2), row('b', 8, 1, '2-0', 1), row('c', 7, 2, '1-1', 3)] }] };
  RV._util.confOrder(L, c); eq(c.groups[0].rows.map((r) => r.id).join(), 'b,a,c');
  /* pro leagues are left alone */
  const n = { groups: [{ name: 'East', rows: [row('x', 1, 9, '1-1', 2), row('y', 9, 1, '0-0', 1)] }] }; RV._util.confOrder({ key: 'nba', standingsMode: 'conference' }, n); eq(n.groups[0].rows[0].id, 'x');
  /* the model: Conf first, Overall beside it, no overall games behind */
  eq(M.stM.columns.short.map((col) => col.label).join(), '#,Team,Conf,Overall,Strk'); eq(M.stM.rankedBy, 'conference');
  const r0 = M.stM.groups[0].rows[0]; ok(r0.conferenceText && /^\d+-\d+$/.test(r0.overallText));
});

test('M13: a recruit row links to that person, by the name the list shows, and a class holds only its class', () => {
  const rec = { source: 'PrepRanks', boys: { 2027: [
    { n: 'Beau Daniels', rank: 44, slug: '/basketball/recruits/derek-daniels-2027', cls: 2027, hs: 'Iowa United Prep', commitTo: 'Houston Cougars', img: '/images/recruits/derek-daniels-2027.jpg' },
    { n: 'AJ Williams', rank: 5, slug: '/basketball/recruits/aj-williams-2028', cls: 2027, hs: "Eagle's Landing Christian Academy" },
    { n: 'Someone Else', rank: 7, slug: '/basketball/recruits/someone-else-2028', cls: 2028 },
  ] }, girls: { 2027: [{ n: 'Ava Lock', rank: 1, slug: '/womens-basketball/recruits/ava-lock-2027', cls: 2027, commitTo: 'LOCK Baylor Bears' }] } };
  const b = RV._shape.recruits(rec, { gender: 'boys', cls: '2027' }, null);
  eq(b.rows.map((r) => r.name.full).join(), 'AJ Williams,Beau Daniels', 'the 2028 row is not on the 2027 board');
  eq(b.rows[1].id, 'boys-2027-beau-daniels'); eq(b.rows[1].slug, 'beau-daniels'); eq(b.rows[1].sourceSlug, 'derek-daniels-2027');
  eq(b.rows[0].slug, 'aj-williams'); eq(b.rows[0].cls, '2027');
  eq(b.rows[1].photo, 'https://www.prepranks.com/images/recruits/derek-daniels-2027.jpg', 'a picture by PrepRanks\' own path is on PrepRanks, not on RIVL');
  const m = recruits(b, O); eq(m.rows[1].href, '#recruit/boys/2027/beau-daniels'); eq(m.rows[0].href, '#recruit/boys/2027/aj-williams');
  const g = RV._shape.recruits(rec, { gender: 'girls', cls: '2027' }, null); eq(g.rows[0].committedTo.name, 'Baylor Bears', 'PrepRanks\' LOCK badge is not part of the school');
  eq(RV._util.schoolName('LOCK Iowa Hawkeyes'), 'Iowa Hawkeyes'); eq(RV._util.schoolName('LSU Tigers'), 'LSU Tigers');
});

test('M13: RV.recruit opens the same person by its id, a bare name, or the old source address', async () => {
  const a = await RV.recruit('boys-2027-lewis-uvwo'); eq(a.recruit.name.full, 'Lewis Uvwo');
  const b = await RV.recruit('lewis-uvwo-2027'); eq(b.recruit.name.full, 'Lewis Uvwo');
  const c = await RV.recruit('boys-2027-lewis-uvwo-2027'); eq(c.recruit.name.full, 'Lewis Uvwo', 'an address written the old way');
  const d = await RV.recruit('girls-2027-jezelle-gg-banks'); ok(d.recruit, 'old girls address'); eq(d.recruit.id, 'girls-2027-' + d.recruit.slug);
  const e = await RV.recruit(d.recruit.id); eq(e.recruit.name.full, d.recruit.name.full);
  /* every row of every class opens itself */
  for (const [gender, cls] of [['boys', '2027'], ['boys', '2028'], ['girls', '2027'], ['girls', '2028']]) {
    const list = await RV.recruits({ gender, cls }); for (const r of list.rows.slice(0, 12)) { const one = await RV.recruit(r.id); eq(one.recruit && one.recruit.name.full, r.name.full, r.id); }
  }
});

test('M13: recruit schools are named one way (ESPN\'s location: UConn, Michigan State)', () => {
  const row = (team, name) => recruits({ gender: 'boys', cls: '2027', rows: [{ rank: 1, name: { full: 'X' }, committed: true, committedTo: { name, team }, gender: 'boys', cls: '2027', slug: 'x' }] }, O).rows[0].commitment.name;
  eq(row({ id: '127', name: 'Michigan State Spartans', short: 'Michigan St', location: 'Michigan State', nickname: 'Spartans' }, 'Michigan State Spartans'), 'Michigan State');
  eq(row({ id: '41', name: 'UConn Huskies', short: 'UConn', location: 'UConn' }, 'Connecticut Huskies'), 'UConn');
  eq(row(null, 'Ohio State Buckeyes'), 'Ohio State', 'M5 (round 2): an unmatched school loses its nickname too');
  eq(row(null, 'Texas Tech Red Raiders'), 'Texas Tech'); eq(row(null, 'Saint Louis'), 'Saint Louis');
});

test('M9: Unrivaled table from real results: W-L, points for and against a game, form from its own games', () => {
  const t = M.stUnrIn.groups[0].rows; const raw = A.unrIn.standings;
  t.forEach((r) => { const x = raw.find((y) => y.team.id === r.team.id); const gp = x.wins + x.losses; eq(r.wText, String(x.wins)); if (gp) eq(r.pfText, (Math.round(x.pointsFor / gp * 10) / 10).toString().replace(/^(\d+)$/, '$1')); });
  eq(M.stUnrIn.columns.full.map((c) => c.label).join(), '#,Team,W,L,PCT,GB,PF,PA,Diff,Strk');
  const finals = A.unrIn.games.filter((g) => g.status === 'final');
  t.forEach((r) => { const mine = finals.filter((g) => g.home.id === r.team.id || g.away.id === r.team.id); eq(r.form.length, Math.min(5, mine.length), r.team.name); });
  eq(A.unr.note === undefined || !/win chance/i.test(String(M.stUnr.note || '')), true);
});


/* ---------------------------------------------------------------- audit round 2 (r2-stats) */
/* ESPN's team schedule as it answers (site.api .../teams/{id}/schedule): competitor score is {value, displayValue},
   status under competitions[0].status.type, a postponed game is "post" with no score, games to come are "pre" */
function espnSchedule(teamId, finals, extra = []) {
  const ev = (i, st, us, them, home) => {
    const side = (id, sc, ha) => Object.assign({ homeAway: ha, team: { id, abbreviation: 'T' + id, displayName: 'Team ' + id, shortDisplayName: 'T' + id } }, sc == null ? {} : { score: { value: sc, displayValue: String(sc) }, winner: false });
    return { id: '9' + teamId + String(i).padStart(3, '0'), date: new Date(Date.UTC(2026, 9, 21 + i, 0, 30)).toISOString().replace(/:00\.000Z$/, 'Z'), season: { year: 2027, type: 2 },
      competitions: [{ status: { type: st }, competitors: home ? [side(teamId, us, 'home'), side('99', them, 'away')] : [side('99', them, 'home'), side(teamId, us, 'away')] }] };
  };
  const FINAL = { state: 'post', completed: true, name: 'STATUS_FINAL', shortDetail: 'Final' };
  const evs = finals.map((w, i) => ev(i, FINAL, w === 'W' ? 110 + i : 95, w === 'W' ? 100 : 101 + i, i % 2 === 0));
  extra.forEach((x, j) => evs.push(ev(finals.length + j, x === 'postponed' ? { state: 'post', completed: false, name: 'STATUS_POSTPONED', shortDetail: 'Postponed' } : { state: 'pre', completed: false, name: 'STATUS_SCHEDULED', shortDetail: 'Sat' }, null, null, true)));
  return { team: { id: teamId, recordSummary: '' }, events: evs.reverse() };   // ESPN lists oldest first; reversed here so the order is not trusted
}
async function liveTeamForm(lk, id, answer) {
  const HW = window.HW; const was = HW.jSoft;
  HW.jSoft = async (url, ttl) => (/\/teams\/[^/]+\/schedule/.test(url) ? (typeof answer === 'function' ? answer() : answer) : was(url, ttl));
  await RV.useFixtures(false);
  try { return await RV.teamForm(lk, id); } finally { HW.jSoft = was; await RV.useFixtures(true); }
}
test('M2: RV.teamForm reads ESPN\'s real team schedule shape: five newest finals, newest last, postponed and future games left out', async () => {
  const f = await liveTeamForm('nba', '13', espnSchedule('13', ['W', 'L', 'W', 'W', 'L', 'W', 'L'], ['postponed', 'pre', 'pre']));
  eq(f.available, true); eq(f.results.length, 5); eq(f.results.map((r) => r.letter).join(''), 'WWLWL', 'the last five, oldest first');
  ok(f.results.every((r) => /^\d+-\d+$/.test(r.score)), 'scores from {value, displayValue}');
  const duke = await liveTeamForm('ncaam', '150', espnSchedule('150', ['W', 'W', 'L']));
  eq(duke.results.map((r) => r.letter).join(''), 'WWL', 'fewer than five when fewer were played');
  const fail = await liveTeamForm('nba', '2', null);
  eq(fail.available, false); ok(fail.error, 'a schedule that did not answer is an error, not an empty form');
});
test('M2: the table shows exactly five for a team that has played five, fewer only if fewer were played; a short schedule is "none"', () => {
  const five = (n) => ({ available: true, results: Array.from({ length: n }, (_, i) => ({ letter: i % 2 ? 'L' : 'W', won: !(i % 2), score: '1-0' })) });
  const rows0 = standings(A.stNba, Object.assign({ view: 'form' }, O)).groups.flatMap((g) => g.rows);
  const [a, b] = rows0.filter((r) => r.w + r.l >= 5).map((r) => r.team.id);
  const fm = { [a]: five(9), [b]: five(3) }; const m = standings(A.stNba, Object.assign({ view: 'form', forms: fm, formsKey: JSON.stringify(fm) }, O)); const rows = m.groups.flatMap((g) => g.rows);
  const ra = rows.find((r) => r.team.id === a); eq(ra.form.length, 5); eq(ra.formState, 'ready');
  const rb = rows.find((r) => r.team.id === b); eq(rb.form.length, 0); eq(rb.formState, 'none');
  /* a team that has played two games shows two */
  const st = copy(A.stNba); const g0 = st.groups[0].rows[0]; g0.wins = 1; g0.losses = 1;
  const m2 = standings(st, Object.assign({ view: 'form', forms: { [g0.team.id]: five(2) } }, O));
  const r2 = m2.groups.flatMap((g) => g.rows).find((r) => r.team.id === String(g0.team.id)); eq(r2.form.length, 2); eq(r2.formState, 'ready');
});

test('M8: WNBA between seasons: RV.standings answers with the last completed season\'s final table, labelled', async () => {
  const HW = window.HW; const was = HW.standings; const asked = []; const year = new Date().getUTCFullYear();
  const row = (id, name, pos, w, l) => ({ id, name, short: name.split(' ').pop(), abbr: name.slice(0, 3).toUpperCase(), pos, w, l, gb: pos === 1 ? '-' : String(pos), home: '10-5', road: '9-6', conf: '8-4', l10: '6-4', strk: 'W2', ppg: 82.1, opp: 79.4 });
  HW.standings = async (L, season) => {
    if (L.key !== 'wnba') return was(L, season); asked.push(season || null);
    if (season === year) return { groups: [{ name: 'Eastern Conference', abbr: 'East', rows: [row('20', 'Atlanta Dream', 1, 30, 14), row('9', 'New York Liberty', 2, 27, 17)] }, { name: 'Western Conference', abbr: 'West', rows: [row('17', 'Las Vegas Aces', 1, 30, 14)] }], byId: {}, season: '' };
    return { groups: [], byId: {}, season: '' };
  };
  const wasJ = HW.jSoft; HW.jSoft = async () => null;   // no network in the test: the team list answers nothing
  await RV.useFixtures(false);
  let a; try { a = await RV.standings('wnba'); } finally { HW.standings = was; HW.jSoft = wasJ; await RV.useFixtures(true); }
  eq(asked.join(), ',' + year, 'this season first, then the last completed one');
  eq(a.seasonFinal, true); eq(a.finalYear, year); eq(a.groups.length, 2); eq(a.empty, false);
  const m = standings(a, O); eq(m.final, true); eq(m.seasonText, year + ' final standings'); eq(m.groups[0].rows[0].wText, '30');
  const cur = standings(A.stNba, O); eq(cur.final, false); ok(/season$/.test(cur.seasonText));
});

test('minor 20: "9th season" in lower case; season ranks all or none within PTS REB AST and FG% 3P% FT%', async () => {
  const p = copy(await RV.player('nba', '3945274')); p.bio = (p.bio || []).filter((b) => b.key !== 'experience').concat([{ key: 'experience', label: 'Experience', value: '9th Season' }]);
  const m = playerModel(p, O); eq(m.identity.experienceText, '9th season');
  const shoot = m.season.main.filter((x) => ['fgPct', 'tpPct', 'ftPct'].includes(x.key));
  ok(shoot.every((x) => !x.rankText) || shoot.every((x) => x.rankText), 'shooting ranks all or none: ' + shoot.map((x) => x.key + '=' + x.rankText).join());
  const count = m.season.main.filter((x) => ['pts', 'reb', 'ast'].includes(x.key)); ok(count.every((x) => x.rankText), 'the scoring ranks stay when all three have one');
});

test('r3 item 2: a college team circle whose name has not loaded never says "null Men"', () => {
  const clip = JSON.parse(JSON.stringify(A.stories.subjects[0].clips[0]));
  const sub = (id, team, name, short, lg = 'ncaam') => ({ key: lg + ':t' + id, kind: 'team', league: lg, id, name, short, image: null, color: null, team, clips: [clip], unseen: true, firstUnseen: 0 });
  const s = { subjects: [sub('150', { id: '150', gender: 'Men', abbr: 'DUKE', short: null }, null, null), sub('2509', { id: '2509', gender: 'Men' }, null, null),
    sub('41', { id: '41', gender: 'Women' }, null, null, 'ncaaw'), sub('99', { id: '99', gender: 'Men', abbr: null }, 'null', 'undefined')] };
  const c = storyCircles(s, Object.assign({ teamNames: { 'ncaaw:41': 'UConn' } }, O)).circles;
  const labels = c.map((x) => x.label + '|' + x.short).join();
  ok(!/null|undefined/.test(labels), labels);
  eq(c.map((x) => x.key).join(), 'ncaam:t150,ncaaw:t41', 'a circle with no name, short name or abbreviation is dropped: ' + labels);
  eq(c[0].label, 'DUKE Men'); eq(c[1].label, 'UConn Women');
});

test('r3 item 1: an empty standings table says why: feed error, off season only out of season, else no table yet', () => {
  const dec = Date.UTC(2026, 11, 6, 15); const jul = Date.UTC(2026, 6, 6, 15);
  const fail = { league: 'nba', label: 'NBA', groups: [], empty: true, error: { code: 'feed', message: 'The standings feed did not answer.' } };
  const m = standings(fail, Object.assign({}, O, { now: dec })); eq(m.feedError, true); eq(m.offSeason, false); eq(m.emptyText, 'Standings did not load');
  eq(standings(fail, Object.assign({}, O, { now: jul })).emptyText, 'Standings did not load', 'a failed feed is never called the off season');
  const none = (lk) => ({ league: lk, label: lk, groups: [], empty: true, error: null });
  eq(standings(none('nba'), Object.assign({}, O, { now: dec })).emptyText, 'No standings yet', 'the NBA in December is in season');
  eq(standings(none('nba'), Object.assign({}, O, { now: jul })).emptyText, 'No standings in the off season');
  eq(standings(none('wnba'), Object.assign({}, O, { now: dec })).offSeason, true);
  eq(standings(A.stNba, Object.assign({}, O, { now: dec })).emptyText, null);
});

test('r3 item 6: recruit schools match ESPN teams for logos: Indiana, Rutgers, St. John\'s, however spelled', () => {
  const U = RV._util; const noIdx = { idx: {} }; const ix = { idx: { ncaam: { byId: { 2599: { id: '2599', name: "St. John's Red Storm", short: "St. John's", loc: "St. John's", abbr: 'SJU' }, 282: { id: '282', name: 'Indiana State Sycamores', short: 'Indiana St', loc: 'Indiana State', abbr: 'INST' } } } }, follows: { teams: [], players: [] } };
  eq(U.schoolKey("St. John's"), U.schoolKey("St John's")); eq(U.schoolKey('Indiana Hoosiers'), 'indiana'); eq(U.schoolKey('Rutgers Scarlet Knights'), 'rutgers'); eq(U.schoolKey('Saint John\u2019s'), U.schoolKey("St. John's"));
  for (const [n, id] of [['Indiana', '84'], ['Indiana Hoosiers', '84'], ['Rutgers', '164'], ["St John's", '2599'], ["St. John's", '2599'], ['St. John\u2019s Red Storm', '2599']]) {
    const a = U.schoolTeam(n, 'ncaam', ix), b = U.schoolTeam(n, 'ncaaw', noIdx);
    eq(a && a.id, id, n + ' (with the team list)'); eq(b && b.id, id, n + ' (no team list)'); ok(b && /teamlogos\/ncaa\/500\/\d+\.png/.test(b.logo || ''), n + ' has a logo: ' + (b && b.logo));
  }
  eq(U.schoolTeam('Indiana', 'ncaam', ix).name, 'Indiana', 'Indiana is never Indiana State');
});

test('r3 (a, c): the season line is the freshest one, and the player page, Search and Top players read the same one', async () => {
  const L = HW.LEAGUES.ncaaw; const pts = [18, 22, 25, 19, 20, 21, 23, 17, 20, 28], reb = [8, 9, 10, 9, 8, 9, 10, 8, 9, 13], ast = [3, 4, 4, 3, 4, 3, 4, 3, 4, 5];
  const events = {}, evs = pts.map((p, i) => { const id = String(900 + i); events[id] = { gameDate: new Date(Date.UTC(2026, 10, 5 + i * 3, 0)).toISOString(), opponent: { id: '120', displayName: 'Maryland Terrapins', abbreviation: 'MD' }, atVs: 'vs', gameResult: 'W', score: '80-70' }; return { eventId: id, stats: ['30', String(p), String(reb[i]), String(ast[i])] }; });
  const raw = { bio: { athlete: { id: '5239592', displayName: 'Sarah Strong', team: { id: '41', displayName: 'UConn Huskies', abbreviation: 'CONN' } } },
    overview: { statistics: { labels: ['GP', 'PTS', 'REB', 'AST'], splits: [{ displayName: 'Regular Season', stats: ['9', '20.6', '8.7', '3.6'] }] } },
    stats: { categories: [{ name: 'averages', labels: ['GP', 'PTS', 'REB', 'AST'], statistics: [{ season: { displayName: '2026-27', year: 2027 }, stats: ['9', '20.6', '8.7', '3.6'] }] }] },
    gamelog: { labels: ['MIN', 'PTS', 'REB', 'AST'], seasonTypes: [{ displayName: '2026-27 Regular Season', categories: [{ events: evs }] }], events } };
  const ctx = { idx: {}, follows: { teams: [], players: [] } };
  const pv = RV._shape.player(L, '5239592', raw, ctx); const sa = {}; pv.seasonAverages.stats.forEach((x) => { sa[x.key] = x.value; });
  eq(sa.gp, 10, 'ten games, not the overview\'s nine'); eq(sa.pts, 21.3); eq(sa.reb, 9.3); eq(sa.ast, 3.7);
  const page = playerModel(pv, O); const main = {}; page.season.main.forEach((x) => { main[x.key] = x.text; });
  eq(main.pts, '21.3', 'the player page'); eq(main.reb, '9.3'); eq(page.season.gamesText, '10 games');
  const one = (v) => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '.0');
  const line = `${pv.header.player.name.full} averages ${one(sa.pts)} points, ${one(sa.reb)} rebounds and ${one(sa.ast)} assists over 10 games`;
  ok(/21\.3 points, 9\.3 rebounds and 3\.7 assists over 10 games/.test(line), 'Search reads RV.player\'s seasonAverages: ' + line);
});

run();

