// Header bands, FotMob's: team and player pages (options A, B, C) and the match header.
//   A  FotMob exactly: team colour band, nav row (back, bell, Follow), 50 logo or 52 photo circle, name 22 bold,
//      subtitle or team chip, tab row in the band with a 3 px underline. Dark mode: neutral #1D1D1D band.
//   B  The same band with the player's photo standing on the tab row's top edge at the right (FotMob's transfer
//      cards use the same cut-out); a team shows its logo large in the same place.
//   C  FotMob's scrolled state as the resting state: name in the nav row with a small logo, tabs straight under it.
// All three are in the markup; html.hdr-a / hdr-b / hdr-c picks one in CSS, so switching needs no repaint.
import { html, nothing } from '../../core/html.js';
import { teamStyle } from '../../ui/color.js';
import { photoStyle } from '../../ui/photo.js';
import { logo, teamName, rowName, timeParts } from './util.js';
import { navBar, tabRow, followButton } from './chrome.js';
import { avatar } from './avatar.js';
import { glyph } from './glyphs.js';

export function bandShell({ team, title, ident, side = nothing, small, tabs, selected, onPick, following, onFollow, back, noFollow = false }) {
  const fb = noFollow ? nothing : followButton({ following, onToggle: onFollow, name: title, kind: 'band' });
  return html`<header class="band tc" style=${teamStyle(team)}>
    <div class="band-c">${navBar({ back, title: html`${small}<span>${title}</span>`, actions: [{ icon: 'bell', label: 'Notifications', onClick: () => {} }], trailing: fb })}</div>
    <div class="band-ab">${navBar({ back, actions: [{ icon: 'bell', label: 'Notifications', onClick: () => {} }], trailing: fb })}
      <div class="band-id">${ident}</div>${side}</div>
    ${tabRow(tabs, selected, { onPick, onBand: true })}
  </header>`;
}

/** teamHeader({team, line, sections, selected, onPick, following, onFollow, back}) */
export function teamHeader({ team, line = null, sections = [], selected = null, onPick = null, following = false, onFollow = null, back = '#today' }) {
  const name = teamName(team);
  return bandShell({ team, title: name, back, following, onFollow, tabs: sections, selected, onPick,
    small: logo(team, 'xs', { onTeam: true }),
    ident: html`${logo(team, 'band', { onTeam: true })}<div class="band-t"><h1 class="band-name">${name}</h1>${line ? html`<p class="band-sub">${line}</p>` : nothing}</div>`,
    side: html`<span class="band-big" aria-hidden="true">${logo(team, 'big', { onTeam: true })}</span>` });
}

/** playerHeader({player, team, sections, selected, following, onFollow, back}) */
export function playerHeader({ player, team, sections = [], selected = null, onPick = null, following = false, onFollow = null, back = '#today' }) {
  const n = player.name;
  return bandShell({ team, title: n.full, back, following, onFollow, tabs: sections, selected, onPick,
    small: avatar(player, team, 'xs'),
    ident: html`<span class="band-av">${avatar(player, team, 'l', { ring: true })}</span><div class="band-t"><h1 class="band-name">${n.full}</h1>
      <p class="band-chip">${logo(team, 'xs', { onTeam: true })}<span>${teamName(team)}</span></p></div>`,
    side: player.photo ? html`<span class="band-photo photo" aria-hidden="true"><img class="shot" src=${player.photo} alt="" width="600" height="436"
      decoding="async" style=${photoStyle('band-b')} @error=${(e) => { e.currentTarget.closest('.band').classList.add('is-nophoto'); }}></span>` : nothing });
}

function mhSide(t, role, g) {
  const lost = g.status === 'final' && t && !t.winner;
  return html`<a class=${'mh-team' + (lost ? ' is-lost' : '')} href=${t && t.id ? `#team/${g.league}/${t.id}` : null}>
    ${logo(t && !t.tbd ? t : null, 'head')}
    <span class="mh-name">${t && t.tbd ? 'To be decided' : rowName(t)}</span>
    ${t && t.record ? html`<span class="mh-rec">${t.record}</span>` : nothing}</a>`;
}

/** matchHeader({game, sections, selected, onPick, back, note}): FotMob's calm match header, home left. */
export function matchHeader({ game: g, sections = [], selected = null, onPick = null, back = '#today', note = null }) {
  const live = g.status === 'live', final = g.status === 'final';
  let mid;
  if (live || final) {
    mid = html`<span class="mh-score">${g.home.score} - ${g.away.score}</span>
      <span class=${'mh-st' + (live ? ' is-live' : '')}>${live ? (g.clock ? g.clock.text : 'Live') : g.statusText || 'Final'}</span>`;
  } else {
    const t = g.start && !g.start.timeTbd ? timeParts(g.start.time) : null;
    mid = html`<span class="mh-score mh-time">${t ? html`${t.digits}<span class="mh-unit">${t.unit}</span>` : 'TBD'}</span>
      <span class="mh-st">${g.status === 'pre' ? (g.start && g.start.day) || '' : g.statusText}</span>`;
  }
  return html`<header class="mh">
    ${navBar({ back, actions: [{ icon: 'share', label: 'Share', onClick: () => {} }, { icon: 'bell', label: 'Notifications', onClick: () => {} }] })}
    ${note ? html`<p class="mh-note"><span>${note}</span></p>` : nothing}
    <div class="mh-row">${mhSide(g.home, 'home', g)}<div class="mh-mid">${mid}</div>${mhSide(g.away, 'away', g)}</div>
    ${tabRow(sections, selected, { onPick })}
  </header>`;
}

export { glyph };
