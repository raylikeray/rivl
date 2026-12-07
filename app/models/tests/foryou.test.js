/* Round 11, stream F: For you's endless feed (models/foryou.js). RV fixtures for the real shapes (a captured final with
   its box, today's slate, the injury report and its log, standings, recruits); small hand-made rows where a case needs a
   number the fixtures lack (a 40-point line, a zone change). */
import { test, eq, ok, run } from '../../tests/harness.js';
import { forYouFeed, MAX_TILES, LIVE_FLOOR, LEADS, gameClips, bigness, finalScore, seasonStart, feedDays, boxLines, milestone, lineText, injuryUpdates, zonesOf, standingsMoves, commitsOf, dayCards, mix, feed, byDay } from '../foryou.js';
import { game as gameModel } from '../game.js';
import { today as todayModel } from '../today.js';
import { addDays } from '../util.js';

const RV = window.RV;
await RV.useFixtures(true);
const F = RV.follows.all();
const final = gameModel(await RV.game('nba', '401909952'));
const pre = gameModel(await RV.game('nba', '401910203'));
const tm = todayModel(await RV.today({}), { league: 'all' });
const rowsOf = (m) => m.groups.flatMap((g) => g.games);
const inj = await RV.injuries({});
const st = await RV.standings('nba');
const rec = await RV.recruits({});
const row = (over) => Object.assign({ id: 'x', league: 'nba', href: '#game/nba/x', isFinal: true, statusText: 'Final', away: { id: 'a', score: '100', scoreValue: 100, loser: false }, home: { id: 'h', score: '98', scoreValue: 98, loser: true } }, over);

test('today\'s tiles: followed games first, then the biggest, at most eight; Popular has no followed-first rule', () => {
  const f = forYouFeed({ today: tm, follows: F, view: 'foryou' });
  ok(f.cells.length > 0 && f.cells.length <= MAX_TILES.foryou, 'some tiles, not more than ' + MAX_TILES.foryou);
  const mine = f.cells.map((c) => c.mine);
  ok(mine[0] && mine.join() === mine.slice().sort((a, b) => b - a).join(), 'followed first');
  ok(f.cells.every((c) => c.kind === 'game'), 'games only (clips and stories are cards of the feed now)');
  const p = forYouFeed({ today: tm, follows: F, view: 'popular' });
  ok(p.cells.every((c) => !c.mine), 'Popular ranks no follow first');
  const sc = p.cells.map((c) => c.score); ok(sc.every((v, i) => !i || sc[i - 1] >= v), 'Popular by bigness');
  eq(new Set(f.cells.map((c) => c.key)).size, f.cells.length, 'each game once');
});

test('bigness and finalScore: a close final in overtime beats a blowout; off games never count', () => {
  ok(finalScore(row({ statusText: 'Final/OT', away: { score: '101', scoreValue: 101 }, home: { score: '99', scoreValue: 99 } })) > finalScore(row({ away: { score: '130', scoreValue: 130 }, home: { score: '90', scoreValue: 90 } })));
  eq(bigness({ isOff: true }), -Infinity); eq(finalScore(row({ isFinal: false })), -Infinity);
});

test('the season: the earliest start of the leagues in season; days go back one at a time and stop at the start', () => {
  const L = { nba: { seasonStart: '2026-10-20' }, wnba: { seasonStart: '2026-05-01' }, ncaam: { seasonStart: '2026-11-01' } };
  eq(seasonStart(L, (lk) => lk !== 'wnba'), '2026-10-20');
  eq(seasonStart(L, () => false), null);
  const a = feedDays('2026-12-07', 2, '2026-10-20');
  eq(a.days.join(), '2026-12-07,2026-12-06,2026-12-05'); eq(a.end, false);
  const b = feedDays('2026-10-22', 9, '2026-10-20');
  eq(b.days.join(), '2026-10-22,2026-10-21,2026-10-20', 'never a day before the start'); eq(b.end, true);
  eq(feedDays('2026-10-20', 0, '2026-10-20').end, true, 'the first day is the end');
});

test('box lines: every player who played, best rating first, MIN PTS REB AST from the box, followed marked', () => {
  const L = boxLines(final, { follows: F });
  ok(L.length >= 16, 'both teams\' players');
  ok(L.every((l) => l.min > 0 && Number.isFinite(l.pts) && Number.isFinite(l.reb) && Number.isFinite(l.ast)));
  const r = L.map((l) => (l.rating ? l.rating.value : 0)); ok(r.every((v, i) => !i || r[i - 1] >= v), 'best first');
  const luka = L.find((l) => l.player.id === '3945274');
  ok(luka && luka.playerMine && luka.mine, 'Doncic is followed');
  eq(lineText(luka), luka.pts + ' PTS · ' + luka.reb + ' REB · ' + luka.ast + ' AST');
  const box = final.box.teams.flatMap((t) => t.starters.concat(t.bench)).find((x) => x.player.id === '3945274');
  eq(String(luka.pts), box.cells[final.box.columns.findIndex((c) => c.key === 'pts')], 'the box\'s own number');
  eq(boxLines(pre, {}).length, 0, 'a game not played has no lines');
  eq(boxLines(null).length, 0);
});

test('milestones: 40 points, a triple-double, 20 and 20; nothing for an ordinary line', () => {
  eq(milestone({ pts: 41, reb: 5, ast: 3 }), '41 points');
  eq(milestone({ pts: 22, reb: 11, ast: 10 }), 'Triple-double');
  eq(milestone({ pts: 44, reb: 12, ast: 10 }), '44 points and a triple-double');
  eq(milestone({ pts: 21, reb: 20, ast: 2 }), '20 and 20');
  eq(milestone({ pts: 52, reb: 4, ast: 4 }), '52 points');
  eq(milestone({ pts: 32, reb: 8, ast: 10 }), null);
  eq(milestone(null), null);
});

test('injury updates: the report\'s own log, a change on that day only, worst first, followed teams on For you', () => {
  const rows = inj.rows;
  const withLog = rows.find((r) => (r.history || []).length > 1);
  ok(withLog, 'a row with a log');
  const h = withLog.history; const i = h.findIndex((x, k) => k && x.status !== h[k - 1].status);
  const day = h[i].day.ymd;
  const u = injuryUpdates([withLog], day, { ref: day });
  eq(u.length, 1, 'the change shows on its day');
  const lastOfDay = h.filter((x) => x.day.ymd === day).pop();
  ok(u[0].statusText && (u[0].cleared || u[0].statusText.length > 1), 'a status word');
  ok(/cleared/i.test(lastOfDay.status) ? u[0].cleared : !u[0].cleared);
  eq(injuryUpdates([withLog], '2001-01-01').length, 0, 'nothing on a day with no change');
  const mineOnly = injuryUpdates(rows, day, { pick: (r) => !!(r.team && r.team.followed) });
  ok(mineOnly.every((x) => x.team && x.team.followed), 'only followed teams when asked');
  const all = injuryUpdates(rows, day);
  const sev = all.map((x) => x.severity); ok(sev.every((v, k) => !k || sev[k - 1] >= v), 'worst first');
});

test('standings moves: a team that changed zone between two readings; nothing with no earlier reading', () => {
  const now = zonesOf(st);
  const ids = Object.keys(now); ok(ids.length >= 20, 'every team read');
  const inPlayoff = ids.find((id) => now[id] === 'playoff'); const inPlayIn = ids.find((id) => now[id] === 'play-in');
  const before = Object.assign({}, now, { [inPlayoff]: 'play-in', [inPlayIn]: null });
  const m = standingsMoves(before, st, 'nba');
  eq(m.length, 2, 'two moves');
  const up = m.find((x) => x.team.id === inPlayoff); ok(up.up && /playoff/.test(up.text), up.text);
  const pi = m.find((x) => x.team.id === inPlayIn); ok(pi.up && /play-in/.test(pi.text), pi.text);
  const down = standingsMoves(Object.assign({}, now, { [inPlayIn]: 'playoff' }), st, 'nba');
  ok(down.length === 1 && !down[0].up && /Dropped to the play-in/.test(down[0].text), down[0] && down[0].text);
  eq(standingsMoves(null, st, 'nba').length, 0);
  eq(standingsMoves(now, st, 'nba').length, 0, 'no change, no card');
});

test('recruit commitments: dated by the source, else first seen against an earlier reading; the first reading sees nothing new', () => {
  const rows = rec.rows.map((r) => Object.assign({}, r, { committedOn: null }));
  const first = commitsOf(rows, null, '2026-12-07');
  eq(first.commits.length, 0, 'no earlier reading, no undated news');
  ok(Object.keys(first.after).length > 0, 'the reading is kept');
  const one = rows.find((r) => r.committed);
  const before = Object.assign({}, first.after); delete before[one.id];
  const next = commitsOf(rows, before, '2026-12-08');
  eq(next.commits.length, 1); eq(next.commits[0].id, one.id); eq(next.commits[0].ymd, '2026-12-08');
  ok(next.commits[0].href && next.commits[0].href.startsWith('#recruit/'), 'opens the recruit');
  const dated = rows.map((r) => (r.id === one.id ? Object.assign({}, r, { committedOn: { ymd: '2026-11-30' } }) : r));
  eq(commitsOf(dated, first.after, '2026-12-08').commits[0].ymd, '2026-11-30', 'the source\'s own date');
  const flip = commitsOf(rows, Object.assign({}, first.after, { [one.id]: 'Somewhere Else' }), '2026-12-08').commits[0];
  ok(flip.flip, 'a new school is a flip');
});

test('a day of cards: recaps, stat lines, lineups, stories, clips, injuries, moves, recruits; follows first on For you', () => {
  const r = Object.assign({}, rowsOf(tm).find((x) => x.isFinal) || {});
  const fin = { id: final.id, league: 'nba', href: final.href, isFinal: true, statusText: 'Final', away: final.header.away, home: final.header.home, followed: true };
  const boxes = { ['nba:' + final.id]: final };
  const gm = Object.assign({}, pre, { row: rowsOf(tm).find((x) => x.id === pre.id) });
  const cards = dayCards({ ymd: '2026-12-07', ref: '2026-12-07', view: 'foryou', rows: [fin, r].filter((x) => x.id), boxes, lineups: [gm], follows: F,
    stories: [{ id: 's1', headline: 'A story', image: { url: 'x' }, followRank: 0 }, { id: 's2', headline: 'Other', image: { url: 'y' }, followRank: null }],
    clips: [{ id: 'c1', title: 'Clip', followed: true }], injuries: [{ key: 'i1', player: { id: '1', name: 'A' }, severity: 4 }],
    moves: [{ key: 'm1', team: { id: '2', followed: false }, text: 'Moved into the playoff places' }], commits: [{ key: 'r1' }] });
  const kinds = new Set(cards.map((c) => c.kind));
  ['recap', 'line', 'lineup', 'story', 'clips', 'injury', 'move', 'recruit'].forEach((k) => ok(kinds.has(k), 'a ' + k + ' card'));
  const line = cards.find((c) => c.kind === 'line');
  eq(line.player.id, '3945274', 'the followed player\'s line'); eq(line.href, final.href + '/box', 'View all stats opens the box');
  ok(cards[0].mine, 'a follow\'s card leads');
  const firstOther = cards.findIndex((c) => !c.mine); ok(cards.slice(firstOther).every((c) => !c.mine), 'follows first');
  const pop = dayCards({ ymd: '2026-12-07', view: 'popular', rows: [fin], boxes, follows: null });
  ok(pop.every((c) => !c.mine), 'Popular: no personal ranking');
  ok(pop.some((c) => c.kind === 'line' && c.rating), 'Popular still shows the best line');
});

test('cards come only from data: no box, no line; no starters, no lineup; nothing, nothing', () => {
  const fin = row({ id: '1' });
  eq(dayCards({ ymd: '2026-12-07', rows: [fin] }).filter((c) => c.kind === 'line').length, 0);
  eq(dayCards({ ymd: '2026-12-07', lineups: [Object.assign({}, pre, { lineup: Object.assign({}, pre.lineup, { hasCourt: false }) })] }).length, 0);
  eq(dayCards({ ymd: '2026-12-07' }).length, 0);
  eq(dayCards({ ymd: '2026-12-07', rows: [row({ id: '2', away: { score: null }, home: { score: null } })] }).length, 0, 'a final with no score is left out');
});

test('mix: no two of a kind back to back where another kind is left; a common kind spreads out', () => {
  const c = (kind, score) => ({ kind, key: kind + score, score });
  const m = mix([c('recap', 9), c('recap', 8), c('recap', 7), c('story', 6), c('line', 5), c('recruit', 4), c('recruit', 3), c('recruit', 2)]);
  for (let i = 1; i < m.length; i++) ok(m[i].kind !== m[i - 1].kind, 'back to back at ' + i + ': ' + m.map((x) => x.kind).join());
  eq(m[0].key, 'recap9', 'the best leads');
  const only = mix([c('story', 3), c('story', 2)]); eq(only.length, 2, 'unavoidable: kept');
  eq(mix([]).length, 0);
});

test('feed: a card shows once across days; each day mixed; byDay splits by the item\'s own day', () => {
  const a = { kind: 'story', key: 's1', score: 1 }; const b = { kind: 'recap', key: 'r1', score: 2 };
  const f = feed([{ ymd: 'd1', cards: [a, b] }, { ymd: 'd0', cards: [a, { kind: 'clips', key: 'c', score: 1 }] }]);
  eq(f[0].cards.length, 2); eq(f[1].cards.map((x) => x.key).join(), 'c');
  const d = byDay([{ d: '2026-12-01' }, { d: '2026-12-01' }, { d: null }, { d: '2026-12-02' }], (x) => x.d);
  eq(Object.keys(d).length, 2); eq(d['2026-12-01'].length, 2);
  eq(addDays('2026-12-01', -1), '2026-11-30');
  const m = feed([{ ymd: 'd', cards: [{ kind: 'recap', key: 'a', mine: false, score: 9 }, { kind: 'story', key: 'b', mine: true, score: 1 }, { kind: 'story', key: 'c', mine: false, score: 5 }, { kind: 'line', key: 'd', mine: true, score: 2 }] }])[0].cards;
  eq(m.map((x) => x.key).join(), 'd,b,a,c', 'the follows\' cards first, each part mixed, the seam too (no story after story)');
});

test('round 11 F2 M4: an older day draws from each final\'s own summary: recap, its recap story, its highlights, a top performer each side', () => {
  const fin = { id: final.id, league: 'nba', href: final.href, isFinal: true, statusText: 'Final', away: final.header.away, home: final.header.home };
  const cards = dayCards({ ymd: '2026-11-09', ref: '2026-12-07', view: 'popular', rows: [fin], boxes: { ['nba:' + final.id]: final } });
  const kinds = new Set(cards.map((c) => c.kind));
  ['recap', 'line', 'clips', 'story'].forEach((k) => ok(kinds.has(k), 'a past day holds a ' + k + ' card (' + [...kinds].join() + ')'));
  const st = cards.find((c) => c.kind === 'story'); eq(st.story.id, final.recap.id, 'the recap story is the summary\'s own'); ok(/^#article\/nba\//.test(st.story.href), 'it opens the article');
  ok(![...(st.story.headline + (st.story.description || ''))].some((ch) => ch.charCodeAt(0) === 0x2014), 'no em dash in the recap text');
  const cl = cards.find((c) => c.kind === 'clips'); eq(cl.clips.length, gameClips(final).length, 'the final\'s highlights'); ok(gameClips(final).length > 0, 'the capture has highlights');
  const sides = new Set(cards.filter((c) => c.kind === 'line').map((c) => c.team && c.team.id)); eq(sides.size, 2, 'a top performer from each side');
});

test('round 11 F2 m3: records on a past recap are the ones at the time of the game, never today\'s; none when not known', () => {
  const fin = { id: final.id, league: 'nba', href: final.href, isFinal: true, statusText: 'Final', away: Object.assign({}, final.header.away, { record: '99-0' }), home: Object.assign({}, final.header.home, { record: '0-99' }) };
  const withBox = dayCards({ ymd: '2026-11-09', ref: '2026-12-07', rows: [fin], boxes: { ['nba:' + final.id]: final } }).find((c) => c.kind === 'recap');
  eq(withBox.records.away, final.header.away.recordThen, 'the summary\'s record at game time'); ok(withBox.records.away !== '99-0', 'not today\'s');
  const noBox = dayCards({ ymd: '2026-11-09', ref: '2026-12-07', rows: [fin] }).find((c) => c.kind === 'recap');
  eq(noBox.records, null, 'no summary: no record');
  const today = dayCards({ ymd: '2026-12-07', ref: '2026-12-07', rows: [fin] }).find((c) => c.kind === 'recap');
  eq(today.records.away, '99-0', 'today\'s game: the row\'s own record');
});

test('round 11 F2 m6, m5 and the lead: a final on today\'s tiles has no recap; live ranks over upcoming; each day leads with one big card', () => {
  const fin = row({ id: 't1' });
  eq(dayCards({ ymd: '2026-12-07', ref: '2026-12-07', rows: [fin], tiles: ['nba:t1'] }).filter((c) => c.kind === 'recap').length, 0, 'tile final: no recap');
  eq(dayCards({ ymd: '2026-12-07', ref: '2026-12-07', rows: [fin] }).filter((c) => c.kind === 'recap').length, 1, 'not a tile: its recap');
  const live = { isLive: true, statusText: 'Q1 9:00', league: 'ncaam', away: { scoreValue: 2 }, home: { scoreValue: 30 } };
  const pre = { isPre: true, league: 'ncaam', tvText: 'ESPN', featured: true, away: { rank: 1 }, home: { rank: 2 } };
  ok(bigness(live) >= LIVE_FLOOR && bigness(live) > bigness(pre), 'a live blowout over a top-two upcoming game on TV');
  const f = feed([{ ymd: 'd', cards: [{ kind: 'clips', key: 'c', score: 9 }, { kind: 'recap', key: 'r', score: 5 }, { kind: 'story', key: 's', score: 4 }] }])[0].cards;
  eq(f[0].key, 'r', 'the best card of a leading kind leads'); ok(f[0].lead && !f.slice(1).some((c) => c.lead), 'one lead a day'); ok(LEADS.includes(f[0].kind));
  ok(feed([{ ymd: 'd', cards: [{ kind: 'clips', key: 'c', score: 9 }] }])[0].cards.every((c) => !c.lead), 'no leading kind: nothing leads');
});

run();
