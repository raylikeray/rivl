/* Games tab root (#today, #today/<lk>): FotMob's Matches page for basketball.
   Top bar (wordmark, settings, search, calendar), the day row (Yesterday, Today, Tomorrow and the days around them;
   swipe the list sideways for the next or previous day), story circles (video only), the league pills with game counts
   and the live mark, My teams (FotMob's Following cards, compact), My players, then a FotMob league card per league with
   followed teams' games first, and Hide all / Show all. Every string comes from app/models (today, watch). */
import { html, key, nothing } from '../core/html.js';
import { query, refresh } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { hides, hidden, idOf } from '../core/spoiler.js';
import { today as todayModel, dateItem } from '../models/today.js';
import { storyCircles } from '../models/watch.js';
import { openStory } from './watch.js';
import { players as followedPlayers } from '../core/follows.js';
import { addDays, basketballDay } from '../models/util.js';

export const title = 'Games';

/* screen state, kept across tab switches: the day shown, which league cards are closed */
const S = { ymd: null, closed: new Set(), allClosed: false, touch: null, flipped: new Set() };   // flipped: conference sections opened or closed by hand ('<league>:<section key>')
const LEAGUE_NAMES = { nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college", unrivaled: 'Unrivaled' };

function readSeen() { try { return JSON.parse(localStorage.getItem('hw:v5:storyseen') || '{}') || {}; } catch (e) { return {}; } }
/* team names kept in follows storage (each followed player's snapshot names his team), for a story circle whose team
   name has not loaded yet: 'lk:id' -> short name */
function teamNames() {
  const o = {};
  followedPlayers().forEach((p) => { if (p && p.lk && p.teamId && p.team) o[p.lk + ':' + p.teamId] = p.team; });
  return o;
}

function days(sel, ref) {
  const out = [];
  for (let n = -3; n <= 3; n++) out.push(addDays(ref, n));
  if (!out.includes(sel)) { out.push(sel); out.sort(); }
  return out.map((ymd) => { const d = dateItem(ymd); const rel = ymd === ref ? 'Today' : ymd === addDays(ref, -1) ? 'Yesterday' : ymd === addDays(ref, 1) ? 'Tomorrow' : null;
    return { key: ymd, label: rel || d.weekday + ' ' + d.short, long: d.long }; });
}

function pick(app, ymd) { S.ymd = ymd; app.update(); requestAnimationFrame(centreDay); }
/* the selected league pill always in full view (M3: "Women's college" was cut at the right edge) */
function showPill() {
  const row = document.querySelector('[data-tab=today] .pills'); const on = row && row.querySelector('[aria-selected=true]');
  if (!row || !on) { S.pill = null; return; }   // not drawn yet (the answer is loading): try on the next paint
  const l = on.offsetLeft - row.offsetLeft, r = l + on.offsetWidth, pad = 16;
  if (l - pad < row.scrollLeft) row.scrollTo({ left: Math.max(0, l - pad), behavior: 'instant' });
  else if (r + pad > row.scrollLeft + row.clientWidth) row.scrollTo({ left: r + pad - row.clientWidth, behavior: 'instant' });
}
function centreDay() {
  const row = document.querySelector('[data-tab=today] .dr'); const on = row && row.querySelector('[aria-selected=true]');
  if (row && on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: 'instant' });
}

/* a followed team's tile: the live score, else the next game, else the last result */
function tile(m) {
  const g = m.game; const t = m.team;
  if (g && (g.isLive || g.isFinal) && hides(g)) {   // Hide scores: where it stands, and the control that shows it
    return ui.teamTile({ team: t, live: !!g.isLive, href: g.href, game: g.id, line: g.isLive ? 'Live' : 'Final', sub: ui.showScore(g.id), label: `${t.name}, ${ui.describe(g)}` });
  }
  if (g && g.isLive) {
    return ui.teamTile({ team: t, live: true, href: g.href, game: g.id, line: `${g.away.abbr} ${g.away.score} - ${g.home.score} ${g.home.abbr}`, sub: g.statusText, label: `${t.name}, live, ${ui.describe(g)}` });
  }
  if (g && g.isFinal) {   // another day: that day's result (minor 1)
    return ui.teamTile({ team: t, href: g.href, game: g.id, line: `${g.away.abbr} ${g.away.score} - ${g.home.score} ${g.home.abbr}`, sub: g.statusText, label: `${t.name}, ${ui.describe(g)}` });
  }
  if (!g && m.noGame) return ui.teamTile({ team: t, href: t.href, line: m.noGameText, sub: m.dayText, label: `${t.name}, no game ${m.dayText}` });
  if (g) {
    const home = g.home && g.home.id === t.id; const opp = home ? g.away : g.home;
    /* one short line that fits the tile: "7:30 PM" today, "Sun 7:30 PM" another day (minor 7: "Today, 12:00 ..." was cut) */
    const when = g.timeTbd ? (g.start && g.start.relative === 'Today' ? 'Today' : g.start ? g.start.weekday + ' ' + g.start.short : null)
      : g.start && g.start.relative === 'Today' ? g.timeText : g.start ? g.start.weekday + ' ' + g.timeText : g.dayText;
    return ui.teamTile({ team: t, href: g.href, game: g.id, line: (home ? 'vs ' : '@ ') + (opp ? opp.short : 'TBD'), sub: when, label: `${t.name}, next game ${ui.describe(g)}` });
  }
  const lastId = idOf(m.lastHref);
  if (m.lastText && lastId && hidden(lastId)) return ui.teamTile({ team: t, href: m.lastHref, line: 'Last game', sub: ui.showScore(lastId), label: `${t.name}, last game, score hidden` });
  return ui.teamTile({ team: t, href: m.lastHref || t.href, line: m.lastText || m.record, sub: m.lastText ? m.record : null, label: t.name });
}

/* Hide scores: a player's line from a game whose result is hidden says only where it stands */
const playerGameId = (p) => (p.game && p.game.id) || idOf(p.gameHref);
const playerHidden = (p) => (p.state === 'live' || p.state === 'final' || p.state === 'last') && hidden(playerGameId(p));
function playerLine(p) {
  if (playerHidden(p)) return p.state === 'live' ? 'Live' : p.state === 'final' ? 'Final' : 'Last game';
  if (p.state === 'live') return p.lineText || p.statusText;
  if (p.state === 'final') return p.lineText || p.resultText;
  if (p.state === 'last' || p.state === 'idle') return p.lastText;
  return [p.timeText, p.opponentText].filter(Boolean).join(' ');
}

function onTouchStart(e) { const t = e.touches[0]; S.touch = { x: t.clientX, y: t.clientY, scroller: !!e.target.closest('.tabs, .pills, .strip, .tts') }; }
function swipe(app, ref, sel) {
  return (e) => {
    const s = S.touch; S.touch = null; if (!s || s.scroller) return;
    const t = e.changedTouches[0]; const dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dy) < Math.abs(dx) / 2) pick(app, addDays(sel, dx < 0 ? 1 : -1));
  };
}

export function view(route, app) {
  const ref = basketballDay();
  const sel = S.ymd || ref;
  const league = route.params.league || 'all';
  const q = query('today', sel === ref ? (league === 'all' ? {} : { league }) : Object.assign({ date: sel }, league === 'all' ? {} : { league }));
  const m = q.data ? todayModel(q.data, { league }) : null;
  const st = query('stories').data; const w = query('watch').data;
  const circles = st || w ? storyCircles(st || {}, { watch: w, seen: readSeen(), teamNames: teamNames() }).circles : [];
  const d = dateItem(sel);
  if (S.centred !== sel) { S.centred = sel; requestAnimationFrame(centreDay); }
  if (S.pill !== league) { S.pill = league; requestAnimationFrame(showPill); }
  const groups = m ? m.groups : [];
  const anyGames = groups.some((g) => g.games.length);
  const isOpen = (k) => !S.allClosed && !S.closed.has(k);
  const toggle = (k) => () => { if (S.allClosed) { S.allClosed = false; S.closed = new Set(groups.map((g) => g.key).filter((x) => x !== k)); } else if (S.closed.has(k)) S.closed.delete(k); else S.closed.add(k); app.update(); };
  const quiet = m && league === 'all' ? m.pills.filter((p) => p.key !== 'all' && p.count === 0).map((p) => LEAGUE_NAMES[p.key]) : [];
  const note = quiet.length ? `${quiet.length > 1 ? quiet.slice(0, -1).join(', ') + ' and ' + quiet[quiet.length - 1] : quiet[0]} ${quiet.length > 1 ? 'have' : 'has'} no games ${sel === ref ? 'today' : 'on ' + d.weekday + ', ' + d.short}` : null;
  const pills = m ? m.pills.map((p) => ({ key: p.key, label: p.label, gameCount: p.count, liveCount: p.live, hasLive: p.hasLive, dimmed: p.dimmed })) : [];

  return html`<div class="games" @touchstart=${onTouchStart} @touchend=${swipe(app, ref, sel)}>
    <div class="games-top">
      ${ui.gamesBar({ title: 'Games', day: +sel.slice(8), picker: html`<input class="gb-pick" type="date" aria-label="Pick a date" .value=${sel}
        min=${addDays(ref, -400)} max=${addDays(ref, 200)} @change=${(e) => { if (e.currentTarget.value) pick(app, e.currentTarget.value); }}>` })}
      ${ui.dateRow({ days: days(sel, ref), selected: sel, onPick: (k) => pick(app, k) })}
    </div>
    <div class="stack">
      ${pills.length ? ui.leaguePills(pills, league, (k) => app.navigate(k === 'all' ? '#today' : '#today/' + k, { replace: true })) : nothing}
      ${circles.length ? ui.strip(circles.map((c, i) => key(c.key, ui.storyCircle({ name: c.kind === 'player' ? c.short.split(' ').slice(-1)[0] : c.short, unseen: c.unseen,
          onOpen: () => openStory(circles, i, { app }),
          player: c.kind === 'player' ? { name: { full: c.label, short: c.short }, photo: c.image } : null,
          team: { logo: c.image, color: c.color }, mark: c.kind === 'league' ? ui.leagueMark(c.league, 'band') : null }))), 'Stories') : nothing}
      ${m && m.myTeams.length ? html`<section aria-label="My teams">${ui.secTitle('My teams')}<div class="tts">${m.myTeams.map((t) => key(t.team.league + ':' + t.team.id, tile(t)))}</div></section>` : nothing}
      ${m && m.followedPlayers.length ? html`<section aria-label="My players">${ui.secTitle('My players')}${ui.strip(m.followedPlayers.map((p) => key(p.league + ':' + p.player.id,
          ui.playerCircle({ player: p.player, team: p.team, line: playerLine(p), extra: playerHidden(p) ? ui.showScore(playerGameId(p)) : null, live: p.state === 'live', href: p.gameHref || p.href, game: p.gameHref && p.game ? p.game.id : null }))), 'My players')}</section>` : nothing}
      ${!m ? ui.card({ body: ui.skeleton('match', 4) }) : nothing}
      ${m && q.status === 'error' && !groups.length ? ui.card({ body: ui.failNote({ text: 'Could not load games', busy: !!q.promise, onRetry: () => { refresh((e) => e.fn === 'today'); app.update(); } }) }) : nothing}
      ${m && !groups.length && q.status !== 'error' ? ui.card({ body: ui.empty(`No ${m.myTeams.some((x) => x.game) ? 'other ' : ''}${league !== 'all' && LEAGUE_NAMES[league] ? LEAGUE_NAMES[league] + ' ' : ''}games ${sel === ref ? 'today' : 'on ' + d.long}`) }) : nothing}
      ${groups.map((g) => key(g.key, ui.leagueCard({ title: g.key === 'following' ? 'Following' : LEAGUE_NAMES[g.key] || g.label, mark: ui.leagueMark(g.key), games: g.games, live: g.liveCount > 0,
        open: anyGames ? isOpen(g.key) : true, onToggle: anyGames ? toggle(g.key) : null,   /* minor 3: with no games anywhere a card never sits collapsed behind Show all */
        body: g.failed ? ui.failNote({ text: g.note, busy: !!q.promise, onRetry: () => { refresh((e) => e.fn === 'today'); app.update(); } }) : g.note && !g.games.length ? ui.empty(g.note) : null,
        gendered: g.key === 'ncaam' || g.key === 'ncaaw', sections: g.sections,
        isOpen: (k) => (g.sections.find((x) => x.key === k) || {}).open !== S.flipped.has(g.key + ':' + k),
        onSection: (k) => { const f = g.key + ':' + k; if (S.flipped.has(f)) S.flipped.delete(f); else S.flipped.add(f); app.update(); } })))}
      ${anyGames ? ui.hideAll({ open: !S.allClosed, onToggle: () => { S.allClosed = !S.allClosed; S.closed.clear(); S.flipped.clear(); app.update(); }, note }) : nothing}
    </div>
  </div>`;
}
