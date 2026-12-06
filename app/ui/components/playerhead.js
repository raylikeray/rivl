// Player header, Option A (round 4, approved Dec 6): the whole band in the team's colour, the cut-out photo large at the
// right (not a circle), first name small over the last name large, position and number, the team chip, then the season
// line (PTS, REB, AST, FG%) with the RIVL rating badge at its end, and the tabs on a darker strip. Round 5: nothing
// faded sits behind the player (the ghosted jersey number is gone; the number stays in the line under the name).
// rating: {text, href, onClick} or null.
// Fallbacks: a photo that is not a clean cut-out (college, Unrivaled) or no photo at all stands in a large disc (photo,
// initials, number or logo: avatar's own order) and the ghosted number is hidden; a cut-out that fails to load switches
// to that disc. No team colour:
// color.js gives the neutral band. A light team colour takes black ink (color.js) and a lighter strip.
import { html, nothing } from '../../core/html.js';
import { teamStyle, teamColors } from '../../ui/color.js';
import { cutoutOk } from '../../ui/photo.js';
import { logo, teamName } from './util.js';
import { navBar, tabRow, followButton } from './chrome.js';
import { avatar } from './avatar.js';

/** playerHeaderA({player, team, position, number, stats:[{label, text}], sections, selected, onPick, following, onFollow, back})
    player: the kit's face shape ({name:{full, first, last}, photo, jersey}). */
export function playerHeaderA({ player, team = null, position = null, number = null, stats = [], sections = [], selected = null, onPick = null, following = false, onFollow = null, back = '#today', noFollow = false, rating = null }) {
  const n = player.name || {};
  const last = n.last || n.full || '', first = n.last ? n.first : null;
  const cut = cutoutOk(player.photo);
  const c = teamColors(team);
  const light = !!(c && c.light.inkName === 'black');
  const num = number ? String(number).replace(/[^0-9]/g, '') : '';
  const size = last.length > 15 ? ' is-xlong' : last.length > 9 ? ' is-long' : '';
  const fb = noFollow ? nothing : followButton({ following, onToggle: onFollow, name: n.full || last, kind: 'band' });
  const noCut = (e) => { e.currentTarget.hidden = true; e.currentTarget.closest('.pha').classList.add('is-nocut'); };
  return html`<header class=${'pha tc' + (cut ? '' : ' is-nocut') + (light ? ' is-lightink' : '') + (team && c ? '' : ' is-noteam')} style=${teamStyle(team)}>
    ${navBar({ back, actions: [{ icon: 'bell', label: 'Notifications', onClick: () => {} }], trailing: fb })}
    <div class="pha-id">
      <div class="pha-tx">
        <h1 class=${'pha-name' + size} aria-label=${n.full || last}>${first ? html`<span class="pha-fn">${first}</span>` : nothing}<span class="pha-ln">${[last, n.suffix].filter(Boolean).join(' ')}</span></h1>
        ${position || num ? html`<p class="pha-meta">${[position, num ? '#' + num : null].filter(Boolean).join(' · ')}</p>` : nothing}
        ${team ? html`<a class="pha-chip" href=${team.href || null}>${logo(team, 'xs', { onTeam: true })}<span>${teamName(team)}</span></a>` : nothing}
      </div>
      ${cut ? html`<span class="pha-cut" aria-hidden="true"><img src=${player.photo} alt="" width="600" height="436" decoding="async" @error=${noCut}></span>` : nothing}
      <span class="pha-disc" aria-hidden="true">${avatar(player, team, 'xl', { ring: true })}</span>
    </div>
    <div class="pha-foot">
      ${stats.length || rating ? html`<div class="pha-line">${stats.length ? html`<dl class="pha-qs">${stats.map((s) => html`<div><dd>${s.text}</dd><dt>${s.label}</dt></div>`)}</dl>` : nothing}
        ${rating ? html`<a class="pha-rv" href=${rating.href} data-rating-badge aria-label=${'RIVL rating ' + rating.text + ', how it is built'} @click=${rating.onClick}><b>${rating.text}</b><span>RIVL</span></a>` : nothing}</div>` : nothing}
      ${sections.length ? tabRow(sections, selected, { onPick, onBand: true }) : nothing}
    </div>
  </header>`;
}
