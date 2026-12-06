/* Overlays outside the screens: a bottom sheet (FotMob's Filter) and full-screen layers (the story viewer). Each one
   renders into its own host on <body>, so a screen repaint never touches it. Escape and the backdrop close a sheet. */
import { html, render } from '../core/html.js';

/** openSheet(paint, {label}) -> {update, close}. paint() returns the sheet's html (ui.filterSheet). */
export function openSheet(paint, { label = 'Sheet', onClose = null } = {}) {
  const host = document.createElement('div');
  host.className = 'ov';
  document.body.append(host);
  const before = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    host.classList.remove('is-in');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { host.remove(); if (before && before.focus) before.focus(); if (onClose) onClose(); }, 220);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const update = () => { if (!closed) render(html`<div class="ov-dim" @click=${close}></div><div class="ov-sheet" tabindex="-1" aria-label=${label}>${paint()}</div>`, host); };
  update();
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => { host.classList.add('is-in'); const f = host.querySelector('.ov-sheet'); if (f) f.focus({ preventScroll: true }); });
  return { update, close };
}

/** openLayer(paint, {label, onClose}) -> {update, close, host}: a full-screen layer (the story viewer). */
export function openLayer(paint, { label = 'Layer', onClose = null } = {}) {
  const host = document.createElement('div');
  host.className = 'ly';
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.setAttribute('aria-label', label);
  document.body.append(host);
  document.documentElement.classList.add('ly-on');
  const before = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    document.documentElement.classList.remove('ly-on');
    host.remove();
    if (before && before.focus) before.focus({ preventScroll: true });
    if (onClose) onClose();
  };
  const update = () => { if (!closed) render(paint(), host); };
  update();
  return { update, close, host, get closed() { return closed; } };
}
