/* Swipe down to close a bottom sheet (round 5, stream C: the hook the player quick card uses until the shared sheet
   behaviour lands in ui/overlay.js). The sheet follows the finger (a paused transform animation); letting go past a third of its
   height, or with a quick flick, closes it; otherwise it springs back. A drag starts only when the sheet's own scroller
   is at the top, so a long card still scrolls. Reduced motion: no spring, the same result.

     swipeDown(host, onClose, {sheet, scroller})   host: the overlay host; sheet: the element that moves (default
                                                   .ov-sheet); scroller: the element that scrolls inside (default .qc)
   Returns a function that removes the listeners. A host that already has the shared behaviour (data-drag) is left alone. */
const CLOSE_PART = 0.33;      // of the sheet's height
const FLICK = 0.5;            // px per ms
const SLOP = 8;               // px before a touch counts as a drag
const TRACK = 1000;           // the track animation's length (its time stands for distance)
const OUT_MS = 260, BACK_MS = 420;   // how long a full-height leave and a full-height spring back would take

export function swipeDown(host, onClose, { sheet = '.ov-sheet', scroller = '.qc' } = {}) {
  if (!host || host.dataset.drag) return () => {};
  host.dataset.drag = 'c';
  let y0 = 0, x0 = 0, t0 = 0, dy = 0, on = false, el = null, anim = null, h = 1;
  const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = (e) => {
    const t = e.touches ? e.touches[0] : e; el = host.querySelector(sheet); on = false; dy = 0;
    if (!el || (e.touches && e.touches.length > 1)) { el = null; return; }
    const sc = host.querySelector(scroller);
    if (sc && sc.scrollTop > 0 && !e.target.closest('.qc-grab, .sheet-grab')) { el = null; return; }
    y0 = t.clientY; x0 = t.clientX; t0 = e.timeStamp;
  };
  const move = (e) => {
    if (!el) return;
    const t = e.touches ? e.touches[0] : e; const d = t.clientY - y0;
    if (!on) {
      if (d < SLOP || Math.abs(t.clientX - x0) > d) { if (d < -SLOP || Math.abs(t.clientX - x0) > SLOP) el = null; return; }
      on = true; h = Math.max(1, el.offsetHeight);
      /* a paused animation is the finger's track: its time is the distance (transform only, no style writes) */
      anim = el.animate ? el.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }], { duration: TRACK, fill: 'both' }) : null;
      if (anim) anim.pause();
    }
    dy = Math.max(0, d);
    if (e.cancelable) e.preventDefault();
    if (anim) anim.currentTime = Math.min(TRACK, (dy / h) * TRACK);
  };
  const end = (e) => {
    if (!el) return;
    el = null;
    if (!on) return;
    on = false;
    const a = anim; anim = null;
    const fast = dy / Math.max(1, e.timeStamp - t0) > FLICK && dy > SLOP * 3;
    if (dy > h * CLOSE_PART || fast) {
      host.classList.add('is-swiped');
      if (!a || reduce()) { if (a) a.cancel(); onClose(); return; }
      a.playbackRate = TRACK / OUT_MS; a.play(); a.onfinish = () => onClose();   // the sheet leaves from where the finger let go
      return;
    }
    if (!a) return;
    if (reduce()) { a.cancel(); return; }
    a.playbackRate = -TRACK / BACK_MS; a.play(); a.onfinish = () => a.cancel();
  };
  host.addEventListener('touchstart', start, { passive: true });
  host.addEventListener('touchmove', move, { passive: false });
  host.addEventListener('touchend', end);
  host.addEventListener('touchcancel', end);
  return () => { host.removeEventListener('touchstart', start); host.removeEventListener('touchmove', move); host.removeEventListener('touchend', end); host.removeEventListener('touchcancel', end); };
}
