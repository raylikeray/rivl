/* Unrivaled (#unr, #unr/<club|game|player>/<id>). Club and player pages reuse the team and player pages; the hub is
   a league page with the standard dark header (Overview, Games, Standings, Teams, Players; round 6 AD); a game shows its card and the rest of its night
   (Unrivaled publishes no box scores). Unrivaled addresses carry no section, so the tab lives on the history entry
   (app.setState). */
import { html, nothing, key } from '../core/html.js';
import { query } from '../core/data.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import * as so from '../ui/components/sofa.js';
import { unrivaledTeam } from '../models/team.js';
import { unrivaledPlayer } from '../models/player.js';
import { page as teamPage, sectionOf as teamSection } from './team.js';
import { page as playerPage, sectionOf as playerSection, loadingPage, errorPage } from './player.js';
import { gameRow } from '../models/util.js';
import { standings as statsStandings } from '../models/stats.js';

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
    following: follows.hasClub(name), onFollow: () => follows.toggleClub(name), standings: q.data.standings || null, standingsLoading: false, afterRender: () => requestAnimationFrame(ui.syncSchedule),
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

/* ---------------------------------------------------------------- the hub: FotMob's league page for Unrivaled
   Overview (the next night, the latest results, the table, the leaders), Schedule (every night with its results),
   Table (W-L, points for and against a game, from the results; before the first result the clubs and the start date),
   Clubs (each roster) and Players (every player with last season's averages). Only what the data holds: no ratings,
   no win chance. */
/* round 6 AD: the app's words (Games, Standings, Teams); the old section words still open their tab */
const HUB_TABS = [{ key: 'overview', label: 'Overview' }, { key: 'games', label: 'Games' }, { key: 'standings', label: 'Standings' }, { key: 'teams', label: 'Teams' }, { key: 'players', label: 'Players' }];
const HUB_ALIAS = { schedule: 'games', table: 'standings', clubs: 'teams' };
const mark = () => ui.leagueMark('unrivaled');
const gameHref = (g) => `#unr/game/${g.id}`;
const playerHref = (p) => `#unr/player/${p.id}`;
const P = (p) => (p ? { name: p.name || { full: '' }, photo: p.photo || null, jersey: p.jersey || null } : { name: { full: '' }, photo: null });
/* last season's average, one decimal as every per-game figure on Stats */
const seasonStat = (p, k) => { const st = p.lastSeason && (p.lastSeason.stats || []).find((x) => x.key === k); return st && st.value != null ? ui.perGame(st.value) : null; };
const nightTitle = (games) => { const g = games[0]; const d = g.start; return [d && (d.day || d.date), g.venue && g.venue.city].filter(Boolean).join(', '); };
const nightKicker = (games) => { const g = games[0]; return g.venue ? g.venue.name : null; };

/** every game, one card per night (date and arena), in schedule order */
function nights(games) {
  const out = []; const at = {};
  games.forEach((g) => { const k = (g.start && g.start.ymd) + '|' + (g.venue ? g.venue.name : ''); if (!at[k]) { at[k] = []; out.push(at[k]); } at[k].push(g); });
  return out;
}
const rowsOf = (games) => games.map((g) => gameRow(g)).filter(Boolean);
const nightCard = (games) => ui.leagueCard({ title: nightTitle(games) || 'Unrivaled', mark: mark(), kicker: nightKicker(games), games: rowsOf(games), rowHref: gameHref });

function tableCard(u) {
  const m = statsStandings(u, { view: 'full' });
  if (m.groups.length) {
    return ui.card({ title: 'Standings', mark: mark(), aside: m.seasonText, flush: true,
      body: ui.standings({ rows: m.groups[0].rows, view: 'full', columns: m.columns.full, caption: 'Unrivaled standings', teamHref: (t) => (t && t.id ? `#unr/club/${t.id}` : null) }) });
  }
  const first = u.hub && u.hub.nextNight && u.hub.nextNight.day ? u.hub.nextNight.day.date || u.hub.nextNight.day.day : null;
  const clubs = (u.clubs || []).slice().sort((a, b) => String(a.team.name).localeCompare(String(b.team.name)));
  return ui.card({ title: 'Standings', mark: mark(), aside: first ? `Starts ${first}` : null, flush: true,
    body: html`${clubs.map((c) => key(c.team.id, ui.listRow({ lead: { team: c.team }, title: c.team.name, trail: c.record || '0-0', href: `#unr/club/${c.team.id}` })))}` });
}

function leadersCard(u, app) {
  const groups = (u.leaders && u.leaders.groups) || [];
  if (!groups.length) return nothing;
  return html`${groups.map((g) => key(g.key, ui.card({ title: g.label, aside: u.leaders.basis ? u.leaders.basis.replace(/ season$/, '') : null, href: app.href('stats', { league: 'unrivaled', cat: g.key }), flush: true,
    body: html`${g.rows.slice(0, 3).map((r, i) => ui.statRow({ compact: true, player: P(r.player), team: r.team, title: r.player ? r.player.name.full : '', value: r.text, top: i === 0, href: r.player ? playerHref(r.player) : null }))}` })))}`;
}

function overview(u, app) {
  const next = (u.hub && u.hub.nextNights) || [];
  const recent = (u.hub && u.hub.recent) || [];
  return html`
    ${next.map((st, i) => key('n' + i, ui.leagueCard({ title: [st.day && (st.day.day || st.day.date), st.city].filter(Boolean).join(', ') || 'Next', mark: mark(), kicker: st.arena || null, games: rowsOf(st.games), rowHref: gameHref })))}
    ${recent.length ? ui.leagueCard({ title: 'Latest results', mark: mark(), games: rowsOf(recent), rowHref: gameHref }) : nothing}
    ${tableCard(u)}
    ${leadersCard(u, app)}`;
}

function schedule(u) {
  const games = u.games || [];
  if (!games.length) return ui.card({ title: 'Games', body: ui.empty('No games scheduled yet') });
  return html`${nights(games).map((n) => key(n[0].id, nightCard(n)))}`;
}

function clubsTab(u) {
  return html`${(u.clubs || []).map((c) => key(c.team.id, html`<section class="card card--flush" aria-label=${c.team.name}>
    ${ui.followRow({ lead: { team: c.team }, title: c.team.name, href: `#unr/club/${c.team.id}`, following: follows.hasClub(c.team.name), onToggle: () => follows.toggleClub(c.team.name) })}
    ${(c.players || []).slice().sort((a, b) => (+(seasonStat(b, 'pts') || -1)) - (+(seasonStat(a, 'pts') || -1))).map((p) => key(p.id, ui.listRow({ lead: { player: P(p), team: c.team }, title: p.name.full, sub: [p.positionLabel, p.height].filter(Boolean).join(', '),
      trail: seasonStat(p, 'pts') ? `${seasonStat(p, 'pts')} PPG` : null, href: playerHref(p) })))}
  </section>`))}`;
}

function playersTab(u) {
  const list = (u.clubs || []).flatMap((c) => (c.players || []).map((p) => ({ p, c })))
    .sort((a, b) => (+(seasonStat(b.p, 'pts') || -1)) - (+(seasonStat(a.p, 'pts') || -1)) || String(a.p.name.last).localeCompare(String(b.p.name.last)));
  const basis = (list.find((x) => x.p.lastSeason) || { p: {} }).p.lastSeason;
  return ui.card({ title: 'Players', aside: basis ? basis.label : null, flush: true,
    body: html`${list.map(({ p, c }) => key(p.id, ui.statRow({ lined: true, player: P(p), team: c.team, title: p.name.full,
      sub: [c.team.name, p.positionLabel, seasonStat(p, 'reb') ? seasonStat(p, 'reb') + ' REB' : null, seasonStat(p, 'ast') ? seasonStat(p, 'ast') + ' AST' : null].filter(Boolean).join(', '),
      value: seasonStat(p, 'pts') ? seasonStat(p, 'pts') : '-', href: playerHref(p) })))}` });
}

function hub(app, gameId) {
  const back = () => app.back();
  const q = query('unrivaled', gameId ? { game: gameId } : {});
  if (!q.data) return q.status === 'error' ? errorPage(back, 'Unrivaled could not be loaded') : loadingPage(back);
  const u = q.data;
  if (gameId) {
    const g = u.game ? gameRow(u.game) : null;
    const same = u.game ? (u.games || []).filter((x) => x.start && u.game.start && x.start.ymd === u.game.start.ymd && x.id !== u.game.id && (!x.venue || !u.game.venue || x.venue.name === u.game.venue.name)) : [];
    const info = g ? [g.tvText, g.venueText].filter(Boolean).join(', ') : '';
    /* minor 19: the same match header as every other game (FotMob's), the club pages behind the names */
    return html`<div class="pf gp">
      ${g ? ui.matchHeader({ game: g, back, note: g.note || 'Unrivaled', teamHref: (t) => `#unr/club/${t.id}`,
        actions: [{ icon: 'find', label: 'Search', href: '#search' }] }) : html`<header class="mh">${ui.navBar({ back, title: html`${mark()}<span>Unrivaled game</span>` })}</header>`}
      <div class="stack">
        ${g ? (info ? ui.card({ title: 'Game info', mark: mark(), body: html`<p class="wc-foot">${info}</p>` }) : nothing) : ui.card({ body: ui.empty('No game found') })}
        ${same.length ? ui.leagueCard({ title: 'Same night', mark: mark(), games: rowsOf(same), rowHref: gameHref }) : nothing}
      </div></div>`;
  }
  const want = HUB_ALIAS[app.getState('section')] || app.getState('section');
  const sel = HUB_TABS.some((t) => t.key === want) ? want : 'overview';
  const body = sel === 'games' ? schedule(u) : sel === 'standings' ? tableCard(u) : sel === 'teams' ? clubsTab(u) : sel === 'players' ? playersTab(u) : overview(u, app);
  /* round 6 AD: the standard dark header of team and league pages (back, follow star, mark, name, scope, tabs) */
  const on = follows.isLeagueFollowed('unrivaled');
  return html`<div class="pf pf--unr lgp" data-league="unrivaled">
    ${so.sofaHead({ kind: 'league', back, name: 'Unrivaled', following: on, onFollow: () => follows.toggleLeague('unrivaled'),
      lead: html`<span class="lgp-mk">${ui.leagueMark('unrivaled', 'league')}</span>`, mini: ui.leagueMark('unrivaled', 'xs'), sub: so.scopeLine('USA', true),
      tabs: HUB_TABS, selected: sel, onPick: (k) => { app.setState({ section: k }); app.update(); } })}
    <div class="stack">${body}</div></div>`;
}

export function view(route, app) {
  const { kind, id } = route.params;
  if (kind === 'club') return club(id, app);
  if (kind === 'player') return player(id, app);
  return hub(app, kind === 'game' ? id : null);
}
