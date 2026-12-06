/* Screen model tests, part 2: stats, search, watch, news, settings and Unrivaled (today, team, player), against RV's
   fixtures (RV.useFixtures(true)). News reads ESPN's own answers: the six real articles in tests/ui/gsum.json (captured
   Nov 9 2026 from a game summary; the same article shape as the league news list) plus two made-up pieces marked below.
   Run by tools/test_models.py. */
import { test, eq, ok, run } from '../../tests/harness.js';
import { statsPills, leadersAll, leaderBoard, standings, recruits } from '../stats.js';
import { search, recentSearches, rememberSearch } from '../search.js';
import { watch, storyCircles } from '../watch.js';
import { news, ago } from '../news.js';
import { settings } from '../settings.js';
import { today } from '../today.js';
import { team, unrivaledTeam } from '../team.js';
import { unrivaledPlayer } from '../player.js';
import { BETTING } from '../util.js';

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
  eq(statsPills('ncaaw').map((p) => p.label).join('|'), "All|NBA|WNBA|Men's college|Women's college|Unrivaled");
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

test('standings: FotMob table with zones, legend, views, form from the streak or from results', () => {
  const s = M.stNba; eq(s.views.map((v) => v.label).join(), 'Short,Full,Form'); eq(s.columns.short.map((c) => c.label).join(), '#,Team,W,L,PCT,GB');
  eq(s.legend.map((l) => l.label).join(), 'Playoffs,Play-in');
  const east = s.groups[0].rows; eq(east.length, 15); eq(east[0].rankText, '1'); eq(east[0].zone, 'playoff'); eq(east[0].gbText, '-'); eq(east[0].pctText, '.783');
  ok(east[5].zoneEnd && east[9].zoneEnd && !east[4].zoneEnd, 'lines under 6th and 10th'); eq(east[6].zoneLabel, 'Play-in'); eq(east[12].zone, 'out');
  ok(east.every((r) => r.form.length === 5)); eq(east[0].form[0].letter, 'L'); eq(east[0].form[3].letter, 'W'); eq(east[0].form[4], null); eq(east[0].formSource, 'streak'); ok(s.missing.form);
  const lal = M.stNbaF.groups.flatMap((g) => g.rows).find((r) => r.team.id === '13'); eq(lal.formSource, 'results'); eq(lal.form[0].letter, team(A.lakers, O).form[0].letter);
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
  eq(u.schools[0].name, 'Kentucky'); ok(u.schools[0].logo); eq(u.schools[1].logo, null); eq(u.href, '#recruit/boys/2027/lewis-uvwo-2027');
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
  const i = w.items[0]; ok(i.title); eq(i.durationText, '0:23'); eq(i.orientation, 'upright'); eq(i.gameHref, '#game/nba/401910081'); eq(i.team.name, 'Los Angeles Lakers', 'the followed team in the clip'); eq(i.seen, true); eq(w.items[1].seen, false);
  ok(i.clip && i.clip.sources.length, 'the clip for the player');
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

test('settings: theme, default league, follows with remove, alerts, clip quality', () => {
  const s = M.settings.sections; eq(s.map((x) => x.key).join(), 'look,league,following,alerts,video,scores,about');
  eq(s[0].choices.find((c) => c.selected).key, 'dark'); eq(s[1].choices.find((c) => c.selected).label, "Women's college");
  const f = s[2]; eq(f.teams.length, 6); eq(f.teams[0].name, 'Los Angeles Lakers'); deepRemove(f.teams[0].remove); eq(f.players.length, 3); eq(f.players[0].remove.kind, 'player');
  eq(f.clubs.length, 1); eq(f.clubs[0].name, 'Breeze'); ok(f.clubs[0].logo); eq(f.groups[0].league, 'nba'); ok(M.settings.missing.teamNames, 'college teams not in the passed list');
  eq(s[3].switches.find((x) => x.key === 'close').on, false); eq(s[3].switches.find((x) => x.key === 'pre').on, true);
  eq(settings({}, {}).sections.find((x) => x.key === 'alerts'), undefined);
});
function deepRemove(r) { eq(r.kind, 'team'); eq(r.league, 'nba'); eq(r.id, '13'); }

test('Unrivaled as a league on Games: its own pill, its own card, links to its pages', () => {
  const p = M.todayU.pills; eq(p.map((x) => x.key).join(), 'all,nba,wnba,ncaam,ncaaw,unrivaled');
  const u = p.find((x) => x.key === 'unrivaled'); eq(u.count, night.length); eq(u.label, 'Unrivaled'); eq(p.find((x) => x.key === 'wnba').count, 0, 'WNBA no longer counts Unrivaled');
  const g = M.todayU.groups.find((x) => x.key === 'unrivaled'); eq(g.games.length, night.length); ok(g.games[0].href.startsWith('#unr/game/'));
  eq(M.todayUsel.groups.map((x) => x.key).join(), 'unrivaled');
  eq(today(A.today, O).pills.find((x) => x.key === 'unrivaled').count, 0);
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

run();
