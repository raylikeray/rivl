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
  /* round 6 AA: no Leagues tab. The old Leagues addresses open the Games tab's LEAGUES side (view: 'leagues'), with the
     league from the address or else the strip's shared choice; a full leader list stays a child page */
  ['#stats', 'today', { view: 'leagues' }, '#leagues'],
  ['#leagues', 'today', { view: 'leagues' }, '#leagues'],
  ['#stats/ncaam', 'today', { view: 'leagues', league: 'ncaam', section: 'stats' }, '#league/ncaam/stats'],
  ['#stats/nba/reb', 'league', { league: 'nba', section: 'stats', cat: 'reb' }, '#league/nba/stats/reb'],
  ['#stats/unrivaled', 'unrivaled', {}, '#unr'],
  ['#stats/injuries', 'today', { view: 'leagues', section: 'injuries' }, '#leagues/injuries'],
  ['#stats/recruits', 'today', { view: 'leagues', section: 'recruits' }, '#leagues/recruits'],
  ['#stats/news', 'today', { view: 'leagues', section: 'news' }, '#leagues/news'],
  ['#stats/leaders', 'today', { view: 'leagues', section: 'stats' }, '#leagues/stats'],
  ['#standings', 'today', { view: 'leagues', section: 'standings' }, '#leagues/standings'],
  ['#record', 'today', { view: 'leagues', section: 'standings' }, '#leagues/standings'],
  ['#record/wnba', 'today', { view: 'leagues', league: 'wnba', section: 'standings' }, '#league/wnba/standings'],
  ['#league/nba', 'today', { view: 'leagues', league: 'nba' }, '#league/nba'],
  ['#league/nba/overview', 'today', { view: 'leagues', league: 'nba' }, '#league/nba'],
  ['#league/nba/media', 'today', { view: 'leagues', league: 'nba', section: 'news' }, '#league/nba/news'],
  ['#league/wnba/games', 'today', { league: 'wnba' }, '#wnba'],
  ['#league/ncaaw/recruits', 'today', { view: 'leagues', league: 'ncaaw', section: 'recruits' }, '#league/ncaaw/recruits'],
  ['#news/latest', 'today', { view: 'leagues', section: 'news' }, '#leagues/news'],
  ['#foryou', 'foryou', {}, '#foryou'],
  ['#watch', 'watch', {}, '#watch'],
  ['#following', 'following', {}, '#following'],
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

test('tab roots are marked', () => {
  ok(parse('#stats').tab); ok(parse('#stats').moved); ok(parse('#nba').tab); ok(parse('#stats/nba').moved); ok(parse('#league/nba').tab); ok(parse('#foryou').tab);
  ok(!parse('#league/nba/stats/pts').tab); ok(!parse('#game/nba/1').tab); ok(!parse('#settings').tab);
  eq(TABS.join(), 'today,following,foryou,watch');
});

test('href accepts a name and params', () => {
  eq(href('player', { league: 'nba', id: 7 }), '#player/nba/7');
  eq(href('team', { league: 'wnba', id: '3', section: 'roster' }), '#team/wnba/3/roster');
});

run();
