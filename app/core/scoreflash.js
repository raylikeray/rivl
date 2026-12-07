/* Round 7 (Ray, Dec 6), round 10: the "a team just scored" mark. Each live score seen is remembered per data stream, game
   and side; when a later draw from the SAME stream shows it higher, that side is marked for a moment (the row takes the
   live tint and the new score sits in a filled live box). The mark is a CSS animation (ui/r7.css) that fades by itself, so
   no timer is needed: the class stays on only while the window is open, and the element keeps running the same
   animation between draws.
   Round 10, the false flash: opening a game page flashed both scores, because the page's own data (the game answer)
   arrived with a newer score than the Games list had shown, and both were remembered under one key. Now a rise counts
   only when the previous value came from the same stream (the Games list, a team's schedule, the game page's header...)
   and was seen less than STALE ago; the first sight of a game in a stream never flashes, nor does a value seen long ago
   (coming back to a tab after a few minutes). */
const seen = new Map();   // 'stream|id:side' -> { score, at (last seen), hit (when it last went up, 0 none) }
const WINDOW = 1500;      // about 1.2 s of mark, then the fade (--d-flash)
const STALE = 60000;      // a previous value older than this is a first sight again

/** scored(id, side, score, stream): true while this side's score went up within the last moment, in this stream.
    stream: where the scores come from ('page' by default: the game page's header). */
export function scored(id, side, score, stream = 'page') {
  if (id == null || score == null || score === '') return false;
  const n = Number(score);
  if (!Number.isFinite(n)) return false;
  const k = stream + '|' + id + ':' + side, now = Date.now();
  const was = seen.get(k);
  if (!was || now - was.at > STALE) { seen.set(k, { score: n, at: now, hit: 0 }); return false; }
  if (n > was.score) { seen.set(k, { score: n, at: now, hit: now }); return true; }
  if (n < was.score) { seen.set(k, { score: n, at: now, hit: 0 }); return false; }
  was.at = now;
  return was.hit > 0 && now - was.hit < WINDOW;
}

/** For tests: forget every score seen. */
export function forgetScores() { seen.clear(); }
