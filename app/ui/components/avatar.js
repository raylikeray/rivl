// Faces, FotMob's: a headshot in a circle on a light neutral disc (white ring on a band). No photo, or a failed one:
// the jersey number, else the team logo, never initials.
import { html, nothing } from '../../core/html.js';
import { photoStyle, noPhoto } from '../../ui/photo.js';
import { logo } from './util.js';

const hideOnError = (e) => { e.currentTarget.hidden = true; };

function face(player, team) {
  const f = noPhoto(player);
  return f.kind === 'number'
    ? html`<span class="face" aria-hidden="true"><span class="face-num">${f.text}</span></span>`
    : html`<span class="face" aria-hidden="true">${logo(team, 'xs')}</span>`;
}

/** avatar(player, team, 'xs'|'s'|'m'|'l'|'xl', {ring}): 22, 26, 40, 52, 64. */
export function avatar(player, team, size = 'm', { ring = false } = {}) {
  return html`<span class=${'av av--' + size + (ring ? ' av--ring' : '') + ' photo'}>${player && player.photo
    ? html`<img class="shot" src=${player.photo} alt="" width="600" height="436" loading="lazy" decoding="async" style=${photoStyle('disc')} @error=${hideOnError}>`
    : nothing}${face(player, team)}</span>`;
}

/** playerCircle: one face in a sideways row (My players): circle, name, one line (live in red). */
export function playerCircle({ player, team, line = null, live = false, href = null, game = null }) {
  const body = html`${avatar(player, team, 'xl')}
    <span class="pc-name">${typeof player.name === 'string' ? player.last || player.short || player.name : player.name.last || player.name.short || player.name.full}</span>
    ${line ? html`<span class=${'pc-line' + (live ? ' is-live' : '')}>${line}</span>` : nothing}`;
  const full = typeof player.name === 'string' ? player.name : player.name.full;
  return href ? html`<a class="pc" href=${href} data-game=${game} aria-label=${full + (line ? ', ' + line : '')}>${body}</a>` : html`<div class="pc">${body}</div>`;
}
