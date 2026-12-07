/* For you tab (round 6, stream AB: Sofascore's "Never Miss" grid; round 11, stream F: the endless feed). Pure functions:
   same input, same output, no clock, no storage.

   Round 11 (Ray, Dec 7). For you is the personal tab and an endless, rich feed, Sofascore's Never Miss and more:
     1. the followed teams and players in a sideways row (the screen draws it, from RV.follows.all()),
     2. today's games as the two-column grid of tiles (forYouFeed below, games only),
     3. then cards, a day at a time, today first and back through the season (dayCards, mix, feedDays):
        recap      a final's big score card (league line, both logos, score, Final, date); a tap opens the game
        line       "how he did": photo, team, the game, MIN PTS REB AST and our game rating; View all stats opens the box
        lineup     an upcoming game (today, tomorrow) with the announced starters on the court; only when the feed has them
        story      a top news card
        clips      a sideways row of Watch clips (a tap opens #watch/<id>)
        injury     injury updates for followed teams (Popular: for the leagues' big scorers), from the report's own log
        move       standings moves: a team entered or left the playoff or play-in places (two real standings read apart)
        milestone  big lines from box scores: 40 points, a triple-double, 20 and 20
        recruit    a recruit's commitment (dated by the source, else the day RIVL first saw it)
      For you ranks the follows' games, stats and news first; Popular is the same feed with no personal ranking.
   Every number shown comes from an answer passed in; a card whose data is missing is left out, never made up. No
   betting, odds or votes are read. */
import { byStage, underPill, addDays, dayOf, isNum, injuryWord, injurySeverity, clean, href } from './util.js';

const NATIONAL = /\b(ESPN2?|ABC|TNT|truTV|NBC|Peacock|Prime Video|Amazon|NBA TV|CBS|FOX|FS1|ION)\b/i;

const mineOf = (r) => !!(r.followed || (r.home && r.home.followed) || (r.away && r.away.followed));
const n = (v) => (typeof v === 'number' && isFinite(v) ? v : null);

/** how big a game is (higher is bigger): a live game close late 140, any other live game 110 (round 11 F2: the live floor,
    above anything a game that has not started can reach, so a live game always ranks over an upcoming one, as Sofascore's
    Popular does); both teams ranked 45 plus the better the ranks the more, one ranked 20; national TV 25; NBA 12, WNBA 8;
    featured 10; a final -25; postponed and cancelled are left out (-Infinity). */
export const LIVE_FLOOR = 110;
export function bigness(r) {
  if (!r || r.isOff) return -Infinity;
  let s = 0;
  if (r.isLive) {
    const a = n(r.away && r.away.scoreValue), h = n(r.home && r.home.scoreValue);
    const late = /(^|\s)(Q4|4th|2H|2nd half|OT)/i.test(r.statusText || '') || /OT/.test(r.clockText || '');
    s += a != null && h != null && Math.abs(a - h) <= 8 && late ? LIVE_FLOOR + 30 : LIVE_FLOOR;
  }
  const ra = r.away && r.away.rank, rh = r.home && r.home.rank;
  if (ra && rh) s += 45 + Math.max(0, 50 - ra - rh) / 2;
  else if (ra || rh) s += 20;
  if (r.tvText && NATIONAL.test(r.tvText)) s += 25;
  if (r.league === 'nba') s += 12; else if (r.league === 'wnba') s += 8;
  if (r.featured) s += 10;
  if (r.isFinal) s -= 25;
  return s;
}

/** how good a final was to watch: bigness without the final's discount, plus a close finish and overtime */
export function finalScore(r) {
  if (!r || !r.isFinal) return -Infinity;
  const a = n(r.away && r.away.scoreValue), h = n(r.home && r.home.scoreValue);
  const margin = a != null && h != null ? Math.abs(a - h) : 20;
  return bigness(r) + 25 + Math.max(0, 15 - margin) + (/OT/.test(r.statusText || '') ? 10 : 0);
}

const rowsOf = (m) => (m && m.groups ? m.groups.flatMap((g) => g.games || []) : []);
const STAGE = (r) => (r.isLive ? 0 : r.isPre ? 1 : r.isFinal ? 2 : 3);
const gKey = (r) => r.league + ':' + r.id;
export const MAX_TILES = { foryou: 8, popular: 8 };

/** forYouFeed({today, follows, view, followedGames}) -> {view, cells:[{kind:'game', key, game, mine, score}], games,
    followed, anyFollow, empty, emptyText}: today's tiles, the first block of the feed. For you: followed teams' and
    players' games first (live, upcoming by tip, finals), then the biggest others; Popular: the biggest games. At most
    MAX_TILES[view]; Games has the rest. */
export function forYouFeed({ today = null, follows = null, view = 'foryou', followedGames = [] } = {}) {
  const f = follows || {};
  const anyFollow = !!((f.teams || []).length || (f.players || []).length || (f.clubs || []).length);
  const seen = new Set();
  const rows = rowsOf(today).filter((r) => r && r.id && !r.isOff && !seen.has(gKey(r)) && seen.add(gKey(r)));
  const fg = new Set(followedGames);
  const isMine = (r) => view === 'foryou' && (mineOf(r) || fg.has(gKey(r)));
  const mine = rows.filter(isMine).sort((a, b) => STAGE(a) - STAGE(b) || byStage(a, b));
  const big = rows.filter((r) => !mine.includes(r)).map((r) => [r, bigness(r)]).sort((a, b) => b[1] - a[1] || byStage(a[0], b[0]));
  const cells = mine.map((r) => ({ kind: 'game', key: 'g:' + gKey(r), game: r, mine: true, score: bigness(r) }))
    .concat(big.map(([r, s]) => ({ kind: 'game', key: 'g:' + gKey(r), game: r, mine: false, score: s })))
    .slice(0, MAX_TILES[view] || 8);
  return { view, cells, games: rows.length, followed: cells.filter((c) => c.mine).length, anyFollow, empty: !cells.length, emptyText: 'No games today' };
}

/* ---------------------------------------------------------------- the season */

/** seasonStart(leagues {lk: {seasonStart}}, inSeason(lk) -> bool) -> the earliest season start of the leagues in season
    (ymd), or null when none is */
export function seasonStart(leagues, inSeason = () => true) {
  const starts = Object.keys(leagues || {}).filter((lk) => inSeason(lk) && /^\d{4}-\d{2}-\d{2}$/.test((leagues[lk] || {}).seasonStart || ''))
    .map((lk) => leagues[lk].seasonStart).sort();
  return starts[0] || null;
}

/** feedDays(ref, depth, start) -> {days:[ymd] (today first, then back a day at a time), end (true when the season's
    first day is in the list)}. depth: how many days before today were asked for. Never a day before start. */
export function feedDays(ref, depth, start) {
  const days = [ref];
  for (let i = 1; i <= depth; i++) { const d = addDays(ref, -i); if (start && d < start) break; days.push(d); }
  const last = days[days.length - 1];
  return { days, end: !!start && (last <= start || addDays(last, -1) < start) };
}

/* ---------------------------------------------------------------- box scores */

const statOf = (row, cols, key) => { const i = cols.indexOf(key); if (i < 0) return null; const v = parseFloat(row.cells && row.cells[i]); return isFinite(v) ? v : null; };
const followsSet = (follows) => {
  const f = follows || {};
  return { teams: new Set((f.teams || []).map((t) => t.league + ':' + t.id)), players: new Set((f.players || []).map((p) => (p.league || p.lk) + ':' + p.id)) };
};

/** boxLines(gm, {follows}) -> every player who played in a final, best first: {key, player, team, side, min, pts, reb,
    ast, stl, blk, rating, mine}. gm: the game model (models/game.js) of a final with a box. */
export function boxLines(gm, { follows = null } = {}) {
  if (!gm || !gm.isFinal || !gm.box || !gm.box.available) return [];
  const cols = (gm.box.columns || []).map((c) => c.key);
  const F = followsSet(follows);
  const out = [];
  (gm.box.teams || []).forEach((T) => {
    [].concat(T.starters || [], T.bench || []).forEach((r) => {
      const p = r.player; if (!p || !p.id) return;
      const min = statOf(r, cols, 'min');
      if (!min) return;   // did not play
      const line = { min, pts: statOf(r, cols, 'pts'), reb: statOf(r, cols, 'reb'), ast: statOf(r, cols, 'ast'), stl: statOf(r, cols, 'stl'), blk: statOf(r, cols, 'blk') };
      if (line.pts == null || line.reb == null || line.ast == null) return;
      const team = T.team || null;
      const mine = !!(p.followed || F.players.has(gm.league + ':' + p.id) || (team && (team.followed || F.teams.has(gm.league + ':' + team.id))));
      out.push(Object.assign({ key: gm.league + ':' + gm.id + ':' + p.id, player: p, team, side: T.side, rating: r.rating || null, mine, playerMine: !!(p.followed || F.players.has(gm.league + ':' + p.id)) }, line));
    });
  });
  const val = (x) => (x.rating ? x.rating.value : 0) * 10 + (x.pts || 0) / 10;
  return out.sort((a, b) => val(b) - val(a));
}

/** milestone(line) -> the big-line words ("40 points", "Triple-double", "20 and 20") or null. Thresholds: 40 or more
    points; 10 or more in three of points, rebounds, assists, steals, blocks; 20 or more points and 20 or more rebounds. */
export function milestone(l) {
  if (!l) return null;
  const ten = ['pts', 'reb', 'ast', 'stl', 'blk'].filter((k) => isNum(l[k]) && l[k] >= 10).length;
  if (ten >= 3 && l.pts >= 40) return l.pts + ' points and a triple-double';
  if (l.pts >= 50) return l.pts + ' points';
  if (ten >= 3) return ten >= 4 ? 'Quadruple-double' : 'Triple-double';
  if (l.pts >= 40) return l.pts + ' points';
  if (l.pts >= 20 && l.reb >= 20) return '20 and 20';
  return null;
}

/** lineText(line) -> "32 PTS · 8 REB · 10 AST" */
export const lineText = (l) => [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST']].map(([k, lab]) => l[k] + ' ' + lab).join(' · ');

/* ---------------------------------------------------------------- injuries, standings, recruits */

/** injuryUpdates(rows, ymd, {pick(row) -> bool, ref}) -> the report's changes on that day: a player first listed, or
    his status changed from the entry before (the report's own log, RV.injuries rows[].history). Worst first.
    -> [{key, player, team, league, statusText, severe, cleared, detail, returnText, fromText}] */
export function injuryUpdates(rows, ymd, { pick = () => true, ref = null } = {}) {
  const out = [];
  (rows || []).forEach((r) => {
    if (!r || !r.player || !pick(r)) return;
    const hist = (r.history || []).filter((h) => h && h.day && h.day.ymd && h.status);
    let status = null, from = null;
    hist.forEach((h, i) => { if (h.day.ymd !== ymd) return; const prev = i ? hist[i - 1].status : null; if (prev !== h.status) { status = h.status; from = prev; } });
    if (!status && !hist.length && r.firstSeen && r.firstSeen.ymd === ymd) status = r.statusWord || r.status;
    if (!status) return;
    const word = injuryWord(status); const sev = injurySeverity(status);
    const cleared = /^(cleared|active|available)$/i.test(String(status));
    const ret = !cleared && r.returnDate && r.returnDate.ymd && (!ref || r.returnDate.ymd >= ref) ? dayOf(r.returnDate.ymd, ref) : null;
    out.push({ key: 'i:' + r.league + ':' + r.player.id + ':' + ymd, player: r.player, team: r.team || null, league: r.league, statusText: cleared ? 'Cleared' : word,
      severe: !cleared && (sev >= 4 || /^out/i.test(String(status))), cleared, severity: cleared ? 0 : sev, detail: clean(r.detail),
      returnText: ret ? 'Back ' + (ret.relative ? ret.relative.toLowerCase() : ret.short) : null, fromText: from ? injuryWord(from) : null });
  });
  return out.sort((a, b) => b.severity - a.severity || String(a.player.name && a.player.name.full || a.player.name).localeCompare(String(b.player.name && b.player.name.full || b.player.name)));
}

const ZONE_WORD = { playoff: 'the playoff places', 'play-in': 'the play-in places' };
const ZONE_RANK = { playoff: 2, 'play-in': 1 };
/** zonesOf(standings answer) -> {teamId: zone or null}: where each team sits now (RV.standings rows[].zone) */
export function zonesOf(st) {
  const out = {};
  ((st && st.groups) || []).forEach((g) => (g.rows || []).forEach((r) => { if (r.team && r.team.id) out[r.team.id] = r.zone || null; }));
  return out;
}
/** standingsMoves(before {teamId: zone}, st (RV.standings answer), league) -> [{key, league, team, from, to, up, text, seed,
    recordText}]: teams whose zone changed between an earlier reading and this one. Nothing without an earlier reading. */
export function standingsMoves(before, st, league) {
  if (!before || !st) return [];
  const out = [];
  ((st.groups) || []).forEach((g) => (g.rows || []).forEach((r) => {
    if (!r.team || !r.team.id || !(r.team.id in before)) return;
    const from = before[r.team.id] || null, to = r.zone || null;
    if (from === to || (!ZONE_WORD[from] && !ZONE_WORD[to])) return;
    const up = (ZONE_RANK[to] || 0) > (ZONE_RANK[from] || 0);
    const text = up ? 'Moved into ' + ZONE_WORD[to] : to && ZONE_WORD[to] ? 'Dropped to ' + ZONE_WORD[to] : 'Fell out of ' + ZONE_WORD[from];
    out.push({ key: 'm:' + league + ':' + r.team.id + ':' + (from || 'none') + '>' + (to || 'none'), league, team: r.team, from, to, up, text, seed: isNum(r.seed) ? r.seed : r.position || null,
      group: g.name || null, recordText: isNum(r.wins) && isNum(r.losses) ? r.wins + '-' + r.losses : null });
  }));
  return out;
}

/** commitsOf(rows (RV.recruits rows), before {id: school name} or null, ymd) -> {commits:[commit], after {id: school}}.
    A commitment the source dates goes on its own day; one the source leaves undated goes on the day it was first seen
    against an earlier reading (ymd). The first reading sees nothing new. commit (plain data, kept between visits):
    {key, ymd, id, name, photo, initials, school, logo, flip, rankText, href} */
export function commitsOf(rows, before, ymd) {
  const after = {}; const commits = [];
  (rows || []).forEach((r) => {
    if (!r || !r.id || !r.committed || !r.committedTo) return;
    const school = r.committedTo.name || (r.committedTo.team && r.committedTo.team.name) || null;
    if (!school) return;
    after[r.id] = school;
    const dated = r.committedOn && r.committedOn.ymd;
    const isNew = !!before && before[r.id] !== school;
    if (!dated && !isNew) return;
    const nm = r.name && typeof r.name === 'object' ? r.name : { full: r.name };
    commits.push({ key: 'r:' + r.id + ':' + school, ymd: dated || ymd, id: r.id, name: nm.full || null, initials: nm.initials || null, photo: r.photo || null,
      school: (r.committedTo.team && r.committedTo.team.short) || school, logo: r.committedTo.logo || (r.committedTo.team && r.committedTo.team.logo) || null,
      flip: !!(r.flip || (before && before[r.id] && before[r.id] !== school)), rankText: isNum(r.rank) ? 'No. ' + r.rank + ' in the class of ' + r.cls : null,
      href: r.slug && r.gender && r.cls ? href.recruit(r.gender, r.cls, r.slug) : null });
  });
  return { commits, after };
}

/* ---------------------------------------------------------------- a day of cards */

/* base weights: higher shows earlier inside a day (before the mix rule) */
const W = { milestone: 420, recap: 380, lineup: 360, line: 330, move: 320, injury: 310, clips: 300, story: 290, recruit: 260 };
const MINE = 1000;
/* round 11 F2: more per day, so an older day is as mixed as a recent one (each final's own summary adds its recap story,
   its highlights and a top performer from each side) */
const CAP = { recap: 6, line: 8, story: 4, milestone: 3, lineup: 3, clips: 12 };

/** gameClips(gm, row) -> the final's own highlights (its game summary, models/game.js highlights) as clip row items
    {id, title, poster, clip, gameId} */
export function gameClips(gm) {
  return ((gm && gm.highlights) || []).filter((h) => h && h.id && h.title).map((h) => ({ id: String(h.id), title: h.title, poster: h.poster || null, clip: h.clip || h, gameId: gm.id }));
}

/** dayCards({ymd, ref, view, rows, boxes, lineups, stories, clips, injuries, moves, commits, follows, followedGames, tiles})
    -> [card] for one day, best first (mix() orders them for show).
      rows: that day's game rows (util.gameRow); boxes: {league:id -> game model} of the finals whose game summary was
      read (round 11 F2: each one adds its recap story (gm.recap), its highlights (gm.highlights) and its top performers);
      lineups: [game model] of upcoming games with starters (today's block only); stories: news articles of that day
      (models/news.js latest); clips: Watch items of that day; injuries: injuryUpdates() of that day; moves:
      standingsMoves() of that day; commits: commitsOf().commits of that day; tiles: game keys (league:id) already shown
      as today's tiles (their recap is left out: the tile shows the final, round 11 F2 m6).
    Records on a recap: today's games the row's own; an earlier day's the record its game summary stamped at the time
      (header recordThen), else none (round 11 F2 m3: never today's record on an old game).
    card: {kind, key, score, mine, ...}: recap {game, dayText, records:{away, home} or null}; line {player, team, game, min,
      pts, reb, ast, rating, href}; lineup {game, gm}; story {story}; clips {clips}; injury {items}; move {move};
      milestone {player, team, game, text, lineText, rating}; recruit {commit}. */
export function dayCards({ ymd, ref = null, view = 'foryou', rows = [], boxes = {}, lineups = [], stories = [], clips = [], injuries = [], moves = [], commits = [], follows = null, followedGames = [], tiles = [] } = {}) {
  const personal = view === 'foryou';
  const fg = new Set(followedGames);
  const shown = new Set(tiles || []);
  const isMine = (r) => personal && (mineOf(r) || fg.has(gKey(r)));
  const past = !!ref && ymd < ref;
  const cards = [];
  const day = dayOf(ymd, ref);
  /* recaps: every final of a follow, then the best of the rest; a final already on today's tiles is left out */
  const finals = (rows || []).filter((r) => r && r.isFinal && r.away && r.home && r.away.score != null && r.home.score != null);
  const ranked = finals.filter(isMine).concat(finals.filter((r) => !isMine(r)).sort((a, b) => finalScore(b) - finalScore(a)));
  const mineN = finals.filter(isMine).length;
  ranked.filter((r) => !shown.has(gKey(r))).slice(0, Math.max(CAP.recap, mineN)).forEach((r, i) => {
    const mine = isMine(r); const gm = boxes[gKey(r)];
    const then = (s) => (gm && gm.header && gm.header[s] ? gm.header[s].recordThen || null : null);
    const records = past ? (then('away') || then('home') ? { away: then('away'), home: then('home') } : null)
      : (r.away.record || r.home.record ? { away: r.away.record || null, home: r.home.record || null } : null);
    cards.push({ kind: 'recap', key: 'rc:' + gKey(r), mine, score: W.recap + (mine ? MINE : 0) - i * 6, game: r, dayText: day ? day.day : null, records });
  });
  /* stat lines and big lines from the box scores read */
  const lines = [];
  finals.forEach((r) => { const gm = boxes[gKey(r)]; if (gm) boxLines(gm, { follows: personal ? follows : null }).forEach((l) => lines.push(Object.assign({ game: r }, l))); });
  const big = lines.map((l) => [l, milestone(l)]).filter((x) => x[1]).sort((a, b) => b[0].pts - a[0].pts).slice(0, CAP.milestone);
  const bigKeys = new Set(big.map((x) => x[0].key));
  big.forEach(([l, text], i) => cards.push({ kind: 'milestone', key: 'ms:' + l.key, mine: personal && l.mine, score: W.milestone + (personal && l.mine ? MINE : 0) - i * 6,
    player: l.player, team: l.team, game: l.game, text, lineText: lineText(l), rating: l.rating }));
  const byGame = new Map();
  lines.filter((l) => !bigKeys.has(l.key)).forEach((l) => { const k = gKey(l.game); if (!byGame.has(k)) byGame.set(k, []); byGame.get(k).push(l); });
  /* per game: every followed player's line, then the top performer of each side (best rating first), so every final with a
     box gives at least one line; then the day's lines best first across games, the follows' first */
  const picked = [];
  byGame.forEach((ls) => {
    const keep = new Set();
    if (personal) ls.filter((l) => l.playerMine).forEach((l) => keep.add(l));
    ['away', 'home'].forEach((side) => { const top = ls.find((l) => l.side === side && l.rating); if (top) keep.add(top); });
    if (!keep.size && ls[0]) keep.add(ls[0]);
    picked.push(...keep);
  });
  const val = (l) => (l.rating ? l.rating.value : 0);
  picked.sort((a, b) => (personal ? (b.playerMine - a.playerMine) || (b.mine - a.mine) : 0) || (val(b) - val(a)));
  picked.slice(0, CAP.line).forEach((l, i) => {
    const mine = personal && l.mine;
    cards.push({ kind: 'line', key: 'ln:' + l.key, mine, score: W.line + (mine ? MINE : 0) - i * 6, player: l.player, team: l.team, game: l.game,
      min: l.min, pts: l.pts, reb: l.reb, ast: l.ast, rating: l.rating, href: l.game.href + '/box' });
  });
  /* lineups on the court (upcoming games with starters) */
  (lineups || []).filter((gm) => gm && gm.lineup && gm.lineup.hasCourt && gm.isPre).slice(0, CAP.lineup).forEach((gm, i) => {
    const r = gm.row || null; const mine = personal && !!(r ? isMine(r) : gm.header && ((gm.header.away && gm.header.away.followed) || (gm.header.home && gm.header.home.followed)));
    cards.push({ kind: 'lineup', key: 'lu:' + gm.league + ':' + gm.id, mine, score: W.lineup + (mine ? MINE : 0) - i * 6, gm, game: r });
  });
  /* news: the day's stories, and each final's own recap story (its game summary); the follows' first, each story once */
  const recaps = [];
  ranked.forEach((r) => { const gm = boxes[gKey(r)]; if (gm && gm.recap && gm.recap.id && gm.recap.headline) recaps.push(Object.assign({}, gm.recap, { followRank: isMine(r) ? 0 : null, gameRow: r })); });
  const seenS = new Set();
  const st = (stories || []).concat(recaps).filter((a) => a && a.id && a.headline && !seenS.has(String(a.id)) && seenS.add(String(a.id)));
  const mineS = personal ? st.filter((a) => a.followRank != null) : [];
  const restS = st.filter((a) => !mineS.includes(a) && (a.image || a.recap));
  mineS.concat(restS).slice(0, CAP.story).forEach((a, i) => {
    const mine = mineS.includes(a);
    cards.push({ kind: 'story', key: 'st:' + a.id, mine, score: W.story + (mine ? MINE : 0) - i * 6, story: a });
  });
  /* clips: one sideways row; the day's Watch clips and each final's own highlights; followed first on For you */
  const seenC = new Set();
  const own = [];
  ranked.forEach((r) => { const gm = boxes[gKey(r)]; if (gm) gameClips(gm).forEach((c) => own.push(Object.assign(c, { followed: isMine(r), big: true }))); });
  const cl = (clips || []).concat(own).filter((c) => c && c.id && !seenC.has(String(c.id)) && seenC.add(String(c.id)));
  if (cl.length) {
    const ordered = personal ? cl.filter((c) => c.followed).concat(cl.filter((c) => !c.followed)) : cl.filter((c) => c.big).concat(cl.filter((c) => !c.big));
    const mine = personal && ordered[0] && !!ordered[0].followed;
    cards.push({ kind: 'clips', key: 'cl:' + ymd, mine, score: W.clips + (mine ? MINE : 0), clips: ordered.slice(0, CAP.clips) });
  }
  /* injury updates: one card for the day */
  if ((injuries || []).length) cards.push({ kind: 'injury', key: 'in:' + ymd, mine: personal, score: W.injury + (personal ? MINE : 0), items: injuries.slice(0, 6) });
  /* standings moves and commitments */
  (moves || []).forEach((m, i) => { const mine = personal && !!(m.team && m.team.followed); cards.push({ kind: 'move', key: m.key + ':' + ymd, mine, score: W.move + (mine ? MINE : 0) - i * 6, move: m }); });
  (commits || []).slice(0, 2).forEach((c, i) => cards.push({ kind: 'recruit', key: c.key, mine: false, score: W.recruit - i * 6, commit: c }));
  return cards.sort((a, b) => b.score - a.score);
}

/** mix(cards) -> the same cards for show: best first, but never two of the same kind back to back while another kind is
    left. The next best of another kind steps up; and a kind that holds more than half of what is left goes now (when it
    may), so the cards of a common kind spread out instead of piling up at the end. before: the kind shown just before. */
export function mix(cards, before = null) {
  const left = (cards || []).slice();
  const out = [];
  while (left.length) {
    const prev = out.length ? out[out.length - 1].kind : before;
    const count = {}; left.forEach((c) => { count[c.kind] = (count[c.kind] || 0) + 1; });
    const most = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
    let i = most !== prev && count[most] > left.length - count[most] ? left.findIndex((c) => c.kind === most) : left.findIndex((c) => c.kind !== prev);
    if (i < 0) i = 0;
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}

/* round 11 F2: the kinds that can lead a day as its one large card (Sofascore's one big story, then small rows) */
export const LEADS = ['recap', 'milestone', 'story', 'line', 'lineup'];
/** lead(cards) -> the same cards with the best card of a leading kind first, marked lead: true (a copy), the rest mixed
    again behind it. With no card of a leading kind the order is kept and nothing leads. */
function lead(cards) {
  const i = cards.findIndex((c) => LEADS.includes(c.kind));
  if (i < 0) return cards;
  const top = Object.assign({}, cards[i], { lead: true });
  return [top].concat(mix(cards.filter((c, j) => j !== i), top.kind));
}

/** feed(days [{ymd, cards}]) -> [{ymd, cards}] with every card shown once across the days (the first day that has it
    keeps it). Each day: the follows' cards first (For you), then the rest, each part mixed (mix), the seam too. Round 11
    F2: the day's first card is its one large lead card (lead: true; the best of a leading kind in the first part), the
    rest are compact rows. */
export function feed(days) {
  const seen = new Set();
  return (days || []).map((d) => {
    const cards = (d.cards || []).filter((c) => !seen.has(c.key) && seen.add(c.key)).sort((a, b) => (b.score || 0) - (a.score || 0));
    let mine = mix(cards.filter((c) => c.mine));
    if (mine.length) mine = lead(mine);
    let rest = mix(cards.filter((c) => !c.mine), mine.length ? mine[mine.length - 1].kind : null);
    if (!mine.length) rest = lead(rest);
    return { ymd: d.ymd, cards: mine.concat(rest) };
  });
}

/** byDay(items, ymdOf(item)) -> {ymd: [item]}: news, clips and the like split by their own day */
export function byDay(items, ymdOf) {
  const out = {};
  (items || []).forEach((x) => { const d = ymdOf(x); if (!d) return; (out[d] = out[d] || []).push(x); });
  return out;
}

/** leagueOk(lk, pill): a row of a league under the pill (Unrivaled sits under WNBA) */
export const leagueOk = (lk, pill) => underPill(lk, pill || 'all');
