/* The only caller of document.startViewTransition.

   swap(type, update): run update() (synchronous, draws from cache, seed or skeleton; never awaits the network) inside a
   same-document view transition when the browser supports it and it makes sense, else just run it.
   type: 'push' | 'pop' | 'tab' | 'swap' | 'none'. The type is put on <html data-nav="..."> for the CSS to pick the motion.

   Rules (engineering plan 3.1): skipped when the page is hidden, when reduced motion is asked for, when the API is
   missing, or when the browser already animated the navigation (a swipe Back). A new swap skips the running one first.
   Every promise is caught here, once. It never throws: an error inside update() is reported with console.error (so
   tests see it) and the swap still resolves. */

let running = null;
let seq = 0;

const reduced = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
};

function safe(update) {
  try { update(); } catch (e) { console.error('[rivl] screen update failed:', e); }
}

export function canAnimate() {
  return typeof document.startViewTransition === 'function' && document.visibilityState === 'visible' && !reduced();
}

/** Skip whatever transition is running (its update still runs). */
export function skip() {
  const t = running;
  running = null;
  if (t) { try { t.skipTransition(); } catch (e) { /* already done */ } }
}

/* Round 5: how each kind of navigation moves (copied from FotMob, measured in Ray's recording):
     push   the new page slides in from the right over the list, which shifts a little left and dims (--d-nav, decelerating)
     pop    the page slides back out to the right and the list comes back from the left
     tab    bottom tabs: no slide. The new tab is drawn in the same task as the tap and fades up quickly (--d-tab)
     swap   a section of the same page: drawn at once, no motion here (core/swipe.js moves the panes)
   Push and pop use a view transition, so both pages are pictures moved by the compositor (transform and opacity only,
   smooth while the main thread is busy shaping data). Tabs and swaps skip it: its capture costs a frame before anything
   new shows. With reduced motion everything is drawn at once. */
let tabTimer = 0;
function fadeTab(root, my) {
  root.dataset.nav = 'tab';
  clearTimeout(tabTimer);
  return new Promise((res) => {
    const done = () => { clearTimeout(tabTimer); if (my === seq) delete root.dataset.nav; res(); };
    const sec = document.querySelector('main > section:not([hidden])');
    if (sec) sec.addEventListener('animationend', (e) => { if (e.target === sec) done(); }, { once: true });
    tabTimer = setTimeout(done, 260);
  });
}

export function swap(type, update, opts) {
  const my = ++seq;
  skip();
  const root = document.documentElement;
  if (root.dataset.nav) delete root.dataset.nav;
  const uaAnimated = !!(opts && opts.uaAnimated);
  if (type === 'none' || type === 'swap' || uaAnimated || !canAnimate()) {
    safe(update);
    return Promise.resolve();
  }
  if (type === 'tab') {
    safe(update);
    return fadeTab(root, my);
  }
  root.dataset.nav = type;
  let t;
  try {
    t = document.startViewTransition(() => safe(update));
  } catch (e) {
    delete root.dataset.nav;
    safe(update);
    return Promise.resolve();
  }
  running = t;
  const quiet = (p) => (p && typeof p.catch === 'function' ? p.catch(() => {}) : Promise.resolve());
  quiet(t.ready); quiet(t.updateCallbackDone);
  return quiet(t.finished).then(() => {
    if (running === t) running = null;
    if (my === seq) delete root.dataset.nav;
  });
}

/* A hidden page must never be mid-transition (Chrome aborts it with "invalid state"). */
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') skip(); });
