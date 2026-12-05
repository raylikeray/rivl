/* Today tab root. STUB: the screen agent replaces the view. Contract: view(route, app) returns an html result and
   reads its data with query() from core/data.js (the shell repaints when the answer arrives). */
import { html, key } from '../core/html.js';
import { query } from '../core/data.js';

export const title = 'Today';

const row = (g, app) => key(g.league + ':' + g.id, html`
  <li><a href=${app.href('game', { league: g.league, id: g.id })} data-game=${g.id}>
    <span>${g.away.short}</span> <span>${g.away.score}</span> at <span>${g.home.short}</span> <span>${g.home.score}</span>
    <span>${g.statusText}</span>
  </a></li>`);

export function view(route, app) {
  const q = query('today', { league: route.params.league || undefined });
  const t = q.data;
  return html`
    <h1>Today</h1>
    <p data-status=${q.status}>${q.status === 'loading' ? 'Loading' : ''}</p>
    ${t && t.leagues ? t.leagues.map((l) => key(l.league, html`
      <section class="panel" data-league=${l.league}>
        <h2>${l.label}</h2>
        <ul>${l.games.map((g) => row(g, app))}</ul>
      </section>`)) : null}
    ${t && t.myTeams && t.myTeams.length ? html`<section class="panel"><h2>My teams</h2><ul>${t.myTeams.map((m) => key(m.team.league + ':' + m.team.id, html`
      <li><a href=${app.href('team', { league: m.team.league, id: m.team.id })} data-team=${m.team.id}>${m.team.displayName}</a></li>`))}</ul></section>` : null}`;
}
