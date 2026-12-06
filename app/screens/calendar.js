/* The Games calendar (round 4): a month sheet that opens from the calendar icon. A grey dot marks a day with games, an
   accent dot a day a followed team plays, today is ringed, the picked day filled. Picking a day closes the sheet.

   Where the dots come from (real feeds only, models/today.js calendarDays):
   - days with games: each league's ESPN scoreboard lists its game days for the season (leagues[0].calendar). The same
     address the Games answer already asked for is read again through the engine's cache (HW.j), so it costs no request
     when Games is fresh. With fixtures (?fx=1) there is no ESPN: only today's own answer says whether today has games.
   - followed teams' days: each followed team's schedule (RV.team, the answer its team page uses). */
import { html, key, nothing } from '../core/html.js';
import { define, query, load, subscribe } from '../core/data.js';
import { openSheet } from '../ui/overlay.js';
import { glyph } from '../ui/components/index.js';
import { monthGrid, calendarDays } from '../models/today.js';
import { addDays, basketballDay } from '../models/util.js';

const LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
const MAX_TEAMS = 16;   // schedules asked for at most (each is one cached team answer)
const soft = (p) => Promise.resolve(p).catch(() => null);

async function calendarLoader() {
  const RV = window.RV, HW = window.HW; const today = basketballDay();
  const fx = !!(RV && RV.isFixtures && RV.isFixtures());
  const fol = RV && RV.follows ? ((RV.follows.all() || {}).teams || []).filter((t) => LEAGUES.includes(t.league)).slice(0, MAX_TEAMS) : [];
  const schedules = Promise.all(fol.map((t) => soft(load('team', t.league, t.id))));
  const boards = fx || !HW || !HW.j ? Promise.resolve([]) : Promise.all(LEAGUES.map((lk) => { const L = HW.LEAGUES[lk];
    return L ? soft(HW.j(`${HW.API(L)}/scoreboard?dates=${HW.compact(HW.todayCT())}${L.sbParams}`, 5 * 60000)) : null; }));
  const t = fx ? await soft(load('today', {})) : null;
  const todayHasGames = !!(t && (t.leagues || []).some((l) => (l.games || []).length));
  const todayLeagues = t ? (t.leagues || []).filter((l) => (l.games || []).length).map((l) => l.league) : [];
  return calendarDays({ scoreboards: await boards, leagues: LEAGUES, schedules: await schedules, today, todayHasGames, todayLeagues });
}
define('calendar', calendarLoader, () => 30 * 60000);

/** openCalendar({selected, onPick}): the month sheet. onPick(ymd) is called once, with the day tapped (or today). */
export function openCalendar({ selected, onPick }) {
  const today = basketballDay();
  const st = { ym: (selected || today).slice(0, 7) };
  const min = addDays(today, -400), max = addDays(today, 200);
  let sheet = null;
  const pick = (ymd) => { sheet.close(); onPick(ymd); };
  const paint = () => {
    const q = query('calendar'); const d = q.data || { games: [], mine: [] };
    const m = monthGrid(st.ym, { today, selected, games: new Set(d.games), mine: new Set(d.mine), min, max });
    const go = (ym) => () => { if (ym) { st.ym = ym; sheet.update(); } };
    return html`<div class="cal" role="dialog" aria-label="Pick a date">
      <div class="cal-grab" aria-hidden="true"></div>
      <div class="cal-h"><h2 class="cal-t" aria-live="polite">${m.title}</h2>
        <button type="button" class="cal-nav" aria-label="Previous month" ?disabled=${!m.prev} @click=${go(m.prev)}>${glyph('left', { cls: 'gly gly--s' })}</button>
        <button type="button" class="cal-nav" aria-label="Next month" ?disabled=${!m.next} @click=${go(m.next)}>${glyph('right', { cls: 'gly gly--s' })}</button></div>
      <div class="cal-g" role="grid" aria-label=${m.title}>
        ${m.heads.map((h) => html`<span class="cal-w" aria-hidden="true">${h}</span>`)}
        ${m.cells.map((c) => key(c.ymd, html`<button type="button" class=${'cal-d' + (c.off ? ' is-off' : '') + (c.today ? ' is-today' : '') + (c.selected ? ' is-sel' : '')}
          data-day=${c.ymd} aria-label=${c.label} aria-pressed=${c.selected ? 'true' : 'false'} ?disabled=${c.disabled} @click=${() => pick(c.ymd)}>
          <span class="cal-n">${c.day}</span>
          <span class="cal-dots" aria-hidden="true">${c.mine ? html`<span class="cal-dot cal-dot--my"></span>` : nothing}${c.games ? html`<span class="cal-dot"></span>` : nothing}</span></button>`))}
      </div>
      <div class="cal-key"><span><span class="cal-dot"></span>Games that day</span><span><span class="cal-dot cal-dot--my"></span>My teams play</span>
        <button type="button" class="cal-today" @click=${() => pick(today)}>Today</button></div>
    </div>`;
  };
  let off = null;
  sheet = openSheet(paint, { label: 'Pick a date', onClose: () => { if (off) off(); } });
  off = subscribe(() => sheet.update());
  return sheet;
}
