/* Swipe between in-page tabs (round 4, item B4). One shared helper: the shared tabs component (ui/components/chrome.js
   tabRow) marks its row with data-swipe and calls installSwipe() once; a sideways swipe anywhere on the page then picks
   the next or the previous tab of that row (player, team, game, Stats, News sections). The bottom tabs are not a tab row
   and stay tap only; the Games day row opts out (Games moves by day with its own swipe).

   What a swipe is: one finger, mostly sideways (at least MIN px across, no more than SLOPE times that up or down), done
   inside MAX_MS, with the page not scrolled up or down meanwhile. Listeners are passive and never cancel anything, so
   up and down scrolling is the browser's own.

   What is left alone:
     - a touch that starts on something that scrolls sideways (tables, carousels, pill rows, the tab row itself): that
       element scrolls. Only when it is already at its end on that side, with nowhere left to scroll, does the swipe
       pass to the tabs (a box score at its left edge, swiped right, goes back a tab)
     - a touch that starts on [data-noswipe], the shot chart, a slider or a text field
     - a touch that starts at the left or right screen edge (the phone's own Back and Forward swipes)
     - anything while a sheet or a full-screen layer is open, and the Watch pager
   The pure parts (swipeDir, stepIndex, scrollerKeeps) are exported for tests. */

export const MIN = 56;        // px across
export const SLOPE = 0.6;     // up-down travel allowed, as a share of the sideways travel
export const MAX_MS = 700;
export const EDGE = 24;       // px from a screen edge: the phone's own gesture
const LEAVE = '[data-noswipe], .shc, .ov, .ly, .wp, .wp-wrap, input, textarea, select, [contenteditable], [role="slider"]';

/** swipeDir({dx, dy, ms}) -> 1 (finger moved left: the next tab), -1 (the previous tab) or 0 (not a swipe). */
export function swipeDir({ dx, dy, ms }) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (!(ax >= MIN) || ay > ax * SLOPE || ms > MAX_MS) return 0;
  return dx < 0 ? 1 : -1;
}
/** stepIndex(count, selected, dir) -> the tab to go to, or -1 at either end (no wrap). */
export function stepIndex(count, selected, dir) {
  const i = selected + dir;
  return selected < 0 || i < 0 || i >= count ? -1 : i;
}

/** sidewaysScrollers(el, stop): el and everything between it and stop that scrolls sideways and has somewhere to
    scroll: [{el, left (scrollLeft now), max}]. */
export function sidewaysScrollers(el, stop) {
  const out = [];
  for (let n = el; n && n !== stop && n.nodeType === 1; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1) {
      const o = getComputedStyle(n).overflowX;
      if (o === 'auto' || o === 'scroll') out.push({ el: n, left: n.scrollLeft, max: n.scrollWidth - n.clientWidth });
    }
  }
  return out;
}
/** scrollerKeeps({left, max, now}, dir): true when the scroller the touch started on takes the swipe: it moved, or it
    had room to move that way (dir 1: finger left, content scrolls on; dir -1: back). */
export function scrollerKeeps({ left, max, now }, dir) {
  if (Math.abs(now - left) > 1) return true;
  return dir === 1 ? left < max - 1 : left > 1;
}

const visible = (el) => !!(el && el.getClientRects().length && !el.closest('[hidden]'));
/* the tab row a swipe at height y belongs to: the last marked row at or above the touch, else the first on the page */
function rowFor(y) {
  const rows = [...document.querySelectorAll('main > section:not([hidden]) [data-swipe]')].filter(visible);
  if (!rows.length) return null;
  const above = rows.filter((r) => r.getBoundingClientRect().top <= y);
  return above.length ? above[above.length - 1] : rows[0];
}
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };

/* what follows the tab row slides in from the side the finger came from */
function slideIn(row, dir) {
  if (reduced()) return;
  let el = row; const stop = row.closest('main > section');
  while (el && el !== stop && !el.nextElementSibling) el = el.parentElement;
  if (!el || el === stop) return;
  const cs = getComputedStyle(document.documentElement);
  const shift = cs.getPropertyValue('--swipe-shift').trim() || '0%'; const ms = parseFloat(cs.getPropertyValue('--d-swipe')) || 0;
  for (let n = el.nextElementSibling; n; n = n.nextElementSibling) {
    if (!n.animate) continue;
    n.animate([{ transform: `translateX(calc(${shift} * ${dir}))`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: ms, easing: 'ease-out' });
  }
}

/** go(row, dir): pick the next (1) or previous (-1) tab of a tab row, as a tap on it would. Returns true when it moved. */
export function go(row, dir) {
  const tabs = [...row.querySelectorAll('[role="tab"]')];
  const to = stepIndex(tabs.length, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'), dir);
  if (to < 0) return false;
  tabs[to].click();
  requestAnimationFrame(() => {
    const r = document.contains(row) ? row : null; const on = r && r.querySelector('[role="tab"][aria-selected="true"]');
    if (on) r.scrollTo({ left: on.offsetLeft - (r.clientWidth - on.offsetWidth) / 2, behavior: 'instant' });
    if (r) slideIn(r, dir);
  });
  return true;
}

let touch = null;
function onStart(e) {
  touch = null;
  if (e.touches.length !== 1) return;
  const t = e.touches[0]; const el = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
  if (!el || !el.closest('main > section:not([hidden])') || el.closest(LEAVE)) return;
  if (t.clientX < EDGE || t.clientX > innerWidth - EDGE) return;
  touch = { x: t.clientX, y: t.clientY, at: e.timeStamp, sy: scrollY, scrollers: sidewaysScrollers(el, el.closest('main > section')) };
}
function onMove(e) {
  if (!touch) return;
  if (e.touches.length !== 1) { touch = null; return; }
  const t = e.touches[0]; const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
  /* a drag that sets off up or down is a scroll: let go of it for good */
  if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) touch = null;
}
function onEnd(e) {
  const s = touch; touch = null;
  if (!s || !e.changedTouches.length) return;
  const t = e.changedTouches[0];
  if (Math.abs(scrollY - s.sy) > 8) return;
  const dir = swipeDir({ dx: t.clientX - s.x, dy: t.clientY - s.y, ms: e.timeStamp - s.at });
  if (!dir || s.scrollers.some((x) => scrollerKeeps({ left: x.left, max: x.max, now: x.el.scrollLeft }, dir))) return;
  const row = rowFor(s.y);
  if (row) go(row, dir);
}

let installed = false;
/** installSwipe(): listen once, on the document. Safe to call again. */
export function installSwipe() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const o = { passive: true };
  document.addEventListener('touchstart', onStart, o);
  document.addEventListener('touchmove', onMove, o);
  document.addEventListener('touchend', onEnd, o);
  document.addEventListener('touchcancel', () => { touch = null; }, o);
}
