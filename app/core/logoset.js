/* Round 12: the srcset of ESPN's own resized copies of a logo (ui/components/util.js draws logos with it; core/data.js
   warms the same copies before a swipe brings a day in, so the picture the browser picks is already loaded). */
const ESPN_ART = /^https:\/\/a\.espncdn\.com(\/i\/(?:teamlogos|espn\/misc_logos)\/[^?#]+\.png)$/;
const STEPS = [48, 96, 144, 240];
export function logoSet(url) {
  const m = ESPN_ART.exec(url || '');
  if (!m) return null;
  return STEPS.map((w) => `https://a.espncdn.com/combiner/i?img=${m[1]}&w=${w}&h=${w}&transparent=true ${w}w`).concat(url + ' 500w').join(', ');
}
/* the logos warmed ahead (core/data.js): a drawn logo already fetched loads eagerly, since lazy loading would wait for it
   to scroll into view even though its bytes are here (the incoming day of a swipe slides in from off screen) */
export const warmLogos = new Set();
