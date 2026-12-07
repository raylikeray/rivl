/* Swipe between in-page tabs (round 4, item B4). One shared helper: the shared tabs component (ui/components/chrome.js
   tabRow) marks its row with data-swipe and calls installSwipe() once; a sideways swipe anywhere on the page then picks
   the next or the previous tab of that row (player, team, game, Stats, News sections). The bottom tabs are not a tab row
   and stay tap only; the Games day row opts out (Games moves by day with its own swipe).

   What a swipe is: one finger, mostly sideways (at least MIN px across, no more than SLOPE times that up or down), done
   inside MAX_MS, with the page not scrolled up or down meanwhile. Listeners are passive and never cancel anything, so
   up and down scrolling is the browser's own.

   What is left alone:
     - a touch that starts on something that scrolls sideways (tables, carousels, pill rows, the tab row itself): that
       element scrolls. Only when it is already at its end on that side, with nowhere left to scroll, does the swipe
       pass to the tabs (a box score at its left edge, swiped right, goes back a tab)
     - a touch that starts on [data-noswipe], the shot chart, a slider or a text field
     - a touch that starts at the left or right screen edge (the phone's own Back and Forward swipes)
     - anything while a sheet or a full-screen layer is open, and the Watch pager
   The pure parts (swipeDir, stepIndex, scrollerKeeps) are exported for tests. */

export const MIN = 56;        // px across
export const SLOPE = 0.6;     // up-down travel allowed, as a share of the sideways travel
export const MAX_MS = 700;
export const EDGE = 24;       // px from a screen edge: the phone's own gesture
const LEAVE = '[data-noswipe], .shc, .ov, .ly, .wp, .wp-wrap, input, textarea, select, [contenteditable], [role="slider"]';

/** swipeDir({dx, dy, ms}) -> 1 (finger moved left: the next tab), -1 (the previous tab) or 0 (not a swipe). */
export function swipeDir({ dx, dy, ms }) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (!(ax >= MIN) || ay > ax * SLOPE || ms > MAX_MS) return 0;
  return dx < 0 ? 1 : -1;
}
/** stepIndex(count, selected, dir) -> the tab to go to, or -1 at either end (no wrap). */
export function stepIndex(count, selected, dir) {
  const i = selected + dir;
  return selected < 0 || i < 0 || i >= count ? -1 : i;
}

/** sidewaysScrollers(el, stop): el and everything between it and stop that scrolls sideways and has somewhere to
    scroll: [{el, left (scrollLeft now), max}]. */
export function sidewaysScrollers(el, stop) {
  const out = [];
  for (let n = el; n && n !== stop && n.nodeType === 1; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1) {
      const o = getComputedStyle(n).overflowX;
      if (o === 'auto' || o === 'scroll') out.push({ el: n, left: n.scrollLeft, max: n.scrollWidth - n.clientWidth });
    }
  }
  return out;
}
/** scrollerKeeps({left, max, now}, dir): true when the scroller the touch started on takes the swipe: it moved, or it
    had room to move that way (dir 1: finger left, content scrolls on; dir -1: back). */
export function scrollerKeeps({ left, max, now }, dir) {
  if (Math.abs(now - left) > 1) return true;
  return dir === 1 ? left < max - 1 : left > 1;
}

const ROWS = '[data-swipe], [data-pager]';
const visible = (el) => !!(el && el.getClientRects().length && !el.closest('[hidden]'));
/* the tab row a swipe at height y belongs to: the last marked row at or above the touch, else the first on the page */
function rowFor(y) {
  const rows = [...document.querySelectorAll('main > section:not([hidden]) ' + ROWS.split(', ').join(', main > section:not([hidden]) '))].filter(visible);
  if (!rows.length) return null;
  const above = rows.filter((r) => r.getBoundingClientRect().top <= y);
  return above.length ? above[above.length - 1] : rows[0];
}
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };

/* what follows the tab row slides in from the side the finger came from */
function slideIn(row, dir) {
  if (reduced()) return;
  let el = row; const stop = row.closest('main > section');
  while (el && el !== stop && !el.nextElementSibling) el = el.parentElement;
  if (!el || el === stop) return;
  const cs = getComputedStyle(document.documentElement);
  const shift = cs.getPropertyValue('--swipe-shift').trim() || '0%'; const ms = parseFloat(cs.getPropertyValue('--d-swipe')) || 0;
  for (let n = el.nextElementSibling; n; n = n.nextElementSibling) {
    if (!n.animate) continue;
    n.animate([{ transform: `translateX(calc(${shift} * ${dir}))`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: ms, easing: 'ease-out' });
  }
}

/** go(row, dir): pick the next (1) or previous (-1) tab of a tab row, as a tap on it would. Returns true when it moved. */
export function go(row, dir) {
  const tabs = [...row.querySelectorAll('[role="tab"]')];
  const to = stepIndex(tabs.length, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'), dir);
  if (to < 0) return false;
  tabs[to].click();
  requestAnimationFrame(() => {
    const r = document.contains(row) ? row : null; const on = r && r.querySelector('[role="tab"][aria-selected="true"]');
    if (on) r.scrollTo({ left: on.offsetLeft - (r.clientWidth - on.offsetWidth) / 2, behavior: 'instant' });
    if (r && !r.hasAttribute('data-pager')) slideIn(r, dir);
  });
  return true;
}

/* ---------- round 5: the panes follow the finger (FotMob's pager) ----------
   Once a touch is clearly sideways (and no sideways scroller under it wants it) the drag starts:
     1. what is under the tab row now is copied into a fixed layer (the "ghost": the pane being left)
     2. the neighbour tab is picked, as a tap would, so the real page now holds the pane being entered
     3. every frame both are moved by the finger's travel, side by side (transform only), and a line under the tab row
        slides from the old label to the new one (the row's own underline is hidden meanwhile)
   On release the panes snap (--d-snap, --ease-snap): on to the neighbour when the finger went far enough (the old swipe's
   distance in the old swipe's time, a third of the screen, or a flick), else back, and then the tab that was left is
   picked again. At either end of the row the pane drags a little and springs back. With reduced motion nothing follows
   the finger: a swipe picks the tab on release, as before. */
export const FAR = 0.33;      // share of the width that commits a slow drag
export const FLICK = 0.45;    // px per ms that commits a short one
export const SLOP = 10;       // px before a touch is called sideways
/** dragEnds({dx, dy, ms, width, velocity, dir}) -> true when letting go here goes on to the neighbour pane. */
export function dragEnds({ dx, dy, ms, width, velocity, dir }) {
  const ax = Math.abs(dx);
  if ((dx < 0 ? 1 : -1) !== dir || Math.abs(dy) > Math.max(ax * SLOPE, 24)) return false;
  return (ax >= MIN && ms <= MAX_MS) || ax >= width * FAR || (ax >= 24 && velocity * -dir >= FLICK);
}

function contentOf(row) {
  let el = row; const stop = row.closest('main > section');
  while (el && el !== stop && !el.nextElementSibling) el = el.parentElement;
  const out = [];
  if (!el || el === stop) return out;
  for (let n = el.nextElementSibling; n; n = n.nextElementSibling) out.push(n);
  return out;
}
const cssMs = (name, d) => { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); const n = parseFloat(v); return Number.isFinite(n) ? (/ms$/.test(v) ? n : n * 1000) : d; };
const cssVal = (name, d) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || d;

/* a still copy of the pane being left: each piece at its place on screen, inside shallow copies of its ancestors (so the
   same style rules match) that make no boxes of their own */
function ghostOf(row, els) {
  const sec = row.closest('main > section'); const top = Math.max(0, row.getBoundingClientRect().bottom);
  const g = document.createElement('div'); g.className = 'swg'; g.setAttribute('aria-hidden', 'true');
  g.style.top = top + 'px'; // lint-allow style: measured on screen (where the tab row ends), not a design value
  const inner = document.createElement('div'); inner.className = 'swg-in'; g.append(inner);
  els.forEach((el) => {
    const r = el.getBoundingClientRect(); if (!r.width || r.bottom < top || r.top > innerHeight) return;
    const c = el.cloneNode(true);
    const src = el.querySelectorAll('canvas'); c.querySelectorAll('canvas').forEach((cv, i) => { try { cv.getContext('2d').drawImage(src[i], 0, 0); } catch (e) { /* not a 2d canvas */ } });
    c.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    c.querySelectorAll('video').forEach((v) => v.removeAttribute('autoplay'));
    c.classList.add('swg-el');
    c.style.inset = (r.top - top) + 'px auto auto ' + r.left + 'px'; // lint-allow style: the piece's measured place on screen
    c.style.width = r.width + 'px'; // lint-allow style: measured
    c.style.height = r.height + 'px'; // lint-allow style: measured
    let wrap = c;
    for (let a = el.parentElement; a && a !== sec.parentElement; a = a.parentElement) { const sh = a.cloneNode(false); sh.removeAttribute('id'); sh.removeAttribute('hidden'); sh.classList.add('swg-sh'); sh.append(wrap); wrap = sh; if (a === sec) break; }
    inner.append(wrap);
  });
  (sec.parentElement || document.body).append(g);
  return g;
}

function inkOf(row, a, b) {
  if (!a || !b) return null;
  const cs = getComputedStyle(a, '::after'); const h = parseFloat(cs.height);
  if (!(h > 0) || cs.content === 'none') return null;
  const ink = document.createElement('div'); ink.className = 'swink'; ink.setAttribute('aria-hidden', 'true');
  ink.style.background = cs.backgroundColor; // lint-allow style: the row's own underline colour, read from it
  ink.style.height = h + 'px'; // lint-allow style: the row's own underline height, read from it
  document.body.append(ink);
  return ink;
}

/* round 11 (Ray): a row whose selected tab keeps its place and changes its text (the Games day pill, marked data-roll)
   rolls that text with the panes: a copy of the old label slides out as the new one slides in, inside the pill, tied to
   the same progress, so the label never changes ahead of the page */
function rollOf(tab) {
  const real = tab && tab.hasAttribute('data-roll') ? tab.firstElementChild : null;
  if (!real) return null;
  const ghost = real.cloneNode(true); ghost.classList.add('swl'); ghost.setAttribute('aria-hidden', 'true');
  tab.classList.add('is-rolling'); tab.append(ghost);
  return { tab, real, ghost, w: tab.clientWidth };
}

let drag = null;
/* Motion is done with the Web Animations API only (no style writes): while the finger is down each moving piece has one
   paused animation across its whole travel and the finger sets its time; on release a new one eases to the end. */
const X = (x) => 'translate3d(' + x + 'px, 0, 0)';
function scrub(d, el, from, to, p) {
  let a = d.anims.get(el);
  if (!a || a.kind !== 'scrub') { if (a) a.cancel(); a = el.animate([{ transform: from }, { transform: to }], { duration: 1000, fill: 'both', easing: 'linear' }); a.pause(); a.kind = 'scrub'; d.anims.set(el, a); }
  a.currentTime = Math.max(0, Math.min(1, p)) * 1000;
}
function ease(d, el, from, to, ms, easing) {
  const old = d.anims.get(el); if (old) old.cancel();
  const a = el.animate([{ transform: from }, { transform: to }], { duration: ms, fill: 'both', easing }); a.kind = 'ease'; d.anims.set(el, a);
  return a;
}
const inkAt = (d, p) => { const left = d.a.left + (d.b.left - d.a.left) * p, width = d.a.width + (d.b.width - d.a.width) * p; return 'translate3d(' + left + 'px, ' + d.inkTop + 'px, 0) scaleX(' + width / 100 + ')'; };

/* p: 0 (the pane being left is in place) to 1 (the neighbour is in place); at an end of the row, how far the pane is pulled */
function place(d, p) {
  d.p = p;
  if (d.to < 0) { contentOf(d.row).forEach((el) => scrub(d, el, X(0), X(-d.dir * d.w * 0.25), p)); return; }
  if (d.ghost) scrub(d, d.ghost.firstChild, X(0), X(-d.dir * d.w), p);
  if (d.ready) contentOf(d.row).forEach((el) => scrub(d, el, X(d.dir * d.w), X(0), p));
  if (d.ink) scrub(d, d.ink, inkAt(d, 0), inkAt(d, 1), p);
  if (d.roll) { scrub(d, d.roll.ghost, X(0), X(-d.dir * d.roll.w), p); scrub(d, d.roll.real, X(d.dir * d.roll.w), X(0), p); }
}
const progress = (d, dx) => Math.max(0, Math.min(1, (dx * -d.dir) / d.w));

function begin(s, dir, row) {
  const tabs = [...row.querySelectorAll('[role="tab"]')]; const from = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
  const to = stepIndex(tabs.length, from, dir);
  const d = { row, dir, from, fromKey: tabs[from] ? tabs[from].dataset.key || null : null, to, w: innerWidth, p: 0, ghost: null, ink: null, ready: false, ending: false, last: [], sy: scrollY, anims: new Map() };
  drag = d;
  document.documentElement.dataset.pager = '1';
  if (to < 0) return d;
  const ra = tabs[from].getBoundingClientRect(), rb = tabs[to].getBoundingClientRect();
  d.a = { left: ra.left, width: ra.width }; d.b = { left: rb.left, width: rb.width };
  d.ghost = ghostOf(row, contentOf(row));
  d.ink = inkOf(row, tabs[from], tabs[to]);
  d.roll = rollOf(tabs[from]);
  if (d.roll) place(d, 0);
  if (d.ink) { d.inkTop = ra.bottom - d.ink.offsetHeight; row.dataset.drag = '1'; scrub(d, d.ink, inkAt(d, 0), inkAt(d, 1), 0); }
  tabs[to].click();
  /* the pick draws within this task or its microtasks; the next frame is the first that can show it, already moved */
  requestAnimationFrame(() => { if (drag !== d || d.done) return; d.ready = true; if (scrollY !== d.sy) scrollTo(0, d.sy); if (!d.ending) place(d, d.p); });
  return d;
}

function cleanup(d) {
  if (d.done) return; d.done = true;
  clearTimeout(d.timer);
  d.anims.forEach((a) => { try { a.cancel(); } catch (e) { /* gone */ } }); d.anims.clear();
  const row = document.contains(d.row) ? d.row : null;
  if (row) delete row.dataset.drag;
  if (d.ghost) d.ghost.remove();
  if (d.ink) d.ink.remove();
  if (d.roll) { d.roll.ghost.remove(); d.roll.tab.classList.remove('is-rolling'); }
  if (drag === d) { drag = null; delete document.documentElement.dataset.pager; }
  if (row) { const on = row.querySelector('[role="tab"][aria-selected="true"]');
    if (on && row.scrollWidth > row.clientWidth + 1) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' }); }
}

/* back where it started: pick the tab that was left again; the copy comes away once that is drawn */
/* a row whose tabs carry data-key (round 5: the Games day pill redraws around the picked day) is found again by key */
const leftTab = (d) => { const tabs = document.contains(d.row) ? [...d.row.querySelectorAll('[role="tab"]')] : [];
  return d.fromKey ? tabs.find((t) => t.dataset.key === d.fromKey) || null : tabs[d.from] || null; };
function restore(d) {
  const t = leftTab(d);
  if (t && t.getAttribute('aria-selected') !== 'true') t.click();
  requestAnimationFrame(() => { if (scrollY !== d.sy) scrollTo(0, d.sy); cleanup(d); });
}

function settle(d, commit) {
  if (d.done) return;
  d.ending = true; d.commit = commit;
  if (!d.ready && d.to >= 0) { requestAnimationFrame(() => { d.ready = true; settle(d, commit); }); return; }
  const end = d.to < 0 || !commit ? 0 : 1; const p = d.p;
  const finish = () => { if (d.done) return; if (d.to >= 0 && !commit) restore(d); else cleanup(d); };
  if (Math.abs(end - p) < 0.004) { finish(); return; }
  /* round 11: the days row's old and new day always travel together in the full page time (240 ms, the one easing) */
  const ms = d.roll ? cssMs('--d-snap', 240) : Math.max(120, cssMs('--d-snap', 240) * Math.min(1, Math.abs(end - p) + 0.35)), easing = cssVal('--ease-snap', 'ease-out');
  const at = (a, b, t) => a + (b - a) * t;
  if (d.to < 0) contentOf(d.row).forEach((el) => ease(d, el, X(-d.dir * d.w * 0.25 * p), X(0), ms, easing));
  else {
    if (d.ghost) ease(d, d.ghost.firstChild, X(at(0, -d.dir * d.w, p)), X(at(0, -d.dir * d.w, end)), ms, easing);
    contentOf(d.row).forEach((el) => ease(d, el, X(at(d.dir * d.w, 0, p)), X(at(d.dir * d.w, 0, end)), ms, easing));
    if (d.ink) ease(d, d.ink, inkAt(d, p), inkAt(d, end), ms, easing);
    if (d.roll) { const w = d.dir * d.roll.w; ease(d, d.roll.ghost, X(-w * p), X(-w * end), ms, easing); ease(d, d.roll.real, X(w * (1 - p)), X(w * (1 - end)), ms, easing); }
  }
  d.p = end;
  d.timer = setTimeout(finish, ms + 30);
}
/** For a new touch while panes are still snapping: land them now. */
function land() {
  const d = drag; if (!d || d.done) return;
  clearTimeout(d.timer);
  if (d.to >= 0 && !d.commit) { const t = leftTab(d); if (t && t.getAttribute('aria-selected') !== 'true') t.click(); }
  cleanup(d);
}

let touch = null;
function onStart(e) {
  if (drag) land();
  touch = null;
  if (e.touches.length !== 1) return;
  const t = e.touches[0]; const el = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
  /* the empty ground under a short page counts as the page */
  const onPage = el && (el.closest('main > section:not([hidden])') || el === document.body || el === document.documentElement || el.id === 'main');
  if (!onPage || el.closest(LEAVE)) return;
  if (t.clientX < EDGE || t.clientX > innerWidth - EDGE) return;
  touch = { x: t.clientX, y: t.clientY, at: e.timeStamp, sy: scrollY, scrollers: sidewaysScrollers(el, el.closest('main > section')), drag: null, plain: reduced() };
  /* the rest of this touch is heard on the element it started on: picking the neighbour tab redraws the page, and a
     touch whose element has left the page no longer reaches the document */
  const target = e.target; const o = { passive: true };
  const off = () => { target.removeEventListener('touchmove', onMove, o); target.removeEventListener('touchend', end, o); target.removeEventListener('touchcancel', cancel, o); };
  const end = (ev) => { off(); onEnd(ev); };
  const cancel = () => { off(); const s = touch; touch = null; if (s && s.drag) settle(s.drag, false); };
  if (lastOff) lastOff(); lastOff = off;
  target.addEventListener('touchmove', onMove, o); target.addEventListener('touchend', end, o); target.addEventListener('touchcancel', cancel, o);
}
let lastOff = null;
function onMove(e) {
  const s = touch;
  if (!s) return;
  if (e.touches.length !== 1) { if (s.drag) settle(s.drag, false); touch = null; return; }
  const t = e.touches[0]; const dx = t.clientX - s.x, dy = t.clientY - s.y;
  if (s.drag) {
    const d = s.drag; d.last.push({ x: t.clientX, at: e.timeStamp }); if (d.last.length > 5) d.last.shift();
    if (!d.ending) place(d, progress(d, dx - s.dx0));
    return;
  }
  /* a drag that sets off up or down is a scroll: let go of it for good */
  if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { touch = null; return; }
  if (s.plain || Math.abs(dx) < SLOP || Math.abs(dx) < Math.abs(dy) * 1.2 || Math.abs(scrollY - s.sy) > 8) return;
  const dir = dx < 0 ? 1 : -1;
  if (s.scrollers.some((x) => scrollerKeeps({ left: x.left, max: x.max, now: x.el.scrollLeft }, dir))) { touch = null; return; }
  const row = rowFor(s.y);
  if (!row) { touch = null; return; }
  s.dx0 = dx; s.dir = dir;
  s.drag = begin(s, dir, row);
}
function onEnd(e) {
  const s = touch; touch = null;
  if (!s || !e.changedTouches.length) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - s.x, dy = t.clientY - s.y, ms = e.timeStamp - s.at;
  if (s.drag) {
    const d = s.drag; const a = d.last[0], b = d.last[d.last.length - 1];
    const velocity = a && b && b.at > a.at ? (b.x - a.x) / (b.at - a.at) : 0;
    d.commit = d.to >= 0 && dragEnds({ dx, dy, ms, width: d.w, velocity, dir: d.dir });
    /* a days row at its end hands the swipe on to its screen (Games steps to the day after Tomorrow); any other
       handled swipe stops here, so the screen under it does not act on it too */
    if (d.to >= 0 || !d.row.hasAttribute('data-pager')) e.stopPropagation();
    settle(d, d.commit);
    return;
  }
  if (Math.abs(scrollY - s.sy) > 8) return;
  const dir = swipeDir({ dx, dy, ms });
  if (!dir || s.scrollers.some((x) => scrollerKeeps({ left: x.left, max: x.max, now: x.el.scrollLeft }, dir))) return;
  const row = rowFor(s.y);
  if (row && go(row, dir) && row.hasAttribute('data-pager')) e.stopPropagation();
}

let installed = false;
/** installSwipe(): listen once, on the document. Safe to call again. */
export function installSwipe() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener('touchstart', onStart, { passive: true, capture: true });
}
