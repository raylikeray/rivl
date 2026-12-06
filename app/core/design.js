/* The design switch (v520). One stored choice shared with the old app: localStorage 'rivl:design' = 'new' | 'old'.
   The old app's index.html reads it in its first script and opens this app (app/) with the same hash when it is 'new'
   (or, with nothing stored, when config.js's RIVL_DEFAULT_DESIGN is 'new'). This app is the new design; useOld() stores
   'old' and opens the old app at ../ with the same query and hash. markSeen() records that this app has opened here, so
   the old page only sends someone here while offline once a saved copy exists (sw.js keeps it in 'rivl-app'). */
export const KEY = 'rivl:design';
const SEEN = 'rivl:app-seen';

/** The stored choice: 'new', 'old' or null (nothing chosen; the default in config.js applies). */
export function stored() {
  try { const v = localStorage.getItem(KEY); return v === 'new' || v === 'old' ? v : null; } catch (e) { return null; }
}
export function store(v) {
  try { localStorage.setItem(KEY, v); } catch (e) { /* storage refused: the switch still opens the other design once */ }
}
export function markSeen() {
  try { localStorage.setItem(SEEN, '1'); } catch (e) { /* none */ }
}
/** Store 'old' and open the old app, keeping the query (?fx=1 and the like) and the address hash. */
export function useOld() {
  store('old');
  location.replace('../' + without(location.search, 'new') + location.hash);
}
/** The query without ?<name>=1 (the switch's own escapes are not carried to the other app). */
export function without(search, name) {
  const q = String(search || '').replace(/^\?/, '').split('&').filter((x) => x && x !== name + '=1').join('&');
  return q ? '?' + q : '';
}
