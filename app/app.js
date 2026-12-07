/* Entry module. The engine (config.js, js/core.js, js/rating.js) and RV (next/vm.js) are classic deferred scripts that
   run before this module, so window.HW and window.RV exist here. ?fx=1 in the address answers from RV's fixtures. */
import * as prefs from './core/prefs.js';
import { start, closeOverlays } from './core/router.js';
import { whenReady } from './core/data.js';
import { markSeen } from './core/design.js';
import { installPlayerCards } from './ui/components/quickcard.js';
import { installBarShrink } from './core/barshrink.js';
import { installBarCap } from './core/barcap.js';   // round 5, stream X
import { installStatusBar } from './core/statusbar.js';   // round 7: the status bar takes the colour under it

prefs.apply();
prefs.watch();
installBarShrink();     // round 5 K: the bottom bar shrinks to icons while the page scrolls down
installBarCap();        // round 5 X: the selected capsule slides to a new tab
installStatusBar();     // round 7
installPlayerCards();   // a tap on a player in a list opens the quick card (Game, Team, Stats, Search)

const screens = {
  today: () => import('./screens/today.js'),
  article: () => import('./screens/article.js'),
  leagues: () => import('./screens/leagues.js'),   // round 11: the Leagues tab (the old LEAGUES side of Games)
  foryou: () => import('./screens/foryou.js'),   // round 6: the For you tab (stream AB)
  watch: () => import('./screens/watch.js'),
  search: () => import('./screens/search.js'),
  game: () => import('./screens/game.js'),
  team: () => import('./screens/team.js'),
  player: () => import('./screens/player.js'),
  recruit: () => import('./screens/recruit.js'),
  unrivaled: () => import('./screens/unrivaled.js'),
  settings: () => import('./screens/settings.js'),
  compare: () => import('./screens/compare.js'),   // round 5, stream Q
  compareTeams: () => import('./screens/compareteams.js'),   // round 6, stream AC
  league: () => import('./screens/league.js'),
  bracket: () => import('./screens/bracket.js'),
};

/* Round 4: Search left the bottom bar. Any in-app link to #search (the magnifier at the top of each tab root) opens it
   as a sheet over the page; the address #search itself still opens Search as a page. Capture phase, so the router's own
   link handler sees the tap as handled. */
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest('a[href="#search"]');
  if (!a || a.target) return;
  e.preventDefault();
  const open = () => screens.search().then((m) => m.openSearch()).catch((err) => console.error('[rivl] search did not open:', err));
  /* a Search link inside a sheet (Following's Edit sheet: Add teams and players): that sheet closes first, so Back from
     Search leaves the page with no sheet open */
  if (a.closest('.ov, .ly')) closeOverlays(open); else open();
}, true);

/* index.html's first script set __rivlAway when 'old' is stored: the page is on its way to the old app, start nothing */
if (!window.__rivlAway) {
  whenReady().catch((e) => console.error('[rivl] data layer failed to start:', e));
  start({ main: document.getElementById('main'), bar: document.getElementById('tabbar'), screens })
    .then(() => { document.documentElement.dataset.ready = '1'; markSeen(); });
}
