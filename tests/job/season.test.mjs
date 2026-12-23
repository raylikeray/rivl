// The season rules the data jobs share (no network).
//   node --test tests/job/season.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collegeSeason, proSeasons, refuse, partNames, finalOf } from '../../scripts/season.mjs';

const at = d => new Date(d + 'T12:00:00Z'); const list = (year, n) => ({ year, players: Array(n).fill({}) });

test('New Year does not change the college season', () => {
  assert.equal(collegeSeason(at('2026-12-31')), 2027);
  assert.equal(collegeSeason(at('2027-01-01')), 2027);
  assert.equal(collegeSeason(at('2027-04-05')), 2027);
  assert.equal(collegeSeason(at('2027-07-01')), 2028);
});
test('in January the WNBA can still fall back to the season just played', () => {
  assert.deepEqual(proSeasons('wnba', at('2027-01-01')), [2028, 2027, 2026]);
  assert.deepEqual(proSeasons('nba', at('2027-01-01')), [2028, 2027]);
});
test('an empty, collapsed or older list never replaces a good one', () => {
  assert.match(refuse(list(2027, 900), list(2027, 0)), /empty/);
  assert.match(refuse(list(2027, 900), undefined), /empty/);
  assert.match(refuse(list(2027, 900), list(2027, 40)), /shrank/);
  assert.match(refuse(list(2027, 900), list(2026, 900)), /went back/);
});
test('normal changes go through', () => {
  assert.equal(refuse(list(2027, 900), list(2027, 870)), null);
  assert.equal(refuse(list(2026, 900), list(2027, 160)), null, 'the first week of a new season is thin');
  assert.equal(refuse(undefined, list(2027, 10)), null);
});
test('a page part is found by name in both class orders, and not by a longer name', () => {
  assert.deepEqual(partNames('styles_game__a1B2c'), ['game']);
  assert.deepEqual(partNames('styles-module__O2a6eG__score styles-module__O2a6eG__scoreLost'), ['score', 'scoreLost']);
  assert.deepEqual(partNames('styles-module__O2a6eG__gameLink'), ['gameLink']);
  assert.deepEqual(partNames('flex wide'), []);
});
test('a finished game gives its score, one that is coming up or being played does not', () => {
  assert.deepEqual(finalOf('Mist 72, Hive 56, final. Box score'), [72, 56]);
  assert.deepEqual(finalOf('Lunar Owls 80, Phantom 74, final'), [80, 74]);
  assert.equal(finalOf('Phantom vs Mist, 6:00 PM CT'), null);
  assert.equal(finalOf('Mist 40, Hive 38, live'), null);
  assert.equal(finalOf(undefined), null);
});
