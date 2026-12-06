import { test, eq, ok, run } from './harness.js';
import { swipeDir, stepIndex, scrollerKeeps, sidewaysScrollers, go, MIN, MAX_MS } from '../core/swipe.js';

test('swipeDir: mostly sideways, far enough, quick enough', () => {
  eq(swipeDir({ dx: -120, dy: 10, ms: 200 }), 1, 'finger left: next'); eq(swipeDir({ dx: 120, dy: -10, ms: 200 }), -1, 'finger right: previous');
  eq(swipeDir({ dx: -(MIN - 1), dy: 0, ms: 100 }), 0, 'too short'); eq(swipeDir({ dx: -MIN, dy: 0, ms: 100 }), 1);
  eq(swipeDir({ dx: -100, dy: 80, ms: 200 }), 0, 'too steep'); eq(swipeDir({ dx: 20, dy: 300, ms: 200 }), 0, 'a scroll');
  eq(swipeDir({ dx: -200, dy: 0, ms: MAX_MS + 1 }), 0, 'too slow'); eq(swipeDir({ dx: NaN, dy: 0, ms: 1 }), 0);
});

test('stepIndex: no wrap at either end', () => {
  eq(stepIndex(4, 0, 1), 1); eq(stepIndex(4, 3, 1), -1); eq(stepIndex(4, 0, -1), -1); eq(stepIndex(4, 2, -1), 1); eq(stepIndex(4, -1, 1), -1); eq(stepIndex(0, 0, 1), -1);
});

test('scrollerKeeps: a scroller with room takes the swipe; at its end it passes it on', () => {
  ok(scrollerKeeps({ left: 0, max: 300, now: 0 }, 1), 'room to scroll on'); ok(!scrollerKeeps({ left: 0, max: 300, now: 0 }, -1), 'at the left edge, swiped right');
  ok(!scrollerKeeps({ left: 300, max: 300, now: 300 }, 1), 'at the right edge, swiped left'); ok(scrollerKeeps({ left: 300, max: 300, now: 300 }, -1));
  ok(scrollerKeeps({ left: 0, max: 300, now: 40 }, -1), 'it moved: it keeps the swipe');
});

test('sidewaysScrollers and go() on a tab row', (c) => {
  document.body.append(c);
  const row = document.createElement('div'); row.setAttribute('role', 'tablist'); let picked = null;
  ['a', 'b', 'c'].forEach((k, i) => { const b = document.createElement('button'); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === 0 ? 'true' : 'false'); b.textContent = k; b.addEventListener('click', () => { picked = k; }); row.append(b); });
  c.append(row);
  eq(go(row, -1), false, 'first tab: nowhere to go back to'); eq(picked, null);
  eq(go(row, 1), true); eq(picked, 'b');
  const sc = document.createElement('div'); sc.className = 'tbl-s'; const wide = document.createElement('div'); const cell = document.createElement('span'); wide.append(cell); sc.append(wide); c.append(sc);
  eq(sidewaysScrollers(cell, c).length, 0, 'nothing overflows');
});

run();
