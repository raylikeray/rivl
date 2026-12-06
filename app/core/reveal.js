/* Round 5, stream X: a header that hides on the way down and comes back on any scroll up (Ray, for Following: today
   sits in the middle of a long list, so the tabs and pills must come back without a trip to the top).
   The header carries data-reveal and is sticky at the top (its screen's CSS); this sets .is-hid on it while the page
   scrolls down past it, and takes it off on any scroll up of STEP px or more, at the top, and on a new page. Only the
   person's own scrolling moves it (a scroll soon after a wheel, touch, drag or key), as core/barshrink.js does; the
   page's own jumps (Following's Today pill) call holdReveal() first. The CSS slides it (transform), none with reduced motion. */
const STEP = 6;       // px of travel before it changes
const INPUT = 1000;   // ms: a scroll counts as the person's own only this soon after their input
let lastInput = -1e9, quietUntil = 0, lastY = 0;
const input = () => { lastInput = performance.now(); };
const head = () => document.querySelector('main > section:not([hidden]) [data-reveal]');

function onScroll() {
  const el = head();
  const y = window.scrollY;
  if (!el) { lastY = y; return; }
  const now = performance.now();
  if (now < quietUntil || now - lastInput > INPUT) { lastY = y; return; }
  if (y <= el.offsetHeight) { el.classList.remove('is-hid'); lastY = y; return; }
  if (y > lastY + STEP) { el.classList.add('is-hid'); lastY = y; } else if (y < lastY - STEP) { el.classList.remove('is-hid'); lastY = y; }
}

/** holdReveal(ms): the page is about to scroll itself; the header stays as it is. */
export function holdReveal(ms = 1000) { quietUntil = Math.max(quietUntil, performance.now() + ms); }

export function installReveal() {
  window.addEventListener('scroll', onScroll, { passive: true });
  for (const t of ['wheel', 'touchmove', 'keydown', 'pointerdown']) window.addEventListener(t, input, { capture: true, passive: true });
  document.addEventListener('rivl:route', () => { document.querySelectorAll('[data-reveal].is-hid').forEach((e) => e.classList.remove('is-hid')); lastY = window.scrollY; });
}
