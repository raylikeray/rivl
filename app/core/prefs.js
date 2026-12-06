/* Preferences. Theme shares the old app's key (hw:v5:theme: 'system' | 'light' | 'dark') so both apps agree.
   Everything new lives under one key, hw:app:prefs:
     hdr          'a' | 'b' | 'c'   team and player header option (class hdr-a / hdr-b / hdr-c on <html>); ?hdr=b in the address overrides
     hideScores   boolean
     clipSharp    'auto' | 'data' | 'sharp'
     league       the Games strip's league (GAMES and LEAGUES, Settings' Open Games on): 'all' | 'nba' | 'wnba' | 'ncaam' | 'ncaaw'
   apply() puts the theme and header option on <html>: class hdr-a, hdr-b or hdr-c, data-theme="light" or "dark" (resolved from the
   phone when the choice is 'system'), and keeps following the phone. Changes dispatch `rivl:prefs` on document. */

const KEY = 'hw:app:prefs';
const THEME = 'hw:v5:theme';
const DEFAULTS = { hdr: 'a', hideScores: false, clipSharp: 'auto', league: 'all' };

const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

export function all() {
  return { ...DEFAULTS, ...(read(KEY, {}) || {}), theme: read(THEME, 'system') || 'system' };
}
export const get = (k) => all()[k];

export function set(k, v) {
  if (k === 'theme') write(THEME, v);
  else { const cur = read(KEY, {}) || {}; cur[k] = v; write(KEY, cur); }
  apply();
  document.dispatchEvent(new CustomEvent('rivl:prefs', { detail: { key: k, value: v } }));
}

/** remember(k, v): store a choice without the rivl:prefs event (round 6 AA: the Games strip's league, which the address
    already carries, so nothing needs a repaint) */
export function remember(k, v) {
  if (all()[k] === v) return;
  const cur = read(KEY, {}) || {}; cur[k] = v; write(KEY, cur);
}

function override() {
  try { const s = new URLSearchParams(location.search).get('hdr'); return s === 'a' || s === 'b' || s === 'c' ? s : null; } catch (e) { return null; }
}

const dark = () => { try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; } };

/** The resolved theme: 'light' or 'dark'. */
export function theme() {
  const t = get('theme');
  return t === 'dark' || t === 'light' ? t : dark() ? 'dark' : 'light';
}

export function apply() {
  const root = document.documentElement;
  const h = override() || get('hdr');
  for (const k of ['a', 'b', 'c']) root.classList.toggle('hdr-' + k, h === k || (k === 'a' && !['b', 'c'].includes(h)));
  root.dataset.theme = theme();
  root.classList.toggle('hide-scores', !!get('hideScores'));
}

let watching = false;
export function watch() {
  if (watching) return;
  watching = true;
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply); } catch (e) { /* old browser */ }
}
