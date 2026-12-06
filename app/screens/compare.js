/* Player compare (#compare/<lk>/<id>[/<id2> or /<lk2>:<id2>], also #compare/<id>[/<id2>]): Sofascore's player compare
   screen. A dark slate header with the back arrow and "+ Add player" (once a second player is chosen), two round
   headshots, under each a name field (tap: the "Search player" sheet) and the season and Regular season fields. Then
   white cards on the grey page: Age and Height, the teams and the Average RIVL Rating, the Season Shotmap (only with
   shot data), Games, Points, Rebounds, Other and Extra. Each row: left figure, the label centred, right figure; the
   better figure sits in a light blue box (lower is better for turnovers and personal fouls).
   Data: data/leaders.json (this season and last, double doubles), RV.leaders (teams, logos, the search pool),
   RV.player (height, the rebound split, past seasons), RV.playerShots (the shot map, this season). Opened from the
   player page header (stream O) and from a two-player comparison in Search. */
import { html, nothing, svg } from '../core/html.js';
import { query, peek, load, define, whenReady } from '../core/data.js';
import { openSheet } from '../ui/overlay.js';
import * as ui from '../ui/components/index.js';
import { compareSide, compareRows, bioRows, SEASON_LEAGUES } from '../models/compare.js';
import { buildIndex, localSearch } from '../models/searchindex.js';
import { ratingBand } from '../models/game.js';

define('cmpHub', async (lk) => { await whenReady(); const H = window.HW; return H && H.hub ? (await H.hub.league(lk)) || null : null; }, () => 30 * 60000);

export const title = 'Compare players';
const POOL = { stat: 'min', limit: 2000 };   // Search's and Player traits' cached list: every qualified player of a league
const RECENT = 'v5:cmprecent';
const S = { key: null, season: [null, null], shot: 'total', shotOpen: true, sheet: null };

/** compareHref(league, id, league2, id2): the address of the compare screen. */
export function compareHref(lk, id, lk2, id2) {
  return '#compare/' + lk + '/' + id + (id2 ? '/' + (lk2 && lk2 !== lk ? lk2 + ':' : '') + id2 : '');
}

function store() {
  const H = window.HW; if (H && H.store) return H.store;
  return { get: (k, d) => { try { const v = localStorage.getItem('hw:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem('hw:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
}
const recent = () => (store().get(RECENT, []) || []).filter((x) => x && x.id && x.league);
const remember = (e) => store().set(RECENT, [{ league: e.league, id: e.id }, ...recent().filter((x) => !(x.league === e.league && x.id === e.id))].slice(0, 6));
const forget = (e) => store().set(RECENT, recent().filter((x) => !(x.league === e.league && x.id === e.id)));

/* a league-less address: the league whose list holds the player (the NBA while the lists load) */
function leagueOf(id) {
  for (const lk of SEASON_LEAGUES) { const h = query('cmpHub', lk); if (h.data && (h.data.players || []).some((p) => String(p.id) === String(id))) return lk; }
  return 'nba';
}

function side(lk, id, season) {
  if (!id) return null;
  const hub = query('cmpHub', lk), pool = query('leaders', lk, POOL), pl = query('player', lk, id);
  const s = compareSide({ league: lk, id, hub: hub.data, pool: pool.data, player: pl.data && !pl.data.error ? pl.data : null, season });
  const loading = !s && (hub.status === 'loading' || pl.status === 'loading');
  return s || (loading ? { loading: true } : null);
}

/* ---------- the header ---------- */

const SWAP = svg`<path d="M7 4 3 8l4 4M3 8h13M17 12l4 4-4 4M21 16H8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path>`;
const swapIcon = () => html`<svg class="pcx-ico" viewBox="0 0 24 24" aria-hidden="true">${SWAP}</svg>`;

function slot(s, i, ctx) {
  const empty = !s || s.loading;
  const name = s && !s.loading ? s.name : i ? 'Player 2' : '';
  return html`<div class="pcx-col" data-side=${i ? 'r' : 'l'}>
    <span class="pcx-face">${empty ? html`<span class="pcx-noface" aria-hidden="true">${ui.icon('user', { fill: true })}</span>` : ui.avatar(s.player, s.team, 'm')}</span>
    <button type="button" class=${'pcx-fld pcx-name' + (empty ? ' is-empty' : '')} data-pick=${i} aria-label=${empty ? 'Choose player 2' : 'Change ' + name} @click=${() => ctx.pick(i)}>
      <span class="pcx-fld-t">${name}</span>${empty ? ui.glyph('search', { cls: 'gly gly--s pcx-ico' }) : swapIcon()}</button>
    ${empty ? html`<span class="pcx-fld is-off" aria-hidden="true"><span class="pcx-fld-t">-</span>${ui.glyph('chevronDown', { cls: 'gly gly--s' })}</span>`
      : html`<label class="pcx-fld pcx-sel">${s.team ? ui.logo(s.team, 'xs') : nothing}<select class="pcx-season" aria-label=${'Season for ' + s.name} data-season=${i}
          @change=${(e) => ctx.season(i, +e.target.value)}>${s.seasons.map((x) => html`<option value=${x.year} ?selected=${x.year === s.season}>${x.label}</option>`)}</select>${ui.glyph('chevronDown', { cls: 'gly gly--s' })}</label>`}
    <span class=${'pcx-fld pcx-rs' + (empty ? ' is-off' : '')}><span class="pcx-fld-t">Regular season</span></span>
  </div>`;
}

function header(a, b, ctx) {
  return html`<header class="pcx-h">
    <div class="pcx-top">
      <button type="button" class="ib pcx-back" aria-label="Back" @click=${ctx.back}>${ui.glyph('back')}</button>
      ${b && !b.loading ? html`<button type="button" class="pcx-add" data-add @click=${() => ctx.pick(1)}>${ui.icon('plus', { size: 's' })}<span>Add player</span></button>` : nothing}
    </div>
    <div class="pcx-cols">${slot(a, 0, ctx)}${slot(b, 1, ctx)}</div>
  </header>`;
}

/* ---------- the cards ---------- */

const val = (text, best) => html`<span class=${'pcx-v' + (best ? ' is-best' : '')}>${text}</span>`;
const row = (r) => html`<div class="pcx-r" data-row=${r.key}>${val(r.left, r.better === 'l')}<span class="pcx-l">${r.label}</span>${val(r.right, r.better === 'r')}</div>`;
const rbox = (v) => (v == null ? html`<span class="pcx-v">-</span>` : html`<span class=${'pcx-rt pcx-rt--' + ratingBand(v)}>${v.toFixed(2)}</span>`);

function teamCard(a, b) {
  const t = (s) => (s && !s.loading ? html`<span class="pcx-tm">${s.team ? ui.logo(s.team, 'table') : nothing}<span class="pcx-tn">${s.team ? s.team.displayName || s.team.name || '' : ''}</span></span>` : html`<span class="pcx-tm is-off">${ui.logo(null, 'list')}<span class="pcx-tn">-</span></span>`);
  return html`<section class="card pcx-card" data-card="team">
    <div class="pcx-teams">${t(a)}${t(b)}</div>
    <div class="pcx-r" data-row="rating">${rbox(a && a.rating)}<span class="pcx-l">Average RIVL Rating</span>${b && !b.loading ? rbox(b.rating) : html`<span class="pcx-v">-</span>`}</div>
  </section>`;
}

/* Season Shotmap: two half courts, the hoop at the top, the shots as soft heat (more shots, hotter) */
const COURT = svg`<rect class="shm-floor" x="0" y="0" width="50" height="47"></rect>
  <g class="shm-ln"><rect x="17" y="0" width="16" height="19"></rect><circle cx="25" cy="19" r="6"></circle><path d="M3 0v14M47 0v14M3 14A22 22 0 0 0 47 14"></path>
  <path d="M22 4h6"></path><circle cx="25" cy="5.25" r=".75"></circle><path d="M19 47a6 6 0 0 1 12 0"></path></g>`;
function court(shots, mode, label) {
  const pts = (shots || []).filter((p) => (mode === 'made' ? p.made : mode === 'missed' ? !p.made : true));
  return html`<figure class="shm-c" aria-label=${label + ': ' + pts.length + ' shots'}><svg class="shm-svg" viewBox="0 0 50 47" role="img" aria-hidden="true">
    <defs><radialGradient id="shmHeat"><stop class="shm-s1" offset="0"></stop><stop class="shm-s2" offset=".45"></stop><stop class="shm-s3" offset="1"></stop></radialGradient></defs>
    ${COURT}<g class="shm-heat">${pts.map((p) => svg`<circle cx=${p.x} cy=${Math.min(46.5, p.y)} r="4.6"></circle>`)}</g></svg></figure>`;
}
function shotCard(a, b, ctx) {
  const sa = ctx.shots[0], sb = ctx.shots[1];
  if (!sa && !sb) return nothing;
  const items = [{ key: 'made', label: 'Made' }, { key: 'total', label: 'Total' }, { key: 'missed', label: 'Missed' }];
  return html`<section class="card pcx-card pcx-shm" data-card="shotmap">
    <button type="button" class="pcx-ct pcx-tog" aria-expanded=${S.shotOpen ? 'true' : 'false'} @click=${ctx.toggleShots}>Season Shotmap${ui.glyph(S.shotOpen ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s' })}</button>
    ${S.shotOpen ? html`<div class="pcx-seg">${ui.segmented({ items, selected: S.shot, label: 'Shots shown', onPick: ctx.shotMode })}</div>
      <div class="shm-pair">${court(sa && sa.points, S.shot, (a && a.name) || 'Player 1')}${court(sb && sb.points, S.shot, (b && b.name) || 'Player 2')}</div>
      <p class="pcx-note">${[[a, sa], [b, sb]].filter(([, x]) => x).map(([s, x]) => s.name + ', ' + (x.games.length === 1 ? 'last game' : 'last ' + x.games.length + ' games')).join('. ')}</p>` : nothing}
  </section>`;
}

const groupCard = (g) => html`<section class="card pcx-card" data-card=${g.key}><h2 class="pcx-ct">${g.title}</h2>${g.rows.map(row)}</section>`;

/* ---------- the "Search player" sheet ---------- */

function sheetBody(ctx, st) {
  const lk = ctx.league;
  const pools = [lk, ...SEASON_LEAGUES.filter((x) => x !== lk)].map((x) => peek('leaders', x, POOL)).filter((d) => d && Array.isArray(d.rows));
  const idx = buildIndex({ pools });
  const taken = new Set(ctx.taken);
  const rowOf = (e, onRemove) => html`<div class="pcx-sr">
    <button type="button" class="pcx-sp" data-pid=${e.id} data-lk=${e.league} @click=${() => ctx.chosen(e)}>${ui.avatar({ name: { full: e.name }, photo: e.photo }, e.team, 'm')}
      <span class="pcx-sp-t"><span class="pcx-sp-n">${e.name}</span><span class="pcx-sp-s">${e.team ? html`${ui.logo(e.team, 'xs')}<span>${e.team.displayName || e.team.name || ''}</span>` : nothing}</span></span></button>
    ${onRemove ? html`<button type="button" class="ib pcx-rm" aria-label=${'Remove ' + e.name} @click=${onRemove}>${ui.icon('x', { size: 's' })}</button>` : nothing}</div>`;
  const q = st.text.trim();
  let body;
  if (q) {
    const hits = localSearch(idx.filter((e) => e.kind === 'player'), q, 12).items.filter((e) => !taken.has(e.league + ':' + e.id));
    body = hits.length ? html`<div class="pcx-sg">${hits.map((e) => rowOf(e))}</div>` : html`<p class="pcx-none">No players for "${q}"</p>`;
  } else {
    const by = new Map(idx.filter((e) => e.kind === 'player').map((e) => [e.league + ':' + e.id, e]));
    const rec = recent().map((r) => by.get(r.league + ':' + r.id)).filter(Boolean);   // Sofascore keeps a recent pick listed even while it is on screen
    const pool = pools[0] && pools[0].league === lk ? pools[0] : null;
    const stars = pool ? pool.rows.slice().filter((r) => r.line && r.line.pts != null).sort((x, y) => y.line.pts - x.line.pts).map((r) => by.get(lk + ':' + r.player.id))
      .filter((e) => e && !taken.has(e.league + ':' + e.id) && !rec.includes(e)).slice(0, 12) : [];
    body = html`${rec.length ? html`<h3 class="pcx-sh">Recent</h3><div class="pcx-sg" data-group="recent">${rec.map((e) => rowOf(e, () => { forget(e); st.update(); }))}</div>` : nothing}
      <h3 class="pcx-sh">Suggested</h3><div class="pcx-sg" data-group="suggested">${stars.length ? stars.map((e) => rowOf(e)) : ui.skeleton('list', 4)}</div>`;
  }
  return html`<div class="pcx-sheet" role="dialog" aria-label="Search player"><span class="sheet-grab" aria-hidden="true"></span>
    <label class="pcx-sf">${ui.glyph('search', { cls: 'gly gly--s' })}<input class="pcx-sin" type="search" autocomplete="off" spellcheck="false" placeholder="Search player" aria-label="Search player"
      .value=${st.text} @input=${(e) => { st.text = e.target.value; st.update(); }}></label>
    <div class="pcx-sbody">${body}</div></div>`;
}

function openPicker(ctx) {
  const st = { text: '', update: () => {} };
  SEASON_LEAGUES.forEach((x) => { if (!peek('leaders', x, POOL)) load('leaders', x, POOL).then(() => st.update(), () => {}); });
  const sh = openSheet(() => sheetBody(ctx, st), { label: 'Search player', onClose: () => { S.sheet = null; } });
  sh.host.classList.add('ov--cmp');
  st.update = () => sh.update();
  S.sheet = sh;
  return sh;
}

/* ---------- the page ---------- */

export function view(route, app) {
  const p = route.params;
  const lk = p.league || leagueOf(p.id);
  const lk2 = p.league2 || lk;
  const key = [lk, p.id, lk2, p.id2].join('|');
  if (S.key !== key) { S.key = key; S.season = [null, null]; }
  const a = side(lk, p.id, S.season[0]);
  const b = p.id2 ? side(lk2, p.id2, S.season[1]) : null;
  const go = (A, B) => app.navigate(compareHref(A.league, A.id, B && B.league, B && B.id), { replace: true });
  const shotsOf = (s) => { if (!s || s.loading || !s.current) return null; const pl = peek('player', s.league, s.id); if (!pl || !pl.shotChart || !pl.shotChart.available) return null;
    const q = query('playerShots', s.league, s.id); return q.data && Array.isArray(q.data.list) && q.data.list.length ? { points: q.data.list, games: q.data.games || [] } : null; };
  const ctx = {
    back: () => app.back(),
    pick: (i) => openPicker({ league: i ? lk2 : lk, taken: [lk + ':' + p.id, p.id2 ? lk2 + ':' + p.id2 : null].filter(Boolean),
      chosen: (e) => { remember(e); if (S.sheet) S.sheet.close(); const A = { league: lk, id: p.id }, B = p.id2 ? { league: lk2, id: p.id2 } : null;
        if (i) go(A, { league: e.league, id: e.id }); else go({ league: e.league, id: e.id }, B); } }),
    season: (i, y) => { S.season[i] = y; app.update(); },
    shotMode: (k) => { S.shot = k; app.update(); },
    toggleShots: () => { S.shotOpen = !S.shotOpen; app.update(); },
    shots: [shotsOf(a), shotsOf(b)],
  };
  if (!a) return html`<div class="pcx">${header(null, null, ctx)}<div class="pcx-body">${ui.card({ body: ui.empty('This player could not be loaded') })}</div></div>`;
  const ready = !a.loading && (!b || !b.loading);
  const bio = ready ? bioRows(a, b) : [];
  const groups = ready ? compareRows(a, b) : [];
  return html`<div class="pcx" data-compare>
    ${header(a, b, ctx)}
    <div class="pcx-body">
      ${!ready ? ui.card({ body: ui.skeleton('list', 4) }) : html`
        ${bio.length ? html`<section class="card pcx-card" data-card="bio">${bio.map(row)}</section>` : nothing}
        ${teamCard(a, b)}
        ${shotCard(a, b, ctx)}
        ${groups.map(groupCard)}
        ${!a.line ? ui.card({ body: ui.empty('No season numbers yet') }) : nothing}`}
    </div></div>`;
}
