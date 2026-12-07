// The game header (round 5, stream L: Sofascore's match header). One dark band in both themes: the away team's colour on
// the left blends into the home team's on the right, both muted and darkened, under a gentle dark veil so white always
// reads. The band is painted by three pieces with the same sideways-only paint (a pinned backing behind the bar and the
// tab row, the header, the tab row), so nothing can show a line where they meet (round 5 stream D's seam fix):
//   - a team colour is mixed into a muted dark base (a light identity colour such as yellow is mixed less: is-bright)
//   - two teams whose colours are too close (color.js gameColors, the pair rule): the away side takes its alternate, or
//     goes neutral grey when it has none (classes is-alt-l / is-alt-d, per theme)
//   - before tip the colours are turned down (gh--pre)
// Layout (Sofascore): back arrow left, bell and star right; a rounded date pill; a row with a follow star at each outer
// edge, each team's logo with its short name and record under it (home prefixed "@ "), the big score centred (the
// loser's grey) with the status word under it. The top bar is see-through over the pinned backing: as the page scrolls
// (screens/game.js drives it from the scroll position) the logos and the score shrink and rise into the bar, everything
// else fades, and the small copy in the bar takes over where they land; the tab row pins under the bar.
import { html, nothing } from '../../core/html.js';
import { timeoutBars } from './gamepage.js';   // round 6, stream AC
import { gameColors, teamColors, sideStyle } from '../../ui/color.js';
import { logo, bandLogo, shortName, timeParts } from './util.js';
import { navBar, tabRow } from './chrome.js';
import { glyph } from './glyphs.js';
import { lineIcon } from './following.js';
import { hides } from '../../core/spoiler.js';
import { hasTeam, toggleTeam } from '../../core/follows.js';
import { showScore } from './games.js';
import { scored } from '../../core/scoreflash.js';   // round 7

const bright = (t) => { const c = teamColors(t); return !!(c && c.light.inkName === 'black'); };

/** The paint for one piece of the band: one opaque paint. The outer element carries the away team's colours, the inner
    one the home team's, and the inner one draws both (game.css). */
export function blend(away, home) {
  const c = gameColors(home, away);
  const a = 'gh-bg gh-c--a' + (away ? ' tc' : ' is-none') + (bright(away) ? ' is-bright' : '') + (c.note.light !== 'own' ? ' is-alt-l' : '') + (c.note.dark !== 'own' ? ' is-alt-d' : '');
  const b = 'gh-c gh-c--b' + (home ? ' tc' : ' is-none') + (bright(home) ? ' is-bright' : '');
  return html`<span class=${a} style=${sideStyle(c, 'away')} aria-hidden="true"><i class=${b} style=${sideStyle(c, 'home')}></i></span>`;
}

const FOLLOW_LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
const canFollow = (g, t) => !!(t && !t.tbd && t.id && FOLLOW_LEAGUES.includes(g.league));

/* the follow star at a row's outer edge (filled when followed); a quiet spacer when the team cannot be followed */
function teamStar(g, t) {
  if (!canFollow(g, t)) return html`<span class="mh-star mh-star--none" aria-hidden="true"></span>`;
  const on = hasTeam(g.league, t.id);
  return html`<button type="button" class=${'mh-star mh-fade' + (on ? ' is-on' : '')} aria-pressed=${on ? 'true' : 'false'} aria-label=${(on ? 'Unfollow ' : 'Follow ') + (t.name || shortName(t))}
    @click=${(e) => { e.preventDefault(); e.stopPropagation(); toggleTeam(g.league, t.id); }}>${on ? glyph('star', { cls: 'gly' }) : lineIcon('star', 'gly')}</button>`;
}

/* the star in the top bar follows both teams (on when both are followed) */
function gameStar(g, A, H) {
  const ts = [A, H].filter((t) => canFollow(g, t));
  if (!ts.length) return nothing;
  const on = ts.every((t) => hasTeam(g.league, t.id));
  return html`<button type="button" class=${'ib mh-gstar' + (on ? ' is-on' : '')} aria-pressed=${on ? 'true' : 'false'} aria-label=${on ? 'Unfollow both teams' : 'Follow both teams'}
    @click=${() => ts.forEach((t) => { if (hasTeam(g.league, t.id) === on) toggleTeam(g.league, t.id); })}>${on ? glyph('star', { cls: 'gly' }) : lineIcon('star', 'gly')}</button>`;
}

function side(t, role, g, teamHref, hid) {
  const real = t && !t.tbd;
  const rec = real && !hid ? t.record : null;
  const sub = real ? [t.gender, rec].filter(Boolean).join(', ') : '';
  const at = role === 'home' && real && !g.neutral ? '@ ' : '';
  return html`<a class=${'mh-team mh-team--' + role} href=${real && t.id ? (teamHref ? teamHref(t) : `#team/${g.league}/${t.id}`) : null}>
    <span class="gh-lg mh-morph">${real ? bandLogo(t, 'head') : logo(null, 'head')}</span>
    <span class="mh-name mh-fade">${at}${shortName(t)}</span>
    ${sub ? html`<span class="mh-sub mh-fade"><span class="mh-rec">${sub}</span></span>` : nothing}</a>`;
}

/* "12/04/2026 • 6:00 PM" from the game's start (its own calendar day, the time as the app shows it) */
export function dateText(g) {
  if (g.dateText) return g.dateText;
  const s = g.start; const m = s && /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.ymd || '');
  if (!m) return null;
  const t = !s.timeTbd && !g.timeTbd ? s.time || null : null;
  return `${m[2]}/${m[3]}/${m[1]}` + (t ? ' • ' + t : '');
}

/* round 10 (Game Option A): under the teams while live, at each outer edge: TO and always 7 bars (green left, grey used),
   then the team fouls this quarter and the fouls to give in words, and a Bonus tag when the team is in the bonus */
const BONUS = { BONUS: 'Bonus', DOUBLE_BONUS: 'Double bonus' };
function courtSide(role, t, f) {
  const to = t ? html`<span class="gh-to">${role === 'away' ? html`<span class="gh-to-l">TO</span>` : nothing}${timeoutBars(t)}${role === 'home' ? html`<span class="gh-to-l">TO</span>` : nothing}</span>` : nothing;
  const words = f && f.current != null ? html`Fouls this quarter <b class="gh-fn">${f.current}</b>${f.toGive != null ? html` · ${f.toGive} to give` : nothing}` : nothing;
  const bonus = f && f.bonus ? html`<span class="gh-bonus">${BONUS[f.bonus] || 'Bonus'}</span>` : nothing;
  return html`<div class=${'gh-cs gh-cs--' + role}>${to}${words !== nothing || bonus !== nothing ? html`<span class="gh-fl">${role === 'home' ? bonus : nothing}<span>${words}</span>${role === 'away' ? bonus : nothing}</span>` : nothing}</div>`;
}
function courtRow(tos, fouls) {
  if (!tos && !fouls) return nothing;
  return html`<div class="gh-court mh-fade">${courtSide('away', tos && tos.away, fouls && fouls.away)}${courtSide('home', tos && tos.home, fouls && fouls.home)}</div>`;
}

const OFF_WORDS = { postponed: 'Postponed', cancelled: 'Canceled', suspended: 'Suspended', delayed: 'Delayed' };
/* "Finished", "Finished, OT" for a final */
const finished = (g) => { const ot = /\b(\d?OT)\b/i.exec(g.statusText || ''); return 'Finished' + (ot ? ', ' + ot[1].toUpperCase() : ''); };

/** matchHeader({game, sections, selected, onPick, back, note, line, actions, teamHref}).
    game: an RV game header or the game model's header. note: a small line under the date ("NBA Cup - Quarterfinals");
    line: a line under the teams (a playoff series). Scoring by period lives in the Summary tab (round 5 stream L). */
const COMP = { nba: 'NBA', wnba: 'WNBA', ncaam: 'NCAA Men', ncaaw: 'NCAA Women', unrivaled: 'Unrivaled' };
export function matchHeader({ game: g, sections = [], selected = null, onPick = null, back = '#today', note = null, line = null, actions = null, teamHref = null, timeouts = null, fouls = null }) {
  const live = g.status === 'live', final = g.status === 'final';
  const hid = hides(g);
  const state = live ? 'live' : final ? 'final' : 'pre';
  const dot = html`<span class="gh-dot" aria-hidden="true"></span>`;
  const stEl = (text, isLive) => html`<span class=${'mh-st' + (isLive ? ' is-live' : '')}>${isLive ? dot : nothing}${text}</span>`;
  let big, st, small;
  if (hid) {
    big = html`<span class="mh-hid">${showScore(g.id)}</span>`;
    st = live ? 'Live' : 'Finished'; small = null;
    line = null;
  } else if (live || final) {
    const lo = (k) => { const o = k === 'away' ? 'home' : 'away'; return final && g[k] && g[k].winner === false && g[o] && g[o].winner ? ' is-lo' : ''; };
    /* round 7: a live score that just went up sits in a red box for a few seconds (core/scoreflash.js, ui/r7.css) */
    const hit = (k) => (live && scored(g.id, k, g[k].score) ? ' is-hit' : '');
    big = html`<span class="mh-score"><span class=${'gh-n' + lo('away') + hit('away')}>${g.away.score}</span><span class="gh-dash"> - </span><span class=${'gh-n' + lo('home') + hit('home')}>${g.home.score}</span></span>`;
    st = live ? g.pillText || (g.clock && g.clock.text) || g.clockText || g.statusText || 'Live' : finished(g);
    small = `${g.away.score} - ${g.home.score}`;
  } else if (OFF_WORDS[g.status]) {
    big = html`<span class="mh-score mh-off">${OFF_WORDS[g.status]}</span>`;
    st = (g.start && (g.start.day || g.start.relative)) || null; small = OFF_WORDS[g.status];
  } else {
    const t = g.start && !g.start.timeTbd && !g.timeTbd ? timeParts(g.start.time || g.start.timeText) : null;
    big = html`<span class="mh-score mh-time">${t ? html`${t.digits}<span class="mh-unit">${t.unit}</span>` : 'TBD'}</span>`;
    st = (g.start && (g.start.day || g.start.relative)) || g.dayText || 'Upcoming';
    small = t ? `${t.digits} ${t.unit}` : 'TBD';
  }
  const A = g.away && !g.away.tbd ? g.away : null, H = g.home && !g.home.tbd ? g.home : null;
  const bg = () => blend(A, H);
  const date = dateText(g);
  /* round 6 AD: the competition line ("NBA", "NBA, NBA Cup - Quarterfinals") links to the league, as Sofascore's does */
  const lk = g.league || (g.home && g.home.league) || (g.away && g.away.league) || null;
  const comp = COMP[lk] ? { text: [COMP[lk], note].filter(Boolean).join(', '), href: lk === 'unrivaled' ? '#unr' : '#league/' + lk } : null;
  /* the small copy in the bar: where the big logos and score land once the header has collapsed */
  const mini = html`<span class="mh-mini" aria-hidden="true"><span class="mh-mini-lg">${A ? bandLogo(A, 'xs') : logo(null, 'xs')}</span>
    <span class="mh-mini-m">${small ? html`<span class="mh-mini-s">${small}</span>` : nothing}${st ? html`<span class=${'mh-mini-st' + (live && !hid ? ' is-live' : '')}>${st}</span>` : nothing}</span>
    <span class="mh-mini-lg">${H ? bandLogo(H, 'xs') : logo(null, 'xs')}</span></span>`;
  const acts = actions || [];   /* round 6 AD: no bell until alerts exist (it did nothing) */
  /* the pinned backing paints the bar and the tab row; the bar itself is see-through, so the logos and the score can
     rise into it, and the header's paint laps under both, so no gap between the pieces can show the page behind */
  return html`<span class=${'gh-back gh-p gh--' + state + (sections.length ? '' : ' gh-back--bar')} aria-hidden="true">${bg()}</span>
    <div class=${'mh-top gh-p gh--' + state}>${navBar({ back, actions: acts, trailing: gameStar(g, A, H) })}${mini}</div>
    <header class=${'mh gh-p gh--' + state}>${bg()}
    ${date && !live ? html`<p class="mh-date mh-fade"><span>${date}</span></p>` : nothing}
    ${live ? nothing : comp ? html`<p class="mh-note mh-fade"><a class="mh-comp" href=${comp.href} aria-label=${comp.text + ', open the league'}><span>${comp.text}</span></a></p>` : note ? html`<p class="mh-note mh-fade"><span>${note}</span></p>` : nothing}
    <div class="mh-row">${teamStar(g, g.away)}${side(g.away, 'away', g, teamHref, hid)}<div class="mh-mid mh-morph">${big}${st ? stEl(st, live && !hid) : nothing}</div>${side(g.home, 'home', g, teamHref, hid)}${teamStar(g, g.home)}</div>
    ${live && !hid ? courtRow(timeouts, fouls) : nothing}
    ${line ? html`<p class="mh-line mh-fade">${line}</p>` : nothing}
  </header>
  <span class="mh-anchor" aria-hidden="true"></span>
  ${sections.length ? html`<div class=${'gh-tabs gh-p gh--' + state}>${bg()}${tabRow(sections, selected, { onPick, onBand: true, label: 'Game sections', cls: 'mh-tabs' })}</div>` : nothing}`;
}
