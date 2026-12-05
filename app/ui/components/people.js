// People lists: leader rows and the No. 1 tile, story circles.
import { html, nothing } from '../../core/html.js';
import { teamStyle } from '../../ui/color.js';
import { photoStyle } from '../../ui/photo.js';
import { logo, teamName } from './util.js';
import { avatar } from './avatar.js';

/** leaderRow({rank, player, team, value, unit, href}): rank, face on its team disc, name and full team, value. */
export function leaderRow({ rank, player, team, value, href = null }) {
  const body = html`<span class="ld-rank">${rank}</span>${avatar(player, team, 'm')}
    <span class="ld-text"><span class="ld-name">${player.name.full}</span><span class="ld-team">${teamName(team)}</span></span>
    <span class="ld-val num n-row">${value}</span>`;
  return href ? html`<a class="ld" href=${href}>${body}</a>` : html`<div class="ld">${body}</div>`;
}

/** leaderTop: No. 1 as a photo tile on the team colour, aligned with the rows under it.
    Set A: FotMob's top-player card (name and value left, photo bottom right).
    Set B: MLS feature row (rank and photo left, name and value right). The photo ends at the tile's bottom edge. */
export function leaderTop({ rank = 1, player, team, value, label = null, href = null }) {
  const noPhoto = !player.photo;
  const body = html`
    <span class="lt-wm" aria-hidden="true">${logo(team, 'wm', { onTeam: true })}</span>
    <span class="lt-rank">${rank}</span>
    ${noPhoto ? html`<span class="lt-av">${avatar(player, team, 'xl')}</span>` : html`<span class="lt-photo photo" aria-hidden="true">
      <img class="shot" src=${player.photo} alt="" width="600" height="436" decoding="async" style=${photoStyle('feature')}
        @error=${(e) => { e.currentTarget.closest('.lt').classList.add('is-nophoto'); }}></span>
      <span class="lt-av lt-av--fb">${avatar(player, team, 'xl')}</span>`}
    <span class="lt-text">
      <span class="lt-name"><span>${player.name.first}</span> <span class="lt-last">${[player.name.last, player.name.suffix].filter(Boolean).join(' ')}</span></span>
      <span class="lt-team">${logo(team, 'xs', { onTeam: true })}${teamName(team)}</span>
    </span>
    <span class="lt-val"><span class="num n-fig">${value}</span>${label ? html`<span class="lt-unit">${label}</span>` : nothing}</span>`;
  const c = 'lt tc' + (noPhoto ? ' is-nophoto' : '');
  return href ? html`<a class=${c} style=${teamStyle(team)} href=${href}>${body}</a>` : html`<div class=${c} style=${teamStyle(team)}>${body}</div>`;
}

/** storyCircle({subject, unseen, href}): video only. Unwatched ring 3 px ink, watched 1 px edge. */
export function storyCircle({ name, player = null, team, unseen = true, href = null }) {
  const inner = player ? avatar(player, team, 'l') : html`<span class="st-logo">${logo(team, 'm')}</span>`;
  const body = html`<span class=${'st-ring' + (unseen ? ' is-new' : '')}>${inner}</span><span class="st-name">${name}</span>`;
  return href ? html`<a class="st" href=${href} aria-label=${name + (unseen ? ', new video' : ', video')}>${body}</a>`
    : html`<div class="st">${body}</div>`;
}
