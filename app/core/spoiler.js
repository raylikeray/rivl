/* Hide scores (Settings): for a game you mean to watch later. With it on, a game that has started shows its teams and
   where it stands (Live, Final) and nothing that gives the result away: no score, no W or L, no dimmed loser, no record,
   no leaders or game flow. Each hidden game carries a small "Tap to show score" control that shows that one game for the
   rest of the session (sessionStorage hw:app:shown), as the old app's Show did for the whole scoreboard.
   prefs.apply() keeps class hide-scores on <html>; screens ask hidden(id) when they draw. A reveal dispatches rivl:prefs,
   so the shell repaints the screen on view. */
import * as prefs from './prefs.js';

const KEY = 'hw:app:shown';
let shown = null;
const load = () => {
  if (shown) return shown;
  try { shown = new Set(JSON.parse(sessionStorage.getItem(KEY) || '[]').map(String)); } catch (e) { shown = new Set(); }
  return shown;
};

/** on(): Hide scores is switched on. */
export const on = () => !!prefs.get('hideScores');

/** started(g): live or final, in RV's shape (status) or the models' (isLive, isFinal). */
export const started = (g) => !!g && (g.status === 'live' || g.status === 'final' || g.isLive === true || g.isFinal === true);

/** hidden(id): this game's result is hidden now (Hide scores on, and this game not shown this session). */
export function hidden(id) {
  if (!on()) return false;
  return id == null || id === '' ? true : !load().has(String(id));
}

/** hides(g): a started game whose result is hidden. */
export const hides = (g) => started(g) && hidden(g.id);

/** idOf(href): the game id at the end of a game address ("#game/nba/401..."). */
export const idOf = (href) => { const m = /^#?game\/[^/]+\/([^/?]+)/.exec(String(href || '')); return m ? m[1] : null; };

/** reveal(id): show this game's score for the rest of the session. */
export function reveal(id) {
  if (id == null) return;
  const s = load(); s.add(String(id));
  try { sessionStorage.setItem(KEY, JSON.stringify([...s])); } catch (e) { /* private mode: this page only */ }
  document.dispatchEvent(new CustomEvent('rivl:prefs', { detail: { key: 'reveal', value: String(id) } }));
}
