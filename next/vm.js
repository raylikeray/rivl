/* RIVL next: the view model layer. One global, window.RV.
   ==========================================================================================================
   Every screen of the redesign asks RV for a plain data object and draws it. Nothing in this file builds HTML,
   touches the DOM (apart from loading fixture scripts on request) or writes to storage. It reuses the existing
   engine: ../config.js and ../js/core.js must be loaded first (window.HW); ../js/rating.js is optional and
   adds the player rating.

   Load order on a page in next/:
     <script src="../config.js"></script>
     <script src="../js/core.js"></script>
     <script src="../js/rating.js"></script>      (optional)
     <script src="vm.js"></script>

   CONVENTIONS (normalised in one place, below, and true for every function)
     - null, never '' or undefined, for a value that is missing.
     - Every result has `empty` (true when there is nothing to show), `error` (null or {code, message}) and
       `updatedAt` ({iso, text, ageMinutes, source}).
     - name     {full, first, last, suffix, short, initials}. `last` is never a suffix: "Michael Porter Jr."
                gives last "Porter", suffix "Jr.", short "M. Porter Jr.".
     - when     {iso, ymd, weekday, date, day, relative, time, zone, timeTbd, text}, always in the device time
                zone. day is "Today", "Tomorrow", "Yesterday" or "Fri, Dec 4". time is null when not set.
     - team     {id, league, leagueLabel, gender, name, short, displayName, nickname, abbr, location, color, altColor,
                logo, logoDark, logoGuessed, followed}. gender is "Men" or "Women" for college and null otherwise.
                displayName is the label to print wherever two programmes of one school can meet: "USC Women",
                "South Carolina Men" (a pro team: its full name). short is the school for a college ("USC") and the
                nickname for a pro team ("Lakers"); nickname is "Trojans". logo is the light-page art and logoDark
                the dark-page art (ESPN's own, or the same address under /500-dark/). logoGuessed is true when the
                feed gave no logo and the address was built from the team id or abbreviation. All three may be null.
     - player   {id, league, name, photo, photoGuessed, position, jersey, followed}. photo is ESPN's headshot.href
                whenever it sends one. With none: null for college and the WNBA (newcomers have no picture), and
                for the NBA the standard address with photoGuessed true, so the page must fall back if it fails.
     - stat     {key, label, long, value, text, unit}. unit is one of num, pct, made-att, count, plusminus.
                A percent has value 46.1, unit "pct" and text "46.1%".
     - table    {columns:[{key, label, long, unit}], rows...} where each row has `stats` keyed by column key.
                Column order is the same everywhere: PTS REB AST STL BLK TO MIN FG FG% 3PT 3P% FT FT% OREB DREB
                PF +/- (GP and GS lead a season table). RV.fmt.stat(value, unit) gives the text for a cell.
     - game row (one model for every list of games)
                {id, league, leagueLabel, status, statusText, clock, start, home, away, neutral, conferenceGame,
                 note, series, tv, venue, winChance, followed, featured, hasHighlights}
                status: pre, live, final, postponed, cancelled, suspended, delayed.
                clock: null unless live, then {period, periodLabel, display, text}.
                home and away: team plus {score, record, rank, winner, tbd}.
                tv: {label, national[], local[]}.  venue: {name, city} or null.
                winChance: null or {homePct, awayPct, unit:'pct', live, source, basis}.
     - clip     {id, kind, videoKind, playKind, title, duration, mp4, hls, vertical, poster, at, league, gameId,
                 teamIds[], playerIds[], clutch, gameWinner, swing, caption}
                kind: play, reel or talk (video only). hls is the upright 9:16 stream when one exists.
                caption: null or {period, periodLabel, clock, homeScore, awayScore, text}.

   RETURN SHAPES
     RV.today({date, league})
       {date, day (when), league, isToday, follows:{teams, players},
        myTeams:[{team, record:{text, wins, losses}, state, live (game row), next (game row),
                  last:{game, won, text, opponent, hasHighlights}}],
        leagues:[{league, label, gender, inSeason, note, counts:{live, final, upcoming, total},
                  games:[game row], featuredIds:[]}],
        topScorers:[{league, label, season, seasonFinal, rows:[leader row] (3)}],
        topRecruits:[{gender, genderLabel, cls, rows:[recruit row] (5)}]}
     RV.game(league, id)
       {league, id, header (game row), lineScore:{periods[], home[], away[], homeTotal, awayTotal},
        leaders:{basis, home:[{key, label, player, value, text}], away:[...]},
        box:{available, columns, home:{team, players:[{player, starter, played, reason, stats}], totals}, away},
        plays:[{id, period, periodLabel, clock, text, scoring, points, homeScore, awayScore, side, teamId,
                playerIds}],
        shots: null or {trusted, hoop:{x, y}, list:[{x, y, made, three, side, playerId, name, period, clock,
                distance, zone}]},
        teamStats:[{key, label, unit, home:{value, text}, away:{value, text}}],
        injuries:{home:[{player, status, detail, comment, date, returnDate, pointsPerGame}], away:[...]},
        highlights:[clip], winChance (as on the row, plus series[] for a chart when ESPN sends one),
        venue:{name, city, attendance}, tv, officials:[], odds:{text, spread, total, provider}}
     RV.team(league, id)
       {league, id, header:{team, rank, conference, standingText, streakText},
        record:{text, wins, losses, home, road, neutral, conference, last10, streak, splitSource},
        next (game row), last:{game, won, text, opponent, hasHighlights}, live (game row),
        schedule:[{game, isHome, neutral, opponent, result:{won, text}}],
        roster:[{player, height, weight, age, classYear, stats:{gp, pts, reb, ast}, injury}], rosterNote,
        leaders:[{key, label, player, value, text}], leadersPartial,
        teamStats:[stat] (points for, points against and margin, all per game), marginSource,
        injuries:[{player, status, detail, comment, date, returnDate, pointsPerGame}],
        standing:{group, position, of, gamesBehind, seed, zone, clinch, text}}
     RV.player(league, id)
       {league, id, header:{player, team, positionLabel, injury, status},
        bio:[{key, label, value}], seasonAverages:{season, stats:[stat]},
        lastGames:[log row] (5), gameLog:{columns, rows:[{gameId, when, seasonType, opponent, isHome, result,
        score, stats}]}, splits:{columns, rows:[{key, label, games, stats}]},
        career:{perGameColumns, totalsColumns, seasons:[{season, year, team, perGame, totals}],
                overall:{perGame, totals}},
        rating: null or {overall, scale, position, traits:[{key, label, percentile}], summary, early, season}}
     RV.leaders(league, {stat, rookies, limit})
       {league, label, season, seasonFinal, stat (stat def), stats:[stat def], rookies, rookiesAvailable,
        qualifier:{minGames, minMinutes, text},
        rows:[{rank, player, team, value, text, unit, games, line:{pts, reb, ast, ...}, rookie}]}
     RV.standings(league, {group})
       {league, label, season, mode, playoffLines[], selectedGroup, groupList:[{id, name, followed}],
        groups:[{id, name, abbr, rows:[{position, team, wins, losses, pct:{value, text}, gamesBehind, home,
        road, conference, last10, streak, pointsFor, pointsAgainst, margin, marginSource, seed, zone, clinch}]}],
        rankings: null or {poll, week, rows:[{rank, previous, trend, team, record, points, firstPlaceVotes}]}}
     RV.recruits({cls, gender})
       {gender, genderLabel, cls, classes[], source:{name, url},
        rows:[{rank, name, slug, position, positionRank, height, weight, hometown, school, tier, score,
               status, committed, committedTo:{name, team}, committedOn (when), topSchools[],
               services:[{name, rank, rating}], photo}]}
     RV.search(query)
       {query, text, gender ("Women", "Men" or null: the gender word found in the query), kind (pair, team,
        whichOne, player or none), best: null or unit, pair: null or [tile, tile] (best's two tiles when the school
        has two programmes: the followed one first, otherwise Women then Men), whichOne:[unit] (the words fit
        several schools or teams and none leads: let the person choose), teams:[unit] (other matches, under the
        best one), moreTeams (count not listed), players:[{player, team, league, leagueLabel, matched, line}]}
       unit: {school, college, matched (exact, start or words), teams:[tile], other (the twin's tile when a gender
              was named, else null)}
       tile: {team, record:{text, wins, losses}, rank, state, live, next (game row), last}. next and last come from
             the team's own schedule and are filled for `best` only; the other tiles carry team and record.
       Draw in this order: best (or whichOne), teams, players. An exact name always leads ("South Carolina" before
       South Carolina State).
     RV.unrivaled({club, player, game})
       {season, inSeason, preseason, note, hub:{nextNight (the first stop), nextNights:[{day, name, arena, city,
        games[]}] (one per arena and city on the next date, day by the schedule's own date), recent:[game row]},
        clubs:[{team, record, power, rank, players:[unrivaled player]}],
        games:[game row plus {night, kicker}], standings: null while preseason is true, else [{position, team, wins, losses, pct, gamesBehind,
        pointsFor, pointsAgainst, streak}], leaders:{basis, groups:[{key, label, rows:[{rank, player, team,
        value, text}]}]}, players:[unrivaled player], club (one club in full, when asked), player, game}
       unrivaled player: {id, name, photo, position, positionLabel, height, club, rating, espnId,
                          lastSeason:{label, stats:[stat]}, log:[...]}
     RV.stories()
       {subjects:[{key, kind (team or player), league, id, name, short, image, color, team, clips:[clip],
                   unseen, firstUnseen, newestAt (when)}]}   followed teams and players with video only,
                   in the order they are followed (teams first), so the row and the viewer agree.
     RV.gameReel(league, id)
       {league, gameId, game (game row or null), order ('game' or 'time'), reel (clip or null), clips:[clip]}

   FOLLOWS (read only; RV never writes them)
     localStorage keys, all under the app's 'hw:' prefix: 'hw:favs' ({league: [team ids]}), 'hw:v5:players'
     ([{lk, id, name, short, img, team, teamId, color}]), 'hw:v5:unrfav' ([club names]) and 'hw:v5:storyseen'
     ({subject key: [clip ids]}). RV.follows.all() returns {teams, players, clubs}.

   FIXTURES
     RV.useFixtures(true) makes every function answer from next/fixtures/ (loaded on demand). Dates in the
     fixtures move with the calendar so a "today" fixture is always today. See README.md. */
(function (root) {
'use strict';
const HW = root.HW;
if (!HW || !HW.LEAGUES || !HW.parseEvent) throw new Error('RV: load ../config.js and ../js/core.js before next/vm.js');
if (root.RV) return;
const { LEAGUES, ORDER } = HW;
const SELF = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || '';
const BASE = SELF.replace(/[^/]*$/, '');                 // the folder vm.js is served from
const CFG = { root: BASE.replace(/next\/$/, ''), timeZone: null, softMs: 7000 };   // root: the folder that holds data/
const FX = { on: false, ready: Promise.resolve(), files: ['index.js', 'data.js', 'today.js', 'game.js', 'team.js', 'player.js', 'search.js', 'standings.js'] };

/* ============================== normalising, in one place ============================== */
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const clone = v => (v == null ? v : JSON.parse(JSON.stringify(v)));
/* '' and undefined become null all the way down */
function clean(v) {
  if (v === undefined || v === '' || (typeof v === 'number' && !isFinite(v))) return null;
  if (Array.isArray(v)) return v.map(clean);
  if (isObj(v)) { const o = {}; for (const k of Object.keys(v)) o[k] = clean(v[k]); return o; }
  return v;
}
const round1 = x => (x == null || !isFinite(+x) ? null : Math.round(+x * 10) / 10);
const num = v => { if (v == null || v === '' || v === '--' || v === '-') return null; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : null; };
const str = v => (v == null || v === '' ? null : String(v));
const slug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const soft = (p, ms = CFG.softMs, fallback = null) => Promise.race([Promise.resolve(p).catch(() => fallback), new Promise(r => setTimeout(() => r(fallback), ms))]);

/* ---------- names ---------- */
const SUFFIX = /^(jr|sr|ii|iii|iv|v)\.?,?$/i;
const suffixText = s => { const k = s.replace(/[.,]/g, '').toLowerCase(); return k === 'jr' ? 'Jr.' : k === 'sr' ? 'Sr.' : k.toUpperCase(); };
function personName(full, parts) {
  full = String(full || '').replace(/\s+/g, ' ').trim(); if (!full) return null;
  const words = full.split(' '); let suffix = null;
  if (words.length > 2 && SUFFIX.test(words[words.length - 1])) { suffix = suffixText(words.pop()); words[words.length - 1] = words[words.length - 1].replace(/,$/, ''); }
  const clear = s => { const w = String(s || '').trim().split(' '); if (w.length > 1 && SUFFIX.test(w[w.length - 1])) w.pop(); return w.join(' ').replace(/,$/, ''); };
  let first = parts && parts.first ? String(parts.first).trim() : (words.length > 1 ? words[0] : null);
  let last = parts && parts.last ? clear(parts.last) : (words.length > 1 ? words.slice(1).join(' ') : words[0]);
  if (!last) { last = words[words.length - 1]; }
  const clearFull = words.join(' ') + (suffix ? ' ' + suffix : '');
  const short = (first ? first[0] + '. ' : '') + last + (suffix ? ' ' + suffix : '');
  const initials = ((first ? first[0] : '') + (last ? last[0] : '')).toUpperCase();
  return { full: clearFull, first: first || null, last, suffix, short, initials };
}

/* ---------- dates and times: the one formatter ---------- */
const tzOf = () => CFG.timeZone || HW.TZ || 'America/Chicago';
const fmts = {};
const F = (k, o) => { const z = tzOf(), key = z + k; return fmts[key] || (fmts[key] = new Intl.DateTimeFormat(k === 'ymd' ? 'en-CA' : 'en-US', Object.assign({ timeZone: z }, o))); };
const ymdIn = d => F('ymd', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
/* ESPN keeps its schedule on Eastern time and files a game whose time is not set at midnight Eastern. West of there
   that instant is the evening before, so the day of such a game is read in Eastern time. */
const etFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const ymdEastern = d => etFmt.format(d);
const addDays = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const dayDiff = (a, b) => Math.round((Date.UTC(...a.split('-').map((v, i) => (i === 1 ? +v - 1 : +v))) - Date.UTC(...b.split('-').map((v, i) => (i === 1 ? +v - 1 : +v)))) / 864e5);
function zoneLabel() {
  const part = style => { try { return (new Intl.DateTimeFormat('en-US', { timeZone: tzOf(), timeZoneName: style }).formatToParts(new Date()).find(p => p.type === 'timeZoneName') || {}).value || ''; } catch (e) { return ''; } };
  const v = part('shortGeneric') || part('short') || ''; return /^(GMT|UTC)?[+-]/.test(v) ? null : (v || null);
}
/* the basketball day runs to 4 AM on the device clock, as in the app (HW.todayCT) */
function realToday() { const now = new Date(); const h = +F('hour', { hour: 'numeric', hour12: false }).format(now) % 24; const d = ymdIn(now); return h < 4 ? addDays(d, -1) : d; }
const todayYmd = () => (FX.on && root.RVFIX ? root.RVFIX.anchorDay : realToday());
const nowMs = () => (FX.on && root.RVFIX ? root.RVFIX.nowMs : Date.now());
function dayParts(ymd, ref) {
  const noon = new Date(ymd + 'T12:00:00Z'); const u = { timeZone: 'UTC' };
  const weekday = noon.toLocaleDateString('en-US', Object.assign({ weekday: 'short' }, u));
  const date = noon.toLocaleDateString('en-US', Object.assign({ month: 'short', day: 'numeric' }, ymd.slice(0, 4) !== ref.slice(0, 4) ? { year: 'numeric' } : {}, u));
  const relative = ymd === ref ? 'Today' : ymd === addDays(ref, 1) ? 'Tomorrow' : ymd === addDays(ref, -1) ? 'Yesterday' : null;
  return { weekday, date, relative, day: relative || `${weekday}, ${date}` };
}
function when(iso, o) {
  if (iso == null || iso === '') return null;
  const d = new Date(iso); if (isNaN(d)) return null;
  const ref = (o && o.ref) || todayYmd(); const ymd = o && o.timeTbd ? ymdEastern(d) : ymdIn(d); const p = dayParts(ymd, ref);
  const time = o && o.timeTbd ? null : F('time', { hour: 'numeric', minute: '2-digit' }).format(d);
  return { iso: d.toISOString(), ymd, weekday: p.weekday, date: p.date, day: p.day, relative: p.relative, time, zone: time ? zoneLabel() : null, timeTbd: !time, text: time ? `${p.day}, ${time}` : p.day };
}
function whenDay(ymd, o) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(String(ymd))) return null; ymd = String(ymd).slice(0, 10);
  const p = dayParts(ymd, (o && o.ref) || todayYmd());
  return { iso: null, ymd, weekday: p.weekday, date: p.date, day: p.day, relative: p.relative, time: null, zone: null, timeTbd: true, text: p.day };
}
const isWhen = v => isObj(v) && 'ymd' in v && 'day' in v && 'timeTbd' in v;
function stamp(t, source) {
  const ms = t == null ? Date.now() : (typeof t === 'number' ? t : Date.parse(t)); const d = new Date(isFinite(ms) ? ms : Date.now());
  const age = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000)); const same = ymdIn(d) === ymdIn(new Date());
  const clock = F('time', { hour: 'numeric', minute: '2-digit' }).format(d);
  return { iso: d.toISOString(), text: 'Updated ' + (same ? clock : `${F('md', { month: 'short', day: 'numeric' }).format(d)}, ${clock}`), ageMinutes: age, source: source || null };
}

/* ---------- stats: one set of keys, one order, units on every one ---------- */
const STATS = {
  gp: ['GP', 'Games played', 'count'], gs: ['GS', 'Games started', 'count'],
  pts: ['PTS', 'Points', 'num'], reb: ['REB', 'Rebounds', 'num'], ast: ['AST', 'Assists', 'num'], stl: ['STL', 'Steals', 'num'], blk: ['BLK', 'Blocks', 'num'], to: ['TO', 'Turnovers', 'num'],
  min: ['MIN', 'Minutes', 'num'], fg: ['FG', 'Field goals', 'made-att'], fgPct: ['FG%', 'Field goal percentage', 'pct'], tp: ['3PT', 'Three-pointers', 'made-att'], tpPct: ['3P%', 'Three-point percentage', 'pct'],
  ft: ['FT', 'Free throws', 'made-att'], ftPct: ['FT%', 'Free throw percentage', 'pct'], tpm: ['3PM', 'Threes made', 'num'], oreb: ['OREB', 'Offensive rebounds', 'num'], dreb: ['DREB', 'Defensive rebounds', 'num'],
  pf: ['PF', 'Fouls', 'num'], pm: ['+/-', 'Plus/minus', 'plusminus']
};
const COL_ORDER = ['gp', 'gs', 'pts', 'reb', 'ast', 'stl', 'blk', 'to', 'min', 'fg', 'fgPct', 'tp', 'tpPct', 'tpm', 'ft', 'ftPct', 'oreb', 'dreb', 'pf', 'pm'];
const LABEL_KEY = { GP: 'gp', GS: 'gs', MIN: 'min', PTS: 'pts', REB: 'reb', AST: 'ast', STL: 'stl', BLK: 'blk', TO: 'to', FG: 'fg', 'FG%': 'fgPct', '3PT': 'tp', '3P%': 'tpPct', FT: 'ft', 'FT%': 'ftPct', OREB: 'oreb', OR: 'oreb', DREB: 'dreb', DR: 'dreb', PF: 'pf', '+/-': 'pm' };
const statDef = k => (STATS[k] ? { key: k, label: STATS[k][0], long: STATS[k][1], unit: STATS[k][2] } : { key: k, label: k, long: k, unit: 'num' });
const columnsFor = keys => COL_ORDER.filter(k => keys.includes(k)).map(statDef);
function cell(key, raw) {
  const unit = (STATS[key] || [])[2] || 'num';
  if (raw == null || raw === '' || raw === '--') return null;
  if (unit === 'made-att') { const m = /^\s*(\d+(?:\.\d+)?)\s*[-/]\s*(\d+(?:\.\d+)?)\s*$/.exec(String(raw)); return m ? `${m[1]}-${m[2]}` : null; }
  return num(raw);
}
function fmtStat(v, unit) {
  if (v == null || v === '') return null;
  if (unit !== 'made-att' && !isFinite(+v)) return null;   // never the text "NaN"
  if (unit === 'pct') return (Math.round(+v * 10) / 10).toFixed(1) + '%';
  if (unit === 'plusminus') return (+v > 0 ? '+' : '') + (Number.isInteger(+v) ? String(+v) : (+v).toFixed(1));
  if (unit === 'made-att') return String(v);
  if (unit === 'count') return String(Math.round(+v));
  return Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
}
const statObj = (key, raw) => { const d = statDef(key), value = cell(key, raw); return Object.assign(d, { value, text: fmtStat(value, d.unit) }); };
const cellsFrom = (labels, vals) => { const o = {}; (labels || []).forEach((l, i) => { const k = LABEL_KEY[l]; if (k && !(k in o)) o[k] = cell(k, (vals || [])[i]); }); return o; };
/* a season line from data/leaders.json (its own short keys) in RV keys */
function lineFromHub(s) {
  if (!s) return null; const ma = (m, a) => (m != null && a != null ? `${m}-${a}` : null);
  return { gp: num(s.gp), min: num(s.min), pts: num(s.pts), reb: num(s.reb), ast: num(s.ast), stl: num(s.stl), blk: num(s.blk), to: num(s.to), fg: ma(s.fgm, s.fga), fgPct: num(s.fg), tp: ma(s.tpm, s.tpa), tpPct: num(s.tp), tpm: num(s.tpm), ft: ma(s.ftm, s.fta), ftPct: num(s.ft), pf: num(s.pf) };
}

/* ---------- leagues and teams ---------- */
const LEAGUE_LABEL = { nba: 'NBA', wnba: 'WNBA', ncaam: "Men's College", ncaaw: "Women's College", unrivaled: 'Unrivaled' };
const genderOf = lk => (lk === 'ncaam' ? 'Men' : lk === 'ncaaw' ? 'Women' : null);
const BAD_COLOR = new Set(['#55606e', '#2a2d33']);   // the two "no colour" stand-ins the app's feeds and stores carry
function colorOrNull(c) { if (!c) return null; let s = String(c).trim().toLowerCase(); if (!s.startsWith('#')) s = '#' + s; return /^#[0-9a-f]{6}$/.test(s) && !BAD_COLOR.has(s) ? s : null; }
/* core.js fills a missing college logo with an address built from the abbreviation, which does not exist for
   college teams. That guess is dropped so a missing logo reads as null. */
function logoOrNull(L, logo, abbr) { if (!logo || typeof logo !== 'string' || /\/500\/\.png$/.test(logo)) return null; if (L && /^ncaa/.test(L.key) && abbr && logo === HW.logoUrl(L, abbr)) return null; return logo; }
/* ESPN files a team's art three ways and RV reads them in this order: the `logos` list (the entry marked "default" for
   a light page, the one marked "dark" for a dark page; the "scoreboard" cut is never taken), then the single `logo` and
   `logoDark` strings the scoreboard and the roster and schedule feeds send, then the address built from the team:
   .../teamlogos/ncaa/500/{numeric id}.png for college and .../teamlogos/{nba|wnba}/500/{abbreviation}.png for the pros. */
const relHas = (l, r) => Array.isArray(l.rel) && l.rel.includes(r);
function pickLogos(t) {
  const ls = (t && Array.isArray(t.logos) ? t.logos : []).filter(l => l && l.href), plain = ls.filter(l => !relHas(l, 'scoreboard'));
  const light = plain.find(l => relHas(l, 'default')) || plain.find(l => !relHas(l, 'dark') && !/\/guid\//.test(l.href)) || ls.find(l => !relHas(l, 'dark')) || null;
  const dark = plain.find(l => relHas(l, 'dark')) || null;
  return { light: (light && light.href) || (t && typeof t.logo === 'string' && t.logo) || null, dark: (dark && dark.href) || (t && typeof t.logoDark === 'string' && t.logoDark) || null };
}
const plainLogo = u => (typeof u === 'string' && u ? u.replace(/\/(500|500-dark)\/scoreboard\//, '/$1/') : null);
const darkOf = u => (typeof u === 'string' && /a\.espncdn\.com\/i\/teamlogos\/(nba|wnba|ncaa)\/500\/[^/]+\.png/.test(u) ? u.replace('/500/', '/500-dark/') : null);
const fromEspnTeam = t => { if (!t) return null; const lg = pickLogos(t); return { id: String(t.id), abbr: t.abbreviation, name: t.displayName || t.name, short: t.shortDisplayName || null, nick: t.name || null, loc: t.location, color: t.color, alt: t.alternateColor, logo: lg.light, logoDark: lg.dark }; };
/* every team model, whatever built it, carries the same keys. displayName is the one to print where a men's and a
   women's team can meet: "USC Women", "South Carolina Men"; for a pro team it is the full name. */
function teamDone(t) {
  if (!('logoDark' in t)) t.logoDark = null; if (!('nickname' in t)) t.nickname = null;
  if (!t.displayName) t.displayName = t.gender && t.short ? `${t.short} ${t.gender}` : (t.name || t.short || null);
  return t;
}
function teamModel(L, b, ctx) {
  if (!b || b.id == null || b.id === '') return null;
  const id = String(b.id); const ix = (ctx && ctx.idx && ctx.idx[L.key] && ctx.idx[L.key].byId[id]) || {};
  const abbr = b.abbr || ix.abbr || null, college = /^ncaa/.test(L.key);
  const name = b.name || ix.name || null, loc = b.loc || ix.loc || null;
  /* the roster and schedule feeds send no short name, only the nickname ("Trojans"): a college is known by its school */
  const short = b.short || ix.short || (college ? loc : (b.nick || ix.nick)) || name;
  const nickname = b.nick || ix.nick || (loc && name && name.startsWith(loc + ' ') ? name.slice(loc.length + 1) : null) || (college ? null : short);
  /* the logo the feed gave, else the address built from the team (logoGuessed), which can fail to load for a small school */
  const given = plainLogo(logoOrNull(L, b.logo, b.abbr) || logoOrNull(L, ix.logo, ix.abbr));
  const byId = college ? (/^\d+$/.test(id) ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png` : null) : (abbr && L.logo ? HW.logoUrl(L, abbr) : null);
  const logo = given || byId;
  return teamDone({ id, league: L.key, leagueLabel: LEAGUE_LABEL[L.key], gender: genderOf(L.key), name, short, displayName: null, nickname, abbr, location: loc,
    color: colorOrNull(b.color) || colorOrNull(ix.color), altColor: colorOrNull(b.alt) || colorOrNull(ix.alt), logo, logoDark: plainLogo(b.logoDark || ix.logoDark) || darkOf(logo), logoGuessed: !given && !!byId, followed: hasTeam(ctx, L.key, id) });
}
function teamByAbbr(L, abbr, ctx, nameHint) {
  const li = ctx && ctx.idx && ctx.idx[L.key], K = String(abbr || '').toUpperCase(); let ix = li && li.byAbbr[K];
  const same = (li && li.shared && li.shared[K]) || [];
  if (same.length > 1 && nameHint) { const want = slug(nameHint); ix = same.find(t => slug(t.name) === want || slug(t.name).endsWith('-' + want) || slug(t.short) === want) || ix; }
  if (ix) return teamModel(L, ix, ctx);
  if (!abbr && !nameHint) return null;
  return teamDone({ id: null, league: L.key, leagueLabel: LEAGUE_LABEL[L.key], gender: genderOf(L.key), name: nameHint || null, short: nameHint || null, abbr: abbr || null, location: null, color: null, altColor: null, logo: null, logoGuessed: false, followed: false });
}
/* A photo is the address ESPN sent (headshot.href). When it sent none: an NBA player gets the address ESPN files NBA
   headshots under, marked photoGuessed so the page can fall back if it does not load; a college or WNBA player gets
   null, because a newcomer there usually has no picture and a built address would be a broken image. */
const HEAD_PATH = { nba: 'nba', wnba: 'wnba', ncaam: 'mens-college-basketball', ncaaw: 'womens-college-basketball' };
const headshotUrl = (lk, id) => (HEAD_PATH[lk] && /^\d+$/.test(String(id)) ? `https://a.espncdn.com/i/headshots/${HEAD_PATH[lk]}/players/full/${id}.png` : null);
function photoOf(L, id, given) {
  const g = given && typeof given === 'object' ? given.href : given; if (g && typeof g === 'string') return { photo: g, photoGuessed: false };
  const guess = L.key === 'nba' && id != null ? headshotUrl('nba', id) : null; return { photo: guess, photoGuessed: !!guess };
}
function playerMini(L, a, ctx) {
  if (!a || (a.id == null && !a.displayName)) return null; const id = a.id != null ? String(a.id) : null;
  return Object.assign({ id, league: L.key, name: personName(a.displayName || a.fullName, { first: a.firstName, last: a.lastName }) }, photoOf(L, id, a.headshot),
    { position: (a.position && (a.position.abbreviation || a.position.displayName)) || null, jersey: str(a.jersey), followed: hasPlayer(ctx, L.key, id) });
}
const hubPlayer = (L, p, ctx) => Object.assign({ id: String(p.id), league: L.key, name: personName(p.n) }, photoOf(L, p.id, p.img), { position: p.pos || null, jersey: null, followed: hasPlayer(ctx, L.key, String(p.id)) });

/* ---------- follows: read only ---------- */
function readFollows() {
  if (FX.on && root.RVFIX) return clone(root.RVFIX.follows);
  const favs = HW.store.get('favs', null); const teams = [];
  ORDER.forEach(lk => ((favs && favs[lk]) || (favs ? [] : LEAGUES[lk].favs) || []).forEach(id => teams.push({ league: lk, id: String(id) })));
  const players = (HW.store.get('v5:players', []) || []).filter(p => p && p.id && LEAGUES[p.lk]).map(p => ({ league: p.lk, id: String(p.id), name: p.name || null, short: p.short || null, photo: p.img || null, teamAbbr: p.team || null, teamId: p.teamId ? String(p.teamId) : null, color: colorOrNull(p.color) }));
  const clubs = (HW.store.get('v5:unrfav', []) || []).map(String);
  return { teams, players, clubs };
}
const hasTeam = (ctx, lk, id) => !!(ctx && ctx.follows && ctx.follows.teams.some(t => t.league === lk && t.id === String(id)));
const hasPlayer = (ctx, lk, id) => !!(ctx && ctx.follows && id != null && ctx.follows.players.some(p => p.league === lk && p.id === String(id)));
const seenMap = () => (FX.on && root.RVFIX ? clone(root.RVFIX.seen || {}) : (HW.store.get('v5:storyseen', {}) || {}));

/* ---------- data files and the team index ---------- */
const fileMemo = {};
function dataFile(name) {
  if (FX.on && root.RVFIX) return Promise.resolve(root.RVFIX.data[name] || null);
  const slot = Math.floor(Date.now() / (30 * 60000)), k = name + ':' + slot;
  return fileMemo[k] || (fileMemo[k] = HW.jSoft(`${CFG.root}data/${name}?v=${slot}`, 30 * 60000).catch(() => null));
}
/* rating.js reads the league list through HW.hub. The app's own js/hub.js resolves data/ against the page, which is
   wrong for a page inside next/, so when it is not loaded RV stands in with the same four readers. */
if (!HW.hub) HW.hub = { file: dataFile, leaders: () => dataFile('leaders.json'), league: async L => { const d = await dataFile('leaders.json'); return (d && d.leagues && d.leagues[L.key || L]) || null; }, recruits: () => dataFile('recruits.json'), everyone: async () => [] };
const idxMemo = {};
function indexFrom(byId) { const byAbbr = {}, shared = {}; Object.values(byId).forEach(t => { const k = String(t.abbr || '').toUpperCase(); if (!k) return; (shared[k] = shared[k] || []).push(t); if (!byAbbr[k]) byAbbr[k] = t; }); return { byId, byAbbr, shared }; }
async function teamsIndex(L) {
  if (FX.on && root.RVFIX) return indexFrom((root.RVFIX.teams && root.RVFIX.teams[L.key]) || {});
  if (idxMemo[L.key]) return idxMemo[L.key];
  const run = (async () => {
    const byId = {}; const learned = HW.store.get(`v5:colors:${L.key}`, {}) || {};   // the app's own kept copies, read only
    const kept = HW.store.get(`v5:teams:${L.key}`, null);
    let list = kept && kept.idx && Object.keys(kept.idx).length ? kept.idx : null;
    if (!list) { const d = await HW.jSoft(`${HW.API(L)}/teams?limit=500`, 3600000); const ts = (d && d.sports && d.sports[0] && d.sports[0].leagues && d.sports[0].leagues[0] && d.sports[0].leagues[0].teams) || []; if (ts.length) { list = {}; ts.forEach(x => { const t = fromEspnTeam(x.team || x); list[t.id] = t; }); } }
    Object.values(list || {}).forEach(t => { const ln = learned[String(t.id)] || {}; byId[String(t.id)] = { id: String(t.id), abbr: t.abbr || ln.abbr, name: t.name || ln.name, short: t.short || ln.short, loc: t.loc, color: t.color || ln.color, alt: t.alt || ln.alt, logo: t.logo || ln.logo }; });
    Object.keys(learned).forEach(id => { if (!byId[id]) byId[id] = Object.assign({ id }, learned[id]); });
    return indexFrom(byId);
  })();
  idxMemo[L.key] = run; const v = await run; if (!Object.keys(v.byId).length) delete idxMemo[L.key]; return v;
}
async function baseCtx(lks, o) {
  const follows = readFollows(); const idx = {};
  await Promise.all((lks || []).filter(lk => LEAGUES[lk]).map(async lk => { idx[lk] = (await soft(teamsIndex(LEAGUES[lk]), (o && o.idxMs) || 5000)) || indexFrom({}); }));
  return { follows, idx, clipGames: new Set() };
}

/* ============================== shaping: raw data in, plain view model out ============================== */
const shape = {};
const perLabel = (L, n) => (L.periods === 2 ? (n === 1 ? '1H' : n === 2 ? '2H' : `OT${n - 2 > 1 ? n - 2 : ''}`) : (n <= 4 ? `Q${n}` : `OT${n - 4 > 1 ? n - 4 : ''}`));
const statusOf = g => (g.off ? g.off.toLowerCase() : g.state === 'in' ? 'live' : g.state === 'post' ? 'final' : 'pre');
/* `shown` is false for a game that has not been played (not started, postponed, cancelled): ESPN's scoreboard sends
   "0" for those, which is not a score. A side that is not decided yet (ESPN's team -1 / -2, or no team at all) is
   "TBD" with no id and no logo, never the text "undefined". */
function sideModel(L, s, other, final, ctx, shown) {
  const open = !!s.tbd || s.id == null || s.id === '' || s.id === 'undefined' || s.id === 'null' || +s.id < 0;
  const t = (!open && teamModel(L, s, ctx)) || teamDone({ id: null, league: L.key, leagueLabel: LEAGUE_LABEL[L.key], gender: null, name: s.name || 'TBD', short: s.short || s.name || 'TBD', abbr: (!open && s.abbr) || null, location: null, color: null, altColor: null, logo: null, logoGuessed: false, followed: false });
  const has = v => shown !== false && v != null && v !== '';
  return Object.assign(t, { score: has(s.score) ? +s.score : null, record: str(s.rec), rank: s.rank || null, winner: !!(final && (s.winner || (has(s.score) && has(other.score) && +s.score > +other.score))), tbd: open });
}
function chanceFrom(f) {
  if (!f || !isFinite(f.pHome)) return null; const h = Math.min(99, Math.max(1, Math.round(f.pHome * 100)));
  return { homePct: h, awayPct: 100 - h, unit: 'pct', live: !!f.live, source: 'rivl', basis: f.source === 'elo' ? 'ratings' : 'margin' };
}
shape.gameRow = function (L, g, ctx, fctx) {
  const status = statusOf(g); const final = status === 'final'; const start = when(g.date, { timeTbd: g.timeValid === false });
  const statusText = g.off ? g.off : status === 'live' ? (g.detail || 'Live') : final ? HW.finalWord(g) : (start && start.time ? start.time : 'Time TBD');
  let winChance = null;
  if (fctx && !g.tbd && (status === 'pre' || status === 'live')) { try { winChance = chanceFrom(HW.forecast(L, g, fctx)); } catch (e) { winChance = null; } }
  const shown = status === 'live' || final || ((status === 'delayed' || status === 'suspended') && (g.period || 0) > 0);
  const home = sideModel(L, g.home, g.away, final, ctx, shown), away = sideModel(L, g.away, g.home, final, ctx, shown);
  return { id: String(g.id), league: L.key, leagueLabel: LEAGUE_LABEL[L.key], status, statusText,
    clock: status === 'live' ? { period: g.period || null, periodLabel: g.period ? perLabel(L, g.period) : null, display: str(g.clock), text: g.detail || 'Live' } : null,
    start, home, away, neutral: !!g.neutral, conferenceGame: !!g.confGame, note: str(g.note),
    series: g.series ? { title: str(g.series.title), summary: str(g.series.summary), game: g.series.game || null, homeWins: g.series.hw, awayWins: g.series.aw, total: g.series.total || null, done: !!g.series.done } : null,
    tv: { label: str(g.tv && g.tv.label), national: (g.tv && g.tv.national) || [], local: (g.tv && g.tv.local) || [] },
    venue: g.venue ? { name: g.venue, city: str(g.city) } : null, winChance,
    followed: home.followed || away.followed, featured: home.followed || away.followed || !!(home.rank || away.rank),
    hasHighlights: ctx && ctx.clipGames ? ctx.clipGames.has(String(g.id)) : null };
};
/* which of a team's games is on, next and last. A game still marked "not started" long after its time (a feed that was
   never updated, a postponement that was never flagged) is not the next game. */
function pickGames(rows) {
  const now = nowMs(), ahead = x => x.status === 'pre' && (!x.start || !x.start.iso || Date.parse(x.start.iso) > now - (x.start.timeTbd ? 30 : 8) * 36e5);
  return { live: rows.find(x => x.status === 'live') || null, next: rows.find(ahead) || null, last: rows.filter(x => x.status === 'final' && x.home.score != null && x.away.score != null).slice(-1)[0] || null };
}
function resultFor(row, teamId) {
  const us = row.home.id === String(teamId) ? row.home : row.away, them = us === row.home ? row.away : row.home;
  if (row.status !== 'final' || us.score == null || them.score == null) return null;
  const won = us.score > them.score; return { won, text: `${won ? 'W' : 'L'} ${us.score}-${them.score}` };
}

/* ---------- clips (video only), after the app's own clip model in views.js ---------- */
const CDN = 'https://espnmedia-cdn.akamaized.net/espn/media/';
const VERT = 'https://cmp-espn.media.dssott.com/opp/hls/espn/9x16/';
const WSC = /\/espn\/media\/(?:16x9|common)\/(wsc\/\d{4}\/\d{4}\/([0-9a-f-]{36}))\//;
const PLAYKINDS = [['clutch', /buzzer|game[- ]winner|go-ahead|dagger|ties it/i], ['dunk', /dunk|slam|\bjam\b|flush|hammer|alley-oop|\blob\b/i], ['block', /block|swat|denies|stuff|reject/i], ['three', /3-point|three|triple|trey|from deep|downtown|behind the arc|\b3s?\b|the range/i], ['and1', /and-1|plus the (foul|contact)/i], ['steal', /steal/i], ['pass', /assist|pass|dime|finds|sets up/i]];
const titleKind = t => (PLAYKINDS.find(x => x[1].test(t || '')) || [''])[0];
const REEL = /(game|full) highlights\s*$/i, TALK = /interview|analysis|feature|press|sound|custom|show|bestof/i;
function clipFromFeed(c) {
  const file = c.u.split('/').pop(), vk = c.k || 'play', kind = vk === 'play' ? 'play' : vk === 'reel' ? 'reel' : 'talk';
  const t = titleKind(c.t); const pk = vk !== 'play' ? null : (t === 'clutch' ? 'clutch' : t === 'pass' && c.as ? 'pass' : t === 'dunk' && c.pk === 'layup' ? 'dunk' : c.pk === 'ft' ? (t || null) : c.pk || (t === 'pass' ? null : t || null));
  const hls = kind !== 'talk' && /^wsc\//.test(c.u) ? `${VERT}${c.u}/${file}/playlist.m3u8` : null;
  return { id: 'v' + c.id, kind, videoKind: vk, playKind: pk, title: c.t, duration: c.d || 20, mp4: `${CDN}16x9/${c.u}/${file}.mp4`, hls, vertical: !!hls, poster: c.th || `${CDN}common/${c.u}/${file}.jpg`,
    at: when(c.ts), league: c.lk, gameId: c.e ? String(c.e) : null, teamIds: (c.tm || []).map(String), playerIds: (c.a || []).map(String), clutch: !!c.cl, gameWinner: !!c.gw, swing: c.w == null ? null : c.w, caption: null };
}
function clipFromPost(p) {
  const kind = REEL.test(p.title) || (p.k === 'Final Game Highlight' && (p.dur || 0) > 45) ? 'reel' : TALK.test(p.k || '') ? 'talk' : 'play';
  const m = WSC.exec(p.url || ''); const hls = m && kind !== 'talk' ? `${VERT}${m[1]}/${m[2]}/playlist.m3u8` : null;
  return { id: 'v' + p.id, kind, videoKind: kind, playKind: null, title: p.title, duration: p.dur || 30, mp4: p.url, hls, vertical: !!hls, poster: p.thumb || null, at: when(p.ts), league: p.lk, gameId: null,
    teamIds: (p.teams || []).map(String), playerIds: (p.aths || []).map(String), clutch: false, gameWinner: false, swing: null, caption: null };
}
function clipFromSummary(v, lk, gameId) {
  const s = ((v || {}).links || {}).source || {}; const url = (s.mp4 && s.mp4.href) || (s.HD && s.HD.href) || s.href || (s.full && s.full.href) || '';
  if (!url || !v.headline || v.premium) return null;
  const title = String(v.headline), dur = +v.duration || 30, type = String((v.tracking || {}).coverageType || '');
  const kind = REEL.test(title) || (type === 'Final Game Highlight' && dur > 45) ? 'reel' : TALK.test(type) ? 'talk' : 'play';
  const h = s.HLS && s.HLS['9x16'] && s.HLS['9x16'].href; const m = WSC.exec(url); const hls = kind === 'talk' ? null : (h ? String(h) : m ? `${VERT}${m[1]}/${m[2]}/playlist.m3u8` : null);
  return { id: 'v' + v.id, kind, videoKind: kind, playKind: kind === 'play' ? (titleKind(title) || null) : null, title, duration: dur, mp4: url, hls, vertical: !!hls, poster: str(v.thumbnail), at: when(v.originalPublishDate || v.lastModified),
    league: lk, gameId: String(gameId), teamIds: [], playerIds: [], clutch: false, gameWinner: false, swing: null, caption: null };
}
/* every clip the data files hold: {all, byGame, games} */
function clipIndex(feed, old) {
  const all = [], seen = new Set(), byGame = {};
  [feed, old].forEach(d => { if (!d) return; [...(d.items || []), ...(d.best || []), ...(d.more || [])].forEach(c => { if (!c || !c.u || seen.has(c.id)) return; seen.add(c.id); const k = clipFromFeed(c); all.push(k); if (k.gameId) (byGame[k.gameId] = byGame[k.gameId] || []).push(k); }); });
  return { all, byGame, games: new Set(Object.keys(byGame)) };
}
const playMapOf = stories => (stories && stories.cm) || {};
function captionFor(clip, cm, plays, L, pix) {
  const m = cm[String(clip.id).replace(/^v/, '')]; if (!m || !m.p || m.t !== 'OnePlay' || !plays) return null;
  const i = pix.get(String(m.p)); if (i == null) return null; const q = plays[i]; if (q.homeScore == null || q.awayScore == null) return null;
  const n = +(q.period || {}).number || 0, clock = str((q.clock || {}).displayValue);
  return { seq: i, period: n || null, periodLabel: n ? perLabel(L, n) : null, clock, homeScore: +q.homeScore, awayScore: +q.awayScore, text: `${n ? perLabel(L, n) : ''}${clock ? ' ' + clock : ''}`.trim() || null };
}
shape.gameReel = function (L, id, x) {
  const ctx = x.ctx; const out = new Map();
  ((x.clips && x.clips.byGame[String(id)]) || []).forEach(c => out.set(c.id, clone(c)));
  ((x.summary && x.summary.videos) || []).forEach(v => { const c = clipFromSummary(v, L.key, id); if (c && !out.has(c.id)) out.set(c.id, c); });
  const plays = (x.summary && x.summary.plays) || null; const pix = new Map(); (plays || []).forEach((q, i) => pix.set(String(q.id), i));
  const cm = playMapOf(x.stories); let captioned = 0;
  const list = [...out.values()].map(c => { const cap = c.kind === 'play' ? captionFor(c, cm, plays, L, pix) : null; if (cap) captioned++; return Object.assign(c, { caption: cap ? { period: cap.period, periodLabel: cap.periodLabel, clock: cap.clock, homeScore: cap.homeScore, awayScore: cap.awayScore, text: cap.text } : null, _seq: cap ? cap.seq : null }); });
  const reels = list.filter(c => c.kind === 'reel').sort((a, b) => Date.parse(a.at.iso) - Date.parse(b.at.iso));
  const plays2 = list.filter(c => c.kind === 'play').sort((a, b) => (a._seq != null && b._seq != null ? a._seq - b._seq : 0) || Date.parse(a.at.iso) - Date.parse(b.at.iso));
  const rest = list.filter(c => c.kind === 'talk').sort((a, b) => Date.parse(a.at.iso) - Date.parse(b.at.iso));
  const clips = [...plays2, ...rest]; [...reels, ...clips].forEach(c => { delete c._seq; });
  return { league: L.key, gameId: String(id), game: x.row || null, order: captioned && captioned === plays2.length ? 'game' : 'time', reel: reels.slice(-1)[0] || null, clips, empty: !clips.length && !reels.length, error: null, updatedAt: stamp(x.updated, 'data/feed.json') };
};

/* ---------- game ---------- */
const HOOP = { x: 25, y: 5.25 };
function shotsFrom(plays, g, L) {
  const out = [];
  (plays || []).forEach(p => {
    const txt = String(p.text || ''), c = p.coordinate;
    if (!p.shootingPlay || !c || !isFinite(+c.x) || !isFinite(+c.y)) return;
    if (/free throw/i.test(txt) || (p.type && /free throw/i.test(p.type.text || ''))) return;
    let x = +c.x, y = +c.y; if (y > 47) { x = 50 - x; y = 94 - y; }
    const tid = p.team && String(p.team.id); const who = /^(.+?)\s+(makes|misses)\b/i.exec(txt); const dm = /(\d+)-foot/i.exec(txt);
    const three = +p.scoreValue === 3 || /three point/i.test(txt), dist = Math.hypot(x - HOOP.x, y - HOOP.y);
    out.push({ x, y, made: !!p.scoringPlay || /\bmakes\b/i.test(txt), three, side: tid === g.home.id ? 'home' : tid === g.away.id ? 'away' : null, playerId: (p.participants && p.participants[0] && p.participants[0].athlete && String(p.participants[0].athlete.id)) || null,
      name: who ? who[1] : null, period: (p.period && p.period.number) || null, clock: (p.clock && p.clock.displayValue) || null, distance: round1(dist), said: dm ? +dm[1] : null, zone: three ? 'three' : dist <= 4 ? 'rim' : (Math.abs(x - 25) <= 8 && y <= 19) ? 'paint' : 'mid' });
  });
  if (!out.length) return null;
  const known = out.filter(s => s.said != null); let trusted = true;
  if (known.length >= 3) { const errs = known.map(s => Math.abs(s.distance - s.said)).sort((a, b) => a - b); trusted = errs[Math.floor(errs.length / 2)] <= 4; }
  out.forEach(s => { delete s.said; });
  return { trusted, hoop: HOOP, list: out };
}
const TEAM_STAT_ORDER = ['fieldGoalsMade-fieldGoalsAttempted', 'fieldGoalPct', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'threePointFieldGoalPct', 'freeThrowsMade-freeThrowsAttempted', 'freeThrowPct', 'totalRebounds', 'offensiveRebounds', 'defensiveRebounds', 'assists', 'steals', 'blocks', 'turnovers', 'turnoverPoints', 'fastBreakPoints', 'pointsInPaint', 'fouls', 'largestLead'];
const TEAM_STAT_LABEL = { 'fieldGoalsMade-fieldGoalsAttempted': 'Field goals', fieldGoalPct: 'Field goal %', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted': 'Three-pointers', threePointFieldGoalPct: 'Three-point %', 'freeThrowsMade-freeThrowsAttempted': 'Free throws', freeThrowPct: 'Free throw %', totalRebounds: 'Rebounds', offensiveRebounds: 'Offensive rebounds', defensiveRebounds: 'Defensive rebounds', assists: 'Assists', steals: 'Steals', blocks: 'Blocks', turnovers: 'Turnovers', turnoverPoints: 'Points off turnovers', fastBreakPoints: 'Fast break points', pointsInPaint: 'Points in the paint', fouls: 'Fouls', largestLead: 'Largest lead' };
function teamStatRows(d, g) {
  const sides = (d.boxscore && d.boxscore.teams) || []; const of = s => { const t = sides.find(x => x.team && String(x.team.id) === s.id); const m = {}; ((t && t.statistics) || []).forEach(x => { m[x.name] = x; }); return m; };
  const H = of(g.home), A = of(g.away);
  return TEAM_STAT_ORDER.filter(k => H[k] || A[k]).map(k => {
    const unit = /Pct$/.test(k) ? 'pct' : /-/.test(k) ? 'made-att' : 'num';
    const v = x => { if (!x) return { value: null, text: null }; const raw = x.displayValue; const value = unit === 'made-att' ? (/^\d+-\d+$/.test(String(raw)) ? String(raw) : null) : num(raw); return { value, text: fmtStat(value, unit) }; };
    return { key: k.replace(/Made-.*$/, '').replace(/^totalRebounds$/, 'rebounds'), label: TEAM_STAT_LABEL[k], unit, home: v(H[k]), away: v(A[k]) };
  });
}
const LEAD_KEY = { points: 'pts', rebounds: 'reb', assists: 'ast' };
function injuryRow(L, x, ctx, ppg) {
  const a = x.athlete || {}; const det = x.details || {};
  return { player: playerMini(L, a, ctx), status: str(x.status) || str(x.type && x.type.description), detail: [det.side && det.side !== 'Not Specified' ? det.side : '', det.type || ''].filter(Boolean).join(' ') || null, comment: str(x.shortComment),
    date: when(x.date), returnDate: whenDay(det.returnDate), pointsPerGame: a.id != null && ppg && ppg[String(a.id)] != null ? ppg[String(a.id)] : null };
}
const ppgMap = (hub, lk) => { const m = {}; (((hub && hub.leagues && hub.leagues[lk]) || {}).players || []).forEach(p => { if (p.s && p.s.pts != null) m[String(p.id)] = p.s.pts; }); return m; };
shape.game = function (L, id, d, x) {
  const ctx = x.ctx; const hc = d && d.header && d.header.competitions && d.header.competitions[0];
  if (!hc) return emptyOf('game', { league: L.key, id: String(id) }, 'feed', 'The game feed did not answer.');
  const ev = { id, competitions: [Object.assign({}, hc, { venue: d.gameInfo && d.gameInfo.venue, status: hc.status, broadcasts: hc.broadcasts, geoBroadcasts: hc.geoBroadcasts })], date: hc.date, status: hc.status, season: d.header.season, pickcenter: d.pickcenter };
  const g = HW.parseEvent(ev, L); if (!g.date || isNaN(new Date(g.date))) g.date = new Date(nowMs()).toISOString();
  /* a stuck status clock: the latest play carries the real one (same rule as the app's game page) */
  if (g.state === 'in' && !/HALFTIME|END_PERIOD/.test(g.status || '')) {
    const lp = (d.plays || []).slice(-1)[0], pp = lp && lp.period && lp.period.number, pc = lp && lp.clock && lp.clock.displayValue;
    if (pp && pc && pp >= (g.period || 0) && !/^0{1,2}(?::00)?(?:\.0)?$/.test(pc)) { const ord = n => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`), reg = L.periods === 2 ? 2 : 4; g.detail = HW.prettyDetail(pp > reg ? `${pc} - ${pp - reg > 1 ? pp - reg : ''}OT` : `${pc} - ${ord(pp)}`, L, g.status); g.period = pp; g.clock = pc; }
  }
  const header = shape.gameRow(L, g, ctx, null);
  const lines = s => (s.lines || []).map(num); const hl = lines(g.home), al = lines(g.away);
  const lineScore = hl.length && hl.length === al.length ? { periods: hl.map((_, i) => perLabel(L, i + 1)), home: hl, away: al, homeTotal: header.home.score, awayTotal: header.away.score } : null;
  const leadOf = s => { const t = (d.leaders || []).find(q => q.team && String(q.team.id) === s.id); return ((t && t.leaders) || []).filter(c => LEAD_KEY[c.name] && c.leaders && c.leaders[0]).map(c => { const k = LEAD_KEY[c.name], top = c.leaders[0], v = num(top.value != null ? top.value : top.displayValue); return { key: k, label: STATS[k][1], player: playerMini(L, top.athlete, ctx), value: v, text: fmtStat(v, 'num') }; }); };
  const bx = (d.boxscore && d.boxscore.players) || []; let keys = [];
  const boxOf = (s, team) => {
    const b = bx.find(q => q.team && String(q.team.id) === s.id), st = b && b.statistics && b.statistics[0]; if (!st) return { team, players: [], totals: null };
    const labels = st.labels || st.names || []; labels.forEach(l => { const k = LABEL_KEY[l]; if (k && !keys.includes(k)) keys.push(k); });
    const players = (st.athletes || []).map(a => { const played = !a.didNotPlay && !!(a.stats && a.stats.length); return { player: playerMini(L, a.athlete, ctx), starter: !!a.starter, played, reason: played ? null : str(a.reason), ejected: !!a.ejected, stats: played ? cellsFrom(labels, a.stats) : null }; });
    return { team, players, totals: st.totals && st.totals.length ? cellsFrom(labels, st.totals) : null };
  };
  const bh = boxOf(g.home, header.home), ba = boxOf(g.away, header.away);
  const box = { available: bh.players.length + ba.players.length > 0, columns: columnsFor(keys), home: bh, away: ba };
  const plays = g.state === 'pre' ? [] : (d.plays || []).map(p => { const tid = p.team && String(p.team.id), n = (p.period && p.period.number) || null; return { id: String(p.id), period: n, periodLabel: n ? perLabel(L, n) : null, clock: str(p.clock && p.clock.displayValue), text: str(p.text), scoring: !!p.scoringPlay, points: p.scoringPlay ? (+p.scoreValue || null) : null, homeScore: p.homeScore == null ? null : +p.homeScore, awayScore: p.awayScore == null ? null : +p.awayScore, side: tid === g.home.id ? 'home' : tid === g.away.id ? 'away' : null, teamId: tid || null, playerIds: (p.participants || []).map(q => q.athlete && String(q.athlete.id)).filter(Boolean) }; });
  const ppg = ppgMap(x.hub, L.key); const injOf = s => { const t = (d.injuries || []).find(q => q.team && String(q.team.id) === s.id); return ((t && t.injuries) || []).map(i => injuryRow(L, i, ctx, ppg)); };
  const reel = shape.gameReel(L, id, { ctx, clips: x.clips, summary: d, stories: x.stories, updated: x.clipsUpdated });
  let winChance = null; const wp = (d.winprobability || []).filter(q => q.homeWinPercentage != null);
  if (g.state !== 'pre' && wp.length) { const h = Math.round(wp[wp.length - 1].homeWinPercentage * 100); const step = Math.max(1, Math.floor(wp.length / 60)); winChance = { homePct: h, awayPct: 100 - h, unit: 'pct', live: g.state === 'in', source: 'espn', basis: 'play by play', series: wp.filter((_, i) => i % step === 0 || i === wp.length - 1).map(q => Math.round(q.homeWinPercentage * 1000) / 10) }; }
  if (!winChance && g.state !== 'post' && x.fctx && !g.tbd) { try { winChance = chanceFrom(HW.forecast(L, g, x.fctx)); if (winChance) winChance.series = null; } catch (e) { winChance = null; } }
  if (!winChance && d.predictor && d.predictor.homeTeam && num(d.predictor.homeTeam.gameProjection) != null) { const h = Math.round(num(d.predictor.homeTeam.gameProjection)); winChance = { homePct: h, awayPct: 100 - h, unit: 'pct', live: false, source: 'espn', basis: 'predictor', series: null }; }
  header.winChance = winChance ? { homePct: winChance.homePct, awayPct: winChance.awayPct, unit: 'pct', live: winChance.live, source: winChance.source, basis: winChance.basis } : null;
  header.hasHighlights = !reel.empty;
  const gi = d.gameInfo || {};
  return { league: L.key, id: String(id), header, lineScore, leaders: { basis: g.state === 'pre' ? 'season' : 'game', home: leadOf(g.home), away: leadOf(g.away) }, box, plays,
    shots: g.state === 'pre' ? null : shotsFrom(d.plays, g, L), teamStats: teamStatRows(d, g), injuries: { home: injOf(g.home), away: injOf(g.away) },
    highlights: [...(reel.reel ? [reel.reel] : []), ...reel.clips], winChance,
    venue: header.venue ? { name: header.venue.name, city: header.venue.city, attendance: num(gi.attendance) } : null, tv: header.tv,
    officials: (gi.officials || []).map(o => str(o.displayName || o.fullName)).filter(Boolean),
    odds: g.odds ? { text: str(g.odds.details), spread: g.odds.spread, total: g.odds.total, provider: str(g.odds.provider) } : null,
    empty: false, error: null, updatedAt: stamp(x.fetchedAt, 'ESPN game summary') };
};

/* ---------- team ---------- */
/* Margin per game. ESPN's college standings send "differential" as the season total; the NBA's is already per game.
   Points for and against per game are the same in both, so their gap is used whenever they are there. When they are
   not, a differential too large to be a per-game figure is divided by games played. */
function perGameMargin(r, L) {
  if (!r) return { value: null, source: null };
  if (r.ppg != null && r.opp != null) return { value: round1(r.ppg - r.opp), source: 'points for and against' };
  if (r.diff == null) return { value: null, source: null };
  if (r.diffPerGame) return { value: round1(r.diff), source: r.diffPerGame === true ? 'differential' : r.diffPerGame };
  const gp = (r.w || 0) + (r.l || 0);
  /* college rows carry the season total (the engine reads pointDifferential; config has no diffIsTotal for them). Once
     the engine divides for itself (L.diffIsTotal) the figure is already per game. Without a league, the old size test. */
  const total = L ? (L.standingsMode === 'conferences' && !L.diffIsTotal) : (gp > 1 && Math.abs(r.diff) > 40);
  if (total && gp > 0) return { value: round1(r.diff / gp), source: 'season total divided by games' };
  return { value: round1(r.diff), source: 'differential' };
}
const streakOf = s => { const m = /^([WL])(\d+)$/.exec(String(s || '')); return m ? { type: m[1], count: +m[2], text: m[1] + m[2] } : null; };
const CLINCH = { x: 'Clinched playoff spot', y: 'Clinched division', z: 'Clinched conference', e: 'Eliminated', pb: 'Clinched play-in', '*': 'Clinched best record' };
function zoneFor(L, pos) { const pl = L.playoffLine || []; if (!pl.length || L.standingsMode === 'conferences') return null; if (pos <= pl[0]) return 'playoff'; if (pl[1] && pos <= pl[1]) return 'play-in'; return 'out'; }
const ordinal = n => { n = +n; if (!n) return null; const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
function standingRow(L, r, ctx) {
  const m = perGameMargin(r, L);
  return { position: r.pos, team: teamModel(L, r, ctx), wins: r.w, losses: r.l, pct: { value: r.w + r.l ? Math.round(r.w / (r.w + r.l) * 1000) / 1000 : null, text: r.w + r.l ? (r.w / (r.w + r.l)).toFixed(3).replace(/^0/, '') : null },
    gamesBehind: str(r.gb) === '-' ? '0' : str(r.gb), home: str(r.home), road: str(r.road), conference: str(r.conf), last10: str(r.l10), streak: streakOf(r.strk), pointsFor: round1(r.ppg), pointsAgainst: round1(r.opp),
    margin: m.value, marginSource: m.source, seed: r.seed || null, zone: zoneFor(L, r.pos), clinch: r.clinch ? { code: r.clinch, label: CLINCH[String(r.clinch).toLowerCase()] || null } : null };
}
shape.standings = function (L, st, rk, opts, ctx) {
  if (!st || !st.groups || !st.groups.length) return emptyOf('standings', { league: L.key, label: LEAGUE_LABEL[L.key] }, st ? null : 'feed', st ? null : 'The standings feed did not answer.');
  const groups = st.groups.map(g => ({ id: slug(g.name), name: g.name, abbr: str(g.abbr), rows: g.rows.map(r => standingRow(L, r, ctx)) }));
  const want = opts && opts.group ? slug(opts.group) : null; const shown = want ? groups.filter(g => g.id === want || slug(g.abbr) === want) : groups;
  return { league: L.key, label: LEAGUE_LABEL[L.key], season: str(st.season), mode: L.standingsMode, playoffLines: L.playoffLine || [], selectedGroup: want && shown.length ? shown[0].id : null,
    groupList: groups.map(g => ({ id: g.id, name: g.name, followed: g.rows.some(r => r.team && r.team.followed) })), groups: shown,
    rankings: rk && rk.ranks && rk.ranks.length ? { poll: str(rk.name), week: str(rk.week), rows: rk.ranks.map(r => ({ rank: r.rank, previous: r.prev || null, trend: str(r.trend) === '-' ? null : str(r.trend), team: teamModel(L, r.team, ctx), record: str(r.rec), points: r.pts == null ? null : r.pts, firstPlaceVotes: r.first || null })) } : null,
    empty: !shown.length, error: null, updatedAt: stamp(null, 'ESPN standings') };
};
function hubTeamPlayers(hub, L, abbr) { return (((hub && hub.leagues && hub.leagues[L.key]) || {}).players || []).filter(p => abbr && String(p.team || '').toUpperCase() === String(abbr).toUpperCase()); }
function lastBlock(row, teamId) { const res = resultFor(row, teamId); if (!res) return null; const opp = row.home.id === String(teamId) ? row.away : row.home; return { game: row, won: res.won, text: res.text, opponent: opp, hasHighlights: row.hasHighlights === true }; }
shape.team = function (L, id, raw, ctx) {
  id = String(id); const roster = raw.roster, sched = raw.sched, st = raw.standings; const t0 = (roster && roster.team) || (sched && sched.team);
  const r = st && st.byId && st.byId[id];
  if (!t0 && !r) return emptyOf('team', { league: L.key, id }, 'feed', 'The team feed did not answer.');
  const team = teamModel(L, Object.assign({}, fromEspnTeam(Object.assign({ id }, t0 || {})), r ? { name: (t0 && t0.displayName) || r.name, short: (t0 && t0.shortDisplayName) || r.short, abbr: (t0 && t0.abbreviation) || r.abbr, logo: (t0 && (t0.logo || (t0.logos && t0.logos[0] && t0.logos[0].href))) || r.logo } : {}), ctx);
  let evs = ((sched && sched.events) || []).map(e => { try { return HW.parseEvent(e, L); } catch (err) { return null; } }).filter(Boolean);
  const board = raw.todayBoard || []; evs = evs.map(g => board.find(b => b.id === g.id) || g);   // today's entry carries the live score, records and TV
  const rows = evs.map(g => shape.gameRow(L, g, ctx, null));
  const schedule = rows.map(row => { const isHome = row.home.id === id; return { game: row, isHome, neutral: row.neutral, opponent: isHome ? row.away : row.home, result: resultFor(row, id) }; });
  /* home, road and neutral worked from the schedule's own results, so the three always add up to the games listed */
  const tally = { home: [0, 0], road: [0, 0], neutral: [0, 0], all: [0, 0] }; const order = [];
  schedule.forEach(s => { if (!s.result) return; const k = s.neutral ? 'neutral' : s.isHome ? 'home' : 'road'; const i = s.result.won ? 0 : 1; tally[k][i]++; tally.all[i]++; order.push(s.result.won ? 'W' : 'L'); });
  const wl = a => (a[0] + a[1] ? `${a[0]}-${a[1]}` : '0-0'); const played = tally.all[0] + tally.all[1];
  /* no standings row: the schedule feed's own record line, before a count of the games it happens to list */
  const rs = r ? null : /^(\d+)-(\d+)/.exec(String((sched && sched.team && sched.team.recordSummary) || (t0 && t0.recordSummary) || ''));
  const wins = r ? r.w : rs ? +rs[1] : played ? tally.all[0] : null, losses = r ? r.l : rs ? +rs[2] : played ? tally.all[1] : null;
  const recText = wins != null ? `${wins}-${losses}` : str(t0 && t0.recordSummary);
  let streak = r ? streakOf(r.strk) : null; if (!streak && order.length) { const rev = order.slice().reverse(); let n = 0; while (n < rev.length && rev[n] === rev[0]) n++; streak = { type: rev[0], count: n, text: rev[0] + n }; }
  const l10 = order.slice(-10); const last10 = (r && str(r.l10)) || (l10.length ? `${l10.filter(v => v === 'W').length}-${l10.filter(v => v === 'L').length}` : null);
  /* the schedule's count is used when it covers every game in the record. When it does not (a schedule cut short),
     home and road come from the standings and neutral is what is left over, when that works out to a real record. */
  const whole = played > 0 && (!r || played === r.w + r.l); const pr = v => { const m = /^(\d+)-(\d+)$/.exec(String(v || '')); return m ? [+m[1], +m[2]] : null; };
  let home = null, road = null, neutral = null, splitSource = null;
  if (whole) { home = wl(tally.home); road = wl(tally.road); neutral = wl(tally.neutral); splitSource = 'schedule'; }
  else if (r) { home = str(r.home); road = str(r.road); const h = pr(home), a = pr(road);
    if (h && a && h[0] + h[1] + a[0] + a[1] === 0 && r.w + r.l > 0) { home = null; road = null; }   // the feed gave no split: say nothing rather than "0-0, 0-0, all neutral"
    else if (h && a && r.w - h[0] - a[0] >= 0 && r.l - h[1] - a[1] >= 0) neutral = `${r.w - h[0] - a[0]}-${r.l - h[1] - a[1]}`;
    splitSource = home || road ? 'standings' : null; }
  const record = { text: recText, wins, losses, home, road, neutral, conference: (r && str(r.conf)) || null, last10, streak, splitSource };
  const pk = pickGames(rows), liveRow = pk.live, nextRow = pk.next, lastRow = pk.last;
  const hubPs = hubTeamPlayers(raw.hub, L, team.abbr); const hubById = {}; hubPs.forEach(p => { hubById[String(p.id)] = p; });
  const ppg = ppgMap(raw.hub, L.key); const injList = (raw.injuries && raw.injuries.byTeam && raw.injuries.byTeam[id] && raw.injuries.byTeam[id].list) || [];
  const injuries = injList.map(i => injuryRow(L, i, ctx, ppg)); const injBy = {}; injuries.forEach(i => { if (i.player && i.player.id) injBy[i.player.id] = { status: i.status, detail: i.detail }; });
  const flat = []; ((roster && roster.athletes) || []).forEach(a => { if (a && Array.isArray(a.items)) flat.push(...a.items); else if (a) flat.push(a); });
  const rosterRows = flat.map(a => { const h = hubById[String(a.id)], s = h && h.s, p = playerMini(L, !a.headshot && h && h.img ? Object.assign({}, a, { headshot: { href: h.img } }) : a, ctx);
    return { player: p, height: str(a.displayHeight), weight: str(a.displayWeight), age: a.age || null, classYear: /^ncaa/.test(L.key) ? str(a.experience && (a.experience.displayValue || a.experience.abbreviation)) : null,
      stats: s ? { gp: num(s.gp), pts: num(s.pts), reb: num(s.reb), ast: num(s.ast) } : null, injury: injBy[String(a.id)] || null }; });
  const leaders = ['pts', 'reb', 'ast'].map(k => { const top = hubPs.filter(p => p.s && p.s[k] != null).sort((a, b) => b.s[k] - a.s[k])[0]; return top ? { key: k, label: STATS[k][1], player: hubPlayer(L, top, ctx), value: top.s[k], text: fmtStat(top.s[k], 'num') } : null; }).filter(Boolean);
  const m = perGameMargin(r, L); const per = (key, label, v, unit) => ({ key, label, long: label, value: v, text: fmtStat(v, unit), unit });
  const teamStats = r ? [per('pointsFor', 'Points per game', round1(r.ppg), 'num'), per('pointsAgainst', 'Points allowed per game', round1(r.opp), 'num'), per('margin', 'Margin per game', m.value, 'plusminus')].filter(s => s.value != null) : [];
  const rk = raw.rankings && raw.rankings.ranks && raw.rankings.ranks.find(q => q.team.id === id); const grp = r && st.groups.find(g => g.name === r.group);
  const college = L.standingsMode === 'conferences';
  const standing = r ? { group: str(r.group), position: r.pos, of: grp ? grp.rows.length : null, gamesBehind: str(r.gb) === '-' ? '0' : str(r.gb), seed: r.seed || null, zone: zoneFor(L, r.pos), clinch: r.clinch ? { code: r.clinch, label: CLINCH[String(r.clinch).toLowerCase()] || null } : null, text: `${ordinal(r.pos)} in the ${r.group}` } : null;
  return { league: L.key, id, header: { team, rank: rk ? rk.rank : null, conference: college && r ? str(r.group) : null, standingText: standing ? standing.text : str(t0 && t0.standingSummary), streakText: streak ? `${streak.type === 'W' ? 'Won' : 'Lost'} ${streak.count} straight` : null },
    record, next: nextRow, last: lastRow ? lastBlock(lastRow, id) : null, live: liveRow, schedule, roster: rosterRows, rosterNote: str(raw.rosterNote), leaders, leadersPartial: college, teamStats, marginSource: m.source,
    injuries, standing, empty: false, error: null, updatedAt: stamp(raw.fetchedAt, 'ESPN team feeds') };
};

/* ---------- player ---------- */
const SPLIT_KEYS = ['pts', 'reb', 'ast', 'stl', 'blk', 'to', 'min'];
function averageRows(rows) {
  const n = rows.length; if (!n) return null; const out = {};
  SPLIT_KEYS.forEach(k => { const vs = rows.map(r => r.stats[k]).filter(v => v != null); out[k] = vs.length ? round1(vs.reduce((a, b) => a + b, 0) / vs.length) : null; });
  [['fg', 'fgPct'], ['tp', 'tpPct'], ['ft', 'ftPct']].forEach(([k, pk]) => { let m = 0, a = 0; rows.forEach(r => { const x = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(String(r.stats[k] || '')); if (x) { m += +x[1]; a += +x[2]; } }); out[k] = a ? `${round1(m / n)}-${round1(a / n)}` : null; out[pk] = a ? round1(m / a * 100) : null; });
  return out;
}
shape.player = function (L, id, raw, ctx) {
  id = String(id); const bio = raw.bio, core = raw.core; let a = bio && (bio.athlete || bio);
  const plain = v => (v && typeof v === 'object' && v.$ref ? null : v);
  if ((!a || !a.displayName) && core && core.displayName) a = Object.assign({}, core, { team: plain(core.team), position: plain(core.position), college: plain(core.college), injuries: [] });
  const hubP = (((raw.hub && raw.hub.leagues && raw.hub.leagues[L.key]) || {}).players || []).find(p => String(p.id) === id) || null;
  if ((!a || !a.displayName) && hubP) a = { id, displayName: hubP.n, headshot: hubP.img ? { href: hubP.img } : null, position: { abbreviation: hubP.pos }, team: null, age: hubP.age };
  if (!a || !a.displayName) return emptyOf('player', { league: L.key, id }, 'feed', 'The player feed did not answer.');
  a = Object.assign({}, a);
  if (!(a.headshot && (a.headshot.href || typeof a.headshot === 'string'))) a.headshot = (core && plain(core.headshot)) || (hubP && hubP.img ? { href: hubP.img } : null);   // the bio feed first, then ESPN's core record, then the league list
  if (core && core.displayName) ['firstName', 'lastName', 'dateOfBirth', 'age', 'displayHeight', 'displayWeight', 'birthPlace', 'experience', 'debutYear', 'draft', 'status', 'jersey', 'displayDraft'].forEach(k => { const v = plain(core[k]); if (v != null && v !== '' && (a[k] == null || a[k] === '')) a[k] = v; });
  const college = /^ncaa/.test(L.key); const tm = plain(a.team);
  const team = tm && tm.id ? teamModel(L, fromEspnTeam(tm), ctx) : (hubP ? teamByAbbr(L, hubP.team, ctx, hubP.teamName) : null);
  const player = playerMini(L, Object.assign({}, a, { id }), ctx);
  const injury = (a.injuries || []).find(q => q && !q.$ref && q.status) || null;
  const classWord = college ? str(a.experience && (a.experience.displayValue || ({ 1: 'Freshman', 2: 'Sophomore', 3: 'Junior', 4: 'Senior' })[a.experience.years])) : null;
  const born = a.dateOfBirth ? whenDay(String(a.dateOfBirth).slice(0, 10)) : null; const bp = a.birthPlace || {};
  const fact = (key, label, value) => (value == null || value === '' ? null : { key, label, value: String(value) });
  const bioFacts = [fact('height', 'Height', a.displayHeight), fact('weight', 'Weight', a.displayWeight), college ? fact('class', 'Class', classWord) : fact('age', 'Age', a.age),
    fact('born', 'Born', born ? new Date(born.ymd + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : null),
    fact('birthplace', 'From', [bp.city, bp.state || bp.country].filter(Boolean).join(', ')), college ? null : fact('college', 'College', a.college && a.college.name),
    fact('draft', 'Draft', a.displayDraft), college ? null : fact('experience', 'Experience', a.experience && (a.experience.displayValue || (a.experience.years != null ? `${a.experience.years} years` : null)))].filter(Boolean);
  /* season averages: the overview's regular-season line, else the latest career row, else the league list */
  const ov = raw.overview && raw.overview.statistics; const sp = ov && ov.splits && (ov.splits.find(s => /regular/i.test(s.displayName)) || ov.splits[0]);
  const cats = (raw.stats && raw.stats.categories) || []; const avgCat = cats.find(c => /average/i.test(c.name)) || null, totCat = cats.find(c => /^totals?$/i.test(c.name)) || null;
  const avgLabels = avgCat ? (avgCat.labels || avgCat.names || []) : [], totLabels = totCat ? (totCat.labels || totCat.names || []) : [];
  const lastAvg = avgCat && avgCat.statistics && avgCat.statistics.length ? avgCat.statistics[avgCat.statistics.length - 1] : null;
  let line = null, season = null;
  if (sp && ov.labels) { line = cellsFrom(ov.labels, sp.stats); season = lastAvg && lastAvg.season ? lastAvg.season.displayName : null; }
  else if (lastAvg) { line = cellsFrom(avgLabels, lastAvg.stats); season = lastAvg.season && lastAvg.season.displayName; }
  else if (hubP && hubP.s) { line = lineFromHub(hubP.s); season = raw.hub.leagues[L.key].label; }
  if (line && lastAvg && sp) { const full = cellsFrom(avgLabels, lastAvg.stats); Object.keys(full).forEach(k => { if (line[k] == null) line[k] = full[k]; }); }
  const seasonAverages = line ? { season: str(season) || (raw.hub && raw.hub.leagues && raw.hub.leagues[L.key] && raw.hub.leagues[L.key].label) || null, stats: COL_ORDER.filter(k => line[k] != null).map(k => statObj(k, line[k])) } : null;
  /* game log, newest first; the preseason is left out */
  const gl = raw.gamelog || {}; const logRows = []; const logKeys = [];
  (gl.labels || []).forEach(l => { const k = LABEL_KEY[l]; if (k && !logKeys.includes(k)) logKeys.push(k); });
  (gl.seasonTypes || []).forEach(stp => { if (/pre/i.test(stp.displayName || '')) return; (stp.categories || []).forEach(c => (c.events || []).forEach(e => { const ev = (gl.events || {})[e.eventId]; if (!ev) return;
    if (/all-star|rising stars/i.test(ev.eventNote || '') || (ev.team && ev.team.isAllStar)) return;
    /* the log's opponent carries a full name and an abbreviation only; the short name comes from the team list */
    const opp = ev.opponent ? teamModel(L, Object.assign(fromEspnTeam(ev.opponent), { short: ev.opponent.shortDisplayName || ev.opponent.name || null }), ctx) : null;
    logRows.push({ gameId: String(e.eventId), when: when(ev.gameDate), seasonType: str(stp.displayName), opponent: opp, isHome: !/^(@|at)$/i.test(String(ev.atVs || '').trim()), result: str(ev.gameResult), score: str(ev.score), stats: cellsFrom(gl.labels, e.stats) }); })); });
  logRows.sort((x, y) => Date.parse((y.when || {}).iso || 0) - Date.parse((x.when || {}).iso || 0));
  const reg = logRows.filter(r => !/post|play/i.test(r.seasonType || ''));
  const cut = (key, label, rows) => { const s = averageRows(rows); return s ? { key, label, games: rows.length, stats: s } : null; };
  const splitRows = [cut('home', 'Home', reg.filter(r => r.isHome)), cut('away', 'Away', reg.filter(r => !r.isHome)), cut('wins', 'In wins', reg.filter(r => r.result === 'W')), cut('losses', 'In losses', reg.filter(r => r.result === 'L')), cut('last5', 'Last 5', reg.slice(0, 5)), cut('last10', 'Last 10', reg.slice(0, 10))].filter(Boolean);
  /* career, season by season, per game and totals side by side */
  const teams = (raw.stats && raw.stats.teams) || {}; const totBy = {}; ((totCat && totCat.statistics) || []).forEach(s => { totBy[`${s.season && s.season.year}:${s.teamSlug || s.teamId || ''}`] = s; });
  const seasons = ((avgCat && avgCat.statistics) || []).map(s => { const t = teams[s.teamSlug] || null; const tot = totBy[`${s.season && s.season.year}:${s.teamSlug || s.teamId || ''}`]; const pg = cellsFrom(avgLabels, s.stats); const totals = tot ? cellsFrom(totLabels, tot.stats) : null; if (totals) { totals.gp = pg.gp; totals.gs = pg.gs; }
    return { season: str(s.season && s.season.displayName), year: (s.season && s.season.year) || null, team: t ? teamModel(L, fromEspnTeam(t), ctx) : null, perGame: pg, totals }; });
  const overall = avgCat && avgCat.totals && avgCat.totals.length ? { perGame: cellsFrom(avgLabels, avgCat.totals), totals: totCat && totCat.totals ? Object.assign(cellsFrom(totLabels, totCat.totals), { gp: cell('gp', avgCat.totals[avgLabels.indexOf('GP')]) }) : null } : null;
  const R = raw.rating; const rating = R && R.ovr ? { overall: R.ovr, scale: '40 to 99', position: str(R.posWord || R.pos), traits: (R.traits || []).map(t => ({ key: t.key, label: t.label, percentile: t.pct })), summary: str(raw.ratingSummary), early: !!R.early, season: str(R.season) } : null;
  return { league: L.key, id, header: { player, team, positionLabel: str(a.position && (a.position.displayName || a.position.name)), injury: injury ? { status: str(injury.status), detail: str(injury.details && injury.details.type) || str(injury.type && injury.type.description), comment: str(injury.shortComment), date: when(injury.date) } : null, status: str(a.status && (a.status.name || a.status.type)) },
    bio: bioFacts, seasonAverages, lastGames: logRows.slice(0, 5), gameLog: { columns: columnsFor(logKeys), rows: logRows }, splits: { columns: columnsFor(['pts', 'reb', 'ast', 'stl', 'blk', 'to', 'min', 'fg', 'fgPct', 'tp', 'tpPct', 'ft', 'ftPct']), rows: splitRows },
    career: { perGameColumns: columnsFor(avgLabels.map(l => LABEL_KEY[l]).filter(Boolean)), totalsColumns: columnsFor(['gp', 'gs', ...totLabels.map(l => LABEL_KEY[l]).filter(Boolean)]), seasons, overall },
    rating, empty: false, error: null, updatedAt: stamp(raw.fetchedAt, 'ESPN player feeds') };
};

/* ---------- leaders ---------- */
const LEADER_STATS = ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm', 'fgPct', 'tpPct', 'ftPct'];
const HUB_KEY = { pts: 'pts', reb: 'reb', ast: 'ast', stl: 'stl', blk: 'blk', tpm: 'tpm', fgPct: 'fg', tpPct: 'tp', ftPct: 'ft' };
shape.leaders = function (L, hub, opts, ctx) {
  const lg = hub && hub.leagues && hub.leagues[L.key]; const stat = LEADER_STATS.includes(opts && opts.stat) ? opts.stat : 'pts';
  const base = { league: L.key, label: LEAGUE_LABEL[L.key], stat: statDef(stat), stats: LEADER_STATS.map(statDef) };
  if (!lg || !(lg.players || []).length) return emptyOf('leaders', base, hub ? null : 'data', hub ? null : 'data/leaders.json did not load.');
  const ps = lg.players; const rookiesAvailable = ps.some(p => p.rookie); const rookies = !!(opts && opts.rookies) && rookiesAvailable;
  const maxG = Math.max(1, ...ps.map(p => (p.s || {}).gp || 0)); const minGames = Math.max(1, Math.ceil(maxG * 0.5)), minMinutes = /^ncaa/.test(L.key) ? 10 : 12;
  const hk = HUB_KEY[stat]; const att = { fgPct: ['fga', 4], tpPct: ['tpa', 2], ftPct: ['fta', 2] }[stat];
  const qual = p => { const s = p.s || {}; return (s.gp || 0) >= minGames && (s.min || 0) >= minMinutes && s[hk] != null && (!att || (s[att[0]] || 0) >= att[1]); };
  const limit = Math.max(1, Math.floor(+(opts && opts.limit)) || 50); const unit = statDef(stat).unit;
  const rows = ps.filter(p => (!rookies || p.rookie) && qual(p)).sort((a, b) => b.s[hk] - a.s[hk]).slice(0, limit).map((p, i) => ({ rank: i + 1, player: hubPlayer(L, p, ctx), team: teamByAbbr(L, p.team, ctx, p.teamName), value: p.s[hk], text: fmtStat(p.s[hk], unit), unit, games: p.s.gp || null, line: lineFromHub(p.s), rookie: !!p.rookie }));
  return Object.assign(base, { season: str(lg.label), seasonFinal: !!lg.final, rookies, rookiesAvailable, qualifier: { minGames, minMinutes, text: `At least ${minGames} games and ${minMinutes} minutes a game` }, rows, empty: !rows.length, error: null, updatedAt: stamp(hub.updated, 'data/leaders.json') });
};

/* ---------- recruits (high school; basketball facts only, no article links) ---------- */
const GENDERS = { boys: 'Boys', girls: 'Girls' };
const genderKey = g => (/^(girls|women|w|ncaaw)$/i.test(String(g || '')) ? 'girls' : 'boys');
function recruitRow(r, lk, ctx) {
  const L = LEAGUES[lk]; const want = slug(r.commitTo); let team = null;
  if (want && ctx && ctx.idx && ctx.idx[lk]) { const all = Object.values(ctx.idx[lk].byId); const hit = all.find(t => slug(t.name) === want) || all.find(t => slug(t.short) === want) || all.find(t => slug(t.loc) === want) || all.find(t => slug(t.name).startsWith(want + '-')); if (hit) team = teamModel(L, hit, ctx); }
  return { rank: r.rank || null, name: personName(r.n), slug: String(r.slug || r.n || '').split('/').pop().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, ''), position: str(r.pos), positionRank: num(r.posRank), height: str(r.ht), weight: r.wt ? `${r.wt} lbs` : null,
    hometown: str(r.home), school: str(r.hs), tier: str(r.tier), score: num(r.score), status: str(r.status), committed: !!r.commitTo, committedTo: r.commitTo ? { name: r.commitTo, team } : null, committedOn: whenDay(r.commitSince),
    topSchools: r.commitTo ? [] : (r.top || []), services: Object.keys(r.svc || {}).map(k => ({ name: k, rank: r.svc[k].rank == null ? null : r.svc[k].rank, rating: r.svc[k].rating == null ? null : r.svc[k].rating })), photo: r.img || null };
}
shape.recruits = function (rec, opts, ctx) {
  const gender = genderKey(opts && opts.gender); const base = { gender, genderLabel: GENDERS[gender] };
  const byCls = rec && rec[gender]; if (!byCls) return emptyOf('recruits', Object.assign(base, { cls: (opts && opts.cls && String(opts.cls)) || null, classes: [] }), rec ? null : 'data', rec ? null : 'data/recruits.json did not load.');
  const classes = Object.keys(byCls).sort(); const cls = opts && opts.cls && byCls[String(opts.cls)] ? String(opts.cls) : (opts && opts.cls ? String(opts.cls) : classes[0]);
  const rows = (byCls[cls] || []).slice().sort((a, b) => (a.rank || 999) - (b.rank || 999)).map(r => recruitRow(r, gender === 'girls' ? 'ncaaw' : 'ncaam', ctx));
  return Object.assign(base, { cls, classes, source: { name: str(rec.source), url: str(rec.url) }, rows, empty: !rows.length, error: null, updatedAt: stamp(rec.updated, 'data/recruits.json') });
};

/* ---------- Unrivaled (data/unrivaled.json; the table and ordering follow js/unr.js) ---------- */
const UPOS = { G: 'Guard', W: 'Wing', F: 'Forward', C: 'Center' };
shape.unrivaled = function (d, opts, ctx) {
  if (!d || !d.clubs) return emptyOf('unrivaled', {}, d ? null : 'data', d ? null : 'data/unrivaled.json did not load.');
  const today = todayYmd(); const favClubs = (ctx && ctx.follows && ctx.follows.clubs) || [];
  const clubTeam = c => (c ? teamDone({ id: c.slug, league: 'unrivaled', leagueLabel: 'Unrivaled', gender: null, name: c.name, short: c.name, abbr: null, location: null, color: colorOrNull(c.color), altColor: null, logo: c.logo || null, logoGuessed: false, followed: favClubs.includes(c.name) }) : null);
  const byName = {}; d.clubs.forEach(c => { byName[c.name] = c; });
  const games = (d.games || []).filter(g => g.ymd).slice().sort((a, b) => ((a.at || a.ymd + 'T23') < (b.at || b.ymd + 'T23') ? -1 : 1));
  const two = g => g.teams && g.teams.length === 2; const played = games.filter(g => g.final && g.score && two(g));
  const T = {}; d.clubs.forEach(c => { T[c.name] = { c, w: 0, l: 0, pf: 0, pa: 0, res: [] }; });
  played.forEach(g => { const [a, b] = g.teams, [x, y] = g.score; if (!T[a] || !T[b]) return; T[a].pf += x; T[a].pa += y; T[b].pf += y; T[b].pa += x; const aw = x > y; T[aw ? a : b].w++; T[aw ? b : a].l++; T[a].res.push(aw ? 'W' : 'L'); T[b].res.push(aw ? 'L' : 'W'); });
  const table = Object.values(T).sort((a, b) => (b.w - b.l) - (a.w - a.l) || (b.pf - b.pa) - (a.pf - a.pa) || (a.c.rank || 99) - (b.c.rank || 99)); const top = table[0] || { w: 0, l: 0 };
  const recOf = name => { const r = T[name]; return r && (r.w || r.l) ? `${r.w}-${r.l}` : null; };
  const uPlayer = (p, c) => { const a = p.a27 || p.a26 || null; const lbl = p.a27 ? `${d.season} Unrivaled` : p.a26 ? '2026 Unrivaled' : p.w26 ? `${p.w26.year || 2026} ${String(p.w26.lg || 'WNBA').toUpperCase()}` : null; const s = a || p.w26 || null;
    return { id: String(p.id), league: 'unrivaled', name: personName(p.name, { last: p.last }), photo: p.img || null, photoGuessed: false, position: str(p.pos), positionLabel: UPOS[p.pos] || str(p.pos), height: str(p.ht), jersey: str(p.no), club: clubTeam(c), rating: p.rating == null ? null : p.rating, espnId: str(p.espn), followed: false,
      lastSeason: s ? { label: lbl, stats: ['gp', 'pts', 'reb', 'ast', 'stl', 'blk', 'min', 'fgPct', 'tpPct'].filter(k => s[k === 'fgPct' ? 'fg' : k === 'tpPct' ? 'tp' : k] != null).map(k => statObj(k, s[k === 'fgPct' ? 'fg' : k === 'tpPct' ? 'tp' : k])) } : null,
      log: (p.log27 || p.log26 || []).map(x => ({ dateText: str(x.d), away: clubTeam(d.clubs.find(q => q.slug === x.at)), home: clubTeam(d.clubs.find(q => q.slug === x.ht)), stats: { min: num(x.min), pts: num(x.pts), reb: num(x.reb), ast: num(x.ast), fg: cell('fg', x.fg), tp: cell('tp', x.tp) } })) }; };
  const gameRowU = g => { const a = byName[(g.teams || [])[0]], h = byName[(g.teams || [])[1]]; const fin = !!(g.final && g.score && two(g)); const status = fin ? 'final' : 'pre'; const start = g.at ? when(g.at) : whenDay(g.ymd);
    const side = (c, i) => Object.assign(clubTeam(c) || teamDone({ id: null, league: 'unrivaled', leagueLabel: 'Unrivaled', gender: null, name: (g.teams || [])[i] || 'TBD', short: (g.teams || [])[i] || 'TBD', abbr: null, location: null, color: null, altColor: null, logo: null, logoGuessed: false, followed: false }), { score: fin ? g.score[i] : null, record: c ? recOf(c.name) : null, rank: null, winner: fin && g.score[i] > g.score[1 - i], tbd: !c });
    const away = side(a, 0), home = side(h, 1); const p0 = two(g) && g.p0 != null ? Math.min(99, Math.max(1, Math.round(g.p0 * 100))) : null;
    return { id: String(g.id), league: 'unrivaled', leagueLabel: 'Unrivaled', status, statusText: fin ? 'Final' : (start && start.time ? start.time : 'Time TBA'), clock: null, start, home, away, neutral: true, conferenceGame: false, note: str(g.name), series: null,
      tv: { label: str((g.tv || []).join(' · ')), national: g.tv || [], local: [] }, venue: g.arena ? { name: g.arena, city: str(g.city) } : null, winChance: !fin && p0 != null ? { homePct: 100 - p0, awayPct: p0, unit: 'pct', live: false, source: 'rivl', basis: 'ratings' } : null,
      followed: home.followed || away.followed, featured: home.followed || away.followed, hasHighlights: false, night: str(g.night), kicker: str(g.kicker) }; };
  const rows = games.map(gameRowU); const ahead = rows.filter(r => r.status === 'pre' && r.start && r.start.ymd >= today); const recent = rows.filter(r => r.status === 'final').slice(-4).reverse();
  /* The next night, by the schedule's own date (the date at the arena, not the device's), split into its stops: one
     date can hold a stop in Boston and a stop in Los Angeles, and each game belongs to its own arena and city. */
  const rawOf = {}; games.forEach(g => { rawOf[String(g.id)] = g; });
  const nextDay = ahead[0] ? rawOf[ahead[0].id].ymd : null; const stops = [];
  ahead.filter(r => rawOf[r.id].ymd === nextDay).forEach(r => { const g = rawOf[r.id], key = g.arena || g.city ? `${g.arena || ''}|${g.city || ''}` : (g.night || g.ymd); let st = stops.find(x => x.key === key);
    if (!st) stops.push(st = { key, day: whenDay(g.ymd), name: r.note, arena: r.venue && r.venue.name, city: r.venue && r.venue.city, games: [] }); st.games.push(r); });
  stops.forEach(st => { delete st.key; }); const preseason = played.length === 0;
  const clubs = d.clubs.map(c => ({ team: clubTeam(c), record: recOf(c.name), power: c.power == null ? null : c.power, rank: c.rank || null, players: (c.players || []).slice().sort((a, b) => (b.rating || 0) - (a.rating || 0)).map(p => uPlayer(p, c)) }));
  const players = [...clubs.flatMap(c => c.players), ...(d.pool || []).map(p => uPlayer(p, null))];
  const useNow = d.clubs.some(c => (c.players || []).some(p => p.a27)); const src = p => (useNow ? p.a27 : p.a26) || null;
  const allP = d.clubs.flatMap(c => (c.players || []).map(p => ({ p, c })));
  const leadGroup = (key, label) => ({ key, label, rows: allP.filter(x => src(x.p) && src(x.p)[key] != null).sort((x, y) => src(y.p)[key] - src(x.p)[key]).slice(0, 5).map((x, i) => ({ rank: i + 1, player: uPlayer(x.p, x.c), team: clubTeam(x.c), value: src(x.p)[key], text: fmtStat(src(x.p)[key], 'num') })) });
  const out = { season: str(d.season), inSeason: played.length > 0 || rows.some(r => r.start && r.start.ymd <= today && r.status === 'pre'), note: 'Ratings, power and win chance are RIVL projections from 2026 play.',
    hub: { nextNight: stops[0] || null, nextNights: stops, recent }, preseason,
    clubs, games: rows, standings: preseason ? null : table.map((r, i) => ({ position: i + 1, team: clubTeam(r.c), wins: r.w, losses: r.l, pct: { value: r.w + r.l ? Math.round(r.w / (r.w + r.l) * 1000) / 1000 : null, text: r.w + r.l ? (r.w / (r.w + r.l)).toFixed(3).replace(/^0/, '') : null }, gamesBehind: String(((top.w - r.w) + (r.l - top.l)) / 2), pointsFor: r.pf, pointsAgainst: r.pa, streak: (() => { const s = r.res.slice().reverse(); let n = 0; while (n < s.length && s[n] === s[0]) n++; return s.length ? { type: s[0], count: n, text: s[0] + n } : null; })() })),   // null before the first result: a table of zeros is not a standing
    leaders: { basis: useNow ? `${d.season} season` : '2026 season', groups: [leadGroup('pts', 'Points'), leadGroup('reb', 'Rebounds'), leadGroup('ast', 'Assists')].filter(g => g.rows.length) },
    players, club: null, player: null, game: null, empty: false, error: null, updatedAt: stamp(d.updated, 'data/unrivaled.json') };
  if (opts && opts.club) { const c = clubs.find(x => x.team.id === slug(opts.club) || slug(x.team.name) === slug(opts.club)); out.club = c ? Object.assign({}, c, { schedule: rows.filter(r => r.home.id === c.team.id || r.away.id === c.team.id), standing: (out.standings || []).find(s => s.team.id === c.team.id) || null }) : null; }
  if (opts && opts.player) out.player = players.find(p => p.id === String(opts.player)) || null;
  if (opts && opts.game) out.game = rows.find(r => r.id === String(opts.game)) || null;
  return out;
};

/* ---------- search ----------
   The rules are the live app's (js/ask.js, v516), ported here because that file builds HTML and needs the app's views.
   Gender words ("women", "wbb", "lady", "men", "mbb", a trailing "w" or "m") are taken out of the words and name the
   programme. A school's two teams are one answer (paired by school). Teams are ranked by how exactly the words name
   them: a pro team by its own nickname or letters, then a whole name ("South Carolina" before South Carolina State),
   then the start of a name, then words inside one. Ties go to a followed team, then a pro team, then the shorter
   name, then the alphabet. When the first is not clearly ahead the person chooses (`whichOne`). */
const SQ = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const S_GWORD = { women: 'w', womens: 'w', woman: 'w', wbb: 'w', lady: 'w', ladies: 'w', girls: 'w', men: 'm', mens: 'm', mbb: 'm' };
const S_TEAMNICK = { mavs: 'mavericks', cavs: 'cavaliers', sixers: '76ers', dubs: 'warriors', wolves: 'timberwolves', blazers: 'trail blazers', okc: 'thunder', nola: 'pelicans', celts: 'celtics' };
const S_MASCOT = { vols: 'volunteers', heels: 'tar heels', horns: 'longhorns', cocks: 'gamecocks', canes: 'hurricanes', dawgs: 'bulldogs', cats: 'wildcats' };
const S_CITY = { la: 'los angeles', ny: 'new york', nyc: 'new york' };
function searchSplit(q) {
  const all = SQ(q).split(' ').filter(Boolean), toks = []; let g = null, softG = null;
  if (all.length < 2) return { toks: all, g: null };
  all.forEach((t, i) => { if (S_GWORD[t]) g = g || S_GWORD[t]; else if (t === 'w' || t === 'm') softG = softG || t; else if (i === all.length - 1 && /^wo(m|me)?$/.test(t)) softG = softG || 'w'; else if (t.length === 1 && !/\d/.test(t)) { /* a stray letter is nothing */ } else toks.push(t); });
  return toks.length ? { toks, g: g || softG } : { toks: all, g: null };
}
function searchIndex(ctx) {
  const ents = [];
  ORDER.forEach(lk => { const li = ctx.idx[lk]; if (!li) return; const pro = !/^ncaa/.test(lk);
    Object.values(li.byId).forEach(t => { if (!t || !t.name) return; const nl = SQ(t.loc), nn = SQ(t.name), ns = SQ(t.short), al = new Set([nn, ns, SQ(t.abbr), nl].filter(Boolean));
      const masc = nl && nn.startsWith(nl + ' ') ? nn.slice(nl.length + 1) : (pro ? ns : '');
      if (masc) { al.add(masc); const bare = masc.replace(/^lady /, ''); al.add(bare); Object.keys(S_MASCOT).forEach(k => { if (S_MASCOT[k] === bare) al.add(k); }); }
      Object.keys(S_TEAMNICK).forEach(k => { if (S_TEAMNICK[k] === ns || S_TEAMNICK[k] === masc) al.add(k); });
      if (pro) Object.keys(S_CITY).forEach(k => { if (nl === S_CITY[k]) al.add(k); if (nl === k) al.add(S_CITY[k]); });
      ents.push({ lk, id: String(t.id), t, pro, al: [...al], city: pro ? (S_CITY[nl] || nl) : '' }); }); });
  /* a school's two teams are paired by the school (the feed gives both the same id), never by the name alone */
  const col = ents.filter(e => !e.pro), same = (a, b, k) => SQ(a.t[k]) && SQ(a.t[k]) === SQ(b.t[k]);
  col.filter(e => e.lk === 'ncaam').forEach(m => { const w = col.find(x => x.lk === 'ncaaw' && !x.twin && x.id === m.id && (same(m, x, 'loc') || same(m, x, 'short') || same(m, x, 'abbr'))) || col.find(x => x.lk === 'ncaaw' && !x.twin && same(m, x, 'loc') && same(m, x, 'abbr')); if (w) { m.twin = w; w.twin = m; } });
  ents.forEach(e => { e.sk = e.twin ? 'c:' + (e.lk === 'ncaam' ? e : e.twin).id : e.lk + ':' + e.id; });
  return { ents, cities: new Set([...Object.keys(S_CITY), ...ents.filter(e => e.city).map(e => e.city)]) };
}
/* 4 a pro team by its own name or letters, 3 a whole name, 2 the start of a name, 1 every word found, 0 no match */
function searchTier(e, word, toks, city) {
  let tier = 0, len = 99; const words = []; e.al.forEach(a => a.split(' ').forEach(x => words.push(x)));
  e.al.forEach(a => { let t = 0; if (a === word) t = e.pro && !city ? 4 : 3; else if (a.startsWith(word + ' ') || (word.length >= 3 && a.startsWith(word))) t = 2; if (t > tier || (t === tier && t && a.split(' ').length < len)) { tier = t; len = a.split(' ').length; } });
  if (!tier && toks.length && toks.every((t, i) => e.al.includes(t) || words.includes(t) || (i === toks.length - 1 && t.length >= 3 && words.some(x => x.startsWith(t))))) { tier = 1; len = Math.min(...e.al.filter(a => toks.some(t => a.split(' ').some(x => x.startsWith(t)))).map(a => a.split(' ').length), 99); }
  return { tier, len };
}
shape.search = function (query, x) {
  const ctx = x.ctx, text = SQ(query), sp = searchSplit(query), word = sp.toks.join(' '), g = sp.g;
  const base = { query: str(String(query == null ? '' : query).trim()), text: str(text), gender: g === 'w' ? 'Women' : g === 'm' ? 'Men' : null, kind: 'none', best: null, pair: null, whichOne: [], teams: [], moreTeams: 0, players: [] };
  if (text.length < 2) return Object.assign(base, { empty: true, error: null, updatedAt: stamp(null, null) });
  const ix = searchIndex(ctx), fol = e => hasTeam(ctx, e.lk, e.id), U = {};
  ix.ents.forEach(e => { if (g && e.pro && e.lk !== (g === 'w' ? 'wnba' : 'nba')) return; const m = searchTier(e, word, sp.toks, ix.cities.has(word)); if (!m.tier) return;
    const u = U[e.sk] = U[e.sk] || { e, tier: 0, len: 99, fol: false, pro: e.pro }; if (m.tier > u.tier || (m.tier === u.tier && m.len < u.len)) { u.tier = m.tier; u.len = m.len; } if (fol(e) || (e.twin && fol(e.twin))) u.fol = true; });
  const us = Object.values(U).sort((a, b) => b.tier - a.tier || (b.fol - a.fol) || (b.pro - a.pro) || (a.pro && b.pro ? (a.e.lk === 'nba' ? 0 : 1) - (b.e.lk === 'nba' ? 0 : 1) : 0) || a.len - b.len || String(a.e.t.loc || a.e.t.name).localeCompare(String(b.e.t.loc || b.e.t.name)));
  const clear = !us.length ? null : us.length < 2 ? 'one' : us[0].tier > us[1].tier ? 'tier' : us[0].fol && !us[1].fol ? 'follow' : null;
  /* which of a school's two teams leads: the one the words name; else the one followed (when only one is); else the
     women, always, so the order never changes from one search to the next */
  const order = e => { if (e.pro || !e.twin) return [e]; const w = e.lk === 'ncaaw' ? e : e.twin, m = w.twin; if (g) return g === 'w' ? [w, m] : [m, w]; return fol(m) && !fol(w) ? [m, w] : [w, m]; };
  const tile = e => ({ team: teamModel(LEAGUES[e.lk], e.t, ctx), record: null, rank: null, state: null, live: null, next: null, last: null });
  const unit = (u, onlyNamed) => { const es = order(u.e), shown = onlyNamed && g ? es.slice(0, 1) : es; return { school: str(u.e.pro ? u.e.t.name : (u.e.t.loc || u.e.t.short || u.e.t.name)), college: !u.e.pro, matched: u.tier >= 3 ? 'exact' : u.tier === 2 ? 'start' : 'words', teams: shown.map(tile), other: onlyNamed && g && es[1] ? tile(es[1]) : null }; };
  const out = Object.assign(base, {});
  if (clear) { out.best = unit(us[0], true); out.pair = out.best.teams.length === 2 ? out.best.teams : null; out.teams = us.slice(1, 9).map(u => unit(u, false)); out.moreTeams = Math.max(0, us.length - 9); out.kind = out.pair ? 'pair' : 'team'; }
  else if (us.length) { out.whichOne = us.slice(0, 8).map(u => unit(u, false)); out.moreTeams = Math.max(0, us.length - 8); out.kind = 'whichOne'; }
  /* players: every word starts a word of the name; a whole name first, then a whole last name, then a followed
     player, then the higher scorer */
  const ptoks = text.split(' ').filter(Boolean), ps = [];
  ORDER.forEach(lk => (((x.hub && x.hub.leagues && x.hub.leagues[lk]) || {}).players || []).forEach(p => { const n = SQ(p.n), ws = n.split(' '); if (!ptoks.every((t, i) => ws.includes(t) || ((i === ptoks.length - 1 || t.length >= 3) && ws.some(w => w.startsWith(t))))) return;
    ps.push({ p, lk, score: n === text ? 3 : ws[ws.length - 1] === text || ws.slice(1).join(' ') === text ? 2 : 1, fol: hasPlayer(ctx, lk, String(p.id)) }); }));
  ps.sort((a, b) => b.score - a.score || (b.fol - a.fol) || ((b.p.s || {}).pts || 0) - ((a.p.s || {}).pts || 0));
  out.players = ps.slice(0, 8).map(h => { const L = LEAGUES[h.lk], s = h.p.s || {}; return { player: hubPlayer(L, h.p, ctx), team: teamByAbbr(L, h.p.team, ctx, h.p.teamName), league: h.lk, leagueLabel: LEAGUE_LABEL[h.lk], matched: h.score === 3 ? 'exact' : h.score === 2 ? 'last' : 'words', line: s.gp ? { gp: num(s.gp), pts: num(s.pts), reb: num(s.reb), ast: num(s.ast) } : null }; });
  if (out.kind === 'none' && out.players.length) out.kind = 'player';
  /* a whole player name beats teams that only share a word with it */
  if (out.players[0] && out.players[0].matched === 'exact' && !(us[0] && us[0].tier >= 3)) out.kind = 'player';
  return Object.assign(out, { empty: out.kind === 'none', error: null, updatedAt: stamp(x.fetchedAt, 'team lists and data/leaders.json') });
};
/* a search tile's record and games, from the standings and the team's own schedule (so a game tomorrow is found) */
function fillTile(t, L, st, sched, board, ctx) {
  const id = t.team.id, r = st && st.byId && st.byId[id]; if (r) t.record = { text: `${r.w}-${r.l}`, wins: r.w, losses: r.l };
  if (!t.record && sched && sched.team && sched.team.recordSummary) t.record = { text: String(sched.team.recordSummary), wins: null, losses: null };
  if (!sched) return t;
  const evs = (sched.events || []).map(e => { try { return HW.parseEvent(e, L); } catch (err) { return null; } }).filter(Boolean).map(g => (board || []).find(b => b.id === g.id) || g);
  const pk = pickGames(evs.map(g => shape.gameRow(L, g, ctx, null))); t.live = pk.live; t.next = pk.next; t.last = pk.last ? lastBlock(pk.last, id) : null; t.state = pk.live ? 'live' : pk.next ? 'upcoming' : 'idle';
  const mine = row => (row ? (row.home.id === id ? row.home : row.away) : null), side = mine(pk.live) || mine(pk.next) || mine(pk.last); if (side && side.rank) t.rank = side.rank;
  return t;
}

/* ---------- stories: followed teams and players that have video ---------- */
const ST_TEAM_MS = 72 * 36e5, ST_PLAYER_MS = 7 * 864e5, ST_MAX_TEAM = 20, ST_MAX_PLAYER = 14;
shape.stories = function (x) {
  const ctx = x.ctx, now = nowMs(), seen = x.seen || {}; const subjects = [];
  const posts = ((x.stories && x.stories.items) || []).filter(p => p.url).map(clipFromPost); const all = [...((x.clips && x.clips.all) || []), ...posts];
  const whose = {}; ORDER.forEach(lk => { whose[lk] = {}; (((x.hub && x.hub.leagues && x.hub.leagues[lk]) || {}).players || []).forEach(p => { whose[lk][String(p.id)] = String(p.team || '').toUpperCase(); }); });
  const finish = (sub, list, max, key) => { const m = new Map(); list.forEach(c => { if (!m.has(c.id)) m.set(c.id, c); }); const clips = [...m.values()].sort((a, b) => Date.parse(a.at.iso) - Date.parse(b.at.iso)).slice(-max); if (!clips.length) return;
    const sn = new Set(seen[key] || []); const first = clips.findIndex(c => !sn.has(c.id)); subjects.push(Object.assign(sub, { key, clips, unseen: first >= 0, firstUnseen: first >= 0 ? first : 0, newestAt: clips[clips.length - 1].at })); };
  ctx.follows.teams.forEach(f => { const L = LEAGUES[f.league]; if (!L) return; const team = teamModel(L, { id: f.id }, ctx); const abbr = String((team && team.abbr) || '').toUpperCase();
    /* the feed tags both teams on a play. A play is this team's when one of its players is in it; a reel or a talk
       clip tagged with the team belongs to both sides. A play whose players cannot be placed is left out. */
    const mine = all.filter(c => c.league === f.league && c.at && now - Date.parse(c.at.iso) < ST_TEAM_MS && c.teamIds.includes(f.id) && (c.kind !== 'play' || (abbr && c.playerIds.some(a => whose[f.league][a] === abbr))));
    finish({ kind: 'team', league: f.league, id: f.id, name: (team && team.name) || null, short: (team && team.short) || null, image: (team && team.logo) || null, color: (team && team.color) || null, team }, mine, ST_MAX_TEAM, `${f.league}:t${f.id}`); });
  ctx.follows.players.forEach(f => { const L = LEAGUES[f.league]; if (!L) return; const hp = (((x.hub && x.hub.leagues && x.hub.leagues[f.league]) || {}).players || []).find(p => String(p.id) === f.id);
    const nm = personName((hp && hp.n) || f.name); const team = hp ? teamByAbbr(L, hp.team, ctx, hp.teamName) : (f.teamAbbr ? teamByAbbr(L, f.teamAbbr, ctx) : null);
    const mine = all.filter(c => c.league === f.league && c.at && now - Date.parse(c.at.iso) < ST_PLAYER_MS && c.playerIds.includes(f.id));
    finish({ kind: 'player', league: f.league, id: f.id, name: nm ? nm.full : null, short: nm ? nm.last : null, image: (hp && hp.img) || f.photo || null, color: (team && team.color) || f.color || null, team }, mine, ST_MAX_PLAYER, `${f.league}:p${f.id}`); });
  return { subjects, empty: !subjects.length, error: null, updatedAt: stamp((x.feed && x.feed.updated) || (x.stories && x.stories.updated), 'data/feed.json and data/stories.json') };
};

/* ---------- today ---------- */
shape.today = function (raw, ctx) {
  const ymd = raw.date, today = todayYmd();
  const myTeams = ctx.follows.teams.filter(f => raw.lks.includes(f.league)).map(f => {
    const L = LEAGUES[f.league], id = f.id, sched = raw.scheds[f.league + ':' + id], st = raw.standings[f.league], r = st && st.byId && st.byId[id];
    const base = sched && sched.team ? fromEspnTeam(Object.assign({ id }, sched.team)) : r ? r : { id };
    const team = teamModel(L, base, ctx); const board = raw.todayBoards[f.league] || [];
    const evs = ((sched && sched.events) || []).map(e => { try { return HW.parseEvent(e, L); } catch (err) { return null; } }).filter(Boolean).map(g => board.find(b => b.id === g.id) || g);
    board.forEach(b => { if ((b.home.id === id || b.away.id === id) && !evs.some(g => g.id === b.id)) evs.push(b); });
    evs.sort((a, b) => new Date(a.date) - new Date(b.date));
    /* the forecast context is built for the day asked for (who played the night before), so it is only used for that day's games */
    const rows = evs.map(g => shape.gameRow(L, g, ctx, g.date && ymdIn(new Date(g.date)) === ymd ? raw.fctx[f.league] || null : null));
    const pk = pickGames(rows), live = pk.live, next = pk.next, lastRow = pk.last;
    const wins = r ? r.w : null, losses = r ? r.l : null; const text = r ? `${r.w}-${r.l}` : str(sched && sched.team && sched.team.recordSummary);
    return { team, record: text ? { text, wins, losses } : null, state: live ? 'live' : next ? 'upcoming' : 'idle', live, next, last: lastRow ? lastBlock(lastRow, id) : null };
  });
  const leagues = raw.lks.map(lk => { const L = LEAGUES[lk], gs = raw.boards[lk]; const rows = (gs || []).map(g => shape.gameRow(L, g, ctx, raw.fctx[lk] || null));
    const inSeason = rows.length > 0 || !L.offseason;
    return { league: lk, label: LEAGUE_LABEL[lk], gender: genderOf(lk), inSeason: !!inSeason, note: !rows.length ? (gs == null ? 'Scores did not load.' : (!inSeason && L.offseason) || 'No games.') : null, failed: gs == null,
      counts: { live: rows.filter(x => x.status === 'live').length, final: rows.filter(x => x.status === 'final').length, upcoming: rows.filter(x => x.status === 'pre').length, total: rows.length }, games: rows, featuredIds: rows.filter(x => x.featured).map(x => x.id) }; });
  if (raw.unrivaled && raw.wantUnrivaled) { const u = shape.unrivaled(raw.unrivaled, null, ctx); const gs = u.empty ? [] : u.games.filter(g => g.start && g.start.ymd === ymd);
    if (gs.length) leagues.push({ league: 'unrivaled', label: 'Unrivaled', gender: null, inSeason: true, note: null, failed: false, counts: { live: 0, final: gs.filter(x => x.status === 'final').length, upcoming: gs.filter(x => x.status === 'pre').length, total: gs.length }, games: gs, featuredIds: gs.filter(x => x.featured).map(x => x.id) }); }
  const topScorers = raw.lks.map(lk => { const v = shape.leaders(LEAGUES[lk], raw.hub, { stat: 'pts', limit: 3 }, ctx); return v.empty ? null : { league: lk, label: v.label, season: v.season, seasonFinal: v.seasonFinal, rows: v.rows }; }).filter(Boolean);
  const topRecruits = ['boys', 'girls'].map(g => { const v = shape.recruits(raw.recruits, { gender: g }, ctx); return v.empty ? null : { gender: g, genderLabel: v.genderLabel, cls: v.cls, rows: v.rows.slice(0, 5) }; }).filter(Boolean);
  const anyGames = leagues.some(l => l.games.length);
  return { date: ymd, day: whenDay(ymd), league: raw.league, isToday: ymd === today, follows: { teams: ctx.follows.teams.length, players: ctx.follows.players.length }, myTeams, leagues, topScorers, topRecruits,
    empty: !myTeams.length && !anyGames && !topScorers.length && !topRecruits.length, error: leagues.length && leagues.every(l => l.failed) ? { code: 'feed', message: 'Scores did not load.' } : null, updatedAt: stamp(raw.fetchedAt, 'ESPN scoreboard') };
};

/* The model's fallback rates a team by its standings margin. On college rows that figure can be a season total, which
   turns every forecast into a near certainty, so the rows are put on a per-game footing first. Safe to run twice. */
async function forecastCtxFor(L, ymd) {
  const c = await soft(HW.forecastCtx(L, ymd)); if (!c) return null;
  [c.cur, c.prior].forEach(st => { if (st && st.byId) Object.values(st.byId).forEach(r => { const m = perGameMargin(r, L); if (m.value != null) { r.diff = m.value; r.diffPerGame = m.source; } }); });   // the mark keeps a second pass from dividing again
  return c;
}

/* ---------- empty states: the same keys as a full answer, with nothing in them ---------- */
const EMPTY = {
  today: () => ({ date: todayYmd(), day: whenDay(todayYmd()), league: 'all', isToday: true, follows: { teams: 0, players: 0 }, myTeams: [], leagues: [], topScorers: [], topRecruits: [] }),
  game: () => ({ league: null, id: null, header: null, lineScore: null, leaders: { basis: null, home: [], away: [] }, box: { available: false, columns: [], home: { team: null, players: [], totals: null }, away: { team: null, players: [], totals: null } }, plays: [], shots: null, teamStats: [], injuries: { home: [], away: [] }, highlights: [], winChance: null, venue: null, tv: { label: null, national: [], local: [] }, officials: [], odds: null }),
  team: () => ({ league: null, id: null, header: { team: null, rank: null, conference: null, standingText: null, streakText: null }, record: { text: null, wins: null, losses: null, home: null, road: null, neutral: null, conference: null, last10: null, streak: null, splitSource: null }, next: null, last: null, live: null, schedule: [], roster: [], rosterNote: null, leaders: [], leadersPartial: false, teamStats: [], marginSource: null, injuries: [], standing: null }),
  player: () => ({ league: null, id: null, header: { player: null, team: null, positionLabel: null, injury: null, status: null }, bio: [], seasonAverages: null, lastGames: [], gameLog: { columns: [], rows: [] }, splits: { columns: [], rows: [] }, career: { perGameColumns: [], totalsColumns: [], seasons: [], overall: null }, rating: null }),
  leaders: () => ({ league: null, label: null, season: null, seasonFinal: false, stat: statDef('pts'), stats: LEADER_STATS.map(statDef), rookies: false, rookiesAvailable: false, qualifier: null, rows: [] }),
  standings: () => ({ league: null, label: null, season: null, mode: null, playoffLines: [], selectedGroup: null, groupList: [], groups: [], rankings: null }),
  recruits: () => ({ gender: 'boys', genderLabel: 'Boys', cls: null, classes: [], source: { name: null, url: null }, rows: [] }),
  unrivaled: () => ({ season: null, inSeason: false, preseason: false, note: null, hub: { nextNight: null, nextNights: [], recent: [] }, clubs: [], games: [], standings: null, leaders: { basis: null, groups: [] }, players: [], club: null, player: null, game: null }),
  stories: () => ({ subjects: [] }),
  gameReel: () => ({ league: null, gameId: null, game: null, order: 'time', reel: null, clips: [] }),
  search: () => ({ query: null, text: null, gender: null, kind: 'none', best: null, pair: null, whichOne: [], teams: [], moreTeams: 0, players: [] })
};
function emptyOf(fn, over, code, message) { return Object.assign(EMPTY[fn](), over || {}, { empty: true, error: code ? { code, message: message || null } : null, updatedAt: stamp(null, null) }); }

/* ============================== fixtures ============================== */
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('RV: could not load ' + src)); document.head.appendChild(s); }); }
function useFixtures(on) {
  FX.on = on !== false;
  if (FX.on && !(root.RVFIX && root.RVFIX.complete)) FX.ready = (async () => { for (const f of FX.files) await loadScript(BASE + 'fixtures/' + f); })();
  else FX.ready = Promise.resolve();
  return FX.ready.then(() => RV);
}
/* fixture dates are written against RVFIX.anchorDay; on the way out they move to the real calendar */
function rehydrate(v, delta) {
  if (Array.isArray(v)) return v.map(x => rehydrate(x, delta));
  if (isWhen(v)) return v.iso ? when(new Date(Date.parse(v.iso) + delta * 864e5).toISOString(), { timeTbd: v.timeTbd, ref: realToday() }) : whenDay(addDays(v.ymd, delta), { ref: realToday() });
  if (isObj(v)) { const o = {}; for (const k of Object.keys(v)) o[k] = rehydrate(v[k], delta); return o; }
  return v;
}
function finish(vm) {
  let out = clean(vm);
  if (FX.on && root.RVFIX) { const delta = dayDiff(realToday(), root.RVFIX.anchorDay); out = rehydrate(out, delta); if (typeof out.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(out.date)) out.date = addDays(out.date, delta); out.updatedAt = stamp(Date.now() - 60000, 'fixture'); out.fixture = true; }
  return out;
}
function fxGet(fn, key) { const set = (root.RVFIX.vm && root.RVFIX.vm[fn]) || {}; const hit = set[key]; return finish(hit ? clone(hit) : emptyOf(fn, null, key === 'empty' ? null : 'not-found', key === 'empty' ? null : `No fixture for ${fn} ${key}.`)); }
const isEmptyAsk = (...a) => a.some(v => v === 'empty' || (isObj(v) && v.fixture === 'empty'));

/* ============================== the public functions ============================== */
const validYmd = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v;
const LK_ALIAS = { 'mens-college-basketball': 'ncaam', 'womens-college-basketball': 'ncaaw', ncaamb: 'ncaam', ncaawb: 'ncaaw', mcbb: 'ncaam', wcbb: 'ncaaw', cbb: 'ncaam', 'ncaa-m': 'ncaam', 'ncaa-w': 'ncaaw', 'ncaa m': 'ncaam', 'ncaa w': 'ncaaw', men: 'ncaam', women: 'ncaaw' };
const lkOf = v => { if (typeof v !== 'string') return v; const k = v.trim().toLowerCase(); return LEAGUES[k] ? k : LK_ALIAS[k] || v; };
const byLeague = f => (league, ...rest) => f(lkOf(league), ...rest);
const leagueList = league => (league && league !== 'all' && LEAGUES[league] ? [league] : ORDER.slice());
const fail = (fn, over, e) => finish(emptyOf(fn, over, 'error', String((e && e.message) || e)));

async function today(opts) {
  opts = opts || {}; await FX.ready;
  if (FX.on) {
    const blank = isEmptyAsk(opts.league, opts); const v = fxGet('today', blank ? 'empty' : (opts.fixture || 'default'));
    if (blank || opts.fixture) return v;
    /* the league strip and the day switch must do something offline: another day has no games (the "quiet" slate), and
       one league keeps only its own rows, as the live path does */
    if (validYmd(opts.date) && opts.date !== v.date) { const q = fxGet('today', 'quiet'); if (!q.error) v.leagues = q.leagues; v.date = opts.date; v.day = whenDay(opts.date, { ref: realToday() }); v.isToday = false; }
    if (opts.league && LEAGUES[opts.league]) { const lk = opts.league; v.league = lk; v.leagues = v.leagues.filter(l => l.league === lk || (lk === 'wnba' && l.league === 'unrivaled')); v.myTeams = v.myTeams.filter(m => m.team && m.team.league === lk); v.topScorers = v.topScorers.filter(s => s.league === lk); }
    return v;
  }
  try {
    const now = realToday(), ymd = validYmd(opts.date) ? opts.date : now, lks = leagueList(opts.league); const follows = readFollows();
    const mine = follows.teams.filter(f => lks.includes(f.league)); const myLks = [...new Set(mine.map(f => f.league))];
    const [ctx, boards, todayBoards, standings, scheds, hub, recruits, feed, unr] = await Promise.all([
      baseCtx(lks),
      Promise.all(lks.map(lk => HW.scoreboard(LEAGUES[lk], ymd).catch(() => null))),
      Promise.all(myLks.map(lk => HW.scoreboard(LEAGUES[lk], now).catch(() => null))),
      Promise.all(myLks.map(lk => soft(HW.standings(LEAGUES[lk])))),
      Promise.all(mine.map(f => HW.jSoft(`${HW.API(LEAGUES[f.league])}/teams/${f.id}/schedule`, 300000))),
      dataFile('leaders.json'), dataFile('recruits.json'), dataFile('feed.json'), dataFile('unrivaled.json')]);
    ctx.clipGames = clipIndex(feed, null).games;
    const raw = { date: ymd, league: opts.league && LEAGUES[opts.league] ? opts.league : 'all', lks, boards: {}, todayBoards: {}, standings: {}, scheds: {}, fctx: {}, hub, recruits, unrivaled: unr, wantUnrivaled: !opts.league || opts.league === 'all' || opts.league === 'wnba', fetchedAt: Date.now() };
    lks.forEach((lk, i) => { raw.boards[lk] = boards[i]; }); myLks.forEach((lk, i) => { raw.todayBoards[lk] = todayBoards[i] || []; raw.standings[lk] = standings[i]; }); mine.forEach((f, i) => { raw.scheds[f.league + ':' + f.id] = scheds[i]; });
    if (opts.winChance !== false) await Promise.all(lks.filter(lk => (raw.boards[lk] || []).some(g => g.state !== 'post') || myLks.includes(lk)).map(async lk => { raw.fctx[lk] = await forecastCtxFor(LEAGUES[lk], ymd); }));
    return finish(shape.today(raw, ctx));
  } catch (e) { return fail('today', null, e); }
}
async function game(league, id) {
  await FX.ready; if (FX.on) return fxGet('game', isEmptyAsk(league, id) ? 'empty' : `${league}/${id}`);
  const L = LEAGUES[league]; if (!L || !id) return finish(emptyOf('game', { league: league || null, id: id == null ? null : String(id) }, 'not-found', 'Game not found.'));
  try {
    const [d, ctx, hub, feed, stories] = await Promise.all([HW.jSoft(`${HW.API(L)}/summary?event=${encodeURIComponent(id)}`, 20000), baseCtx([league]), dataFile('leaders.json'), dataFile('feed.json'), dataFile('stories.json')]);
    const date = d && d.header && d.header.competitions && d.header.competitions[0] && d.header.competitions[0].date;
    const fctx = date ? await forecastCtxFor(L, HW.ymdOf(date)) : null;
    const clips = clipIndex(feed, null); ctx.clipGames = clips.games;
    return finish(shape.game(L, id, d, { ctx, hub, fctx, clips, stories, clipsUpdated: feed && feed.updated, fetchedAt: Date.now() }));
  } catch (e) { return fail('game', { league, id: String(id) }, e); }
}
async function team(league, id) {
  await FX.ready; if (FX.on) return fxGet('team', isEmptyAsk(league, id) ? 'empty' : `${league}/${id}`);
  const L = LEAGUES[league]; if (!L || !id) return finish(emptyOf('team', { league: league || null, id: id == null ? null : String(id) }, 'not-found', 'Team not found.'));
  try {
    let [roster, sched, standings, injuries, rankings, hub, feed, ctx, todayBoard] = await Promise.all([HW.jSoft(`${HW.API(L)}/teams/${id}/roster`, 900000), HW.jSoft(`${HW.API(L)}/teams/${id}/schedule`, 300000), soft(HW.standings(L)), soft(HW.injuries(L)), soft(HW.rankings(L)), dataFile('leaders.json'), dataFile('feed.json'), baseCtx([league]), soft(HW.scoreboard(L, realToday()), CFG.softMs, [])]);
    let rosterNote = null;
    if (!(roster && (roster.athletes || []).length)) {   // the roster feed sometimes answers empty; ask by season, as the app does
      const y = (roster && roster.season && roster.season.year) || HW.seasonYear();
      for (const yr of [y, y - 1]) { const r2 = await HW.jSoft(`${HW.API(L)}/teams/${id}/roster?season=${yr}`, 300000); if (r2 && (r2.athletes || []).length) { roster = Object.assign({}, r2, { team: (roster && roster.team) || r2.team }); if (yr !== y) rosterNote = "Last season's roster. This season's is not published yet."; break; } }
    }
    ctx.clipGames = clipIndex(feed, null).games;
    return finish(shape.team(L, id, { roster, sched, standings, injuries, rankings, hub, todayBoard: todayBoard || [], rosterNote, fetchedAt: Date.now() }, ctx));
  } catch (e) { return fail('team', { league, id: String(id) }, e); }
}
async function player(league, id) {
  await FX.ready; if (FX.on) return fxGet('player', isEmptyAsk(league, id) ? 'empty' : `${league}/${id}`);
  const L = LEAGUES[league]; if (!L || !id) return finish(emptyOf('player', { league: league || null, id: id == null ? null : String(id) }, 'not-found', 'Player not found.'));
  try {
    const W = HW.WEB(L), coreUrl = `${HW.ESPN.core}sports/basketball/leagues/${L.path.split('/')[1]}/athletes/${id}`;
    let [bio, overview, gamelog, stats, core, hub, ctx] = await Promise.all([HW.jSoft(`${W}/athletes/${id}`, 3600000), HW.jSoft(`${W}/athletes/${id}/overview`, 600000), HW.jSoft(`${W}/athletes/${id}/gamelog`, 600000), HW.jSoft(`${W}/athletes/${id}/stats`, 3600000), HW.jSoft(coreUrl, 3600000), dataFile('leaders.json'), baseCtx([league])]);
    if (!bio) bio = await HW.jSoft(`${W}/athletes/${id}`, 0);   // one retry: the bio feed drops requests now and then
    const rating = HW.rating ? await soft(HW.rating.get(L, id), 6000) : null; let ratingSummary = null; try { ratingSummary = rating ? HW.rating.summary(rating) : null; } catch (e) { ratingSummary = null; }
    return finish(shape.player(L, id, { bio, overview, gamelog, stats, core, hub, rating, ratingSummary, fetchedAt: Date.now() }, ctx));
  } catch (e) { return fail('player', { league, id: String(id) }, e); }
}
async function leaders(league, opts) {
  await FX.ready; const L = LEAGUES[league];
  if (!L || isEmptyAsk(league, opts)) return finish(emptyOf('leaders', { league: L ? league : null }, L || FX.on ? null : 'not-found', L || FX.on ? null : 'League not found.'));
  try { const [hub, ctx] = await Promise.all([dataFile('leaders.json'), baseCtx([league])]); return finish(shape.leaders(L, hub, opts || {}, ctx)); } catch (e) { return fail('leaders', { league }, e); }
}
async function standings(league, opts) {
  await FX.ready;
  if (FX.on) { const v = fxGet('standings', isEmptyAsk(league, opts) ? 'empty' : String(league)); if (opts && opts.group && !v.empty) { const want = slug(opts.group); v.groups = v.groups.filter(g => g.id === want || slug(g.abbr) === want); v.selectedGroup = v.groups.length ? v.groups[0].id : null; v.empty = !v.groups.length; } return v; }
  const L = LEAGUES[league]; if (!L) return finish(emptyOf('standings', null, 'not-found', 'League not found.'));
  try { const [st, rk, ctx] = await Promise.all([soft(HW.standings(L), 12000), soft(HW.rankings(L)), baseCtx([league])]); return finish(shape.standings(L, st, rk, opts || {}, ctx)); } catch (e) { return fail('standings', { league }, e); }
}
async function recruits(opts) {
  await FX.ready; opts = opts || {}; if (isEmptyAsk(opts.cls, opts.gender, opts)) return finish(emptyOf('recruits'));
  try { const lk = genderKey(opts.gender) === 'girls' ? 'ncaaw' : 'ncaam'; const [rec, ctx] = await Promise.all([dataFile('recruits.json'), baseCtx([lk])]); return finish(shape.recruits(rec, opts, ctx)); } catch (e) { return fail('recruits', null, e); }
}
async function unrivaled(opts) {
  await FX.ready; if (isEmptyAsk(opts)) return finish(emptyOf('unrivaled'));
  try { const [d, ctx] = await Promise.all([dataFile(FX.on && opts && opts.fixture === 'inseason' ? 'unrivaled-inseason.json' : 'unrivaled.json'), baseCtx([])]); return finish(shape.unrivaled(d, opts || {}, ctx)); } catch (e) { return fail('unrivaled', null, e); }
}
async function stories(opts) {
  await FX.ready; if (isEmptyAsk(opts)) return finish(emptyOf('stories'));
  try {
    const follows = readFollows(); const lks = [...new Set([...follows.teams, ...follows.players].map(f => f.league))].filter(lk => LEAGUES[lk]);
    if (!lks.length) return finish(emptyOf('stories'));
    const [feed, st, hub, ctx] = await Promise.all([dataFile('feed.json'), dataFile('stories.json'), dataFile('leaders.json'), baseCtx(lks)]);
    return finish(shape.stories({ ctx, feed, stories: st, hub, clips: clipIndex(feed, null), seen: seenMap() }));
  } catch (e) { return fail('stories', null, e); }
}
/* RV.search(query): teams first (best, or whichOne when the words fit several), then players. The leading school's
   tiles carry its record and its live, next and last game; the other tiles carry the record only. */
async function search(query) {
  await FX.ready; const key = SQ(query);
  if (FX.on && root.RVFIX.vm.search && root.RVFIX.vm.search[key]) return fxGet('search', key);
  if (key.length < 2) return finish(Object.assign(emptyOf('search'), { query: str(String(query == null ? '' : query).trim()), text: str(key) }));
  try {
    const [ctx, hub] = await Promise.all([baseCtx(ORDER, { idxMs: 9000 }), dataFile('leaders.json')]);
    const out = shape.search(query, { ctx, hub, fetchedAt: Date.now() });
    if (FX.on || out.empty) return finish(out);
    const lead = out.best ? out.best.teams.concat(out.best.other ? [out.best.other] : []) : [], rest = [...out.whichOne, ...out.teams].flatMap(u => u.teams);
    const lks = [...new Set([...lead, ...rest].map(t => t.team.league))], st = {}, sc = {}, bd = {};
    await Promise.all([...lks.map(async lk => { st[lk] = await soft(HW.standings(LEAGUES[lk]), 6000); }),
      ...lead.map(async t => { sc[t.team.league + t.team.id] = await soft(HW.jSoft(`${HW.API(LEAGUES[t.team.league])}/teams/${t.team.id}/schedule`, 300000), 7000); }),
      ...[...new Set(lead.map(t => t.team.league))].map(async lk => { bd[lk] = await soft(HW.scoreboard(LEAGUES[lk], realToday()), 6000, []); })]);
    lead.forEach(t => fillTile(t, LEAGUES[t.team.league], st[t.team.league], sc[t.team.league + t.team.id], bd[t.team.league], ctx));
    rest.forEach(t => fillTile(t, LEAGUES[t.team.league], st[t.team.league], null, null, ctx));
    return finish(out);
  } catch (e) { return fail('search', { query: str(query) }, e); }
}
async function gameReel(league, id) {
  await FX.ready; const L = LEAGUES[league];
  if (FX.on && root.RVFIX.vm.gameReel && root.RVFIX.vm.gameReel[`${league}/${id}`]) return fxGet('gameReel', `${league}/${id}`);
  if (!L || !id || isEmptyAsk(league, id)) return finish(emptyOf('gameReel', { league: L ? league : null, gameId: id == null || id === 'empty' ? null : String(id) }, L && id ? null : 'not-found', L && id ? null : 'Game not found.'));
  try {
    const [feed, st, ctx] = await Promise.all([dataFile('feed.json'), dataFile('stories.json'), baseCtx([league])]);
    let clips = clipIndex(feed, null);
    if (!clips.byGame[String(id)]) clips = clipIndex(feed, await dataFile('feed-old.json'));   // the four-week library, read only when the newest file has nothing for this game
    const summary = FX.on ? null : await HW.jSoft(`${HW.API(L)}/summary?event=${encodeURIComponent(id)}`, 3600000);
    let row = null; const hc = summary && summary.header && summary.header.competitions && summary.header.competitions[0];
    if (hc) { try { row = shape.gameRow(L, HW.parseEvent({ id, competitions: [Object.assign({}, hc, { venue: summary.gameInfo && summary.gameInfo.venue })], date: hc.date, status: hc.status, season: summary.header.season }, L), ctx, null); } catch (e) { row = null; } }
    return finish(shape.gameReel(L, id, { ctx, clips, summary, stories: st, row, updated: feed && feed.updated }));
  } catch (e) { return fail('gameReel', { league, gameId: String(id) }, e); }
}

/* ============================== required fields, for the check page and the tests ==============================
   A path is dotted; "[]" means every item of an array (an empty array passes); a trailing "!" means not null. */
const ROW = ['id!', 'league!', 'status!', 'statusText!', 'clock', 'start', 'home.id', 'home.name!', 'home.short!', 'home.score', 'home.record', 'home.rank', 'home.color', 'home.logo', 'home.displayName!', 'home.followed!', 'away.name!', 'away.displayName!', 'away.score', 'away.followed!', 'neutral!', 'tv.label', 'tv.national!', 'venue', 'winChance', 'followed!', 'featured!', 'hasHighlights'];
const under = (p, list) => list.map(x => p + '.' + x);
const TEAM = ['id', 'league!', 'gender', 'name!', 'short!', 'displayName!', 'color', 'logo', 'logoDark', 'logoGuessed!', 'followed!'];
const TILE = [...under('team', TEAM), 'team.id!', 'record', 'next', 'last'];
const CLIP = ['id!', 'kind!', 'title!', 'duration!', 'mp4!', 'hls', 'vertical!', 'poster', 'at!', 'league!', 'gameId', 'teamIds!', 'playerIds!', 'caption'];
const COMMON = ['empty!', 'error', 'updatedAt.iso!', 'updatedAt.text!'];
const REQUIRED = {
  today: [...COMMON, 'date!', 'day.day!', 'league!', 'isToday!', 'myTeams!', ...under('myTeams[].team', TEAM), 'myTeams[].record', 'myTeams[].state!', 'myTeams[].live', 'myTeams[].next', 'myTeams[].last', 'leagues!', 'leagues[].league!', 'leagues[].label!', 'leagues[].counts.total!', 'leagues[].games!', ...under('leagues[].games[]', ROW), 'leagues[].featuredIds!', 'topScorers!', 'topScorers[].league!', 'topScorers[].rows!', 'topScorers[].rows[].player.name.last!', 'topScorers[].rows[].value!', 'topScorers[].rows[].text!', 'topRecruits!', 'topRecruits[].gender!', 'topRecruits[].rows[].rank!', 'topRecruits[].rows[].name.full!'],
  game: [...COMMON, 'league', 'id', 'header', 'lineScore', 'leaders.home!', 'leaders.away!', 'leaders.home[].player.name.full!', 'leaders.home[].value!', 'box.available!', 'box.columns!', 'box.columns[].key!', 'box.columns[].label!', 'box.columns[].unit!', 'box.home.players!', 'box.away.players!', 'box.home.players[].player.name.last!', 'box.home.players[].starter!', 'box.home.players[].played!', 'box.home.players[].stats', 'box.home.totals', 'plays!', 'plays[].id!', 'plays[].text', 'plays[].periodLabel', 'plays[].clock', 'plays[].scoring!', 'shots', 'teamStats!', 'teamStats[].label!', 'teamStats[].unit!', 'teamStats[].home.text', 'teamStats[].away.text', 'injuries.home!', 'injuries.away!', 'injuries.home[].player.name.full!', 'injuries.home[].status', 'highlights!', ...under('highlights[]', CLIP), 'winChance', 'venue', 'tv.label', 'officials!', 'odds'],
  team: [...COMMON, 'league', 'id', 'header.team', 'header.rank', 'header.standingText', 'record.text', 'record.home', 'record.road', 'record.neutral', 'record.streak', 'next', 'last', 'live', 'schedule!', ...under('schedule[].game', ROW), 'schedule[].isHome!', 'schedule[].neutral!', 'schedule[].opponent.name!', 'schedule[].result', 'roster!', 'roster[].player.name.full!', 'roster[].player.photo', 'roster[].player.photoGuessed!', 'roster[].player.position', 'roster[].player.jersey', 'roster[].stats', 'leaders!', 'leaders[].player.name.full!', 'leaders[].value!', 'teamStats!', 'teamStats[].key!', 'teamStats[].value!', 'teamStats[].text!', 'teamStats[].unit!', 'injuries!', 'standing'],
  player: [...COMMON, 'league', 'id', 'header.player', 'header.team', 'header.positionLabel', 'header.injury', 'bio!', 'bio[].label!', 'bio[].value!', 'seasonAverages', 'lastGames!', 'gameLog.columns!', 'gameLog.rows!', 'gameLog.rows[].when.day!', 'gameLog.rows[].opponent', 'gameLog.rows[].isHome!', 'gameLog.rows[].result', 'gameLog.rows[].stats!', 'splits.columns!', 'splits.rows!', 'splits.rows[].label!', 'splits.rows[].games!', 'splits.rows[].stats!', 'career.perGameColumns!', 'career.totalsColumns!', 'career.seasons!', 'career.seasons[].season!', 'career.seasons[].perGame!', 'career.seasons[].totals', 'career.overall', 'rating'],
  leaders: [...COMMON, 'league', 'stat.key!', 'stat.unit!', 'stats!', 'rookies!', 'rookiesAvailable!', 'qualifier', 'rows!', 'rows[].rank!', 'rows[].player.id!', 'rows[].player.name.last!', 'rows[].player.photo', 'rows[].player.photoGuessed!', 'rows[].team', 'rows[].value!', 'rows[].text!', 'rows[].unit!', 'rows[].line.pts!', 'rows[].rookie!'],
  standings: [...COMMON, 'league', 'mode', 'playoffLines!', 'groupList!', 'groups!', 'groups[].id!', 'groups[].name!', 'groups[].rows!', 'groups[].rows[].position!', ...under('groups[].rows[].team', TEAM), 'groups[].rows[].wins!', 'groups[].rows[].losses!', 'groups[].rows[].pct.text', 'groups[].rows[].gamesBehind', 'groups[].rows[].home', 'groups[].rows[].road', 'groups[].rows[].streak', 'groups[].rows[].margin', 'groups[].rows[].marginSource', 'groups[].rows[].zone', 'rankings'],
  recruits: [...COMMON, 'gender!', 'genderLabel!', 'cls', 'classes!', 'source.name', 'rows!', 'rows[].rank!', 'rows[].name.full!', 'rows[].name.last!', 'rows[].slug!', 'rows[].position', 'rows[].height', 'rows[].school', 'rows[].hometown', 'rows[].status', 'rows[].committed!', 'rows[].committedTo', 'rows[].topSchools!', 'rows[].services!', 'rows[].photo'],
  unrivaled: [...COMMON, 'season', 'inSeason!', 'preseason!', 'hub.nextNight', 'hub.nextNights!', 'hub.nextNights[].arena', 'hub.nextNights[].city', 'hub.nextNights[].day.day!', 'hub.nextNights[].games!', 'hub.recent!', 'clubs!', 'clubs[].team.id!', 'clubs[].team.name!', 'clubs[].team.color', 'clubs[].team.logo', 'clubs[].record', 'clubs[].players!', 'clubs[].players[].name.full!', 'clubs[].players[].name.last!', 'clubs[].players[].photo', 'clubs[].players[].rating', 'games!', ...under('games[]', ROW.filter(p => p !== 'home.id')), 'standings', 'standings[].position!', 'standings[].team.name!', 'standings[].wins!', 'standings[].losses!', 'leaders.groups!', 'leaders.groups[].label!', 'leaders.groups[].rows[].player.name.full!', 'leaders.groups[].rows[].value!', 'players!', 'club', 'player', 'game'],
  stories: [...COMMON, 'subjects!', 'subjects[].key!', 'subjects[].kind!', 'subjects[].league!', 'subjects[].id!', 'subjects[].name!', 'subjects[].image', 'subjects[].color', 'subjects[].unseen!', 'subjects[].firstUnseen!', 'subjects[].newestAt.iso!', 'subjects[].clips!', ...under('subjects[].clips[]', CLIP)],
  gameReel: [...COMMON, 'league', 'gameId', 'game', 'order!', 'reel', 'clips!', ...under('clips[]', CLIP)],
  search: [...COMMON, 'query', 'gender', 'kind!', 'best', 'pair', ...under('pair[]', TILE), 'whichOne!', 'whichOne[].school!', 'whichOne[].teams!', ...under('whichOne[].teams[]', TILE), 'teams!', 'teams[].school!', ...under('teams[].teams[]', TILE), 'moreTeams!', 'players!', 'players[].player.id!', 'players[].player.name.full!', 'players[].player.photo', 'players[].player.photoGuessed!', 'players[].team', 'players[].league!', 'players[].line']
};
function walk(v, parts, i, path, out, must) {
  if (i === parts.length) { out.push({ ok: v !== undefined && (!must || v !== null), where: path, got: v === undefined ? 'missing' : v === null ? 'null' : null }); return; }
  if (v == null) { if (v === undefined) out.push({ ok: false, where: path, got: 'missing parent' }); return; }   // a null parent has no children to check
  let k = parts[i]; const each = k.endsWith('[]'); if (each) k = k.slice(0, -2);
  const next = v[k]; const here = path ? path + '.' + k : k;
  if (!each) return walk(next, parts, i + 1, here, out, must);
  if (next === null) return;   // a list that is null by design (standings before a season, pair when there is one team)
  if (!Array.isArray(next)) { out.push({ ok: false, where: here, got: next === undefined ? 'missing' : 'not a list' }); return; }
  next.forEach((item, n) => walk(item, parts, i + 1, `${here}[${n}]`, out, must));
}
function check(fn, obj) {
  return (REQUIRED[fn] || []).map(spec => { const must = spec.endsWith('!'); const p = must ? spec.slice(0, -1) : spec; const hits = []; walk(obj, p.split('.'), 0, '', hits, must); const bad = hits.filter(h => !h.ok);
    return { path: p, notNull: must, ok: !bad.length, checked: hits.length, detail: bad.length ? `${bad[0].where}: ${bad[0].got}${bad.length > 1 ? ` (+${bad.length - 1} more)` : ''}` : null }; });
}
/* nothing in an answer may be '' or undefined */
function strays(v, path, out) { out = out || []; path = path || ''; if (v === '' || v === undefined) out.push(path); else if (Array.isArray(v)) v.forEach((x, i) => strays(x, `${path}[${i}]`, out)); else if (isObj(v)) Object.keys(v).forEach(k => strays(v[k], path ? path + '.' + k : k, out)); return out; }

const RV = {
  version: '0.2.0', config: CFG, today: o => today(o && o.league ? Object.assign({}, o, { league: lkOf(o.league) }) : o), game: byLeague(game), team: byLeague(team), player: byLeague(player), leaders: byLeague(leaders), standings: byLeague(standings), recruits, unrivaled, stories, gameReel: byLeague(gameReel), search,
  useFixtures, isFixtures: () => FX.on, fixtureCases: () => (root.RVFIX ? clone(root.RVFIX.cases) : []),
  follows: { all: readFollows, keys: { teams: 'hw:favs', players: 'hw:v5:players', clubs: 'hw:v5:unrfav', seen: 'hw:v5:storyseen' } },
  fmt: { when, whenDay, stat: fmtStat, name: personName, ordinal, stamp }, stats: { defs: () => COL_ORDER.map(statDef), order: COL_ORDER.slice(), leaderStats: LEADER_STATS.slice() },
  leagues: () => ORDER.map(lk => ({ key: lk, label: LEAGUE_LABEL[lk], gender: genderOf(lk) })),
  required: REQUIRED, check, strays,
  _shape: shape, _util: { searchSplit, pickLogos, photoOf, headshotUrl, clean, clipIndex, clipFromFeed, clipFromPost, teamModel, perGameMargin, cellsFrom, lineFromHub, emptyOf, indexFrom, todayYmd, addDays, EMPTY }
};
root.RV = RV;
})(typeof window !== 'undefined' ? window : globalThis);
