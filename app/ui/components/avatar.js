// Faces. A headshot always sits on its team colour and ends at a circle or a real edge (photo.js).
// With no photo, or when the photo fails, the disc shows the jersey number in the numeral face, else the team logo.
import { html, nothing } from '../../core/html.js';
import { teamStyle } from '../../ui/color.js';
import { photoStyle, noPhoto } from '../../ui/photo.js';
import { logo } from './util.js';

const hideOnError = (e) => { e.currentTarget.hidden = true; };

function face(player, team, logoSize) {
  const f = noPhoto(player);
  return f.kind === 'number'
    ? html`<span class="face" aria-hidden="true"><span class="face-num num">${f.text}</span></span>`
    : html`<span class="face" aria-hidden="true">${logo(team, logoSize, { onTeam: true })}</span>`;
}

function img(player, kind, size) {
  if (!player || !player.photo) return nothing;
  return html`<img class="shot" src=${player.photo} alt="" width="600" height="436" loading="lazy" decoding="async"
    style=${photoStyle(kind)} @error=${hideOnError} data-size=${size}>`;
}

/** avatar(player, team, 's'|'m'|'l'|'xl'): a circle on the team colour. */
export function avatar(player, team, size = 'm') {
  const logoSize = size === 'xl' ? 'm' : size === 'l' ? 's' : 'xs';
  return html`<span class=${'av av--' + size + ' tc photo'} style=${teamStyle(team)}>${img(player, 'disc', size)}${face(player, team, logoSize)}</span>`;
}

/** photoTile: the MLS roster card. Team colour, photo standing behind a deeper name band, one line under the name. */
export function photoTile({ player, team, line = null, href = null, small = false, mark = true }) {
  const kind = small ? 'tile-sm' : 'tile';
  const name = player.name;
  const body = html`
    ${mark && team && team.logo ? html`<span class="tile-wm" aria-hidden="true">${logo(team, 'xl', { onTeam: true })}</span>` : nothing}
    <span class="tile-photo photo">${img(player, kind, kind)}${face(player, team, 'l')}</span>
    <span class="tile-band">
      <span class="tile-name">${name.short || name.full}</span>
      ${line ? html`<span class="tile-line">${line}</span>` : nothing}
    </span>`;
  const c = `tile${small ? ' tile--sm' : ''} tc`;
  return href
    ? html`<a class=${c} style=${teamStyle(team)} href=${href} aria-label=${name.full}>${body}</a>`
    : html`<div class=${c} style=${teamStyle(team)}>${body}</div>`;
}

/** playerCircle: Set A's face for a strip (My players). A large circle with the name and one line under it. */
export function playerCircle({ player, team, line = null, live = false, href = null }) {
  const body = html`${avatar(player, team, 'xl')}
    <span class="pc-name">${player.name.short || player.name.full}</span>
    ${line ? html`<span class=${'pc-line' + (live ? ' is-live' : '')}>${live ? html`<span class="dot" aria-hidden="true"></span>` : nothing}${line}</span>` : nothing}`;
  return href ? html`<a class="pc" href=${href} aria-label=${player.name.full}>${body}</a>` : html`<div class="pc">${body}</div>`;
}
