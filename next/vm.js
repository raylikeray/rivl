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
                home and away: team plus {score, record, rank, winner, tbd, conferenceId (ESPN's, college; null for pro teams)}.
                tv: {label, national[], local[]}.  venue: {name, city} or null.
                winChance: always null on a row (Ray, Dec 5: the win chance shows on the game page only).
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
        venue:{name, city, attendance}, tv, officials:[],
        recap: null or {id, league, headline, description, image, published, source} (round 11 F2: ESPN's recap story)}
        header.home/away.recordThen: the record the summary stamped on that side (at the time of the game); .record is
        today's   (no betting line anywhere: the model uses it, no model carries it)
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
     RV.leaders(league, {stat, rookies, limit, season, mode})
       {league, label, season, seasonYear, seasonFinal, stat (stat def), stats:[stat def], rookies, rookiesAvailable,
        mode ('perGame' | 'totals'), modes:[{key, label, available}], seasons:[{year, label, current}] (newest first: exactly
        the seasons ESPN's statistics feed answers for the league), source:{name, basis},
        qualifier:{minGames, minMinutes, text} or null (totals),
        rows:[{rank, player, team, value, text, unit, games, line:{pts, reb, ast, ...}, rookie}]}
       season: a year (2026 = the season ending in 2026) or "2025-26"; leave out for this season. mode 'totals' lists the
       feed's own season totals (rows[].value is the total; rows[].perGame the average beside it). This season per game
       comes from data/leaders.json; past seasons and totals come from the statistics feed (rows also carry total,
       perGame and totals:{stat: total}). A total the feed does not carry (the WNBA has points only) answers error
       {code:'no-totals'}; a season outside the list answers error {code:'not-found'}.
     RV.standings(league, {group})
       {league, label, season, mode, playoffLines[], selectedGroup, groupList:[{id, name, followed}],
        groups:[{id, name, abbr, rows:[{position, team, wins, losses, pct:{value, text}, gamesBehind, home,
        road, conference, last10, streak, pointsFor, pointsAgainst, margin, marginSource, seed, zone, clinch}]}],
        rankings: null or {key, poll, week, date, rows:[{rank, previous, trend, team, record, points, firstPlaceVotes}]} (the AP poll),
        polls:[poll as in rankings] (every poll ESPN's rankings feed carries: college has the AP Top 25, key 'ap', and the
        Coaches Poll, key 'coaches'; pro leagues have none)}
     RV.recruits({cls, gender})
       {gender, genderLabel, cls, classes[], source:{name, url},
        rows:[{rank, name, slug, position, positionRank, height, weight, hometown, school, tier, score,
               status, committed, committedTo:{name, team}, committedOn (when), topSchools[],
               services:[{name, rank, rating}], photo}]}
     RV.search(query)
       Lives in next/search.js (load it after this file). Its answer kinds and shapes are documented at the top
       of that file and in next/SEARCH.md.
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

   ROUND 2 PARITY ADDITIONS (Dec 5 2026). New keys only; every key above keeps its meaning.
     clip      + mp4Vertical (the 1080x1920 upright file or null), sources:[{kind (mp4, hls), shape (upright, wide), width,
                 height, url}] best first. RV.fmt.clipSource(clip, {mode, connection}) picks one by the app's rule: the big
                 upright file on Wi-Fi, the 406x720 upright stream on cellular, slow or data saver; hw:v5:vq forces either.
                 clip.kind and clip.videoKind are for ordering only and are never shown.
     RV.today  + pills:[{key (all, nba, wnba, ncaam, ncaaw), label (All, NBA, WNBA, Men's, Women's), gameCount, liveCount,
                 hasGames, hasLive, dimmed, failed, includes[]}] (counted for every league, whatever league was asked;
                 WNBA includes Unrivaled), leagues[] unchanged,
                 myPlayers:[{player, league, leagueLabel, team (with displayName), state (live, upcoming, idle),
                   live: null or {game (row), line: null or {pts, reb, ast} (only what the scoreboard's leaders show),
                   lineSource}, next: null or {game, day, time, opponent, isHome, channel, text},
                   last: null or {gameId, when, opponent, isHome, result:{won, text}, line:{pts, reb, ast, stl, blk, to,
                   min, fg, tp, ft}, text ("31 PTS, 8 REB, 9 AST")}}]
     RV.game   + plays[].type, kind (shot, freeThrow, rebound, turnover, foul, substitution, timeout, steal, block,
                 jumpBall, period, other), made, three; playFilters:{periods:[{period, label}], kinds, teams:[{side, team}],
                 players:[{player, side}]}; lineups:{home, away: null or {starters:[player], bench:[player],
                 dnp:[{player, reason}], source ('box score' or 'announced')}}; onFloor: null or {home:[player],
                 away:[player], basis} (live only); shots.players:[{playerId, player, name, side, made, attempts,
                 threesMade, threes}], shots.zones:{home:[zone], away:[zone]} with zone {zone, label, made, attempts, pct};
                 injuryImpact:{home, away: {out:[{player, status, pointsPerGame}], listed, pointsOut, teamPoints,
                 scoringLeftPct, text}}; seasonSeries: null or {title, summary, homeWins, awayWins, total, completed,
                 played, left, games:[{id, when, status, home, away, homeScore, awayScore, winner, current}]};
                 matchup: null or {rows:[{key, label, away:{text, value}, home:{text, value}, better}]};
                 winChanceReasons:[{key, favors (home, away or null), text}] (plain sentences; the betting line is used
                 inside the model and never named); winChance.reasons, winChance.pregame {homePct, awayPct},
                 winChance.projected {home, away, margin}. When js/core.js has HW.winChance (model v2) every winChance
                 comes from it (adds final, favorite, basis, confidence, version, margin) and its reasons fill
                 winChanceReasons; otherwise the HW.forecast path answers. seriesChance: null or {homePct, awayPct, game, need, total}
                 (playoffs); officialsDetail:[{name, position}];
                 sections:[{key (summary, box, plays, shots, stats, highlights), label, available}]
     RV.team   + stats: null or {groups:[{key, label, rows:[{key, label, value, text, unit, rank, rankText, tied}]}], ratings:
                 null or {offense, defense, net, pace, basis} (per 100 possessions, worked out), of, rankBasis, source} (ESPN's core team statistics with league ranks); leaders now pts reb ast stl blk tpm
                 fgPct with unit; roster[].stats adds min stl blk fgPct tpPct ftPct, roster[] adds positionLabel,
                 birthplace, college, experience, rookie; splits:[{key, label, text, wins, losses}];
                 news:[{id, headline, description, published (when), image, type}] (read inside the app);
                 sections:[{key (overview, schedule, roster, stats, injuries), label, available}]
     RV.player + bio[] adds country, position, jersey, shoots, debut, highSchool, status, fullName (when they exist);
                 seasonRanks:[stat plus rank, rankText] and seasonRanksLabel (ESPN's league ranks);
                 splits.byOpponent:[{key, label, team, games, stats}]; videos:[clip] (the feed files, then ESPN's own);
                 news:[{id, headline, description, published, image, type}]; next (as in myPlayers), live (game row);
                 sections:[{key (overview, stats, gameLog, bio, videos), label, available}];
                 shotChart:{available, games[], call}
     RV.playerShots(league, id, {games})   (lazy: one summary per game)
       {league, id, hoop, games:[{gameId, when, opponent, isHome, shots, trusted}], list:[shot plus gameId], made, attempts,
        zones:[zone], trusted}
     RV.leaders  stats now also min, dd (double-doubles), td (triple-doubles); rows[].line adds dd, td. Every row, No. 1
                 included, carries player.photo (null only for a college or WNBA player ESPN has no picture of).
     RV.recruits + rankBasis, sourceRanks:{repeated, missing[]}, notCollected[]; rows[] add id, gender, genderLabel, cls,
                 rank (RIVL's 1..N board order, no repeats or gaps), sourceRank (PrepRanks' own), tied, consensusRank,
                 stars (null: not collected), club, flip, region (null), offers:[{name, team}] (committed school or top
                 schools), offersKind, hsStats (null), videos ([]), committedTo.logo
     RV.recruit(id)   id is a row's id ("girls-2028-sydney-douglas") or a name slug ("lewis-uvwo")
       {recruit (recruit row), gender, genderLabel, cls, around:[row] (two either side), sameSchool:[row], source,
        rankBasis, notCollected}
     RV.injuries({league})   league nba, wnba or omitted for both; college answers empty with a note
       {league, label, note, rows:[{player, team, league, leagueLabel, status, statusWord, severity (5 season to 0),
        detail, comment, longComment, date, returnDate, firstSeen, pointsPerGame, history:[{day, status}]}],
        teams:[{team, league, rows, out}], counts:{total, out, doubtful, questionable, probable, followed}, sorts[]}
     RV.watch({feed, limit, page})   pages of `limit` (default 60, at most 200) over the whole library; feed forYou (default), following, top, all, league:<lk>, team:<lk>:<id>, player:<lk>:<id>,
       game:<id>.  {feed, feeds[], clips:[clip plus teams:[team], players:[player], followed], total, page, pageSize, pages,
       nextPage, follows}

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
const FX = { on: false, ready: Promise.resolve(), files: ['index.js', 'data.js', 'today.js', 'game.js', 'team.js', 'player.js', 'search.js', 'espn.js', 'standings.js'] };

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
/* a percentage from made and attempted, one decimal, rounded half up (5 of 13 is 38.5) */
const pct1 = (m, a) => (a > 0 ? Math.round((m * 1000) / a) / 10 : null);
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
/* the zone's short name is asked for on every moment the app shapes: worked out once per zone and hour (it changes
   only when the clocks do), since building a formatter each time was most of Watch's load time */
let zoneMemo = { key: '', value: null };
function zoneLabel() {
  const key = tzOf() + '|' + Math.floor(Date.now() / 36e5);
  if (zoneMemo.key === key) return zoneMemo.value;
  const part = style => { try { return (new Intl.DateTimeFormat('en-US', { timeZone: tzOf(), timeZoneName: style }).formatToParts(new Date()).find(p => p.type === 'timeZoneName') || {}).value || ''; } catch (e) { return ''; } };
  const v = part('shortGeneric') || part('short') || ''; const out = /^(GMT|UTC)?[+-]/.test(v) ? null : (v || null);
  zoneMemo = { key, value: out }; return out;
}
/* round 11: the day turns at midnight on the device clock, as in the app (HW.todayCT) */
let dayMemo = { key: '', value: '' };   // asked for on every moment shaped: worked out once per zone and second
function realToday() { const ms = Date.now(); const key = tzOf() + '|' + Math.floor(ms / 1000); if (dayMemo.key === key) return dayMemo.value;
  const value = ymdIn(new Date(ms)); dayMemo = { key, value }; return value; }
const todayYmd = () => (FX.on && root.RVFIX ? root.RVFIX.anchorDay : realToday());
const nowMs = () => (FX.on && root.RVFIX ? root.RVFIX.nowMs : Date.now());
/* a day's words, kept per day and reference day (formatters are built once, not per call) */
const dpFmt = { wd: new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }), md: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }), mdy: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) };
const dpMemo = new Map();
function dayParts(ymd, ref) {
  const k = ymd + '|' + ref; const hit = dpMemo.get(k); if (hit) return { weekday: hit.weekday, date: hit.date, relative: hit.relative, day: hit.day };
  const noon = new Date(ymd + 'T12:00:00Z');
  const weekday = dpFmt.wd.format(noon);
  const date = (ymd.slice(0, 4) !== ref.slice(0, 4) ? dpFmt.mdy : dpFmt.md).format(noon);
  const relative = ymd === ref ? 'Today' : ymd === addDays(ref, 1) ? 'Tomorrow' : ymd === addDays(ref, -1) ? 'Yesterday' : null;
  const out = { weekday, date, relative, day: relative || `${weekday}, ${date}` };
  if (dpMemo.size > 2000) dpMemo.clear();
  dpMemo.set(k, out);
  return { weekday, date, relative, day: out.day };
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
  pf: ['PF', 'Fouls', 'num'], pm: ['+/-', 'Plus/minus', 'plusminus'], dd: ['DD', 'Double-doubles', 'count'], td: ['TD', 'Triple-doubles', 'count']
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
  if (unit === 'pct') return (Math.round(+v * 10 + 1e-9) / 10).toFixed(1) + '%';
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
  return { gp: num(s.gp), min: num(s.min), pts: num(s.pts), reb: num(s.reb), ast: num(s.ast), stl: num(s.stl), blk: num(s.blk), to: num(s.to), fg: ma(s.fgm, s.fga), fgPct: num(s.fg), tp: ma(s.tpm, s.tpa), tpPct: num(s.tp), tpm: num(s.tpm), ft: ma(s.ftm, s.fta), ftPct: num(s.ft), pf: num(s.pf), dd: num(s.dd), td: num(s.td) };
}

/* ---------- leagues and teams ---------- */
const LEAGUE_LABEL = { nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college", unrivaled: 'Unrivaled' };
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
/* round 12 audit m8: ESPN's team ids for the pros never change, and some feeds (the injury report) send only the id and
   the name. With the league's team list not loaded yet, the abbreviation (and so the logo address) comes from this map,
   copied from ESPN's own team lists (next/fixtures/index.js). WNBA: only the ids those lists confirm. */
const PRO_ABBR = {
  nba: { 1: 'ATL', 2: 'BOS', 3: 'NO', 4: 'CHI', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET', 9: 'GS', 10: 'HOU', 11: 'IND', 12: 'LAC', 13: 'LAL', 14: 'MIA', 15: 'MIL',
    16: 'MIN', 17: 'BKN', 18: 'NY', 19: 'ORL', 20: 'PHI', 21: 'PHX', 22: 'POR', 23: 'SAC', 24: 'SA', 25: 'OKC', 26: 'UTAH', 27: 'WSH', 28: 'TOR', 29: 'MEM', 30: 'CHA' },
  wnba: { 9: 'NY', 17: 'LV' },
};
function teamModel(L, b, ctx) {
  if (!b || b.id == null || b.id === '') return null;
  const id = String(b.id); const ix = (ctx && ctx.idx && ctx.idx[L.key] && ctx.idx[L.key].byId[id]) || {};
  const abbr = b.abbr || ix.abbr || (PRO_ABBR[L.key] && PRO_ABBR[L.key][id]) || null, college = /^ncaa/.test(L.key);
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
  return Object.assign(t, { conferenceId: s.conf != null && s.conf !== '' ? String(s.conf) : null, score: has(s.score) ? +s.score : null, record: str(s.rec), rank: s.rank || null, winner: !!(final && (s.winner || (has(s.score) && has(other.score) && +s.score > +other.score))), tbd: open });
}
function chanceFrom(f) {
  if (!f || !isFinite(f.pHome)) return null; const h = Math.min(99, Math.max(1, Math.round(f.pHome * 100)));
  return { homePct: h, awayPct: 100 - h, unit: 'pct', live: !!f.live, source: 'rivl', basis: f.source === 'elo' ? 'ratings' : 'margin' };
}
/* The model's win chance (HW.winChance, js/core.js v2) on RV's existing fields. Feature-detected: without it, the old path
   (HW.forecast) answers. Its reasons never name the betting line; RV keeps them as {key, favors, text}. */
const hasWC = () => typeof HW.winChance === 'function';
function wcModel(L, g, fctx, opts) {
  if (!hasWC() || !fctx) return null; let w; try { w = HW.winChance(L, g, fctx, opts); } catch (e) { w = null; }
  if (!w || !isFinite(w.homePct)) return null;
  return { homePct: w.homePct, awayPct: w.awayPct, unit: 'pct', live: !!w.live, final: !!w.final, source: 'rivl', basis: str(w.basis), favorite: w.favorite || null, confidence: str(w.confidence), version: w.version || 2, margin: isFinite(w.margin) ? round1(w.margin) : null,
    reasons: (w.reasons || []).filter(r => r && r.text).map(r => ({ key: str(r.key), favors: r.side || null, text: String(r.text) })) };
}
/* ---------- the win chance: one source ----------
   Ray, Dec 5: the win chance shows on the game page only; no row or card carries a percent (FotMob's rows have none), and
   Games makes no request per game for it. A game's chance is HW.winChance over three inputs: the day's forecast context
   (forecastCtxFor), ESPN's pregame number and the line. The last two are kept here per game (first write wins for ten
   minutes, filled from the game summary), and chanceOf is the one function that turns them into the number, so the
   percent, its reasons and the projected score agree, and any surface that shows a chance later reads the same one. */
const XC = new Map(); const XC_MS = 10 * 60000;
const xcKey = (L, g) => L.key + ':' + g.id;
const xcHit = (L, g) => { const h = XC.get(xcKey(L, g)); return h && nowMs() - h.t < XC_MS ? h.v : null; };
function xcPut(L, g, ex) { const hit = xcHit(L, g); if (hit) return hit; const v = { espn: ex && ex.espn != null && isFinite(ex.espn) ? +ex.espn : null, odds: (g && g.odds) || (ex && ex.odds) || null }; XC.set(xcKey(L, g), { t: nowMs(), v }); return v; }
/* keep a game's inputs from its summary (ESPN's predictor and pickcenter, read by HW.forecastExtras) */
function chanceInputs(L, g, summary) { if (g && g.id && !g.tbd && !xcHit(L, g)) xcPut(L, g, summary && typeof HW.forecastExtras === 'function' ? HW.forecastExtras(summary, g) : null); }
/* the one function that makes a game's chance from its kept inputs (the line is always the kept one) */
function chanceOf(L, g, fctx) { if (!fctx || !g || g.tbd) return null; const ex = xcHit(L, g) || xcPut(L, g, null); return wcModel(L, Object.assign({}, g, { odds: null }), fctx, ex); }
function forecastOf(L, g, fctx) { const ex = xcHit(L, g) || xcPut(L, g, null); return HW.forecast(L, Object.assign({}, g, { odds: null }), fctx, ex); }

/* ESPN puts a "series" on every NBA game: the regular season's head to head ("MEM leads series 1-0") as well as a playoff
   series. Only a playoff series is a series a game belongs to; the season's meetings are the game page's Head to head. */
function playoffSeries(g) {
  const s = g && g.series; if (!s) return false;
  if (/regular season|season series/i.test(String(s.title || ''))) return false;
  return g.stype === 3 || /playoff|round|semifinal|final|series/i.test(String(s.title || '')) && g.stype !== 2;
}
shape.gameRow = function (L, g, ctx, fctx) {
  const status = statusOf(g); const final = status === 'final'; const start = when(g.date, { timeTbd: g.timeValid === false });
  const statusText = g.off ? g.off : status === 'live' ? (g.detail || 'Live') : final ? HW.finalWord(g) : (start && start.time ? start.time : 'Time TBD');
  const winChance = null;   // the game page only (Ray, Dec 5)
  const shown = status === 'live' || final || ((status === 'delayed' || status === 'suspended') && (g.period || 0) > 0);
  const home = sideModel(L, g.home, g.away, final, ctx, shown), away = sideModel(L, g.away, g.home, final, ctx, shown);
  return { id: String(g.id), league: L.key, leagueLabel: LEAGUE_LABEL[L.key], status, statusText,
    clock: status === 'live' ? { period: g.period || null, periodLabel: g.period ? perLabel(L, g.period) : null, display: str(g.clock), text: g.detail || 'Live' } : null,
    start, home, away, neutral: !!g.neutral, conferenceGame: !!g.confGame, note: str(g.note),
    series: playoffSeries(g) ? { title: str(g.series.title), summary: str(g.series.summary), game: g.series.game || null, homeWins: g.series.hw, awayWins: g.series.aw, total: g.series.total || null, done: !!g.series.done, playoff: true } : null,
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
  return withSources({ id: 'v' + c.id, kind, videoKind: vk, playKind: pk, title: c.t, duration: c.d || 20, mp4: `${CDN}16x9/${c.u}/${file}.mp4`, hls, vertical: !!hls, poster: c.th || `${CDN}common/${c.u}/${file}.jpg`,
    at: when(c.ts), league: c.lk, gameId: c.e ? String(c.e) : null, teamIds: (c.tm || []).map(String), playerIds: (c.a || []).map(String), clutch: !!c.cl, gameWinner: !!c.gw, swing: c.w == null ? null : c.w, caption: null, mp4Vertical: null, sources: [] });
}
function clipFromPost(p) {
  const kind = REEL.test(p.title) || (p.k === 'Final Game Highlight' && (p.dur || 0) > 45) ? 'reel' : TALK.test(p.k || '') ? 'talk' : 'play';
  const m = WSC.exec(p.url || ''); const hls = m && kind !== 'talk' ? `${VERT}${m[1]}/${m[2]}/playlist.m3u8` : null;
  return withSources({ id: 'v' + p.id, kind, videoKind: kind, playKind: null, title: p.title, duration: p.dur || 30, mp4: p.url, hls, vertical: !!hls, poster: p.thumb || null, at: when(p.ts), league: p.lk, gameId: null,
    teamIds: (p.teams || []).map(String), playerIds: (p.aths || []).map(String), clutch: false, gameWinner: false, swing: null, caption: null, mp4Vertical: null, sources: [] });
}
function clipFromSummary(v, lk, gameId) {
  const s = ((v || {}).links || {}).source || {}; const url = (s.mp4 && s.mp4.href) || (s.HD && s.HD.href) || s.href || (s.full && s.full.href) || '';
  if (!url || !v.headline || v.premium) return null;
  const title = String(v.headline), dur = +v.duration || 30, type = String((v.tracking || {}).coverageType || '');
  const kind = REEL.test(title) || (type === 'Final Game Highlight' && dur > 45) ? 'reel' : TALK.test(type) ? 'talk' : 'play';
  const h = s.HLS && s.HLS['9x16'] && s.HLS['9x16'].href; const m = WSC.exec(url); const hls = kind === 'talk' ? null : (h ? String(h) : m ? `${VERT}${m[1]}/${m[2]}/playlist.m3u8` : null);
  return withSources({ id: 'v' + v.id, kind, videoKind: kind, playKind: kind === 'play' ? (titleKind(title) || null) : null, title, duration: dur, mp4: url, hls, vertical: !!hls, poster: str(v.thumbnail), at: when(v.originalPublishDate || v.lastModified),
    league: lk, gameId: gameId == null ? null : String(gameId), teamIds: [], playerIds: [], clutch: false, gameWinner: false, swing: null, caption: null, mp4Vertical: null, sources: [] });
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
/* ESPN's shot coordinates are feet across the court (x, the hoop at 25) and feet out from the rim's line (y, the rim at 0,
   the baseline at about -5). HOOP is where the rim sits on a half court measured from the baseline, for charts; RIM is the
   rim in ESPN's own frame, for distances. A shot with no real location comes as a huge sentinel number and is kept as a
   shot (it counts) with no place (x and y null). */
const HOOP = { x: 25, y: 5.25 }, RIM = { x: 25, y: 0 };
/* the three-point line from the rim: the arc, and the straight corner lines (distance across) */
const ARC = { nba: [23.75, 22], wnba: [22.15, 22], ncaam: [22.15, 21.65], ncaaw: [22.15, 21.65], unrivaled: [22.15, 22] };
const AT_RIM = /\b(dunk|layup|lay-up|tip|tip-in|putback|put back|alley oop|finger roll)\b/i;
function shotZone(three, x, y, dist, kindText) {
  if (three) return 'three';
  if ((dist != null && dist <= 4) || AT_RIM.test(kindText || '')) return 'rim';
  if (x != null && y != null && Math.abs(x - 25) <= 8 && y <= 13.75) return 'paint';
  if (x == null && dist != null && dist <= 8) return 'paint';
  return 'mid';
}
/* a three: ESPN says so on a make (scoreValue 3) and usually in the text ("three point"); a miss is often only
   "misses 25-foot running jump shot", so its distance decides, against the league's line */
function isThree(p, txt, x, y, dist, said, L) {
  if (+p.scoreValue === 3 || /three point|3-pt|3pt/i.test(txt)) return true;
  if (/two point/i.test(txt) || +p.scoreValue === 2) return false;
  const [arc, corner] = ARC[L && L.key] || ARC.nba;
  if (dist != null) return dist >= arc - 0.25 || (x != null && Math.abs(x - 25) >= corner - 0.25 && y != null && y <= 9);
  return said != null && said >= Math.ceil(arc);
}
function shotsFrom(plays, g, L) {
  const out = [];
  (plays || []).forEach(p => {
    const txt = String(p.text || ''), c = p.coordinate, kind = String((p.type && p.type.text) || '');
    if (!p.shootingPlay) return;
    if (/free throw/i.test(txt) || /free throw/i.test(kind)) return;
    let x = c && isFinite(+c.x) ? +c.x : null, y = c && isFinite(+c.y) ? +c.y : null;
    if (x == null || y == null || Math.abs(x) > 100 || Math.abs(y) > 100) { x = null; y = null; }   // no location
    else if (y > 47) { x = 50 - x; y = 94 - y; }
    const tid = p.team && String(p.team.id); const dm = /(\d+)-foot/i.exec(txt);
    const blk = /^(.+?)\s+blocks\s+(.+?)\s*'s?\s/i.exec(txt); const who = blk ? [null, blk[2]] : /^(.+?)\s+(makes|misses)\b/i.exec(txt);
    const dist = x != null ? Math.hypot(x - RIM.x, y - RIM.y) : null, said = dm ? +dm[1] : null;
    const three = isThree(p, txt, x, y, dist, said, L);
    out.push({ x, y, made: !!p.scoringPlay || /\bmakes\b/i.test(txt), three, side: tid === g.home.id ? 'home' : tid === g.away.id ? 'away' : null,
      playerId: (p.participants && p.participants[0] && p.participants[0].athlete && String(p.participants[0].athlete.id)) || null,   // the shooter, a blocked shot too
      name: who ? who[1] : null, period: (p.period && p.period.number) || null, clock: (p.clock && p.clock.displayValue) || null, distance: dist == null ? (said != null ? said : null) : round1(dist), said,
      zone: shotZone(three, x, y, dist == null ? said : dist, `${kind} ${txt}`), kind: kind || null, playId: p.id != null ? String(p.id) : null, blocked: !!blk });
  });
  if (!out.length) return null;
  const known = out.filter(s => s.said != null && s.x != null); let trusted = true;
  if (known.length >= 3) { const errs = known.map(s => Math.abs(s.distance - s.said)).sort((a, b) => a - b); trusted = errs[Math.floor(errs.length / 2)] <= 4; }
  out.forEach(s => { delete s.said; });
  return { trusted, hoop: HOOP, frame: 'rim', list: out };
}
const TEAM_STAT_ORDER = ['fieldGoalsMade-fieldGoalsAttempted', 'fieldGoalPct', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'threePointFieldGoalPct', 'freeThrowsMade-freeThrowsAttempted', 'freeThrowPct', 'totalRebounds', 'offensiveRebounds', 'defensiveRebounds', 'assists', 'steals', 'blocks', 'turnovers', 'turnoverPoints', 'fastBreakPoints', 'pointsInPaint', 'fouls', 'largestLead'];
const TEAM_STAT_LABEL = { 'fieldGoalsMade-fieldGoalsAttempted': 'Field goals', fieldGoalPct: 'Field goal %', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted': 'Three-pointers', threePointFieldGoalPct: 'Three-point %', 'freeThrowsMade-freeThrowsAttempted': 'Free throws', freeThrowPct: 'Free throw %', totalRebounds: 'Rebounds', offensiveRebounds: 'Offensive rebounds', defensiveRebounds: 'Defensive rebounds', assists: 'Assists', steals: 'Steals', blocks: 'Blocks', turnovers: 'Turnovers', turnoverPoints: 'Points off turnovers', fastBreakPoints: 'Fast break points', pointsInPaint: 'Points in the paint', fouls: 'Fouls', largestLead: 'Largest lead' };
const PCT_OF = { fieldGoalPct: 'fieldGoalsMade-fieldGoalsAttempted', threePointFieldGoalPct: 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', freeThrowPct: 'freeThrowsMade-freeThrowsAttempted' };
function teamStatRows(d, g) {
  const sides = (d.boxscore && d.boxscore.teams) || []; const of = s => { const t = sides.find(x => x.team && String(x.team.id) === s.id); const m = {}; ((t && t.statistics) || []).forEach(x => { m[x.name] = x; }); return m; };
  const H = of(g.home), A = of(g.away);
  return TEAM_STAT_ORDER.filter(k => H[k] || A[k]).map(k => {
    const unit = /Pct$/.test(k) ? 'pct' : /-/.test(k) ? 'made-att' : 'num';
    /* ESPN sends a game's percentages as whole numbers ("38" for 5-13): work each one out from made and attempted */
    const ma = PCT_OF[k]; const v = (x, S) => { if (!x) return { value: null, text: null }; const raw = x.displayValue; let value = unit === 'made-att' ? (/^\d+-\d+$/.test(String(raw)) ? String(raw) : null) : num(raw);
      const m = ma && S[ma] && /^(\d+)-(\d+)$/.exec(String(S[ma].displayValue || '')); if (m && +m[2] > 0) value = pct1(+m[1], +m[2]); return { value, text: fmtStat(value, unit) }; };
    return { key: k.replace(/Made-.*$/, '').replace(/^totalRebounds$/, 'rebounds'), label: TEAM_STAT_LABEL[k], unit, home: v(H[k], H), away: v(A[k], A) };
  });
}
const LEAD_KEY = { points: 'pts', rebounds: 'reb', assists: 'ast' };
/* Round 12: the league injury feed (site/v2/.../injuries) sends each athlete with NO id, only a player link
   (".../player/_/id/4397020/luguentz-dort") and a headshot (".../players/full/4397020.png"). Every row was dropped for want
   of an id, so Leagues > Injuries read "No injuries reported". The id comes from the link, else the headshot. */
const ID_IN = [/\/id\/(\d+)(?:\/|$)/, /\/players\/full\/(\d+)\.png/];
function athleteId(a) {
  if (!a) return null; if (a.id != null && a.id !== '') return String(a.id);
  const urls = (a.links || []).map(l => l && l.href).concat([a.headshot && a.headshot.href, a.$ref, a.uid && String(a.uid).replace(/.*~a:(\d+).*/, '/id/$1/')]).filter(Boolean);
  for (const u of urls) for (const re of ID_IN) { const m = re.exec(String(u)); if (m) return m[1]; }
  return null;
}
function injuryRow(L, x, ctx, ppg) {
  const a0 = x.athlete || {}; const aid = athleteId(a0); const a = aid && a0.id == null ? Object.assign({}, a0, { id: aid }) : a0; const det = x.details || {};
  return { player: playerMini(L, a, ctx), status: str(x.status) || str(x.type && x.type.description), detail: [det.side && det.side !== 'Not Specified' ? det.side : '', det.type || ''].filter(Boolean).join(' ') || null, comment: str(x.shortComment),
    date: when(x.date), returnDate: whenDay(det.returnDate), pointsPerGame: a.id != null && ppg && ppg[String(a.id)] != null ? ppg[String(a.id)] : null };
}
const ppgMap = (hub, lk) => { const m = {}; (((hub && hub.leagues && hub.leagues[lk]) || {}).players || []).forEach(p => { if (p.s && p.s.pts != null) m[String(p.id)] = p.s.pts; }); return m; };
shape.game = function (L, id, d, x) {
  const ctx = x.ctx; const hc = d && d.header && d.header.competitions && d.header.competitions[0];
  if (!hc) return emptyOf('game', { league: L.key, id: String(id) }, 'feed', 'The game feed did not answer.');
  const ev = { id, competitions: [Object.assign({}, hc, { venue: d.gameInfo && d.gameInfo.venue, status: hc.status, broadcasts: hc.broadcasts, geoBroadcasts: hc.geoBroadcasts })], date: hc.date, status: hc.status, season: d.header.season, pickcenter: d.pickcenter };
  const g = HW.parseEvent(ev, L); if (!g.date || isNaN(new Date(g.date))) g.date = new Date(nowMs()).toISOString();
  if (!g.note && d.header && d.header.gameNote) g.note = String(d.header.gameNote);   // "NBA Cup - Quarterfinals": the summary's header can carry it here; RV.game also asks the day's scoreboard
  x.g = g;   // the parity pass (PX.game) reads the parsed event
  /* a stuck status clock: the latest play carries the real one (same rule as the app's game page) */
  if (g.state === 'in' && !/HALFTIME|END_PERIOD/.test(g.status || '')) {
    const lp = (d.plays || []).slice(-1)[0], pp = lp && lp.period && lp.period.number, pc = lp && lp.clock && lp.clock.displayValue;
    if (pp && pc && pp >= (g.period || 0) && !/^0{1,2}(?::00)?(?:\.0)?$/.test(pc)) { const ord = n => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`), reg = L.periods === 2 ? 2 : 4; g.detail = HW.prettyDetail(pp > reg ? `${pc} - ${pp - reg > 1 ? pp - reg : ''}OT` : `${pc} - ${ord(pp)}`, L, g.status); g.period = pp; g.clock = pc; }
  }
  const header = shape.gameRow(L, g, ctx, null);
  /* round 11 F2: each side's record as this summary stamps it, the record at the time of the game (the header's own record
     is moved to today's below, currentRecords); For you's past recaps print this one, or none */
  ['home', 'away'].forEach(s => { if (header[s]) header[s].recordThen = header[s].record || null; });
  const recap = recapOf(L, d.article, id);
  /* round 6, stream AC: timeouts left per team (ESPN's summary header, live games), for the game page header */
  if (hc.timeoutsAvailable !== false && header.status === 'live') { const tq = s => { const c = (hc.competitors || []).find(x => x.homeAway === s); return c && c.timeoutsRemaining != null && isFinite(+c.timeoutsRemaining) ? { left: +c.timeoutsRemaining, used: +c.timeoutsUsed || 0 } : null; };
    const ta = tq('away'), th = tq('home'); if (ta && th) { const total = L.key === 'nba' ? Math.max(7, ta.left, th.left) : Math.max(ta.left + ta.used, th.left + th.used, ta.left, th.left); header.timeouts = { away: { left: ta.left, total }, home: { left: th.left, total } }; }   /* round 10: NBA always 7 slots (left + used shrank as the game went on); other leagues give fewer timeouts, so their slots come from the game */
    /* round 10: team fouls this period, fouls to give and the bonus, from the same competitors */
    const fo = s => { const c = (hc.competitors || []).find(x => x.homeAway === s), f = c && c.fouls; if (!f) return null; const n = v => (v != null && isFinite(+v) ? +v : null);
      return { current: n(f.teamFoulsCurrent), toGive: n(f.foulsToGive), bonus: f.bonusState && f.bonusState !== 'NONE' ? String(f.bonusState) : null }; };
    const fa = fo('away'), fh = fo('home'); if (fa && fh) header.fouls = { away: fa, home: fh }; }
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
  if (!winChance && g.state !== 'post' && x.fctx && !g.tbd && !hasWC()) { try { winChance = chanceFrom(forecastOf(L, g, x.fctx)); if (winChance) winChance.series = null; } catch (e) { winChance = null; } }
  if (!winChance && d.predictor && d.predictor.homeTeam && num(d.predictor.homeTeam.gameProjection) != null) { const h = Math.round(num(d.predictor.homeTeam.gameProjection)); winChance = { homePct: h, awayPct: 100 - h, unit: 'pct', live: false, source: 'espn', basis: 'predictor', series: null }; }
  header.winChance = winChance ? { homePct: winChance.homePct, awayPct: winChance.awayPct, unit: 'pct', live: winChance.live, source: winChance.source, basis: winChance.basis } : null;
  header.hasHighlights = !reel.empty;
  const gi = d.gameInfo || {};
  return { league: L.key, id: String(id), header, lineScore, leaders: { basis: g.state === 'pre' ? 'season' : 'game', home: leadOf(g.home), away: leadOf(g.away) }, box, plays,
    shots: g.state === 'pre' ? null : shotsFrom(d.plays, g, L), teamStats: teamStatRows(d, g), injuries: { home: injOf(g.home), away: injOf(g.away) },
    highlights: [...(reel.reel ? [reel.reel] : []), ...reel.clips], winChance,
    venue: header.venue ? { name: header.venue.name, city: header.venue.city, attendance: num(gi.attendance), capacity: num(gi.venue && gi.venue.capacity) } : null, tv: header.tv,
    officials: (gi.officials || []).map(o => str(o.displayName || o.fullName)).filter(Boolean), recap,
    empty: false, error: null, updatedAt: stamp(x.fetchedAt, 'ESPN game summary') };
};
/* round 11 F2: the game's recap story, the summary's own `article` when ESPN types it a recap of this game (the summary's
   `news` list is the league's latest, not this game's, so it is never read for this). {id, headline, description, image,
   published, source}; a story with no id or headline is left out. ESPN starts some recap texts with a dash (an em dash);
   it is taken off. */
function recapOf(L, a, gameId) {
  if (!a || a.id == null || !a.headline || !/recap/i.test(String(a.type || '')) || (a.gameId != null && String(a.gameId) !== String(gameId))) return null;
  const dash = t => (t == null ? null : String(t).replace(/^[\s\u2014\u2013-]+/, '').replace(/\s*[\u2014\u2013]\s*/g, ', ').trim() || null);
  const img = (a.images || []).find(i => i && i.url && !/\.gif(\?|$)/i.test(i.url));
  return { id: String(a.id), league: L.key, headline: dash(a.headline), description: dash(a.description), image: img ? String(img.url) : null, published: when(a.published || a.lastModified), source: str(a.source) };
}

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
/* every college poll the rankings feed carries (HW.polls): the AP Top 25 and the Coaches Poll, each {key, poll, week, date, rows} */
/* A poll prints each team's record as of the week it was voted, so a Monday poll reads 5-3 for a team that has played
   twice since. record is the team's current overall record, the one Games, the game page and the team page print (the
   standings with tonight's finals laid over them, or the poll's own when it has more games); pollRecord is the poll's,
   for a screen that wants to show it, labelled as at poll time. byId: team id to "W-L". */
function pollModels(L, pl, ctx, byId) {
  return (Array.isArray(pl) ? pl : pl ? [pl] : []).filter(p => p && (p.ranks || []).length).map(p => ({ key: str(p.key), poll: str(p.name), week: str(p.week), date: str(p.date),
    rows: p.ranks.map(r => { const team = teamModel(L, r.team, ctx); const at = str(r.rec); const now = team && byId ? byId[team.id] || null : null;
      return { rank: r.rank, previous: r.prev || null, trend: str(r.trend) === '-' ? null : str(r.trend), team, record: newerRecord(at, now), pollRecord: at, recordSource: now && newerRecord(at, now) === now && now !== at ? 'current' : 'poll', points: r.pts == null ? null : r.pts, firstPlaceVotes: r.first || null }; }) }));
}
const recordsOf = st => { const out = {}; ((st && st.groups) || []).forEach(g => (g.rows || []).forEach(r => { const id = r.id != null ? r.id : r.team && r.team.id; const w = r.w != null ? r.w : r.wins, l = r.l != null ? r.l : r.losses; if (id != null && w != null && l != null) out[String(id)] = `${w}-${l}`; })); return out; };
/* M11: a conference table is ranked by conference record, as ESPN ranks it. ESPN's own place for each team (playoffSeed)
   carries its tiebreaks, so it decides whenever every row has one and it never puts a worse conference record above a
   better one; otherwise the rows are ordered by conference win share, then conference wins, then ESPN's place, then the
   overall record. Rows are re-numbered (pos) in place, so the team page's "1st in the ACC" reads the same table. */
const confRec = r => { const m = /^(\d+)-(\d+)/.exec(String(r.conf || r.conference || '')); return m ? { w: +m[1], l: +m[2] } : { w: 0, l: 0 }; };
const confPct = r => { const c = confRec(r); return c.w + c.l ? c.w / (c.w + c.l) : null; };
function confOrder(L, st) {
  if (!st || !st.groups || !L || L.standingsMode !== 'conferences' || st.confOrdered) return st;
  st.groups.forEach(g => {
    const rows = g.rows || []; if (!rows.length) return;
    const seeded = rows.every(r => r.seed) && new Set(rows.map(r => r.seed)).size === rows.length;
    const bySeed = rows.slice().sort((a, b) => a.seed - b.seed);
    const agrees = seeded && bySeed.every((r, i) => i === 0 || confPct(bySeed[i - 1]) == null || confPct(r) == null || confPct(bySeed[i - 1]) >= confPct(r));
    const pctAll = r => (r.w + r.l ? r.w / (r.w + r.l) : 0);
    const sorted = agrees ? bySeed : rows.slice().sort((a, b) => ((confPct(b) == null ? -1 : confPct(b)) - (confPct(a) == null ? -1 : confPct(a))) || (confRec(b).w - confRec(a).w) || ((a.seed || 99) - (b.seed || 99)) || (pctAll(b) - pctAll(a)));
    sorted.forEach((r, i) => { r.pos = i + 1; }); g.rows = sorted;
  });
  st.confOrdered = true; return st;
}
shape.standings = function (L, st, pl, opts, ctx) {
  if (!st || !st.groups || !st.groups.length) return emptyOf('standings', { league: L.key, label: LEAGUE_LABEL[L.key] }, st ? null : 'feed', st ? null : 'The standings feed did not answer.');
  confOrder(L, st); const recs = recordsOf(st);
  const groups = st.groups.map(g => ({ id: slug(g.name), name: g.name, abbr: str(g.abbr), rows: g.rows.map(r => standingRow(L, r, ctx)) }));
  const want = opts && opts.group ? slug(opts.group) : null; const shown = want ? groups.filter(g => g.id === want || slug(g.abbr) === want) : groups;
  return { league: L.key, label: LEAGUE_LABEL[L.key], season: str(st.season), mode: L.standingsMode, playoffLines: L.playoffLine || [], selectedGroup: want && shown.length ? shown[0].id : null,
    groupList: groups.map(g => ({ id: g.id, name: g.name, followed: g.rows.some(r => r.team && r.team.followed) })), groups: shown,
    rankings: pollModels(L, pl, ctx, recs).find(p => p.key === 'ap') || pollModels(L, pl, ctx, recs)[0] || null, polls: pollModels(L, pl, ctx, recs),
    /* off season: the last completed season's final table (FotMob shows it until the new season starts) */
    seasonFinal: !!st.final, finalYear: st.final ? st.finalYear || null : null,
    empty: !shown.length, error: null, updatedAt: stamp(null, 'ESPN standings') };
};
/* The seasons to read when this season's table is empty (the WNBA from October to May): the WNBA names a season by its
   calendar year, so in December the last completed one is this year's and from January last year's */
function finalSeasons(L, now) {
  const d = now ? new Date(now) : new Date(); const y = d.getUTCFullYear();
  return L.key === 'wnba' ? [y, y - 1] : [HW.seasonYear() - 1];
}
async function lastFinalTable(L) {
  for (const y of finalSeasons(L)) {
    const p = await soft(HW.standings(L, y), 12000);
    if (p && (p.groups || []).some(g => (g.rows || []).length)) return Object.assign(p, { final: true, finalYear: y });
  }
  return null;
}
function hubTeamPlayers(hub, L, abbr) { return (((hub && hub.leagues && hub.leagues[L.key]) || {}).players || []).filter(p => abbr && String(p.team || '').toUpperCase() === String(abbr).toUpperCase()); }
function lastBlock(row, teamId) { const res = resultFor(row, teamId); if (!res) return null; const opp = row.home.id === String(teamId) ? row.away : row.home; return { game: row, won: res.won, text: res.text, opponent: opp, hasHighlights: row.hasHighlights === true }; }
shape.team = function (L, id, raw, ctx) {
  id = String(id); const roster = raw.roster, sched = raw.sched, st = confOrder(L, raw.standings); const t0 = (roster && roster.team) || (sched && sched.team);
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
    logRows.push({ gameId: String(e.eventId), when: when(ev.gameDate), seasonType: str(stp.displayName), opponent: opp, isHome: !/^(@|at)$/i.test(String(ev.atVs || '').trim()), result: str(ev.gameResult), score: str(ev.score), homeScore: num(ev.homeTeamScore), awayScore: num(ev.awayTeamScore), stats: cellsFrom(gl.labels, e.stats) }); })); });
  logRows.sort((x, y) => Date.parse((y.when || {}).iso || 0) - Date.parse((x.when || {}).iso || 0));
  const reg = logRows.filter(r => !/post|play/i.test(r.seasonType || ''));
  /* r3 (a): the season line is the freshest one: when this season's game log has more games than the overview counted
     (ESPN's overview runs a game behind), the averages are worked out from the log. Every screen reads this one line
     (player page, Search, the team's Top players), so they always agree. */
  if (seasonAverages) { const gpS = seasonAverages.stats.find(x => x.key === 'gp'); const have = gpS && isFinite(+gpS.value) ? +gpS.value : null; const lab = String(seasonAverages.season || '');
    const mine = reg.filter(r => r.stats && (!lab || !r.seasonType || String(r.seasonType).includes(lab)));
    if (have != null && mine.length > have) { const fresh = Object.assign(averageRows(mine), { gp: mine.length });
      seasonAverages.stats = seasonAverages.stats.map(x => (fresh[x.key] != null && x.key in fresh ? statObj(x.key, fresh[x.key]) : x)); seasonAverages.fromLog = true; } }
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
const LEADER_STATS = ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm', 'fgPct', 'tpPct', 'ftPct', 'min', 'dd', 'td'];   // min, dd and td were the old Stats screen's boards
const HUB_KEY = { pts: 'pts', reb: 'reb', ast: 'ast', stl: 'stl', blk: 'blk', tpm: 'tpm', fgPct: 'fg', tpPct: 'tp', ftPct: 'ft', min: 'min', dd: 'dd', td: 'td' };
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

/* ---------- leaders from ESPN's statistics feed: past seasons and season totals ----------
   site.web.api.espn.com/apis/common/v3/sports/basketball/<league>/statistics/byathlete answers any season the league has
   (season = the year the season ends, seasontype 2 = regular season) with each player's averages AND totals, so a total is
   always the feed's own number, never an average times games. sort = <category>.<name>:desc. isqualified=true applies
   ESPN's own minimums for that stat (per-game and percentage lists); totals lists take every player. */
const LEADER_FEED = {
  pts: { avg: 'offensive.avgPoints', total: 'offensive.points' }, reb: { avg: 'general.avgRebounds', total: 'general.rebounds' },
  ast: { avg: 'offensive.avgAssists', total: 'offensive.assists' }, stl: { avg: 'defensive.avgSteals', total: 'defensive.steals' },
  blk: { avg: 'defensive.avgBlocks', total: 'defensive.blocks' }, tpm: { avg: 'offensive.avgThreePointFieldGoalsMade', total: 'offensive.threePointFieldGoalsMade' },
  min: { avg: 'general.avgMinutes', total: 'general.minutes' }, fgPct: { avg: 'offensive.fieldGoalPct' }, tpPct: { avg: 'offensive.threePointFieldGoalPct' },
  ftPct: { avg: 'offensive.freeThrowPct' }, dd: { avg: 'general.doubleDouble' }, td: { avg: 'general.tripleDouble' },
};
/* The first season the feed answers in full, per league (checked 2026-12-05 by asking the feed season by season: the NBA
   has 12 to 14 stray players for 1992 and 1993 and nothing before, so 1994 (1993-94) is its first full season; the WNBA
   starts with its first season, 1997; men's college 2002 (2001-02); women's college 2010 (2009-10)). Every season from
   these to the current one answers. */
const LEADER_FIRST = { nba: 1994, wnba: 1997, ncaam: 2002, ncaaw: 2010 };
/* totals the feed carries, per league (its category names, checked 2026-12-05): the WNBA feed has points only */
const FEED_TOTALS = { nba: ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm', 'min'], wnba: ['pts'], ncaam: ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm', 'min'], ncaaw: ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm', 'min'] };
const SPLIT_YEAR = { nba: true, wnba: false, ncaam: true, ncaaw: true };   // "2025-26" or "2026"
const seasonLabel = (lk, y) => (SPLIT_YEAR[lk] ? `${y - 1}-${String(y).slice(2)}` : String(y));
/* the season picker: exactly the seasons the feed answers, newest first */
function leaderSeasons(lk, currentYear) {
  const first = LEADER_FIRST[lk]; if (!first || !currentYear) return [];
  const out = []; for (let y = currentYear; y >= first; y--) out.push({ year: y, label: seasonLabel(lk, y), current: y === currentYear });
  return out;
}
/* a season asked for as 2026, "2026" or "2025-26" */
function seasonYear(v) { if (v == null || v === '' || v === 'current') return null; const s = String(v).trim(); let m = /^(\d{4})-(\d{2})$/.exec(s); if (m) return +m[1] + 1; m = /^(\d{4})$/.exec(s); return m ? +m[1] : NaN; }
const leaderModes = (lk, stat, totals) => [{ key: 'perGame', label: 'Per game', available: true }, { key: 'totals', label: 'Totals', available: !!(LEADER_FEED[stat] && LEADER_FEED[stat].total && (totals || FEED_TOTALS[lk] || []).includes(stat)) }];
const leaderUrl = (L, year, sort, qual, limit, page) => `${HW.WEB(L)}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=${qual ? 'true' : 'false'}&page=${page || 1}&limit=${limit}&sort=${encodeURIComponent(sort + ':desc')}&season=${year}&seasontype=2`;
const leaderFxKey = (lk, year, sort, qual) => `${lk}:${year}:${sort}:${qual ? 'q' : 'all'}`;
/* one feed athlete as {name: value} across its categories, by the feed's own names (the order differs by league) */
function feedValues(d, a) {
  const names = {}; (d.categories || []).forEach(c => { names[c.name] = c.names || []; });
  const out = {}; (a.categories || []).forEach(c => (names[c.name] || []).forEach((n, i) => { const v = (c.values || [])[i]; if (!(`${c.name}.${n}` in out)) out[`${c.name}.${n}`] = v == null ? null : +v; }));
  return out;
}
shape.leadersFeed = function (L, d, opts, ctx, meta) {
  const stat = LEADER_STATS.includes(opts && opts.stat) ? opts.stat : 'pts'; const src = LEADER_FEED[stat]; const totalsMode = meta.mode === 'totals';
  const feedNames = new Set(); (d && d.categories || []).forEach(c => (c.names || []).forEach(n => feedNames.add(`${c.name}.${n}`)));
  const totals = Object.keys(LEADER_FEED).filter(k => LEADER_FEED[k].total && feedNames.has(LEADER_FEED[k].total));
  const year = meta.year, cur = (d && d.currentSeason && d.currentSeason.year) || meta.currentYear || year;
  const req = (d && d.requestedSeason) || {}; const label = str(req.displayName) || seasonLabel(L.key, year);
  const def = statDef(stat); const unit = totalsMode ? 'count' : def.unit;
  const base = { league: L.key, label: LEAGUE_LABEL[L.key], stat: def, stats: LEADER_STATS.map(statDef), mode: totalsMode ? 'totals' : 'perGame', modes: leaderModes(L.key, stat, d ? totals : null),
    seasonYear: year, season: label, seasonFinal: year < cur || (year === cur && !!(d && d.currentSeason && d.currentSeason.type && d.currentSeason.type.type === 4)), seasons: leaderSeasons(L.key, cur), rookies: false, rookiesAvailable: false,
    source: { name: 'ESPN statistics', basis: totalsMode ? 'Season totals as ESPN reports them' : 'ESPN qualified players' } };
  if (!d || !Array.isArray(d.athletes)) return emptyOf('leaders', base, 'data', 'The ESPN statistics feed did not answer.');
  if (totalsMode && !totals.includes(stat)) return emptyOf('leaders', base, 'no-totals', `ESPN's ${LEAGUE_LABEL[L.key]} feed has no season total for ${def.long.toLowerCase()}.`);
  const key = totalsMode ? src.total : src.avg;
  const rows = d.athletes.map(a => {
    const v = feedValues(d, a), at = a.athlete || {}; const gp = v['general.gamesPlayed'];
    const raw = v[key]; if (raw == null || !isFinite(raw)) return null;
    const value = unit === 'count' ? Math.round(raw) : round1(raw);
    const avg = k => (LEADER_FEED[k] ? round1(v[LEADER_FEED[k].avg]) : null);
    const total = k => (LEADER_FEED[k] && LEADER_FEED[k].total && v[LEADER_FEED[k].total] != null ? Math.round(v[LEADER_FEED[k].total]) : null);
    const team = (at.teamId && ctx && ctx.idx && ctx.idx[L.key] && ctx.idx[L.key].byId[String(at.teamId)]) ? teamModel(L, { id: at.teamId }, ctx) : teamByAbbr(L, at.teamShortName, ctx, at.teamName);
    return { player: playerMini(L, at, ctx), team, value, text: fmtStat(value, unit), unit, games: gp == null ? null : Math.round(gp),
      total: src.total && v[src.total] != null ? { value: Math.round(v[src.total]), text: fmtStat(Math.round(v[src.total]), 'count') } : null,
      perGame: src.avg && v[src.avg] != null ? { value: round1(v[src.avg]), text: fmtStat(round1(v[src.avg]), def.unit) } : null,
      line: { gp: gp == null ? null : Math.round(gp), min: avg('min'), pts: avg('pts'), reb: avg('reb'), ast: avg('ast'), stl: avg('stl'), blk: avg('blk'), tpm: avg('tpm'), fgPct: round1(v['offensive.fieldGoalPct']), tpPct: round1(v['offensive.threePointFieldGoalPct']), ftPct: round1(v['offensive.freeThrowPct']), dd: v['general.doubleDouble'] == null ? null : Math.round(v['general.doubleDouble']), td: v['general.tripleDouble'] == null ? null : Math.round(v['general.tripleDouble']) },
      totals: Object.fromEntries(totals.map(k => [k, total(k)])), rookie: false };
  }).filter(Boolean).sort((x, y) => y.value - x.value).map((r, i) => Object.assign({ rank: i + 1 }, r));
  return Object.assign(base, { qualifier: totalsMode ? null : { minGames: null, minMinutes: null, text: 'Players who meet the league minimums, as ESPN lists them' }, rows, total: (d.pagination && d.pagination.count) || null, empty: !rows.length, error: null, updatedAt: stamp(Date.now(), 'ESPN statistics') });
};

/* ---------- recruits (high school; basketball facts only, no article links) ---------- */
const GENDERS = { boys: 'Boys', girls: 'Girls' };
/* a picture PrepRanks lists by its own path ("/images/recruits/x.jpg") lives on PrepRanks, not on RIVL's site */
const recruitPhoto = u => (!u ? null : /^https?:\/\//.test(u) ? u : /^\//.test(u) ? 'https://www.prepranks.com' + u : null);
/* PrepRanks' school names that are not ESPN's (ESPN calls Connecticut "UConn") */
const SCHOOL_ALIAS = { 'connecticut-huskies': 'UConn Huskies', connecticut: 'UConn', 'miami': 'Miami Hurricanes', 'miami-fl': 'Miami Hurricanes', 'pitt': 'Pittsburgh', 'st-bonaventure-university': 'St. Bonaventure', 'george-washington-university': 'George Washington' };
const genderKey = g => (/^(girls|women|w|ncaaw)$/i.test(String(g || '')) ? 'girls' : 'boys');
function recruitRow(r, lk, ctx) {
  const to = schoolName(r.commitTo); const team = to ? schoolTeam(to, lk, ctx) : null;
  return { rank: r.rank || null, name: personName(r.n), slug: nameSlugOf(r), sourceSlug: sourceSlugOf(r) || null, position: str(r.pos), positionRank: num(r.posRank), height: str(r.ht), weight: r.wt ? `${r.wt} lbs` : null,
    hometown: str(r.home), school: str(r.hs), tier: str(r.tier), score: num(r.score), status: str(r.status), committed: !!to, committedTo: to ? { name: to, team, logo: team ? team.logo : null } : null, committedOn: whenDay(r.commitSince),
    topSchools: r.commitTo ? [] : (r.top || []), services: Object.keys(r.svc || {}).map(k => ({ name: k, rank: r.svc[k].rank == null ? null : r.svc[k].rank, rating: r.svc[k].rating == null ? null : r.svc[k].rating })), photo: recruitPhoto(r.img) };
}
shape.recruits = function (rec, opts, ctx) {
  const gender = genderKey(opts && opts.gender); const base = { gender, genderLabel: GENDERS[gender] };
  const byCls = rec && rec[gender]; if (!byCls) return emptyOf('recruits', Object.assign(base, { cls: (opts && opts.cls && String(opts.cls)) || null, classes: [] }), rec ? null : 'data', rec ? null : 'data/recruits.json did not load.');
  const classes = Object.keys(byCls).sort(); const cls = opts && opts.cls && byCls[String(opts.cls)] ? String(opts.cls) : (opts && opts.cls ? String(opts.cls) : classes[0]);
  const list = (byCls[cls] || []).filter(r => inClass(r, cls)); const ord = boardOrder(list); const rows = ord.map(o => PX.recruitRow(recruitRow(o.r, gender === 'girls' ? 'ncaaw' : 'ncaam', ctx), o.r, o, gender, cls, ctx));
  const have = new Set(list.map(r => r.rank)), top = Math.max(0, ...list.map(r => r.rank || 0)), missing = []; for (let i = 1; i <= top; i++) if (!have.has(i)) missing.push(i);
  return Object.assign(base, { cls, classes, source: { name: str(rec.source), url: str(rec.url) }, rankBasis: RANK_BASIS, sourceRanks: { repeated: ord.filter(o => o.tied).length, missing }, notCollected: ['stars', 'offers beyond the top schools', 'high school stats', 'highlight videos'], rows, empty: !rows.length, error: null, updatedAt: stamp(rec.updated, 'data/recruits.json') });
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
    const away = side(a, 0), home = side(h, 1);
    return { id: String(g.id), league: 'unrivaled', leagueLabel: 'Unrivaled', status, statusText: fin ? 'Final' : (start && start.time ? start.time : 'Time TBA'), clock: null, start, home, away, neutral: true, conferenceGame: false, note: str(g.name), series: null,
      tv: { label: str((g.tv || []).join(' · ')), national: g.tv || [], local: [] }, venue: g.arena ? { name: g.arena, city: str(g.city) } : null, winChance: null,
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
    /* round 11: last night's games still being played (only in the small hours of today): Live gathers them */
    const ids = new Set(rows.map(x => String(x.id))); const carried = ((raw.carried && raw.carried[lk]) || []).filter(g => !ids.has(String(g.id))).map(g => Object.assign(shape.gameRow(L, g, ctx, null), { carried: true }));
    return { league: lk, label: LEAGUE_LABEL[lk], gender: genderOf(lk), inSeason: !!inSeason, note: !rows.length ? (gs == null ? 'Scores did not load.' : (!inSeason && L.offseason) || 'No games.') : null, failed: gs == null, carried,
      counts: { live: rows.filter(x => x.status === 'live').length + carried.length, final: rows.filter(x => x.status === 'final').length, upcoming: rows.filter(x => x.status === 'pre').length, total: rows.length }, games: rows, featuredIds: rows.filter(x => x.featured).map(x => x.id) }; });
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

/* ============================== parity additions (round 2) ==============================
   Everything the current app shows that the first RV left out. Each helper takes what the public function already
   fetched and adds keys to its answer; nothing here changes a key that existed before. */
const PX = {};
/* ---------- a player's stat line from ESPN's game log ---------- */
const LINE_KEYS = ['pts', 'reb', 'ast', 'stl', 'blk', 'to', 'min', 'fg', 'tp', 'ft'];
function lineText(s) { if (!s) return null; const bits = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST']].filter(([k]) => s[k] != null).map(([k, l]) => `${fmtStat(s[k], 'num')} ${l}`); return bits.length ? bits.join(', ') : null; }
/* every game in an ESPN game log, newest first, with the opponent as a team model; the preseason and all-star games are left out */
function logGames(L, gl, ctx) {
  const out = []; if (!gl || !gl.labels) return out;
  (gl.seasonTypes || []).forEach(stp => { if (/pre/i.test(stp.displayName || '')) return; (stp.categories || []).forEach(c => (c.events || []).forEach(e => { const ev = (gl.events || {})[e.eventId]; if (!ev) return;
    if (/all-star|rising stars/i.test(ev.eventNote || '') || (ev.team && ev.team.isAllStar)) return;
    const opp = ev.opponent ? teamModel(L, Object.assign(fromEspnTeam(ev.opponent), { short: ev.opponent.shortDisplayName || ev.opponent.name || null }), ctx) : null;
    const st = cellsFrom(gl.labels, e.stats); const line = {}; LINE_KEYS.forEach(k => { line[k] = st[k] == null ? null : st[k]; });
    /* ESPN's score puts the winner first ("65-56" on a loss); RIVL writes the player's team first, as resultFor does */
    const tid = ev.team && ev.team.id != null ? String(ev.team.id) : null, hs = num(ev.homeTeamScore), as = num(ev.awayTeamScore);
    const score = tid && hs != null && as != null && ev.homeTeamId != null ? (String(ev.homeTeamId) === tid ? `${hs}-${as}` : `${as}-${hs}`) : str(ev.score);
    out.push({ gameId: String(e.eventId), when: when(ev.gameDate), opponent: opp, isHome: !/^(@|at)$/i.test(String(ev.atVs || '').trim()), result: str(ev.gameResult), score, line }); })); });
  return out.sort((x, y) => Date.parse((y.when || {}).iso || 0) - Date.parse((x.when || {}).iso || 0));
}
/* ---------- Today: followed players ---------- */
function nextBlock(row, teamId) {
  if (!row) return null; const isHome = row.home.id === String(teamId); const opp = isHome ? row.away : row.home; const s = row.start;
  const channel = (row.tv && (row.tv.label || (row.tv.national || [])[0])) || null;
  return { game: row, day: s ? s.day : null, time: s ? s.time : null, opponent: opp, isHome, channel,
    text: [s ? s.text : null, opp ? `${isHome ? 'vs' : 'at'} ${opp.displayName}` : null, channel ? `on ${channel}` : null].filter(Boolean).join(' ') || null };
}
PX.myPlayers = function (raw, ctx) {
  return ctx.follows.players.filter(f => raw.lks.includes(f.league)).map(f => {
    const L = LEAGUES[f.league]; const hp = (((raw.hub && raw.hub.leagues && raw.hub.leagues[f.league]) || {}).players || []).find(p => String(p.id) === f.id) || null;
    const player = hp ? hubPlayer(L, hp, ctx) : Object.assign({ id: f.id, league: f.league, name: personName(f.name) }, photoOf(L, f.id, f.photo), { position: null, jersey: null, followed: true });
    /* the team: the league list's (current) team first, then the one stored with the follow */
    let team = hp ? teamByAbbr(L, hp.team, ctx, hp.teamName) : null; if ((!team || !team.id) && f.teamId) team = teamModel(L, { id: f.teamId }, ctx); if (!team && f.teamAbbr) team = teamByAbbr(L, f.teamAbbr, ctx);
    const tid = team && team.id; const sched = tid ? raw.scheds[f.league + ':' + tid] : null; const board = raw.todayBoards[f.league] || [];
    let evs = ((sched && sched.events) || []).map(e => { try { return HW.parseEvent(e, L); } catch (err) { return null; } }).filter(Boolean).map(g => board.find(b => b.id === g.id) || g);
    board.forEach(b => { if (tid && (b.home.id === tid || b.away.id === tid) && !evs.some(g => g.id === b.id)) evs.push(b); });
    evs.sort((a, b) => new Date(a.date) - new Date(b.date));
    const rows = evs.map(g => shape.gameRow(L, g, ctx, g.date && ymdIn(new Date(g.date)) === raw.date ? raw.fctx[f.league] || null : null)); const pk = pickGames(rows);
    let live = null;
    if (pk.live) { const g = evs.find(x => String(x.id) === pk.live.id); const side = g && (g.home.id === tid ? g.home : g.away); const line = {}; let found = false;
      ((side && side.leaders) || []).forEach(c => { const k = LEAD_KEY[c.name]; const top = c.leaders && c.leaders[0]; if (k && top && top.athlete && String(top.athlete.id) === f.id) { line[k] = num(top.value != null ? top.value : top.displayValue); found = true; } });
      live = { game: pk.live, line: found ? { pts: line.pts == null ? null : line.pts, reb: line.reb == null ? null : line.reb, ast: line.ast == null ? null : line.ast } : null, lineSource: found ? 'scoreboard leaders' : null }; }
    const games = logGames(L, raw.logs[f.league + ':' + f.id], ctx); const lg = games.find(g => g.result);
    const last = lg ? { gameId: lg.gameId, when: lg.when, opponent: lg.opponent, isHome: lg.isHome, result: { won: lg.result === 'W', text: lg.score ? `${lg.result} ${lg.score}` : lg.result }, line: lg.line, text: lineText(lg.line) } : null;
    return { player: Object.assign(player, { followed: true }), league: f.league, leagueLabel: LEAGUE_LABEL[f.league], team, state: pk.live ? 'live' : pk.next ? 'upcoming' : 'idle', live, next: nextBlock(pk.next, tid), last };
  });
};
/* the league pills: All, NBA, WNBA, Men's, Women's. Unrivaled is counted under WNBA, where the app files it. */
const PILL = [['all', 'All'], ['nba', 'NBA'], ['wnba', 'WNBA'], ['ncaam', "Men's"], ['ncaaw', "Women's"]];
PX.pills = function (counts, failed) {
  const of = keys => keys.reduce((a, k) => { const c = counts[k]; if (c) { a.g += c.total; a.l += c.live; } return a; }, { g: 0, l: 0 });
  return PILL.map(([key, label]) => { const keys = key === 'all' ? Object.keys(counts) : key === 'wnba' ? ['wnba', 'unrivaled'] : [key]; const n = of(keys);
    return { key, label, gameCount: n.g, liveCount: n.l, hasGames: n.g > 0, hasLive: n.l > 0, dimmed: n.g === 0, failed: key !== 'all' && !!failed[key], includes: keys }; });
};
/* ---------- Game ---------- */
const PLAY_KIND = [['freeThrow', /free throw/i], ['shot', /shot|layup|dunk|jumper|tip|hook|three point|fadeaway|bank|alley/i], ['rebound', /rebound/i], ['turnover', /turnover|bad pass|lost ball|traveling|out of bounds|offensive foul|3 second|shot clock/i], ['foul', /foul/i], ['substitution', /substitution|enters the game/i], ['timeout', /timeout/i], ['steal', /steal/i], ['block', /block/i], ['jumpBall', /jump ball/i], ['period', /end of|start of|end period|end game/i]];
const playKind = p => { const t = `${(p.type && p.type.text) || ''} ${p.text || ''}`; if (p.shootingPlay && !/free throw/i.test(t)) return 'shot'; const hit = PLAY_KIND.find(x => x[1].test(t)); return hit ? hit[0] : 'other'; };
const ZONE_LABEL = { rim: 'At the rim', paint: 'In the paint', mid: 'Mid-range', three: 'Three-pointers' };
const OUTISH = /out|doubt|suspen/i;
/* A game header carries each team's current overall record: the one Games and the team page print. ESPN's game summary
   stamps each side with its record as of that game, so an older game read 10-2 while the team stood 17-5 everywhere else.
   Of the two records the one with more games in it is the newer (the standings can trail a final by a few minutes, and
   then the summary's, which already counts tonight, is kept). byId: team id to "W-L". */
const recGames = t => { const m = /^(\d+)-(\d+)/.exec(String(t || '')); return m ? +m[1] + +m[2] : -1; };
function newerRecord(a, b) { return recGames(b) > recGames(a) ? b : (a || b || null); }
function currentRecords(vm, byId) {
  if (!vm || !vm.header || !byId) return vm;
  ['home', 'away'].forEach(s => { const t = vm.header[s]; if (t && t.recordThen === undefined) t.recordThen = t.record || null; if (t && t.id && byId[t.id]) t.record = newerRecord(t.record, byId[t.id]); });
  return vm;
}
function fxRecords(league) {
  const st = root.RVFIX && root.RVFIX.vm && root.RVFIX.vm.standings && root.RVFIX.vm.standings[league]; if (!st) return null; const out = {};
  (st.groups || []).forEach(g => (g.rows || []).forEach(r => { if (r.team && r.team.id && r.wins != null && r.losses != null) out[String(r.team.id)] = `${r.wins}-${r.losses}`; }));
  return out;
}
PX.game = function (vm, L, d, x) {
  if (!vm || vm.empty || !d) return vm; const ctx = x.ctx, g0 = vm.header; const H = g0.home, A = g0.away; const side = id => (String(id) === H.id ? 'home' : String(id) === A.id ? 'away' : null);
  const boxPlayers = {}; ['home', 'away'].forEach(s => (vm.box[s].players || []).forEach(r => { if (r.player && r.player.id) boxPlayers[r.player.id] = { player: r.player, side: s }; }));
  /* plays: what kind of play, for the filters */
  const raw = d.plays || []; const byId = {}; raw.forEach(p => { byId[String(p.id)] = p; });
  vm.plays.forEach(p => { const r = byId[p.id] || {}; p.type = str(r.type && r.type.text); p.kind = playKind(r); p.made = p.kind === 'shot' || p.kind === 'freeThrow' ? !!r.scoringPlay : null; p.three = p.kind === 'shot' ? (+r.scoreValue === 3 || /three point/i.test(r.text || '')) : null; });
  const pers = [...new Set(vm.plays.map(p => p.period).filter(Boolean))].sort((a, b) => a - b);
  const inPlays = new Set(); vm.plays.forEach(p => p.playerIds.forEach(id => inPlays.add(id)));
  vm.playFilters = { periods: pers.map(n => ({ period: n, label: perLabel(L, n) })), kinds: [{ key: 'all', label: 'All plays' }, { key: 'scoring', label: 'Scoring only' }],
    teams: [{ side: 'away', team: A }, { side: 'home', team: H }], players: Object.keys(boxPlayers).filter(id => inPlays.has(id)).map(id => ({ player: boxPlayers[id].player, side: boxPlayers[id].side })) };
  /* lineups: the box score's starters once the game is on; before it, the fives ESPN announces (rosters[].starter) */
  const rosterOf = t => { const r = (d.rosters || []).find(q => q.team && String(q.team.id) === t.id); return (r && r.roster) || []; };
  const lu = (s, t) => { const bp = vm.box[s].players || []; if (bp.some(r => r.starter)) return { starters: bp.filter(r => r.starter).map(r => r.player), bench: bp.filter(r => !r.starter && r.played).map(r => r.player), dnp: bp.filter(r => !r.played).map(r => ({ player: r.player, reason: r.reason })), source: 'box score' };
    const five = rosterOf(t).filter(q => q.starter && q.athlete).slice(0, 5); return five.length === 5 ? { starters: five.map(q => playerMini(L, q.athlete, ctx)), bench: [], dnp: [], source: 'announced' } : null; };
  vm.lineups = { home: lu('home', H), away: lu('away', A) };
  /* who is on the floor right now. First ESPN's own flag: in a live summary each box score athlete carries `active`, true
     for exactly the five on the floor; used when it gives five a side. Otherwise the starters, then every substitution in
     order (ESPN names the player coming in first). Neither gives five a side: null (the page then shows the starters). */
  vm.onFloor = null;
  if (g0.status === 'live') {
    const act = { home: [], away: [] };
    ((d.boxscore && d.boxscore.players) || []).forEach(t => { const s = side(t.team && t.team.id); if (!s) return; ((t.statistics && t.statistics[0] && t.statistics[0].athletes) || []).forEach(a => { if (a.active === true && a.athlete && boxPlayers[String(a.athlete.id)]) act[s].push(boxPlayers[String(a.athlete.id)].player); }); });
    if (act.home.length === 5 && act.away.length === 5) vm.onFloor = { home: act.home, away: act.away, basis: 'box score on-court flags' };
  }
  if (!vm.onFloor && g0.status === 'live' && vm.lineups.home && vm.lineups.away && vm.lineups.home.source === 'box score') {
    const on = { home: new Set(vm.lineups.home.starters.map(p => p.id)), away: new Set(vm.lineups.away.starters.map(p => p.id)) }; let ok = true;
    raw.forEach(p => { if (playKind(p) !== 'substitution') return; const s = side(p.team && p.team.id); const ps = (p.participants || []).map(q => q.athlete && String(q.athlete.id)).filter(Boolean); if (!s || ps.length < 2) return; on[s].delete(ps[1]); on[s].add(ps[0]); });
    ['home', 'away'].forEach(s => { if (on[s].size !== 5) ok = false; });
    if (ok) vm.onFloor = { home: [...on.home].map(id => (boxPlayers[id] || {}).player || null).filter(Boolean), away: [...on.away].map(id => (boxPlayers[id] || {}).player || null).filter(Boolean), basis: 'starters and substitutions in the play log' };
  }
  /* shots: per player and per zone, for the chart's filters */
  if (vm.shots) { const per = {}, zones = { home: {}, away: {} };
    vm.shots.list.forEach(s => { const k = s.playerId || s.name; if (k) { const r = per[k] = per[k] || { playerId: s.playerId, player: (boxPlayers[s.playerId] || {}).player || null, name: s.name, side: s.side, made: 0, attempts: 0, threesMade: 0, threes: 0 }; r.attempts++; if (s.made) r.made++; if (s.three) { r.threes++; if (s.made) r.threesMade++; } }
      if (s.side) { const z = zones[s.side][s.zone] = zones[s.side][s.zone] || { zone: s.zone, label: ZONE_LABEL[s.zone], made: 0, attempts: 0 }; z.attempts++; if (s.made) z.made++; } });
    vm.shots.players = Object.values(per).sort((a, b) => b.attempts - a.attempts); ['home', 'away'].forEach(s => { zones[s] = ['rim', 'paint', 'mid', 'three'].filter(z => zones[s][z]).map(z => Object.assign(zones[s][z], { pct: round1(zones[s][z].made / zones[s][z].attempts * 100) })); }); vm.shots.zones = zones; }
  /* the injury report as what it costs: the scoring of everyone ruled out, and how much of the team's scoring is left */
  const cur = x.fctx && x.fctx.cur && x.fctx.cur.byId;
  const cost = (s, t) => { const list = vm.injuries[s] || []; const out = list.filter(i => OUTISH.test(i.status || '')); const pts = round1(out.reduce((a, i) => a + (i.pointsPerGame || 0), 0)); const ppg = cur && cur[t.id] && cur[t.id].ppg != null ? +cur[t.id].ppg : null;
    return { out: out.map(i => ({ player: i.player, status: i.status, pointsPerGame: i.pointsPerGame })), listed: list.length, pointsOut: pts, teamPoints: round1(ppg), scoringLeftPct: ppg && pts != null ? Math.max(0, Math.min(100, Math.round((1 - pts / ppg) * 100))) : null,
      text: out.length ? `${out.length} out, ${fmtStat(pts, 'num')} points a game` : list.length ? 'No one ruled out' : 'Full strength' }; };
  vm.injuryImpact = { home: cost('home', H), away: cost('away', A) };
  /* the season series between the two teams */
  const ss = (d.seasonseries || []).find(q => /season/i.test(q.type || q.seriesLabel || '')) || (d.seasonseries || [])[0];
  vm.seasonSeries = null;
  if (ss) { const games = (ss.events || []).map(e => { const hc = (e.competitors || []).find(c => c.homeAway === 'home') || {}, ac = (e.competitors || []).find(c => c.homeAway === 'away') || {}; const done = /post/i.test(e.status || (e.statusType && e.statusType.state) || '');
      const tm = c => (c.team ? teamModel(L, fromEspnTeam(c.team), ctx) : null);
      return { id: String(e.id), when: when(e.date, { timeTbd: e.timeValid === false }), status: done ? 'final' : 'pre', home: tm(hc), away: tm(ac), homeScore: done ? num(hc.score) : null, awayScore: done ? num(ac.score) : null, winner: done ? (hc.winner ? 'home' : ac.winner ? 'away' : null) : null, current: String(e.id) === String(vm.id), note: str(e.notes && e.notes[0] && e.notes[0].headline) }; });
    const won = t => games.filter(q => q.status === 'final' && q[q.winner] && q[q.winner].id === t.id).length;
    vm.seasonSeries = { title: str(ss.title || ss.description), summary: str(ss.summary), homeWins: won(H), awayWins: won(A), total: num(ss.totalCompetitions), completed: !!ss.completed, games, played: games.filter(q => q.status === 'final').length, left: games.filter(q => q.status !== 'final').length }; }
  /* the matchup, side by side (what the old game page called "why"), and the win chance's reasons in plain words */
  vm.matchup = null; vm.winChanceReasons = [];
  const f = x.forecast || null; const rH = cur && cur[H.id], rA = cur && cur[A.id];
  if (cur) currentRecords(vm, Object.fromEntries(Object.entries(cur).filter(([, r]) => r && r.w != null && r.l != null).map(([id, r]) => [String(id), `${r.w}-${r.l}`])));
  if (rH || rA || f) {
    const pct = v => { const m = /^(\d+)-(\d+)/.exec(String(v || '')); return m && +m[1] + +m[2] ? +m[1] / (+m[1] + +m[2]) : null; };
    const better = (a, h) => (a == null || h == null || a === h ? null : a > h ? 'away' : 'home');
    const rows = []; const push = (key, label, at, ht, av, hv, lowerBetter) => rows.push({ key, label, away: { text: at, value: av }, home: { text: ht, value: hv }, better: lowerBetter ? better(hv, av) : better(av, hv) });
    if (rA && rH) { push('record', 'Record', `${rA.w}-${rA.l}`, `${rH.w}-${rH.l}`, pct(`${rA.w}-${rA.l}`), pct(`${rH.w}-${rH.l}`));
      const mA = perGameMargin(rA, L).value, mH = perGameMargin(rH, L).value; if (mA != null || mH != null) push('margin', 'Scoring margin', fmtStat(mA, 'plusminus'), fmtStat(mH, 'plusminus'), mA, mH);
      if (rA.l10 || rH.l10) push('last10', 'Last 10', str(rA.l10), str(rH.l10), pct(rA.l10), pct(rH.l10));
      if (!g0.neutral && (rA.road || rH.home)) push('venue', 'Road / home', str(rA.road), str(rH.home), pct(rA.road), pct(rH.home));
      const sk = s => { const m = streakOf(s); return m ? (m.type === 'W' ? m.count : -m.count) : null; }; if (rA.strk || rH.strk) push('streak', 'Streak', str(rA.strk), str(rH.strk), sk(rA.strk), sk(rH.strk)); }
    if (f && (f.restH || f.restA)) push('rest', 'Rest', f.restA ? 'Back-to-back' : 'Rested', f.restH ? 'Back-to-back' : 'Rested', f.restA ? 0 : 1, f.restH ? 0 : 1);
    const im = vm.injuryImpact; if (im.home.listed || im.away.listed) push('missing', 'Missing', im.away.text, im.home.text, -(im.away.pointsOut || 0), -(im.home.pointsOut || 0));
    vm.matchup = rows.length ? { rows } : null;
    /* reasons: short sentences, strongest first. The market line is used inside the model and is never named. */
    if (f && g0.status !== 'final') { const R = []; const nm = t => t.displayName || t.short;
      if (!g0.neutral && f.hca) R.push({ key: 'home', weight: Math.abs(f.hca), favors: 'home', text: `${nm(H)} play at home.` }); else if (g0.neutral) R.push({ key: 'neutral', weight: 0, favors: null, text: 'Neutral floor, so no home edge.' });
      const gap = f.H && f.A ? f.H.rating - f.A.rating : null; if (gap != null && Math.abs(gap) >= 1) { const up = gap > 0 ? H : A; R.push({ key: 'strength', weight: Math.abs(gap), favors: gap > 0 ? 'home' : 'away', text: `${nm(up)} have been the stronger team this season, by about ${Math.round(Math.abs(gap))} point${Math.round(Math.abs(gap)) === 1 ? '' : 's'} a game.` }); }
      if (f.restH && !f.restA) R.push({ key: 'rest', weight: Math.abs(f.restH), favors: 'away', text: `${nm(H)} played last night.` }); if (f.restA && !f.restH) R.push({ key: 'rest', weight: Math.abs(f.restA), favors: 'home', text: `${nm(A)} played last night.` });
      [[f.soH, H, 'away'], [f.soA, A, 'home']].forEach(([so, t, fav]) => { if (so && so.pts) { const names = (so.detail || []).map(q => q.last || q.name).filter(Boolean); R.push({ key: 'missing', weight: Math.abs(so.pts), favors: fav, text: `${nm(t)} are without ${names.length ? names.slice(0, 3).join(', ') : so.name || 'key players'}.` }); } });
      const fm = f.H && f.A ? (f.H.form || 0) - (f.A.form || 0) : 0; if (Math.abs(fm) >= 0.75) R.push({ key: 'form', weight: Math.abs(fm), favors: fm > 0 ? 'home' : 'away', text: `${nm(fm > 0 ? H : A)} have the better last 10 games.` });
      if (g0.status === 'live' && H.score != null && A.score != null && H.score !== A.score) R.unshift({ key: 'score', weight: 99, favors: H.score > A.score ? 'home' : 'away', text: `${nm(H.score > A.score ? H : A)} lead by ${Math.abs(H.score - A.score)} with ${g0.clock ? g0.clock.text : 'time left'}.` });
      vm.winChanceReasons = R.sort((a, b) => b.weight - a.weight).slice(0, 4).map(r => ({ key: r.key, favors: r.favors, text: r.text })); }
  }
  if (x.wc) { const series = vm.winChance && vm.winChance.source === 'espn' ? vm.winChance.series : null;
    vm.winChanceReasons = x.wc.reasons; const mg = x.wc.margin != null ? x.wc.margin : f ? round1(f.margin) : null; vm.winChance = Object.assign({}, x.wc, { series, pregame: x.pregame || null, projected: f && f.proj ? { home: f.proj.home, away: f.proj.away, margin: mg } : null });
    vm.header.winChance = { homePct: x.wc.homePct, awayPct: x.wc.awayPct, unit: 'pct', live: x.wc.live, source: 'rivl', basis: x.wc.basis }; }
  else if (vm.winChance) { vm.winChance.reasons = vm.winChanceReasons; vm.winChance.pregame = x.pregame || null; vm.winChance.projected = f && f.proj ? { home: f.proj.home, away: f.proj.away, margin: round1(f.margin) } : null; }
  else if (x.pregame) vm.winChance = { homePct: x.pregame.homePct, awayPct: x.pregame.awayPct, unit: 'pct', live: false, source: 'rivl', basis: 'pregame', series: null, reasons: vm.winChanceReasons, pregame: x.pregame, projected: f && f.proj ? { home: f.proj.home, away: f.proj.away, margin: round1(f.margin) } : null };
  vm.seriesChance = null;   // who wins a playoff series, from tonight's forecast (the app's own model, HW.seriesForecast)
  if (x.g && playoffSeries(x.g) && f && x.fctx && HW.seriesForecast) { try { const sf = HW.seriesForecast(L, x.g, f, x.fctx); if (sf && isFinite(sf.pHome)) { const h = Math.min(99, Math.max(1, Math.round(sf.pHome * 100))); vm.seriesChance = { homePct: h, awayPct: 100 - h, game: sf.game, need: sf.need, total: sf.total }; } } catch (e) { vm.seriesChance = null; } }
  vm.venue = vm.venue || (d.gameInfo && d.gameInfo.venue ? { name: str(d.gameInfo.venue.fullName), city: str(d.gameInfo.venue.address && [d.gameInfo.venue.address.city, d.gameInfo.venue.address.state].filter(Boolean).join(', ')), attendance: num(d.gameInfo.attendance), capacity: num(d.gameInfo.venue.capacity) } : null);
  vm.officialsDetail = ((d.gameInfo && d.gameInfo.officials) || []).map(o => ({ name: str(o.displayName || o.fullName), position: str(o.position && (o.position.displayName || o.position.name)) })).filter(o => o.name);
  vm.sections = [['summary', 'Summary', true], ['box', 'Box score', vm.box.available], ['plays', 'Plays', vm.plays.length > 0], ['shots', 'Shots', !!vm.shots], ['stats', 'Team stats', vm.teamStats.length > 0], ['highlights', 'Highlights', vm.highlights.length > 0]].map(([key, label, available]) => ({ key, label, available: !!available }));
  return vm;
};
/* ---------- Team ---------- */
/* ESPN's core team statistics carry the league rank of each figure. Groups and order are RIVL's; labels are plain. */
const TSTAT = [
  ['scoring', 'Scoring', [['points', 'Points per game', 'pg', 'num'], ['assists', 'Assists per game', 'pg', 'num'], ['pointsInPaint', 'Points in the paint per game', 'pg', 'num'], ['fastBreakPoints', 'Fast break points', 'v', 'count']]],
  ['shooting', 'Shooting', [['fieldGoalPct', 'Field goal %', 'v', 'pct'], ['threePointFieldGoalPct', 'Three-point %', 'v', 'pct'], ['freeThrowPct', 'Free throw %', 'v', 'pct'], ['effectiveFGPct', 'Effective field goal %', 'v', 'pct'], ['trueShootingPct', 'True shooting %', 'v', 'pct'], ['threePointFieldGoalsMade', 'Threes made per game', 'pg', 'num']]],
  ['rebounding', 'Rebounding', [['totalRebounds', 'Rebounds per game', 'pg', 'num'], ['offensiveRebounds', 'Offensive rebounds per game', 'pg', 'num'], ['defensiveRebounds', 'Defensive rebounds per game', 'pg', 'num'], ['reboundRate', 'Rebound rate', 'v', 'pct'], ['offReboundRate', 'Offensive rebound rate', 'v', 'pct']]],
  ['ballControl', 'Ball control', [['turnovers', 'Turnovers per game', 'pg', 'num'], ['assistTurnoverRatio', 'Assists per turnover', 'v', 'num'], ['turnoverRatio', 'Turnover rate', 'v', 'pct']]],
  ['defense', 'Defense', [['steals', 'Steals per game', 'pg', 'num'], ['blocks', 'Blocks per game', 'pg', 'num'], ['fouls', 'Fouls per game', 'pg', 'num']]],
  ['pace', 'Pace', [['paceFactor', 'Possessions per game', 'v', 'num']]]];
PX.teamStats = function (core, L, n, opp) {
  const cats = (core && core.splits && core.splits.categories) || []; if (!cats.length) return null; const by = {};
  cats.forEach(c => (c.stats || []).forEach(s => { if (!by[s.name] || (by[s.name].rank == null && s.rank != null)) by[s.name] = s; }));
  const tied = s => /tied/i.test(String(s.rankDisplayValue || ''));
  const groups = TSTAT.map(([key, label, list]) => ({ key, label, rows: list.map(([k, lab, which, unit]) => { const s = by[k]; if (!s) return null; const v = round1(which === 'pg' ? (s.perGameValue != null ? s.perGameValue : null) : s.value); if (v == null || (v === 0 && unit !== 'count')) return null;
    return { key: k, label: lab, value: v, text: fmtStat(v, unit), unit, rank: s.rank == null ? null : +s.rank, rankText: s.rank == null ? null : `${tied(s) ? 'T-' : ''}${ordinal(s.rank)}`, tied: tied(s) }; }).filter(Boolean) })).filter(g => g.rows.length);
  /* ratings per 100 possessions, worked out from ESPN's totals (the old app read them from a file that is not published) */
  const poss = by.possessions && by.possessions.value, pts = by.points && by.points.value, gp = by.gamesPlayed && by.gamesPlayed.value;
  const ratings = poss && pts && gp ? { offense: round1(pts / poss * 100), defense: opp != null ? round1(opp * gp / poss * 100) : null, net: null, pace: round1(poss / gp), basis: 'Points per 100 possessions, from ESPN season totals' } : null;
  if (ratings && ratings.defense != null) ratings.net = round1(ratings.offense - ratings.defense);
  return groups.length ? { groups, ratings, of: n || null, rankBasis: 'ESPN league ranks, 1st is the highest figure', source: 'ESPN team statistics' } : null;
};
PX.team = function (vm, L, raw, ctx) {
  if (!vm || vm.empty) return vm;
  const hubPs = hubTeamPlayers(raw.hub, L, vm.header.team && vm.header.team.abbr); const hubById = {}; hubPs.forEach(p => { hubById[String(p.id)] = p; });
  /* the roster with the whole season line and the bio facts the roster feed carries */
  const flat = []; ((raw.roster && raw.roster.athletes) || []).forEach(a => { if (a && Array.isArray(a.items)) flat.push(...a.items); else if (a) flat.push(a); }); const byA = {}; flat.forEach(a => { byA[String(a.id)] = a; });
  vm.roster.forEach(r => { const a = byA[r.player.id] || {}, h = hubById[r.player.id], s = h && h.s; const bp = a.birthPlace || {};
    if (s) r.stats = Object.assign(r.stats || {}, { min: num(s.min), stl: num(s.stl), blk: num(s.blk), fgPct: num(s.fg), tpPct: num(s.tp), ftPct: num(s.ft) });
    r.positionLabel = str(a.position && (a.position.displayName || a.position.name)); r.birthplace = str([bp.city, bp.state || bp.country].filter(Boolean).join(', ')); r.college = /^ncaa/.test(L.key) ? null : str(a.college && (a.college.name || a.college.shortName));
    r.experience = /^ncaa/.test(L.key) ? null : (a.experience && a.experience.years != null ? (a.experience.years === 0 ? 'Rookie' : `${a.experience.years} year${a.experience.years === 1 ? '' : 's'}`) : null); r.rookie = !!(h && h.rookie);
    r.country = str((a.citizenship && (a.citizenship.name || a.citizenship)) || bp.country);   /* round 11: the flag on a roster row; only what the feed sends */ });
  /* round 11: the head coach from the roster feed (id, first and last name, years); no photo is sent */
  const co = ((raw.roster && raw.roster.coach) || [])[0];
  vm.coach = co && (co.firstName || co.lastName) ? { id: str(co.id), name: str([co.firstName, co.lastName].filter(Boolean).join(' ')), first: str(co.firstName), last: str(co.lastName), photo: null, country: null, experience: co.experience != null ? +co.experience : null } : null;
  /* round 11: the depth chart: [{key 'pg', label 'PG', name 'Point Guard', ids: [athlete id by rank]}]; an athlete can sit at two positions */
  const dc = raw.depth && (raw.depth.items || [])[0]; const idOf = x => { const m = /athletes\/(\d+)/.exec((x && (x.$ref || (x.athlete && x.athlete.$ref))) || ''); return m ? m[1] : x && x.id ? String(x.id) : null; };
  vm.depth = dc && dc.positions ? ['pg', 'sg', 'sf', 'pf', 'c'].filter(k => dc.positions[k]).map(k => { const P = dc.positions[k]; return { key: k, label: str(P.position && P.position.abbreviation) || k.toUpperCase(), name: str(P.position && P.position.displayName),
    ids: (P.athletes || []).slice().sort((a, b) => (a.rank || 99) - (b.rank || 99)).map(x => idOf(x.athlete || x)).filter(Boolean) }; }) : null;
  if (vm.depth && !vm.depth.some(p => p.ids.length)) vm.depth = null;
  /* team leaders in more than three numbers */
  vm.leaders = ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm', 'fgPct'].map(k => { const hk = HUB_KEY[k]; const pool = hubPs.filter(p => p.s && p.s[hk] != null && (k !== 'fgPct' || (p.s.fga || 0) >= 4)); const top = pool.sort((a, b) => b.s[hk] - a.s[hk])[0];
    return top ? { key: k, label: STATS[k][1], player: hubPlayer(L, top, ctx), value: top.s[hk], text: fmtStat(top.s[hk], STATS[k][2]), unit: STATS[k][2] } : null; }).filter(Boolean);
  const sr = raw.standings && raw.standings.byId && raw.standings.byId[vm.id];
  vm.stats = PX.teamStats(raw.teamStatsCore, L, ctx && ctx.idx && ctx.idx[L.key] ? Object.keys(ctx.idx[L.key].byId).length || null : null, sr && sr.opp != null ? +sr.opp : null);
  /* splits as rows, for the Stats section */
  const rec = vm.record; vm.splits = [['home', 'Home', rec.home], ['road', 'Road', rec.road], ['neutral', 'Neutral', /^ncaa/.test(L.key) || (rec.neutral && rec.neutral !== '0-0') ? rec.neutral : null], ['conference', /^ncaa/.test(L.key) ? 'In conference' : 'Against the conference', rec.conference], ['last10', 'Last 10', rec.last10]].filter(x => x[2]).map(([key, label, text]) => { const m = /^(\d+)-(\d+)$/.exec(text); return { key, label, text, wins: m ? +m[1] : null, losses: m ? +m[2] : null }; });
  /* news: headlines only; reading a story stays inside the app */
  const arts = ((raw.news && raw.news.articles) || []).filter(a => a && a.headline && !a.premium);
  vm.news = arts.slice(0, 8).map(a => ({ id: str(a.id || a.dataSourceIdentifier), headline: str(a.headline), description: str(a.description), published: when(a.published || a.lastModified), image: str((a.images || []).filter(i => i && i.url).map(i => i.url)[0]), type: str(a.type) }));
  vm.sections = [['overview', 'Overview', true], ['schedule', 'Schedule', vm.schedule.length > 0], ['roster', 'Roster', vm.roster.length > 0], ['stats', 'Stats', !!(vm.stats || vm.teamStats.length || vm.splits.length)], ['injuries', 'Injuries', vm.injuries.length > 0]].map(([key, label, available]) => ({ key, label, available: !!available }));
  return vm;
};
/* ---------- Player ---------- */
PX.player = function (vm, L, raw, ctx, x) {
  if (!vm || vm.empty) return vm; const a = (raw.bio && (raw.bio.athlete || raw.bio)) || {}; const core = raw.core || {}; const plain = v => (v && typeof v === 'object' && v.$ref ? null : v); const pick = k => (a[k] != null && a[k] !== '' ? a[k] : plain(core[k]));
  const college = /^ncaa/.test(L.key); const bp = pick('birthPlace') || {};
  const add = (key, label, value) => { if (value == null || value === '' || vm.bio.some(b => b.key === key)) return; vm.bio.push({ key, label, value: String(value) }); };
  if (pick('fullName') && pick('fullName') !== pick('displayName')) add('fullName', 'Full name', pick('fullName'));
  add('country', 'Country', pick('citizenship') || bp.country || null);
  add('position', 'Position', vm.header.positionLabel); add('jersey', 'Jersey', pick('jersey') ? `No. ${pick('jersey')}` : null);
  const hand = pick('hand'); add('shoots', 'Shoots', hand && (hand.displayValue || hand.type) ? `${String(hand.displayValue || hand.type).replace(/^(\w)/, c => c.toUpperCase())}-handed` : null);
  if (!college) add('debut', 'Debut', pick('debutYear')); const hs = pick('highSchool'); add('highSchool', 'High school', hs && (hs.name || (typeof hs === 'string' ? hs : null)));
  if (!college && pick('age') != null && !vm.bio.some(b => b.key === 'age')) add('age', 'Age', pick('age'));
  add('status', 'Status', vm.header.status);
  /* ESPN's own league ranks for this season's main numbers */
  const sum = (a.statsSummary && a.statsSummary.statistics) || [];
  const RK = { avgPoints: 'pts', avgRebounds: 'reb', avgAssists: 'ast', fieldGoalPct: 'fgPct', avgSteals: 'stl', avgBlocks: 'blk', threePointFieldGoalPct: 'tpPct', freeThrowPct: 'ftPct' };
  vm.seasonRanks = sum.filter(s => RK[s.name]).map(s => { const k = RK[s.name], d = statDef(k), v = round1(s.value); return Object.assign(d, { value: v, text: fmtStat(v, d.unit), rank: s.rank == null ? null : +s.rank, rankText: str(s.rankDisplayValue) }); });
  vm.seasonRanksLabel = str(a.statsSummary && a.statsSummary.displayName);
  /* by opponent, from the game log */
  const reg = vm.gameLog.rows.filter(r => !/post|play/i.test(r.seasonType || '')); const groups = {};
  reg.forEach(r => { const k = r.opponent && (r.opponent.id || r.opponent.abbr); if (!k) return; (groups[k] = groups[k] || { team: r.opponent, rows: [] }).rows.push(r); });
  vm.splits.byOpponent = Object.values(groups).map(gq => { const s = averageRows(gq.rows); return s ? { key: 'opp-' + (gq.team.id || gq.team.abbr), label: gq.team.displayName || gq.team.short, team: gq.team, games: gq.rows.length, stats: s } : null; }).filter(Boolean).sort((p, q) => q.games - p.games || String(p.label).localeCompare(String(q.label)));
  /* videos: the clip files the Watch tab and stories use, then ESPN's own clips of the player */
  const vids = new Map(); ((x.clips && x.clips.all) || []).filter(c => c.playerIds.includes(vm.id) && c.kind !== 'talk').forEach(c => { if (!vids.has(c.id)) vids.set(c.id, c); });
  ((raw.overview && raw.overview.news) || []).forEach(n => (n.video || n.videos || []).forEach(v => { const c = clipFromSummary(Object.assign({ headline: v.headline || n.headline }, v), L.key, null); if (c && !vids.has(c.id)) vids.set(c.id, Object.assign(c, { gameId: null, playerIds: [vm.id] })); }));
  vm.videos = [...vids.values()].sort((p, q) => Date.parse((q.at || {}).iso || 0) - Date.parse((p.at || {}).iso || 0)).slice(0, 40);
  /* athletes and teams: the ids the story is tagged with (ESPN's categories), so the player page shows only stories about
     this player, else this player's team (the overview feed carries league stories too) */
  const tagIds = (n, type, k) => [...new Set((n.categories || []).filter(c => c && c.type === type).map(c => str(c[k + 'Id'] || (c[k] && c[k].id))).filter(Boolean))];
  vm.news = ((raw.overview && raw.overview.news) || []).filter(n => n && n.headline && !(n.video || n.videos || []).length && !n.premium).slice(0, 20).map(n => ({ id: str(n.id || n.dataSourceIdentifier), headline: str(n.headline), description: str(n.description), published: when(n.published || n.lastModified), image: str(((n.images || []).find(i => i && i.url) || {}).url), type: str(n.type), athletes: tagIds(n, 'athlete', 'athlete'), teams: tagIds(n, 'team', 'team') }));
  const tid = vm.header.team && vm.header.team.id; const evs = (((x.sched && x.sched.events) || []).map(e => { try { return HW.parseEvent(e, L); } catch (err) { return null; } }).filter(Boolean)).map(g => ((x.board || []).find(b => b.id === g.id) || g));
  const pk = pickGames(evs.map(g => shape.gameRow(L, g, ctx, null))); vm.live = pk.live; vm.next = nextBlock(pk.next, tid);
  vm.sections = [['overview', 'Overview', true], ['stats', 'Stats', !!(vm.seasonAverages || vm.career.seasons.length)], ['gameLog', 'Game log', vm.gameLog.rows.length > 0], ['bio', 'Bio', vm.bio.length > 0], ['videos', 'Videos', vm.videos.length > 0]].map(([key, label, available]) => ({ key, label, available: !!available }));
  vm.shotChart = { available: L.sport === 'basketball' && vm.gameLog.rows.length > 0, games: vm.gameLog.rows.slice(0, 5).map(r => r.gameId), call: 'RV.playerShots(league, id)' };
  return vm;
};
/* ---------- Recruits ---------- */
/* PrepRanks' national rank is dense (players on the same score share it) and the list can skip a number when a profile
   did not load. RIVL numbers the board 1 to N with no repeats and no gaps: PrepRanks' rank first, then its score, then
   the services' consensus rank, then the name. The source's own number stays as sourceRank. */
const RANK_BASIS = 'Ordered by the PrepRanks national rank; players PrepRanks ranks the same are ordered by PrepRanks score, then by the services\' consensus rank. Numbered 1 to N with no repeats.';
function boardOrder(list) {
  const rows = (list || []).slice().sort((a, b) => (a.rank || 999) - (b.rank || 999) || (num(b.score) || 0) - (num(a.score) || 0) || (num(a.cons) || 999) - (num(b.cons) || 999) || String(a.n).localeCompare(String(b.n)));
  const count = {}; rows.forEach(r => { count[r.rank] = (count[r.rank] || 0) + 1; });
  const seen = {}; return rows.map((r, i) => { const k = nameSlugOf(r); seen[k] = (seen[k] || 0) + 1; return { r, board: i + 1, tied: (count[r.rank] || 0) > 1, dup: seen[k] > 1 ? seen[k] : 0 }; });
}
/* A recruit's id and address come from the name the list shows and the class it is listed in ("boys-2027-beau-daniels"),
   never from PrepRanks' own address: that can carry another first name (Beau Daniels lives at derek-daniels-2027) or another
   year (AJ Williams, class of 2027, lives at aj-williams-2028), which made a row read as another person or another class.
   The source's address stays as sourceSlug, and RV.recruit still answers to it, so old links keep working. */
const sourceSlugOf = r => String(r.slug || '').split('/').filter(Boolean).pop() || '';
const nameSlugOf = r => slug(r.n) || slug(sourceSlugOf(r).replace(/-\d{4}$/, ''));
const recruitId = (gender, cls, r) => `${gender}-${cls}-${nameSlugOf(r)}`;
/* the list's own class for a row ('27 shows 2027); a row listed under another class is not on this class's board */
const inClass = (r, cls) => r && (r.cls == null || String(r.cls) === String(cls));
/* PrepRanks prints a badge before some committed schools ("LOCK Baylor Bears"); the school is what follows it */
const schoolName = n => (n == null ? null : String(n).replace(/^(?:(?:LOCK|FLIP WATCH|SIGNED|ENROLLED|COMMITTED)\s+)+/i, '').trim() || null);
/* r3 item 6: a school's ESPN team id (the same id for its men's and women's teams), so a commitment or a top school has
   its logo even when the team list did not load or spells the school its own way. Keys are schoolKey() forms. */
const SCHOOL_IDS = { indiana: 84, rutgers: 164, 'st-johns': 2599, duke: 150, 'north-carolina': 153, unc: 153, kentucky: 96, kansas: 2305, uconn: 41, connecticut: 41, michigan: 130, 'michigan-state': 127,
  'ohio-state': 194, purdue: 2509, illinois: 356, iowa: 2294, wisconsin: 275, minnesota: 135, nebraska: 158, northwestern: 77, maryland: 120, 'penn-state': 213, ucla: 26, usc: 30, 'southern-california': 30,
  oregon: 2483, washington: 264, arizona: 12, 'arizona-state': 9, utah: 254, colorado: 38, baylor: 239, texas: 251, 'texas-tech': 2641, tcu: 2628, oklahoma: 201, 'oklahoma-state': 197, 'iowa-state': 66,
  'kansas-state': 2306, 'west-virginia': 277, houston: 248, cincinnati: 2132, byu: 252, ucf: 2116, alabama: 333, auburn: 2, arkansas: 8, florida: 57, georgia: 61, lsu: 99, 'ole-miss': 145, mississippi: 145,
  'mississippi-state': 344, missouri: 142, 'south-carolina': 2579, tennessee: 2633, 'texas-a-and-m': 245, 'texas-am': 245, vanderbilt: 238, villanova: 222, georgetown: 46, marquette: 269, creighton: 156,
  xavier: 2752, providence: 2507, 'seton-hall': 2550, butler: 2086, depaul: 305, gonzaga: 2250, virginia: 258, 'virginia-tech': 259, louisville: 97, syracuse: 183, 'notre-dame': 87, miami: 2390,
  'miami-fl': 2390, 'florida-state': 52, clemson: 228, 'nc-state': 152, 'wake-forest': 154, 'georgia-tech': 59, pittsburgh: 221, pitt: 221, 'boston-college': 103, stanford: 24, california: 25, cal: 25,
  smu: 2567, memphis: 235, 'san-diego-state': 21, 'st-marys': 2608, dayton: 2168, vcu: 2670, 'oregon-state': 204, 'washington-state': 265, 'utah-state': 328, unlv: 2439, 'wichita-state': 2724 };
const SCHOOL_MASCOT = / (hoosiers|scarlet knights|red storm|blue devils|tar heels|wildcats|jayhawks|huskies|wolverines|spartans|buckeyes|boilermakers|fighting illini|hawkeyes|badgers|golden gophers|cornhuskers|terrapins|nittany lions|bruins|trojans|ducks|sun devils|utes|buffaloes|bears|longhorns|red raiders|horned frogs|sooners|cowboys|cyclones|mountaineers|cougars|bearcats|knights|crimson tide|tigers|razorbacks|gators|bulldogs|rebels|gamecocks|volunteers|aggies|commodores|golden eagles|bluejays|musketeers|friars|pirates|blue demons|cavaliers|hokies|cardinals|orange|fighting irish|hurricanes|seminoles|wolfpack|demon deacons|yellow jackets|panthers|eagles|cardinal|golden bears|mustangs|aztecs|gaels|flyers|rams|beavers|rebels|shockers)$/;
/* one form for a school's name however a source spells it: "St. John's" = "St John's" = "Saint John's (NY)", "Indiana Hoosiers" = "Indiana" */
function schoolKey(n) {
  let t = String(n || '').toLowerCase().replace(/[‘’']/g, '').replace(/\./g, '').replace(/&/g, ' and ').replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/^the /, '').replace(/^university of /, '').replace(/ university$/, '').replace(/^saint /, 'st ').replace(SCHOOL_MASCOT, '').trim();
  return slug(t);
}
function schoolTeam(name, lk, ctx) {
  const L = LEAGUES[lk]; const want = schoolKey(SCHOOL_ALIAS[slug(name)] || name); if (!want || !L) return null;
  const all = ctx && ctx.idx && ctx.idx[lk] ? Object.values(ctx.idx[lk].byId) : [];
  const hit = all.find(t => schoolKey(t.name) === want) || all.find(t => schoolKey(t.short) === want) || all.find(t => schoolKey(t.loc) === want);
  if (hit) return teamModel(L, hit, ctx);
  const id = SCHOOL_IDS[want];
  /* a prefix match last, and never for a school the id list knows ("Indiana" is not "Indiana State") */
  if (!id) { const pre = all.find(t => slug(t.name).startsWith(slug(name) + '-') && !/-state-/.test(slug(t.name).slice(slug(name).length))); return pre ? teamModel(L, pre, ctx) : null; }
  if (ctx && ctx.idx && ctx.idx[lk] && ctx.idx[lk].byId[String(id)]) return teamModel(L, ctx.idx[lk].byId[String(id)], ctx);
  const nm = String(name).replace(/ University$/, '').replace(SCHOOL_MASCOT_TITLE, '').trim();
  return teamModel(L, { id: String(id), name: nm, short: nm, loc: nm }, ctx);
}
const SCHOOL_MASCOT_TITLE = new RegExp(SCHOOL_MASCOT.source, 'i');
PX.recruitRow = function (row, r, o, gender, cls, ctx) {
  const lk = gender === 'girls' ? 'ncaaw' : 'ncaam';
  return Object.assign(row, { id: recruitId(gender, cls, r) + (o.dup ? '-' + o.dup : ''), gender, genderLabel: GENDERS[gender], cls: String(cls), rank: o.board, sourceRank: r.rank || null, tied: o.tied, consensusRank: num(r.cons),
    stars: null, starsNote: 'Not collected yet', club: str(r.club), flip: !!r.flip, region: null,
    offers: (r.top || []).map(schoolName).filter(Boolean).map(n => ({ name: n.replace(/ University$/, ''), team: schoolTeam(n, lk, ctx) })), offersKind: r.commitTo ? 'committed' : (r.top || []).length ? 'top schools' : null,
    hsStats: null, videos: [] });
};
/* ---------- Injuries: the league's whole report ---------- */
const SEV = s => (/season/i.test(s) ? 5 : /^out$/i.test(s) ? 4 : /doubt/i.test(s) ? 3 : /quest|game.?time|day.?to.?day/i.test(s) ? 2 : /prob/i.test(s) ? 1 : 0);
const STATUS_WORD = s => (/season/i.test(s) ? 'Out for season' : /^out$/i.test(s) ? 'Out' : /doubt/i.test(s) ? 'Doubtful' : /quest/i.test(s) ? 'Questionable' : /game.?time/i.test(s) ? 'Game-time decision' : /day.?to.?day/i.test(s) ? 'Day-to-day' : /prob/i.test(s) ? 'Probable' : /suspen/i.test(s) ? 'Suspended' : str(s));
PX.injuries = function (lks, live, file, hub, ctx) {
  const rows = [];
  lks.forEach(lk => { const L = LEAGUES[lk]; const ppg = ppgMap(hub, lk); const F = (file && file.leagues && file.leagues[lk]) || null; const seen = new Set();
    const logOf = pid => { if (!F || !F.all) return null; const hits = Object.values(F.all).filter(e => e.pid === pid && !e.cleared); return hits.sort((a, b) => String(b.last || '').localeCompare(String(a.last || '')))[0] || null; };
    const push = (o) => { if (!o.player || !o.player.id || seen.has(o.player.id)) return; seen.add(o.player.id); rows.push(o); };
    const lv = live[lk];
    if (lv && lv.teams) lv.teams.forEach(t => (t.injuries || []).forEach(i => { const base = injuryRow(L, i, ctx, ppg); const e = base.player ? logOf(base.player.id) : null; const tid = String(t.id || ''); const team = tid ? teamModel(L, { id: tid, name: t.displayName }, ctx) : null;
      push(Object.assign(base, { league: lk, leagueLabel: LEAGUE_LABEL[lk], team, statusWord: STATUS_WORD(base.status || ''), severity: SEV(base.status || ''), longComment: str(i.longComment) || (e ? str(e.long) : null), firstSeen: e ? whenDay(e.first) : null, history: e ? (e.log || []).map(q => ({ day: whenDay(q.d), status: STATUS_WORD(q.s) })) : [] })); }));
    /* RIVL's own log stands in for the report only when ESPN's did not answer: when it did, it is the report as it stands now */
    if (!(lv && lv.teams) && F && F.all) (F.current || []).map(k => F.all[k]).filter(Boolean).forEach(e => { const team = e.team && e.team.id ? teamModel(L, { id: e.team.id, name: e.team.name, abbr: e.team.abbr }, ctx) : null;
      push({ player: Object.assign({ id: String(e.pid), league: lk, name: personName(e.name) }, photoOf(L, e.pid, null), { position: str(e.pos), jersey: null, followed: hasPlayer(ctx, lk, String(e.pid)) }), status: str(e.status), detail: str([e.what, e.detail].filter(Boolean).join(', ')), comment: str(e.note), date: whenDay(e.reported || e.first), returnDate: whenDay(e.ret), pointsPerGame: ppg[String(e.pid)] == null ? null : ppg[String(e.pid)],
        league: lk, leagueLabel: LEAGUE_LABEL[lk], team, statusWord: STATUS_WORD(e.status || ''), severity: SEV(e.status || ''), longComment: str(e.long), firstSeen: whenDay(e.first), history: (e.log || []).map(q => ({ day: whenDay(q.d), status: STATUS_WORD(q.s) })) }); });
  });
  rows.sort((a, b) => b.severity - a.severity || (b.pointsPerGame || 0) - (a.pointsPerGame || 0));
  const teams = {}; rows.forEach(r => { const k = r.league + ':' + ((r.team && r.team.id) || 'none'); (teams[k] = teams[k] || { team: r.team, league: r.league, rows: [], out: 0 }).rows.push(r); if (r.severity >= 4) teams[k].out++; });
  return { rows, teams: Object.values(teams).sort((a, b) => String((a.team && a.team.displayName) || '').localeCompare(String((b.team && b.team.displayName) || ''))),
    counts: { total: rows.length, out: rows.filter(r => r.severity >= 4).length, doubtful: rows.filter(r => r.severity === 3).length, questionable: rows.filter(r => r.severity === 2).length, probable: rows.filter(r => r.severity === 1).length, followed: rows.filter(r => r.player.followed || (r.team && r.team.followed)).length },
    sorts: [{ key: 'severity', label: 'Most severe' }, { key: 'newest', label: 'Newest' }, { key: 'return', label: 'Back soonest' }, { key: 'team', label: 'By team' }] };
};
/* ---------- Watch: the clip feed the Watch tab plays ---------- */
const HI9 = /\/hls\/espn\/9x16\/(.+)\/([^/]+)\/playlist\.m3u8/;
function withSources(c) {
  const m = HI9.exec(c.hls || ''); const big = m ? `${CDN}9x16/${m[1]}/${m[2]}.mp4` : null;
  c.mp4Vertical = big; c.sources = [big ? { kind: 'mp4', shape: 'upright', width: 1080, height: 1920, url: big } : null, c.hls ? { kind: 'hls', shape: 'upright', width: 406, height: 720, url: c.hls } : null, c.mp4 ? { kind: 'mp4', shape: 'wide', width: null, height: null, url: c.mp4 } : null].filter(Boolean);
  return c;
}
/* the app's own rule (views.js v465): the 1080x1920 file on Wi-Fi or an unknown connection, the upright stream on a cellular,
   slow or data-saving one; Settings (hw:v5:vq) can force either way. Returns one source from clip.sources. */
function clipSource(c, o) {
  const s = (c && c.sources) || []; const big = s.find(x => x.kind === 'mp4' && x.shape === 'upright'), mid = s.find(x => x.kind === 'hls'), wide = s.find(x => x.shape === 'wide');
  let mode = (o && o.mode) || null; if (!mode) { try { mode = HW.store.get('v5:vq', 'auto'); } catch (e) { mode = 'auto'; } }
  let want = mode === 'always' ? true : mode === 'never' ? false : null;
  if (want == null) { const cn = (o && o.connection) || (typeof navigator !== 'undefined' && navigator.connection) || {}; want = !(cn.saveData || /cellular/.test(cn.type || '') || /2g|3g/.test(cn.effectiveType || '')); }
  return (want && big) || mid || big || wide || null;
}
PX.watch = function (feedName, x) {
  const ctx = x.ctx, now = nowMs(); const all = (x.clips.all || []).filter(c => c.kind !== 'talk' || feedName === 'all');
  const hubP = {}; ORDER.forEach(lk => { (((x.hub && x.hub.leagues && x.hub.leagues[lk]) || {}).players || []).forEach(p => { hubP[lk + ':' + p.id] = p; }); });
  const tag = c => { const L = LEAGUES[c.league]; const teams = L ? c.teamIds.map(id => teamModel(L, { id }, ctx)).filter(Boolean) : []; const players = L ? c.playerIds.map(id => hubP[c.league + ':' + id] ? hubPlayer(L, hubP[c.league + ':' + id], ctx) : null).filter(Boolean) : [];
    return Object.assign(withSources(clone(c)), { teams, players, followed: teams.some(t => t.followed) || players.some(p => p.followed) }); };
  const age = c => (now - Date.parse((c.at || {}).iso || 0)) / 864e5; const fol = c => c.teamIds.some(id => hasTeam(ctx, c.league, id)) || c.playerIds.some(id => hasPlayer(ctx, c.league, id));
  const playScore = c => -Math.min(7, age(c)) * 2 + (c.kind === 'play' ? 25 * Math.abs(c.swing || 0) + (c.gameWinner ? 5 : c.clutch ? 3 : 0) + (['block', 'steal', 'pass'].includes(c.playKind) ? 1.2 : 0) : 0) + (fol(c) ? 4 : 0);
  let list; const m = /^(league|team|player|game):(.+)$/.exec(feedName || '');
  if (feedName === 'following') list = all.filter(fol).sort((a, b) => Date.parse(b.at.iso) - Date.parse(a.at.iso));
  else if (feedName === 'top') list = all.filter(c => c.kind === 'play' && age(c) <= 2).sort((a, b) => (Math.abs(b.swing || 0) + (b.gameWinner ? 1 : b.clutch ? 0.5 : 0)) - (Math.abs(a.swing || 0) + (a.gameWinner ? 1 : a.clutch ? 0.5 : 0)));
  else if (m && m[1] === 'league') list = all.filter(c => c.league === m[2]).sort((a, b) => playScore(b) - playScore(a));
  else if (m && m[1] === 'team') { const [lk, id] = m[2].split(':'); list = all.filter(c => c.league === lk && c.teamIds.includes(id)).sort((a, b) => Date.parse(b.at.iso) - Date.parse(a.at.iso)); }
  else if (m && m[1] === 'player') { const [lk, id] = m[2].includes(':') ? m[2].split(':') : [null, m[2]]; list = all.filter(c => (!lk || c.league === lk) && c.playerIds.includes(id)).sort((a, b) => Date.parse(b.at.iso) - Date.parse(a.at.iso)); }
  else if (m && m[1] === 'game') list = all.filter(c => c.gameId === m[2]).sort((a, b) => Date.parse(a.at.iso) - Date.parse(b.at.iso));
  else if (feedName === 'all') list = all.slice().sort((a, b) => Date.parse(b.at.iso) - Date.parse(a.at.iso));
  else list = all.slice().sort((a, b) => playScore(b) - playScore(a));
  /* the whole library is ordered (cheap), and only the page asked for is built out with teams and players */
  const size = Math.max(1, Math.min(200, +(x.limit) || 60)), pages = Math.max(1, Math.ceil(list.length / size)), page = Math.max(0, Math.min(pages - 1, Math.floor(+(x.page) || 0)));
  return { feed: feedName || 'forYou', feeds: [{ key: 'following', label: 'Following' }, { key: 'forYou', label: 'For you' }, { key: 'top', label: 'Top plays' }], clips: list.slice(page * size, page * size + size).map(tag), total: list.length,
    page, pageSize: size, pages, nextPage: page + 1 < pages ? page + 1 : null, kindNote: 'clip.kind and clip.videoKind are for ordering only and are never shown' };
};

/* ---------- empty states: the same keys as a full answer, with nothing in them ---------- */
const EMPTY = {
  today: () => ({ date: todayYmd(), day: whenDay(todayYmd()), league: 'all', isToday: true, follows: { teams: 0, players: 0 }, myTeams: [], myPlayers: [], pills: PX.pills({}, {}), leagues: [], topScorers: [], topRecruits: [] }),
  game: () => ({ league: null, id: null, header: null, lineScore: null, leaders: { basis: null, home: [], away: [] }, box: { available: false, columns: [], home: { team: null, players: [], totals: null }, away: { team: null, players: [], totals: null } }, plays: [], shots: null, teamStats: [], injuries: { home: [], away: [] }, highlights: [], winChance: null, venue: null, tv: { label: null, national: [], local: [] }, officials: [], seriesChance: null, playFilters: { periods: [], kinds: [], teams: [], players: [] }, lineups: { home: null, away: null }, onFloor: null, injuryImpact: null, seasonSeries: null, matchup: null, winChanceReasons: [], officialsDetail: [], sections: [], recap: null }),
  team: () => ({ league: null, id: null, header: { team: null, rank: null, conference: null, standingText: null, streakText: null }, record: { text: null, wins: null, losses: null, home: null, road: null, neutral: null, conference: null, last10: null, streak: null, splitSource: null }, next: null, last: null, live: null, schedule: [], roster: [], rosterNote: null, leaders: [], leadersPartial: false, teamStats: [], marginSource: null, injuries: [], standing: null, stats: null, splits: [], news: [], sections: [] }),
  player: () => ({ league: null, id: null, header: { player: null, team: null, positionLabel: null, injury: null, status: null }, bio: [], seasonAverages: null, lastGames: [], gameLog: { columns: [], rows: [] }, splits: { columns: [], rows: [], byOpponent: [] }, career: { perGameColumns: [], totalsColumns: [], seasons: [], overall: null }, rating: null, seasonRanks: [], seasonRanksLabel: null, videos: [], news: [], next: null, live: null, sections: [], shotChart: { available: false, games: [], call: null } }),
  leaders: () => ({ league: null, label: null, season: null, seasonFinal: false, stat: statDef('pts'), stats: LEADER_STATS.map(statDef), rookies: false, rookiesAvailable: false, qualifier: null, rows: [] }),
  standings: () => ({ league: null, label: null, season: null, mode: null, playoffLines: [], selectedGroup: null, groupList: [], groups: [], rankings: null, polls: [] }),
  recruits: () => ({ gender: 'boys', genderLabel: 'Boys', cls: null, classes: [], source: { name: null, url: null }, rankBasis: null, sourceRanks: { repeated: 0, missing: [] }, notCollected: [], rows: [] }),
  unrivaled: () => ({ season: null, inSeason: false, preseason: false, note: null, hub: { nextNight: null, nextNights: [], recent: [] }, clubs: [], games: [], standings: null, leaders: { basis: null, groups: [] }, players: [], club: null, player: null, game: null }),
  stories: () => ({ subjects: [] }),
  gameReel: () => ({ league: null, gameId: null, game: null, order: 'time', reel: null, clips: [] }),
  recruit: () => ({ recruit: null, gender: null, genderLabel: null, cls: null, around: [], sameSchool: [], source: { name: null, url: null }, rankBasis: null, notCollected: [] }),
  injuries: () => ({ league: null, label: null, note: null, rows: [], teams: [], counts: { total: 0, out: 0, doubtful: 0, questionable: 0, probable: 0, followed: 0 }, sorts: [] }),
  watch: () => ({ feed: null, feeds: [], clips: [], total: 0, page: 0, pageSize: 60, pages: 0, nextPage: null, kindNote: null, follows: { teams: 0, players: 0 } }),
  playerShots: () => ({ league: null, id: null, hoop: HOOP, games: [], list: [], made: 0, attempts: 0, zones: [], trusted: true }),
  teamForm: () => ({ league: null, teamId: null, results: [], available: false })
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
/* round 11 F: the games the saved fixtures carry for one (real calendar) day, each once: the team schedules and the game
   answers' headers, moved to the real calendar as every fixture is */
function fxPastGames(ymd) {
  const F = root.RVFIX; if (!F || !F.vm) return [];
  const want = addDays(ymd, -dayDiff(realToday(), F.anchorDay)); const seen = new Set(); const out = [];
  const add = g => { if (!g || !g.id || !g.start || g.start.ymd !== want || seen.has(g.league + ':' + g.id)) return; seen.add(g.league + ':' + g.id); out.push(g); };
  Object.values(F.vm.team || {}).forEach(t => (t.schedule || []).forEach(s => add(s.game)));
  Object.values(F.vm.game || {}).forEach(a => add(a.header));
  return finish(clone(out).map(g => Object.assign({ hasHighlights: false, featured: false }, g)));
}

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
    if (validYmd(opts.date) && opts.date !== v.date) { const q = fxGet('today', 'quiet'); if (!q.error) { v.leagues = q.leagues; v.pills = q.pills; } v.date = opts.date; v.day = whenDay(opts.date, { ref: realToday() }); v.isToday = false;
      /* round 11 F (For you's endless feed asks with feed: true): another day holds the games the saved fixtures carry
         for it, the captured team schedules and game answers, as they were saved (only their dates move with the calendar) */
      if (opts.feed) { const past = fxPastGames(opts.date); if (past.length) v.leagues = ORDER.map(lk => ({ league: lk, label: LEAGUE_LABEL[lk] || lk, gender: null, inSeason: true, note: null, failed: false, counts: null, games: past.filter(g => g.league === lk), featuredIds: [] })).filter(l => l.games.length); } }
    if (opts.league && LEAGUES[opts.league]) { const lk = opts.league; v.league = lk; v.leagues = v.leagues.filter(l => l.league === lk || (lk === 'wnba' && l.league === 'unrivaled')); v.myTeams = v.myTeams.filter(m => m.team && m.team.league === lk); v.myPlayers = (v.myPlayers || []).filter(m => m.league === lk); v.topScorers = v.topScorers.filter(s => s.league === lk); }
    return v;
  }
  try {
    const now = realToday(), ymd = validYmd(opts.date) ? opts.date : now, lks = leagueList(opts.league); const follows = readFollows();
    const mine = follows.teams.filter(f => lks.includes(f.league)); const mp = follows.players.filter(f => lks.includes(f.league));
    const myLks = [...new Set([...mine, ...mp].map(f => f.league))];
    /* team schedules: followed teams, and the team stored with each followed player (checked against the league list below) */
    const schedKeys = [...new Set([...mine.map(f => f.league + ':' + f.id), ...mp.filter(f => f.teamId).map(f => f.league + ':' + f.teamId)])];
    const schedOf = k => { const [lk, id] = k.split(':'); return HW.jSoft(`${HW.API(LEAGUES[lk])}/teams/${id}/schedule`, 300000); };
    /* the pills count every league, so the other leagues' scoreboards are read too (the same cached call the app makes) */
    const others = ORDER.filter(lk => !lks.includes(lk));
    const [ctx, boards, todayBoards, standings, scheds, logs, otherBoards, hub, recruits, feed, unr] = await Promise.all([
      baseCtx(lks),
      Promise.all(lks.map(lk => HW.scoreboard(LEAGUES[lk], ymd).catch(() => null))),
      Promise.all(myLks.map(lk => HW.scoreboard(LEAGUES[lk], now).catch(() => null))),
      Promise.all(myLks.map(lk => soft(HW.standings(LEAGUES[lk])))),
      Promise.all(schedKeys.map(schedOf)),
      Promise.all(mp.map(f => soft(HW.jSoft(`${HW.WEB(LEAGUES[f.league])}/athletes/${f.id}/gamelog`, 600000), 6000))),
      Promise.all(others.map(lk => soft(HW.scoreboard(LEAGUES[lk], ymd), 5000))),
      dataFile('leaders.json'), dataFile('recruits.json'), dataFile('feed.json'), dataFile('unrivaled.json')]);
    /* round 11: the day turns at midnight; in the small hours last night's boards are read too, and a game on them that is
       still being played is carried onto today's Live list (it stays on Yesterday as well) */
    const late = ymd === now && HW.lateHours && HW.lateHours();
    const lastNight = late ? await Promise.all(ORDER.map(lk => soft(HW.scoreboard(LEAGUES[lk], addDays(now, -1)), 5000))) : [];
    const carried = {}; ORDER.forEach((lk, i) => { const gs = (lastNight[i] || []).filter(g => g.state === 'in'); if (gs.length) carried[lk] = gs; });
    ctx.clipGames = clipIndex(feed, null).games;
    const raw = { date: ymd, league: opts.league && LEAGUES[opts.league] ? opts.league : 'all', lks, carried, boards: {}, todayBoards: {}, standings: {}, scheds: {}, logs: {}, fctx: {}, hub, recruits, unrivaled: unr, wantUnrivaled: !opts.league || opts.league === 'all' || opts.league === 'wnba', fetchedAt: Date.now() };
    lks.forEach((lk, i) => { raw.boards[lk] = boards[i]; }); myLks.forEach((lk, i) => { raw.todayBoards[lk] = todayBoards[i] || []; raw.standings[lk] = standings[i]; }); schedKeys.forEach((k, i) => { raw.scheds[k] = scheds[i]; }); mp.forEach((f, i) => { raw.logs[f.league + ':' + f.id] = logs[i]; });
    /* a followed player who changed teams: the league list knows his team now; read that team's schedule too */
    const moved = mp.map(f => { const hp = (((hub && hub.leagues && hub.leagues[f.league]) || {}).players || []).find(p => String(p.id) === f.id); const t = hp && ctx.idx[f.league] && ctx.idx[f.league].byAbbr[String(hp.team || '').toUpperCase()]; return t ? f.league + ':' + t.id : null; }).filter(k => k && !(k in raw.scheds));
    if (moved.length) { const more = await Promise.all([...new Set(moved)].map(k => soft(schedOf(k), 6000))); [...new Set(moved)].forEach((k, i) => { raw.scheds[k] = more[i]; }); }
    /* no win chance on rows (the game page only), so Games loads no forecast context and asks nothing per game */
    const vm = shape.today(raw, ctx);
    vm.myPlayers = PX.myPlayers(raw, ctx);
    const counts = {}, failed = {}; vm.leagues.forEach(l => { counts[l.league] = { total: l.counts.total, live: l.counts.live }; failed[l.league] = !!l.failed; });
    others.forEach((lk, i) => { const gs = otherBoards[i]; counts[lk] = { total: (gs || []).length, live: (gs || []).filter(g => g.state === 'in').length + (carried[lk] || []).length }; failed[lk] = gs == null; });
    if (!counts.unrivaled && unr && raw.wantUnrivaled === false) { const u = shape.unrivaled(unr, null, ctx); const n = u.empty ? 0 : u.games.filter(q => q.start && q.start.ymd === ymd).length; if (n) counts.unrivaled = { total: n, live: 0 }; }
    vm.pills = PX.pills(counts, failed);
    return finish(vm);
  } catch (e) { return fail('today', null, e); }
}
async function game(league, id) {
  await FX.ready; if (FX.on) return currentRecords(fxGet('game', isEmptyAsk(league, id) ? 'empty' : `${league}/${id}`), fxRecords(league));
  const L = LEAGUES[league]; if (!L || !id) return finish(emptyOf('game', { league: league || null, id: id == null ? null : String(id) }, 'not-found', 'Game not found.'));
  try {
    const [d, ctx, hub, feed, stories] = await Promise.all([HW.jSoft(`${HW.API(L)}/summary?event=${encodeURIComponent(id)}`, 20000), baseCtx([league]), dataFile('leaders.json'), dataFile('feed.json'), dataFile('stories.json')]);
    const date = d && d.header && d.header.competitions && d.header.competitions[0] && d.header.competitions[0].date;
    /* the game summary's header has no competition note ("NBA Cup - Quarterfinals"); the day's scoreboard does */
    const [fctx, board] = await Promise.all([date ? forecastCtxFor(L, HW.ymdOf(date)) : null, date ? soft(HW.scoreboard(L, HW.ymdOf(date)), CFG.softMs, []) : []]);
    const clips = clipIndex(feed, null); ctx.clipGames = clips.games;
    const x = { ctx, hub, fctx, clips, stories, clipsUpdated: feed && feed.updated, fetchedAt: Date.now() }; const vm = shape.game(L, id, d, x);
    const onBoard = (board || []).find(q => String(q.id) === String(id));
    if (onBoard && onBoard.note && vm.header && !vm.header.note) { vm.header.note = str(onBoard.note); if (x.g) x.g.note = onBoard.note; }
    /* the forecast behind the win chance, for its reasons, the pregame call and the matchup */
    /* the same inputs as the game's row (chanceOf): kept ones if a row got there first, else the summary's; the percent,
       its reasons and the projected score all come from that one forecast. ESPN's play by play trace stays for the chart. */
    if (x.g && fctx && !x.g.tbd) chanceInputs(L, x.g, d);
    if (x.g && fctx && !x.g.tbd) { try { x.forecast = forecastOf(L, x.g, fctx); const pre = forecastOf(L, Object.assign({}, x.g, { state: 'pre' }), fctx); const c = chanceFrom(pre); x.pregame = c ? { homePct: c.homePct, awayPct: c.awayPct } : null; } catch (e) { x.forecast = null; x.pregame = null; } }
    if (x.g && fctx && hasWC()) { x.wc = chanceOf(L, x.g, fctx);
      const pre = chanceOf(L, Object.assign({}, x.g, { state: 'pre' }), fctx); if (pre) x.pregame = { homePct: pre.homePct, awayPct: pre.awayPct }; }
    return finish(PX.game(vm, L, d, x));
  } catch (e) { return fail('game', { league, id: String(id) }, e); }
}
async function team(league, id) {
  await FX.ready; if (FX.on) return fxGet('team', isEmptyAsk(league, id) ? 'empty' : `${league}/${id}`);
  const L = LEAGUES[league]; if (!L || !id) return finish(emptyOf('team', { league: league || null, id: id == null ? null : String(id) }, 'not-found', 'Team not found.'));
  try {
    const hub0 = await soft(dataFile('leaders.json'), 4000); const yr = (hub0 && hub0.leagues && hub0.leagues[league] && hub0.leagues[league].year) || HW.seasonYear();
    const statsUrl = `${HW.ESPN.core}sports/basketball/leagues/${L.path.split('/')[1]}/seasons/${yr}/types/2/teams/${id}/statistics`;
    /* round 11: the NBA depth chart (ESPN core: positions pg to c, athletes by rank; each athlete a $ref; the same host as the
       team statistics above). WNBA and college have none. Asked for alongside the rest. */
    const depthP = league === 'nba' ? soft(HW.jSoft(`${HW.ESPN.core}sports/basketball/leagues/nba/seasons/${yr}/teams/${id}/depthcharts`, 3600000), 5000) : Promise.resolve(null);
    let [roster, sched, standings, injuries, rankings, hub, feed, ctx, todayBoard, teamStatsCore, news] = await Promise.all([HW.jSoft(`${HW.API(L)}/teams/${id}/roster`, 900000), HW.jSoft(`${HW.API(L)}/teams/${id}/schedule`, 300000), soft(HW.standings(L)), soft(HW.injuries(L)), soft(HW.rankings(L)), dataFile('leaders.json'), dataFile('feed.json'), baseCtx([league]), soft(HW.scoreboard(L, realToday()), CFG.softMs, []), soft(HW.jSoft(statsUrl, 3600000), 6000), soft(HW.jSoft(`${HW.API(L)}/news?limit=10&team=${id}`, 600000), 6000)]);
    const depth = await depthP;
    let rosterNote = null;
    if (!(roster && (roster.athletes || []).length)) {   // the roster feed sometimes answers empty; ask by season, as the app does
      const y = (roster && roster.season && roster.season.year) || HW.seasonYear();
      for (const yr of [y, y - 1]) { const r2 = await HW.jSoft(`${HW.API(L)}/teams/${id}/roster?season=${yr}`, 300000); if (r2 && (r2.athletes || []).length) { roster = Object.assign({}, r2, { team: (roster && roster.team) || r2.team }); if (yr !== y) rosterNote = "Last season's roster. This season's is not published yet."; break; } }
    }
    ctx.clipGames = clipIndex(feed, null).games;
    const raw = { roster, depth, sched, standings, injuries, rankings, hub, todayBoard: todayBoard || [], rosterNote, teamStatsCore, news, fetchedAt: Date.now() };
    return finish(PX.team(shape.team(L, id, raw, ctx), L, raw, ctx));
  } catch (e) { return fail('team', { league, id: String(id) }, e); }
}
async function player(league, id) {
  await FX.ready; if (FX.on) return fxGet('player', isEmptyAsk(league, id) ? 'empty' : `${league}/${id}`);
  const L = LEAGUES[league]; if (!L || !id) return finish(emptyOf('player', { league: league || null, id: id == null ? null : String(id) }, 'not-found', 'Player not found.'));
  try {
    const W = HW.WEB(L), coreUrl = `${HW.ESPN.core}sports/basketball/leagues/${L.path.split('/')[1]}/athletes/${id}`;
    let [bio, overview, gamelog, stats, core, hub, ctx, feed] = await Promise.all([HW.jSoft(`${W}/athletes/${id}`, 3600000), HW.jSoft(`${W}/athletes/${id}/overview`, 600000), HW.jSoft(`${W}/athletes/${id}/gamelog`, 600000), HW.jSoft(`${W}/athletes/${id}/stats`, 3600000), HW.jSoft(coreUrl, 3600000), dataFile('leaders.json'), baseCtx([league]), dataFile('feed.json')]);
    if (!bio) bio = await HW.jSoft(`${W}/athletes/${id}`, 0);   // one retry: the bio feed drops requests now and then
    const rating = HW.rating ? await soft(HW.rating.get(L, id), 6000) : null; let ratingSummary = null; try { ratingSummary = rating ? HW.rating.summary(rating) : null; } catch (e) { ratingSummary = null; }
    const raw = { bio, overview, gamelog, stats, core, hub, rating, ratingSummary, fetchedAt: Date.now() };
    let clips = clipIndex(feed, null); if (clips.all.filter(c => c.playerIds.includes(String(id))).length < 6) clips = clipIndex(feed, await soft(dataFile('feed-old.json'), 6000));   // the four-week library only when the newest file is thin for this player
    const vm = shape.player(L, id, raw, ctx); const tid = !vm.empty && vm.header.team && vm.header.team.id;
    const [sched, board] = tid ? await Promise.all([soft(HW.jSoft(`${HW.API(L)}/teams/${tid}/schedule`, 300000), 6000), soft(HW.scoreboard(L, realToday()), 5000, [])]) : [null, []];
    return finish(PX.player(vm, L, raw, ctx, { clips, sched, board }));
  } catch (e) { return fail('player', { league, id: String(id) }, e); }
}
async function leaders(league, opts) {
  await FX.ready; const L = LEAGUES[league]; opts = opts || {};
  if (!L || isEmptyAsk(league, opts)) return finish(emptyOf('leaders', { league: L ? league : null }, L || FX.on ? null : 'not-found', L || FX.on ? null : 'League not found.'));
  try {
    const stat = LEADER_STATS.includes(opts.stat) ? opts.stat : 'pts'; const mode = opts.mode === 'totals' ? 'totals' : 'perGame';
    const [hub, ctx] = await Promise.all([dataFile('leaders.json'), baseCtx([league])]);
    const lg = hub && hub.leagues && hub.leagues[league]; const curYear = (lg && lg.year) || HW.seasonYear();
    const want = seasonYear(opts.season); const year = want == null ? curYear : want;
    const seasons = leaderSeasons(league, curYear);
    if (!seasons.some(s => s.year === year)) return finish(emptyOf('leaders', { league, label: LEAGUE_LABEL[league], stat: statDef(stat), seasons: leaderSeasons(league, curYear), modes: leaderModes(league, stat) }, 'not-found', `No ${LEAGUE_LABEL[league]} leaders for season ${opts.season}: the feed answers ${seasonLabel(league, LEADER_FIRST[league])} to ${seasonLabel(league, curYear)}.`));
    /* this season per game: the nightly league file (RIVL's qualifier, rookie flags) */
    if (year === curYear && mode === 'perGame' && lg) {
      const v = shape.leaders(L, hub, Object.assign({}, opts, { stat }), ctx);
      return finish(Object.assign(v, { mode: 'perGame', modes: leaderModes(league, stat), seasonYear: curYear, seasons: leaderSeasons(league, curYear), source: { name: 'data/leaders.json (from ESPN statistics)', basis: 'RIVL qualifier' } }));
    }
    /* a past season, or totals: ESPN's statistics feed */
    const src = LEADER_FEED[stat]; const qual = mode === 'perGame'; const sort = qual ? src.avg : src.total;
    const meta = { mode, year, currentYear: curYear };
    if (!sort || (mode === 'totals' && !(FEED_TOTALS[league] || []).includes(stat))) return finish(emptyOf('leaders', { league, label: LEAGUE_LABEL[league], stat: statDef(stat), mode, modes: leaderModes(league, stat), seasonYear: year, season: seasonLabel(league, year), seasons }, 'no-totals', `ESPN's ${LEAGUE_LABEL[league]} feed has no season total for ${statDef(stat).long.toLowerCase()}.`));
    let d;
    if (FX.on) d = clone(((root.RVFIX.espn || {}).leaders || {})[leaderFxKey(league, year, sort, qual)] || null);
    else {
      const limit = Math.max(1, Math.min(200, Math.floor(+opts.limit) || 50)); const pages = Math.ceil(limit / 100);
      const got = await Promise.all(Array.from({ length: pages }, (_, i) => HW.jSoft(leaderUrl(L, year, sort, qual, Math.min(100, limit), i + 1), year < curYear ? 86400000 : 1800000)));
      d = got[0] ? Object.assign({}, got[0], { athletes: got.reduce((a, g) => a.concat((g && g.athletes) || []), []).slice(0, limit) }) : null;
    }
    if (!d && FX.on) return finish(emptyOf('leaders', { league, label: LEAGUE_LABEL[league], stat: statDef(stat), seasons: leaderSeasons(league, curYear), modes: leaderModes(league, stat) }, 'not-found', `No fixture for leaders ${leaderFxKey(league, year, sort, qual)}.`));
    return finish(shape.leadersFeed(L, d, { stat }, ctx, meta));
  } catch (e) { return fail('leaders', { league }, e); }
}
async function standings(league, opts) {
  await FX.ready;
  if (FX.on) {
    const v = fxGet('standings', isEmptyAsk(league, opts) ? 'empty' : String(league)); if (opts && opts.group && !v.empty) { const want = slug(opts.group); v.groups = v.groups.filter(g => g.id === want || slug(g.abbr) === want); v.selectedGroup = v.groups.length ? v.groups[0].id : null; v.empty = !v.groups.length; }
    /* the polls come from the saved raw rankings answer, read by the engine's own reader, so offline runs the live path */
    const raw = ((root.RVFIX.espn || {}).rankings || {})[league]; const L = LEAGUES[league];
    if (L && !v.empty && L.standingsMode === 'conferences') { (v.groups || []).forEach(g => (g.rows || []).forEach(r => { r.pos = r.position; r.w = r.wins; r.l = r.losses; })); confOrder(L, v); delete v.confOrdered; (v.groups || []).forEach(g => (g.rows || []).forEach(r => { r.position = r.pos; delete r.pos; delete r.w; delete r.l; })); }
    if (raw && L && !v.empty) { const pm = pollModels(L, HW.pollsFrom(raw), await baseCtx([league]), recordsOf(v)); v.polls = clean(pm); v.rankings = v.polls.find(p => p.key === 'ap') || v.polls[0] || null; }
    else if (!('polls' in v)) v.polls = v.rankings ? [Object.assign({ key: /\bAP\b/.test(v.rankings.poll || '') ? 'ap' : null, date: null }, v.rankings)] : [];
    return v;
  }
  const L = LEAGUES[league]; if (!L) return finish(emptyOf('standings', null, 'not-found', 'League not found.'));
  try {
    let [st, pl, ctx] = await Promise.all([soft(HW.standings(L), 12000), soft(HW.polls(L)), baseCtx([league])]);
    /* the feed answered with no table (a pro league between seasons): the last completed season's final standings */
    if (st && !(st.groups || []).some(g => (g.rows || []).length) && L.key === 'wnba') st = (await lastFinalTable(L)) || st;
    return finish(shape.standings(L, st, pl, opts || {}, ctx));
  } catch (e) { return fail('standings', { league }, e); }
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

/* RV.teamForm(league, teamId): the team's last five results, oldest first and newest last, from ESPN's team schedule
   (finished games only, real scores, never worked out from a streak). Asked only when a screen shows form (the
   standings Form view), one team at a time, and cached with the schedule feed (5 minutes).
   {league, teamId, results:[{gameId, letter ('W' | 'L'), won, score ("112-104", this team first), opponent:{id, abbr,
   name}, isHome, when}], available (false when the schedule did not answer), empty, error} */
shape.teamForm = function (L, id, evs, source) {
  id = String(id);
  const done = (evs || []).filter(g => g && statusOf(g) === 'final' && g.home && g.away && (String(g.home.id) === id || String(g.away.id) === id) && num(g.home.score) != null && num(g.away.score) != null && num(g.home.score) !== num(g.away.score))
    .sort((a, b) => Date.parse(a.date || 0) - Date.parse(b.date || 0)).slice(-5);
  const results = done.map(g => { const home = String(g.home.id) === id; const us = home ? g.home : g.away, them = home ? g.away : g.home; const won = num(us.score) > num(them.score);
    return { gameId: String(g.id), letter: won ? 'W' : 'L', won, score: `${num(us.score)}-${num(them.score)}`, opponent: { id: str(them.id), abbr: str(them.abbr), name: str(them.name || them.short) }, isHome: home, when: when(g.date) }; });
  return { league: L.key, teamId: id, results, available: true, empty: !results.length, error: null, updatedAt: stamp(null, source) };
};
const FORM_MAX = 6; let formBusy = 0; const formWait = [];
async function formTurn(run) {
  if (formBusy >= FORM_MAX) await new Promise(r => formWait.push(r));   // the slot is handed over by the one finishing
  else formBusy++;
  try { return await run(); } finally { const next = formWait.shift(); if (next) next(); else formBusy--; }
}
async function teamForm(league, id) {
  await FX.ready; const L = LEAGUES[league];
  if (!L || !id || isEmptyAsk(league, id)) return finish(emptyOf('teamForm', { league: L ? league : null, teamId: id == null ? null : String(id), results: [], available: false }, L && id ? null : 'not-found', L && id ? null : 'Team not found.'));
  try {
    if (FX.on) {
      /* offline: the saved team answers (their schedules are real captures); a team with no saved schedule has no form */
      const t = root.RVFIX.vm.team && root.RVFIX.vm.team[`${league}/${id}`];
      const evs = t && t.schedule ? t.schedule.filter(x => x.game).map(x => ({ id: x.game.id, date: x.game.start && x.game.start.iso, state: x.game.status === 'final' ? 'post' : x.game.status === 'live' ? 'in' : 'pre', home: { id: x.game.home.id, abbr: x.game.home.abbr, name: x.game.home.name, score: x.game.home.score }, away: { id: x.game.away.id, abbr: x.game.away.abbr, name: x.game.away.name, score: x.game.away.score } })) : null;
      if (!evs) return finish(Object.assign(emptyOf('teamForm', { league, teamId: String(id), results: [], available: false }, 'feed', 'No saved schedule for this team.')));
      return finish(shape.teamForm(L, id, evs, 'saved ESPN team schedule'));
    }
    /* a team schedule is 0.35 to 1.4 MB (every game of the season), and the NBA Form view asks for 30 at once: so at most
       FORM_MAX are read at a time (the rest wait their turn instead of timing out), each may take as long as the fetch
       itself allows, and one that did not answer is asked once more before the form is called unavailable */
    const url = `${HW.API(L)}/teams/${id}/schedule`;
    let sched = await formTurn(() => soft(HW.jSoft(url, 300000), 26000));
    if (!sched || !sched.events) sched = await formTurn(() => soft(HW.jSoft(url, 300000), 26000));
    if (!sched || !sched.events) return finish(emptyOf('teamForm', { league, teamId: String(id), results: [], available: false }, 'feed', 'The team schedule did not answer.'));
    const evs = sched.events.map(e => { try { return HW.parseEvent(e, L); } catch (err) { return null; } }).filter(Boolean);
    return finish(shape.teamForm(L, id, evs, 'ESPN team schedule'));
  } catch (e) { return fail('teamForm', { league, teamId: String(id), results: [], available: false }, e); }
}
/* RV.recruit(id): one prospect, by the id a recruit row carries ("girls-2027-jordyn-palmer") or by the bare name slug */
async function recruit(id) {
  await FX.ready; if (isEmptyAsk(id) || !id) return finish(emptyOf('recruit', null, id ? null : 'not-found', id ? null : 'Recruit not found.'));
  try {
    let want = String(id).toLowerCase().replace(/^.*\/recruits\//, '').replace(/\/$/, ''); const m = /^(boys|girls)-(\d{4})-(.+)$/.exec(want);
    let clsHint = null; if (!m) { const y = /^(.+)-(\d{4})$/.exec(want); if (y) { want = y[1]; clsHint = y[2]; } }   // the source's own slug ("lewis-uvwo-2027") or a recruits row's slug
    const rec = await dataFile('recruits.json'); if (!rec) return finish(emptyOf('recruit', null, 'data', 'data/recruits.json did not load.'));
    const genders = m ? [m[1]] : ['boys', 'girls']; let hit = null;
    /* the row's own id ("boys-2027-beau-daniels"), then a bare name slug, then PrepRanks' address with or without its year
       ("derek-daniels-2027", "aj-williams-2028"), which is how older links were written */
    const tail = m ? m[3] : want; const tailNoYear = tail.replace(/-\d{4}$/, '');
    const matches = (g, cls, x) => { const id = recruitId(g, cls, x); const src = sourceSlugOf(x).toLowerCase(); return (m ? id === want : id === `${g}-${cls}-${want}`) || id === `${g}-${cls}-${tail}` || src === tail || src === `${tail}-${clsHint || ''}` || src.replace(/-\d{4}$/, '') === tailNoYear; };
    for (const g of genders) for (const cls of Object.keys(rec[g] || {})) { if ((m && cls !== m[2]) || (clsHint && !m && cls !== clsHint && !(rec[g][cls] || []).some(x => sourceSlugOf(x).toLowerCase() === `${want}-${clsHint}`))) continue; const r = (rec[g][cls] || []).filter(x => inClass(x, cls)).find(x => matches(g, cls, x)); if (r && !hit) hit = { g, cls, r }; }
    if (!hit) return finish(emptyOf('recruit', null, 'not-found', 'Recruit not found.'));
    const ctx = await baseCtx([hit.g === 'girls' ? 'ncaaw' : 'ncaam']); const board = shape.recruits(rec, { gender: hit.g, cls: hit.cls }, ctx);
    const i = board.rows.findIndex(r => r.sourceSlug === (sourceSlugOf(hit.r) || null) && r.name.full === personName(hit.r.n).full); const row = board.rows[i];
    const sameSchool = row.committedTo ? board.rows.filter(r => r !== row && r.committedTo && slug(r.committedTo.name) === slug(row.committedTo.name)) : [];
    return finish({ recruit: row, gender: hit.g, genderLabel: GENDERS[hit.g], cls: hit.cls, around: board.rows.slice(Math.max(0, i - 2), i + 3).filter(r => r !== row), sameSchool, source: board.source, rankBasis: board.rankBasis, notCollected: board.notCollected, empty: false, error: null, updatedAt: board.updatedAt });
  } catch (e) { return fail('recruit', null, e); }
}
/* RV.injuries({league}): the whole injury report for a league (nba, wnba) or both. ESPN's report as it stands, with RIVL's own
   log (data/injuries.json) for when each one first showed up and how the status moved. College has no report at ESPN. */
async function injuries(opts) {
  await FX.ready; opts = opts || {}; if (isEmptyAsk(opts)) return finish(emptyOf('injuries'));
  const lk = lkOf(opts.league); const lks = lk && lk !== 'all' ? [lk] : ['nba', 'wnba'];
  if (lks.some(k => !LEAGUES[k])) return finish(emptyOf('injuries', { league: lk || null }, 'not-found', 'League not found.'));
  try {
    const college = lks.filter(k => /^ncaa/.test(k));
    const [file, hub, ctx, ...lives] = await Promise.all([dataFile('injuries.json'), dataFile('leaders.json'), baseCtx(lks), ...lks.map(k => (FX.on || /^ncaa/.test(k) ? null : soft(HW.injuries(LEAGUES[k]), 6000)))]);
    const live = {}; lks.forEach((k, i) => { live[k] = lives[i]; });
    const v = PX.injuries(lks.filter(k => !/^ncaa/.test(k)), live, file, hub, ctx);
    return finish(Object.assign({ league: lks.length === 1 ? lks[0] : 'all', label: lks.length === 1 ? LEAGUE_LABEL[lks[0]] : 'NBA and WNBA', note: college.length ? 'ESPN publishes no injury report for college basketball.' : null }, v,
      { empty: !v.rows.length, error: null, updatedAt: stamp(file && file.updated, lives.some(Boolean) ? 'ESPN injury report and data/injuries.json' : 'data/injuries.json') }));
  } catch (e) { return fail('injuries', { league: lk || null }, e); }
}
/* RV.watch({feed, limit}): the clip feed the Watch tab plays. feed: 'forYou' (default), 'following', 'top', 'all',
   'league:<lk>', 'team:<lk>:<id>', 'player:<lk>:<id>' or 'game:<id>'. Every clip carries sources, best first:
   the 1080x1920 upright file, the 406x720 upright stream, the wide file. RV.fmt.clipSource(clip) picks one by the app's rule. */
async function watch(opts) {
  await FX.ready; opts = opts || {}; if (isEmptyAsk(opts)) return finish(emptyOf('watch'));
  try {
    const follows = readFollows(); const lks = ORDER.slice();
    const [feed, hub, ctx] = await Promise.all([dataFile('feed.json'), dataFile('leaders.json'), baseCtx(lks)]);
    /* every list but Top plays (the last two days) reads the whole library: the newest file and the four-week one */
    const deep = opts.feed !== 'top';
    const clips = clipIndex(feed, deep ? await soft(dataFile('feed-old.json'), 8000) : null);
    const v = PX.watch(opts.feed || 'forYou', { ctx, clips, hub, limit: opts.limit, page: opts.page });
    return finish(Object.assign(v, { follows: { teams: follows.teams.length, players: follows.players.length }, empty: !v.clips.length, error: feed ? null : { code: 'data', message: 'data/feed.json did not load.' }, updatedAt: stamp(feed && feed.updated, 'data/feed.json') }));
  } catch (e) { return fail('watch', null, e); }
}
/* RV.playerShots(league, id, {games}): the player's shots over his last few games (5 by default), from each game's summary.
   Heavy (one summary per game), so it is its own call, made when the shot chart is opened. */
async function playerShots(league, id, opts) {
  await FX.ready; const L = LEAGUES[league]; const n = Math.max(1, Math.min(10, +((opts && opts.games) || 5)));
  if (!L || !id || isEmptyAsk(league, id)) return finish(emptyOf('playerShots', { league: L ? league : null, id: id == null ? null : String(id) }, L && id ? null : 'not-found', L && id ? null : 'Player not found.'));
  if (FX.on && root.RVFIX.vm.playerShots && root.RVFIX.vm.playerShots[`${league}/${id}`]) return fxGet('playerShots', `${league}/${id}`);
  try {
    const ctx = await baseCtx([league]); const gl = FX.on ? null : await HW.jSoft(`${HW.WEB(L)}/athletes/${id}/gamelog`, 600000);
    const games = logGames(L, gl, ctx).slice(0, n); const out = []; const used = [];
    const sums = await Promise.all(games.map(g => soft(HW.jSoft(`${HW.API(L)}/summary?event=${encodeURIComponent(g.gameId)}`, 3600000), 8000)));
    sums.forEach((d, i) => { const hc = d && d.header && d.header.competitions && d.header.competitions[0]; if (!hc) return; let g; try { g = HW.parseEvent({ id: games[i].gameId, competitions: [hc], date: hc.date, status: hc.status }, L); } catch (e) { return; }
      const sh = shotsFrom(d.plays, g, L); const mine = sh ? sh.list.filter(s => s.playerId === String(id)) : []; used.push({ gameId: games[i].gameId, when: games[i].when, opponent: games[i].opponent, isHome: games[i].isHome, shots: mine.length, trusted: sh ? sh.trusted : null });
      mine.forEach(s => out.push(Object.assign(s, { gameId: games[i].gameId }))); });
    const zone = z => { const l = out.filter(s => s.zone === z); return { zone: z, label: ZONE_LABEL[z], made: l.filter(s => s.made).length, attempts: l.length, pct: l.length ? round1(l.filter(s => s.made).length / l.length * 100) : null }; };
    return finish({ league, id: String(id), hoop: HOOP, games: used, list: out, made: out.filter(s => s.made).length, attempts: out.length, zones: ['rim', 'paint', 'mid', 'three'].map(zone).filter(z => z.attempts), trusted: used.every(u => u.trusted !== false), empty: !out.length, error: null, updatedAt: stamp(null, 'ESPN game summaries') });
  } catch (e) { return fail('playerShots', { league, id: String(id) }, e); }
}

/* ============================== required fields, for the check page and the tests ==============================
   A path is dotted; "[]" means every item of an array (an empty array passes); a trailing "!" means not null. */
const ROW = ['id!', 'league!', 'status!', 'statusText!', 'clock', 'start', 'home.id', 'home.name!', 'home.short!', 'home.score', 'home.record', 'home.rank', 'home.color', 'home.logo', 'home.displayName!', 'home.followed!', 'away.name!', 'away.displayName!', 'away.score', 'away.followed!', 'neutral!', 'tv.label', 'tv.national!', 'venue', 'winChance', 'followed!', 'featured!', 'hasHighlights'];
const under = (p, list) => list.map(x => p + '.' + x);
const TEAM = ['id', 'league!', 'gender', 'name!', 'short!', 'displayName!', 'color', 'logo', 'logoDark', 'logoGuessed!', 'followed!'];
const TILE = [...under('team', TEAM), 'team.id!', 'record', 'next', 'last'];
const CLIP = ['id!', 'kind!', 'title!', 'duration!', 'mp4!', 'hls', 'vertical!', 'poster', 'at!', 'league!', 'gameId', 'teamIds!', 'playerIds!', 'caption', 'mp4Vertical', 'sources!', 'sources[].url!', 'sources[].shape!'];
const COMMON = ['empty!', 'error', 'updatedAt.iso!', 'updatedAt.text!'];
const REQUIRED = {
  today: [...COMMON, 'date!', 'day.day!', 'league!', 'isToday!', 'myTeams!', ...under('myTeams[].team', TEAM), 'myTeams[].record', 'myTeams[].state!', 'myTeams[].live', 'myTeams[].next', 'myTeams[].last', 'leagues!', 'leagues[].league!', 'leagues[].label!', 'leagues[].counts.total!', 'leagues[].games!', ...under('leagues[].games[]', ROW), 'leagues[].featuredIds!', 'topScorers!', 'topScorers[].league!', 'topScorers[].rows!', 'topScorers[].rows[].player.name.last!', 'topScorers[].rows[].value!', 'topScorers[].rows[].text!', 'topRecruits!', 'topRecruits[].gender!', 'topRecruits[].rows[].rank!', 'topRecruits[].rows[].name.full!', 'myPlayers!', 'myPlayers[].player.id!', 'myPlayers[].player.name.full!', 'myPlayers[].player.photo', 'myPlayers[].league!', 'myPlayers[].team.displayName!', 'myPlayers[].state!', 'myPlayers[].live', 'myPlayers[].next', 'myPlayers[].next.day!', 'myPlayers[].next.opponent.displayName!', 'myPlayers[].next.channel', 'myPlayers[].last', 'myPlayers[].last.line!', 'myPlayers[].last.result.text!', 'myPlayers[].last.text', 'pills!', 'pills[].key!', 'pills[].label!', 'pills[].gameCount!', 'pills[].liveCount!', 'pills[].dimmed!', 'leagues[].games[].winChance'],
  game: [...COMMON, 'league', 'id', 'header', 'lineScore', 'leaders.home!', 'leaders.away!', 'leaders.home[].player.name.full!', 'leaders.home[].value!', 'box.available!', 'box.columns!', 'box.columns[].key!', 'box.columns[].label!', 'box.columns[].unit!', 'box.home.players!', 'box.away.players!', 'box.home.players[].player.name.last!', 'box.home.players[].starter!', 'box.home.players[].played!', 'box.home.players[].stats', 'box.home.totals', 'plays!', 'plays[].id!', 'plays[].text', 'plays[].periodLabel', 'plays[].clock', 'plays[].scoring!', 'shots', 'teamStats!', 'teamStats[].label!', 'teamStats[].unit!', 'teamStats[].home.text', 'teamStats[].away.text', 'injuries.home!', 'injuries.away!', 'injuries.home[].player.name.full!', 'injuries.home[].status', 'highlights!', ...under('highlights[]', CLIP), 'winChance', 'venue', 'tv.label', 'officials!', 'plays[].kind!', 'playFilters.periods!', 'playFilters.players!', 'lineups', 'lineups.home.starters!', 'lineups.home.starters[].name.full!', 'onFloor', 'injuryImpact', 'injuryImpact.home.text!', 'injuryImpact.away.text!', 'seasonSeries', 'seasonSeries.games!', 'seasonSeries.games[].home.displayName!', 'matchup', 'matchup.rows[].label!', 'winChanceReasons!', 'winChanceReasons[].text!', 'winChance.reasons', 'winChance.pregame', 'shots.players', 'shots.zones', 'officialsDetail!', 'seriesChance', 'sections!', 'sections[].key!', 'sections[].available!'],
  team: [...COMMON, 'league', 'id', 'header.team', 'header.rank', 'header.standingText', 'record.text', 'record.home', 'record.road', 'record.neutral', 'record.streak', 'next', 'last', 'live', 'schedule!', ...under('schedule[].game', ROW), 'schedule[].isHome!', 'schedule[].neutral!', 'schedule[].opponent.name!', 'schedule[].result', 'roster!', 'roster[].player.name.full!', 'roster[].player.photo', 'roster[].player.photoGuessed!', 'roster[].player.position', 'roster[].player.jersey', 'roster[].stats', 'leaders!', 'leaders[].player.name.full!', 'leaders[].value!', 'teamStats!', 'teamStats[].key!', 'teamStats[].value!', 'teamStats[].text!', 'teamStats[].unit!', 'injuries!', 'standing', 'stats', 'stats.ratings', 'stats.groups!', 'stats.groups[].label!', 'stats.groups[].rows[].label!', 'stats.groups[].rows[].text!', 'stats.groups[].rows[].rank', 'splits!', 'splits[].text!', 'news!', 'news[].headline!', 'sections!', 'sections[].key!', 'leaders[].unit!', 'roster[].positionLabel'],
  player: [...COMMON, 'league', 'id', 'header.player', 'header.team', 'header.positionLabel', 'header.injury', 'bio!', 'bio[].label!', 'bio[].value!', 'seasonAverages', 'lastGames!', 'gameLog.columns!', 'gameLog.rows!', 'gameLog.rows[].when.day!', 'gameLog.rows[].opponent', 'gameLog.rows[].isHome!', 'gameLog.rows[].result', 'gameLog.rows[].stats!', 'splits.columns!', 'splits.rows!', 'splits.rows[].label!', 'splits.rows[].games!', 'splits.rows[].stats!', 'career.perGameColumns!', 'career.totalsColumns!', 'career.seasons!', 'career.seasons[].season!', 'career.seasons[].perGame!', 'career.seasons[].totals', 'career.overall', 'rating', 'seasonRanks!', 'seasonRanks[].rankText', 'splits.byOpponent!', 'splits.byOpponent[].team.displayName!', 'videos!', 'videos[].id!', 'videos[].mp4!', 'videos[].sources!', 'sections!', 'sections[].key!', 'shotChart.available!', 'news!', 'news[].headline!', 'next', 'next.opponent.displayName!', 'live'],
  leaders: [...COMMON, 'league', 'stat.key!', 'stat.unit!', 'stats!', 'rookies!', 'rookiesAvailable!', 'qualifier', 'rows!', 'rows[].rank!', 'rows[].player.id!', 'rows[].player.name.last!', 'rows[].player.photo', 'rows[].player.photoGuessed!', 'rows[].team', 'rows[].value!', 'rows[].text!', 'rows[].unit!', 'rows[].line.pts!', 'rows[].rookie!'],
  standings: [...COMMON, 'league', 'mode', 'playoffLines!', 'groupList!', 'groups!', 'groups[].id!', 'groups[].name!', 'groups[].rows!', 'groups[].rows[].position!', ...under('groups[].rows[].team', TEAM), 'groups[].rows[].wins!', 'groups[].rows[].losses!', 'groups[].rows[].pct.text', 'groups[].rows[].gamesBehind', 'groups[].rows[].home', 'groups[].rows[].road', 'groups[].rows[].streak', 'groups[].rows[].margin', 'groups[].rows[].marginSource', 'groups[].rows[].zone', 'rankings'],
  recruits: [...COMMON, 'gender!', 'genderLabel!', 'cls', 'classes!', 'source.name', 'rows!', 'rows[].rank!', 'rows[].name.full!', 'rows[].name.last!', 'rows[].slug!', 'rows[].position', 'rows[].height', 'rows[].school', 'rows[].hometown', 'rows[].status', 'rows[].committed!', 'rows[].committedTo', 'rows[].topSchools!', 'rows[].services!', 'rows[].photo', 'rankBasis', 'sourceRanks.repeated!', 'rows[].id!', 'rows[].sourceRank', 'rows[].tied!', 'rows[].offers!', 'rows[].offers[].name!', 'rows[].club', 'rows[].committedTo.logo'],
  unrivaled: [...COMMON, 'season', 'inSeason!', 'preseason!', 'hub.nextNight', 'hub.nextNights!', 'hub.nextNights[].arena', 'hub.nextNights[].city', 'hub.nextNights[].day.day!', 'hub.nextNights[].games!', 'hub.recent!', 'clubs!', 'clubs[].team.id!', 'clubs[].team.name!', 'clubs[].team.color', 'clubs[].team.logo', 'clubs[].record', 'clubs[].players!', 'clubs[].players[].name.full!', 'clubs[].players[].name.last!', 'clubs[].players[].photo', 'clubs[].players[].rating', 'games!', ...under('games[]', ROW.filter(p => p !== 'home.id')), 'standings', 'standings[].position!', 'standings[].team.name!', 'standings[].wins!', 'standings[].losses!', 'leaders.groups!', 'leaders.groups[].label!', 'leaders.groups[].rows[].player.name.full!', 'leaders.groups[].rows[].value!', 'players!', 'club', 'player', 'game'],
  stories: [...COMMON, 'subjects!', 'subjects[].key!', 'subjects[].kind!', 'subjects[].league!', 'subjects[].id!', 'subjects[].name!', 'subjects[].image', 'subjects[].color', 'subjects[].unseen!', 'subjects[].firstUnseen!', 'subjects[].newestAt.iso!', 'subjects[].clips!', ...under('subjects[].clips[]', CLIP)],
  gameReel: [...COMMON, 'league', 'gameId', 'game', 'order!', 'reel', 'clips!', ...under('clips[]', CLIP)],
  recruit: [...COMMON, 'recruit', 'recruit.id!', 'recruit.rank!', 'recruit.name.full!', 'recruit.position', 'recruit.height', 'recruit.school', 'recruit.hometown', 'recruit.offers!', 'recruit.committedTo', 'recruit.photo', 'around!', 'sameSchool!', 'rankBasis'],
  injuries: [...COMMON, 'league', 'rows!', 'rows[].player.id!', 'rows[].player.name.full!', 'rows[].team', 'rows[].team.displayName', 'rows[].status', 'rows[].statusWord', 'rows[].severity!', 'rows[].pointsPerGame', 'rows[].history!', 'teams!', 'teams[].rows!', 'counts.total!', 'counts.out!'],
  watch: [...COMMON, 'feed', 'feeds!', 'clips!', ...under('clips[]', CLIP), 'clips[].teams!', 'clips[].players!', 'total!', 'page!', 'pages!', 'nextPage'],
  playerShots: [...COMMON, 'games!', 'list!', 'list[].x!', 'list[].made!', 'made!', 'attempts!', 'zones!']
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
  version: '0.3.0', config: CFG, today: o => today(o && o.league ? Object.assign({}, o, { league: lkOf(o.league) }) : o), game: byLeague(game), team: byLeague(team), player: byLeague(player), leaders: byLeague(leaders), standings: byLeague(standings), recruits, recruit, unrivaled, stories, gameReel: byLeague(gameReel),
  injuries, watch, playerShots: byLeague(playerShots), teamForm: byLeague(teamForm),
  useFixtures, isFixtures: () => FX.on, fixtureCases: () => (root.RVFIX ? clone(root.RVFIX.cases) : []),
  follows: { all: readFollows, keys: { teams: 'hw:favs', players: 'hw:v5:players', clubs: 'hw:v5:unrfav', seen: 'hw:v5:storyseen' } },
  fmt: { when, whenDay, stat: fmtStat, name: personName, ordinal, stamp, clipSource, lineText }, stats: { defs: () => COL_ORDER.map(statDef), order: COL_ORDER.slice(), leaderStats: LEADER_STATS.slice() },
  leagues: () => ORDER.map(lk => ({ key: lk, label: LEAGUE_LABEL[lk], gender: genderOf(lk) })),
  required: REQUIRED, check, strays,
  _shape: shape, _util: { pickLogos, photoOf, headshotUrl, clean, clipIndex, clipFromFeed, clipFromPost, teamModel, perGameMargin, cellsFrom, confOrder, pollModels, recordsOf, recruitId, schoolName, lineFromHub, emptyOf, indexFrom, todayYmd, addDays, EMPTY,
    /* for next/search.js, which adds RV.search */
    ready: () => FX.ready, fxGet, newerRecord, currentRecords, finish, fail, soft, stamp, realToday, nowMs, dataFile, teamsIndex, baseCtx, readFollows, hasTeam, hasPlayer, teamByAbbr, hubPlayer, playerMini, fromEspnTeam, pickGames, lastBlock, resultFor, injuryRow, ppgMap, recruitRow, schoolTeam, schoolKey, clipIndex, statDef, fmtStat, personName, str, num, LEAGUE_LABEL, genderOf, COMMON_REQUIRED: COMMON, TILE_REQUIRED: TILE }
};
root.RV = RV;
})(typeof window !== 'undefined' ? window : globalThis);
