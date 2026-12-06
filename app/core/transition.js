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

export function swap(type, update, opts) {
  const my = ++seq;
  skip();
  const root = document.documentElement;
  const uaAnimated = !!(opts && opts.uaAnimated);
  if (type === 'none' || uaAnimated || !canAnimate()) {
    safe(update);
    return Promise.resolve();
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
