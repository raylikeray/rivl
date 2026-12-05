/* Preferences. Theme shares the old app's key (hw:v5:theme: 'system' | 'light' | 'dark') so both apps agree.
   Everything new lives under one key, hw:app:prefs:
     set          'a' | 'b'   design variant (class set-a / set-b on <html>); ?set=a or ?set=b in the address overrides
     hideScores   boolean
     clipSharp    'auto' | 'data' | 'sharp'
     league       today's league pill: 'all' | 'nba' | 'wnba' | 'ncaam' | 'ncaaw'
   apply() puts the theme and variant on <html>: class set-a or set-b, data-theme="light" or "dark" (resolved from the
   phone when the choice is 'system'), and keeps following the phone. Changes dispatch `rivl:prefs` on document. */

const KEY = 'hw:app:prefs';
const THEME = 'hw:v5:theme';
const DEFAULTS = { set: 'a', hideScores: false, clipSharp: 'auto', league: 'all' };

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

function override() {
  try { const s = new URLSearchParams(location.search).get('set'); return s === 'a' || s === 'b' ? s : null; } catch (e) { return null; }
}

const dark = () => { try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; } };

/** The resolved theme: 'light' or 'dark'. */
export function theme() {
  const t = get('theme');
  return t === 'dark' || t === 'light' ? t : dark() ? 'dark' : 'light';
}

export function apply() {
  const root = document.documentElement;
  const s = override() || get('set');
  root.classList.toggle('set-a', s !== 'b');
  root.classList.toggle('set-b', s === 'b');
  root.dataset.theme = theme();
  root.classList.toggle('hide-scores', !!get('hideScores'));
}

let watching = false;
export function watch() {
  if (watching) return;
  watching = true;
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply); } catch (e) { /* old browser */ }
}
