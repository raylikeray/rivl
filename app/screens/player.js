/* Player page (#player/<lk>/<id>[/<section>]): header Option A (round 4: the whole band in the team's colour, the cut-out
   large at the right, the season line with the RIVL rating badge and the tabs in the band), text tabs Profile,
   Games, Stats, Career (Videos when there are clips). Profile carries the Player traits hexagon for the NBA and the WNBA
   (models/player.js traits). page() is shared with Unrivaled players (screens/unrivaled.js). */
import { clipHref } from '../core/cliplink.js';   // round 6 AD: a video card opens that clip in Watch
import { html, nothing, key } from '../core/html.js';
import { query, peek, later, _entries } from '../core/data.js';
import { leagueZones } from '../models/shotmap.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import { player as playerModel, traits as traitsModel, TRAIT_LEAGUES } from '../models/player.js';
import { shortDate } from '../models/team.js';
import * as so from '../ui/components/sofa.js';
import { gameRating } from '../models/game.js';
import { playerShots, quickInjury, logScore } from '../models/player.js';
import { injuryLine } from '../ui/components/quickcard.js';
import { traitsCard } from '../ui/components/traits.js';

const ALIAS = { overview: 'season', bio: 'info', profile: 'info', stats: 'season', gamelog: 'games', log: 'games', schedule: 'games', videos: 'media', news: 'media' };
export const sectionOf = (s) => ALIAS[s] || s || 'season';

export function title(route) {
  const p = route.params || {};
  const e = p.league && p.id ? peek('player', p.league, p.id) : null;
  const n = e && e.data && e.data.header && e.data.header.player && e.data.header.player.name;
  return (n && n.full) || 'Player';
}

/** The kit's face shape from a model player ({name, first, last, initials, photo, number}). */
export const face = (p) => (p ? { name: { full: p.name, first: p.first, last: p.last, short: p.short || p.name, initials: p.initials }, photo: p.photo, jersey: p.number ? p.number.replace('#', '') : null } : null);

const LEAGUE_SHORT = { nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college", unrivaled: 'Unrivaled' };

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
    { key: 'season', label: 'Season' },
    { key: 'games', label: 'Games' },
    { key: 'career', label: 'Career', available: m.career.seasons.length > 0 || m.league !== 'unrivaled' },
    { key: 'media', label: 'News', available:   /* round 6 AD: News, as on every page (the key stays) */
      m.videos.length > 0 || m.news.length > 0 },
    { key: 'info', label: 'Info' },
  ];
}

/* m5: the header already shows the injury badge and its line, so Season keeps only what the header lacks (the report's
   comment and when it was reported) as one line under Last game */
const injuryNote = (inj) => {
  const t = [inj.comment, inj.reportedText ? 'Reported ' + inj.reportedText.replace(/^(Today|Yesterday|Tomorrow)$/, (w) => w.toLowerCase()) : null].filter(Boolean).map((x) => String(x).replace(/\.$/, '')).join('. ');
  return t ? html`<p class="pf-note pf-inj" aria-label="Injury report">${t}.</p>` : nothing;
};

function gameCard(m) {
  const g = m.live || m.next;
  if (!g) return nothing;
  return ui.card({ title: m.live ? 'Live now' : 'Next game', href: g.href, body: ui.nextCard({ game: g, href: g.href }) });   /* round 10: the day is the row's date line */
}

/* ---------- the season numbers, for All games or for Home or Away only (worked out from the game log) ---------- */
const num = (v) => (v != null && v !== '' && isFinite(+v) ? +v : null);
const r1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
const seasonSlash = (label) => { const x = /^(\d{4})-(\d{2})$/.exec(String(label || '')); return x ? x[1] + '/' + x[1].slice(0, 2) + x[2] : label || 'This season'; };
/** the season's rows of the log for a filter, newest first, each with its game rating */
function logRows(m, where) {
  return m.gameLog.rows.filter((r) => r.stats && (where === 'home' ? r.isHome : where === 'away' ? !r.isHome : true))
    .map((r) => Object.assign({}, r, { rating: gameRating(r.stats) }));
}
function mean(rows, k) { const v = rows.map((r) => num(r.stats[k])).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }
function shoot(rows, k) { let made = 0, att = 0, n = 0; rows.forEach((r) => { const x = /^(\d+)-(\d+)$/.exec(String(r.stats[k] || '')); if (x) { made += +x[1]; att += +x[2]; n += 1; } });
  return n ? { made: made / n, att: att / n, pct: att ? (made / att) * 100 : null } : null; }
/** {key: text} of the season line: ESPN's averages for All, the log's own means for Home or Away */
function lineOf(m, rows, where) {
  const out = {};
  if (where === 'all') { m.season.averages.forEach((a) => { out[a.key] = a.text; }); if (Object.keys(out).length) return out; }
  if (!rows.length) return out;
  out.gp = String(rows.length);
  ['pts', 'reb', 'ast', 'stl', 'blk', 'to', 'min', 'pf', 'oreb', 'dreb'].forEach((k) => { const v = mean(rows, k); if (v != null) out[k] = r1(v); });
  [['fg', 'fgPct'], ['tp', 'tpPct'], ['ft', 'ftPct']].forEach(([k, pk]) => { const s = shoot(rows, k); if (s) { out[k] = r1(s.made) + '-' + r1(s.att); if (s.pct != null) out[pk] = r1(s.pct) + '%'; } });
  return out;
}

function filters(m, ctx) {
  const where = ctx.getState('pfWhere') || 'all';
  const lg = LEAGUE_SHORT[m.league] || 'League';
  return so.chips([
    { label: 'League', lead: html`${ui.leagueMark(m.league)}${m.identity.team ? ui.logo(m.identity.team, 'xs') : nothing}`, value: m.league, options: [{ key: m.league, label: m.league === 'nba' || m.league === 'wnba' ? lg : lg }] },
    { label: 'Season', value: 'cur', options: [{ key: 'cur', label: seasonSlash(m.season.label) }] },
    { label: 'Games', value: where, options: [{ key: 'all', label: 'All' }, { key: 'home', label: 'Home' }, { key: 'away', label: 'Away' }], onPick: (k) => { ctx.setState({ pfWhere: k, pfPage: 0 }); ctx.update(); } },
  ]);
}

function ratingPart(rows, ctx) {
  const rated = rows.filter((r) => r.rating != null);
  if (!rated.length) return nothing;
  const avg = rated.reduce((a, r) => a + r.rating, 0) / rated.length;
  const pages = Math.ceil(rated.length / 5); const pg = Math.min(ctx.getState('pfPage') || 0, pages - 1);
  const shown = rated.slice(pg * 5, pg * 5 + 5).reverse();
  const go = (d) => () => { ctx.setState({ pfPage: pg + d }); ctx.update(); };
  const note = !ctx.getState('pfNoteOff');
  return so.ratingCard({ avg, games: shown.map((r) => ({ gameId: r.gameId, href: r.href, dayText: r.dayText, opponent: r.opponent, opponentText: r.opponentText, rating: r.rating })),
    onOlder: pg < pages - 1 ? go(1) : null, onNewer: pg > 0 ? go(-1) : null, note,
    onClose: () => { ctx.setState({ pfNoteOff: true }); ctx.update(); }, onInfo: () => { ctx.setState({ pfNoteOff: !ctx.getState('pfNoteOff') }); ctx.update(); } });
}

const BOX = [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals']];
function boxes(m, line, where) {
  const items = BOX.filter(([k]) => line[k] != null).map(([k, label]) => ({ label, value: line[k], rank: where === 'all' ? (m.season.ranks || {})[k] || null : null }));
  return items.length ? so.statBoxes(items) : nothing;
}

/* the Season Shotmap (round 5, stream W): Sofascore's card, collapsed by default. Made / Total / Missed over the heat court,
   then the zone court shaded against the league's average per zone (models/shotmap.js leagueZones, from every shot answer
   the app holds). Opening it also queues the player's last LEAGUE_GAMES games (idle, one at a time) so the league
   average has both teams' shots to work from. "From N games": the games the player's shot answer covers. */
const LEAGUE_GAMES = 8;
function shotmap(m, rows, ctx, lk, id) {
  if (!m.shotChart || !m.shotChart.available || !lk) return nothing;
  const open = !!ctx.getState('pfShots');
  let body = nothing;
  if (open) {
    const q = query('playerShots', lk, id);
    const sm = q.data ? playerShots(q.data) : null;
    rows.filter((r) => r.gameId).slice(0, LEAGUE_GAMES).forEach((r) => later('game', lk, r.gameId));
    if (!sm) body = q.status === 'error' ? ui.empty('No shot locations for this player') : ui.skeleton('list', 3);
    else {
      const ids = new Set(rows.map((r) => String(r.gameId)));
      const raw = (q.data.list || []).filter((p) => !p.gameId || ids.has(String(p.gameId)) || (ctx.getState('pfWhere') || 'all') === 'all');
      const games = new Set(raw.map((p) => p.gameId).filter(Boolean)).size || sm.games.length;
      body = ui.shotmapBody({ lk, shots: raw, mode: ctx.getState('pfShotKind') || 'total', onMode: (k) => { ctx.setState({ pfShotKind: k }); ctx.update(); },
        values: ctx.getState('pfShotVal') || 'pct', onValues: (k) => { ctx.setState({ pfShotVal: k }); ctx.update(); },
        league: leagueZones(lk, _entries()), label: 'Season shots', note: games ? 'From ' + games + (games === 1 ? ' game' : ' games') : null });
    }
  }
  return so.collapse({ title: 'Season Shotmap', icon: html`<span class="clp-ic">${so.mark('court')}</span>`, open, body, onToggle: () => { ctx.setState({ pfShots: !open }); ctx.update(); } });
}

function seasonRows(line) {
  const L = (label, k, extra) => (line[k] != null ? { label, value: extra ? line[k] + ' (' + line[extra] + ')' : line[k] } : null);
  const pick = (xs) => xs.filter(Boolean);
  const shot = (label, k, pk) => (line[k] != null ? { label, value: String(line[k]).split('-')[0] + (line[pk] != null ? ' (' + String(line[pk]).replace(/%?$/, '%') + ')' : '') } : null);
  return [
    ['Games', pick([L('Total played', 'gp'), L('Started', 'gs'), L('Minutes per game', 'min')])],
    ['Points (per game)', pick([L('Total', 'pts'), shot('Free throws', 'ft', 'ftPct'), shot('3 pointers', 'tp', 'tpPct'), shot('Field goals', 'fg', 'fgPct')])],
    ['Rebounds (per game)', pick([L('Total', 'reb'), L('Defensive rebounds', 'dreb'), L('Offensive rebounds', 'oreb')])],
    ['Other (per game)', pick([L('Assists', 'ast'), L('Turnovers', 'to'), L('Steals', 'stl'),
      line.ast != null && num(line.to) ? { label: 'Assist to turnover ratio', value: (num(line.ast) / num(line.to)).toFixed(2) } : null, L('Blocks', 'blk'), L('Personal fouls', 'pf')])],
  ].filter(([, rows]) => rows.length);
}

/* Shooting (round 11): FG, 3PT and FT percentage with made-attempted per game, from the season line */
function shootingRows(line) {
  const one = (label, k, pk) => { const p = num(String(line[pk] == null ? '' : line[pk]).replace('%', '')); return p == null ? null : { label, pct: p, pctText: r1(p) + '%', madeText: line[k] || null }; };
  return [one('Field goals', 'fg', 'fgPct'), one('3 pointers', 'tp', 'tpPct'), one('Free throws', 'ft', 'ftPct')].filter(Boolean);
}
const traitsPart = (m, ctx) => traitsCard({ traits: ctx.traits || null, rating: m.rating || null, team: m.identity.team, open: !!(ctx.getState && ctx.getState('traitsTip')),
  onToggle: () => { ctx.setState({ traitsTip: !ctx.getState('traitsTip') }); ctx.update(); } });

function season(m, ctx, lk, id) {
  const where = ctx.getState('pfWhere') || 'all';
  const rows = logRows(m, where);
  const line = lineOf(m, rows, where);
  const sp = m.splits;
  const empty = !rows.length && !Object.keys(line).length;
  /* round 11, the information order: live or next game, last game in full, the last five (rating chart), the
     season averages, shooting, what the RIVL rating is made of (traits), then the shotmap and the rest */
  return html`${filters(m, ctx)}<div class="stack">
    ${gameCard(m)}
    ${empty ? ui.card({ title: 'Season', body: ui.empty(where === 'all' ? 'No games yet this season' : 'No ' + where + ' games yet this season') }) : nothing}
    ${rows.length ? ui.lastGameCard({ game: rows[0] }) : nothing}
    ${m.injury ? injuryNote(m.injury) : nothing}
    ${ratingPart(rows, ctx)}
    ${boxes(m, line, where)}
    ${ui.shootingCard({ rows: shootingRows(line) })}
    ${where === 'all' ? traitsPart(m, ctx) : nothing}
    ${shotmap(m, rows, ctx, lk, id)}
    ${seasonRows(line).map(([t, r]) => so.rowsCard(t, r))}
    ${where === 'all' && sp.rows.length ? ui.card({ title: 'Splits', flush: true, body: ui.statTable({ caption: 'Splits', columns: sp.columns,
      sections: [{ label: 'Split', rows: sp.rows.map((x) => ({ name: x.label, sub: x.gamesText ? x.gamesText + ' GP' : null, cells: cellsBy(sp.columns, x.cells) })) }] }) }) : nothing}
    ${where === 'all' && sp.byOpponent.length ? ui.card({ title: 'By opponent', flush: true, body: ui.statTable({ caption: 'By opponent', columns: sp.columns,
      sections: [{ label: 'Opponent', rows: sp.byOpponent.map((x) => ({ name: x.label, sub: x.gamesText ? x.gamesText + ' GP' : null, cells: cellsBy(sp.columns, x.cells) })) }] }) }) : nothing}
  </div>`;
}

/* ---------- Games: a stat pill row, then the log as the compact game rows under the league, the value at the right ---------- */
const GSTATS = [['rating', 'Rating'], ['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['blk', 'Blocks'], ['stl', 'Steals'], ['min', 'Minutes']];
/** sideScores(row, sc) -> [the player's team's score, the opponent's, won (true, false or null)]. With a W or L the
    result says which score is whose; with none (round 12 audit m3), the log's own home and away scores with isHome do;
    with neither, the scores stay unknown rather than guessed. Pure, for tests. */
export function sideScores(r, sc) {
  if (!sc) return [null, null, null];
  const res = /^[WL]\b/.exec(String(r.resultText || ''));
  if (res) return r.won ? [sc.hi, sc.lo, true] : [sc.lo, sc.hi, false];
  if (r.homeScore != null && r.awayScore != null) {
    const mine = r.isHome ? r.homeScore : r.awayScore, theirs = r.isHome ? r.awayScore : r.homeScore;
    return [mine, theirs, mine === theirs ? null : mine > theirs];
  }
  return [null, null, null];
}
function asGame(m, r) {
  const us = m.identity.team || { name: m.identity.name, short: m.identity.name };
  /* round 12: an overtime final ("151-145 OT") is a final with its score and Final/OT, never TBD */
  const sc = logScore(r); const fin = !!sc || !!r.played;
  const [mine, theirs, won] = sideScores(r, sc);
  const a = Object.assign({}, us, { score: mine, winner: fin && won === true }), b = Object.assign({}, r.opponent || { name: r.opponentText }, { score: theirs, winner: fin && won === false });
  return { id: r.gameId, league: m.league, href: r.href, status: fin ? 'final' : 'pre', statusText: sc && sc.ot ? 'Final/' + sc.ot : 'Final', away: r.isHome ? b : a, home: r.isHome ? a : b, start: null };
}
function games(m, ctx) {
  const rows = logRows(m, 'all');
  if (!rows.length) return html`<div class="stack">${ui.card({ title: 'Games', body: ui.empty('No games yet this season') })}</div>`;
  const have = GSTATS.filter(([k]) => (k === 'rating' ? rows.some((r) => r.rating != null) : rows.some((r) => num(r.stats[k]) != null)));
  const sel = have.some(([k]) => k === ctx.getState('pfStat')) ? ctx.getState('pfStat') : have[0][0];
  const val = (r) => (sel === 'rating' ? so.ratingBox(r.rating) : html`<span class="vbx">${r.stats[sel] != null ? r.stats[sel] : '-'}</span>`);
  return html`${so.chips([{ label: 'Competitions', value: 'all', options: [{ key: 'all', label: 'All competitions' }] }])}
    ${so.pills(have.map(([k, label]) => ({ key: k, label })), sel, (k) => { ctx.setState({ pfStat: k }); ctx.update(); }, 'Stat')}
    <div class="stack"><section class="card pgl" aria-label="Game log">
      <div class="pgl-h">${ui.leagueMark(m.league)}<span class="pgl-ht"><b>${LEAGUE_SHORT[m.league] || ''}</b>${m.league === 'nba' || m.league === 'wnba' ? html`<span>USA</span>` : nothing}</span></div>
      ${rows.map((r) => key(r.gameId, ui.gameRow(asGame(m, r), { href: r.href, date: shortDate(r.ymd) || r.dayText, size: 'compact', trail: val(r) })))}
    </section></div>`;
}

const cellsBy = (columns, cells) => Object.fromEntries(columns.map((c, i) => [c.key, cells[i]]));

/* ---------- Career: the season table with its legend ---------- */
const LEGEND = { gp: 'Games played', gs: 'Games started', min: 'Minutes', pts: 'Points', reb: 'Rebounds', ast: 'Assists', stl: 'Steals', blk: 'Blocks', to: 'Turnovers', pf: 'Personal fouls',
  oreb: 'Offensive rebounds', dreb: 'Defensive rebounds', fg: 'Field goals made-attempted', fgPct: 'Field goal %', tp: '3 pointers made-attempted', tpPct: '3 point %', ft: 'Free throws made-attempted', ftPct: 'Free throw %' };
function career(m, ctx) {
  const c = m.career;
  if (!c.seasons.length) return html`<div class="stack">${ui.card({ title: 'Career', body: ui.empty('No career numbers yet') })}</div>`;
  const totals = ctx.getState('career') === 'totals' && c.totalsColumns.length;
  const cols = totals ? c.totalsColumns : c.columns;
  return html`${so.chips([{ label: 'League', lead: ui.leagueMark(m.league), value: m.league, options: [{ key: m.league, label: LEAGUE_SHORT[m.league] || 'League' }] },
      { label: 'Numbers', value: totals ? 'totals' : 'pg', options: [{ key: 'pg', label: 'Per game' }].concat(c.totalsColumns.length ? [{ key: 'totals', label: 'Totals' }] : []), onPick: (k) => { ctx.setState({ career: k }); ctx.update(); } }])}
    <div class="stack">${ui.card({ title: 'Regular season', aside: c.seasons.length + (c.seasons.length === 1 ? ' season' : ' seasons'), flush: true,
      body: ui.seasonTable({ caption: 'Career by season', columns: cols, rows: c.seasons.map((x) => ({ season: x.season, team: x.team, teamText: x.teamText, cells: totals ? x.totalsCells : x.cells })),
        total: c.overall ? { label: 'All', cells: totals ? c.overall.totalsCells : c.overall.cells } : null }) })}
    ${so.rowsCard('Legend', cols.filter((x) => LEGEND[x.key] || x.long).map((x) => ({ label: x.label, value: x.long || LEGEND[x.key] })), { id: 'pf-legend' })}</div>`;
}

/* ---------- Media: Highlights (our clips) and News ---------- */
function media(m, ctx) {
  const have = [m.videos.length ? { key: 'clips', label: 'Highlights' } : null, m.news.length ? { key: 'news', label: 'News' } : null].filter(Boolean);
  const sel = have.some((x) => x.key === ctx.getState('pfMedia')) ? ctx.getState('pfMedia') : (have[0] || {}).key;
  return html`${have.length > 1 ? so.pills(have, sel, (k) => { ctx.setState({ pfMedia: k }); ctx.update(); }, 'News') : have.length ? so.pills(have, sel, () => {}, 'News') : nothing}
    <div class="stack">${sel === 'news' ? m.news.map((n) => so.newsCard(Object.assign({ href: `#article/${m.league}/${n.id}` }, n)))
      : m.videos.map((v) => so.mediaCard({ poster: v.poster, title: v.title, sub: v.dayText, href: clipHref(v) }))}</div>`;
}

/* ---------- Info: the facts, recruiting, draft history (the traits and the next game moved to Season, round 11) ---------- */
function info(m, ctx) {
  const id = m.identity;
  const draft = id.draftText ? /^(\d{4}): Rd (\d+), Pk (\d+)(?: \((\w+)\))?/.exec(id.draftText) : null;
  return html`<div class="stack">
    ${id.team ? html`<section class="card inf" aria-label="Team"><a class="inf-t" href=${id.team.href || null}>${ui.logo(id.team, 'table')}<span><b>${id.team.name}</b></span></a>
      ${id.number ? html`<span class="inf-n">${id.number}</span>` : nothing}</section>` : nothing}
    ${ui.card({ body: ui.factsGrid(facts(id)) })}
    ${m.videos.length && ctx.sectionHref ? so.explore({ text: 'Explore videos, news, facts, and more about this player.', href: ctx.sectionHref('media'),
      clips: m.videos.slice(0, 2).map((v) => ({ poster: v.poster, title: v.title, href: clipHref(v) })), more: Math.max(0, m.videos.length - 2) }) : nothing}
    ${draft ? html`<section class="card rwc" aria-label="Draft history"><h2 class="rwc-t rwc-t--c">Draft history</h2><div class="dh-r">${id.team ? ui.logo(id.team, 'table') : nothing}
      <span class="dh-tx"><b>${draft[4] || 'Drafted'}</b><span>${draft[1]}</span></span><span class="dh-p">Draft round ${draft[2]}, pick ${draft[3]}</span></div></section>` : nothing}
    ${m.recruit ? ui.card({ title: 'Recruiting', body: ui.listRow({ title: m.recruit.name, sub: [m.recruit.rankText, m.recruit.label].filter(Boolean).join(', '), href: m.recruit.href }) }) : nothing}
    ${m.wnbaHref ? ui.card({ body: ui.listRow({ lead: { team: null }, title: 'WNBA profile', sub: 'Career, game log and news', href: m.wnbaHref }) }) : nothing}
  </div>`;
}

export function loadingPage(back) {
  return html`<div class="pf pf--so">${so.sofaHead({ back, name: '', lead: html`<span class="sh-ph is-ini"></span>`, noFollow: true })}
    <div class="stack">${ui.card({ body: ui.skeleton('list', 3) })}</div></div>`;
}

export function errorPage(back, text) {
  return html`<div class="pf pf--so">${so.sofaHead({ back, name: '', lead: nothing, noFollow: true })}
    <div class="stack">${ui.card({ body: ui.empty(text) })}</div></div>`;
}

/* ---------- the header (round 10, Player Option A): "Lakers \u00B7 Guard \u00B7 #77", "6'6\" \u00B7 27 \u00B7 Slovenia", the RIVL rating
   badge beside the name (ink with a gold edge), then PTS with the league rank, REB, AST and FG% for the season ---------- */
const DOT = ' \u00B7 ';
function headLines(id, injury = null) {
  const inj = quickInjury(injury);   // round 11: the injury badge and line, as on the quick card (only when on the report)
  const t = id.team;
  const rest = [id.position, id.number].filter(Boolean).join(DOT);
  const two = [id.heightText, id.ageText, id.countryText].filter(Boolean).join(DOT);
  return html`${t || rest ? html`<p class="sh-sub eh-l">${t ? html`<a class="sh-sub-a" href=${t.href || null}>${t.short || t.name}</a>` : nothing}${t && rest ? DOT : ''}${rest}</p>` : nothing}
    ${two ? html`<p class="sh-sub eh-l is-dim">${two}</p>` : nothing}${inj ? injuryLine(inj, 'eh-inj') : nothing}`;
}
const headBadge = (m) => (m.rating && m.rating.overallText ? html`<span class="eh-badge" role="img" aria-label=${'RIVL rating ' + m.rating.overallText}>${m.rating.overallText}</span>` : nothing);
function headCells(m) {
  const by = {}; ((m.season && m.season.main) || []).forEach((x) => { by[x.key] = x; });
  const cell = (k, label) => ({ label: by[k] && by[k].rankText && k === 'pts' ? label + DOT + by[k].rankText : label, value: by[k] ? by[k].text : null });
  return [cell('pts', 'PTS'), cell('reb', 'REB'), cell('ast', 'AST'), cell('fgPct', 'FG%')];
}

/** page(model, ctx): ctx {section, onSection(key), sectionHref(key), back, following, onFollow, getState, setState, update} */
export function page(m, ctx) {
  const id = m.identity;
  const secs = sections(m);
  const sel = secs.some((s) => s.key === ctx.section && s.available !== false) ? ctx.section : 'season';
  const lk = ctx.shotsLeague || null, pid = ctx.shotsId || null;
  const body = sel === 'games' ? games(m, ctx) : sel === 'career' ? career(m, ctx) : sel === 'media' ? media(m, ctx) : sel === 'info' ? info(m, ctx) : season(m, ctx, lk, pid);
  const name = (id.player && id.player.name) || id.name || '';
  return html`<div class="pf pf--so">
    ${so.sofaHead({ back: ctx.back, name: typeof name === 'string' ? name : name.full, lead: so.headPhoto(face(id.player)), sub: headLines(id, m.injury), badge: headBadge(m), strip: headCells(m), team: id.team, tabs: secs, selected: sel, onPick: ctx.onSection,
      following: ctx.following, onFollow: ctx.onFollow, compareHref: ctx.compareHref || null })}
    <div class="pf-b" data-sec=${sel}>${body}</div></div>`;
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
  /* the comparison group for Player traits (on Season since round 11): every qualified player in the league (one cached answer per league) */
  const pool = section === 'season' && TRAIT_LEAGUES.includes(lk) ? query('leaders', lk, { stat: 'min', limit: 2000 }) : null;
  return page(m, {
    traits: pool && pool.data ? traitsModel(pool.data, { league: lk, id: String(id) }) : null,
    section, back, shotsLeague: lk, shotsId: id, compareHref: '#compare/' + id,   // stream Q's Compare screen
    onSection: (k) => app.navigate(app.href('player', { league: lk, id, section: k === 'season' ? undefined : k }), { replace: true }),
    sectionHref: (k) => app.href('player', { league: lk, id, section: k }),
    following: follows.hasPlayer(lk, id),
    onFollow: () => follows.togglePlayer(follows.snapshot(lk, raw.player, raw.team)),
    getState: (k) => app.getState(k), setState: (p) => app.setState(p), update: () => app.update(),
  });
}
