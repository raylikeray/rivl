/* Round 7 (Ray, Dec 6): the phone's status bar (where the time is) takes the colour of what sits under it, as on
   Sofascore: the green band on a tab root, a game's or a team's header on those pages, the page itself elsewhere. The
   installed app reads <meta name="theme-color">; this keeps it in step with the top of the screen after every draw,
   scroll stop and theme change. */
const meta = () => {
  let m = document.querySelector('meta[name="theme-color"]');
  if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
  return m;
};
const OPAQUE = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/;
function solid(c) { const m = OPAQUE.exec(c || ''); if (!m) return null; if (m[4] != null && Number(m[4]) < 0.6) return null; return `rgb(${m[1]}, ${m[2]}, ${m[3]})`; }   // lint-allow colour: a colour read off the page, written to the meta
function firstStop(img) { const m = /rgba?\([^)]*\)/.exec(img || ''); return m ? solid(m[0]) : null; }

/* a layered gradient (the game header's blend: a sideways team-to-team gradient under a dark veil) flattened to one
   colour: each layer's first and last stops painted on a 2 px canvas, bottom layer first, then the two pixels averaged */
let cv = null;
function flatten(img) {
  const layers = []; let depth = 0, cur = '';
  for (const ch of img) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { layers.push(cur.trim()); cur = ''; } else cur += ch; }
  if (cur.trim()) layers.push(cur.trim());
  try {
    cv = cv || document.createElement('canvas'); cv.width = 2; cv.height = 1;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, 2, 1);
    for (const L of layers.reverse()) {
      const stops = L.match(/(?:rgba?|oklab|oklch|lab|lch|color|hsla?)\([^)]*\)/g); if (!stops) continue;
      x.fillStyle = stops[0]; x.fillRect(0, 0, 1, 1); x.fillStyle = stops[stops.length - 1]; x.fillRect(1, 0, 1, 1);
    }
    const d = x.getImageData(0, 0, 2, 1).data;
    if (d[3] < 150 || d[7] < 150) return null;
    return `rgb(${(d[0] + d[4]) >> 1}, ${(d[1] + d[5]) >> 1}, ${(d[2] + d[6]) >> 1})`;   // lint-allow colour: read off the page
  } catch (e) { return null; }
}
const visibleTop = (el) => { const r = el.getBoundingClientRect(); return r.top <= 1 && r.bottom > 1 && r.width > 0 && el.offsetParent !== null; };

function topColour() {
  /* the game header paints itself on a backing the finger cannot hit (pointer-events: none), so it is looked for first */
  /* round 10 (Option A): the game header is the near-black base with faint glows; its backing's base colour is the bar's */
  const gh = [...document.querySelectorAll('.gh-back > .gh-bg')].find(visibleTop);
  if (gh) { const c = solid(getComputedStyle(gh).backgroundColor) || flatten(getComputedStyle(gh).backgroundImage); if (c) return c; }
  const x = Math.round(innerWidth / 2);
  const els = document.elementsFromPoint ? document.elementsFromPoint(x, 1) : [];
  for (const el of els) {
    if (el.closest && el.closest('.ov, .ly, .sheet')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.6) continue;
    const c = solid(cs.backgroundColor) || (/gradient/.test(cs.backgroundImage) ? firstStop(cs.backgroundImage) : null);
    if (c) return c;
  }
  return solid(getComputedStyle(document.body).backgroundColor) || solid(getComputedStyle(document.documentElement).backgroundColor);
}

let queued = false, last = null;
function sync() {
  queued = false;
  const c = topColour();
  if (c && c !== last) { last = c; meta().setAttribute('content', c); }
}
const soon = () => { if (queued) return; queued = true; requestAnimationFrame(() => requestAnimationFrame(sync)); };

export function installStatusBar() {
  const main = document.getElementById('main') || document.body;
  new MutationObserver(soon).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
  new MutationObserver(soon).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-page', 'class'] });
  addEventListener('hashchange', soon);
  let t = 0;
  addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(soon, 120); }, { passive: true });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', soon); } catch (e) { /* older browsers */ }
  soon();
}
