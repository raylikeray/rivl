// Small charts, labelled directly: last games bars, game flow, shot chart. Geometry is SVG attributes in percent
// or in a viewBox, colour comes from the team's chart colour (color.js) through CSS, so nothing needs a raw style.
import { html, svg, nothing } from '../../core/html.js';
import { teamStyle, gameColors, sideStyle } from '../../ui/color.js';
import { perGame, logo, shortName } from './util.js';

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

/* A smooth line through the knots that never overshoots them (monotone cubic, Fritsch and Carlson): between two knots the
   curve stays between their values, so a lead never reads bigger than it was and the line cannot loop or kink. */
function smoothPath(P) {
  const n = P.length; if (n < 2) return '';
  const f = (v) => v.toFixed(1);
  if (n === 2) return `M${f(P[0][0])} ${f(P[0][1])}L${f(P[1][0])} ${f(P[1][1])}`;
  const dx = [], sl = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) { dx.push(P[i + 1][0] - P[i][0]); sl.push((P[i + 1][1] - P[i][1]) / (dx[i] || 1e-6)); }
  m[0] = sl[0]; m[n - 1] = sl[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = sl[i - 1] * sl[i] <= 0 ? 0 : (sl[i - 1] + sl[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (sl[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / sl[i], b = m[i + 1] / sl[i], h = Math.hypot(a, b);
    if (h > 3) { m[i] = (3 * a / h) * sl[i]; m[i + 1] = (3 * b / h) * sl[i]; }
  }
  let d = `M${f(P[0][0])} ${f(P[0][1])}`;
  for (let i = 0; i < n - 1; i++) d += `C${f(P[i][0] + dx[i] / 3)} ${f(P[i][1] + (m[i] * dx[i]) / 3)} ${f(P[i + 1][0] - dx[i] / 3)} ${f(P[i + 1][1] - (m[i + 1] * dx[i]) / 3)} ${f(P[i + 1][0])} ${f(P[i + 1][1])}`;
  return d;
}

/** gameFlow({flow, away, home, id}): the score margin through game time (the game model's flow). One smooth line; the
    away team's colour fills above the middle line and the home team's below; period lines and labels; a pill on each
    team's largest lead; a dot on the latest score. Under it: largest lead per team, lead changes with ties, time led.
    The plot is as wide as regulation plus any overtime played, so a live game fills it as it goes. id keeps the SVG's
    gradient and clip names apart when two charts are in the page. */
export function gameFlow({ flow, away, home, id = 'g' }) {
  if (!flow || !flow.available || !flow.knots || flow.knots.length < 2) return nothing;
  const W = 374, H = 258, L = 34, R = 12, T = 46, B = 34, pw = W - L - R, ph = H - T - B, z = T + ph / 2;
  const total = flow.totalMinutes;
  const top = Math.max(12, Math.max(...flow.knots.map((k) => Math.abs(k.lead))) * 1.25);
  const X = (t) => L + (pw * Math.min(t, total)) / total, Y = (lead) => z - (lead * (ph / 2)) / top;
  const P = flow.knots.map((k) => [X(k.t), Y(k.lead)]);
  const line = smoothPath(P); const lastX = P[P.length - 1][0];
  const area = `${line}L${lastX.toFixed(1)} ${z}L${P[0][0].toFixed(1)} ${z}Z`;
  const c = gameColors(home, away);
  const step = top > 30 ? 20 : 10;
  const u = String(id).replace(/[^\w-]/g, '');
  const abbr = (t) => t.abbr || shortName(t);
  const pill = (pk, team, sideKey) => {
    if (!pk || !pk.lead) return nothing;
    const text = `${abbr(team)} +${Math.abs(pk.lead)}`; const w = Math.round(text.length * 7.1 + 16), h = 20;
    const px = X(pk.t), py = Y(pk.lead);
    const x = Math.max(L + 2, Math.min(W - R - w, px - w / 2)); const y = sideKey === 'away' ? py - h - 7 : py + 8;
    return svg`<g class="tc" style=${sideStyle(c, sideKey)}><circle class="gf-pt" cx=${px.toFixed(1)} cy=${py.toFixed(1)} r="3.5"></circle>
      <rect class="gf-pill" x=${x.toFixed(1)} y=${y.toFixed(1)} width=${w} height=${h} rx="10"></rect>
      <text class="gf-pill-t" x=${(x + w / 2).toFixed(1)} y=${(y + 14).toFixed(1)} text-anchor="middle">${text}</text></g>`;
  };
  /* the home team's label sits bottom right, as approved; when its own pill would land there it moves to the left */
  const homeLeft = flow.peaks.home && X(flow.peaks.home.t) > L + pw * 0.45;
  const ML = flow.maxLead; const tl = flow.timeLed;
  const label = `Game flow. ${shortName(away)} ${ML.away ? 'led by as many as ' + ML.away : 'never led'}, ${shortName(home)} ${ML.home ? 'led by as many as ' + ML.home : 'never led'}. ${flow.leadChangesText}, ${flow.tiesText}.${tl && tl.leader ? ` ${shortName(tl.leader === 'away' ? away : home)} led for ${tl.text} of the game.` : ''}`;
  const cur = flow.bands.length - 1;
  return html`<figure class="gf" role="img" aria-label=${label}>
    <svg class="gf-svg" viewBox=${`0 0 ${W} ${H}`} aria-hidden="true">
      <defs>
        <clipPath id=${'gfu-' + u}><rect x="0" y="0" width=${W} height=${z}></rect></clipPath>
        <clipPath id=${'gfd-' + u}><rect x="0" y=${z} width=${W} height=${H - z}></rect></clipPath>
        <linearGradient id=${'gfa-' + u} class="tc" style=${sideStyle(c, 'away')} gradientUnits="userSpaceOnUse" x1="0" y1=${T} x2="0" y2=${z}><stop class="gf-s1" offset="0"></stop><stop class="gf-s2" offset="1"></stop></linearGradient>
        <linearGradient id=${'gfh-' + u} class="tc" style=${sideStyle(c, 'home')} gradientUnits="userSpaceOnUse" x1="0" y1=${H - B} x2="0" y2=${z}><stop class="gf-s1" offset="0"></stop><stop class="gf-s2" offset="1"></stop></linearGradient>
      </defs>
      ${flow.bands.map((b, i) => svg`${i === 0 ? svg`<path class="gf-q is-edge" d=${`M${X(b.from).toFixed(1)} ${T}V${H - B}`}></path>` : nothing}
        <path class=${'gf-q' + (i === cur ? ' is-edge' : '')} d=${`M${X(b.to).toFixed(1)} ${T}V${H - B}`}></path>
        <text class=${'gf-xl' + (i === cur ? ' is-cur' : '')} x=${X((b.from + b.to) / 2).toFixed(1)} y=${H - 11} text-anchor="middle">${b.to - b.from < total / 8 && flow.bands.length > 5 ? '' : b.label}</text>`)}
      ${step < top ? [step, -step].map((v) => svg`<path class="gf-g" d=${`M${L} ${Y(v).toFixed(1)}H${W - R}`}></path><text class="gf-yl" x=${L - 6} y=${(Y(v) + 4).toFixed(1)} text-anchor="end">+${step}</text>`) : nothing}
      <path class="gf-area" d=${area} fill=${`url(#gfa-${u})`} clip-path=${`url(#gfu-${u})`}></path>
      <path class="gf-area" d=${area} fill=${`url(#gfh-${u})`} clip-path=${`url(#gfd-${u})`}></path>
      <path class="gf-line gf-a tc" style=${sideStyle(c, 'away')} d=${line} clip-path=${`url(#gfu-${u})`}></path>
      <path class="gf-line gf-h tc" style=${sideStyle(c, 'home')} d=${line} clip-path=${`url(#gfd-${u})`}></path>
      <path class="gf-base" d=${`M${L} ${z}H${W - R}`}></path>
      <text class="gf-tl tc" style=${sideStyle(c, 'away')} x=${L} y="20">${shortName(away)} lead</text>
      <text class="gf-tl tc" style=${sideStyle(c, 'home')} x=${homeLeft ? L + 6 : W - R - 6} y=${H - B - 8} text-anchor=${homeLeft ? 'start' : 'end'}>${shortName(home)} lead</text>
      ${pill(flow.peaks.away, away, 'away')}${pill(flow.peaks.home, home, 'home')}
      <circle class=${'gf-end tc ' + (flow.end.lead < 0 ? 'gf-h' : flow.end.lead > 0 ? 'gf-a' : 'gf-0')} style=${sideStyle(c, flow.end.lead < 0 ? 'home' : 'away')} cx=${lastX.toFixed(1)} cy=${P[P.length - 1][1].toFixed(1)} r="4.5"></circle>
    </svg>
    <figcaption class="gf-st">
      <div class="gf-side"><span class="gf-lead"><i class="gf-dot tc" style=${sideStyle(c, 'away')}></i><b>${ML.away || 0}</b></span>Largest lead<br>${shortName(away)}</div>
      <div class="gf-side"><span class="gf-lead"><i class="gf-dot tc" style=${sideStyle(c, 'home')}></i><b>${ML.home || 0}</b></span>Largest lead<br>${shortName(home)}</div>
      <div class="gf-cell"><span class="gf-big">${flow.leadChanges}</span>${flow.leadChanges === 1 ? 'Lead change' : 'Lead changes'}<br>${flow.tiesText}</div>
      ${tl && tl.leader ? html`<div class="gf-cell"><span class="gf-big">${tl.text}</span>Time led<br>${shortName(tl.leader === 'away' ? away : home)}</div>` : nothing}
    </figcaption>
  </figure>`;
}

/** shotChart({shots, team, label, made, attempts, unplaced}): a half court in feet (50 wide, 47 deep, the rim 5.25 from the
    baseline), drawn with its hoop and backboard. Shots come in ESPN's frame (feet across, x 25 at the rim; feet out from
    the rim, y 0 at the rim) and are moved onto the court here. Makes are dots in the team's colour, misses hollow grey
    rings: FotMob's calm shot map. made and attempts: the box score's field goals (the key shows those, so it agrees with
    the box); unplaced: shots the play log never placed, one quiet footnote under the chart when more than zero. */
const RIM_Y = 5.25;
export function shotChart({ shots, team, label = 'Shot chart', made = null, attempts = null, unplaced = 0 }) {
  const m = made != null ? made : shots.filter((s) => s.made).length;
  const a = attempts != null ? attempts : shots.length;
  const desc = `${label}: ${m} of ${a} made`;
  const r = 0.62;
  const yy = (v) => Math.max(-0.5, Math.min(46.5, v + RIM_Y));
  return html`<figure class="shc tc" style=${teamStyle(team)} role="img" aria-label=${desc}>
    <svg class="shc-svg" viewBox="0 -1 50 48" aria-hidden="true">
      <g class="shc-court">
        <rect x="0" y="0" width="50" height="47"></rect>
        <rect x="17" y="0" width="16" height="19"></rect>
        <path d="M19 19A6 6 0 0 0 31 19"></path>
        <path d="M3 0V14.19A23.75 23.75 0 0 0 47 14.19V0"></path>
        <path d="M21 5.25A4 4 0 0 0 29 5.25"></path>
        <path d="M19 47A6 6 0 0 1 31 47"></path>
      </g>
      <g class="shc-hoop"><line class="shc-board" x1="22" x2="28" y1="4" y2="4"></line><circle class="shc-rim" cx="25" cy=${RIM_Y} r="0.75"></circle></g>
      ${shots.filter((s) => !s.made).map((s) => svg`<circle class="shc-miss" cx=${s.x} cy=${yy(s.y)} r=${r}></circle>`)}
      ${shots.filter((s) => s.made).map((s) => svg`<circle class="shc-make" cx=${s.x} cy=${yy(s.y)} r=${r}></circle>`)}
    </svg>
    <figcaption class="shc-key"><span><span class="shc-k shc-k--make" aria-hidden="true"></span>Made <span class="w-semi">${m}</span></span>
      <span><span class="shc-k shc-k--miss" aria-hidden="true"></span>Missed <span class="w-semi">${a - m}</span></span>
</figcaption>
    ${unplaced > 0 ? html`<p class="shc-fn">${unplaced === 1 ? '1 shot had no court location' : unplaced + ' shots had no court location'}</p>` : nothing}
  </figure>`;
}
