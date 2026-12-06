/* The local search index (round 5): ranking, nicknames, near misses, the split of a comparison. Run by tools/test_models.py (suite searchindex). */
import { test, eq, ok, run } from '../../tests/harness.js';
import { buildIndex, localSearch, compareSplit, norm } from '../searchindex.js';
import { quickCard, player } from '../player.js';

const T = (id, name, abbr) => ({ id, league: 'nba', name, displayName: name, abbr, nickname: name.split(' ').slice(-1)[0] });
const row = (id, full, team, pts) => ({ player: { id, name: { full }, photo: null }, team, line: { pts } });
const GSW = T('9', 'Golden State Warriors', 'GS'), SAS = T('24', 'San Antonio Spurs', 'SA'), LAL = T('13', 'Los Angeles Lakers', 'LAL');
const pool = { league: 'nba', rows: [row('1', 'Stephon Castle', SAS, 17.6), row('2', 'Stephen Curry', GSW, 27.1), row('3', 'Victor Wembanyama', SAS, 31), row('4', 'Luka Doncic', LAL, 36.3), row('5', 'Seth Curry', GSW, 5), row('6', 'LeBron James', LAL, 22)] };
const names = (r) => r.items.map((e) => e.name);
const J = (a, b) => eq(JSON.stringify(a), JSON.stringify(b));

test('searchindex: a nickname comes first, then prefix matches ("steph")', () => {
  const ix = buildIndex({ pools: [pool] });
  const r = localSearch(ix, 'steph');
  J(names(r).slice(0, 2), ['Stephen Curry', 'Stephon Castle']);
  eq(r.expanded, 'Stephen Curry');
});
test('searchindex: what the user follows comes before everything else', () => {
  const ix = buildIndex({ pools: [pool], players: [{ lk: 'nba', id: '1', name: 'Stephon Castle' }] });
  J(names(localSearch(ix, 'steph'))[0], 'Stephon Castle');
  const tx = buildIndex({ pools: [pool], followedTeams: new Set(['nba:13']) });
  J(names(localSearch(tx, 'l'))[0], 'Los Angeles Lakers');
});
test('searchindex: first or last name prefix beats a match inside a word; every typed word must match', () => {
  const ix = buildIndex({ pools: [pool] });
  J(names(localSearch(ix, 'cur')), ['Stephen Curry', 'Seth Curry']);
  J(names(localSearch(ix, 'seth cur')), ['Seth Curry']);
  J(names(localSearch(ix, 'who plays tonight')), []);
  J(names(localSearch(ix, 'spurs'))[0], 'San Antonio Spurs');
  eq(norm('Dončić'), 'doncic');
});
test('searchindex: a near miss offers the name ("wembanyma")', () => {
  const ix = buildIndex({ pools: [pool] });
  const r = localSearch(ix, 'wembanyma');
  eq(r.items.length, 0); eq(r.near[0].name, 'Victor Wembanyama');
  eq(localSearch(ix, 'zzzzzz').near.length, 0);
});
test('searchindex: the sides of a comparison', () => {
  J(compareSplit('Tyrese Maxey vs Jaylen Brown'), [1, 1]);
  J(compareSplit('Maxey and Embiid vs Brown and Tatum'), [2, 2]);
  J(compareSplit('Maxey versus Brown'), [1, 1]); J(compareSplit('Maxey or Brown'), [1, 1]);
  J(compareSplit('Luka Doncic'), null);
});
test('quick card: About is an even grid, four when the feed has four', async () => {
  await window.RV.useFixtures(true);
  for (const [lk, id] of [['nba', '3945274'], ['ncaaw', '5315599'], ['nba', '4278104']]) {
    const c = quickCard(player(await window.RV.player(lk, id)));
    ok(c.about.length % 2 === 0 || c.about.length === 1, lk + ' ' + id + ': ' + c.about.length + ' facts');
    ok(c.about.every((a) => a.label && a.text), 'only facts the feed has');
  }
  const luka = quickCard(player(await window.RV.player('nba', '3945274')));
  eq(luka.about.length, 4);
});

run();
