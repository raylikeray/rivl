// The design system on one page (app/kit.html): FotMob's language for basketball, light and dark, every component
// drawn from RV (?fx=1 answers from the fixtures). ?col=l or ?col=d shows one theme. Blocks carry data-k for the
// side-by-side compare shots (tools in /home/claude/audit/fotmob/tools).
import { html, render, nothing } from '../../app/core/html.js';
import * as ui from '../../app/ui/components/index.js';
import { teamStyle } from '../../app/ui/color.js';

const q = new URLSearchParams(location.search);
const RV = window.RV;
if (q.get('fx') === '1') await RV.useFixtures(true);

const LIVE = ['nba', '401910201'], FINAL = ['nba', '401909952'], PRE = ['nba', '401910203'];
const [today, live, final, pre, lakers, scw, luka, proctor, leaders, wnbaLeaders, stand, stories] = await Promise.all([
  RV.today(), RV.game(...LIVE), RV.game(...FINAL), RV.game(...PRE), RV.team('nba', '13'), RV.team('ncaaw', '2579'),
  RV.player('nba', '3945274'), RV.player('ncaaw', '5315599'), RV.leaders('nba', { stat: 'pts', limit: 6 }),
  RV.leaders('wnba', { stat: 'pts', limit: 3 }).catch(() => null), RV.standings('nba'), RV.stories(),
]);

const state = { league: 'all', day: 'today', open: { nba: true, col: true }, all: true, view: 'short', tab: 'overview', news: 'foryou',
  follow: false, sugg: [false, true, false], cats: [true, false, true], filter: [true, false, true, true], q: '' };
const paintSoon = () => paint();

const days = [{ key: 'tue', label: 'Tue 2 Dec' }, { key: 'yesterday', label: 'Yesterday' }, { key: 'today', label: 'Today' }, { key: 'tomorrow', label: 'Tomorrow' }, { key: 'sat', label: 'Sat 6 Dec' }];
const nba = today.leagues.find((l) => l.league === 'nba');
const college = today.leagues.filter((l) => l.league === 'ncaam' || l.league === 'ncaaw');
const mark = (t) => ui.logo(t, 'flag');
const lakersTeam = lakers.header.team;

const statOf = (p, k) => (p.seasonAverages.stats.find((s) => s.key === k) || {}).value;
const bioOf = (p, k) => (p.bio.find((b) => b.key === k) || {}).value || null;
const ago = (w) => (w && (w.relative || w.day)) || '';
const k = (name, body) => html`<div class="kit-k" data-k=${name}>${body}</div>`;

// ---------- Games ----------
function gamesScreen() {
  const myTeams = (today.myTeams || []).filter((m) => m.next || m.live).slice(0, 3);
  return html`<div class="kit-screen">
    ${k('games-top', html`${ui.gamesBar({ title: 'Games', live: { on: !!state.live, count: 2, onToggle: () => { state.live = !state.live; paintSoon(); } }, onCalendar: () => {} })}<div class="kit-onwhite">${ui.dayTabs({ items: days.slice(1, 4).map((d, i) => ({ key: d.key, label: d.label, sub: ['Fri, Dec 4', 'Sat, Dec 5', 'Sun, Dec 6'][i], long: d.label, selected: d.key === state.day })), onPick: (d) => { state.day = d; paintSoon(); } })}</div>`)}
    <div class="stack">
      ${k('pills', ui.leaguePills(today.pills, state.league, (x) => { state.league = x; paintSoon(); }))}
      ${stories.subjects && stories.subjects.length ? k('stories', ui.strip(stories.subjects.slice(0, 5).map((s) => ui.storyCircle({ name: s.short || s.name,
        player: s.kind === 'player' ? { name: { full: s.name, short: s.short }, photo: s.image, jersey: null } : null, team: s.team || { color: s.color, logo: s.image }, unseen: s.unseen, href: '#watch' })), 'Stories')) : nothing}
      ${myTeams.length ? k('myteams', ui.leagueCard({ title: 'My teams', mark: ui.glyph('games', { cls: 'gly gly--s' }), games: myTeams.map((m) => m.live || m.next), rowHref: () => '#game' })) : nothing}
      ${k('league-card', ui.leagueCard({ title: 'NBA', mark: mark(lakersTeam), games: nba.games.slice(0, 4), open: state.open.nba, onToggle: () => { state.open.nba = !state.open.nba; paintSoon(); }, rowHref: () => '#game' }))}
      ${ui.leagueCard({ title: "Men's and Women's College", mark: ui.glyph('games', { cls: 'gly gly--s' }), games: college.flatMap((l) => l.games).slice(0, 3), open: state.open.col, onToggle: () => { state.open.col = !state.open.col; paintSoon(); } })}
      ${k('hide-all', ui.hideAll({ open: state.all, onToggle: () => { state.all = !state.all; paintSoon(); }, note: 'WNBA and Unrivaled are in their off season' }))}
      ${ui.card({ title: 'Loading', body: ui.skeleton('match', 2) })}
      ${ui.card({ title: 'Injuries', body: ui.empty('No injuries reported') })}
    </div>
    ${k('bottom-bar', ui.bottomBar('today'))}
  </div>`;
}

// ---------- Game page ----------
const gameSections = [{ key: 'summary', label: 'Summary' }, { key: 'box', label: 'Box score' }, { key: 'plays', label: 'Plays' }, { key: 'shots', label: 'Shots' }, { key: 'team', label: 'Team stats' }, { key: 'h2h', label: 'Head to head' }];
function boxTable(g, side) {
  const box = g.box[side];
  const cols = g.box.columns.slice(0, 8);
  const rows = (list) => list.map((p) => ({ name: p.player.name.short, sub: p.player.position, reason: p.played ? null : p.reason || 'Did not play',
    cells: Object.fromEntries(cols.map((c) => [c.key, p.stats && p.stats[c.key] != null ? String(p.stats[c.key]) : null])) }));
  return ui.statTable({ caption: `${ui.teamName(box.team)} box score`, columns: cols, sort: 'pts',
    sections: [{ label: 'Starters', rows: rows(box.players.filter((p) => p.starter)) }, { label: 'Bench', rows: rows(box.players.filter((p) => !p.starter).slice(0, 4)) }],
    totals: { name: 'Totals', cells: Object.fromEntries(cols.map((c) => [c.key, box.totals[c.key] == null ? null : String(box.totals[c.key])])) } });
}
function gameScreen(g, name) {
  const h = g.header;
  return html`<div class="kit-screen">
    ${k('match-header-' + name, ui.matchHeader({ game: h, sections: gameSections, selected: 'summary', note: h.status === 'pre' ? 'NBA Cup' : null }))}
    <div class="stack">
      ${g.winChance && h.status !== 'final' ? k('who-will-win', ui.whoWillWin({ home: h.home, away: h.away, chance: g.winChance, basis: g.winChance.live ? 'Live' : 'RIVL model' })) : nothing}
      ${g.box && g.box.available ? ui.card({ title: ui.teamName(h.home), mark: ui.logo(h.home, 'flag'), flush: true, body: boxTable(g, 'home') }) : nothing}
    </div></div>`;
}

// ---------- Team page ----------
const teamSections = [{ key: 'overview', label: 'Overview' }, { key: 'news', label: 'News' }, { key: 'schedule', label: 'Schedule' }, { key: 'table', label: 'Table' }, { key: 'roster', label: 'Roster' }, { key: 'stats', label: 'Stats' }];
function headerTrio(fn, name) {
  return html`${['a', 'b', 'c'].map((o) => html`<p class="kit-label">Header ${o.toUpperCase()}</p><div class=${'hdr-' + o}>${k(name + '-' + o, fn())}</div>`)}`;
}
function westRows() {
  const g = stand.groups.find((x) => x.id === 'western-conference') || stand.groups[0];
  return g.rows.slice(0, 11);
}
function teamScreen(t) {
  const team = t.header.team;
  const sched = (t.schedule || []).filter((s) => s.result).slice(-3);
  return html`<div class="kit-screen">
    ${headerTrio(() => ui.teamHeader({ team, line: t.standing ? t.standing.text : t.header.conference, sections: teamSections, selected: 'table', following: state.follow, onFollow: () => { state.follow = !state.follow; paintSoon(); } }), 'team-header')}
    <div class="stack">
      ${k('segmented', ui.segmented({ items: [{ key: 'short', label: 'Short' }, { key: 'full', label: 'Full' }, { key: 'form', label: 'Form' }], selected: state.view, onPick: (v) => { state.view = v; paintSoon(); }, menu: { label: 'West', onClick: () => {} } }))}
      ${['short', 'full', 'form'].map((v) => k('table-' + v, ui.card({ title: 'NBA 2026-27, West', mark: ui.logo(team, 'flag'), href: '#stats', flush: true,
        body: html`${ui.standings({ rows: westRows(), view: v, highlight: team.id })}${v === 'short' ? ui.legend([{ zone: 'playoff', label: 'Playoffs' }, { zone: 'play-in', label: 'Play-in' }]) : nothing}` })))}
      ${sched.length ? k('team-matches', ui.card({ title: 'Recent games', href: '#', flush: true, body: sched.map((s) => ui.matchRow(s.game, { result: s.result.won ? 'W' : 'L', href: '#game' })) })) : nothing}
      ${ui.card({ title: 'Roster', flush: true, href: '#', body: t.roster.slice(0, 4).map((r) => ui.listRow({ lead: { player: r.player, team }, title: r.player.name.full, sub: [r.player.position, r.player.jersey ? 'No. ' + r.player.jersey : null].filter(Boolean).join(', '), trail: ui.perGame(r.stats && r.stats.pts), href: '#player' })) })}
    </div></div>`;
}

// ---------- Player page ----------
const playerSections = [{ key: 'profile', label: 'Profile' }, { key: 'games', label: 'Games' }, { key: 'stats', label: 'Stats' }, { key: 'career', label: 'Career' }];
function playerScreen(p, name) {
  const pl = p.header.player, team = p.header.team;
  const ranks = p.seasonRanks || [];
  const rk = (key) => { const r = ranks.find((x) => x.key === key); return r ? r.rankText : null; };
  return html`<div class="kit-screen">
    ${headerTrio(() => ui.playerHeader({ player: pl, team, sections: playerSections, selected: 'profile', following: true }), 'player-header-' + name)}
    <div class="stack">
      ${k('facts-' + name, ui.card({ body: ui.factsGrid([{ label: 'Height', value: bioOf(p, 'height') }, { label: 'Age', value: bioOf(p, 'age') ? bioOf(p, 'age') + ' years' : null, sub: bioOf(p, 'born') },
        { label: 'Country', value: bioOf(p, 'country') }, { label: 'Jersey', value: pl.jersey }, { label: 'Position', value: bioOf(p, 'position') }, { label: 'Experience', value: bioOf(p, 'experience') || bioOf(p, 'class') }]) }))}
      ${k('stat-card-' + name, ui.statCard({ title: `${team.leagueLabel || 'NBA'} ${p.seasonAverages.season || ''}`, mark: ui.logo(team, 'flag'), href: '#',
        items: [{ label: 'Games', value: statOf(p, 'gp') }, { label: 'Rebounds', sub: rk('reb'), value: ui.perGame(statOf(p, 'reb')) }, { label: 'Points', sub: rk('pts'), value: ui.perGame(statOf(p, 'pts')), pill: true }] }))}
    </div></div>`;
}

// ---------- Stats ----------
function topCards() {
  const mk = (L, label) => { const [f, ...r] = L.rows; return { label, first: { player: f.player, team: f.team, value: ui.perGame(f.value), href: '#player' },
    rest: r.slice(0, 2).map((x) => ({ player: x.player, team: x.team, value: ui.perGame(x.value), href: '#player' })), href: '#stats' }; };
  const out = [mk(leaders, 'NBA points per game')];
  if (wnbaLeaders && wnbaLeaders.rows && wnbaLeaders.rows.length) out.push(mk(wnbaLeaders, 'WNBA points per game'));
  (today.topScorers || []).filter((t) => t.league !== 'nba' && t.league !== 'wnba' && t.rows.length).forEach((t) => out.push(mk(t, `${t.label} points per game`)));
  return out;
}
function statsScreen() {
  const [first, ...rest] = leaders.rows;
  return html`<div class="kit-screen">
    ${k('page-header', html`${ui.pageHeader({ title: 'Stats', actions: [{ icon: 'find', label: 'Search', href: '#search' }] })}${ui.tabRow([{ key: 'leaders', label: 'Leaders' }, { key: 'standings', label: 'Standings' }, { key: 'recruits', label: 'Recruits' }], 'leaders')}`)}
    <div class="stack">
      ${ui.leaguePills(today.pills, 'all')}
      ${k('top-players', ui.topPlayers({ title: 'Top scorers', href: '#stats', cards: topCards() }))}
      ${k('leader-list', ui.card({ title: 'Points per game', href: '#stats', flush: true, body: [first, ...rest].slice(0, 4).map((r, i) => ui.listRow({ rank: r.rank, lead: { player: r.player, team: r.team }, title: r.player.name.full,
        trail: i === 0 ? html`<span class="lr-trail is-top">${ui.perGame(r.value)}</span>` : ui.perGame(r.value), href: '#player' })) }))}
    </div></div>`;
}

// ---------- News ----------
const newsTabs = [{ key: 'foryou', label: 'For you' }, { key: 'latest', label: 'Latest' }, { key: 'injuries', label: 'Injuries' }, { key: 'recruiting', label: 'Recruiting' }];
const articles = () => [...(lakers.news || []), ...(luka.news || []), ...(scw.news || [])].map((n) => ({ image: n.image, headline: n.headline, source: 'ESPN', when: ago(n.published), href: '#news' }));
function newsScreen() {
  const a = articles();
  return html`<div class="kit-screen news">
    ${k('news-top', html`${ui.pageHeader({ title: 'News', actions: [{ icon: 'sliders', label: 'Filter', onClick: () => {} }] })}${ui.tabRow(newsTabs, state.news, { onPick: (t) => { state.news = t; paintSoon(); } })}`)}
    <div class="kit-news">
      ${k('trending', html`${ui.trending()}<div class="kit-gap"></div>${a[0] ? ui.heroArticle(a[0]) : nothing}`)}
      ${k('news-list', html`<div class="na-list">${a.slice(1, 4).map(ui.listArticle)}</div>`)}
    </div></div>`;
}
function articleScreen() {
  const a = articles();
  const h = final.header;
  const clip = (final.highlights || [])[0];
  return k('article', ui.articlePage({ image: a[0] && a[0].image, headline: a[0] ? a[0].headline : 'Lakers hold off the Hawks', source: 'ESPN', when: 'Dec 4, 2026 at 11:10 PM',
    body: ['Luka Doncic scored 41 points and the Lakers held off a late Atlanta run to win their fourth straight at home.', 'Doncic hit three threes in the final five minutes, and Austin Reaves added 22 points and eight assists.'],
    game: { game: h, day: h.start ? h.start.day : 'Yesterday', label: 'NBA' }, clip: clip ? { image: clip.thumbnail || clip.image, title: clip.title || clip.headline, duration: clip.durationText || null, href: '#watch' } : null,
    categories: [{ team: null, label: 'NBA', following: state.cats[0] }, { team: h.home, label: ui.teamName(h.home), following: state.cats[1] }, { team: h.away, label: ui.teamName(h.away), following: state.cats[2] }]
      .map((c, i) => ({ ...c, onToggle: () => { state.cats[i] = !state.cats[i]; paintSoon(); } })),
    related: a.slice(1, 3) }));
}
function filterScreen() {
  const teams = (today.myTeams || []).slice(0, 4).map((m) => m.team);
  return k('filter', ui.filterSheet({ items: teams.map((t, i) => ({ team: t, label: ui.teamName(t), on: state.filter[i] })), onToggle: (i) => { state.filter[i] = !state.filter[i]; paintSoon(); } }));
}

// ---------- Controls ----------
function controls() {
  const sugg = [lakersTeam, scw.header.team, live.header.away];
  return html`<div class="kit-block"><h2 class="kit-h">Controls</h2>
    ${k('follow-band', html`<div class="band tc kit-onband" style=${teamStyle(lakersTeam)}>${ui.followButton({ following: false, name: 'Lakers' })}${ui.followButton({ following: true, name: 'Lakers' })}</div>`)}
    ${k('follow-list', html`${ui.secTitle('Suggested', { action: { label: 'Not now', href: '#' } })}<div class="kit-gap"></div><div class="frs">${sugg.map((t, i) => ui.followRow({ lead: { team: t }, title: ui.teamName(t), following: state.sugg[i], onToggle: () => { state.sugg[i] = !state.sugg[i]; paintSoon(); } }))}</div>`)}
    ${k('form-chips', html`<div class="kit-row">${ui.formChips(['W', 'W', 'L', 'W', 'W'])}${ui.liveMark('Q3 4:39')}</div>`)}
    ${ui.searchField({ value: state.q, onInput: (e) => { state.q = e.target.value; paintSoon(); }, onClear: () => { state.q = ''; paintSoon(); }, onCancel: () => {}, placeholder: 'Search teams, players, games' })}
    <div class="kit-row">${[['xs'], ['s'], ['m'], ['l'], ['xl']].map(([s]) => ui.avatar(luka.header.player, luka.header.team, s))}${ui.avatar({ ...proctor.header.player, photo: null }, proctor.header.team, 'xl')}</div>
    <div class="kit-row">${['games', 'news', 'stats', 'watch', 'search', 'trend', 'check', 'play', 'back', 'chevronRight', 'bell', 'share', 'sliders', 'gear', 'history'].map((n) => ui.glyph(n))}${ui.calendarGlyph(5)}</div>
  </div>`;
}

function tokens() {
  const sw = ['ground', 'card', 'card-head', 'ink', 'ink2', 'ink3', 'line', 'row-hi', 'seg-track', 'hide', 'accent', 'live', 'win', 'loss', 'zone-top', 'zone-mid'];
  return html`<div class="kit-block"><h2 class="kit-h">Colour</h2><div class="kit-sw">${sw.map((s) => html`<div><i class=${'sw-' + s}></i>${s}</div>`)}</div>
    <h2 class="kit-h">Type</h2><div class="kit-type">
      <span class="ph-title">Large 34</span><span class="band-name">Band 22 bold</span><span class="st-t">Section 20 bold</span>
      <span class="art-p">Read 17</span><span class="mr-n">Body 15, match names</span><span class="card-t">Card title 15 semibold</span>
      <span class="tab">Tab 14 semibold</span><span class="fact-l">Label 13</span><span class="mr-rec">Record 12</span><span class="tab-label">Bar 10</span></div></div>`;
}

function column(theme) {
  return html`<div class="kit-col" data-theme=${theme}>
    <p class="kit-label">${theme === 'light' ? 'Light' : 'Dark'}</p>
    ${gamesScreen()}
    ${gameScreen(live, 'live')}${gameScreen(final, 'final')}${gameScreen(pre, 'pre')}
    ${teamScreen(lakers)}
    ${playerScreen(luka, 'luka')}${playerScreen(proctor, 'proctor')}
    ${statsScreen()}
    ${newsScreen()}${articleScreen()}${filterScreen()}
    ${controls()}${tokens()}
  </div>`;
}

const pick = (q.get('col') || 'l,d').split(',').filter((c) => c === 'l' || c === 'd');
const root = document.getElementById('kit');
root.classList.toggle('is-one', pick.length === 1);
function paint() { render(html`${pick.map((c) => column(c === 'l' ? 'light' : 'dark'))}`, root); }
paint();
document.documentElement.dataset.ready = '1';
