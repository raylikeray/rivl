/* Games tab root (#today, #today/<lk>): FotMob's Matches page for basketball (round 4).
   Top bar (RIVL wordmark, Live pill, calendar, search, settings), three day tabs (Yesterday, Today, Tomorrow, the date
   under each; a day picked in the calendar is a fourth label until another tab is tapped), the six league pills in one
   row, story circles (video only), then one card per league: followed teams' games first, and in a college card My
   teams, Top 25 and the big conferences open with everything else behind one "More games" row. My teams and My players
   live on the Following tab. Every string comes from app/models (today, watch). */
import { html, key, nothing } from '../core/html.js';
import { query, refresh } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { today as todayModel, dateItem, gamesView, dayTabs } from '../models/today.js';
import { storyCircles } from '../models/watch.js';
import { openStory } from './watch.js';
import { openCalendar } from './calendar.js';
import { players as followedPlayers } from '../core/follows.js';
import { addDays, basketballDay } from '../models/util.js';

export const title = 'Games';

/* screen state, kept across tab switches: the day shown, the Live pill, which league cards are closed, which "More games" rows are open */
const S = { ymd: null, live: false, closed: new Set(), allClosed: false, touch: null, flipped: new Set(), more: new Set() };   // flipped: sections closed by hand ('<league>:<section key>')
const LEAGUE_NAMES = { nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college", unrivaled: 'Unrivaled' };

function readSeen() { try { return JSON.parse(localStorage.getItem('hw:v5:storyseen') || '{}') || {}; } catch (e) { return {}; } }
/* team names kept in follows storage (each followed player's snapshot names his team), for a story circle whose team
   name has not loaded yet: 'lk:id' -> short name */
function teamNames() {
  const o = {};
  followedPlayers().forEach((p) => { if (p && p.lk && p.teamId && p.team) o[p.lk + ':' + p.teamId] = p.team; });
  return o;
}

/* another day is never "live only": picking a day turns the Live pill off */
function pick(app, ymd) { S.ymd = ymd === basketballDay() ? null : ymd; if (S.ymd) S.live = false; app.update(); }

/* All six league pills in one row, never scrolled and never clipped: when the counts run long (a 150 game Saturday) the
   row steps down to tighter type and padding until it fits (tokens: --lp-*). */
function fitPills() {
  const row = document.querySelector('[data-tab=today] .pills'); if (!row) return;
  row.removeAttribute('data-fit');
  for (const step of ['1', '2', '3']) { if (row.scrollWidth <= row.clientWidth + 1) break; row.setAttribute('data-fit', step); }
}
let fitWired = false;
function wireFit() { if (fitWired) return; fitWired = true; let t = 0; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(fitPills, 80); }); }

function onTouchStart(e) { const t = e.touches[0]; S.touch = { x: t.clientX, y: t.clientY, scroller: !!e.target.closest('.tabs, .strip, .tts') }; }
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
  const league = route.params.league || 'all';
  const q = query('today', sel === ref ? (league === 'all' ? {} : { league }) : Object.assign({ date: sel }, league === 'all' ? {} : { league }));
  const m = q.data ? todayModel(q.data, { league }) : null;
  const v = gamesView(m, { live: S.live, more: S.more });
  const st = query('stories').data; const w = query('watch').data;
  const circles = !S.live && (st || w) ? storyCircles(st || {}, { watch: w, seen: readSeen(), teamNames: teamNames() }).circles : [];
  const d = dateItem(sel);
  wireFit(); requestAnimationFrame(fitPills);
  const groups = v.groups;
  const anyGames = groups.some((g) => g.games.length);
  const isOpen = (k) => !S.allClosed && !S.closed.has(k);
  const toggle = (k) => () => { if (S.allClosed) { S.allClosed = false; S.closed = new Set(groups.map((g) => g.key).filter((x) => x !== k)); } else if (S.closed.has(k)) S.closed.delete(k); else S.closed.add(k); app.update(); };
  const quiet = m && league === 'all' && !S.live ? m.pills.filter((p) => p.key !== 'all' && p.count === 0).map((p) => LEAGUE_NAMES[p.key]) : [];
  const note = quiet.length ? `${quiet.length > 1 ? quiet.slice(0, -1).join(', ') + ' and ' + quiet[quiet.length - 1] : quiet[0]} ${quiet.length > 1 ? 'have' : 'has'} no games ${sel === ref ? 'today' : 'on ' + d.weekday + ', ' + d.short}` : null;
  const retry = () => { refresh((e) => e.fn === 'today'); app.update(); };
  const liveOn = () => { S.live = !S.live; if (S.live) S.ymd = null; app.update(); };

  return html`<div class=${'games' + (S.live ? ' is-liveonly' : '')} @touchstart=${onTouchStart} @touchend=${swipe(app, sel)}>
    <div class="games-top">
      ${ui.gamesBar({ title: 'Games', live: { on: S.live, count: v.liveCount, onToggle: liveOn }, onCalendar: () => openCalendar({ selected: sel, onPick: (ymd) => pick(app, ymd) }) })}
      ${ui.dayTabs({ items: dayTabs(sel), onPick: (k) => pick(app, k) })}
    </div>
    <div class="stack">
      ${v.pills.length ? ui.leaguePills(v.pills, league, (k) => app.navigate(k === 'all' ? '#today' : '#today/' + k, { replace: true })) : nothing}
      ${circles.length ? ui.strip(circles.map((c, i) => key(c.key, ui.storyCircle({ name: c.kind === 'player' ? c.short.split(' ').slice(-1)[0] : c.short, unseen: c.unseen,
          onOpen: () => openStory(circles, i, { app }),
          player: c.kind === 'player' ? { name: { full: c.label, short: c.short }, photo: c.image } : null,
          team: { logo: c.image, color: c.color }, mark: c.kind === 'league' ? ui.leagueMark(c.league, 'band') : null }))), 'Stories') : nothing}
      ${!m ? ui.card({ body: ui.skeleton('match', 4) }) : nothing}
      ${m && q.status === 'error' && !groups.length ? ui.card({ body: ui.failNote({ text: 'Could not load games', busy: !!q.promise, onRetry: retry }) }) : nothing}
      ${m && S.live && !groups.length && q.status !== 'error' ? noLive(v) : nothing}
      ${m && !S.live && !groups.length && q.status !== 'error' ? ui.card({ body: ui.empty(`No ${league !== 'all' && LEAGUE_NAMES[league] ? LEAGUE_NAMES[league] + ' ' : ''}games ${sel === ref ? 'today' : 'on ' + d.long}`) }) : nothing}
      ${groups.map((g) => key(g.key, ui.leagueCard({ one: true, tone: g.key, title: LEAGUE_NAMES[g.key] || g.label, mark: ui.leagueMark(g.key), games: g.games, kicker: g.games.length ? g.headText : null,
        open: anyGames ? isOpen(g.key) : true, onToggle: anyGames ? toggle(g.key) : null,   /* minor 3: with no games anywhere a card never sits collapsed behind Show all */
        body: g.failed ? ui.failNote({ text: g.note, busy: !!q.promise, onRetry: retry }) : g.note && !g.games.length ? ui.empty(g.note) : null,
        gendered: g.key === 'ncaam' || g.key === 'ncaaw', sections: g.sections,
        more: g.more ? Object.assign({}, g.more, { onToggle: () => { if (S.more.has(g.key)) S.more.delete(g.key); else S.more.add(g.key); S.more = new Set(S.more); app.update(); } }) : null,
        isOpen: (k) => !S.flipped.has(g.key + ':' + k),
        onSection: (k) => { const f = g.key + ':' + k; if (S.flipped.has(f)) S.flipped.delete(f); else S.flipped.add(f); app.update(); } })))}
      ${S.live && groups.length ? html`<p class="liveonly-n">Showing live games only. Tap Live again to see all ${v.total}.</p>` : nothing}
      ${anyGames && !S.live ? ui.hideAll({ open: !S.allClosed, onToggle: () => { S.allClosed = !S.allClosed; S.closed.clear(); S.flipped.clear(); app.update(); }, note }) : nothing}
    </div>
  </div>`;
}
