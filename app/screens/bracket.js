/* Bracket (#bracket/<nba|nbacup|ncaam|ncaaw>[/<season>]), Sofascore's knockout view (round 5, stream U).
   The slate band with the event's name and season, a round pill row that jumps the bracket to a round, then the bracket:
   rounds side by side in a row that scrolls sideways, a column header over each (First round, Conf semis, ...), each
   matchup a white card with seeds, logos, short names and the series wins (NBA, best of seven) or the game score, the
   winner bold, lines joining each pair to the matchup it feeds. A matchup not played yet shows "-" or its tip time; a
   slot not decided yet says "To be decided". Before this season's edition has games, the latest finished one is shown
   with its season. The NBA adds "If the playoffs started today" from the current conference standings (real seeds only).
   Data: query('bracket', event, season) (models/bracket.js bracketLoader), query('standings', 'nba'). */
import { html, nothing, key } from '../core/html.js';
import { define, query } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { bracketLoader, bracket as bracketModel, projected, EVENTS } from '../models/bracket.js';
import { standingsBoard } from '../models/standings.js';

define('bracket', bracketLoader, (d) => (d && d.current ? 5 * 60000 : 6 * 3600000));

export const title = (route) => (EVENTS[route.params.event] ? EVENTS[route.params.event].label : 'Bracket');

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function jump(e, k) {
  const host = e.currentTarget.closest('.bk-page'); const col = host && host.querySelector(`.bk-col[data-round="${k}"]`); const sc = host && host.querySelector('.bk-scroll');
  if (!col || !sc) return;
  sc.scrollTo({ left: col.offsetLeft - sc.offsetLeft, behavior: reduce() ? 'auto' : 'smooth' });
  host.querySelectorAll('.bk-pills .pill').forEach((b) => b.setAttribute('aria-selected', b.dataset.round === k ? 'true' : 'false'));
}

function side(s, { series }) {
  return html`<span class=${'bk-s' + (s.won ? ' is-win' : '') + (s.lost ? ' is-lost' : '')}>
    <span class="bk-seed">${s.seedText || ''}</span>${ui.logo(s.team, 'xs')}
    <span class="bk-n">${s.name}</span>
    ${s.scoreText != null ? html`<span class=${'bk-sc' + (series ? ' bk-sc--ser' : '')}>${s.scoreText}</span>` : nothing}</span>`;
}
function matchup(m, { series }) {
  const label = m.placeholder ? 'To be decided' : `${m.a.name}${m.a.scoreText != null ? ' ' + m.a.scoreText : ''}, ${m.b.name}${m.b.scoreText != null ? ' ' + m.b.scoreText : ''}${m.statusText ? ', ' + (m.statusText === '-' ? 'not played yet' : m.statusText) : ''}`;
  const inner = html`${side(m.a, { series })}${side(m.b, { series })}${m.statusText ? html`<span class=${'bk-st' + (m.live ? ' is-live' : '')}>${m.statusText}</span>` : nothing}`;
  return m.href ? html`<a class=${'bk-m' + (m.live ? ' is-live' : '')} href=${m.href} aria-label=${label}>${inner}</a>`
    : html`<div class=${'bk-m' + (m.placeholder ? ' is-tbd' : '')} role="group" aria-label=${label}>${inner}</div>`;
}
/* a column: its matchups in pairs, so each pair's line meets the matchup it feeds in the next column */
function column(r, i, n, series) {
  const pairs = [];
  for (let k = 0; k < r.matchups.length; k += 2) pairs.push(r.matchups.slice(k, k + 2));
  const last = i === n - 1;
  return html`<section class=${'bk-col' + (i === 0 ? ' is-first' : '') + (last ? ' is-last' : '')} data-round=${r.key} aria-label=${r.label}>
    <h2 class="bk-h">${r.label}</h2>
    <div class="bk-body">${last ? html`<div class="bk-slot">${matchup(r.matchups[0], { series })}</div>`
      : pairs.map((p, k) => key(r.key + k, html`<div class=${'bk-pair' + (p.length < 2 ? ' is-one' : '')}>${p.map((m) => html`<div class="bk-slot">${matchup(m, { series })}</div>`)}</div>`))}</div></section>`;
}

function projectedView(app) {
  const q = query('standings', 'nba');
  if (!q.data) return q.status === 'error' ? nothing : ui.card({ title: 'If the playoffs started today', body: ui.skeleton('list', 3) });
  const p = projected(standingsBoard(q.data, {}));
  if (p.empty) return nothing;
  return html`${ui.secTitle('If the playoffs started today')}
    ${p.groups.map((g) => key(g.id, ui.card({ title: g.title, aside: p.updatedText ? 'Updated ' + p.updatedText : null, flush: true, body: html`
      <h3 class="bk-sub">Play-In</h3><div class="bk-list">${g.playIn.map((m) => matchup(m, { series: false }))}</div>
      <h3 class="bk-sub">First round</h3><div class="bk-list">${g.first.map((m) => matchup(m, { series: true }))}</div>` })))}
    <p class="bk-note">Seeds as the current standings rank the teams. The Play-In decides the 7 and 8 seeds.</p>`;
}

export function view(route, app) {
  const ev = route.params.event; const E = EVENTS[ev];
  const back = () => app.back();
  const band = (sub) => ui.bandShell({ team: null, title: E ? E.label : 'Bracket', back, noFollow: true, noBell: true, tabs: [], selected: null,
    small: E ? html`<span class="lgp-mk lgp-mk--s">${ui.leagueMark(E.league, 'league')}</span>` : nothing, cline: sub ? html`<span class="band-cl">${sub}</span>` : nothing,
    ident: html`${E ? html`<span class="lgp-mk">${ui.leagueMark(E.league, 'league')}</span>` : nothing}<div class="band-t"><h1 class="band-name">${E ? E.label : 'Bracket'}</h1>${sub ? html`<p class="band-sub">${sub}</p>` : nothing}</div>` });
  if (!E) return html`<div class="pf bk-page">${band(null)}<div class="stack">${ui.card({ body: ui.empty('No such bracket') })}</div></div>`;
  const q = route.params.season ? query('bracket', ev, route.params.season) : query('bracket', ev);
  const m = q.data ? bracketModel(q.data) : null;
  const sub = m && m.seasonText ? (m.current ? m.seasonText + ', in progress' : m.seasonText + (m.champion ? ', ' + m.champion.short + ' won' : '')) : null;
  const series = E.kind === 'series';
  let body;
  if (!m) body = q.status === 'error' ? ui.card({ body: ui.empty('The bracket did not load') }) : ui.card({ body: ui.skeleton('list', 4) });
  else if (m.empty) body = ui.card({ title: E.label, body: ui.empty('No bracket games in the feed yet') });
  else {
    const n = m.rounds.length;
    body = html`
      ${!m.current ? html`<p class="bk-note">${m.seasonText ? `This season's bracket is not set yet. Showing the ${m.seasonText} ${E.short === 'March Madness' ? 'tournament' : E.label}.` : nothing}</p>` : nothing}
      <div class="pills bk-pills" role="tablist" aria-label="Rounds">${m.rounds.map((r, i) => key(r.key, html`<button type="button" role="tab" class="pill" data-round=${r.key}
        aria-selected=${i === 0 ? 'true' : 'false'} @click=${(e) => jump(e, r.key)}>${r.label}</button>`))}</div>
      <div class="bk-scroll" tabindex="0" aria-label=${m.heading}><div class=${'bk' + (series ? ' bk--ser' : '')} data-rounds=${n}>${m.rounds.map((r, i) => key(r.key, column(r, i, n, series)))}</div></div>`;
  }
  return html`<div class="pf bk-page" data-event=${ev}>${band(sub)}
    <div class="stack">${body}${ev === 'nba' && m && !m.current ? projectedView(app) : nothing}</div></div>`;
}
