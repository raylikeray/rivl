/* Round 7 (Ray, Dec 6): Sofascore's "a team just scored" mark. Each live score seen is remembered per game and side; when
   a later draw shows it higher, that side is marked for a few seconds (the row turns red and the new score sits in a red
   box). The mark is a CSS animation (r7.css) that fades by itself, so no timer is needed: the class stays on only while
   the window is open, and the element keeps running the same animation between draws. The first sight of a game never
   flashes. */
const seen = new Map();   // 'id:side' -> { score, at }
const WINDOW = 1500;   // round 10: about 1.2 s of mark, then the fade (--d-flash)

/** scored(id, side, score): true while this side's score went up within the last few seconds. */
export function scored(id, side, score) {
  if (id == null || score == null || score === '') return false;
  const k = id + ':' + side, n = Number(score), now = Date.now();
  if (!Number.isFinite(n)) return false;
  const was = seen.get(k);
  if (!was) { seen.set(k, { score: n, at: 0 }); return false; }
  if (n > was.score) { seen.set(k, { score: n, at: now }); return true; }
  if (n < was.score) { seen.set(k, { score: n, at: 0 }); return false; }
  return was.at > 0 && now - was.at < WINDOW;
}
