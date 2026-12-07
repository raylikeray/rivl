/* Round 10 (quality finding 5), round 12 (Ray's videos, Dec 7: Sofascore's team and player pages): the entity header
   (ui/components/headers.js entityHead) collapses into one compact bar, tied to the finger.
   The header is sticky with a negative top: it scrolls until only its last (bar + tab row) pixels are left on screen and
   stays there; its bar row is sticky inside it, so Back and the star stay at the top and the tab row ends right under
   them. The header's paint (near-black with the team's glow) is drawn by a layer pinned to the top of the screen, and
   the bar carries exactly the same paint, so the bar never changes look while scrolling (no black bar dropping in).
   The picture and the name are ONE piece that moves with the scroll position: they travel up with the page and shrink
   while sliding right, and land in the bar next to Back, where they stay while the rest of the header (the lines under
   the name, the season strip) passes under the bar. Nothing fades out or swaps for a copy; every frame is a function of
   the scroll position alone, so a slow drag, a flick and a scroll back up all draw the same states. When the person's
   scroll stops part way, the page finishes to the nearer end (open or compact; smooth, instant with reduced motion).
   Reduced motion: the picture and the name do not move; the small name shows in the bar once the big one is under it.
   This measures the header (its height changes with a long name, a strip that loads late, a new section), writes its
   sticky top and its rest height, and sets two states for the CSS:
     .is-calm   reduced motion
     .is-mini   the big name has gone under the bar (reduced motion: the bar shows the small name) */
let installed = false;
const heads = () => document.querySelectorAll('[data-child]:not([hidden]) [data-eh]');
const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => remeasure()) : null;
const seen = new WeakSet();
const G = new WeakMap();   // header -> its measured geometry (at rest, no transforms)
const INPUT = 1000;   // ms: a scroll counts as the person's own this soon after their input
const IDLE = 140;     // ms without a scroll (and no finger down) before a header left part way finishes
let lastInput = -1e9, touching = false, idleT = 0;
/* where each header was when the finger lifted (round 12 audit m6): a touch drag finishes to the end nearer that point,
   so the same drag rests the same way whatever the glide after it does (the glide's length varies from run to run) */
const LIFT = new WeakMap();
const at = (h, g) => Math.min(g.D, Math.max(0, -h.getBoundingClientRect().top));

const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };
const num = (el, v) => parseFloat(getComputedStyle(el).getPropertyValue(v)) || 0;

/** collapse(s, T) -> the progress (0 open, 1 landed in the bar) after s px of scroll over a travel of T px. Pure. */
export const collapse = (s, T) => (T > 0 ? Math.min(1, Math.max(0, s / T)) : (s > 0 ? 1 : 0));
/** restAt(s, D) -> where a header left at s px (of D) finishes: the nearer end (a tie compacts). Pure. */
export const restAt = (s, D) => (s <= 0 || s >= D ? s : s * 2 >= D ? D : 0);

/* the movers: the picture (when there is one) and the name block (the name line with the lines under it: one piece) */
function movers(h) {
  const id = h.querySelector(':scope > .sh-id'); if (!id) return [];
  const lead = id.firstElementChild && !id.firstElementChild.classList.contains('sh-tx') ? id.firstElementChild : null;
  const nl = id.querySelector('.eh-nl');
  const tx = nl && nl.closest('.sh-tx');
  return [lead, nl, tx];
}
/** subFade(t) -> the opacity of the lines under the name at progress t: gone by half way, so they fade out under the
    name while the block moves, and never reach the bar's edge to be cut. Pure. */
export const subFade = (t) => Math.max(0, Math.min(1, 1 - 2 * t));

function measure(h) {
  const bar = h.querySelector(':scope > .eh-bar'); if (!bar) return null;
  const tabs = h.querySelector(':scope > .sh-tabs');
  const top = bar.offsetHeight + (tabs ? tabs.offsetHeight : 0) - h.offsetHeight;
  if (h.dataset.ehTop !== String(top)) { h.dataset.ehTop = String(top); h.style.top = top + 'px'; } // lint-allow style: the header's own measured height, not a design value
  if (h.dataset.ehH !== String(h.offsetHeight)) { h.dataset.ehH = String(h.offsetHeight); h.style.setProperty('--eh-h', h.offsetHeight + 'px'); } // lint-allow style: measured, the glow's own size
  // what stays pinned (bar + tab row), for a sticky row in the page body to sit right under it (Team Games' List/Calendar)
  const pin = h.offsetHeight + top, page = h.closest('[data-child]');
  if (page && page.dataset.ehPin !== String(pin)) { page.dataset.ehPin = String(pin); page.style.setProperty('--eh-pin', pin + 'px'); } // lint-allow style: measured on screen, not a design value
  if (ro && !seen.has(h)) { seen.add(h); ro.observe(h); }
  /* the movers' rest boxes, relative to the header's top, with their transforms off */
  const [lead, nl, tx] = movers(h);
  [lead, nl, tx].forEach((m) => { if (m) { m.style.transform = ''; m.style.clipPath = ''; } }); // lint-allow style: cleared to measure the rest box
  const hr = h.getBoundingClientRect(), br = bar.getBoundingClientRect();
  const rel = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top - hr.top, w: r.width, h: r.height }; };
  const back = bar.querySelector('.nav-back'), act = bar.querySelector('.nav-act');
  const bk = back ? back.getBoundingClientRect() : { right: br.left, top: br.top, height: br.height };
  const g = {
    D: -top, lead: rel(lead), nl: rel(nl), leadEl: lead, nlEl: nl, txEl: tx,
    subs: tx ? [...tx.children].filter((c) => c !== nl) : [],
    cy: bk.top + bk.height / 2 - br.top,                     // the bar's middle (from the bar's top)
    x0: bk.right + num(h, '--eh-mini-gap'),                    // where the picture lands
    ph: num(h, '--eh-mini-lead'), gap: num(h, '--eh-mini-gap2'),
    right: act && act.getBoundingClientRect().width ? act.getBoundingClientRect().left : br.right,
    /* the name lands at the bar's own name size (16/700) */
    k: (() => { const m = bar.querySelector('.eh-mini-n'), n = nl && (nl.querySelector('.sh-name') || nl); const a = m && parseFloat(getComputedStyle(m).fontSize), b = n && parseFloat(getComputedStyle(n).fontSize); return a && b ? a / b : 1; })(),
  };
  if (tx && nl) { const t0 = tx.getBoundingClientRect(), n0 = nl.getBoundingClientRect(); g.origin = `${n0.left - t0.left + n0.width / 2}px ${n0.top - t0.top + n0.height / 2}px`; }
  G.set(h, g);
  return g;
}

/* one frame: everything from the scroll position alone */
function draw(h) {
  const g = G.get(h) || measure(h); if (!g) return;
  const s = Math.min(g.D, Math.max(0, -h.getBoundingClientRect().top));
  const still = calm();
  h.classList.toggle('is-calm', still);
  const ref = g.lead || g.nl;
  /* the travel: until the leading piece's middle reaches the bar's middle (never past the header's own pinning) */
  const T = ref ? Math.max(1, Math.min(g.D, ref.y + ref.h / 2 - g.cy)) : g.D;
  const t = still ? 0 : collapse(s, T);
  h.dataset.ehT = t.toFixed(3);
  let nameX = g.x0;
  if (still) {
    [g.leadEl, g.nlEl, g.txEl].forEach((m) => { if (m) { m.style.transform = ''; m.style.clipPath = ''; } }); // lint-allow style: reduced motion, nothing moves
    g.subs.forEach((e) => { e.style.opacity = ''; e.style.pointerEvents = ''; }); // lint-allow style: reduced motion, nothing fades
  }
  else if (g.lead) {
    const k = g.ph / (g.lead.h || 1);
    const cx = g.lead.x + g.lead.w / 2, cy = g.lead.y + g.lead.h / 2;
    const tx = g.x0 + g.lead.w * k / 2;
    const dx = (tx - cx) * t, dy = (cy + (g.cy - cy) * t) - (cy - s);
    g.leadEl.style.transform = t || s ? `translate3d(${dx}px, ${dy}px, 0) scale(${1 + (k - 1) * t})` : ''; // lint-allow style: the scroll position's own frame, not a design value
    nameX = g.x0 + g.lead.w * k + g.gap;
  }
  if (g.nl && !still) {
    const k = Math.min(1, g.k);
    const cx = g.nl.x + g.nl.w / 2, cy = g.nl.y + g.nl.h / 2;
    const room = Math.max(0, g.right - nameX - g.gap), over = Math.max(0, g.nl.w * k - room);
    const tx = nameX + g.nl.w * k / 2;
    /* the leading piece sets the pace; the name keeps its place beside the picture */
    const dx = (tx - cx) * t, dy = (cy + (g.cy - cy) * t) - (cy - s);
    const sc = 1 + (k - 1) * t;
    /* the name and the lines under it are one block (round 12 audit M1): the block moves and shrinks about the name's
       middle, so the lines travel with the name and fade out under it, never wiped by a moving edge */
    const blk = g.txEl || g.nlEl;
    if (blk !== g.nlEl) blk.style.transformOrigin = g.origin || ''; // lint-allow style: the name's own measured middle
    blk.style.transform = t || s ? `translate3d(${dx}px, ${dy}px, 0) scale(${sc})` : ''; // lint-allow style: the scroll position's own frame, not a design value
    g.nlEl.style.clipPath = over && t ? `inset(0 ${(over / k) * t}px 0 0)` : ''; // lint-allow style: a name too long for the bar is cut at its right end
    const op = subFade(t);
    g.subs.forEach((e) => { e.style.opacity = op < 1 ? String(op) : ''; e.style.pointerEvents = op < 1 ? 'none' : ''; }); // lint-allow style: the scroll position's own fade
  }
  const name = h.querySelector('.sh-name, [data-eh-title]');
  const bar = h.querySelector(':scope > .eh-bar');
  h.classList.toggle('is-stuck', s > 0);
  h.classList.toggle('is-mini', still ? !!name && name.getBoundingClientRect().bottom <= bar.getBoundingClientRect().bottom + 1 : t >= 1);
}

function check() { heads().forEach(draw); }
function remeasure() { heads().forEach((h) => { measure(h); draw(h); }); }

/* the person's scroll stopped part way: finish to the nearer end */
function settle() {
  idleT = 0; if (touching) return;
  heads().forEach((h) => {
    const g = G.get(h); if (!g) return;
    const s = at(h, g);
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    const lift = LIFT.get(h);
    const to = s <= 0 || s >= g.D ? s : restAt(lift == null ? s : lift, g.D);
    if (to === s || window.scrollY + (to - s) > maxY + 0.5) return;
    window.scrollTo({ top: window.scrollY + (to - s), behavior: calm() ? 'auto' : 'smooth' });
  });
}

function onScroll() {
  check();
  if (performance.now() - lastInput > INPUT) return;
  if (idleT) clearTimeout(idleT);
  idleT = setTimeout(settle, IDLE);
}

/** For tests and screens: measure and draw now. */
export const syncEntityHead = remeasure;

export function installEntityHead() {
  if (installed) return; installed = true;
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(remeasure), { passive: true });
  document.addEventListener('rivl:route', () => requestAnimationFrame(remeasure));
  const input = () => { lastInput = performance.now(); };
  for (const t of ['wheel', 'touchmove', 'keydown', 'pointerdown']) window.addEventListener(t, input, { capture: true, passive: true });
  window.addEventListener('touchstart', () => { touching = true; input(); heads().forEach((h) => LIFT.delete(h)); if (idleT) { clearTimeout(idleT); idleT = 0; } }, { capture: true, passive: true });
  const up = () => { touching = false; input(); heads().forEach((h) => { const g = G.get(h); if (g) LIFT.set(h, at(h, g)); }); if (idleT) clearTimeout(idleT); idleT = setTimeout(settle, IDLE); };
  /* a wheel or a key is not a drag: it finishes from where it stopped */
  for (const t of ['wheel', 'keydown']) window.addEventListener(t, () => heads().forEach((h) => LIFT.delete(h)), { capture: true, passive: true });
  window.addEventListener('touchend', up, { capture: true, passive: true });
  window.addEventListener('touchcancel', up, { capture: true, passive: true });
  try { matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', remeasure); } catch (e) { /* old browser */ }
  if (typeof MutationObserver !== 'undefined') {
    let q = false;
    const soon = () => { if (q) return; q = true; requestAnimationFrame(() => { q = false; remeasure(); }); };
    const start = () => { const c = document.querySelector('[data-child]'); if (c) new MutationObserver(soon).observe(c, { childList: true, subtree: true }); else setTimeout(start, 50); };
    start();
  }
}
