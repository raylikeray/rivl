/* Watch tab root: full-screen highlights, one clip to a screen, swipe up for the next and down for the last (the page
   snaps clip to clip). Every clip fills the whole screen, under the tabs and the floating bar: upright clips cover it; wide
   clips show whole over a blurred copy of themselves (round 12 W2). Each clip
   carries its title, team and a link to the game. Tap to pause. Clips loop until you move on (the old app's v471 rule).

   Also the clip viewer an article opens for its highlights: openStory(groups, index, {app}). Each clip plays once and
   moves on; progress bars on top; tap the right side for the next clip, the left for the last; hold to pause; swipe down
   to close. Watched clips are written to hw:v5:storyseen ({group key: [clip ids]}). Round 10: no story circles anywhere.

   Playback is the old app's (views.js storyOpen, js/v27.js watchTab): two <video> elements, one playing and one holding
   the next clip loaded and waiting; the source is RV.fmt.clipSource(clip) (the sharp upright file on Wi-Fi, the upright
   stream on cellular), the upright stream only where the browser plays HLS itself, and the next source on an error;
   sound on from the opening tap, muted if the browser refuses, back on with the sound button. */
import { html, key } from '../core/html.js';
import { query } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { watch as watchModel } from '../models/watch.js';
import { leaguePills, underPill, pillOf, basketballDay } from '../models/util.js';
import * as prefs from '../core/prefs.js';   // round 6 AA: the league pill is the Games strip's shared choice
import { openLayer } from '../ui/overlay.js';
import { linkedClip } from '../core/cliplink.js';
import { clipItem } from '../models/watch.js';

export const title = 'Watch';

const st = { feed: 'forYou', league: 'all', active: 0, muted: false, paused: false };

/* ---------- sources and players ---------- */
let HLSOK = null;
const hlsOk = () => {
  if (HLSOK == null) { try { const v = document.createElement('video'); HLSOK = !!(v.canPlayType('application/vnd.apple.mpegurl') || v.canPlayType('application/x-mpegURL')); } catch (e) { HLSOK = false; } }
  return HLSOK;
};
/** the clip's playable addresses, best first */
export function sourcesOf(clip) {
  if (!clip) return [];
  const RV = window.RV;
  const pick = RV && RV.fmt && RV.fmt.clipSource ? RV.fmt.clipSource(clip) : null;
  const list = [pick].concat(clip.sources || []).filter((s) => s && s.url && (s.kind !== 'hls' || hlsOk())).map((s) => s.url);
  if (clip.mp4) list.push(clip.mp4);
  return [...new Set(list)];
}
/* Round 11 W: the still on a clip is always the clip's own first frame, never ESPN's thumbnail (a different shot). Each
   player, once it holds frame 0 (loaded, or sought back to 0), draws it to a small canvas kept here by clip id; a slide
   shows its canvas over the thumbnail, so a clip whose player has moved on still shows its real first frame. A canvas may
   take a frame from another host without CORS (it only cannot be read back, and it never is). */
const STILL = new Map();
const STILL_MAX = 12;
function capture(v) {
  const id = v.dataset.id;
  if (!id || STILL.has(id) || !v.videoWidth || v.currentTime > 0.05 || v.readyState < 2) return;
  const k = Math.min(1, 540 / v.videoWidth);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k));
  c.className = 'wv-still'; c.setAttribute('aria-hidden', 'true');
  try { c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); } catch (e) { return; }
  STILL.set(id, c);
  if (STILL.size > STILL_MAX) STILL.delete(STILL.keys().next().value);
  const slot = v.parentNode;
  if (slot && slot.dataset && slot.dataset.id === id) { showStill(slot, id, slot.classList.contains('sv-slot')); fill(slot.parentNode, c); }
}
/* Round 12 W2: Watch fills the whole screen. An upright or near-upright clip covers it; a wide one (wider than 3:4 once
   the file's size is known, or wide or talk by its data before that) shows whole, centred, over .wv-fill: a tiny canvas
   holding the same picture, blurred and darkened in CSS, so the space above and below is the clip, never black. The
   playing clip repaints it about ten times a second (32 px wide, so it costs nothing); a waiting clip shows its first frame there,
   or the thumbnail until it has one. */
const WIDE = 0.75;
function fill(slide, src) {
  const c = slide && slide.querySelector && slide.querySelector('.wv-fill');
  if (!c || !src || !slide.classList.contains('wv--whole')) return false;
  const w = src.videoWidth || src.naturalWidth || src.width; const h = src.videoHeight || src.naturalHeight || src.height;
  if (!w || !h) return false;
  const ch = Math.max(1, Math.round(32 * h / w));
  if (c.width !== 32 || c.height !== ch) { c.width = 32; c.height = ch; }
  try { c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); } catch (e) { return false; }
  slide.classList.add('has-fill');
  return true;
}
/** shape(v): once the player knows its file's size, the slide it sits in covers or shows whole by the real picture. */
function shape(v) {
  const slide = v.parentNode && v.parentNode.parentNode;
  if (!slide || !slide.classList || !slide.classList.contains('wv') || !v.videoWidth || v.parentNode.dataset.id !== v.dataset.id) return;
  const it = W.items.find((x) => x.id === v.dataset.id);
  const whole = v.videoWidth / v.videoHeight > WIDE || !!(it && it.fit === 'contain');
  slide.classList.toggle('wv--whole', whole);
  if (whole) fill(slide, v.readyState >= 2 ? v : STILL.get(v.dataset.id));
}
/** live(v): the playing clip repaints its slide's blurred fill with each frame it shows. */
function live(v) {
  if (v.dataset.fill === '1') return;
  v.dataset.fill = '1';
  let last = 0;
  const go = (now) => {
    if (v !== W.vd || v.paused || !v.parentNode) { v.dataset.fill = ''; return; }
    if (!(now - last < 100)) { last = now; fill(v.parentNode.parentNode, v); }   // about ten times a second: the blur hides the rest
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(go); else requestAnimationFrame(go);
  };
  if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(go); else requestAnimationFrame(go);
}
/** showStill(slot, id, copy): put the clip's first-frame canvas at the back of its slot (a copy for the story viewer, so
    the Watch slide keeps its own). */
function showStill(slot, id, copy = false) {
  slot.dataset.id = id;
  const c = STILL.get(id);
  const had = slot.querySelector('.wv-still');
  if (!c) { if (had) had.remove(); slot.classList.remove('has-still'); return; }
  let el = c;
  if (copy) { el = document.createElement('canvas'); el.width = c.width; el.height = c.height; el.className = c.className; el.setAttribute('aria-hidden', 'true'); try { el.getContext('2d').drawImage(c, 0, 0); } catch (e) { return; } }
  if (had && had !== el) had.remove();
  if (el.parentNode !== slot) slot.prepend(el);
  slot.classList.add('has-still');
}
function makeVideo(loop) {
  const v = document.createElement('video');
  v.className = 'vid';
  v.playsInline = true; v.preload = 'auto'; v.loop = loop;
  v.setAttribute('playsinline', '');
  v.addEventListener('error', () => { const l = JSON.parse(v.dataset.list || '[]'); const k = Number(v.dataset.k || 0) + 1; if (k < l.length) { v.dataset.k = String(k); v.src = l[k]; if (v.dataset.want === '1') start(v); } });
  ['loadeddata', 'seeked', 'playing'].forEach((n) => v.addEventListener(n, () => capture(v)));
  v.addEventListener('loadedmetadata', () => shape(v));
  v.addEventListener('playing', () => { if (v.parentNode && v.parentNode.classList.contains('wv-slot')) live(v); });
  /* a small spinner only while the clip on screen is really waiting for data (a short grace first, so a quick stall
     never flashes it) */
  let waitT = 0;
  const wait = (on) => { clearTimeout(waitT); const slot = v.parentNode; if (!slot || !slot.classList) return; if (!on) { slot.classList.remove('is-wait'); return; } waitT = setTimeout(() => { if (v.dataset.want === '1' && v.readyState < 3 && v.parentNode === slot) slot.classList.add('is-wait'); }, 300); };
  v.addEventListener('waiting', () => wait(true));
  ['playing', 'pause', 'canplay', 'emptied'].forEach((n) => v.addEventListener(n, () => wait(false)));
  /* round 5: no class is changed when the file's size is known: how a clip sits (fill, or whole for talk) is set from
     the clip's data before it shows, so nothing moves once it plays */
  return v;
}
function load(v, it) {
  const l = sourcesOf(it.clip);
  if (v.dataset.id === it.id) return;
  v.dataset.id = it.id; v.dataset.list = JSON.stringify(l); v.dataset.k = '0'; v.dataset.prime = '';
  v.removeAttribute('poster');   // the slide shows the clip's own first frame (or the thumbnail until it has one); a video poster would take the video's cover crop (M5)
  v.classList.toggle('is-wide', !it.upright);
  v.classList.toggle('is-whole', it.fit === 'contain');
  if (l[0]) { v.src = l[0]; try { v.load(); } catch (e) { /* the browser loads on play */ } } else v.removeAttribute('src');
}
let onMuted = null;
function start(v) {
  v.dataset.want = '1';
  v.muted = st.muted;
  const p = v.play();
  if (p && p.catch) p.catch((e) => { if (e && e.name === 'NotAllowedError' && !v.muted) { st.muted = true; v.muted = true; const q = v.play(); if (q && q.catch) q.catch(() => {}); if (onMuted) onMuted(); } });
}
function stop(v) { if (!v) return; v.dataset.want = '0'; try { v.pause(); } catch (e) { /* not started */ } }
/** cue(v): a waiting player (the next or last clip) sits paused on frame 0, muted, its data loading. A browser that
    skips preload (iOS on low data) gets a silent play and pause, so frame 0 is decoded before the swipe reaches it. */
function cue(v) {
  stop(v); v.muted = true;
  if (v.currentTime > 0.05) { try { v.currentTime = 0; } catch (e) { /* not seekable yet */ } }
  if (v.readyState >= 2 || v.dataset.prime === v.dataset.id || !v.getAttribute('src')) return;
  const id = v.dataset.id;
  setTimeout(() => {
    if (v.dataset.id !== id || v.dataset.want === '1' || v.readyState >= 2 || v.dataset.prime === id) return;
    v.dataset.prime = id;
    const p = v.play();
    const back = () => { if (v.dataset.want !== '1') { v.pause(); try { v.currentTime = 0; } catch (e) { /* not seekable yet */ } } };
    if (p && p.then) p.then(back, () => {}); else back();
  }, 400);
}

/* ---------- the Watch pager ----------
   Round 11 W: a pool of three players: the clip on screen, the next and the last. The next and the last sit in their
   own slides paused on frame 0, so a swipe drags the real first frame in (never a thumbnail, never another clip's
   player); the clip starts the moment the page snaps there (the scroll lands on a clip edge with no finger down), not
   after a timer. Captions are drawn in each slide and move with it; one leaving upward fades before it reaches the tabs. */
const W = { pool: [], vd: null, items: [], app: null, t: 0, route: null, focus: null, placed: false, touching: false, lift: null };
function pager() { return document.querySelector('section[data-tab="watch"] .wp'); }
function onWatch() { const s = document.querySelector('section[data-tab="watch"]'); return !!(s && !s.hidden && document.visibilityState === 'visible' && !document.documentElement.classList.contains('ly-on')); }
function pool() { if (!W.pool.length) W.pool = [makeVideo(true), makeVideo(true), makeVideo(true)]; return W.pool; }
/** place(i, slides): the pool's players into slides i, i + 1 and i - 1; returns the player of slide i. */
function place(i, slides) {
  const want = [i, i + 1, i - 1].filter((j) => j >= 0 && j < W.items.length && slides[j]);
  const ids = want.map((j) => W.items[j].id);
  const free = pool().filter((v) => !ids.includes(v.dataset.id));
  let cur = null;
  want.forEach((j) => {
    const it = W.items[j];
    let v = W.pool.find((x) => x.dataset.id === it.id);
    if (!v) { v = free.shift(); load(v, it); }
    const slot = slides[j].querySelector('.wv-slot');
    if (j === i) cur = v; else cue(v);
    showStill(slot, it.id);
    if (v.parentNode !== slot) slot.append(v);
    shape(v);
    const s = slides[j]; const p = s.querySelector('.wv-poster');
    if (!s.classList.contains('has-fill')) fill(s, STILL.get(it.id)) || (p && p.complete && p.naturalWidth && fill(s, p));
  });
  free.forEach(stop);
  return cur;
}
function sync() {
  const el = pager();
  pool();
  if (!el || !onWatch() || !W.items.length) { W.pool.forEach(stop); return; }
  if (W.touching) return;   // a finger on the clips: nothing changes until it lifts and the page snaps
  const h = el.clientHeight || 1;
  const i = Math.max(0, Math.min(W.items.length - 1, Math.round(el.scrollTop / h)));
  const slides = el.querySelectorAll('.wv');
  if (!W.items[i] || !slides[i]) return;
  if (i !== st.active) { st.active = i; st.paused = false; }
  slides.forEach((s, k) => { s.classList.toggle('is-on', k === i); s.classList.toggle('is-paused', k === i && st.paused); });
  const v = place(i, slides);
  if (!v) return;
  if (W.vd !== v) { if (v.currentTime > 0.05) v.currentTime = 0; W.vd = v; }
  /* m7: play is asked for in the same task as the snap, before anything else is drawn; a clip still finishing its silent
     frame-0 prime (playing, muted, not wanted yet) is taken over too, so it never keeps the prime's mute */
  if (st.paused) stop(v); else if (v.paused || v.dataset.want !== '1') start(v);
  caps(el);
}
/** caps(el): a caption whose slide has moved up past a quarter screen is hidden (it would run under the tabs). */
function caps(el) {
  const h = el.clientHeight || 1; const top = el.scrollTop;
  el.querySelectorAll('.wv').forEach((s, k) => { const c = s.querySelector('.wv-cap'); if (c) c.classList.toggle('is-gone', k * h - top < -h / 4); });
}
const snapped = (el) => { const h = el.clientHeight || 1; return Math.abs(el.scrollTop - Math.round(el.scrollTop / h) * h) < 1; };
function onScroll() {
  const el = pager(); if (!el) return;
  caps(el);
  clearTimeout(W.t);
  if (!W.touching && W.lift != null && !snapped(el)) early(el);
  if (!W.touching && snapped(el)) sync();   // the page has landed on a clip: play it now
  else W.t = setTimeout(sync, 150);         // a browser that lands off an edge: the nearest clip, once the scroll rests
}
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };
/* m7: under reduced motion the browser still glides to the snap point after the lift (about 220 ms). The clip does not
   wait for it: a lift past half a screen lands on the next clip (one per swipe, scroll-snap-stop), so it starts on the
   lift itself; a shorter one starts on the first scroll after the lift, which shows the way the page is going. The
   landing (sync) then finds it already playing, or corrects it if the browser chose otherwise */
function early(el, dir = Math.sign(el.scrollTop - W.lift)) {
  const h = el.clientHeight || 1;
  if (!dir) return false;
  W.lift = null;
  const k = Math.max(0, Math.min(W.items.length - 1, dir > 0 ? Math.ceil(el.scrollTop / h) : Math.floor(el.scrollTop / h)));
  const it = W.items[k]; const v = it && W.pool.find((x) => x.dataset.id === it.id);
  if (!v || k === st.active) return true;
  W.pool.forEach((x) => { if (x !== v) stop(x); });
  st.active = k; st.paused = false;
  if (v.currentTime > 0.05) v.currentTime = 0;
  W.vd = v; start(v);
  return true;
}
function onTouch(e) {
  W.touching = e.touches.length > 0;
  W.lift = null;
  if (W.touching) return;
  const el = pager(); if (!el) return;
  if (snapped(el)) sync();
  else if (reduced() && W.items.length) {
    const h = el.clientHeight || 1; const d = el.scrollTop - st.active * h;
    W.lift = el.scrollTop;
    if (Math.abs(d) > h / 2) early(el, Math.sign(d));
  }
}
const TOUCH = { handleEvent: onTouch, passive: true };
document.addEventListener('rivl:route', () => setTimeout(sync, 0));
document.addEventListener('visibilitychange', () => setTimeout(sync, 0));
onMuted = () => { if (W.app) W.app.update(); };

function tap() {
  st.paused = !st.paused;
  if (st.muted && !st.paused && W.vd) { st.muted = false; W.vd.muted = false; }
  sync();
}

/* round 6 AB: a clip tapped on For you opens here, on that clip (not at the top of the feed). cueClip(item) takes a
   models/watch item; the next paint shows the feed with that clip on screen (put first when the feed does not hold it). */
let CUE = null;
export function cueClip(item) { CUE = item || null; st.league = 'all'; st.paused = false; W.items = []; }
function cueAt(items) {
  const c = CUE; CUE = null;
  let i = items.findIndex((x) => x.id === c.id);
  if (i < 0) { items.unshift(c); i = 0; }
  return i;
}

export function view(route, app) {
  W.app = app;
  st.league = pillOf(prefs.get('league') || 'all');   // round 6 AA: one league choice for Games and Watch
  const q = query('watch', { feed: st.feed, limit: st.feed === 'forYou' ? 200 : 60 });   // For you orders the newest 200 (models/watch.js forYouOrder)
  const m = q.data ? watchModel(q.data, { seen: seenAll() }) : null;
  /* round 6 AD: #watch/<clip id> (a video card elsewhere) opens Watch on that clip: found in the feed, or the clip the
     card carried put first; it plays there. A pill or feed pick lets it go. */
  if (route !== W.route) { W.route = route; W.focus = route.params.clip || null; W.placed = false; }
  let items = m ? m.items.filter((i) => underPill(i.league, st.league)) : [];
  if (W.focus && m && !items.some((i) => String(i.id) === String(W.focus))) {
    const raw = linkedClip(W.focus); const own = raw ? clipItem(raw, basketballDay(), null) : null;
    if (own && own.title) items = [own, ...items];
  }
  if (CUE && m) { const at = cueAt(items); if (at >= 0) { st.active = at; requestAnimationFrame(() => { const el = pager(); if (el) el.scrollTop = at * (el.clientHeight || 1); }); } }
  if (W.items.length && items[0] && W.items[0] !== items[0] && W.items.map((i) => i.id).join() !== items.map((i) => i.id).join()) { st.active = 0; const el = pager(); if (el) el.scrollTop = 0; }
  W.items = items;
  if (W.focus && !W.placed && m) {
    const at = items.findIndex((i) => String(i.id) === String(W.focus));
    W.placed = true;
    if (at >= 0) { st.active = at; st.paused = false; requestAnimationFrame(() => { const el = pager(); if (el) { el.scrollTop = at * (el.clientHeight || 1); } sync(); }); }
  }
  requestAnimationFrame(sync);
  /* round 4: the Following feed left Watch (personal content lives on the Following tab); clips keep their team chips */
  const feeds = (m && m.feeds.length ? m.feeds : [{ key: 'forYou', label: 'For you' }, { key: 'top', label: 'Top plays' }]).filter((f) => f.key !== 'following');
  const pills = leaguePills(st.league, 'watch').map((p) => ({ key: p.key, label: p.label }));
  const reset = () => { W.focus = null; st.active = 0; st.paused = false; const el = pager(); if (el) el.scrollTop = 0; };
  return html`<div class="wp-wrap">
    <div class="wp" @scroll=${onScroll} @scrollend=${() => { if (!W.touching) sync(); }} @touchstart=${TOUCH} @touchend=${TOUCH} @touchcancel=${TOUCH} tabindex="0" aria-label="Clips"
      @keydown=${(e) => { if (e.key === ' ') { e.preventDefault(); tap(); } }}>
      ${items.length ? items.map((it, i) => key(it.id, ui.watchSlide(it, { index: i, active: i === st.active, onTap: tap })))
        : html`<div class="wv wv--empty">${q.status === 'loading' ? html`<span class="wv-spin" role="status" aria-label="Loading clips"></span>` : html`<p class="wv-none">No clips right now</p>`}</div>`}
    </div>
    ${ui.watchTop({ feeds, feed: st.feed, onFeed: (k) => { st.feed = k; reset(); app.update(); }, pills, league: st.league,
      onLeague: (k) => { st.league = k; prefs.remember('league', k); reset(); app.update(); }, muted: st.muted,
      onMute: () => { st.muted = !st.muted; if (W.vd) W.vd.muted = st.muted; app.update(); } })}
    <h1 class="vh">Watch</h1>
  </div>`;   /* round 5 X (Ray): no search band on Watch; the clips run to the top */
}

/* ---------- story viewer ---------- */
const SEEN = 'v5:storyseen';
function seenMap() { const H = window.HW; try { return (H && H.store ? H.store.get(SEEN, {}) : JSON.parse(localStorage.getItem('hw:' + SEEN) || '{}')) || {}; } catch (e) { return {}; } }
function seenAll() { const m = seenMap(); return Object.values(m).flat(); }
function markSeen(k, id) {
  const m = seenMap(); const l = m[k] || []; if (l.includes(id)) return;
  m[k] = l.concat(id).slice(-200);
  const H = window.HW; if (H && H.store) H.store.set(SEEN, m); else { try { localStorage.setItem('hw:' + SEEN, JSON.stringify(m)); } catch (e) { /* not kept */ } }
}

/** openStory(groups, index, {app, onClose}): groups of clips ([{key, kind, label, image, href, items:[clip item],
    firstUnseen}], as screens/article.js builds). Starts at the group's first unseen clip. */
export function openStory(circles, index = 0, { app = null, onClose = null } = {}) {
  const list = (circles || []).filter((c) => c && c.items && c.items.length);
  let ci = Math.max(0, list.indexOf(circles[index]) >= 0 ? list.indexOf(circles[index]) : 0);
  if (!list.length) return null;
  let ii = Math.min(list[ci].firstUnseen || 0, list[ci].items.length - 1);
  const vd = makeVideo(false); const sb = makeVideo(false);
  let cur = vd, nxt = sb, anim = null, raf = 0, held = false, holdT = 0, drag = null, slide = null, done = false;
  W.pool.forEach(stop);

  const item = () => list[ci].items[ii];
  const finish = () => {
    if (done) return; done = true; cancelAnimationFrame(raf); stop(cur); stop(nxt); cur.removeAttribute('src'); nxt.removeAttribute('src');
    document.removeEventListener('keydown', onKey); layer.close();   // pops the viewer's history entry when it closes itself
    if (app) app.update(); if (onClose) onClose(); setTimeout(sync, 0);
  };
  const step = (d) => {
    const c = list[ci];
    if (ii + d >= 0 && ii + d < c.items.length) ii += d;
    else if (d > 0 && ci + 1 < list.length) { ci += 1; ii = Math.min(list[ci].firstUnseen || 0, list[ci].items.length - 1); }
    else if (d < 0 && ci > 0) { ci -= 1; ii = list[ci].items.length - 1; }
    else if (d < 0) ii = 0;
    else return finish();
    show();
  };
  const upNext = () => { const c = list[ci]; return c.items[ii + 1] || (list[ci + 1] && list[ci + 1].items[Math.min(list[ci + 1].firstUnseen || 0, list[ci + 1].items.length - 1)]) || null; };
  const tick = () => {
    raf = requestAnimationFrame(tick);
    if (anim && cur.duration) anim.currentTime = Math.min(1000, (cur.currentTime / cur.duration) * 1000);
  };
  const onDown = (e) => {
    drag = { y: e.clientY, x: e.clientX, id: e.pointerId, moved: false };
    clearTimeout(holdT); holdT = setTimeout(() => { held = true; stop(cur); }, 220);
    e.currentTarget.addEventListener('pointermove', onMove);
  };
  const onMove = (e) => {
    if (!drag) return; const dy = e.clientY - drag.y;
    if (Math.abs(dy) > 8) { drag.moved = true; clearTimeout(holdT); }
    if (dy > 0 && slide) slide.currentTime = Math.min(999, (dy / (innerHeight || 1)) * 1000);
  };
  /* a tap is read here (left third back, the rest forward); the two buttons under the finger answer the keyboard only */
  const onUp = (e) => {
    clearTimeout(holdT); e.currentTarget.removeEventListener('pointermove', onMove);
    const d = drag; drag = null; if (!d) return;
    const dy = e.clientY - d.y;
    if (d.moved && dy > 110) { finish(); return; }
    if (slide) slide.currentTime = 0;
    if (held) { held = false; start(cur); return; }
    if (d.moved || e.type === 'pointercancel') return;
    const r = e.currentTarget.getBoundingClientRect();
    step(e.clientX - r.left < r.width / 3 ? -1 : 1);
  };
  const prev = (e) => { if (e.detail === 0) step(-1); };
  const next = (e) => { if (e.detail === 0) step(1); };
  const onKey = (e) => { if (e.key === 'Escape') finish(); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); };
  const paint = () => ui.storyView({ circle: list[ci], item: item(), index: ii, count: list[ci].items.length, onClose: finish, onPrev: prev, onNext: next, onDown, onUp });
  const layer = openLayer(paint, { label: 'Stories', onClose: finish });   // Back and route changes close it through finish too
  function show() {
    const it = item(); markSeen(list[ci].key, it.id);
    layer.update();
    const slot = layer.host.querySelector('.sv-slot');
    if (nxt.dataset.id === it.id) { const o = cur; cur = nxt; nxt = o; } else load(cur, it);
    stop(nxt);
    if (cur.currentTime > 0.05) cur.currentTime = 0;
    showStill(slot, it.id, true);   // round 11 W: the clip's own first frame, when Watch already holds it
    if (cur.parentNode !== slot) slot.append(cur);
    start(cur);
    const n = upNext(); if (n) { load(nxt, n); nxt.muted = true; }
    const bar = layer.host.querySelector('.sv-fill[data-bar="' + ii + '"]');
    if (anim) anim.cancel();
    anim = bar ? bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 1000, fill: 'both' }) : null;
    if (anim) anim.pause();
    const sv = layer.host.querySelector('.sv');
    if (!slide && sv) { slide = sv.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(100%)', opacity: 0.4 }], { duration: 1000, fill: 'both' }); slide.pause(); slide.currentTime = 0; }
  }
  [vd, sb].forEach((v) => v.addEventListener('ended', () => { if (v === cur && !done) step(1); }));
  document.addEventListener('keydown', onKey);
  show(); tick();
  layer.host.tabIndex = -1; layer.host.focus({ preventScroll: true });
  return { close: finish };
}
