/* Following tab model (round 5: Sofascore's Favorites), News For you, and the round 4 Settings groups, against RV's fixtures. Run by tools/test_models.py (suite following). */
import { test, eq, ok, run } from '../../tests/harness.js';
import { following, moved } from '../following.js';
import { settings, zoneLabel } from '../settings.js';
import { news, forYou } from '../news.js';
import { fixtureFeeds } from '../newsfeed.js';

const RV = window.RV;
await RV.useFixtures(true);
const NOW = Date.now(); const O = { now: NOW };
const T = await RV.today({}); const INJ = await RV.injuries({}); const U = await RV.unrivaled(); const F = RV.follows.all();
const gsum = await fetch('../../../tests/ui/gsum.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
const N = news({ feeds: fixtureFeeds(gsum), teams: T.myTeams.map((m) => m.team), follows: F, injuries: INJ }, O);
const schedules = {}; for (const x of F.teams) schedules[x.league + ':' + x.id] = await RV.team(x.league, x.id);
const ST = { nba: await RV.standings('nba'), ncaam: await RV.standings('ncaam') }; const LD = { nba: await RV.leaders('nba'), ncaaw: await RV.leaders('ncaaw') };
const M = following({ today: T, follows: F, leagues: ['nba'], schedules, clubs: U.clubs, standings: ST, leaders: LD }, O);
const FY = forYou(N, INJ, { follows: F, now: NOW });

test('following (round 5): Games lists the followed teams\' season by day, each game once, opening at today', () => {
  eq(M.empty, false); ok(M.games.days.length >= 3);
  const keys = M.games.days.map((d) => d.key); eq(keys.join(), keys.slice().sort().join(), 'days in order');
  const ids = M.games.days.flatMap((d) => d.leagues.flatMap((l) => l.games.map((g) => g.id))); eq(new Set(ids).size, ids.length, 'no game twice');
  /* the phone's own day: in Tokyo tonight's US games fall on tomorrow, so today may have none; the list then opens at the next day */
  const today = M.games.days.find((d) => d.today); if (today) ok(/^Today \u00b7 \w{3}, \w{3} \d+$/.test(today.title), today.title);
  const at = M.games.days.find((d) => d.today || !d.past); ok(at && M.games.anchor === at.key, 'opens at today, else the next day: ' + M.games.anchor);
  ok(M.games.days.some((d) => d.past) && M.games.days.every((d) => d.past === d.key < at.key), 'past days above');
  M.games.days.filter((d) => !d.today && !/^(Tomorrow|Yesterday)/.test(d.title)).forEach((d) => ok(/^\w{3} \u00b7 \w{3} \d+/.test(d.title), d.title));
  const order = ['nba', 'wnba', 'ncaam', 'ncaaw', 'unrivaled'];
  M.games.days.forEach((d) => { const ls = d.leagues.map((l) => l.league); eq(ls.join(), ls.slice().sort((a, b) => order.indexOf(a) - order.indexOf(b)).join()); });
  const n = following({ today: T, follows: F, schedules }, Object.assign({ league: 'ncaam' }, O)); ok(n.games.days.every((d) => d.leagues.every((l) => l.league === 'ncaam')));
  eq(following({ today: T, follows: F, schedules: {} }, O).games.loading, true, 'schedules not in yet: loading');
});

test('following (round 5): the grids in follow order, Popular by the stated rule, leagues', () => {
  eq(M.teams.items.filter((t) => t.kind === 'team').map((t) => t.key).join(), F.teams.map((t) => t.league + ':' + t.id).join(), 'the order follows are kept in');
  M.teams.items.forEach((t) => { ok(t.team && t.team.name, 'named'); ok(t.href && t.sub, t.key); });
  eq(M.teams.items[M.teams.items.length - 1].kind, 'club');
  eq(M.players.items.map((p) => p.key).join(), F.players.map((p) => p.league + ':' + p.id).join());
  const nba = M.teams.popular.filter((x) => x.league === 'nba'); eq(nba.length, 3, 'All: three a league');
  ok(M.teams.popular.every((x) => !F.teams.some((f) => f.league === x.league && f.id === x.id)), 'followed teams are left out');
  const col = M.teams.popular.filter((x) => x.league === 'ncaam'); ok(col.length && /^No\. 1 /.test(col[0].sub), 'college: the AP Top 25 in rank order ' + (col[0] && col[0].sub));
  const one = following({ today: T, follows: F, schedules, standings: ST }, Object.assign({ league: 'nba' }, O)); ok(one.teams.popular.length > 3 && one.teams.popular.every((x) => x.league === 'nba'));
  ok(M.players.popular.length && M.players.popular.every((p) => p.snap && p.snap.lk && p.snap.id && p.snap.name && !F.players.some((f) => f.id === p.id)), 'popular players carry a follow snapshot');
  eq(M.leagues.items.map((l) => l.key).join(), 'nba'); eq(M.leagues.all.map((l) => l.key).join(), 'nba,wnba,ncaam,ncaaw,unrivaled'); eq(M.leagues.all[0].followed, true);
  const w = following({ today: T, follows: F, leagues: ['unrivaled'] }, Object.assign({ league: 'wnba' }, O));
  ok(w.teams.items.every((x) => ['wnba', 'unrivaled'].includes(x.league)) && w.teams.items.some((x) => x.kind === 'club'), 'Unrivaled under WNBA');
  eq(w.leagues.items.map((l) => l.key).join(), 'unrivaled');
  const e = following({ today: T, follows: { teams: [], players: [], clubs: [] } }, O); eq(e.empty, true);
  const nl = following({ today: null, follows: F }, O); ok(nl.teams.items[0].team.name, 'a follow is named before its answer loads');
  eq(following(null, O).empty, true); eq(following({ follows: F }, { league: 'zzz' }).league, 'all');
  eq(moved(['a', 'b', 'c'], 'b', -1).join(), 'b,a,c'); eq(moved(['a', 'b', 'c'], 'b', 1).join(), 'a,c,b'); eq(moved(['a', 'b', 'c'], 'a', -1).join(), 'a,b,c'); eq(moved(['a', 'b'], 'x', 1).join(), 'a,b');
});

test('news For you (round 5, moved from Following): stories only about follows; injuries on followed teams', () => {
  ok(FY.stories.length >= 1); FY.stories.forEach((s) => { ok(s.headline && /^#article\//.test(s.href) && s.tagText && s.whenText, s.headline); });
  ok(Array.isArray(FY.injuries) && FY.injuries.length >= 1); FY.injuries.forEach((i) => { ok(i.team.followed, 'followed team only'); ok(i.player.name && i.statusText); ok(!i.returnText || /^Back /.test(i.returnText)); });
  eq(forYou(N, null, { follows: F, now: NOW }).injuries, null, 'no report loaded: null, not an empty list');
  eq(forYou(N, INJ, { follows: { teams: [], players: [], clubs: [] } }), null, 'nothing followed: no For you');
  ok(forYou(N, INJ, { follows: F, league: 'ncaaw', now: NOW }).injuries.every((i) => i.team.league === 'ncaaw'));
});

test('following: no em dash and no betting words anywhere', () => {
  const s = JSON.stringify([M, FY]); ok(!/\u2014/.test(s), 'em dash'); ok(!/\b(spread|moneyline|over\/under)\b/i.test(s), 'betting');
});

test('settings round 4: the five groups', () => {
  const g = settings({ theme: 'system', prefs: { league: 'wnba', clipSharp: 'data', hideScores: true }, follows: F, alerts: null }, { timeZone: 'America/Chicago', now: NOW }).groups;
  eq(Object.keys(g).join(), 'appearance,games,notifications,following,about');
  eq(g.appearance.theme.label, 'Follows your phone'); eq(g.appearance.theme.choices.map((c) => c.label).join(), 'System,Light,Dark');
  eq(g.games.hideScores, true); eq(g.games.league.label, 'WNBA'); eq(g.games.clips.label, 'Save data'); ok(/Central/.test(g.games.timeZone.label), g.games.timeZone.label);
  eq(settings({}, {}).groups.games.league.label, 'All leagues'); eq(settings({}, {}).groups.games.timeZone, null);
  eq(g.notifications.available, false); ok(g.notifications.note);
  eq(g.following.teams, F.teams.length + F.clubs.length); eq(g.following.players, F.players.length); ok(g.about.sources);
  ok(/Japan/.test(zoneLabel('Asia/Tokyo', NOW))); eq(zoneLabel(null), null);
});

run();
