/* Round 5, stream K: the bottom bar shrinks while the page scrolls down and comes back on the way up (Sofascore).
   Sets html[data-bar="s"]; ui/frame.css draws the two states (transform and opacity only, none with reduced motion).
   Listens to the page's own scroll and to Watch's clip pager; scrolls inside sheets and sideways rows are ignored.
   24 px of travel in one direction change it (round 10).
   Only the person's own scrolling moves it (a scroll soon after a wheel, touch, drag or key). A new page, a tab change,
   or reaching the top restores the full bar. */
const STEP = 24;     // px of travel in one direction before the bar changes (round 10: 8 made it pulse while reading)
const TOP = 24;      // within this of the top the bar is always full
const QUIET = 500;   // ms after a page change in which the page's own scrolls (a kept place, Following's jump to today) move nothing
const last = new WeakMap();
const run = new WeakMap();   // per scroller: {dir, travel} since the last change of direction
let quietUntil = 0;
const INPUT = 1000;  // ms: a scroll counts as the person's own only this soon after a wheel, touch, drag or key
let lastInput = -1e9;
const input = () => { lastInput = performance.now(); };

function yOf(t) {
  if (t === document || t === document.documentElement || t === document.scrollingElement) return { key: document, y: window.scrollY };
  if (t instanceof Element && t.classList.contains('wp')) return { key: t, y: t.scrollTop };
  return null;
}

function set(small) {
  const r = document.documentElement;
  if (small) { if (r.dataset.bar !== 's') r.dataset.bar = 's'; } else if (r.dataset.bar) delete r.dataset.bar;
}

function onScroll(e) {
  const o = yOf(e.target);
  if (!o) return;
  /* the page's own scrolls (a kept place restored, a jump to today, content loading above) never change the bar */
  if (performance.now() < quietUntil || performance.now() - lastInput > INPUT) { last.set(o.key, o.y); return; }
  const was = last.has(o.key) ? last.get(o.key) : 0;
  last.set(o.key, o.y);
  if (o.y <= TOP) { set(false); run.delete(o.key); return; }
  const dy = o.y - was; if (!dy) return;
  /* the travel counts again from zero on every change of direction, so a finger that reverses for a moment flips nothing */
  const d = dy > 0 ? 1 : -1; const r = run.get(o.key) || { dir: 0, travel: 0 };
  if (r.dir !== d) { r.dir = d; r.travel = 0; }
  r.travel += Math.abs(dy); run.set(o.key, r);
  if (r.travel >= STEP) set(d > 0);
}

/** holdBar(): the page is about to scroll itself (Following's jump to today): that scroll leaves the bar as it is. */
export function holdBar(ms = 300) { quietUntil = Math.max(quietUntil, performance.now() + ms); }

export function installBarShrink() {
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  for (const t of ['wheel', 'touchmove', 'keydown', 'pointerdown']) window.addEventListener(t, input, { capture: true, passive: true });
  /* a page change restores the full bar; the place a page comes back to (its kept scroll) is the new starting point */
  document.addEventListener('rivl:route', () => { set(false); last.set(document, window.scrollY); quietUntil = performance.now() + QUIET; });
}
