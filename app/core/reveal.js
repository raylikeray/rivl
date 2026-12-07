/* Round 10 (quality finding 6): one rule for the top of every tab root (Games, Leagues, Following, For you), Sofascore's.
   The header carries data-reveal and is sticky at the top (ui/headers.css). Inside it:
     .rv-pin   the search row: never moves
     .rv-move  everything under it: [data-slide] pieces (Games' league strip and GAMES / LEAGUES switch, Following's league
               pills) followed by the row that stays (Live and the day, a tab row)
   On a scroll down the .rv-move part slides up with the finger (transform only), by at most the height of its [data-slide]
   pieces, so the row under them ends up right under the search row and stays there; a clear scroll up slides it back
   with the finger. 24 px of travel in one direction come before anything moves, and the count starts again on every
   change of direction, so a finger that reverses for a moment flips nothing. When the scroll stops half way the part
   finishes the way the finger was going (180 ms; none with reduced motion). At the top it is always all there.
   Only the person's own scrolling moves it (a scroll soon after a wheel, touch, drag or key); the page's own jumps
   (Following's Today pill) call holdReveal() first. */
const STEP = 24;      // px of travel in one direction before the header follows the finger
const INPUT = 1000;   // ms: a scroll counts as the person's own only this soon after their input
const IDLE = 140;     // ms without a scroll (and no finger down) before a half-way header finishes its move
let lastInput = -1e9, quietUntil = 0, lastY = 0, dir = 0, travel = 0, off = 0, touching = false, idleT = 0, installed = false;
let cur = null;   // the header the offset belongs to

const head = () => document.querySelector('main > section:not([hidden]) [data-reveal]');
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };

/* how far the moving part may go: the height of its sliding pieces (measured each time: a strip can wrap or load late) */
function capOf(el) { let h = 0; el.querySelectorAll('.rv-move [data-slide]').forEach((s) => { h += s.offsetHeight; }); return h; }

function put(el, v, snap) {
  const mv = el.querySelector('.rv-move'); if (!mv) return;
  off = v;
  mv.classList.toggle('is-snap', !!snap && !reduced());
  mv.style.transform = v ? `translateY(${-Math.round(v)}px)` : ''; // lint-allow style: the scroll distance under the finger, not a design value
  el.classList.toggle('is-slid', v > 0);
  el.dataset.rvOff = String(Math.round(v));
}

function settle() {
  idleT = 0;
  const el = head(); if (!el || el !== cur || touching) return;
  const cap = Math.min(capOf(el), window.scrollY);
  if (off > 0 && off < cap) put(el, dir > 0 ? cap : 0, true);
}

function onScroll() {
  const el = head();
  const y = window.scrollY;
  if (!el) { lastY = y; return; }
  if (el !== cur) { cur = el; off = Number(el.dataset.rvOff) || 0; dir = 0; travel = 0; }
  const cap = Math.min(capOf(el), Math.max(0, y));
  const dy = y - lastY; lastY = y;
  const now = performance.now();
  if (now < quietUntil || now - lastInput > INPUT) { if (off > cap) put(el, cap); return; }
  if (!dy) return;
  const d = dy > 0 ? 1 : -1;
  if (d !== dir) { dir = d; travel = 0; }
  travel += Math.abs(dy);
  let v = off;
  if (travel > STEP) v = off + Math.sign(dy) * Math.min(Math.abs(dy), travel - STEP);
  v = Math.max(0, Math.min(cap, v));
  if (v !== off) put(el, v);
  if (idleT) clearTimeout(idleT);
  idleT = setTimeout(settle, IDLE);
}

/** holdReveal(ms): the page is about to scroll itself; the header stays as it is. */
export function holdReveal(ms = 1000) { quietUntil = Math.max(quietUntil, performance.now() + ms); }

/** For tests: where the header is (px slid up). */
export const revealOffset = () => off;

export function installReveal() {
  if (installed) return; installed = true;
  window.addEventListener('scroll', onScroll, { passive: true });
  const input = () => { lastInput = performance.now(); };
  for (const t of ['wheel', 'touchmove', 'keydown', 'pointerdown']) window.addEventListener(t, input, { capture: true, passive: true });
  window.addEventListener('touchstart', () => { touching = true; }, { capture: true, passive: true });
  const up = () => { touching = false; if (!idleT) idleT = setTimeout(settle, IDLE); };
  window.addEventListener('touchend', up, { capture: true, passive: true });
  window.addEventListener('touchcancel', up, { capture: true, passive: true });
  /* a new page or tab: its header starts whole */
  document.addEventListener('rivl:route', () => { document.querySelectorAll('[data-reveal]').forEach((e) => { cur = e; put(e, 0); }); cur = null; off = 0; dir = 0; travel = 0; lastY = window.scrollY; });
}
