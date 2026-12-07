/* Round 10 (quality finding 5): the entity header (ui/components/headers.js entityHead) pins as one compact bar.
   The header is sticky with a negative top: it scrolls until only its last (bar + tab row) pixels are left on screen and
   stays there; its bar row is sticky inside it, so Back, the name and the star stay at the top and the tab row sits right
   under them, on every team, player, league, bracket and recruit page. No layout change while scrolling: the browser
   does the pinning. This measures the header (its height changes with a long name, a strip that loads late, a new
   section), writes its sticky top, and sets two states for the CSS:
     .is-stuck  the page has scrolled under the bar: the bar takes a solid paint
     .is-mini   the big name has gone under the bar: the bar shows the small name (and logo) */
let installed = false, queued = false;
const heads = () => document.querySelectorAll('[data-child]:not([hidden]) [data-eh]');
const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => soon()) : null;
const seen = new WeakSet();

function measure(h) {
  const bar = h.querySelector(':scope > .eh-bar'); if (!bar) return;
  const tabs = h.querySelector(':scope > .sh-tabs');
  const top = bar.offsetHeight + (tabs ? tabs.offsetHeight : 0) - h.offsetHeight;
  if (h.dataset.ehTop !== String(top)) { h.dataset.ehTop = String(top); h.style.top = top + 'px'; } // lint-allow style: the header's own measured height, not a design value
  // what stays pinned (bar + tab row), for a sticky row in the page body to sit right under it (Team Games' List/Calendar)
  const pin = h.offsetHeight + top, page = h.closest('[data-child]');
  if (page && page.dataset.ehPin !== String(pin)) { page.dataset.ehPin = String(pin); page.style.setProperty('--eh-pin', pin + 'px'); } // lint-allow style: measured on screen, not a design value
  if (ro && !seen.has(h)) { seen.add(h); ro.observe(h); }
}

function check() {
  queued = false;
  heads().forEach((h) => {
    measure(h);
    const bar = h.querySelector(':scope > .eh-bar'), name = h.querySelector('.sh-name, [data-eh-title]');
    const r = h.getBoundingClientRect();
    h.classList.toggle('is-stuck', r.top < -1);
    const b = bar.getBoundingClientRect().bottom;
    h.classList.toggle('is-mini', !!name && name.getBoundingClientRect().bottom <= b + 1);
  });
}
function soon() { if (queued) return; queued = true; requestAnimationFrame(check); }

/** For tests and screens: measure now. */
export const syncEntityHead = check;

export function installEntityHead() {
  if (installed) return; installed = true;
  window.addEventListener('scroll', soon, { passive: true });
  window.addEventListener('resize', soon, { passive: true });
  document.addEventListener('rivl:route', () => requestAnimationFrame(check));
  if (typeof MutationObserver !== 'undefined') {
    const start = () => { const c = document.querySelector('[data-child]'); if (c) new MutationObserver(soon).observe(c, { childList: true, subtree: true }); else setTimeout(start, 50); };
    start();
  }
}
