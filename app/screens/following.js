/* Following tab (#following), round 4 mockup section 6. Everything personal in one place, in this order: the story
   circles (video only, nothing when there are none), My teams
   (each with its live or next game), My players (large photos, the last game line), Coming up (the next games of my
   teams, by date), Stories (about my teams and players), Injuries (my teams), with Edit at the top (reorder, remove)
   and an empty state that helps add teams and players.
   Model: models/following.js. Data: RV.today() (all leagues), the news feed (screens/news.js defines it), RV.injuries().
   Writes go through core/follows.js. Works as a tab root and as a child page (no Back control: the bottom bar is there). */
import { html, key, nothing } from '../core/html.js';
import { query, refresh } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import * as follows from '../core/follows.js';
import { hidden } from '../core/spoiler.js';
import { following as followingModel, moved } from '../models/following.js';
import { newsModel } from './news.js';
import { openSheet } from '../ui/overlay.js';
import { storyCircles } from '../models/watch.js';
import { openStory } from './watch.js';

export const title = 'Following';

const S = { allStories: false, allInjuries: false, league: 'all' };   // league: the pill picked, kept while the app is open
const STORIES = 3, INJURIES = 5;
const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
const allFollows = () => (window.RV && window.RV.follows ? window.RV.follows.all() : { teams: [], players: [], clubs: [] });

/* one model per set of answers (the screen repaints often; the model is pure) */
let memo = { key: null, model: null };
function modelOf(input) {
  const f = JSON.stringify(input.follows);
  if (memo.today !== input.today || memo.news !== input.news || memo.injuries !== input.injuries || memo.clubs !== input.clubs || memo.f !== f || memo.league !== S.league) {
    memo = { today: input.today, news: input.news, injuries: input.injuries, clubs: input.clubs, f, league: S.league, model: followingModel(input, { league: S.league }) };
  }
  return memo.model;
}

/* ---------- Edit: reorder and remove ---------- */
/* Teams are kept per league and players in one list (core/follows.js); a row moves past its neighbours of the same
   league, the order RV lists follows in. */
function neighbours(list, r) { return list.filter((x) => x.league === r.league && (x.kind || 'p') === (r.kind || 'p')); }
function canMove(m, r, kind, by) {
  if (r.kind === 'club') return false;
  const same = neighbours(kind === 'team' ? m.edit.teams : m.edit.players, r); const i = same.findIndex((x) => x.key === r.key);
  return i + by >= 0 && i + by < same.length;
}
function move(m, r, kind, by) {
  if (!canMove(m, r, kind, by)) return;
  const same = neighbours(kind === 'team' ? m.edit.teams : m.edit.players, r);
  const ids = moved(same.map((x) => x.id), r.id, by);
  if (kind === 'team') follows.reorderTeams(r.league, ids); else follows.reorderPlayers(r.league, ids);
}
function remove(r) {
  const x = r.remove;
  if (x.kind === 'team') follows.toggleTeam(x.league, x.id);
  else if (x.kind === 'player') follows.togglePlayer({ lk: x.league, id: x.id });
  else if (x.kind === 'club') follows.toggleClub(x.id);
}
let sheet = null;
function edit(app, current) {
  if (sheet && !sheet.closed) return;
  const paint = () => {
    const m = current();
    return ui.editSheet({ teams: m.edit.teams, players: m.edit.players, canMove: (r, kind, by) => canMove(m, r, kind, by),
      onMove: (r, kind, by) => { move(m, r, kind, by); sheet.update(); }, onRemove: (r) => { remove(r); sheet.update(); }, onDone: () => sheet.close() });
  };
  sheet = openSheet(paint, { label: 'Edit following' });
}

/* ---------- story circles (video only), under the title; moved here from Games ---------- */
function readSeen() { try { return JSON.parse(localStorage.getItem('hw:v5:storyseen') || '{}') || {}; } catch (e) { return {}; } }
/* team names kept in follows storage (each followed player's snapshot names his team), for a story circle whose team
   name has not loaded yet: 'lk:id' -> short name */
function teamNames() {
  const o = {};
  follows.players().forEach((p) => { if (p && p.lk && p.teamId && p.team) o[p.lk + ':' + p.teamId] = p.team; });
  return o;
}
/* nothing at all when there are no circles (no title, no gap) */
function circleRow(app, league = 'all') {
  const st = query('stories').data; const w = query('watch').data;
  const every = st || w ? storyCircles(st || {}, { watch: w, seen: readSeen(), teamNames: teamNames() }).circles : [];
  /* a league pill keeps that league's circles (Unrivaled counts under WNBA) */
  const circles = league === 'all' ? every : every.filter((c) => (c.league === 'unrivaled' ? 'wnba' : c.league) === league);
  if (!circles.length) return nothing;
  return html`<div class="fw-circles">${ui.strip(circles.map((c, i) => key(c.key, ui.storyCircle({ name: c.kind === 'player' ? c.short.split(' ').slice(-1)[0] : c.short, unseen: c.unseen,
    onOpen: () => openStory(circles, i, { app }),
    player: c.kind === 'player' ? { name: { full: c.label, short: c.short }, photo: c.image } : null,
    team: { logo: c.image, color: c.color }, mark: c.kind === 'league' ? ui.leagueMark(c.league, 'band') : null }))), 'Story circles')}</div>`;
}

/* ---------- sections ---------- */
function teamTile(t) {
  const hid = (t.state === 'live' || t.state === 'last') && t.gameId && hidden(t.gameId);
  return ui.followTeamTile({ team: t.team, record: t.recordText, live: t.state === 'live', href: t.href, game: t.gameId, label: t.label,
    left: hid && t.state === 'last' ? 'Last game' : t.lineLeft, right: hid ? ui.showScore(t.gameId, { short: true }) : t.lineRight });
}
function playerCard(p) {
  const hid = (p.state === 'live' || p.state === 'last') && p.gameId && hidden(p.gameId);
  return ui.followPlayerCard({ player: p.player, team: p.team, number: p.numberText, sub: p.sub, live: p.live, href: p.href, game: p.gameId,
    line: hid ? (p.live ? 'Live' : 'Last game') : p.line, when: hid ? null : p.lineWhen, extra: hid ? ui.showScore(p.gameId, { short: true }) : null });
}

export function view(route, app) {
  const f = allFollows();
  const tq = query('today', {});
  const nq = query('newsFeed');
  const iq = query('injuries', {});
  const uq = (f.clubs || []).length ? query('unrivaled') : null;
  const input = { today: tq.data || null, follows: f, news: nq.data && nq.data.feeds ? newsModel(nq.data) : null, injuries: iq.data || null, clubs: uq && uq.data ? uq.data.clubs || null : null };
  const m = modelOf(input);
  const current = () => modelOf(Object.assign({}, input, { follows: allFollows() }));
  const top = html`<header class="fw-top"><span class="nav-act">${ui.iconButton({ icon: 'find', label: 'Search', href: '#search' })}${ui.iconButton({ icon: 'gear', label: 'Settings', href: '#settings' })}</span></header>`;

  if (m.empty) {
    return html`<div class="fw fw--empty">${top}${ui.followingTitle({})}${circleRow(app)}${ui.followEmpty({})}</div>`;
  }
  const loading = !tq.data;
  const failed = !tq.data && tq.status === 'error';
  const stories = S.allStories ? m.stories.slice(0, 20) : m.stories.slice(0, STORIES);
  const inj = m.injuries || [];
  /* league pills (round 5): only leagues with a follow, plus All; no row when the follows sit in one league. A picked
     league hides the sections it has nothing for. */
  const filtered = m.league !== 'all';
  const pills = m.pills.length ? ui.leaguePills(m.pills.filter((p) => p.key !== 'unrivaled'), m.league, (k) => { S.league = k; S.allStories = false; S.allInjuries = false; app.update(); }) : nothing;
  const noTeams = filtered && !m.counts.teams, noPlayers = filtered && !m.counts.players;
  const none = noTeams && noPlayers ? ui.card({ body: html`<p class="fw-note">Nothing followed in this league yet. <a class="fw-st-a" href="#search">Find teams</a></p>` }) : nothing;
  const injRows = S.allInjuries ? inj : inj.slice(0, INJURIES);
  return html`<div class="fw">${top}
    ${ui.followingTitle({ onEdit: () => edit(app, current) })}
    ${pills}
    ${circleRow(app, m.league)}
    ${none}

    ${noTeams ? nothing : ui.followingSection('My teams', { aside: plural(m.counts.teams, 'team') })}
    ${failed ? ui.card({ body: ui.failNote({ text: 'Could not load your teams', busy: !!tq.promise, onRetry: () => { refresh((e) => e.fn === 'today'); app.update(); } }) })
      : loading ? ui.card({ body: ui.skeleton('list', 2) })
      : m.teams.length ? ui.followRail(m.teams.map((t) => key(t.key, teamTile(t))), 'My teams')
      : noTeams ? nothing : ui.card({ body: html`<p class="fw-note">No teams yet. <a class="fw-st-a" href="#search">Find teams</a></p>` })}

    ${noPlayers ? nothing : ui.followingSection('My players', { aside: plural(m.counts.players, 'player') })}
    ${noPlayers ? nothing : loading && !failed ? ui.card({ body: ui.skeleton('list', 2) })
      : m.players.length ? ui.followRail(m.players.map((p) => key(p.key, playerCard(p))), 'My players')
      : ui.card({ body: html`<p class="fw-note">No players yet. <a class="fw-st-a" href="#search">Find players</a></p>` })}

    ${m.comingUp.length ? html`${ui.followingSection('Coming up')}${ui.followComingUp({ days: m.comingUp })}` : nothing}

    ${stories.length ? html`${ui.followingSection('Stories', m.stories.length > STORIES ? { action: { label: S.allStories ? 'Show less' : 'See all', onClick: () => { S.allStories = !S.allStories; app.update(); } } } : {})}
      <section class="card" aria-label="Stories">${stories.map((s) => key(s.id, ui.followStory({ headline: s.headline, image: s.image, team: s.team, tag: s.tagText, when: s.whenText, href: s.href })))}</section>` : nothing}

    ${injRows.length ? html`${ui.followingSection('Injuries on my teams')}
      <section class="card" aria-label="Injuries on my teams">${injRows.map((i) => key(i.key, ui.followInjury({ player: i.player, team: i.team, detail: i.detail, status: i.statusText, severe: i.severe, ret: i.returnText, href: i.href })))}
        ${inj.length > INJURIES ? html`<button type="button" class="fw-more" @click=${() => { S.allInjuries = !S.allInjuries; app.update(); }}>${S.allInjuries ? 'Show less' : 'Show all ' + inj.length}</button>` : nothing}</section>` : nothing}
  </div>`;
}
