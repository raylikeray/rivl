import { test, eq, run } from './harness.js';
import { clampOff, snapTo, restTo } from '../core/reveal.js';

test('clampOff: the header moves by the scroll itself, within 0 and its sliding height, never past the page top', () => {
  eq(clampOff(0, 10, 104, 10), 10, 'a 10 px scroll down slides it 10 px');
  eq(clampOff(50, -7, 104, 300), 43, 'a 7 px scroll up brings 7 px back');
  eq(clampOff(100, 30, 104, 400), 104, 'never past its sliding height');
  eq(clampOff(20, -50, 104, 400), 0, 'never under 0');
  eq(clampOff(60, 10, 104, 40), 40, 'never past the page scroll: at the top it is all there');
});
test('snapTo: a part left half way finishes to the nearer end', () => {
  eq(snapTo(30, 104), 0); eq(snapTo(60, 104), 104); eq(snapTo(52, 104), 104, 'a tie closes'); eq(snapTo(0, 104), 0); eq(snapTo(104, 104), 104);
});
test('restTo: the header rests fully open or fully closed, never cut in half (round 11 audit 2 M1)', () => {
  eq(restTo(28, 56, 28, 28), 0, 'a page that can scroll only 28 of 56: open');
  eq(restTo(0, 56, 10, 20), 0, 'a short page stays open');
  eq(restTo(40, 56, 400, 900), 56, 'past half on a long page: closed');
  eq(restTo(20, 56, 400, 900), 0, 'under half: open');
  eq(restTo(40, 56, 40, 900), 0, 'nearer the top than the sliding height: open (closing would pass the scroll)');
  eq(restTo(56, 56, 300, 900), 56, 'closed stays closed');
  eq(restTo(10, 0, 300, 900), 0, 'nothing to slide: open');
});

run();
