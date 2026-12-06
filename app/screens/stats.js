/* Leagues tab root (#stats): Sofascore's competition list. Round 5, stream Z (Ray, Dec 6: the Stats tab "needs a complete
   redesign because there's more information in it than stats: stats, injuries, news, recruits ... Match the Sofa app").
   The tab is a hub: a white card per league (NBA, WNBA with Unrivaled under it, Men's college, Women's college, High
   school recruits) with its mark, name, scope line, follow star and chevron; followed leagues first. A tap opens the
   league's page (screens/league.js: Overview, Games, Standings, Stats, Injuries, News, Recruits, Bracket).
   The address stays #stats (bookmarks). The old section addresses land here:
     #stats/injuries, #stats/news, #standings, #stats/standings   the same list, each card opening that section
     #stats/recruits (and #news/recruiting)                     High school recruits: commitments, stories, the rankings
   #stats/<lk>[/<stat>] and #record[/<lk>] move to the league page in core/router.js. */
import { html, nothing, key } from '../core/html.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import { recruitsBlock } from './league.js';
import { newsSection } from './news.js';

const LEAGUES = [
  { key: 'nba', name: 'NBA', scope: 'USA, men' },
  { key: 'wnba', name: 'WNBA', scope: 'USA, women', sub: { key: 'unrivaled', name: 'Unrivaled', scope: 'USA, women, 3-on-3 winter league', href: '#unr' } },
  { key: 'ncaam', name: "Men's college", scope: 'NCAA Division I' },
  { key: 'ncaaw', name: "Women's college", scope: 'NCAA Division I' },
];
const HS = { key: 'hs', name: 'High school recruits', scope: 'Boys and girls, class rankings and commitments', href: '#stats/recruits' };
/* a section address picks a league for that section; colleges publish no injury reports */
const PICK = { injuries: { label: 'Injuries', leagues: ['nba', 'wnba'] }, news: { label: 'News' }, standings: { label: 'Standings' } };
const TITLE = { recruits: 'High school recruits', injuries: 'Injuries', news: 'News', standings: 'Standings' };

export const title = (route) => TITLE[route.params.view] || 'Leagues';

const S = { gender: null, cls: {} };

const hsMark = () => html`<span class="lh-mk lh-hs">${ui.icon('graduation-cap')}</span>`;
function row(l, { href, sub = false, star = true }) {
  const on = star && follows.isLeagueFollowed(l.key);
  return html`<a class=${'lh-row' + (sub ? ' is-sub' : '')} href=${href} data-league=${l.key}>
    ${l.key === 'hs' ? hsMark() : html`<span class="lh-mk">${ui.leagueMark(l.key, 'league')}</span>`}
    <span class="lh-tx"><span class="lh-nm">${l.name}</span><span class="lh-sc">${l.scope}</span></span>
    ${star ? ui.starButton({ on, label: l.name, onToggle: () => follows.toggleLeague(l.key) }) : nothing}
    ${ui.glyph('chevronRight', { cls: 'gly gly--s lh-chev' })}</a>`;
}
function leagueCard(l, section) {
  const href = '#league/' + l.key + (section ? '/' + section : '');
  return key(l.key, html`<section class="card lh-card" aria-label=${l.name}>${row(l, { href })}
    ${l.sub && !section ? row(l.sub, { href: l.sub.href, sub: true, star: false }) : nothing}</section>`);
}

function hub(section) {
  const pick = section ? PICK[section] : null;
  const list = pick && pick.leagues ? LEAGUES.filter((l) => pick.leagues.includes(l.key)) : LEAGUES;
  const followed = new Set(follows.followedLeagues());
  const mine = list.filter((l) => followed.has(l.key));
  const rest = list.filter((l) => !followed.has(l.key));
  return html`${pick ? html`<h2 class="lh-pick">${pick.label}: pick a league</h2>` : nothing}
    ${mine.length ? html`<h2 class="lh-sec">Following</h2>${mine.map((l) => leagueCard(l, section))}` : nothing}
    ${mine.length && rest.length ? html`<h2 class="lh-sec">All leagues</h2>` : nothing}
    ${rest.map((l) => leagueCard(l, section))}
    ${pick ? nothing : html`<section class="card lh-card" aria-label=${HS.name}>${row(HS, { href: HS.href, star: false })}</section>`}`;
}

function recruitsPage(app) {
  return html`<a class="crumb" href="#stats">${ui.glyph('back', { cls: 'gly gly--s' })}Leagues</a>
    <h2 class="lh-pick">High school recruits</h2>
    ${newsSection('recruiting', 'all', app)}
    ${recruitsBlock('boys', app, { choose: true, state: S })}`;
}

export function view(route, app) {
  const v = route.params.view;
  const body = v === 'recruits' ? recruitsPage(app) : hub(PICK[v] ? v : null);
  return html`<div class="pg pg--stats pg--leagues">
    ${ui.topBand({ title: TITLE[v] || 'Leagues' })}
    <div class="stack">${body}</div></div>`;
}
