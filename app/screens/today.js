/* Games tab root (#today, #today/<lk>): FotMob's Matches page for basketball (round 4).
   Top bar (RIVL wordmark, calendar, search, settings), then Sofascore's day row (round 5, stream G): the Live button and
   one day pill with arrows (any day; the label opens the calendar; a swipe moves a day); the leagues sit in the top
   band as Sofascore's sport strip (round 5, stream X), then one card per league: followed teams' games first, and in a college card My
   teams, Top 25 and the big conferences open with everything else behind one "More games" row. My teams and My players
   live on the Following tab. Every string comes from app/models (today). */
import { html, key, nothing } from '../core/html.js';
import { query, refresh, prefetch } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { today as todayModel, dateItem, gamesView, nextGameDay } from '../models/today.js';
import { openCalendar } from './calendar.js';
import * as follows from '../core/follows.js';
import { addDays, basketballDay, pillOf } from '../models/util.js';
import * as prefs from '../core/prefs.js';
import { leagueSide, leagueList, hsRecruits } from './league.js';

/* Round 10: the header is the root band (ui/components/headers.js rootHead): the search row pinned, the league strip and
   GAMES / LEAGUES on the page under it slide away on a scroll down and come back on a scroll up, the Live pill and the
   day float under the search row with no bar behind them.
   Round 6, stream AA (Ray, Dec 6): no Leagues tab. Under the blue band a GAMES / LEAGUES switch (Sofascore's home: two
   halves, the selected one a near-black capsule). GAMES is this screen's day of games; LEAGUES (#league/<lk>[/<section>],
   #leagues) shows the league picked in the band's strip directly: Standings, Leaders, Injuries, News, Bracket, Recruits
   (screens/league.js leagueSide); with All picked, a short list of the leagues. The strip's choice is one shared
   preference (prefs.league, also Settings' "Open Games on"): the address's league wins and is remembered. */
const SIDES = [{ key: 'games', label: 'Games' }, { key: 'leagues', label: 'Leagues' }];
function sideSwitch(sel, onPick) {
  return html`<div class="gsw" role="tablist" aria-label="Games or leagues">${SIDES.map((x) => key(x.key, html`<button type="button" role="tab" class="gsw-i" data-side=${x.key}
    aria-selected=${x.key === sel ? 'true' : 'false'} @click=${() => { if (x.key !== sel) onPick(x.key); }}>${x.label}</button>`))}</div>`;
}

export const title = (route) => (route && route.params.view === 'leagues' ? 'Leagues' : 'Games');

/* screen state, kept across tab switches: the day shown, the Live pill, which league cards are closed, which "More games" rows are open */
const S = { ymd: null, live: false, closed: new Set(), allClosed: false, touch: null, flipped: new Set(), more: new Set() };   // flipped: sections closed by hand ('<league>:<section key>')
/* round 5, stream G: the line under a league's name (Sofascore's country line) */
const SCOPE = { nba: 'USA', wnba: 'USA', unrivaled: 'USA', ncaam: 'NCAA Men', ncaaw: 'NCAA Women' };
/* the day pill's label: Yesterday, Today, Tomorrow, else "Tue Dec 8" */
const dayLabel = (ymd) => { const d = dateItem(ymd); return /^(Today|Tomorrow|Yesterday)$/.test(d.day) ? d.day : d.weekday + ' ' + d.short; };
const dayOfPill = (ymd) => ({ key: ymd, label: dayLabel(ymd), long: dateItem(ymd).long });
const LEAGUE_NAMES = { following: 'Following', nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college", unrivaled: 'Unrivaled' };

/* another day is never "live only": picking a day turns the Live pill off */
function pick(app, ymd) { S.ymd = ymd === basketballDay() ? null : ymd; if (S.ymd) S.live = false; app.update(); }

/* round 11: while the day pill shows, its pager (core/swipe.js) owns a day swipe; this one only moves the day when the
   pill is gone (Live on). Both answering one swipe moved two days, the label first and the list late */
function onTouchStart(e) { const t = e.touches[0]; S.touch = { x: t.clientX, y: t.clientY, scroller: !!e.target.closest('.tabs, .strip, .tts') || !!e.currentTarget.querySelector('[data-pager]') }; }
function swipe(app, sel) {
  return (e) => {
    const s = S.touch; S.touch = null; if (!s || s.scroller) return;
    const t = e.changedTouches[0]; const dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dy) < Math.abs(dx) / 2) pick(app, addDays(sel, dx < 0 ? 1 : -1));
  };
}

/* the Live pill on with nothing live: say so, with the next tip and that game */
function noLive(v) {
  return html`<div class="nolive"><span class="nolive-i" aria-hidden="true">${ui.glyph('clock')}</span>
    <h2 class="nolive-t">No live games right now</h2>${v.nextText ? html`<p class="nolive-s">${v.nextText}</p>` : nothing}</div>
    ${v.next ? html`<a class="card nextg" href=${v.next.href} data-game=${v.next.id} aria-label=${`Next game: ${v.nextTitle}, ${v.next.timeText}`}>
      ${ui.logo(v.next.away, 'list')}<span class="nextg-x"><span class="nextg-t">${v.nextTitle}</span><span class="nextg-s">${v.nextSub}</span></span>
      <span class="nextg-w">${v.next.timeText}</span>${ui.logo(v.next.home, 'list')}</a>` : nothing}`;
}

export function view(route, app) {
  const ref = basketballDay();
  const sel = S.ymd || ref;
  const side = route.params.view === 'leagues' ? 'leagues' : 'games';
  /* round 6 AA: the address's league, else the shared choice; an address's league becomes the shared choice */
  if (route.params.league && pillOf(route.params.league) !== pillOf(prefs.get('league'))) prefs.remember('league', pillOf(route.params.league));
  const league = pillOf(route.params.league || prefs.get('league') || 'all');   // round 5: Unrivaled sits under the WNBA pill
  const sideHref = (to, lk) => (to === 'leagues' ? app.href('today', { view: 'leagues', league: lk }) : lk === 'all' ? '#today' : '#today/' + lk);
  const pickLeague = (k) => { prefs.remember('league', k); app.navigate(side === 'leagues' ? app.href('today', { view: 'leagues', league: k }) : sideHref('games', k), { replace: true }); };
  const strip = (live) => ui.leagueStrip({ selected: league, live, mark: (k) => ui.leagueMark(k, 'strip'), onPick: pickLeague });
  const switcher = sideSwitch(side, (to) => app.navigate(sideHref(to, league), { replace: true }));
  if (side === 'leagues') {
    const tq = query('today', league === 'all' ? {} : { league });   // the strip's live dots (today's answer, shared with GAMES)
    const tm = tq.data ? todayModel(tq.data, { league }) : null;
    const lv = tm ? gamesView(tm, {}).pills.filter((p) => p.hasLive).map((p) => p.key) : [];
    const sec = route.params.section;
    const hs = sec === 'recruits' && !/^ncaa/.test(league);
    const body = hs ? hsRecruits(app) : league === 'all' ? leagueList(app, sec)
      : leagueSide(league, sec, app, (k) => app.navigate(app.href('today', { view: 'leagues', league, section: k }), { replace: true }));
    return html`<div class="games games--leagues">
      ${ui.rootHead({ title: 'Leagues', cls: 'games-top', slide: [{ cls: 'rh-strip', body: strip(lv) }, { cls: 'rh-sw', body: switcher }] })}
      <div class="stack">${body}</div></div>`;
  }
  const dayArgs = (ymd) => (ymd === ref ? (league === 'all' ? {} : { league }) : Object.assign({ date: ymd }, league === 'all' ? {} : { league }));
  const q = query('today', dayArgs(sel));
  /* round 11: once this day is here, the day before and after load (and their logos) while the browser is idle, so a
     swipe brings in a whole day from its first frame */
  if (q.data) [-1, 1].forEach((n) => prefetch('today', dayArgs(addDays(sel, n))));
  const m = q.data ? todayModel(q.data, { league }) : null;
  const v = gamesView(m, { live: S.live, more: S.more });
  const d = dateItem(sel);
  /* followed leagues (the star) come first, after the Following card */
  const starred = follows.followedLeagues();
  const rank = (g) => (g.key === 'following' ? -1 : starred.includes(g.key) ? starred.indexOf(g.key) : 100);
  const groups = v.groups.map((g, i) => [g, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]);
  const anyGames = groups.some((g) => g.games.length);
  const isOpen = (k) => !S.allClosed && !S.closed.has(k);
  const quiet = m && league === 'all' && !S.live ? m.pills.filter((p) => p.key !== 'all' && p.count === 0).map((p) => LEAGUE_NAMES[p.key]) : [];
  const note = quiet.length ? `${quiet.length > 1 ? quiet.slice(0, -1).join(', ') + ' and ' + quiet[quiet.length - 1] : quiet[0]} ${quiet.length > 1 ? 'have' : 'has'} no games ${sel === ref ? 'today' : 'on ' + d.weekday + ', ' + d.short}` : null;
  /* round 5, an empty day: the next day with games under this pill (from the calendar's days), as a button that goes there */
  const emptyDay = !!m && !S.live && !anyGames && q.status !== 'error';
  const cq = emptyDay ? query('calendar') : null;
  const next = cq && cq.data ? nextGameDay(cq.data, sel, league) : null;
  const nd = next ? dateItem(next) : null;
  const emptyText = `No ${league !== 'all' && LEAGUE_NAMES[league] ? LEAGUE_NAMES[league] + ' ' : ''}games ${sel === ref ? 'today' : 'on ' + d.long}`;
  const retry = () => { refresh((e) => e.fn === 'today'); app.update(); };
  const cal = () => openCalendar({ selected: sel, onPick: (ymd) => pick(app, ymd) });
  const liveOn = () => { S.live = !S.live; if (S.live) S.ymd = null; app.update(); };

  return html`<div class=${'games' + (S.live ? ' is-liveonly' : '')} @touchstart=${onTouchStart} @touchend=${swipe(app, sel)}>
    ${ui.rootHead({ title: 'Games', cls: 'games-top', slide: [{ cls: 'rh-strip', body: strip(v.pills.filter((p) => p.hasLive).map((p) => p.key)) }, { cls: 'rh-sw', body: switcher }],
      keep: ui.dayRow({ live: { on: S.live, count: v.liveCount, onToggle: liveOn }, prev: dayOfPill(addDays(sel, -1)), day: dayOfPill(sel), next: dayOfPill(addDays(sel, 1)), onPick: (k) => pick(app, k), onCalendar: cal }) })}
    <div class="stack">
      ${!m ? ui.card({ body: ui.skeleton('match', 4) }) : nothing}
      ${m && q.status === 'error' && !groups.length ? ui.card({ body: ui.failNote({ text: 'Could not load games', busy: !!q.promise, onRetry: retry }) }) : nothing}
      ${m && S.live && !groups.length && q.status !== 'error' ? noLive(v) : nothing}
      ${emptyDay && (next || !groups.length) ? html`<div class="card nxd"><p class="nxd-t">${emptyText}${next ? '.' : ''}</p>
        ${next ? html`<button type="button" class="nxd-b" data-day=${next} aria-label=${`Next games: ${nd.long}. Go to that day`} @click=${() => pick(app, next)}>Next games: ${nd.weekday}, ${nd.short}${ui.glyph('right', { cls: 'gly gly--s' })}</button>` : nothing}</div>` : nothing}
      ${groups.filter((g) => !(emptyDay && next && g.note && !g.failed)).map((g) => key(g.key, ui.leagueCard({ one: true, band: true, stream: q.status === 'stale' ? 'kept' : 'today',   /* round 10: a kept answer's scores never flash against the fresh one */
         tone: g.key, title: LEAGUE_NAMES[g.key] || g.label, mark: ui.leagueMark(g.key, 'league'), games: g.games,
        scope: SCOPE[g.key] || null, href: g.key === 'following' ? null : g.key === 'unrivaled' ? '#unr' : '#league/' + g.key, star: g.key === 'following' ? null : { on: starred.includes(g.key), onToggle: () => follows.toggleLeague(g.key) },
        open: anyGames ? isOpen(g.key) : true,   /* round 5 X: the chevron in the head closes and opens one card */
        onToggle: anyGames ? () => { if (S.allClosed) { S.allClosed = false; groups.forEach((x) => { if (x.key !== g.key) S.closed.add(x.key); }); S.closed.delete(g.key); } else if (S.closed.has(g.key)) S.closed.delete(g.key); else S.closed.add(g.key); S.closed = new Set(S.closed); app.update(); } : null,   /* round 5 J: no collapse in the header (Sofascore); Hide all stays at the foot */   /* minor 3: with no games anywhere a card never sits collapsed behind Show all */
        body: g.failed ? ui.failNote({ text: g.note, busy: !!q.promise, onRetry: retry }) : g.note && !g.games.length ? ui.empty(g.note) : null,
        sections: g.sections,
        more: g.more ? Object.assign({}, g.more, { onToggle: () => { if (S.more.has(g.key)) S.more.delete(g.key); else S.more.add(g.key); S.more = new Set(S.more); app.update(); } }) : null,
        isOpen: (k) => !S.flipped.has(g.key + ':' + k),
        onSection: (k) => { const f = g.key + ':' + k; if (S.flipped.has(f)) S.flipped.delete(f); else S.flipped.add(f); app.update(); } })))}
      ${S.live && groups.length ? html`<p class="liveonly-n">Showing live games only. Tap Live again to see all ${v.total}.</p>` : nothing}
      ${anyGames && !S.live ? ui.hideAll({ open: !S.allClosed, onToggle: () => { S.allClosed = !S.allClosed; S.closed.clear(); S.flipped.clear(); app.update(); }, note }) : nothing}
    </div>
  </div>`;
}
