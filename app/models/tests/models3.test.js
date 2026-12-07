/* Round 4, stream C: player traits and the player quick card (models/player.js). RV fixtures. */
import { test, eq, ok, run } from '../../tests/harness.js';
import { player as playerModel, traits, traitValues, traitGroup, quickCard, TRAIT_LEAGUES, logScore } from '../player.js';

const RV = window.RV;
await RV.useFixtures(true);
const pool = { nba: await RV.leaders('nba', { stat: 'min', limit: 2000 }), wnba: await RV.leaders('wnba', { stat: 'min', limit: 2000 }), ncaaw: await RV.leaders('ncaaw', { stat: 'min', limit: 2000 }) };
const luka = await RV.player('nba', '3945274'); const brunson = await RV.player('nba', '3934672'); const proctor = await RV.player('ncaaw', '5315599');

test('traits: the six raw values come straight from a season line', () => {
  const v = traitValues({ min: 36, pts: 30, reb: 9, ast: 6, stl: 1, blk: 1, to: 3, fg: '10-20', ft: '8-10' });
  eq(v.scoring, 30); eq(v.rebounding, 9); eq(v.playmaking, 6); eq(v.defense, 2);
  eq(Math.round(v.shooting * 10) / 10, 61.5, 'true shooting 30 / (2 x (20 + 4.4))');
  eq(Math.round(v.security * 10) / 10, 9, 'turnovers per 100 plays: 3 / (24.4 + 6 + 3)');
  eq(traitValues({ min: 20, pts: 10 }), null, 'a line without every number gives nothing');
  eq(traitValues({ min: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fg: '0-0', ft: '0-0' }), null);
  eq(traitGroup('PG'), 'G'); eq(traitGroup('SF'), 'F'); eq(traitGroup('C'), 'C'); eq(traitGroup('G-F'), 'G'); eq(traitGroup(null), null);
});

test('traits: six percentiles against qualified players at the same position in the same league', () => {
  const t = traits(pool.nba, { league: 'nba', id: '3945274' });
  ok(t, 'Luka Doncic has a traits card');
  eq(t.areas.map((a) => a.label).join(), 'Shooting,Playmaking,Ball security,Defense,Rebounding,Scoring', 'the chart order, clockwise from the top right');
  ok(t.areas.every((a) => Number.isInteger(a.percentile) && a.percentile >= 1 && a.percentile <= 99), 'every percentile is 1 to 99');
  eq(t.position, 'G'); ok(/^Compared with NBA guards(, \d{4}-\d{2} season| this season)$/.test(t.groupText), t.groupText);
  const guards = pool.nba.rows.filter((r) => traitGroup(r.player.position) === 'G' && traitValues(r.line));
  eq(t.count, guards.length, 'the group is every qualified guard');
  /* worked by hand for one area: the share of the other guards scoring fewer points per 36 minutes */
  const mine = traitValues(guards.find((r) => r.player.id === '3945274').line).scoring;
  const others = guards.filter((r) => r.player.id !== '3945274').map((r) => traitValues(r.line).scoring);
  const want = Math.max(1, Math.min(99, Math.round((100 * others.reduce((n, o) => n + (o < mine ? 1 : o === mine ? 0.5 : 0), 0)) / others.length)));
  eq(t.areas.find((a) => a.key === 'scoring').percentile, want);
  ok(t.areas.find((a) => a.key === 'scoring').tone === 'good', 'the league\'s top scorer is green on Scoring');
  /* ball security runs the other way: the more turnovers per play, the lower */
  const sec = guards.map((r) => ({ id: r.player.id, v: traitValues(r.line).security })).sort((a, b) => a.v - b.v);
  const safest = traits(pool.nba, { league: 'nba', id: sec[0].id }), loosest = traits(pool.nba, { league: 'nba', id: sec[sec.length - 1].id });
  ok(safest.areas.find((a) => a.key === 'security').percentile >= 98 && loosest.areas.find((a) => a.key === 'security').percentile <= 2, 'fewest turnovers per play is the top of Ball security');
});

test('traits: no card without a real comparison group', () => {
  eq(TRAIT_LEAGUES.join(), 'nba,wnba');
  eq(traits(pool.ncaaw, { league: 'ncaaw', id: '5174674' }), null, 'college: the leaders file is not the whole league');
  eq(traits(pool.nba, { league: 'nba', id: '1' }), null, 'a player outside the qualified group');
  eq(traits(pool.wnba, { league: 'nba', id: '3945274' }), null, 'another league\'s pool is never used');
  eq(traits(null, { league: 'nba', id: '3945274' }), null);
  const w = pool.wnba.rows[0]; ok(traits(pool.wnba, { league: 'wnba', id: w.player.id }), 'the WNBA has a card');
});

test('quick card: name, meta, season box, About and up to five seasons, nothing made up', () => {
  const c = quickCard(playerModel(luka));
  eq(c.name, 'Luka Doncic'); eq(c.metaText.join(' '), 'G #77 LAL'); ok(/^6'6", 230 lb$/.test(c.bodyText[0]) && c.bodyText[1] === '27 yrs', c.bodyText.join(' | '));
  eq(c.stats.map((s) => s.label).join(), 'PTS,REB,AST,FG%'); eq(c.stats[0].text, '36.3'); ok(!/%/.test(c.stats[3].text), 'the label carries the percent sign');
  eq(c.seasonText, '2026-27 season');
  eq(c.about.map((a) => a.label).join(), 'Country,Birthplace,Draft,Experience', 'no college in the feed, so no College cell');
  eq(c.about.find((a) => a.label === 'Draft').text, '2018: Rd 1, Pick 3');
  eq(c.table.columns.join(), 'GP,MIN,PTS,REB,AST'); eq(c.table.rows[0].season, '2026-27'); ok(c.table.rows[0].current);
  eq(c.table.rows[0].cells.join(), '20,36.5,36.3,6.6,7.9');
  const b = quickCard(playerModel(brunson));
  eq(b.table.rows.length, 5, 'five seasons at most'); eq(b.table.rows.map((r) => r.season).join(), '2026-27,2025-26,2024-25,2023-24,2022-23');
  eq(b.about[0].label, 'College'); eq(b.about[0].text, 'Villanova');
});

test('quick card, college: class and hometown in place of draft and experience', () => {
  const c = quickCard(playerModel(proctor));
  eq(c.about.map((a) => a.label).join(), 'Class,Hometown', 'high school and conference are not in the feed');
  eq(c.bodyText.join(' | '), '5\'8" | Sophomore'); ok(c.metaText.includes('SIUE'), c.metaText.join(' '));
  eq(c.table.rows.length, 1);
});

test('round 12: an overtime final in the game log keeps its score and its OT (never TBD)', () => {
  eq(JSON.stringify(logScore({ score: '124-114' })), JSON.stringify({ hi: 124, lo: 114, ot: null }));
  eq(JSON.stringify(logScore({ score: '145-151 OT' })), JSON.stringify({ hi: 151, lo: 145, ot: 'OT' }), 'ESPN writes the overtime after the score');
  eq(logScore({ score: 'W 131-129 2OT' }).ot, '2OT'); eq(logScore({ score: '100-98 (OT)' }).ot, 'OT');
  eq(JSON.stringify(logScore({ score: '', homeScore: 145, awayScore: 151 })), JSON.stringify({ hi: 151, lo: 145, ot: null }), 'the log\'s own team scores when the text is missing');
  eq(logScore({ score: '' }), null); eq(logScore(null), null);
  const m = playerModel(Object.assign({}, luka, { gameLog: { columns: luka.gameLog.columns, rows: [Object.assign({}, luka.gameLog.rows[0], { result: 'W', score: '151-145 OT' })] } }));
  const r = m.gameLog.rows[0]; ok(r.played); eq(r.ot, 'OT'); eq(r.scoreText, '151-145 OT'); eq(r.resultText, 'W 151-145 OT');
});

run();
