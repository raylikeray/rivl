// Faces, FotMob's: a headshot in a circle on a light neutral disc (white ring on a band). No photo, or a failed one:
// the initials, else the jersey number, else the team logo. Never a broken image: a failed picture hides itself.
import { html, nothing } from '../../core/html.js';
import { photoStyle, noPhoto } from '../../ui/photo.js';
import { logo } from './util.js';

const hideOnError = (e) => { e.currentTarget.hidden = true; };

/** Initials from a name object ({initials, first, last, full}) or a plain string. */
export function initialsOf(name) {
  if (!name) return '';
  if (typeof name === 'object' && name.initials) return String(name.initials).slice(0, 3);
  const full = typeof name === 'string' ? name : name.full || [name.first, name.last].filter(Boolean).join(' ');
  const w = String(full || '').replace(/\b(Jr|Sr|II|III|IV)\.?$/i, '').trim().split(/\s+/).filter(Boolean);
  return w.length > 1 ? (w[0][0] + w[w.length - 1][0]).toUpperCase() : w.length ? w[0].slice(0, 2).toUpperCase() : '';
}

function face(player, team) {
  const ini = player ? initialsOf(player.name) : '';
  if (ini) return html`<span class="face" aria-hidden="true"><span class="face-num face-ini">${ini}</span></span>`;
  const f = noPhoto(player);
  return f.kind === 'number'
    ? html`<span class="face" aria-hidden="true"><span class="face-num">${f.text}</span></span>`
    : html`<span class="face" aria-hidden="true">${logo(team, 'xs')}</span>`;
}

/** avatar(player, team, 'xs'|'s'|'m'|'l'|'xl', {ring, cover}): 22, 26, 40, 52, 64. cover (round 12): a framed photo
    with its own background (ESPN's coach headshots), filling the disc instead of standing in it as a cut-out does. */
export function avatar(player, team, size = 'm', { ring = false, cover = false } = {}) {
  return html`<span class=${'av av--' + size + (ring ? ' av--ring' : '') + ' photo'}>${player && player.photo
    ? (cover ? html`<img class="shot shot--cover" src=${player.photo} alt="" loading="lazy" decoding="async" @error=${hideOnError}>`
      : html`<img class="shot" src=${player.photo} alt="" width="600" height="436" loading="lazy" decoding="async" style=${photoStyle('disc')} @error=${hideOnError}>`)
    : nothing}${face(player, team)}</span>`;
}
