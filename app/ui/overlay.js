/* Overlays outside the screens: a bottom sheet (FotMob's Filter) and full-screen layers (the story viewer). Each one
   renders into its own host on <body>, so a screen repaint never touches it. Escape and the backdrop close a sheet.
   Each overlay owns a history entry (core/router.js openLayer): Back closes the overlay and nothing else, closing it in
   the page pops that entry, and a route change closes it. */
import { html, render } from '../core/html.js';
import { openLayer as pushLayer } from '../core/router.js';

/* tear down once, from whichever side closes first: the page (X, Done, Escape) releases the history entry; Back or a
   route change (the router) only tears down */
function tracked(teardown) {
  let gone = false;
  const entry = pushLayer(() => { if (!gone) { gone = true; teardown(); } });
  return {
    close() { if (gone) return; gone = true; teardown(); entry.release(); },
    get closed() { return gone; },
  };
}

/* ---------- round 5: swipe down to dismiss ----------
   dragToClose(host, {sheet, dim, close}): the sheet follows a finger that drags it down and closes when let go far
   enough (a third of its height) or fast enough (a flick down); otherwise it springs back. The drag starts on the grab
   handle or the sheet's header at any time, and anywhere on the sheet when what is under the finger is scrolled to its
   top. Transform and opacity only, through the Web Animations API (one paused animation the finger scrubs, then one that
   eases to the end). With reduced motion the sheet does not follow; the same drag closes it on release.
   Returns a function that stops listening. */
const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };
const HANDLES = '.sheet-grab, .cal-grab, .qc-grab, .sheet-h, .cal-h, .qc-hero, .ss-f, .ov-grab';
export const CLOSE_FAR = 0.33, CLOSE_FLICK = 0.5;
/** dragCloses({dy, height, velocity}) -> true when letting go here closes the sheet (velocity in px per ms, down is positive). */
export const dragCloses = ({ dy, height, velocity }) => dy > 0 && (dy >= height * CLOSE_FAR || (dy >= 24 && velocity >= CLOSE_FLICK));
export function dragToClose(host, { sheet: sheetSel, dim: dimSel, close }) {
  let g = null;
  const scrolledAbove = (el, stop) => { for (let n = el; n && n !== stop.parentElement; n = n.parentElement) { if (n.scrollTop > 0) return true; if (n === stop) break; } return false; };
  const drop = () => { if (!g) return; (g.anims || []).forEach((a) => { try { a.cancel(); } catch (e) { /* gone */ } }); g = null; };
  const start = (e) => {
    if (g && g.closing) return;
    drop();
    if (host.classList.contains('ov--top')) return;   // round 5 J: a sheet from the top (the calendar) closes with its X, a tap outside or Back
    if (e.touches.length !== 1) return;
    const sheet = host.querySelector(sheetSel); const el = e.target && e.target.nodeType === 1 ? e.target : null;
    if (!sheet || !el || !sheet.contains(el)) return;
    const onHandle = !!el.closest(HANDLES);
    if (!onHandle && (scrolledAbove(el, sheet) || el.closest('input, textarea, select, [role="slider"]'))) return;
    const t = e.touches[0];
    g = { sheet, dim: dimSel ? host.querySelector(dimSel) : null, x: t.clientX, y: t.clientY, h: sheet.getBoundingClientRect().height || innerHeight, on: false, dy: 0, last: [], anims: null, plain: reducedMotion() };
  };
  const move = (e) => {
    if (!g || g.closing) return;
    const t = e.touches[0]; const dy = t.clientY - g.y, dx = t.clientX - g.x;
    if (!g.on) {
      if (dy < -6 || (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy))) { g = null; return; }
      if (dy < 8) return;
      g.on = true; g.y0 = dy;
      if (!g.plain) {
        const far = Math.max(g.h, 1);
        const a = g.sheet.animate([{ transform: 'translate3d(0, 0, 0)' }, { transform: 'translate3d(0, ' + far + 'px, 0)' }], { duration: 1000, fill: 'both' }); a.pause();
        g.anims = [a];
        if (g.dim) { const b = g.dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1000, fill: 'both' }); b.pause(); g.anims.push(b); }
        host.dataset.dragging = '1';
      }
    }
    if (e.cancelable) e.preventDefault();
    g.dy = Math.max(0, dy - g.y0);
    g.last.push({ y: t.clientY, at: e.timeStamp }); if (g.last.length > 5) g.last.shift();
    if (g.anims) g.anims.forEach((a) => { a.currentTime = Math.min(1, g.dy / g.h) * 1000; });
  };
  const end = () => {
    const d = g; if (!d || d.closing) return;
    if (!d.on) { g = null; return; }
    const a = d.last[0], b = d.last[d.last.length - 1];
    const velocity = a && b && b.at > a.at ? (b.y - a.y) / (b.at - a.at) : 0;
    const shut = dragCloses({ dy: d.dy, height: d.h, velocity });
    delete host.dataset.dragging;
    if (!d.anims) { g = null; if (shut) close(); return; }
    const p = Math.min(1, d.dy / d.h); const ms = Math.max(120, 220 * (shut ? 1 - p : p + 0.3));
    d.anims.forEach((x) => { try { x.cancel(); } catch (err) { /* gone */ } });
    const to = shut ? 1 : 0;
    const s1 = d.sheet.animate([{ transform: 'translate3d(0, ' + d.h * p + 'px, 0)' }, { transform: 'translate3d(0, ' + d.h * to + 'px, 0)' }], { duration: ms, fill: 'both', easing: 'cubic-bezier(.22, 1, .36, 1)' });
    d.anims = [s1];
    if (d.dim) d.anims.push(d.dim.animate([{ opacity: 1 - p }, { opacity: 1 - to }], { duration: ms, fill: 'both', easing: 'ease-out' }));
    d.closing = shut;
    const done = () => { if (g !== d) return; if (shut) { g = null; close(); } else drop(); };
    s1.onfinish = done; setTimeout(done, ms + 60);
  };
  host.addEventListener('touchstart', start, { passive: true });
  host.addEventListener('touchmove', move, { passive: false });
  host.addEventListener('touchend', end, { passive: true });
  host.addEventListener('touchcancel', () => { if (g && !g.closing) { delete host.dataset.dragging; drop(); } }, { passive: true });
  return drop;
}

/** openSheet(paint, {label, onClose}) -> {update, close}. paint() returns the sheet's html (ui.filterSheet). Swipe down
    closes it (dragToClose). */
export function openSheet(paint, { label = 'Sheet', onClose = null } = {}) {
  const host = document.createElement('div');
  host.className = 'ov';
  document.body.append(host);
  const before = document.activeElement;
  const onKey = (e) => { if (e.key === 'Escape') t.close(); };
  const t = tracked(() => {
    host.classList.remove('is-in');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { host.remove(); if (before && before.focus && before.isConnected) before.focus({ preventScroll: true }); if (onClose) onClose(); }, 220);
  });
  const update = () => { if (!t.closed) render(html`<div class="ov-dim" @click=${() => t.close()}></div><div class="ov-sheet" tabindex="-1" aria-label=${label}>${paint()}</div>`, host); };
  update();
  document.addEventListener('keydown', onKey);
  dragToClose(host, { sheet: '.ov-sheet', dim: '.ov-dim', close: () => t.close() });
  requestAnimationFrame(() => { if (t.closed) return; host.classList.add('is-in'); const f = host.querySelector('.ov-sheet'); if (f) f.focus({ preventScroll: true }); });
  return { update, close: () => t.close(), host, get closed() { return t.closed; } };
}

/** openLayer(paint, {label, onClose}) -> {update, close, host}: a full-screen layer (the story viewer). onClose runs
    however it closes (X, Back, a route change). */
export function openLayer(paint, { label = 'Layer', onClose = null } = {}) {
  const host = document.createElement('div');
  host.className = 'ly';
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.setAttribute('aria-label', label);
  document.body.append(host);
  document.documentElement.classList.add('ly-on');
  const before = document.activeElement;
  const t = tracked(() => {
    document.documentElement.classList.remove('ly-on');
    host.remove();
    if (before && before.focus && before.isConnected) before.focus({ preventScroll: true });
    if (onClose) onClose();
  });
  const update = () => { if (!t.closed) render(paint(), host); };
  update();
  return { update, close: () => t.close(), host, get closed() { return t.closed; } };
}
