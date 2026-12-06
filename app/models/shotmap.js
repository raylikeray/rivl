/* Season Shotmap (round 5, stream W): Sofascore's nine shooting zones, the player's numbers in each, the league's
   average in each from the shot data the app has loaded, and the heat level of every shot.

   Shots come in ESPN's frame: x feet across (the rim at x 25), y feet out from the rim (y 0 at the rim). The court the
   component draws is 50 by 47 feet measured from the baseline, so court Y = y + 5.25.

   Zones, as Sofascore draws them (the court split in thirds across, the free throw line at 19 feet from the baseline):
     cornerL, cornerR  threes below the corner line's break (court Y under 14)
     baseL, baseR      twos in the outer thirds up to the free throw line
     paint             twos in the middle third up to the free throw line (the lane and the restricted area)
     top               twos past the free throw line, inside the arc
     wingL, wingR      threes above the break in the outer thirds
     top3              threes in the middle third

   League average: every shot in the game answers the app holds for the league (both teams, every player), plus the
   player shot answers for games it does not hold (each of those is one player, so nothing is counted twice). It needs
   ENOUGH.shots shots from ENOUGH.games games before it shades anything; a zone with fewer than ENOUGH.zone league
   attempts stays neutral. */

export const RIM_Y = 5.25;
const ARC = { nba: [23.75, 22], wnba: [22.15, 22], ncaam: [22.15, 21.65], ncaaw: [22.15, 21.65], unrivaled: [22.15, 22] };
export const arcOf = (lk) => ARC[lk] || ARC.nba;
export const ENOUGH = { shots: 400, games: 3, zone: 25 };
export const ZONES = ['cornerL', 'baseL', 'paint', 'baseR', 'cornerR', 'top', 'wingL', 'top3', 'wingR'];
export const ZONE_NAME = { cornerL: 'Left corner three', baseL: 'Left baseline two', paint: 'Paint', baseR: 'Right baseline two', cornerR: 'Right corner three',
  top: 'Top of the key two', wingL: 'Left wing three', top3: 'Top three', wingR: 'Right wing three' };
const BREAK_Y = 14;     // court feet from the baseline where the corner three line meets the arc
const FT_Y = 19;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** isThree(lk, shot): what ESPN says, or what the distance says against the league's line */
export function isThree(lk, s) {
  if (s.three) return true;
  const [arc, corner] = arcOf(lk);
  const d = Math.hypot(s.x - 25, s.y);
  return d >= arc - 0.25 || (Math.abs(s.x - 25) >= corner - 0.25 && s.y <= 9);
}

/** zoneOf(lk, shot) -> one of ZONES, or null for a shot with no court location */
export function zoneOf(lk, s) {
  if (!s || !isNum(s.x) || !isNum(s.y) || Math.abs(s.x) > 100 || Math.abs(s.y) > 100) return null;
  const Y = s.y + RIM_Y, col = s.x < 50 / 3 ? 'L' : s.x > 100 / 3 ? 'R' : 'M';
  if (isThree(lk, s)) {
    if (Y < BREAK_Y && col !== 'M') return col === 'L' ? 'cornerL' : 'cornerR';
    return col === 'L' ? 'wingL' : col === 'R' ? 'wingR' : 'top3';
  }
  if (Y >= FT_Y) return 'top';
  return col === 'L' ? 'baseL' : col === 'R' ? 'baseR' : 'paint';
}

/** zoneCounts(lk, shots) -> {zone: {made, attempts}} for every zone */
export function zoneCounts(lk, shots) {
  const out = {}; ZONES.forEach((z) => { out[z] = { made: 0, attempts: 0 }; });
  (shots || []).forEach((s) => { const z = zoneOf(lk, s); if (!z) return; out[z].attempts++; if (s.made) out[z].made++; });
  return out;
}

/* one cached answer per league, recomputed only when the set of loaded answers changes */
const memo = new Map();

/** leagueZones(lk, entries): entries are the data cache's entries ({fn, args, data, updatedAt}). Returns
    {enough, shots, games, zones: {zone: {made, attempts, pct (0..1) or null}}} */
export function leagueZones(lk, entries) {
  const games = new Map(); const byPlayer = new Map();
  (entries || []).forEach((e) => {
    if (!e || !e.data || !e.args || e.args[0] !== lk) return;
    if (e.fn === 'game' && e.data.shots && Array.isArray(e.data.shots.list) && e.data.shots.list.length) games.set(String(e.args[1]), { at: e.updatedAt, list: e.data.shots.list });
    else if (e.fn === 'playerShots' && Array.isArray(e.data.list) && e.data.list.length) byPlayer.set(String(e.args[1]), { at: e.updatedAt, list: e.data.list });
  });
  const sig = [...games.entries()].map(([k, v]) => 'g' + k + v.at + v.list.length).concat([...byPlayer.entries()].map(([k, v]) => 'p' + k + v.at + v.list.length)).sort().join('|');
  const hit = memo.get(lk);
  if (hit && hit.sig === sig) return hit.out;
  const shots = []; const seen = new Set(games.keys());
  games.forEach((g) => shots.push(...g.list));
  byPlayer.forEach((p) => p.list.forEach((s) => { if (!s.gameId || !games.has(String(s.gameId))) { shots.push(s); if (s.gameId) seen.add(String(s.gameId)); } }));
  const c = zoneCounts(lk, shots);
  const placed = ZONES.reduce((a, z) => a + c[z].attempts, 0);
  const enough = placed >= ENOUGH.shots && seen.size >= ENOUGH.games;
  const zones = {};
  ZONES.forEach((z) => { zones[z] = Object.assign({}, c[z], { pct: enough && c[z].attempts >= ENOUGH.zone ? c[z].made / c[z].attempts : null }); });
  const out = { enough, shots: placed, games: seen.size, zones };
  memo.set(lk, { sig, out });
  return out;
}

/** shade(playerPct, leaguePct): 1 (well under the league) to 6 (well over), 0 when there is nothing to compare.
    Steps of five points, as the six steps of Sofascore's legend bar. */
export function shade(p, l) {
  if (p == null || l == null) return 0;
  const d = (p - l) * 100;
  return d < -10 ? 1 : d < -5 ? 2 : d < 0 ? 3 : d < 5 ? 4 : d < 10 ? 5 : 6;
}

/** zoneView(lk, shots, league) -> [{zone, name, made, attempts, pct, share, step}] in ZONES order. share: the zone's part
    of the player's placed attempts (0..1); step: shade() against the league, 0 when either side is missing. */
export function zoneView(lk, shots, league) {
  const c = zoneCounts(lk, shots);
  const total = ZONES.reduce((a, z) => a + c[z].attempts, 0);
  return ZONES.map((z) => {
    const { made, attempts } = c[z]; const pct = attempts ? made / attempts : null;
    const lz = league && league.zones && league.zones[z];
    return { zone: z, name: ZONE_NAME[z], made, attempts, pct, share: total ? attempts / total : 0, step: shade(pct, lz ? lz.pct : null) };
  });
}

/** heat(shots) -> [{x, Y, level}] sorted coolest first: level 1 (a lone shot) to 6 (the hottest spot), from how many
    shots sit near each one (a Gaussian of 2 feet), on a log scale so a lone shot still shows as a warm spot. */
export function heat(shots) {
  const pts = (shots || []).filter((s) => isNum(s.x) && isNum(s.y)).map((s) => ({ x: Math.max(0.5, Math.min(49.5, s.x)), Y: Math.max(0.5, Math.min(46.5, s.y + RIM_Y)) }));
  if (!pts.length) return [];
  const k = 1 / (2 * 2 * 2);
  pts.forEach((p) => { let d = 0; for (const q of pts) { const dx = p.x - q.x, dy = p.Y - q.Y; const r = dx * dx + dy * dy; if (r < 64) d += Math.exp(-r * k); } p.d = d; });
  const top = Math.log(1 + Math.max(8, ...pts.map((p) => p.d)));
  pts.forEach((p) => { p.level = Math.max(1, Math.min(6, 1 + Math.floor((Math.log(1 + p.d) / top) * 5.999 - 0.4))); });
  return pts.sort((a, b) => a.d - b.d).map(({ x, Y, level }) => ({ x, Y, level }));
}

/** valueText(z, mode): the label in a zone for the value mode: 'pct' "60.3%", 'made' "35/58", 'freq' "21.4%" of attempts */
export function valueText(z, mode) {
  if (mode === 'made') return z.made + '/' + z.attempts;
  if (mode === 'freq') return (z.share * 100).toFixed(1) + '%';
  return z.pct == null ? '-' : (z.pct * 100).toFixed(1) + '%';
}
