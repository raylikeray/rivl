/* Round 5, stream G: the season schedule (models/team.js seasonList, seasonCalendar, schedRow, competitionOf). RV fixtures
   for the real shapes; small hand-made game rows where a case needs a date or a note the fixtures lack. */
import { test, eq, ok, run } from '../../tests/harness.js';
import { team as teamModel, seasonList, seasonCalendar, schedRow, competitionOf, anchorOf, shortDate } from '../team.js';

const RV = window.RV;
await RV.useFixtures(true);
const lakers = teamModel(await RV.team('nba', '13'));
const duke = teamModel(await RV.team('ncaam', '150'));

test('season list: the whole schedule, oldest first, each game once', () => {
  const l = seasonList(lakers, {});
  eq(l.rows.length, lakers.schedule.length);
  ok(l.rows.every((r, i) => !i || (l.rows[i - 1].ymd || '') <= (r.ymd || '')), 'by date');
  eq(new Set(l.rows.map((r) => r.id)).size, l.rows.length);
});

test('season list: today is the live game, else the next game, else the last', () => {
  const l = seasonList(lakers, {});
  ok(l.rows[l.anchor].isLive, 'the live game is today');
  ok(l.rows.slice(0, l.anchor).every((r) => r.isFinal), 'every game above today is a final');
  eq(anchorOf([{ isFinal: true }, { isFinal: true }, { isPre: true }, { isPre: true }]), 2);
  eq(anchorOf([{ isFinal: true }, { isFinal: true }]), 1);
  eq(anchorOf([{ isFinal: true }, { isLive: true }, { isPre: true }]), 1);
});

test('compact row: away on top, home under it with @, W or L for the team, loser greyed', () => {
  const l = seasonList(lakers, {});
  const fin = l.rows.filter((r) => r.isFinal);
  ok(fin.length >= 3);
  fin.forEach((r) => {
    const g = lakers.schedule.find((x) => x.id === r.id);
    eq(r.sides[0].team.id, g.away.id); eq(r.sides[1].team.id, g.home.id);
    eq(r.sides[1].at, !g.neutral); eq(r.sides[0].at, false);
    eq(r.result, g.won ? 'W' : 'L', r.id + ' result from the Lakers side');
    eq(r.sides.filter((s) => s.lost).length, 1, 'one side greyed'); eq(r.sides.filter((s) => s.won).length, 1);
    eq(r.bottom === 'FT' || /OT$/.test(r.bottom), true); eq(r.top, shortDate(r.ymd));
    eq(r.isHome, g.isHome);
  });
  const pre = l.rows.find((r) => r.isPre);
  eq(pre.result, null); ok(pre.sides.every((s) => s.score == null), 'no score before tip'); ok(/\d:\d\d [AP]M|TBD/.test(pre.bottom), pre.bottom);
  const live = l.rows[l.anchor];
  ok(live.sides.every((s) => s.score != null) && !live.result && live.bottom, 'live: score and clock, no result');
  ok(l.rows.every((r) => r.sides.every((s) => !/\b(Men|Women)\b|\d+-\d+/.test(s.name))), 'no Men or Women or records in a row');
  eq(shortDate('2026-11-05'), '11/5/26');
});

test('a neutral site has no @; one line for a day list', () => {
  const n = duke.schedule.find((g) => g.neutral);
  ok(n, 'Duke has a neutral game');
  const r = schedRow(n, { teamId: '150' });
  ok(r.sides.every((s) => !s.at));
  const one = schedRow(lakers.schedule.find((g) => g.isPre), { single: true });
  eq(one.bottom, null); ok(/\d:\d\d [AP]M|TBD/.test(one.top));
});

test('competitions: from the game note, grouped only where they change, filter lists only those present', () => {
  const g = (note, ymd, extra) => Object.assign({ note, start: { ymd } }, extra || {});
  eq(competitionOf(g(null, '2026-12-01'), 'nba').label, 'Regular season');
  eq(competitionOf(g('Emirates NBA Cup - West Group B', '2026-11-14'), 'nba').label, 'NBA Cup');
  eq(competitionOf(g('Big 12 Tournament - Quarterfinal', '2027-03-12'), 'ncaam').label, 'Big 12 Tournament');
  eq(competitionOf(g('Fort Myers Tip-Off - Beach Division', '2026-11-26'), 'ncaam').label, 'Regular season', 'an early season event is the regular season');
  eq(competitionOf(g("Men's Basketball Championship - First Round", '2027-03-20'), 'ncaam').label, 'NCAA Tournament');
  eq(competitionOf(g('Postseason', '2027-04-20'), 'nba').label, 'Playoffs');
  eq(competitionOf(g('East First Round - Game 2', '2027-04-22', { seriesText: 'BOS leads 1-0' }), 'nba').key, 'post');
  const l = seasonList(lakers, {});
  eq(l.competitions.map((c) => c.label).join(), 'Regular season');
  eq(l.rows.filter((r) => r.head).length, 1, 'one head for one competition');
  const mixed = { league: 'nba', header: lakers.header, schedule: lakers.schedule.map((x, i) => Object.assign({}, x, { note: i >= 2 && i <= 3 ? 'NBA Cup - Quarterfinal' : null })) };
  const ml = seasonList(mixed, {});
  eq(ml.rows.filter((r) => r.head).map((r) => r.head).join('|'), 'Regular season|NBA Cup|Regular season');
  eq(ml.competitions.length, 2);
  const cup = seasonList(mixed, { filter: ml.competitions[1].key });
  eq(cup.rows.length, 2); eq(cup.filter, ml.competitions[1].key);
  eq(seasonList(mixed, { filter: 'nope' }).filter, 'all', 'an unknown filter falls back to all');
});

test('calendar: season months only, Sunday first, each game on its date, home and away', () => {
  const c = seasonCalendar(lakers, {});
  const ymds = lakers.schedule.map((g) => g.start.ymd).sort();
  eq(c.months[0].key, ymds[0].slice(0, 7)); eq(c.months[c.months.length - 1].key, ymds[ymds.length - 1].slice(0, 7));
  c.months.forEach((m) => {
    ok(m.weeks.every((w) => w.length === 7));
    const first = m.weeks[0].find((x) => x.inMonth);
    eq(m.weeks[0].indexOf(first), new Date(m.key + '-01T12:00:00Z').getUTCDay(), m.key + ' starts on its weekday');
  });
  const cells = c.months.flatMap((m) => m.weeks.flat()).filter((x) => x.game);
  eq(cells.length, new Set(ymds).size);
  cells.forEach((x) => { const g = lakers.schedule.find((s) => s.id === x.game.id); eq(x.ymd, g.start.ymd); eq(x.game.isHome, g.isHome); });
  const fin = cells.find((x) => x.game.isFinal);
  ok(/^\d+-\d+$/.test(fin.game.scoreText) && /^[WL]$/.test(fin.game.result));
  const g = lakers.schedule.find((s) => s.id === fin.game.id); const us = g.isHome ? g.home : g.away; const them = g.isHome ? g.away : g.home;
  eq(fin.game.scoreText, us.score + '-' + them.score, 'the team score first');
  ok(c.months.some((m) => m.key === c.current));
});

run();
