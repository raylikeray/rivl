/* Following tab model and the round 4 Settings groups, against RV's fixtures. Run by tools/test_models.py (suite following). */
import { test, eq, ok, run } from '../../tests/harness.js';
import { following, moved } from '../following.js';
import { settings, zoneLabel } from '../settings.js';
import { news } from '../news.js';
import { fixtureFeeds } from '../newsfeed.js';

const RV = window.RV;
await RV.useFixtures(true);
const NOW = Date.now(); const O = { now: NOW };
const T = await RV.today({}); const INJ = await RV.injuries({}); const U = await RV.unrivaled(); const F = RV.follows.all();
const gsum = await fetch('../../../tests/ui/gsum.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
const N = news({ feeds: fixtureFeeds(gsum), teams: T.myTeams.map((m) => m.team), follows: F, injuries: INJ }, O);
const M = following({ today: T, follows: F, news: N, injuries: INJ, clubs: U.clubs }, O);

test('following: my teams in follow order, each with its live, next or last game', () => {
  eq(M.empty, false); eq(M.counts.teams, F.teams.length + F.clubs.length); eq(M.counts.players, F.players.length);
  eq(M.teams.filter((t) => t.kind === 'team').map((t) => t.key).join(), F.teams.map((t) => t.league + ':' + t.id).join(), 'the order follows are kept in');
  const lal = M.teams[0]; eq(lal.state, 'live'); ok(/^\d+ - \d+$/.test(lal.lineRight), 'own score first: ' + lal.lineRight); ok(lal.lineLeft && lal.gameId && /^#game\//.test(lal.href));
  const live = T.myTeams[0].live; const mine = String(live.home.id) === '13' ? live.home : live.away; ok(lal.lineRight.startsWith(mine.score + ' - '), 'the followed team\'s score leads');
  M.teams.forEach((t) => { ok(t.team && t.team.name, 'named'); ok(t.lineLeft, t.key + ' has a line'); ok(['live', 'next', 'last', 'idle'].includes(t.state)); });
  const next = M.teams.find((t) => t.state === 'next'); ok(/^(\S+ )?(vs|at) \S+/.test(next.lineLeft), next.lineLeft); ok(/\d:\d\d [AP]M|TBD/.test(next.lineRight), next.lineRight);
  const club = M.teams.find((t) => t.kind === 'club'); ok(club && club.team.name === F.clubs[0] && /^#unr/.test(club.href));
});

test('following: my players with one line each (live, else the last game with its day)', () => {
  eq(M.players.map((p) => p.key).join(), F.players.map((p) => p.league + ':' + p.id).join());
  M.players.forEach((p) => { ok(p.player.name && p.line, p.key); ok(p.sub, 'team and position'); ok(!/,/.test(p.line) || p.state === 'next', 'no commas in a stat line: ' + p.line); });
  const live = M.players.find((p) => p.live); ok(live && live.state === 'live' && live.gameId);
  const last = M.players.find((p) => p.state === 'last'); ok(last && /PTS/.test(last.line) && last.lineWhen, 'a last game line with its day');
});

test('following: coming up by date, each game once; stories only about follows; injuries on followed teams', () => {
  ok(M.comingUp.length >= 2); const ymds = M.comingUp.map((d) => d.key); eq(ymds.join(), ymds.slice().sort().join(), 'days in order');
  const ids = M.comingUp.flatMap((d) => d.games.map((g) => g.id)); eq(new Set(ids).size, ids.length, 'no game twice');
  M.comingUp.forEach((d) => { ok(d.label); d.games.forEach((g) => { ok(g.isPre, 'only games still to come'); ok((g.home && g.home.followed) || (g.away && g.away.followed), 'a followed team plays'); }); });
  ok(T.myTeams[0].live && T.myTeams[0].next && ids.includes(T.myTeams[0].next.id), 'a team playing now still lists its next game');
  ok(M.stories.length >= 1); M.stories.forEach((s) => { ok(s.headline && /^#article\//.test(s.href) && s.tagText && s.whenText, s.headline); });
  ok(Array.isArray(M.injuries) && M.injuries.length >= 1); M.injuries.forEach((i) => { ok(i.team.followed, 'followed team only'); ok(i.player.name && i.statusText); ok(!i.returnText || /^Back /.test(i.returnText)); });
  eq(following({ today: T, follows: F }, O).injuries, null, 'no report loaded: null, not an empty list');
});

test('following: the Edit list, the empty state and nothing loaded yet', () => {
  eq(M.edit.teams.length, F.teams.length + F.clubs.length); eq(M.edit.players.length, F.players.length);
  M.edit.teams.concat(M.edit.players).forEach((r) => { ok(r.name && r.remove && r.remove.kind && r.remove.id, r.key); });
  eq(M.edit.teams[0].remove.kind, 'team'); eq(M.edit.teams[M.edit.teams.length - 1].remove.kind, 'club'); eq(M.edit.players[0].remove.kind, 'player');
  const e = following({ today: T, follows: { teams: [], players: [], clubs: [] } }, O); eq(e.empty, true);
  const w = following({ today: null, follows: F }, O); eq(w.empty, false); eq(w.teams.length, F.clubs.length); eq(w.edit.teams.length, F.teams.length + F.clubs.length); ok(w.edit.teams[0].name, 'a follow is named before its answer loads');
  eq(following(null, O).empty, true);
  eq(moved(['a', 'b', 'c'], 'b', -1).join(), 'b,a,c'); eq(moved(['a', 'b', 'c'], 'b', 1).join(), 'a,c,b'); eq(moved(['a', 'b', 'c'], 'a', -1).join(), 'a,b,c'); eq(moved(['a', 'b'], 'x', 1).join(), 'a,b');
});

test('following: no em dash and no betting words anywhere', () => {
  const s = JSON.stringify(M); ok(!/\u2014/.test(s), 'em dash'); ok(!/\b(spread|moneyline|over\/under)\b/i.test(s), 'betting');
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
