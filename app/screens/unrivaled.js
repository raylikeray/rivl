/* Unrivaled (#unr, #unr/<club|game|player>/<id>). Club and player pages reuse the team and player pages; the hub lists
   the clubs and the table; a game shows its card (Unrivaled publishes no box scores). Unrivaled addresses carry no
   section, so the tab lives on the history entry (app.setState). */
import { html, nothing } from '../core/html.js';
import { query } from '../core/data.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import { unrivaledTeam } from '../models/team.js';
import { unrivaledPlayer } from '../models/player.js';
import { page as teamPage, sectionOf as teamSection } from './team.js';
import { page as playerPage, sectionOf as playerSection, loadingPage, errorPage } from './player.js';
import { gameRow } from '../models/util.js';

export const title = 'Unrivaled';

function ctxFor(app, section, extra) {
  return Object.assign({
    section, back: () => app.back(),
    onSection: (k) => { app.setState({ section: k }); app.update(); },
    sectionHref: () => null,
    getState: (k) => app.getState(k), setState: (p) => app.setState(p), update: () => app.update(),
  }, extra);
}

function club(id, app) {
  const q = query('unrivaled', { club: id });
  if (!q.data) return q.status === 'error' ? errorPage(() => app.back(), 'This club could not be loaded') : loadingPage(() => app.back());
  const m = unrivaledTeam(q.data);
  if (!m.header) return errorPage(() => app.back(), 'No club found');
  const name = m.header.team.name;
  return teamPage(m, ctxFor(app, teamSection(app.getState('section')), {
    following: follows.hasClub(name), onFollow: () => follows.toggleClub(name), standings: q.data.standings || null, standingsLoading: false,
  }));
}

function player(id, app) {
  const q = query('unrivaled', { player: id });
  if (!q.data) return q.status === 'error' ? errorPage(() => app.back(), 'This player could not be loaded') : loadingPage(() => app.back());
  const m = unrivaledPlayer(q.data);
  if (!m.identity) return errorPage(() => app.back(), 'No player found');
  const p = q.data.player;
  const team = p.club ? { short: p.club.name, id: p.club.id, color: p.club.color } : null;
  return playerPage(m, ctxFor(app, playerSection(app.getState('section')), {
    following: follows.hasPlayer('unrivaled', m.id),
    onFollow: () => follows.togglePlayer(follows.snapshot('unrivaled', { id: m.id, name: p.name, photo: p.photo }, team)),
  }));
}

function hub(app, gameId) {
  const back = () => app.back();
  const q = query('unrivaled', gameId ? { game: gameId } : {});
  if (!q.data) return q.status === 'error' ? errorPage(back, 'Unrivaled could not be loaded') : loadingPage(back);
  const u = q.data;
  const g = gameId && u.game ? gameRow(u.game) : null;
  const clubs = u.clubs || [];
  return html`<div class="pf">
    <header class="mh">${ui.navBar({ back, title: html`${ui.leagueMark('unrivaled')}<span>${gameId ? 'Unrivaled game' : 'Unrivaled'}</span>` })}</header>
    <div class="stack">
      ${g ? ui.card({ title: g.dayText || 'Game', mark: ui.leagueMark('unrivaled'), body: ui.nextCard({ game: g }) }) : nothing}
      ${u.note ? html`<p class="pf-note">${u.note}</p>` : nothing}
      ${u.standings && u.standings.length ? ui.card({ title: 'Table', mark: ui.leagueMark('unrivaled'), flush: true,
        body: ui.standings({ rows: u.standings, view: 'short', caption: 'Unrivaled table', teamHref: (t) => (t && t.id ? `#unr/club/${t.id}` : null) }) }) : nothing}
      ${clubs.length ? html`${ui.secTitle('Clubs')}<div class="frs">${clubs.map((c) => ui.followRow({ lead: { team: c.team }, title: c.team.name, href: `#unr/club/${c.team.id}`,
        following: follows.hasClub(c.team.name), onToggle: () => follows.toggleClub(c.team.name) }))}</div>` : nothing}
    </div></div>`;
}

export function view(route, app) {
  const { kind, id } = route.params;
  if (kind === 'club') return club(id, app);
  if (kind === 'player') return player(id, app);
  return hub(app, kind === 'game' ? id : null);
}
