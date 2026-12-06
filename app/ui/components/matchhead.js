// The game header (round 4, approved mockup 7): both teams' colours behind the score, blended through a dark seam so two
// colours never touch; a clock pill above the score (red while live, grey when final, quiet before tip); scoring by
// period under it; the tab row in the same band. The band is dark in both themes and every word on it is white:
//   - a team colour is mixed into the dark base (color.js already holds white ink at 4.5:1 on its fill; a light identity
//     colour such as yellow, which takes black ink elsewhere, is mixed deeper: class is-bright)
//   - two teams whose colours are too close (color.js gameColors, the pair rule): the away side takes its alternate, or
//     goes neutral grey when it has none (classes is-alt-l / is-alt-d, per theme)
//   - before tip the colours are turned down (gh--pre), so a game that has not started stays calm
// The top bar, the header and the tab row are three pieces (the bar and the tabs stay pinned while the page scrolls); each
// draws the same sideways blend, so they read as one band. Round 5: the header adds a soft pool of each team's colour
// behind its logo and a darker centre behind the score; both fade to nothing at the header's edges, so the pieces match
// where they meet. Logos sit at the outer edges with the name under each, the score between them.
import { html, nothing } from '../../core/html.js';
import { gameColors, teamColors, sideStyle } from '../../ui/color.js';
import { logo, shortName, timeParts } from './util.js';
import { navBar, tabRow } from './chrome.js';
import { hides } from '../../core/spoiler.js';
import { showScore } from './games.js';

const bright = (t) => { const c = teamColors(t); return !!(c && c.light.inkName === 'black'); };

/** The blend layer for one piece of the band: one opaque paint. The outer element carries the away team's colours, the
    inner one the home team's, and the inner one draws both (game.css). One paint, not a stack of see-through layers:
    stacked layers that end on a part pixel (pixel density 2.625) each cover it in part and leave a dark line. */
export function blend(away, home) {
  const c = gameColors(home, away);
  const a = 'gh-bg gh-c--a' + (away ? ' tc' : ' is-none') + (bright(away) ? ' is-bright' : '') + (c.note.light !== 'own' ? ' is-alt-l' : '') + (c.note.dark !== 'own' ? ' is-alt-d' : '');
  const b = 'gh-c gh-c--b' + (home ? ' tc' : ' is-none') + (bright(home) ? ' is-bright' : '');
  return html`<span class=${a} style=${sideStyle(c, 'away')} aria-hidden="true"><i class=${b} style=${sideStyle(c, 'home')}></i></span>`;
}

function side(t, role, g, teamHref, hid) {
  const real = t && !t.tbd;
  const rec = real && !hid ? t.record : null;
  const where = real && !t.gender && !g.neutral ? (role === 'away' ? 'Away' : 'Home') : null;
  return html`<a class=${'mh-team mh-team--' + role} href=${real && t.id ? (teamHref ? teamHref(t) : `#team/${g.league}/${t.id}`) : null}>
    <span class="gh-lg">${logo(real ? t : null, 'head', { onTeam: true, darkBand: true })}</span>
    <span class="mh-name">${shortName(t)}</span>
    ${real && (t.gender || rec || where) ? html`<span class="mh-sub">${t.gender || rec ? html`<span class="mh-rec">${[t.gender, rec].filter(Boolean).join(', ')}</span>` : nothing}${where
      ? html`<span class="mh-ha">${rec ? ' · ' : ''}${where}</span>` : nothing}</span>` : nothing}</a>`;
}

/* scoring by period, in the band; the period being played is lit */
function periodTable(p, cur) {
  const lab = (l) => String(l).replace(/^Q(\d)$/, '$1').replace(/^(\d)H$/, '$1');
  const row = (s) => html`<tr><th scope="row" class="ls-t">${s.team.abbr || s.team.short}</th>${s.cells.map((v, i) => html`<td class=${cur === i + 1 ? 'is-cur' : null}>${v == null ? '' : v}</td>`)}<td class="ls-tot">${s.total == null ? '' : s.total}</td></tr>`;
  return html`<div class="ls mh-ls"><table aria-label="Scoring by period">
    <thead><tr><th scope="col" class="ls-t"><span class="vh">Team</span></th>${p.labels.map((l, i) => html`<th scope="col" class=${cur === i + 1 ? 'is-cur' : null}>${lab(l)}</th>`)}</tr></thead>
    <tbody>${row(p.away)}${row(p.home)}</tbody></table></div>`;
}

const OFF_WORDS = { postponed: 'Postponed', cancelled: 'Canceled', suspended: 'Suspended', delayed: 'Delayed' };

/** matchHeader({game, sections, selected, onPick, back, note, line, actions, teamHref, periods, place}).
    game: an RV game header or the game model's header. periods: the game model's scoring by period (shown in the band once
    the game is on, unless scores are hidden). place: the small line in the top bar ("NBA · Moda Center"). */
export function matchHeader({ game: g, sections = [], selected = null, onPick = null, back = '#today', note = null, line = null, actions = null, teamHref = null, periods = null, place = null }) {
  const live = g.status === 'live', final = g.status === 'final';
  const hid = hides(g);
  const state = live ? 'live' : final ? 'final' : 'pre';
  const dot = html`<span class="gh-dot" aria-hidden="true"></span>`;
  let mid, small;
  if (hid) {
    mid = html`<span class=${'mh-st gh-pill' + (live ? ' is-live' : '')}>${live ? dot : nothing}${live ? 'Live' : 'Final'}</span>${showScore(g.id)}`;
    small = live ? 'Live' : 'Final';
    line = null; periods = null;
  } else if (live || final) {
    const st = live ? g.pillText || (g.clock && g.clock.text) || g.clockText || g.statusText || 'Live' : g.statusText || 'Final';
    const lo = (k) => (final && g[k] && g[k].winner === false && g[k === 'away' ? 'home' : 'away'] && g[k === 'away' ? 'home' : 'away'].winner ? ' is-lo' : '');
    mid = html`<span class=${'mh-st gh-pill' + (live ? ' is-live' : '')}>${live ? dot : nothing}${st}</span>
      <span class="mh-score"><span class=${'gh-n' + lo('away')}>${g.away.score}</span><span class="gh-dash"> - </span><span class=${'gh-n' + lo('home')}>${g.home.score}</span></span>`;
    small = `${g.away.score} - ${g.home.score}`;
  } else if (OFF_WORDS[g.status]) {
    mid = html`<span class="mh-st gh-pill">${(g.start && (g.start.day || g.start.relative)) || OFF_WORDS[g.status]}</span><span class="mh-score mh-off">${OFF_WORDS[g.status]}</span>`;
    small = OFF_WORDS[g.status];
    periods = null;
  } else {
    const t = g.start && !g.start.timeTbd && !g.timeTbd ? timeParts(g.start.time || g.start.timeText) : null;
    mid = html`<span class="mh-st gh-pill">${(g.start && (g.start.day || g.start.relative)) || g.dayText || 'Upcoming'}</span>
      <span class="mh-score mh-time">${t ? html`${t.digits}<span class="mh-unit">${t.unit}</span>` : 'TBD'}</span>`;
    small = t ? `${t.digits} ${t.unit}` : 'TBD';
    periods = null;
  }
  const A = g.away && !g.away.tbd ? g.away : null, H = g.home && !g.home.tbd ? g.home : null;
  const bg = () => blend(A, H);
  const mini = html`<span class="gh-title">${place ? html`<span class="mh-place">${place}</span>` : nothing}<span class="mh-mini" aria-hidden="true">${logo(A, 'xs', { onTeam: true, darkBand: true })}<span class="mh-mini-s">${small}</span>${logo(H, 'xs', { onTeam: true, darkBand: true })}</span></span>`;
  /* round 5: one sticky backing sits behind the pinned bar and tab row, and the header's own paint laps under both, so no
     gap between the pieces can show the page behind at any scroll position or pixel density */
  return html`<span class=${'gh-back gh-p gh--' + state + (sections.length ? '' : ' gh-back--bar')} aria-hidden="true">${bg()}</span>
    <div class=${'mh-top gh-p gh--' + state}>${bg()}${navBar({ back, title: mini, actions: actions || [{ icon: 'bell', label: 'Notifications', onClick: () => {} }] })}</div>
    <header class=${'mh gh-p gh--' + state}>${bg()}
    ${note ? html`<p class="mh-note"><span>${note}</span></p>` : nothing}
    <div class="mh-row">${side(g.away, 'away', g, teamHref, hid)}<div class="mh-mid">${mid}</div>${side(g.home, 'home', g, teamHref, hid)}</div>
    ${line ? html`<p class="mh-line">${line}</p>` : nothing}
    ${periods ? periodTable(periods, live ? g.livePeriod || null : null) : nothing}
  </header>
  <span class="mh-anchor" aria-hidden="true"></span>
  ${sections.length ? html`<div class=${'gh-tabs gh-p gh--' + state}>${bg()}${tabRow(sections, selected, { onPick, onBand: true, label: 'Game sections', cls: 'mh-tabs' })}</div>` : nothing}`;
}
