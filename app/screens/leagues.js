/* Leagues tab root (#leagues[/<section>], #league/<lk>[/<section>]), round 11 (Ray, Dec 7).
   Round 6 AA put the league sections on the Games tab behind a GAMES / LEAGUES switch; Ray dropped the switch and gave
   them their own tab again. The green band's league strip is the one league picker, shared with Games (prefs.league):
   Standings, Leaders, Injuries, News, Bracket, Recruits for the league picked (screens/league.js leagueSide); with All
   picked, the short list of the leagues (leagueList); #leagues/recruits with All, the high school boards (hsRecruits).
   The address's league wins and is remembered. */
import { html } from '../core/html.js';
import { query } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { today as todayModel, gamesView } from '../models/today.js';
import { pillOf } from '../models/util.js';
import * as prefs from '../core/prefs.js';
import { leagueSide, leagueList, hsRecruits } from './league.js';

export const title = 'Leagues';

/** the league the Leagues tab shows: the address's, else the strip's shared choice (prefs.league), else All */
export function leagueOf(route) {
  if (route.params.league && pillOf(route.params.league) !== pillOf(prefs.get('league'))) prefs.remember('league', pillOf(route.params.league));
  return pillOf(route.params.league || prefs.get('league') || 'all');   // round 5: Unrivaled sits under the WNBA pill
}

export function view(route, app) {
  const league = leagueOf(route);
  const sec = route.params.section;
  const tq = query('today', league === 'all' ? {} : { league });   // the strip's live dots (today's answer, shared with Games)
  const tm = tq.data ? todayModel(tq.data, { league }) : null;
  const live = tm ? gamesView(tm, {}).pills.filter((p) => p.hasLive).map((p) => p.key) : [];
  const pick = (k) => { prefs.remember('league', k); app.navigate(app.href('leagues', { league: k }), { replace: true }); };
  const hs = sec === 'recruits' && !/^ncaa/.test(league);
  const body = hs ? hsRecruits(app) : league === 'all' ? leagueList(app, sec)
    : leagueSide(league, sec, app, (k) => app.navigate(app.href('leagues', { league, section: k }), { replace: true }));
  return html`<div class="games games--leagues">
    ${ui.rootHead({ title: 'Leagues', cls: 'games-top', slide: [{ cls: 'rh-strip', body: ui.leagueStrip({ selected: league, live, onPick: pick }) }] })}
    <div class="stack">${body}</div></div>`;
}
