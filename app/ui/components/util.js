// Shared pieces for components: icons, logos, team colour hooks, number formats.
import { html, nothing } from '../../core/html.js';
import { teamStyle, teamColors } from '../../ui/color.js';

// Address of the sprite, relative to the page (app/index.html and app/kit.html both live in app/).
export const SPRITE = 'ui/icons.svg';

/** icon('star', {fill, size: 's'|'m'|'l'|'xs', label}) */
export function icon(name, { fill = false, size = 'm', label = null } = {}) {
  const href = `${SPRITE}#ph-${name}${fill ? '-fill' : ''}`;
  const c = `ico${size === 'm' ? '' : ' ico--' + size}`;
  return label
    ? html`<svg class=${c} role="img" aria-label=${label}><use href=${href}></use></svg>`
    : html`<svg class=${c} aria-hidden="true"><use href=${href}></use></svg>`;
}

/** The inline style for a team surface, and its class hook. Use: class="tc ..." style=${teamStyle(team)} */
export const tc = (team) => teamStyle(team);

/** Which logo art suits a team-colour surface: the dark-page art when the ink is white. */
export function logoOnTeam(team) {
  const c = teamColors(team);
  if (c && c.light.inkName === 'black') return team.logo;
  return team.logoDark || team.logo;
}

/** A logo straight on the surface: no box, no ring. Equal slot sizes; the art is contained. */
export function logo(team, size = 's', { onTeam = false, dim = false } = {}) {
  if (!team) return html`<span class=${'logo logo--' + size} aria-hidden="true"></span>`;
  const src = onTeam ? logoOnTeam(team) : team.logo;
  const dark = onTeam ? null : team.logoDark;
  // A failed dark-page or on-colour logo falls back to the light art once, then hides.
  const fallback = (e) => {
    const img = e.currentTarget;
    if (!img.dataset.fb && team.logo && img.getAttribute('src') !== team.logo) { img.dataset.fb = '1'; img.src = team.logo; }
    else img.hidden = true;
  };
  const hide = (e) => { e.currentTarget.hidden = true; };
  return html`<span class=${'logo logo--' + size + (dim ? ' is-dim' : '')} aria-hidden="true">${src
    ? html`<img class="logo-l" src=${src} alt="" loading="lazy" decoding="async" @error=${onTeam ? fallback : hide}>${dark
      ? html`<img class="logo-d" src=${dark} alt="" loading="lazy" decoding="async" @error=${hide}>` : nothing}`
    : nothing}</span>`;
}

/** Split "7:30 PM" into digits and unit (FotMob stacks them in two lines). */
export function timeParts(text) {
  const m = /^(\d{1,2}:\d{2})\s*(AM|PM)$/i.exec(text || '');
  return m ? { digits: m[1], unit: m[2].toUpperCase() } : null;
}

/** Per-game figures always carry one decimal. */
export const perGame = (v) => (v == null || Number.isNaN(+v) ? '-' : (+v).toFixed(1));

/** A whole-number win chance. */
export const pct = (v) => (v == null ? '-' : `${Math.round(v)}%`);

/** 1st, 2nd, 3rd ... */
export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** A team's printed name: displayName, which carries Men or Women for a college. */
export const teamName = (t) => (t ? t.displayName || t.name || t.short : 'To be decided');

/** The label for a team inside a game: the nickname for a pro team ("Lakers"), the school with Men or Women for a
    college ("USC Women"), so a men's and a women's team can never be mistaken. */
export const rowName = (t) => (!t ? 'To be decided' : t.gender ? t.displayName || t.name : t.short || t.displayName || t.name);
