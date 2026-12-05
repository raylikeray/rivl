// Stages: the one full-bleed surface per screen that holds the answer. The content sheet rides 24 px up over it.
//   gameStage    neutral, follows the theme. Equal logos, both scores in the numeral face, team colour only in
//                the win chance bar and the winner's caret.
//   teamStage    team colour identity band with the pinned pills on it.
//   playerStage  Set A: FotMob band with a circle photo. Set B: MLS photo standing on the pills band.
// Both sets are rendered in the markup; html.set-a / html.set-b shows one (CSS), so a variant switch needs no repaint.
import { html, nothing } from '../../core/html.js';
import { teamStyle, gameColors, sideStyle } from '../../ui/color.js';
import { photoStyle } from '../../ui/photo.js';
import { icon, logo, timeParts, teamName, rowName } from './util.js';
import { topBar, profilePills, followButton } from './chrome.js';
import { avatar } from './avatar.js';
import { winChance } from './chance.js';

function gameSide(t, role, g, colors) {
  const final = g.status === 'final';
  const other = role === 'home' ? g.away : g.home;
  const lost = final && other && other.winner;
  return html`<div class=${'gs-team gs-' + role + (lost ? ' is-lost' : '')}>
    ${logo(t && !t.tbd ? t : null, 'l', { dim: lost })}
    <span class="gs-name">${t && t.tbd ? 'To be decided' : rowName(t)}</span>
    ${t && t.record ? html`<span class="gs-rec">${t.record}</span>` : nothing}
  </div>`;
}

function gameMiddle(g, colors) {
  const live = g.status === 'live';
  const final = g.status === 'final';
  if (live || final) {
    const a = g.away, h = g.home;
    const dimA = final ? !a.winner : a.score < h.score;
    const dimH = final ? !h.winner : h.score < a.score;
    return html`<div class="gs-mid">
      <div class="gs-score">
        <span class="gs-caret gs-caret--a tc" style=${sideStyle(colors, 'away')}>${final && a.winner ? icon('caret-right', { fill: true, size: 'xs' }) : nothing}</span>
        <span class=${'num n-xl gs-n' + (dimA ? ' is-dim' : '')}>${a.score}</span>
        <span class="num n-fig gs-sep" aria-hidden="true">-</span>
        <span class=${'num n-xl gs-n' + (dimH ? ' is-dim' : '')}>${h.score}</span>
        <span class="gs-caret gs-caret--h tc" style=${sideStyle(colors, 'home')}>${final && h.winner ? icon('caret-left', { fill: true, size: 'xs' }) : nothing}</span>
      </div>
      ${live ? html`<span class="gs-status is-live" data-live><span class="dot" aria-hidden="true"></span>${g.clock ? g.clock.text : 'Live'}</span>`
        : html`<span class="gs-status">${g.statusText || 'Final'}</span>`}
    </div>`;
  }
  const t = g.start && !g.start.timeTbd ? timeParts(g.start.time) : null;
  return html`<div class="gs-mid">
    ${t ? html`<span class="gs-time"><span class="num n-xl">${t.digits}</span><span class="unit">${t.unit}</span></span>` : html`<span class="gs-status">Time TBD</span>`}
    <span class="gs-status">${g.status === 'pre' ? (g.start ? g.start.day : '') : g.statusText}</span>
  </div>`;
}

/** gameStage({game, sections, selected, onPick, back, following, onFollow}) */
export function gameStage({ game: g, winChance: wc = null, sections = [], selected = null, onPick = null, back = '#today', meta = null }) {
  const colors = gameColors(g.home, g.away);
  const chance = wc || g.winChance;
  return html`<header class="stage stage--game">
    ${topBar({ back, title: `${g.away.abbr || g.away.short} ${g.status === 'pre' ? 'at' : g.away.score + ' - ' + g.home.score} ${g.home.abbr || g.home.short}` })}
    <div class="gs">${gameSide(g.away, 'away', g, colors)}${gameMiddle(g, colors)}${gameSide(g.home, 'home', g, colors)}</div>
    ${meta ? html`<p class="gs-meta">${meta}</p>` : nothing}
    ${chance && g.status !== 'final' ? html`<div class="gs-chance">${winChance({ home: g.home, away: g.away, chance, colors })}</div>` : nothing}
    ${sections.length ? profilePills(sections, selected, onPick) : nothing}
  </header>`;
}

/** teamStage({team, line, record, sections, selected, following, onFollow}) */
export function teamStage({ team, line = null, record = null, sections = [], selected = null, onPick = null, following = false, onFollow = null, back = '#today' }) {
  return html`<header class="stage stage--team tc" style=${teamStyle(team)}>
    <span class="stage-wm" aria-hidden="true">${logo(team, 'wm', { onTeam: true })}</span>
    ${topBar({ back, title: teamName(team), trailing: followButton({ following, onToggle: onFollow, name: teamName(team) }) })}
    <div class="ts">
      ${logo(team, 'xl', { onTeam: true })}
      <div class="ts-id">
        <h1 class="ts-name t-title">${teamName(team)}</h1>
        ${line ? html`<p class="ts-line">${line}</p>` : nothing}
      </div>
      ${record ? html`<p class="ts-rec"><span class="num n-fig">${record}</span></p>` : nothing}
    </div>
    <div class="stage-band">${profilePills(sections, selected, onPick)}</div>
  </header>`;
}

/** playerStage({player, team, line, sections, selected, following, onFollow}) */
export function playerStage({ player, team, line = null, sections = [], selected = null, onPick = null, following = false, onFollow = null, back = '#today' }) {
  const name = player.name;
  return html`<header class="stage stage--player tc" style=${teamStyle(team)}>
    <span class="stage-wm" aria-hidden="true">${logo(team, 'wm', { onTeam: true })}</span>
    ${topBar({ back, title: name.full, trailing: followButton({ following, onToggle: onFollow, name: name.full }) })}
    ${player.photo ? html`<span class="ps-photo photo" aria-hidden="true"><img class="shot" src=${player.photo} alt="" width="600" height="436"
      fetchpriority="high" decoding="async" style=${photoStyle('stage-b')} @error=${(e) => { e.currentTarget.closest('.stage').classList.add('is-nophoto'); }}></span>` : nothing}
    <div class="ps">
      <span class="ps-av">${avatar(player, team, 'xl')}</span>
      <div class="ps-id">
        <h1 class="ps-name t-title"><span class="ps-first">${name.first}</span> <span class="ps-last">${[name.last, name.suffix].filter(Boolean).join(' ')}</span></h1>
        <p class="ps-team">${logo(team, 'xs', { onTeam: true })}<span>${teamName(team)}</span></p>
        ${line ? html`<p class="ps-line">${line}</p>` : nothing}
      </div>
    </div>
    <div class="stage-band">${profilePills(sections, selected, onPick)}</div>
  </header>`;
}
