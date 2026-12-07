/* Round 12 (Ray picked B, Deep green): pinned leagues on Games. A pin in each league card's head; pinned leagues sit
   right under Following in the order they were pinned; a long press on a pinned card's head picks it up and a drag moves
   it among the pinned ones. The order is stored in prefs (hw:app:prefs, key 'pins'), so it stays across visits.
   pinned() -> ['ncaam', 'nba', ...]; toggle(lk); move(lk, to); installPinDrag(root, onDrop) for the long press. */
import * as prefs from './prefs.js';

const KEYS = ['nba', 'wnba', 'ncaam', 'ncaaw', 'unrivaled'];
export function pinned() {
  const v = prefs.get('pins');
  return Array.isArray(v) ? v.filter((k, i) => KEYS.includes(k) && v.indexOf(k) === i) : [];
}
export const isPinned = (lk) => pinned().includes(lk);
/** toggle(lk): pin at the end of the pinned list, or unpin */
export function toggle(lk) {
  const p = pinned();
  prefs.remember('pins', p.includes(lk) ? p.filter((k) => k !== lk) : p.concat(lk));
}
/** setOrder(list): the pinned leagues in a new order (a drag's drop) */
export function setOrder(list) { prefs.remember('pins', list.filter((k) => KEYS.includes(k))); }

/* ---------- long press to drag ---------- */
const HOLD = 450, SLOP = 8;
const installed = new WeakSet();

/** installPinDrag(root, onDrop): on root (the Games list), a press held 450 ms on a pinned card's head (without moving
    more than 8 px) lifts that card; it follows the finger along the pinned cards and, on release, the new order is
    stored and onDrop() redraws. While a card is lifted the page does not scroll. Reduced motion: no slide back. */
export function installPinDrag(root, onDrop) {
  if (!root || installed.has(root)) return;
  installed.add(root);
  let st = null;
  const cards = () => [...root.querySelectorAll('.lc--one.is-pinned')];
  const clear = () => { if (!st) return; clearTimeout(st.t); if (st.card) { st.card.classList.remove('is-lifted'); st.card.style.transform = ''; } // lint-allow style: clears the finger's offset
    cards().forEach((c) => { c.style.transform = ''; }); // lint-allow style: clears the finger's offset
    root.classList.remove('is-dragging'); st = null; };
  root.addEventListener('pointerdown', () => root.classList.remove('was-dragged'), true);   // a new press is a new tap
  root.addEventListener('pointerdown', (e) => {
    const head = e.target.closest('.lc-h--link'); const card = head && head.closest('.lc--one.is-pinned');
    if (!card || e.target.closest('.lc-pin, .lc-tog')) return;
    clear();
    st = { x: e.clientX, y: e.clientY, card: null, id: e.pointerId, t: setTimeout(() => {
      if (!st) return;
      const list = cards(); st.card = card; st.list = list; st.from = list.indexOf(card); st.to = st.from;
      st.rects = list.map((c) => c.getBoundingClientRect()); card.classList.add('is-lifted'); root.classList.add('is-dragging');
      try { navigator.vibrate && navigator.vibrate(10); } catch (err) { /* no vibration */ }
    }, HOLD) };
  });
  const move = (x, y, e) => {
    if (!st) return;
    const dy = y - st.y;
    if (!st.card) { if (Math.abs(dy) > SLOP || Math.abs(x - st.x) > SLOP) clear(); return; }
    if (e && e.cancelable) e.preventDefault();
    st.card.style.transform = `translateY(${dy}px)`; // lint-allow style: the distance under the finger, not a design value
    /* the finger decides: 24 px into a card above (or below) and the lifted card takes its place, so a long college card
       swaps without its far end having to come into view */
    const IN = 24;
    let to = st.from;
    st.rects.forEach((r, i) => { if (i < st.from && y < r.bottom - IN) to = Math.min(to, i); if (i > st.from && y > r.top + IN) to = Math.max(to, i); });
    st.to = to;
    const h = st.rects[st.from].height + (st.rects[1] ? Math.abs(st.rects[1].top - st.rects[0].bottom) : 0);
    st.list.forEach((c, i) => { if (c === st.card) return; c.style.transform = i > st.from && i <= to ? `translateY(${-h}px)` : i < st.from && i >= to ? `translateY(${h}px)` : ''; }); // lint-allow style: the lifted card's measured height
  };
  const end = () => {
    if (!st) return;
    if (st.card && st.to !== st.from) {
      const order = st.list.map((c) => c.dataset.lk); const [k] = order.splice(st.from, 1); order.splice(st.to, 0, k);
      clear(); setOrder(order); if (onDrop) onDrop(); return;
    }
    clear();
  };
  /* a touch: the phone may hand the gesture to scrolling (pointercancel) before the hold ends, which is a scroll and
     drops the press; once a card is lifted its touch is followed through the touch events, whose scrolling is stopped */
  root.addEventListener('pointermove', (e) => { if (st && !st.touch) move(e.clientX, e.clientY, e); });
  root.addEventListener('touchstart', () => { if (st) st.touch = true; }, { passive: true });
  root.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (st && t) move(t.clientX, t.clientY, e); }, { passive: false });
  root.addEventListener('touchend', end);
  root.addEventListener('touchcancel', end);
  root.addEventListener('pointerup', (e) => { if (st && !st.touch) end(e); });
  root.addEventListener('pointercancel', () => { if (st && !st.card && !st.touch) clear(); });
  /* after a lift, the head's own click (the league link) is not followed */
  root.addEventListener('click', (e) => { if (root.classList.contains('was-dragged')) { e.preventDefault(); e.stopPropagation(); root.classList.remove('was-dragged'); } }, true);
  root.addEventListener('pointerup', () => { if (!root.classList.contains('is-dragging')) return; root.classList.add('was-dragged'); setTimeout(() => root.classList.remove('was-dragged'), 400); }, true);
  root.addEventListener('contextmenu', (e) => { if (st) e.preventDefault(); });
}
