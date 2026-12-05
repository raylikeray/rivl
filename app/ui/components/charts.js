// Small charts, labelled directly: last games bars, game flow, shot chart. Geometry is SVG attributes in percent
// or in a viewBox, colour comes from the team's chart colour (color.js) through CSS, so nothing needs a raw style.
import { html, svg, nothing } from '../../core/html.js';
import { teamStyle, gameColors, sideStyle } from '../../ui/color.js';
import { perGame } from './util.js';

/** lastGames({games:[{value, opp, result}], average, team, label}) */
export function lastGames({ games, average = null, team, label = 'Points' }) {
  const max = Math.max(1, ...games.map((g) => g.value), average || 0) * 1.08;
  const n = games.length;
  const slot = 100 / n;
  const bw = slot * 0.62;
  const y = (v) => 100 - (100 * v) / max;
  const desc = `${label}, last ${n} games: ${games.map((g) => `${g.value} against ${g.opp}`).join(', ')}${average != null ? `. Season average ${perGame(average)}` : ''}`;
  return html`<figure class="lg tc" style=${teamStyle(team)} role="img" aria-label=${desc}>
    <div class="lg-plot">
      <svg class="lg-svg" width="100%" height="100%" aria-hidden="true">
        ${games.map((g, i) => svg`
          <rect class="lg-bar" x=${(i * slot + (slot - bw) / 2).toFixed(2) + '%'} y=${y(g.value).toFixed(2) + '%'} width=${bw.toFixed(2) + '%'}
            height=${(100 - y(g.value)).toFixed(2) + '%'} rx="2"></rect>
          <text class="lg-v" x=${(i * slot + slot / 2).toFixed(2) + '%'} y=${y(g.value).toFixed(2) + '%'} dy="-6" text-anchor="middle">${g.value}</text>`)}
        ${average != null ? svg`<line class="lg-avg" x1="0" x2="100%" y1=${y(average).toFixed(2) + '%'} y2=${y(average).toFixed(2) + '%'}></line>` : nothing}
        <line class="lg-base" x1="0" x2="100%" y1="100%" y2="100%"></line>
      </svg>
    </div>
    <div class="lg-x" aria-hidden="true">${games.map((g) => html`<span><span class="lg-opp">${g.opp}</span><span class=${'lg-res' + (g.result === 'L' ? ' is-l' : '')}>${g.result}</span></span>`)}</div>
    ${average != null ? html`<figcaption class="lg-key"><span class="lg-dash" aria-hidden="true"></span>Season average ${perGame(average)}</figcaption>` : nothing}
  </figure>`;
}

// Period length in minutes, by league: NBA 12, WNBA and women's college 10, men's college plays halves of 20.
const PERIOD = { nba: 12, wnba: 10, ncaaw: 10, ncaam: 20 };
const secs = (clock) => { const [m, s] = String(clock || '0:00').split(':').map(Number); return (m || 0) * 60 + (s || 0); };

/** gameFlow({plays, home, away, periods, league}): the margin through game time, home above the line, away below.
    The width is regulation time, so a live game fills it as it goes. */
export function gameFlow({ plays, home, away, periods = [], league = 'nba' }) {
  const pts = plays.filter((p) => p.homeScore != null && p.awayScore != null && p.period);
  if (!pts.length) return nothing;
  const W = 1000, H = 100;
  const len = (PERIOD[league] || 12) * 60;
  const reg = league === 'ncaam' ? 2 : 4;
  const total = Math.max(reg, periods.length) * len;
  const margins = pts.map((p) => p.homeScore - p.awayScore);
  const top = Math.max(4, ...margins.map((m) => Math.abs(m)));
  const xs = pts.map((p) => ((p.period - 1) * len + (len - Math.min(len, secs(p.clock)))) / total * W);
  const x = (i) => xs[i];
  const yv = (m) => H / 2 - (H / 2) * (m / top);
  const area = (sign) => {
    // A step line: the margin holds until the next score.
    let d = `M0 ${H / 2}`;
    let prev = H / 2;
    pts.forEach((p, i) => { const m = margins[i]; const y = yv(sign > 0 ? Math.max(0, m) : Math.min(0, m)); d += `L${x(i).toFixed(1)} ${prev.toFixed(1)}L${x(i).toFixed(1)} ${y.toFixed(1)}`; prev = y; });
    return d + `L${xs[xs.length - 1].toFixed(1)} ${prev.toFixed(1)}L${xs[xs.length - 1].toFixed(1)} ${H / 2}Z`;
  };
  const c = gameColors(home, away);
  const bestH = Math.max(0, ...margins), bestA = Math.max(0, ...margins.map((m) => -m));
  const label = `Game flow. ${home.short} led by as many as ${bestH}, ${away.short} by as many as ${bestA}.`;
  return html`<figure class="gf" role="img" aria-label=${label}>
    <div class="gf-lead"><span>${home.abbr || home.short} <span class="w-semi">+${bestH}</span></span></div>
    <svg class="gf-svg" viewBox=${`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      ${Array.from({ length: Math.max(reg, periods.length) - 1 }, (_, i) => svg`<line class="gf-q" x1=${(W * (i + 1) * len) / total} x2=${(W * (i + 1) * len) / total} y1="0" y2=${H}></line>`)}
      <path class="gf-h tc" style=${sideStyle(c, 'home')} d=${area(1)}></path>
      <path class="gf-a tc" style=${sideStyle(c, 'away')} d=${area(-1)}></path>
      <line class="gf-base" x1="0" x2=${W} y1=${H / 2} y2=${H / 2}></line>
    </svg>
    <div class="gf-lead"><span>${away.abbr || away.short} <span class="w-semi">+${bestA}</span></span></div>
    <div class="gf-x" aria-hidden="true">${(periods.length >= reg ? periods : [...periods, ...['Q1', 'Q2', 'Q3', 'Q4', 'H1', 'H2'].filter((q) => !periods.includes(q))].slice(0, reg)).map((p) => html`<span>${p}</span>`)}</div>
  </figure>`;
}

/** shotChart({shots, team, title}): half court in feet. Makes are filled dots, misses thin crosses. */
export function shotChart({ shots, team, label = 'Shot chart' }) {
  const made = shots.filter((s) => s.made).length;
  const desc = `${label}: ${made} of ${shots.length} made`;
  const r = 0.56, k = 0.5;
  return html`<figure class="sc tc" style=${teamStyle(team)} role="img" aria-label=${desc}>
    <svg class="sc-svg" viewBox="0 -1 50 36" aria-hidden="true">
      <g class="sc-court">
        <path d="M0 35V0H50V35"></path>
        <rect x="17" y="0" width="16" height="19"></rect>
        <path d="M19 19A6 6 0 0 0 31 19"></path>
        <path d="M3 0V14.19A23.75 23.75 0 0 0 47 14.19V0"></path>
        <circle cx="25" cy="5.25" r="0.75"></circle>
        <line x1="22" x2="28" y1="4" y2="4"></line>
      </g>
      ${shots.map((s) => (s.made
        ? svg`<circle class="sc-make" cx=${s.x} cy=${s.y} r=${r}></circle>`
        : svg`<path class="sc-miss" d=${`M${s.x - k} ${s.y - k}L${s.x + k} ${s.y + k}M${s.x + k} ${s.y - k}L${s.x - k} ${s.y + k}`}></path>`))}
    </svg>
    <figcaption class="sc-key"><span><span class="sc-k sc-k--make" aria-hidden="true"></span>Made <span class="w-semi">${made}</span></span>
      <span><span class="sc-k sc-k--miss" aria-hidden="true">${miss()}</span>Missed <span class="w-semi">${shots.length - made}</span></span></figcaption>
  </figure>`;
}
const miss = () => html`<svg viewBox="0 0 10 10"><path d="M2 2L8 8M8 2L2 8"></path></svg>`;
