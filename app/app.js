/* Entry module. The engine (config.js, js/core.js, js/rating.js) and RV (next/vm.js) are classic deferred scripts that
   run before this module, so window.HW and window.RV exist here. ?fx=1 in the address answers from RV's fixtures. */
import * as prefs from './core/prefs.js';
import { start } from './core/router.js';
import { whenReady } from './core/data.js';
import { markSeen } from './core/design.js';
import { installPlayerCards } from './ui/components/quickcard.js';

prefs.apply();
prefs.watch();
installPlayerCards();   // a tap on a player in a list opens the quick card (Game, Team, Stats, Search)

const screens = {
  today: () => import('./screens/today.js'),
  news: () => import('./screens/news.js'),
  article: () => import('./screens/article.js'),
  stats: () => import('./screens/stats.js'),
  watch: () => import('./screens/watch.js'),
  search: () => import('./screens/search.js'),
  game: () => import('./screens/game.js'),
  team: () => import('./screens/team.js'),
  player: () => import('./screens/player.js'),
  recruit: () => import('./screens/recruit.js'),
  unrivaled: () => import('./screens/unrivaled.js'),
  settings: () => import('./screens/settings.js'),
  following: () => import('./screens/following.js'),   // TEMP (stream B, for testing): stream A adds the real entry
};

/* index.html's first script set __rivlAway when 'old' is stored: the page is on its way to the old app, start nothing */
if (!window.__rivlAway) {
  whenReady().catch((e) => console.error('[rivl] data layer failed to start:', e));
  start({ main: document.getElementById('main'), bar: document.getElementById('tabbar'), screens })
    .then(() => { document.documentElement.dataset.ready = '1'; markSeen(); });
}
