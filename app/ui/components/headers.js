// Header bands, FotMob's: team and player pages (options A, B, C) and the match header.
//   A  FotMob exactly: team colour band, nav row (back, bell, Follow), 50 logo or 52 photo circle, name 22 bold,
//      subtitle or team chip, tab row in the band with a 3 px underline. Dark mode: neutral #1D1D1D band.
//   B  The same band with the player's photo standing on the tab row's top edge at the right (FotMob's transfer
//      cards use the same cut-out); a team shows its logo large in the same place. Only a clean league render stands
//      free (photo.js cutoutOk); a college photo keeps option A's circle.
//   C  FotMob's scrolled state as the resting state: name in the nav row with a small logo, tabs straight under it. Under
//      the name sits the same second line as A and B (the team chip's logo and name, or the team's record line), so
//      nothing A and B show above the fold is lost; a long name wraps to two lines and the row grows.
//   Team B: the logo stands large and whole at the right, where a player's photo stands (no faint cropped watermark).
// All three are in the markup; html.hdr-a / hdr-b / hdr-c picks one in CSS, so switching needs no repaint.
import { html, nothing } from '../../core/html.js';
import { teamStyle } from '../../ui/color.js';
import { photoStyle, cutoutOk } from '../../ui/photo.js';
import { logo, teamName, rowName, shortName, timeParts } from './util.js';
import { navBar, tabRow, followButton } from './chrome.js';
import { avatar } from './avatar.js';
import { glyph } from './glyphs.js';
import { hides } from '../../core/spoiler.js';
import { showScore } from './games.js';

export function bandShell({ team, title, ident, side = nothing, small, cline = nothing, tabs, selected, onPick, following, onFollow, back, noFollow = false }) {
  const fb = noFollow ? nothing : followButton({ following, onToggle: onFollow, name: title, kind: 'band' });
  return html`<header class="band tc" style=${teamStyle(team)}>
    <div class="band-c">${navBar({ back, title: html`${small}<span class="band-cn">${title}</span>`, actions: [{ icon: 'bell', label: 'Notifications', onClick: () => {} }], trailing: fb })}${cline}</div>
    <div class="band-ab">${navBar({ back, actions: [{ icon: 'bell', label: 'Notifications', onClick: () => {} }], trailing: fb })}
      <div class="band-id">${ident}</div>${side}</div>
    ${tabRow(tabs, selected, { onPick, onBand: true })}
  </header>`;
}

/** teamHeader({team, line, sections, selected, onPick, following, onFollow, back}) */
export function teamHeader({ team, line = null, sections = [], selected = null, onPick = null, following = false, onFollow = null, back = '#today' }) {
  const name = teamName(team);
  return bandShell({ team, title: name, back, following, onFollow, tabs: sections, selected, onPick,
    small: logo(team, 'xs', { onTeam: true, darkBand: true }),
    cline: line ? html`<span class="band-cl">${line}</span>` : nothing,
    ident: html`${logo(team, 'band', { onTeam: true, darkBand: true })}<div class="band-t"><h1 class="band-name">${name}</h1>${line ? html`<p class="band-sub">${line}</p>` : nothing}</div>`,
    side: html`<span class="band-big" aria-hidden="true">${logo(team, 'big', { onTeam: true, darkBand: true })}</span>` });
}

/** playerHeader({player, team, sections, selected, following, onFollow, back}) */
export function playerHeader({ player, team, sections = [], selected = null, onPick = null, following = false, onFollow = null, back = '#today' }) {
  const n = player.name;
  return bandShell({ team, title: n.full, back, following, onFollow, tabs: sections, selected, onPick,
    small: avatar(player, team, 'xs'),
    cline: team ? html`<span class="band-cl">${logo(team, 'xs', { onTeam: true, darkBand: true })}<span>${teamName(team)}</span></span>` : nothing,
    ident: html`<span class="band-av">${avatar(player, team, 'l', { ring: true })}</span><div class="band-t"><h1 class="band-name">${n.full}</h1>
      <p class="band-chip">${logo(team, 'xs', { onTeam: true, darkBand: true })}<span>${teamName(team)}</span></p></div>`,
    side: cutoutOk(player.photo) ? html`<span class="band-photo photo" aria-hidden="true"><img class="shot" src=${player.photo} alt="" width="600" height="436"
      decoding="async" style=${photoStyle('band-b')} @error=${(e) => { e.currentTarget.closest('.band').classList.add('is-nophoto'); }}></span>` : nothing });
}

function mhSide(t, role, g, teamHref, hid = false) {
  return html`<a class=${'mh-team mh-team--' + role} href=${t && t.id && !t.tbd ? (teamHref ? teamHref(t) : `#team/${g.league}/${t.id}`) : null}>
    ${logo(t && !t.tbd ? t : null, 'head')}
<<<<<<< HEAD
    <span class="mh-name">${t && t.tbd ? 'To be decided' : rowName(t)}</span>
    ${t && t.record && !hid ? html`<span class="mh-rec">${t.record}</span>` : nothing}</a>`;
=======
    <span class="mh-name">${shortName(t)}</span>
    ${t && !t.tbd && (t.gender || t.record) ? html`<span class="mh-rec">${[t.gender, t.record].filter(Boolean).join(', ')}</span>` : nothing}</a>`;
>>>>>>> r3-data
}

const OFF_WORDS = { postponed: 'Postponed', cancelled: 'Canceled', suspended: 'Suspended', delayed: 'Delayed' };

/** matchHeader({game, sections, selected, onPick, back, note, line, actions}): FotMob's calm match header. Basketball's
    order: away left, home right, score "away - home". The status sits small above the score (the live clock in red with
    the live mark, "Final", the day before tip), as in the score rows. teamHref(team): where a team's name leads (Unrivaled's
    clubs have their own pages). note: the competition ("NBA Cup - Quarterfinals");
    line: a playoff series only ("BOS leads series 2-1"). The top bar and the tab row are separate pieces that stay pinned
    while the page scrolls (FotMob): when the big score has scrolled away the top bar shows a small one. Takes an RV game
    header or the game model's header. */
export function matchHeader({ game: g, sections = [], selected = null, onPick = null, back = '#today', note = null, line = null, actions = null, teamHref = null }) {
  const live = g.status === 'live', final = g.status === 'final';
  const hid = hides(g);
  let mid, small;
  if (hid) {
    mid = html`<span class=${'mh-st' + (live ? ' is-live' : '')}>${live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}${live ? 'Live' : 'Final'}</span>
      ${showScore(g.id)}`;
    small = live ? 'Live' : 'Final';
    line = null;
  } else if (live || final) {
    const st = live ? (g.clock && g.clock.text) || g.clockText || g.statusText || 'Live' : g.statusText || 'Final';
    mid = html`<span class=${'mh-st' + (live ? ' is-live' : '')}>${live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}${st}</span>
      <span class="mh-score">${g.away.score} - ${g.home.score}</span>`;
    small = `${g.away.score} - ${g.home.score}`;
  } else if (OFF_WORDS[g.status]) {
    mid = html`<span class="mh-st">${(g.start && (g.start.day || g.start.relative)) || ''}</span><span class="mh-score mh-off">${OFF_WORDS[g.status]}</span>`;
    small = OFF_WORDS[g.status];
  } else {
    const t = g.start && !g.start.timeTbd && !g.timeTbd ? timeParts(g.start.time || g.start.timeText) : null;
    mid = html`<span class="mh-st">${(g.start && (g.start.day || g.start.relative)) || g.dayText || ''}</span>
      <span class="mh-score mh-time">${t ? html`${t.digits}<span class="mh-unit">${t.unit}</span>` : 'TBD'}</span>`;
    small = t ? `${t.digits} ${t.unit}` : 'TBD';
  }
  const mini = html`<span class="mh-mini" aria-hidden="true">${logo(g.away && !g.away.tbd ? g.away : null, 'xs')}<span class="mh-mini-s">${small}</span>${logo(g.home && !g.home.tbd ? g.home : null, 'xs')}</span>`;
  return html`<div class="mh-top">${navBar({ back, title: mini, actions: actions || [{ icon: 'share', label: 'Share', onClick: () => {} }, { icon: 'bell', label: 'Notifications', onClick: () => {} }] })}</div>
    <header class="mh">
    ${note ? html`<p class="mh-note"><span>${note}</span></p>` : nothing}
    <div class="mh-row">${mhSide(g.away, 'away', g, teamHref, hid)}<div class="mh-mid">${mid}</div>${mhSide(g.home, 'home', g, teamHref, hid)}</div>
    ${line ? html`<p class="mh-line">${line}</p>` : nothing}
  </header>
  <span class="mh-anchor" aria-hidden="true"></span>
  ${sections.length ? tabRow(sections, selected, { onPick, label: 'Game sections', cls: 'mh-tabs' }) : nothing}`;
}

export { glyph };
