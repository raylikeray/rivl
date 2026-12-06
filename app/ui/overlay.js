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

/** openSheet(paint, {label, onClose}) -> {update, close}. paint() returns the sheet's html (ui.filterSheet). */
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
