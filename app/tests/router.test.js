import { test, eq, deep, ok, run } from './harness.js';
import { parse, href, TABS } from '../core/router.js';

/* every route of the old grammar: [hash, name, params, canonical hash] */
const CASES = [
  ['', 'today', {}, '#today'],
  ['#home', 'today', {}, '#today'],
  ['#scores', 'today', {}, '#today'],
  ['#today', 'today', {}, '#today'],
  ['#daily', 'today', {}, '#today'],
  ['#daily/mystery', 'today', {}, '#today'],
  ['#nba', 'today', { league: 'nba' }, '#nba'],
  ['#ncaaw', 'today', { league: 'ncaaw' }, '#ncaaw'],
  ['#today/wnba', 'today', { league: 'wnba' }, '#wnba'],
  /* round 11: the Leagues tab is back (the old LEAGUES side of Games). The old Stats addresses open it, with the league
     from the address or else the strip's shared choice; a full leader list stays a child page */
  ['#stats', 'leagues', {}, '#leagues'],
  ['#leagues', 'leagues', {}, '#leagues'],
  ['#leagues/injuries', 'leagues', { section: 'injuries' }, '#leagues/injuries'],
  ['#stats/ncaam', 'leagues', { league: 'ncaam', section: 'stats' }, '#league/ncaam/stats'],
  ['#stats/nba/reb', 'league', { league: 'nba', section: 'stats', cat: 'reb' }, '#league/nba/stats/reb'],
  ['#stats/unrivaled', 'unrivaled', {}, '#unr'],
  ['#stats/injuries', 'leagues', { section: 'injuries' }, '#leagues/injuries'],
  ['#stats/recruits', 'leagues', { section: 'recruits' }, '#leagues/recruits'],
  ['#stats/news', 'leagues', { section: 'news' }, '#leagues/news'],
  ['#stats/leaders', 'leagues', { section: 'stats' }, '#leagues/stats'],
  ['#standings', 'leagues', { section: 'standings' }, '#leagues/standings'],
  ['#record', 'leagues', { section: 'standings' }, '#leagues/standings'],
  ['#record/wnba', 'leagues', { league: 'wnba', section: 'standings' }, '#league/wnba/standings'],
  ['#league/nba', 'leagues', { league: 'nba' }, '#league/nba'],
  ['#league/nba/overview', 'leagues', { league: 'nba' }, '#league/nba'],
  ['#league/nba/media', 'leagues', { league: 'nba', section: 'news' }, '#league/nba/news'],
  ['#league/wnba/games', 'today', { league: 'wnba' }, '#wnba'],
  ['#league/ncaaw/recruits', 'leagues', { league: 'ncaaw', section: 'recruits' }, '#league/ncaaw/recruits'],
  ['#news/latest', 'leagues', { section: 'news' }, '#leagues/news'],
  /* round 11: no Following tab; round 11 F (Ray): no Following pill either. Its addresses open For you (the follows row
     on top of the feed); My teams and My players open the Edit sheet on that list */
  ['#following', 'foryou', {}, '#foryou'],
  ['#following/leagues', 'foryou', {}, '#foryou'],
  ['#following/games', 'foryou', {}, '#foryou'],
  ['#following/news', 'foryou', {}, '#foryou'],
  ['#foryou/games', 'foryou', {}, '#foryou'],
  ['#foryou/leagues', 'foryou', {}, '#foryou'],
  ['#foryou/popular', 'foryou', { view: 'popular' }, '#foryou/popular'],
  ['#foryou', 'foryou', {}, '#foryou'],
  ['#watch', 'watch', {}, '#watch'],
  ['#search', 'search', {}, '#search'],
  ['#game/nba/401910201', 'game', { league: 'nba', id: '401910201' }, '#game/nba/401910201'],
  ['#game/nba/401910201/p/3945274', 'game', { league: 'nba', id: '401910201', player: '3945274' }, '#game/nba/401910201/p/3945274'],
  ['#game/ncaaw/401700001/box', 'game', { league: 'ncaaw', id: '401700001', section: 'box' }, '#game/ncaaw/401700001/box'],
  ['#team/nba/13', 'team', { league: 'nba', id: '13' }, '#team/nba/13'],
  ['#team/nba/13/roster', 'team', { league: 'nba', id: '13', section: 'roster' }, '#team/nba/13/roster'],
  ['#player/ncaaw/5240010', 'player', { league: 'ncaaw', id: '5240010' }, '#player/ncaaw/5240010'],
  ['#player/ncaaw/5240010/gamelog', 'player', { league: 'ncaaw', id: '5240010', section: 'gamelog' }, '#player/ncaaw/5240010/gamelog'],
  ['#recruit/girls/2027/jane-doe', 'recruit', { gender: 'girls', year: '2027', slug: 'jane-doe' }, '#recruit/girls/2027/jane-doe'],
  ['#unr', 'unrivaled', {}, '#unr'],
  ['#unr/club/breeze', 'unrivaled', { kind: 'club', id: 'breeze' }, '#unr/club/breeze'],
  ['#settings', 'settings', {}, '#settings'],
  ['#settings/follows', 'settings', { cat: 'follows' }, '#settings/follows'],
  ['#nonsense/route', 'today', {}, '#today'],
  ['#team/nba/13/', 'team', { league: 'nba', id: '13' }, '#team/nba/13'],
];
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

test('parse and href round-trip every route', () => {
  for (const [h, name, params, canon] of CASES) {
    const r = parse(h);
    eq(r.name, name, h);
    deep(strip(r.params), params, h);
    eq(href(r), canon, h);
    deep(strip(parse(canon).params), params, 'canon ' + canon);
  }
});

test('round 11 F: the old My teams and My players addresses open For you with the Edit sheet on that list', () => {
  for (const [h, edit] of [['#following/teams', 'teams'], ['#following/players', 'players'], ['#foryou/teams', 'teams'], ['#foryou/players', 'players']]) {
    const r = parse(h); eq(r.name, 'foryou', h); eq(r.params.edit, edit, h); ok(r.moved, h + ' is rewritten in place'); eq(href(r), '#foryou', h);
  }
});

test('tab roots are marked', () => {
  ok(parse('#stats').tab); ok(parse('#stats').moved); ok(parse('#nba').tab); ok(parse('#stats/nba').moved); ok(parse('#league/nba').tab); ok(parse('#foryou').tab); ok(parse('#following').moved); ok(parse('#following/teams').moved); ok(parse('#foryou/teams').moved); ok(parse('#foryou/games').moved); ok(!parse('#foryou/popular').moved); ok(!parse('#league/nba').moved);
  ok(!parse('#league/nba/stats/pts').tab); ok(!parse('#game/nba/1').tab); ok(!parse('#settings').tab);
  eq(TABS.join(), 'today,leagues,foryou,watch');
});

test('href accepts a name and params', () => {
  eq(href('player', { league: 'nba', id: 7 }), '#player/nba/7');
  eq(href('team', { league: 'wnba', id: '3', section: 'roster' }), '#team/wnba/3/roster');
});

run();
