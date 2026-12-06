/* Player page (#player/<lk>/<id>[/<section>]): header Option A (round 4: the whole band in the team's colour, the cut-out
   large at the right, the season line with the RIVL rating badge and the tabs in the band), text tabs Profile,
   Games, Stats, Career (Videos when there are clips). Profile carries the Player traits hexagon for the NBA and the WNBA
   (models/player.js traits). page() is shared with Unrivaled players (screens/unrivaled.js). */
import { html, nothing } from '../core/html.js';
import { query, peek } from '../core/data.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import { player as playerModel, traits as traitsModel, TRAIT_LEAGUES } from '../models/player.js';
import { shortDate } from '../models/team.js';
import { playerHeaderA } from '../ui/components/playerhead.js';
import { traitsCard } from '../ui/components/traits.js';

const ALIAS = { overview: 'profile', bio: 'profile', gamelog: 'games', log: 'games', schedule: 'games', videos: 'videos' };
export const sectionOf = (s) => ALIAS[s] || s || 'profile';

export function title(route) {
  const p = route.params || {};
  const e = p.league && p.id ? peek('player', p.league, p.id) : null;
  const n = e && e.data && e.data.header && e.data.header.player && e.data.header.player.name;
  return (n && n.full) || 'Player';
}

/** The kit's face shape from a model player ({name, first, last, initials, photo, number}). */
export const face = (p) => (p ? { name: { full: p.name, first: p.first, last: p.last, short: p.short || p.name, initials: p.initials }, photo: p.photo, jersey: p.number ? p.number.replace('#', '') : null } : null);

const LEAGUE_SHORT = { nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college", unrivaled: 'Unrivaled' };
const MAIN_LABEL = { pts: 'Points', reb: 'Rebounds', ast: 'Assists' };

/** "2018: Rd 1, Pk 3 (ATL)" reads "2018, No. 3"; anything else is kept as sent. */
export const draftShort = (t) => { const m = /^(\d{4}): Rd (\d+), Pk (\d+)/.exec(t || ''); return m ? `${m[1]}, No. ${m[3]}` : t; };

function facts(id) {
  const school = id.collegeText ? ['College', id.collegeText] : id.draftText ? ['Draft', draftShort(id.draftText)] : id.classText ? ['Class', id.classText] : [null, null];
  // "Ljubljana, Slovenia" and "Slovenia": the country says it in one short line, as FotMob's facts do
  const abroad = id.countryText && id.hometown && id.hometown.endsWith(id.countryText) && id.hometown !== id.countryText;
  return [
    { label: 'Height', value: id.heightText },
    { label: 'Age', value: id.ageText ? id.ageText + ' years' : null, sub: id.bornText },
    { label: 'Position', value: id.position },
    { label: 'Number', value: id.number ? id.number.replace('#', '') : null },
    { label: 'Weight', value: id.weightText },
    { label: 'Country', value: id.countryText },
    { label: school[0], value: school[1] },
    { label: 'Experience', value: id.experienceText },
    { label: 'From', value: abroad ? null : id.hometown },
  ];
}

function sections(m) {
  return [
    { key: 'profile', label: 'Profile' },
    { key: 'games', label: 'Games' },
    { key: 'stats', label: 'Stats' },
    { key: 'career', label: 'Career', available: m.career.seasons.length > 0 || m.league !== 'unrivaled' },
    { key: 'videos', label: 'Videos', available: m.videos.length > 0 },
  ];
}

/* "Day to day" then "Back, out until Sat, Dec 12" (models/util.js injuryLine, the wording Games and News use too) */
const injuryCard = (inj) => ui.card({ title: 'Injury', body: ui.injuryRow({ status: inj.statusText, severity: inj.severity, detail: inj.line,
  note: [inj.comment, inj.reportedText ? 'Reported ' + inj.reportedText.replace(/^(Today|Yesterday|Tomorrow)$/, (w) => w.toLowerCase()) : null].filter(Boolean).map((x) => String(x).replace(/\.$/, '')).join('. ') || null }) });

function gameCard(m) {
  const g = m.live || m.next;
  if (!g) return nothing;
  return ui.card({ title: m.live ? 'Live now' : 'Next game', aside: m.live ? null : g.dayText, href: g.href, body: ui.nextCard({ game: g, href: g.href }) });
}

function seasonCard(m, ctx) {
  const s = m.season;
  if (!s.main.length) return nothing;
  const lg = LEAGUE_SHORT[m.league];
  // the season never breaks at its hyphen ("2026-" over "27" at 360): a no-break hyphen keeps "2026-27" whole
  const title = (s.label && lg && s.label.includes(lg) ? s.label : [lg, s.label].filter(Boolean).join(' ')).replace(/(\d)-(\d)/g, '$1\u2011$2');
  return ui.statCard({ title, mark: ui.leagueMark(m.league), aside: s.gamesText, href: ctx.sectionHref('stats'),
    items: s.main.map((x) => ({ label: MAIN_LABEL[x.key] || x.label, value: x.text, sub: x.rankText })) });
}

function lastGames(m, ctx) {
  const rows = m.lastGames.length ? m.lastGames : m.gameLog.rows.slice(0, 5);
  if (!rows.length) return ui.card({ title: 'Last games', body: ui.empty('No games yet this season') });
  return ui.card({ title: 'Last ' + rows.length + (rows.length === 1 ? ' game' : ' games'), href: ctx.sectionHref('games'), flush: true,
    body: ui.logTable({ caption: 'Last games', columns: m.gameLog.columns, rows, keys: ['min', 'pts', 'reb', 'ast'] }) });
}

function newsCard(m) {
  if (!m.news.length) return nothing;
  return html`${ui.secTitle('News')}<div class="na-list">${m.news.slice(0, 4).map((n) => ui.listArticle({ image: n.image, headline: n.headline, source: 'ESPN', when: n.dayText, href: `#article/${m.league}/${n.id}` }))}</div>`;
}

function profile(m, ctx) {
  const id = m.identity;
  return html`
    ${ui.card({ body: ui.factsGrid(facts(id)) })}
    ${seasonCard(m, ctx)}
    ${traitsCard({ traits: ctx.traits || null, team: id.team, open: !!(ctx.getState && ctx.getState('traitsTip')), onToggle: () => { ctx.setState({ traitsTip: !ctx.getState('traitsTip') }); ctx.update(); } })}
    ${lastGames(m, ctx)}
    ${gameCard(m)}
    ${m.injury ? injuryCard(m.injury) : nothing}
    ${m.recruit ? ui.card({ title: 'Recruiting', body: ui.listRow({ title: m.recruit.name, sub: [m.recruit.rankText, m.recruit.label].filter(Boolean).join(', '), href: m.recruit.href }) }) : nothing}
    ${m.wnbaHref ? ui.card({ body: ui.listRow({ lead: { team: null }, title: 'WNBA profile', sub: 'Career, game log and news', href: m.wnbaHref }) }) : nothing}
    ${newsCard(m)}`;
}

/* Round 5, stream G: the game log in the schedule's compact row (date and FT, opponent, W or L with the score, then
   the player's PTS REB AST) */
function games(m) {
  const g = m.gameLog;
  if (!g.rows.length) return ui.card({ title: 'Game log', body: ui.empty('No games yet this season') });
  const rows = g.rows.map((r) => Object.assign({}, r, { opponentLong: r.opponent ? (r.isHome ? 'vs ' : '@ ') + (r.opponent.short || r.opponent.name) : r.opponentText }));
  return ui.card({ title: ['Game log', m.season.label].filter(Boolean).join(' '), aside: g.rows.length + (g.rows.length === 1 ? ' game' : ' games'), flush: true,
    body: ui.playerGames({ rows, columns: g.columns, dateOf: (r) => shortDate(r.ymd) || r.dayText }) });
}

const cellsBy = (columns, cells) => Object.fromEntries(columns.map((c, i) => [c.key, cells[i]]));

function stats(m) {
  const s = m.season, sp = m.splits, r = m.rating;
  const parts = [];
  if (s.averages.length) parts.push(ui.statCard({ title: ['Season averages', s.label].filter(Boolean).join(' '), mark: ui.leagueMark(m.league), aside: s.gamesText,
    items: s.averages.filter((a) => a.key !== 'gp').map((a) => ({ label: a.label, value: a.text })) }));
  if (r) {
    parts.push(ui.card({ title: 'RIVL rating', id: 'pf-rating', aside: r.scale ? 'Scale ' + r.scale : null, body: html`
      <dl class="sc"><div class="sc-i"><dd class="sc-v sc-pill">${r.overallText || '-'}</dd><dt class="sc-l">Overall</dt></div>${r.position ? html`<div class="sc-i"><dd class="sc-v">${r.position.charAt(0).toUpperCase() + r.position.slice(1)}</dd><dt class="sc-l">Position</dt></div>` : nothing}</dl>
      ${r.summary ? html`<p class="pf-note">${r.summary}</p>` : nothing}
      <p class="pf-note" data-rating-about>RIVL's own rating: one number${r.scale ? ' from ' + r.scale : ''}, built from the box score. It blends this season with last season and holds small samples near the position average.</p>
      ${r.traits.length ? html`<p class="pf-note" data-rating-traits>Rating traits: the parts of the rating, each a percentile. They are not the Player traits chart on Profile, which uses this season's numbers only, so the two can differ.</p>` : nothing}
      ${r.traits.map((t) => ui.listRow({ title: t.label, trail: t.text || '-' }))}` }));
  }
  if (sp.rows.length) {
    parts.push(ui.card({ title: 'Splits', flush: true, body: ui.statTable({ caption: 'Splits', columns: sp.columns,
      sections: [{ label: 'Split', rows: sp.rows.map((x) => ({ name: x.label, sub: x.gamesText ? x.gamesText + ' GP' : null, cells: cellsBy(sp.columns, x.cells) })) }] }) }));
  }
  if (sp.byOpponent.length) {
    parts.push(ui.card({ title: 'By opponent', flush: true, body: ui.statTable({ caption: 'By opponent', columns: sp.columns,
      sections: [{ label: 'Opponent', rows: sp.byOpponent.map((x) => ({ name: x.label, sub: x.gamesText ? x.gamesText + ' GP' : null, cells: cellsBy(sp.columns, x.cells) })) }] }) }));
  }
  return parts.length ? parts : ui.card({ title: 'Stats', body: ui.empty('No stats yet this season') });
}

function career(m, ctx) {
  const c = m.career;
  if (!c.seasons.length) return ui.card({ title: 'Career', body: ui.empty('No career numbers yet') });
  const totals = ctx.getState('career') === 'totals' && c.totalsColumns.length;
  const cols = totals ? c.totalsColumns : c.columns;
  return html`${ui.segmented({ items: [{ key: 'pg', label: 'Per game' }, { key: 'totals', label: 'Totals' }], selected: totals ? 'totals' : 'pg', label: 'Career numbers',
      onPick: (k) => { ctx.setState({ career: k }); ctx.update(); } })}
    ${ui.card({ title: 'Career', aside: c.seasons.length + (c.seasons.length === 1 ? ' season' : ' seasons'), flush: true,
      body: ui.seasonTable({ caption: 'Career by season', columns: cols, rows: c.seasons.map((x) => ({ season: x.season, team: x.team, teamText: x.teamText, cells: totals ? x.totalsCells : x.cells })),
        total: c.overall ? { label: 'Career', cells: totals ? c.overall.totalsCells : c.overall.cells } : null }) })}`;
}

const videos = (m) => ui.card({ title: 'Videos', body: html`<div class="cts">${m.videos.map((v) => ui.clipTile({ poster: v.poster, title: v.title, dayText: v.dayText, href: '#watch' }))}</div>` });

export function loadingPage(back) {
  return html`<div class="pf">${ui.bandShell({ team: null, title: '', ident: html`<span class="av av--l"></span>`, tabs: [], selected: null, following: false, back, noFollow: true })}
    <div class="stack">${ui.card({ body: ui.skeleton('list', 3) })}</div></div>`;
}

export function errorPage(back, text) {
  return html`<div class="pf">${ui.bandShell({ team: null, title: '', ident: nothing, tabs: [], selected: null, following: false, back, noFollow: true })}
    <div class="stack">${ui.card({ body: ui.empty(text) })}</div></div>`;
}

/* the season line in the band: PTS, REB, AST, FG% (only what the feed has) */
const BAND = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['fgPct', 'FG%']];
const bandStats = (m) => BAND.map(([k, label]) => { const x = m.season.main.find((s) => s.key === k); return x ? { label, text: String(x.text).replace(/%$/, '') } : null; }).filter(Boolean);   // the label says percent

/** page(model, ctx): ctx {section, onSection(key), sectionHref(key), back, following, onFollow, getState, setState, update} */
export function page(m, ctx) {
  const id = m.identity;
  const secs = sections(m);
  const sel = secs.some((s) => s.key === ctx.section && s.available !== false) ? ctx.section : 'profile';
  const body = sel === 'games' ? games(m) : sel === 'stats' ? stats(m) : sel === 'career' ? career(m, ctx) : sel === 'videos' ? videos(m) : profile(m, ctx);
  return html`<div class="pf">
    ${playerHeaderA({ player: face(id.player), team: id.team, position: id.position, number: id.number, stats: bandStats(m), rating: m.rating && m.rating.overallText && ctx.sectionHref ? { text: m.rating.overallText, href: ctx.sectionHref('stats'), onClick: ctx.onRating || null } : null, sections: secs, selected: sel, onPick: ctx.onSection, following: ctx.following, onFollow: ctx.onFollow, back: ctx.back })}
    <div class="stack">${body}</div></div>`;
}

function toRating(tries = 20) {
  requestAnimationFrame(() => { const c = document.getElementById('pf-rating');
    if (c) c.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); else if (tries > 0) toRating(tries - 1); });
}

export function view(route, app) {
  const { league: lk, id } = route.params;
  const back = () => app.back();
  const q = query('player', lk, id);
  if (!q.data) return q.status === 'error' ? errorPage(back, 'This player could not be loaded') : loadingPage(back);
  const m = playerModel(q.data);
  if (!m.identity) return errorPage(back, 'No player found');
  const raw = q.data.header;
  const section = sectionOf(route.params.section);
  /* the comparison group for Player traits: every qualified player in the league (one cached answer per league) */
  const pool = TRAIT_LEAGUES.includes(lk) ? query('leaders', lk, { stat: 'min', limit: 2000 }) : null;
  return page(m, {
    traits: pool && pool.data ? traitsModel(pool.data, { league: lk, id: String(id) }) : null,
    section, back,
    /* the RIVL badge: Stats, scrolled to the rating card (a section change keeps the scroll, so it is set here) */
    onRating: (e) => { e.preventDefault(); app.navigate(app.href('player', { league: lk, id, section: 'stats' }), { replace: true }); toRating(); },
    onSection: (k) => app.navigate(app.href('player', { league: lk, id, section: k === 'profile' ? undefined : k }), { replace: true }),
    sectionHref: (k) => app.href('player', { league: lk, id, section: k }),
    following: follows.hasPlayer(lk, id),
    onFollow: () => follows.togglePlayer(follows.snapshot(lk, raw.player, raw.team)),
    getState: (k) => app.getState(k), setState: (p) => app.setState(p), update: () => app.update(),
  });
}
