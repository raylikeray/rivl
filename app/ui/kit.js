// The design system on one page (app/kit.html). Every token and component, light and dark, Set A and Set B,
// drawn from RV (?fx=1 answers from the fixtures). ?col=la shows one column: l or d (theme) + a or b (set).
import { html, render, nothing } from '../core/html.js';
import * as ui from './components/index.js';
import { teamStyle } from '../ui/color.js';

const q = new URLSearchParams(location.search);
const RV = window.RV;
if (q.get('fx') === '1') await RV.useFixtures(true);

const LIVE = ['nba', '401910201'], FINAL = ['nba', '401909952'], PRE = ['nba', '401910203'];
const [today, live, final, pre, lakers, scw, luka, proctor, leaders, stories, shots] = await Promise.all([
  RV.today(), RV.game(...LIVE), RV.game(...FINAL), RV.game(...PRE), RV.team('nba', '13'), RV.team('ncaaw', '2579'),
  RV.player('nba', '3945274'), RV.player('ncaaw', '5315599'), RV.leaders('nba', { stat: 'pts', limit: 6 }), RV.stories(),
  RV.playerShots('nba', '3945274'),
]);

// Real teams for the edge-case rows (long names, a ranked college game, postponed, still to be decided).
const teams = new Map();
(function walk(o, d = 0) {
  if (!o || typeof o !== 'object' || d > 9) return;
  if (Array.isArray(o)) { o.forEach((x) => walk(x, d + 1)); return; }
  if (o.displayName && o.league && 'color' in o) teams.set(o.displayName, o);
  for (const v of Object.values(o)) walk(v, d + 1);
})(window.RVFIX ? window.RVFIX.vm : { today, lakers, scw }, 0);
const T = (name) => teams.get(name) || null;

const allGames = today.leagues.flatMap((l) => l.games);
const byStatus = (s) => allGames.find((g) => g.status === s);
const preGame = allGames.find((g) => g.status === 'pre' && g.winChance && g.start && !g.start.timeTbd) || byStatus('pre');
const edge = [];
if (T('South Carolina Upstate Women') && T('Coastal Carolina Women')) {
  edge.push({ ...preGame, id: 'kit-long', league: 'ncaaw', away: { ...T('South Carolina Upstate Women'), score: null, record: '4-6', rank: null, winner: false, tbd: false },
    home: { ...T('Coastal Carolina Women'), score: null, record: '7-2', rank: 24, winner: false, tbd: false }, tv: { label: 'ESPN+' } });
}
edge.push({ ...preGame, id: 'kit-pp', status: 'postponed', statusText: 'Postponed', winChance: null });
edge.push({ ...preGame, id: 'kit-tbd', home: { ...preGame.home, tbd: true, record: null }, winChance: null, note: 'NBA Cup final, Dec 16' });

const pills = today.pills;
const myPlayers = today.myPlayers || [];
const sectionsGame = (g) => g.sections || [{ key: 'summary', label: 'Summary' }, { key: 'box', label: 'Box score' }, { key: 'plays', label: 'Plays' }, { key: 'shots', label: 'Shots' }, { key: 'team', label: 'Team stats' }];
const teamSections = lakers.sections || [{ key: 'overview', label: 'Overview' }, { key: 'schedule', label: 'Schedule' }, { key: 'roster', label: 'Roster' }, { key: 'stats', label: 'Stats' }, { key: 'injuries', label: 'Injuries' }];
const playerSections = luka.sections || [{ key: 'overview', label: 'Overview' }, { key: 'stats', label: 'Stats' }, { key: 'log', label: 'Game log' }, { key: 'bio', label: 'Bio' }, { key: 'videos', label: 'Videos' }];

const state = { league: 'all', day: 'today', follow: false, search: '' };

// ---------- pieces built from RV answers ----------

function boxTable(g, side) {
  const box = g.box[side];
  const cols = g.box.columns.slice(0, 10);
  const fmt = (c, v) => (v == null ? null : String(v));
  const rows = (list) => list.map((p) => ({ name: p.player.name.short, sub: p.player.position,
    reason: p.played ? null : p.reason || 'Did not play', cells: Object.fromEntries(cols.map((c) => [c.key, fmt(c, p.stats ? p.stats[c.key] : null)])) }));
  return ui.statTable({ caption: `${ui.teamName(box.team)} box score`, columns: cols, sort: 'pts',
    sections: [{ label: 'Starters', rows: rows(box.players.filter((p) => p.starter)) }, { label: 'Bench', rows: rows(box.players.filter((p) => !p.starter)) }],
    totals: { name: 'Totals', cells: Object.fromEntries(cols.map((c) => [c.key, fmt(c, box.totals[c.key])])) } });
}

function logTable(p) {
  const cols = p.gameLog.columns.slice(0, 9);
  return ui.statTable({ caption: 'Game log', columns: cols, sections: [{ label: 'Game', rows: p.gameLog.rows.slice(0, 6).map((r) => ({
    name: `${r.isHome ? 'vs' : 'at'} ${r.opponent ? r.opponent.abbr || r.opponent.short : ''}`, sub: r.result ? r.result.text || r.result : null,
    cells: Object.fromEntries(cols.map((c) => [c.key, r.stats[c.key] == null ? null : String(r.stats[c.key])])) })) }] });
}

const statOf = (p, k) => (p.seasonAverages.stats.find((s) => s.key === k) || {}).value;
const bioOf = (p, k) => (p.bio.find((b) => b.key === k) || {}).value || null;

function myPlayerLine(m) {
  if (m.state === 'live' && m.live) return { line: m.live.line ? `${m.live.line.pts} PTS, ${m.live.game.statusText}` : m.live.game.statusText, live: true };
  if (m.next) {
    const opp = m.next.opponent ? m.next.opponent.abbr || m.next.opponent.short : '';
    const when = m.next.day === 'Today' ? m.next.time : m.next.day;
    return { line: `${when}, ${m.next.isHome ? 'vs' : 'at'} ${opp}`, live: false };
  }
  return { line: m.last ? m.last.text : null, live: false };
}

function leadersPanel() {
  const [first, ...rest] = leaders.rows;
  return ui.section({ title: 'Points per game', action: { label: 'All', href: '#stats' }, flush: true, body: html`
    ${ui.leaderTop({ player: first.player, team: first.team, value: ui.perGame(first.value), label: 'PTS' })}
    ${rest.map((r) => ui.leaderRow({ rank: r.rank, player: r.player, team: r.team, value: ui.perGame(r.value), href: '#player' }))}` });
}

// ---------- the kit, one column ----------

function tokensBlock() {
  const sw = ['ground', 'sheet', 'raised', 'field', 'ink', 'ink2', 'ink3', 'mark', 'line', 'edge', 'live', 'chip-on'];
  const sample = [...new Map(allGames.flatMap((g) => [g.home, g.away]).filter((t) => t && t.color).map((t) => [t.displayName, t])).values()].slice(0, 12);
  return html`
    <div class="kit-block"><h2 class="kit-h">Colour</h2>
      <div class="kit-sw">${sw.map((s) => html`<div><i class=${'sw-' + s}></i>${s}</div>`)}</div></div>
    <div class="kit-block"><h2 class="kit-h">Team colour</h2>
      <p class="kit-sub">Stage fill with its ink, and the chart mark on the sheet.</p>
      <div class="kit-teams">${sample.map((t) => html`<div class="kit-team tc" style=${teamStyle(t)}><b>${t.short}</b><span class="chart"><i></i>${t.abbr}</span></div>`)}</div></div>
    <div class="kit-block"><h2 class="kit-h">Type</h2>
      <div class="kit-type">
        <div class="row"><span class="t-title">Title</span><span>28 / 700</span></div>
        <div class="row"><span class="t-sec">Section</span><span>20 / 700</span></div>
        <div class="row"><span class="t-body">Body, <b class="w-semi">one name</b></span><span>17 / 400, 600</span></div>
        <div class="row"><span class="t-2">Secondary, records 17-5</span><span>15</span></div>
        <div class="row"><span class="t-cap">Caption, PTS REB AST</span><span>13</span></div>
        <div class="row"><span class="num n-xl">124</span><span class="num n-fig">36.3</span><span class="num n-row">7:30</span><span>60, 36, 24</span></div>
      </div></div>
    <div class="kit-block"><h2 class="kit-h">Space and shape</h2>
      <div class="kit-sp">${[1, 2, 3, 4, 5, 6, 7].map((n) => html`<i class=${'sp' + n}></i>`)}</div>
      <div class="kit-rad"><i class="rad-ctl"></i><i class="rad-panel"></i><i class="rad-round"></i></div></div>
    <div class="kit-block"><h2 class="kit-h">Icons</h2>
      <div class="kit-ico">${ICONS.map((n) => html`<span>${ui.icon(n)}</span>`)}${ICONS.slice(0, 9).map((n) => html`<span>${ui.icon(n, { fill: true })}</span>`)}</div></div>`;
}
const ICONS = ['basketball', 'chart-bar', 'play-circle', 'magnifying-glass', 'star', 'calendar-blank', 'caret-left', 'caret-right', 'caret-down',
  'x', 'x-circle', 'plus', 'check', 'speaker-high', 'speaker-x', 'play', 'pause', 'first-aid', 'graduation-cap', 'trophy', 'television-simple',
  'map-pin', 'arrows-down-up', 'clock-counter-clockwise', 'user', 'funnel-simple', 'caret-up'];

function todayBlock() {
  const days = [{ key: 'yesterday', label: 'Yesterday' }, { key: 'today', label: 'Today' }, { key: 'tomorrow', label: 'Tomorrow' }];
  const nba = today.leagues.find((l) => l.league === 'nba');
  const col = today.leagues.filter((l) => l.league === 'ncaam' || l.league === 'ncaaw').flatMap((l) => l.games);
  return html`<div class="kit-screen">
    ${ui.pageHeader({ title: 'Today', actions: [{ icon: 'calendar-blank', label: 'Pick a date', onClick: () => {} }] })}
    ${ui.searchField({ value: state.search, onInput: (e) => { state.search = e.target.value; paint(); }, onClear: () => { state.search = ''; paint(); } })}
    <div class="sheet sheet--flat">
      ${ui.section({ title: 'My players', open: true, body: html`
        <span class="only-a">${ui.strip(myPlayers.map((m) => { const l = myPlayerLine(m); return ui.playerCircle({ player: m.player, team: m.team, line: l.line, live: l.live, href: '#player' }); }))}</span>
        <span class="only-b">${ui.strip(myPlayers.map((m) => ui.photoTile({ player: m.player, team: m.team, line: myPlayerLine(m).line, href: '#player' })))}</span>` })}
      ${stories.subjects && stories.subjects.length ? ui.section({ title: 'Stories', open: true, body: ui.strip(stories.subjects.map((s) => ui.storyCircle({
        name: s.short || s.name, player: s.kind === 'player' ? { name: { full: s.name, short: s.short }, photo: s.image, jersey: null } : null, team: s.team || { color: s.color, logo: s.image }, unseen: s.unseen, href: '#watch' }))) }) : nothing}
      <div class="kit-block">
        ${ui.leaguePills(pills, state.league, (k) => { state.league = k; paint(); })}
        ${ui.daySwitch({ days, selected: state.day, onPick: (k) => { state.day = k; paint(); }, date: 'Dec 5' })}
      </div>
      ${ui.section({ title: 'NBA', action: { label: 'All', href: '#today' }, flush: true, body: nba.games.map((g) => ui.scoreRow(g, { href: '#game' })) })}
      ${ui.section({ title: 'College', flush: true, body: col.map((g) => ui.scoreRow(g, { href: '#game' })) })}
      ${ui.section({ title: 'Edge cases', flush: true, body: edge.map((g) => ui.scoreRow(g)) })}
      ${ui.section({ title: 'Loading', flush: true, body: ui.skeleton('score', 2) })}
      ${ui.section({ title: 'Injuries', body: ui.empty('No injuries reported') })}
    </div>
    ${ui.bottomBar('today')}
  </div>`;
}

// One tile per player: each side's leaders, a player shown once with their first category.
function leaderPairs(g) {
  const out = [];
  for (const [side, team] of [['away', g.header.away], ['home', g.header.home]]) {
    const seen = new Set();
    for (const l of g.leaders[side] || []) { if (seen.has(l.player.id) || seen.size >= 2) continue; seen.add(l.player.id); out.push([l, team]); }
  }
  return out;
}

function gameBlock(g, label) {
  const h = g.header;
  return html`<div class="kit-screen" aria-label=${label}>
    ${ui.gameStage({ game: h, winChance: g.winChance, sections: sectionsGame(g), selected: 'summary', meta: h.venue ? `${h.venue.name}${h.venue.city ? ', ' + h.venue.city : ''}` : null })}
    <div class="sheet">
      ${g.leaders && g.leaders.away && g.leaders.away.length ? ui.section({ title: 'Game leaders', open: true, body: ui.strip(leaderPairs(g).map(([l, t]) =>
        html`<span class="only-a">${ui.playerCircle({ player: l.player, team: t, line: `${l.text} ${l.key.toUpperCase()}` })}</span><span class="only-b">${ui.photoTile({ player: l.player, team: t, line: `${l.text} ${l.key.toUpperCase()}`, small: true })}</span>`)) }) : nothing}
      ${g.box && g.box.available ? ui.section({ title: `${ui.teamName(h.home)}`, flush: true, body: boxTable(g, 'home') }) : nothing}
      ${g.plays && g.plays.length ? ui.section({ title: 'Game flow', body: ui.gameFlow({ plays: g.plays, home: h.home, away: h.away, periods: g.lineScore ? g.lineScore.periods : [], league: h.league }) }) : nothing}
      ${g.shots && g.shots.list ? ui.section({ title: 'Shots', body: ui.shotChart({ shots: g.shots.list.filter((s) => s.side === 'away'), team: h.away, label: `${h.away.short} shots` }) }) : nothing}
    </div>
  </div>`;
}

function teamBlock(t) {
  const team = t.header.team;
  const groups = { G: 'Guards', F: 'Forwards', C: 'Centers' };
  const roster = Object.entries(groups).map(([k, label]) => [label, t.roster.filter((r) => (r.player.position || '')[0] === k)]).filter(([, l]) => l.length);
  return html`<div class="kit-screen">
    ${ui.teamStage({ team, line: t.standing ? t.standing.text : t.header.conference, record: t.record ? t.record.text : null, sections: teamSections, selected: 'overview', following: state.follow, onFollow: () => { state.follow = !state.follow; paint(); } })}
    <div class="sheet">
      ${t.next ? ui.section({ title: 'Next game', flush: true, body: ui.scoreRow(t.live || t.next) }) : nothing}
      ${ui.section({ title: 'Record', body: ui.figures([{ label: 'Home', value: t.record.home }, { label: 'Road', value: t.record.road }, { label: 'Last 10', value: t.record.last10 }, { label: 'Streak', value: t.record.streak ? t.record.streak.text : '-' }]) })}
      ${roster.map(([label, list]) => html`
        <span class="only-a">${ui.section({ title: label, flush: true, body: list.map((r) => ui.listRow({ lead: { player: r.player, team }, title: r.player.name.full, sub: [r.player.jersey ? `No. ${r.player.jersey}` : null, r.height].filter(Boolean).join(', ') || null, trail: ui.perGame(r.stats && r.stats.pts), trailSub: 'PTS', href: '#player' })) })}</span>
        <span class="only-b">${ui.section({ title: label, open: true, body: ui.strip(list.map((r) => ui.photoTile({ player: r.player, team, line: `${r.positionLabel || label.slice(0, -1)}, No. ${r.player.jersey || '-'}`, href: '#player' }))) })}</span>`)}
    </div>
  </div>`;
}

function playerBlock(p, { log = true } = {}) {
  const pl = p.header.player, team = p.header.team;
  const line = [p.header.positionLabel, pl.jersey ? `No. ${pl.jersey}` : null].filter(Boolean).join(', ');
  const games = (p.lastGames || []).slice().reverse().map((g) => ({ value: g.stats.pts, opp: g.opponent ? g.opponent.abbr || g.opponent.short : '', result: g.result }));
  return html`<div class="kit-screen">
    ${ui.playerStage({ player: pl, team, line, sections: playerSections, selected: 'overview', following: true })}
    <div class="sheet">
      ${ui.section({ title: p.seasonAverages.season ? `${p.seasonAverages.season} season` : 'Season', body: ui.figures(['pts', 'reb', 'ast'].map((k) => { const r = (p.seasonRanks || []).find((x) => x.key === k); return { label: k.toUpperCase(), value: ui.perGame(statOf(p, k)), rank: r ? r.rankText : null }; })) })}
      ${ui.section({ title: 'Facts', body: ui.factsGrid([{ label: 'Height', value: bioOf(p, 'height') }, { label: 'Age', value: bioOf(p, 'age') }, { label: 'Position', value: bioOf(p, 'position') },
        { label: 'From', value: bioOf(p, 'birthplace') || bioOf(p, 'hometown') }, { label: 'Experience', value: bioOf(p, 'experience') || bioOf(p, 'class') }, { label: 'Jersey', value: bioOf(p, 'jersey') }]) })}
      ${games.length ? ui.section({ title: `Last ${games.length} games`, body: ui.lastGames({ games, average: statOf(p, 'pts'), team }) }) : ui.section({ title: 'Last games', body: ui.empty('No games yet this season') })}
      ${log && p.gameLog && p.gameLog.rows.length ? ui.section({ title: 'Game log', flush: true, body: logTable(p) }) : nothing}
      ${log && shots && shots.list && shots.list.length ? ui.section({ title: 'Shots, last game', body: ui.shotChart({ shots: shots.list, team, label: 'Shots' }) }) : nothing}
    </div>
  </div>`;
}

function controlsBlock() {
  const lak = lakers.header.team;
  return html`<div class="kit-block"><h2 class="kit-h">Controls</h2>
    <div class="kit-row">${ui.followButton({ following: false, name: 'Lakers' })}${ui.followButton({ following: true, name: 'Lakers' })}
      ${ui.iconButton({ icon: 'caret-left', label: 'Back', href: '#' })}${ui.iconButton({ icon: 'x', label: 'Close', onClick: () => {} })}</div>
    <div class="kit-onteam tc" style=${teamStyle(lak)}>${ui.followButton({ following: false, name: 'Lakers' })}${ui.followButton({ following: true, name: 'Lakers' })}</div>
    ${ui.searchField({ value: 'injuries', onInput: () => {}, onClear: () => {} })}
    <div class="kit-row">${[['s', 'Luka'], ['m', 'Luka'], ['l', 'Luka'], ['xl', 'Luka']].map(([s]) => ui.avatar(luka.header.player, luka.header.team, s))}
      ${ui.avatar(proctor.header.player, proctor.header.team, 'l')}${ui.avatar(proctor.header.player, proctor.header.team, 'xl')}
      ${ui.avatar({ ...luka.header.player, photo: null, jersey: null }, luka.header.team, 'xl')}</div>
    <div class="kit-row">${ui.photoTile({ player: luka.header.player, team: luka.header.team, line: 'Guard, No. 77' })}
      ${ui.photoTile({ player: proctor.header.player, team: proctor.header.team, line: 'Forward, No. 12' })}</div>
    ${ui.section({ title: 'Lists', flush: true, body: html`
      ${(lakers.injuries || []).slice(0, 2).map((i) => ui.listRow({ lead: { player: i.player, team: lakers.header.team }, title: i.player.name.full, sub: [i.status, i.detail].filter(Boolean).join(', '), trail: i.pointsPerGame != null ? ui.perGame(i.pointsPerGame) : null, trailSub: 'PTS', href: '#player' }))}
      ${ui.listRow({ lead: { team: lakers.header.team }, title: 'Los Angeles Lakers', sub: 'NBA, 17-5', href: '#team' })}
      ${ui.listRow({ lead: { icon: 'clock-counter-clockwise' }, title: 'injuries', href: '#search' })}` })}
    ${ui.section({ title: 'Loading', flush: true, body: ui.skeleton('list', 2) })}
    <div class="kit-block"><h2 class="kit-h">Bottom bar</h2>${ui.bottomBar('stats')}</div>
  </div>`;
}

function column(theme, set) {
  return html`<div class=${'kit-col set-' + set} data-theme=${theme}>
    <p class="kit-label">${theme === 'light' ? 'Light' : 'Dark'}, Set ${set.toUpperCase()} ${set === 'a' ? '(FotMob)' : '(MLS)'}</p>
    ${todayBlock()}
    ${gameBlock(live, 'Live game')}
    ${gameBlock(final, 'Final')}
    ${gameBlock(pre, 'Before the game')}
    ${teamBlock(lakers)}
    ${teamBlock(scw)}
    ${playerBlock(luka)}
    ${playerBlock(proctor, { log: false })}
    <div class="kit-screen"><div class="sheet sheet--flat">${leadersPanel()}</div></div>
    ${controlsBlock()}
    ${tokensBlock()}
  </div>`;
}

const COLS = { la: ['light', 'a'], lb: ['light', 'b'], da: ['dark', 'a'], db: ['dark', 'b'] };
const pick = (q.get('col') || 'la,lb,da,db').split(',').filter((c) => COLS[c]);
const root = document.getElementById('kit');
root.classList.toggle('is-one', pick.length === 1);
function paint() { render(html`${pick.map((c) => column(...COLS[c]))}`, root); }
paint();
document.documentElement.dataset.ready = '1';
