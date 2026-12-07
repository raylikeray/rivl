/* Round 10 (quality finding 6), round 11 (Ray's video, Dec 7): one rule for the top of every tab root (Games, Leagues,
   Following, For you), Sofascore's. The header carries data-reveal and is sticky at the top (ui/headers.css). Inside it:
     .rv-pin   the search row: never moves
     .rv-move  everything under it: [data-slide] pieces (Games' league strip, Following's league pills, any number of
               them) followed by the row that stays (Live and the day, a tab row)
   The .rv-move part is ONE piece tied to the finger: every scroll moves it by exactly the scroll's own distance (up on a
   scroll down, down on a scroll up), clamped between 0 and the height of its [data-slide] pieces, so the strip and the
   row under it travel together, never in steps, and never faster than the page. At the top it is always all there (the
   offset never passes the page's own scroll). Only when the finger has lifted and the scroll has stopped does a part
   left half way finish to the nearer end (180 ms, the one easing; none with reduced motion).
   Only the person's own scrolling moves it: a scroll soon after a wheel, touch, drag or key, or one that carries on a
   scroll of theirs without a pause (the glide after a flick). The page's own jumps (Following's Today pill) call
   holdReveal() first. */
const INPUT = 1000;   // ms: a scroll counts as the person's own this soon after their input
const CHAIN = 160;    // ms: a scroll this soon after one of theirs is still theirs (a flick's glide)
const IDLE = 140;     // ms without a scroll (and no finger down) before a half-way header finishes its move
let lastInput = -1e9, lastOwn = -1e9, quietUntil = 0, lastY = 0, off = 0, touching = false, idleT = 0, installed = false;
let cur = null;   // the header the offset belongs to

const head = () => document.querySelector('main > section:not([hidden]) [data-reveal]');
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };

/* how far the moving part may go: the height of its sliding pieces (measured each time: a strip can wrap or load late) */
function capOf(el) { let h = 0; el.querySelectorAll('.rv-move [data-slide]').forEach((s) => { h += s.offsetHeight; }); return h; }

/** clampOff(off, dy, cap, y) -> the new offset: moved by the scroll's own distance, never under 0, never past the
    sliding pieces' height, never past the page's own scroll (so at the top it is all there). Pure, for tests. */
export function clampOff(o, dy, cap, y) { return Math.max(0, Math.min(cap, Math.max(0, y), o + dy)); }
/** snapTo(off, cap) -> where a part left half way finishes: the nearer end (a tie closes). */
export const snapTo = (o, cap) => (o <= 0 || o >= cap ? o : o * 2 >= cap ? cap : 0);

function put(el, v, snap) {
  const mv = el.querySelector('.rv-move'); if (!mv) return;
  off = v;
  mv.classList.toggle('is-snap', !!snap && !reduced());
  mv.style.transform = v ? `translateY(${-v}px)` : ''; // lint-allow style: the scroll distance under the finger, not a design value
  el.classList.toggle('is-slid', v > 0);
  el.dataset.rvOff = String(Math.round(v));
}

/* where the part is on screen now (a finishing move may be under way): what a new scroll starts from */
function shown(el) {
  const mv = el.querySelector('.rv-move');
  if (!mv || !mv.classList.contains('is-snap')) return off;
  const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(mv).transform || '');
  return m ? Math.max(0, -Number(m[1].split(',')[5]) || 0) : off;
}

function settle() {
  idleT = 0;
  const el = head(); if (!el || el !== cur || touching) return;
  const cap = Math.min(capOf(el), Math.max(0, window.scrollY));
  const to = snapTo(Math.min(off, cap), cap);
  if (to !== off) put(el, to, true);
}

function onScroll() {
  const el = head();
  const y = window.scrollY;
  if (!el) { lastY = y; return; }
  if (el !== cur) { cur = el; off = Number(el.dataset.rvOff) || 0; }
  const cap = Math.min(capOf(el), Math.max(0, y));
  const dy = y - lastY; lastY = y;
  const now = performance.now();
  const own = now >= quietUntil && (now - lastInput <= INPUT || now - lastOwn <= CHAIN);
  if (!own) { if (off > cap) put(el, cap); return; }
  lastOwn = now;
  if (!dy) return;
  const v = clampOff(shown(el), dy, capOf(el), y);
  if (v !== off || el.querySelector('.rv-move.is-snap')) put(el, v);
  if (idleT) clearTimeout(idleT);
  idleT = setTimeout(settle, IDLE);
}

/** holdReveal(ms): the page is about to scroll itself; the header stays as it is. */
export function holdReveal(ms = 1000) { quietUntil = Math.max(quietUntil, performance.now() + ms); lastOwn = -1e9; }

/** For tests: where the header is (px slid up). */
export const revealOffset = () => off;

export function installReveal() {
  if (installed) return; installed = true;
  window.addEventListener('scroll', onScroll, { passive: true });
  const input = () => { lastInput = performance.now(); };
  for (const t of ['wheel', 'touchmove', 'keydown', 'pointerdown']) window.addEventListener(t, input, { capture: true, passive: true });
  window.addEventListener('touchstart', () => { touching = true; if (idleT) { clearTimeout(idleT); idleT = 0; } }, { capture: true, passive: true });
  const up = () => { touching = false; if (idleT) clearTimeout(idleT); idleT = setTimeout(settle, IDLE); };
  window.addEventListener('touchend', up, { capture: true, passive: true });
  window.addEventListener('touchcancel', up, { capture: true, passive: true });
  /* a new page or tab: its header starts whole */
  document.addEventListener('rivl:route', () => { document.querySelectorAll('[data-reveal]').forEach((e) => { cur = e; put(e, 0); }); cur = null; off = 0; lastY = window.scrollY; });
}
