/* Round 5, stream X: the bottom bar's selected capsule slides to a new tab (Sofascore, b.mp4 at 30 fps: the capsule
   leaves the old tab, stretches about a third wider on the way and settles on the new one in 6 to 7 frames, about
   200 ms, easing out). The tabs' own capsules (ui/frame.css, a[aria-current]::before) stay as they are; this draws a
   moving copy between the two for the length of the slide and hides the new tab's capsule until it lands.
   Skipped with reduced motion, while the bar is hidden (child pages) or shrunk, and on the first paint. */
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };

export function installBarCap(bar = document.getElementById('tabbar')) {
  if (!bar || typeof MutationObserver === 'undefined') return;
  let cur = bar.querySelector('a[aria-current="page"]');
  let rect = cur ? cur.getBoundingClientRect() : null;
  let ghost = null;
  /* where the capsule sits now, kept fresh before each tap moves aria-current */
  const remember = () => { cur = bar.querySelector('a[aria-current="page"]'); rect = cur ? cur.getBoundingClientRect() : null; };
  bar.addEventListener('pointerdown', remember, { capture: true, passive: true });
  bar.addEventListener('click', () => { if (!rect) remember(); }, { capture: true });
  new MutationObserver(() => {
    const now = bar.querySelector('a[aria-current="page"]');
    if (!now || now === cur) return;
    const from = cur && rect; const was = cur;
    cur = now;
    const cs = getComputedStyle(bar);
    const ok = from && was && was.isConnected && !reduced() && cs.visibility !== 'hidden' && document.documentElement.dataset.bar !== 's';
    rect = now.getBoundingClientRect();
    if (!ok) return;
    const b = bar.getBoundingClientRect();
    const inset = parseFloat(cs.getPropertyValue('--bb-cap-in')) || 0;
    const ms = parseFloat(cs.getPropertyValue('--d-cap')) || 220;
    const k = parseFloat(cs.getPropertyValue('--cap-stretch')) || 1.35;
    const to = now.getBoundingClientRect();
    if (ghost) ghost.getAnimations().forEach((a) => a.cancel());   // a tap during a slide: the old copy goes (its done() clears its tab)
    const g = document.createElement('span');
    g.className = 'bar-cap';
    g.setAttribute('aria-hidden', 'true');
    /* the copy is one tab wide and sits at the bar's left (ui/r5x.css); transform alone moves it, so the compositor runs
       the slide while the new tab draws */
    const x0 = from.left - b.left + inset, x1 = to.left - b.left + inset;
    bar.prepend(g);
    ghost = g;
    now.classList.add('is-capin');
    const anim = g.animate([{ transform: `translateX(${x0}px) scaleX(1)` }, { transform: `translateX(${(x0 + x1) / 2}px) scaleX(${k})`, offset: 0.45 }, { transform: `translateX(${x1}px) scaleX(1)` }],
      { duration: ms, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'forwards' });
    const done = () => { now.classList.remove('is-capin'); if (ghost === g) ghost = null; g.remove(); };
    anim.onfinish = done; anim.oncancel = done;
  }).observe(bar, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
}
