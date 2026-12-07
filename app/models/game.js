/* Game screen model.

   game(answer, opts) takes RV.game(league, id) and returns:

   {
     id, league, href, status, isLive, isFinal, isPre, isOff,
     header: {away, home (team plus score, record, rankText, winner, loser), statusText ("Final/OT", "Halftime",
              "Q3 4:39", "7:30 PM", "Postponed"), clockText (live only), dayText, timeText, startText, venueText,
              venueName, cityText, attendanceText ("15,561"), broadcastText, note, seriesText, neutral, joiner},
     winChance: null or {label ("Win chance", "Live win chance", "Before tip"), homePct, awayPct, homeText, awayText,
              favorite (home|away|null), favoriteName, headline ("Lakers 75%"), live, final, reasons:[{text, favors,
              teamShort, against}] (RIVL's own reasons only; the favourite's first; `against` marks one for the other
              side; none when none favour the favourite), confidence (low|normal|null), confidenceText, pregame ({homeText, awayText} or null),
              projected ({awayText, homeText, text} or null), version},
     periods: null or {labels:[...,"T"], away:{team, cells, total}, home:{...}}       scoring by period
     box: {available, columns:[{key, label, long}], teams:[{side, team, starters:[row], bench:[row], dnp:[{player, reasonText}],
           totals:[text]}]}       starters in ESPN's order, bench by minutes (most first); away team first
     teamStats: [{key, label, away:{text, value}, home:{text, value}, better (home|away|null), awayShare, homeShare}]
     leaders: {label ("Game leaders" or "Season leaders"), rows:[{key, label, away:{player, valueText}, home:{...}}]}
     plays: {count, filters:{periods:[{key, label}], teams:[{key, label}], players:[{key, label, side}], kinds:[{key, label}]},
             periods:[{period, label, plays:[play]}] (latest period first, latest play first), runs:[run]}
             play: {id, period, periodLabel, clock, clockText ("0:43" for ESPN's "43.1"), text, isEnd, title (scoring: "Layup made"), player, playerTeam, teamMark,
                    scoreLine ("ATL 98 - 107": scoring team, then away - home), scoring, points, awayScore, homeScore, scoreText, side, teamAbbr,
                    kind, made, three, playerIds, run (run text when a scoring run ends here, else null)}
             run: {side, teamShort, text ("Lakers 10-0 run"), points, against, period, periodLabel, fromPeriodLabel, fromClock,
                   toClock, spanText ("Q2 3:07 to Q3 11:29"), endPlayId}
     shots: null or {court:{width, depth, hoop}, points:[...], players:[...], zones:{away, home}}
     lastMeetings: null or {title, summaryText, playedText, games:[{id, href, dayText, away, home, scoreText, resultText,
              winnerShort, current, isFinal}] (played and this one, newest first), upcoming:[same] (soonest first)}
     injuries: {away:[...], home:[...], impact:{away, home}}   most serious first, then scoring
     flow: {available, points:[{t, x, margin, away, home}], totalMinutes, periodMarks:[{x, label}], maxLead:{away, home},
            maxLeadText:{away, home}, leadChanges, ties, winChance: null or [home pct numbers],
            knots:[{t, lead}] (the drawn line: lead = away minus home, read once a minute plus the real peaks),
            bands:[{from, to, label ("1st", "1st half", "OT")}], peaks:{away, home: {t, lead} or null}, end:{t, lead},
            timeLed: null or {away, home (whole percents), leader, text}, throughText (live only)}
     lineup: {available, hasCourt, live, rated, foulWarnAt, coaches (null: the feed has none), emptyText, key:{...},
              onCourt (true: a live game whose five on the floor are known; the court shows them), courtLabel
              ("On the court" or "Starters"), howText (the quiet line over the court),
              away, home: {team, source (box|announced|null), startersLabel, courtLabel, rating:{value, text, band} or null,
                starters:[person], court:[person + spot:{slot}] (the five on the court: on the floor now, else the starters),
                bench:[person] (everyone else who played), out:[{player, reason, returnText}]}}
              person: {player, minutes, rating (the box on the court photo and the bench row, round 5 T; also picks the star), fouls, foulWarn,
                foulNote, onCourt, inText ("In 7:32"), outText ("Out 7:32"), star, posTag ("PG"), stats ([{label, text}] PTS REB AST or null before tip),
                line ("24 MIN · 19 PTS · 4 REB · 2 AST")}; spot: {slot (pg | wl | wr | ll | lr)}
     matchup, lineups, onFloor, officialsText, highlights, sections, updatedText, empty, error, missing,
     round 5, stream T (Sofascore's Details cards; null hides the card):
     missingPlayers: null or {away, home: [{player, statusText, kind (out | doubt), reason}]},
     h2hRows: null or {games:[game row for gameRow] (this season's other meetings, oldest first), awayWins, homeWins, played},
     potg: null or {side, team, player, rating:{value, text, band}, line, posTag}   (a final only: the top game rating),
     eventInfo: {competitionText, dateText, timeText, venueName, cityText, capacityText, attendanceText, broadcastText,
                 officialsText, ics: null or {uid, startIso, minutes, title, location, description} (a game still to come)}
     box rows carry rating ({value, text, band} or null) once the game is on. recentForm(team model, game, side) is the
     Team form card's five results.
   }

   No betting words: the win chance model may use a market number inside the engine, but nothing here names it, and
   any reason text that reads as betting is dropped. */
import { memo, gameRow, teamOf, playerOf, whenOf, basketballDay, statText, thousands, wholePct, clean, injuryWord, injurySeverity, dateOnly, oneDec, plural, isNum, href, sentenceCase, signed, pctOf } from './util.js';

/* period lengths in minutes and the regulation count, per league */
const CLOCK = { nba: [12, 4], wnba: [10, 4], ncaaw: [10, 4], ncaam: [20, 2], unrivaled: [7, 4] };
const LOWER_IS_BETTER = new Set(['turnovers', 'fouls', 'totalTurnovers', 'teamTurnovers', 'flagrantFouls', 'technicalFouls']);
const RUN_MIN = 8;

const clockSecs = (c) => { const m = /^(\d+):(\d+(?:\.\d+)?)$/.exec(String(c || '').trim()); return m ? +m[1] * 60 + +m[2] : String(c || '').match(/^\d+(\.\d+)?$/) ? +c : null; };
function elapsedMin(lk, period, clock) {
  const [len, reg] = CLOCK[lk] || CLOCK.nba; const secs = clockSecs(clock);
  if (!isNum(period) || secs == null) return null;
  const before = period <= reg ? (period - 1) * len : reg * len + (period - reg - 1) * 5;
  const plen = period <= reg ? len : 5;
  return before + (plen - secs / 60);
}

function header(g, ref, venue, tv) {
  const row = gameRow(g, ref);
  const v = venue || g.venue || null;
  const national = tv && (tv.national || []).length ? tv.national : null;
  return Object.assign(row, {
    startText: row.start ? row.start.text : null,
    venueName: v ? v.name || null : null, cityText: v ? v.city || null : null,
    venueText: v ? [v.name, v.city].filter(Boolean).join(', ') || null : null,
    attendanceText: v && isNum(v.attendance) ? thousands(v.attendance) : null,
    broadcastText: national ? national.join(', ') : tv && tv.local && tv.local.length ? tv.local.join(', ') : row.tvText,
    /* the header's pill: "Q4 · 9:08" while the clock runs, the status words otherwise ("Halftime", "End of Q1") */
    pillText: row.isLive ? (g.clock && g.clock.periodLabel && g.clock.display && !row.halftime && !/end|half/i.test(g.statusText || '') ? g.clock.periodLabel + ' \u00b7 ' + g.clock.display : row.statusText || row.clockText || 'Live') : null,
    livePeriod: row.isLive && g.clock && isNum(g.clock.period) ? g.clock.period : null,
    placeText: [row.leagueLabel, v ? v.name : null].filter(Boolean).join(' \u00b7 ') || null,
  });
}

/* The reasons as the card shows them: RIVL's own only (home court, form, rest, injuries, strength), each naming the side it
   favours; the favourite's first and at most one for the other side, marked `against`. If none favour the favourite the
   card shows none rather than reasons that read as the opposite of the number. Nothing that names an outside source
   (the line, ESPN, experts, other forecasts) is ever a reason. */
const OUTSIDE = /\b(forecasts?|experts?|espn|bpi|predictor|projected)\b/i;
function reasonsFor(list, favorite, shortOf) {
  const all = list.map((r) => ({ text: clean(r.text), favors: r.favors || r.side || null })).filter((r) => r.text && !OUTSIDE.test(r.text))
    .map((r) => ({ text: r.text, favors: r.favors, teamShort: shortOf(r.favors), against: !!(favorite && r.favors && r.favors !== favorite) }));
  if (!favorite) return all.filter((r) => !r.favors);
  const pro = all.filter((r) => r.favors === favorite), con = all.filter((r) => r.against);
  if (!pro.length) return [];
  return [...pro.slice(0, con.length ? 2 : 3), ...con.slice(0, 1)];
}

function winChanceOf(g, h) {
  const wc = g.winChance; const reasonsIn = (g.winChanceReasons && g.winChanceReasons.length ? g.winChanceReasons : wc && wc.reasons) || [];
  if (!wc || h.isOff) return { value: null, why: h.isOff ? 'No win chance for a game that is not being played.' : 'RV sent no win chance for this game (no ratings for one side, or teams not set).' };
  let homePct = wc.homePct, awayPct = wc.awayPct, label = wc.live ? 'Live win chance' : 'Win chance', final = false;
  if (h.isFinal) {
    final = true; label = 'Before tip';
    if (wc.version === 2 && wc.final) { /* v2 keeps the pregame chance on a final */ }
    else if (wc.pregame && isNum(wc.pregame.homePct)) { homePct = wc.pregame.homePct; awayPct = wc.pregame.awayPct; }
    else return { value: null, why: 'Final: RV kept no chance from before tip for this game.' };
  }
  if (!isNum(homePct) || !isNum(awayPct)) return { value: null, why: 'RV sent no win chance numbers.' };
  const favorite = wc.favorite !== undefined && !final ? wc.favorite : homePct > awayPct ? 'home' : awayPct > homePct ? 'away' : null;
  const fav = favorite ? h[favorite] : null;
  const shortOf = (side) => (side && h[side] ? h[side].short : null);
  const reasons = reasonsFor(reasonsIn, favorite, shortOf);
  const conf = wc.confidence || null;
  const showPre = !final && wc.live && wc.pregame && isNum(wc.pregame.homePct);
  /* the projected score is the pregame one: in a live game it would sit beside a live chance that has moved on from it */
  const pj = wc.projected && isNum(wc.projected.home) && isNum(wc.projected.away) && !final && !wc.live ? wc.projected : null;
  return {
    value: {
      label, homePct, awayPct, homeText: wholePct(homePct), awayText: wholePct(awayPct), favorite,
      favoriteName: fav ? fav.short : null, headline: fav ? fav.short + ' ' + wholePct(Math.max(homePct, awayPct)) : 'Even',
      live: !!wc.live && !final, final, reasons, confidence: conf, confidenceText: conf === 'low' ? 'Low confidence' : null,
      pregame: showPre ? { homeText: wholePct(wc.pregame.homePct), awayText: wholePct(wc.pregame.awayPct), text: 'Before tip: ' + (wc.pregame.homePct >= wc.pregame.awayPct ? h.home.short + ' ' + wholePct(wc.pregame.homePct) : h.away.short + ' ' + wholePct(wc.pregame.awayPct)) } : null,
      projected: pj ? { awayText: String(Math.round(pj.away)), homeText: String(Math.round(pj.home)), text: 'Projected ' + h.away.short + ' ' + Math.round(pj.away) + ', ' + h.home.short + ' ' + Math.round(pj.home) } : null,
      version: wc.version || 1,
    },
    why: null, confidenceWhy: conf ? null : 'Confidence comes with the v2 model (HW.winChance); this answer came from the older path.',
  };
}

function periodsOf(ls, h) {
  if (!ls || !ls.periods || !ls.periods.length) return null;
  const side = (k, t) => ({ team: h[k], cells: (ls[k] || []).map((v) => (isNum(v) ? String(v) : null)), total: isNum(t) ? String(t) : null });
  return { labels: [...ls.periods, 'T'], away: side('away', ls.awayTotal), home: side('home', ls.homeTotal) };
}

function boxOf(box, h, lineups, lk) {
  if (!box || !box.available) return { available: false, columns: [], teams: [] };
  const cols = (box.columns || []).map((c) => ({ key: c.key, label: c.label, long: c.long, unit: c.unit }));
  const cells = (stats) => cols.map((c) => (stats ? statText(stats[c.key], c.unit) : null));
  /* round 5, stream T: each player's game rating (gameRating below), Sofascore's box next to the name */
  const row = (p) => ({ player: playerOf(p.player, lk), starter: !!p.starter, ejected: !!p.ejected, minutes: p.stats && isNum(p.stats.min) ? p.stats.min : 0, cells: cells(p.stats), pts: p.stats && isNum(p.stats.pts) ? p.stats.pts : 0,
    rating: h && (h.isLive || h.isFinal) ? ratingOut(gameRating(p.stats)) : null });
  const teams = ['away', 'home'].map((side) => {
    const T = box[side] || {}; const ps = T.players || [];
    const starters = ps.filter((p) => p.starter && p.played !== false).map(row);
    const bench = ps.filter((p) => !p.starter && p.played !== false).map(row).sort((a, b) => b.minutes - a.minutes || b.pts - a.pts);
    const dnp = ps.filter((p) => p.played === false).map((p) => ({ player: playerOf(p.player, lk), reasonText: sentenceCase(p.reason) || 'Did not play' }));
    return { side, team: h[side], starters, bench, dnp, totals: cells(T.totals) };
  });
  return { available: true, columns: cols, teams, source: lineups && lineups.home && lineups.home.source === 'announced' ? 'Announced starters' : null };
}

/* a game's percentages, worked out from made and attempted (ESPN sends whole numbers: "38" for 5-13) */
const PCT_FROM = { fieldGoalPct: 'fieldGoals', threePointFieldGoalPct: 'threePointFieldGoals', freeThrowPct: 'freeThrows' };
const madeAtt = (t) => { const m = /^(\d+)-(\d+)$/.exec(String(t || '').trim()); return m ? [+m[1], +m[2]] : null; };
function teamStatsOf(list) {
  const byKey = Object.fromEntries((list || []).map((s) => [s.key, s]));
  list = (list || []).map((s) => {
    const src = PCT_FROM[s.key] && byKey[PCT_FROM[s.key]];
    if (!src) return s;
    const side = (k) => { const ma = madeAtt(src[k] && (src[k].value || src[k].text)); if (!ma || !ma[1]) return s[k]; const t = pctOf(ma[0], ma[1]); return { value: parseFloat(t), text: t }; };
    return Object.assign({}, s, { away: side('away'), home: side('home') });
  });
  return list.map((s) => {
    const val = (x) => (x == null ? null : s.unit === 'made-att' ? +String(x.value).split('-')[0] : isNum(+x.value) ? +x.value : null);
    const a = val(s.away), b = val(s.home);
    let better = null;
    if (isNum(a) && isNum(b) && a !== b) better = (LOWER_IS_BETTER.has(s.key) ? a < b : a > b) ? 'away' : 'home';
    const sum = isNum(a) && isNum(b) && a + b > 0 ? a + b : null;
    return { key: s.key, label: s.label, unit: s.unit, away: { text: s.away ? s.away.text : null, value: a }, home: { text: s.home ? s.home.text : null, value: b }, better, awayShare: sum ? Math.round((a / sum) * 100) : 50, homeShare: sum ? 100 - Math.round((a / sum) * 100) : 50 };
  });
}

function leadersOf(L, lk) {
  if (!L) return { label: null, rows: [] };
  const keys = []; [...(L.away || []), ...(L.home || [])].forEach((x) => { if (!keys.includes(x.key)) keys.push(x.key); });
  /* m6: before tip ESPN's leaders are season averages per game (checked against the hub's season lines: SGA 32.0 PPG over
     21 games), so they read with one decimal like every average ("32.0", never a one-game looking "32") and say so */
  const season = L.basis === 'season';
  const pick = (side, k) => { const x = (L[side] || []).find((y) => y.key === k); return x ? { player: playerOf(x.player, lk), valueText: season && isNum(x.value) ? x.value.toFixed(1) : x.text || statText(x.value, 'num') } : null; };
  return { label: season ? 'Season leaders' : 'Game leaders', aside: season ? 'Per game averages' : null, basis: L.basis || null, rows: keys.map((k) => { const any = [...(L.away || []), ...(L.home || [])].find((x) => x.key === k); return { key: k, label: any.label, away: pick('away', k), home: pick('home', k) }; }) };
}

/* scoring runs: unanswered points by one side, RUN_MIN or more */
function runsOf(plays, h) {
  const runs = []; let cur = null;
  for (const p of plays) {
    if (!p.scoring || !isNum(p.points) || !p.side) continue;
    if (cur && cur.side === p.side) { cur.points += p.points; cur.end = p; }
    else { if (cur && cur.points >= RUN_MIN) runs.push(cur); cur = { side: p.side, points: p.points, start: p, end: p }; }
  }
  if (cur && cur.points >= RUN_MIN) runs.push(cur);
  return runs.map((r) => ({
    side: r.side, teamShort: h[r.side] ? h[r.side].short : null, points: r.points, against: 0,
    text: (h[r.side] ? h[r.side].short + ' ' : '') + r.points + '-0 run', period: r.end.period, periodLabel: r.end.periodLabel,
    fromPeriodLabel: r.start.periodLabel, fromClock: r.start.clock, toClock: r.end.clock, endPlayId: r.end.id,
    spanText: r.start.period === r.end.period ? r.end.periodLabel + ' ' + r.start.clock + ' to ' + r.end.clock : r.start.periodLabel + ' ' + r.start.clock + ' to ' + r.end.periodLabel + ' ' + r.end.clock,
  }));
}

/* the bold title of a scoring play, from ESPN's own play type ("Free Throw - 2 of 2", "Running Dunk Shot", "Driving
   Finger Roll Layup"), the points when the type is missing */
function scoreTitle(p) {
  const t = String(p.type || '');
  if (p.kind === 'freeThrow' || /free throw/i.test(t) || p.points === 1) return 'Free throw made';
  if (p.three || p.points === 3) return '3-pointer made';
  if (/dunk/i.test(t)) return 'Dunk made';
  if (/layup|finger roll/i.test(t)) return 'Layup made';
  if (/hook/i.test(t)) return 'Hook shot made';
  if (/tip/i.test(t)) return 'Tip shot made';
  if (/jump|fade|floating|bank|heave/i.test(t)) return 'Jump shot made';
  return p.points === 2 ? '2-pointer made' : 'Basket made';
}

/* the game clock as Sofascore writes it: ESPN's last minute in seconds and tenths ("43.1", "4.0") reads "0:43", "0:04" */
const clockOf = (c) => { const m = /^(\d{1,2})(?:\.\d+)?$/.exec(String(c || '').trim()); return m ? '0:' + String(+m[1]).padStart(2, '0') : c || null; };

function playsOf(g, h) {
  const plays = (g.plays || []).filter((p) => p && p.id);
  const runs = runsOf(plays, h); const runAt = new Map(runs.map((r) => [r.endPlayId, r.text]));
  const per = new Map();
  const faces = new Map(); const box = g.box || {};
  ['away', 'home'].forEach((sd) => ((box[sd] && box[sd].players) || []).forEach((x) => { if (x && x.player && x.player.id) faces.set(String(x.player.id), { side: sd, player: playerOf(x.player, g.league) }); }));
  for (const p of plays) {
    const k = p.period || 0;
    if (!per.has(k)) per.set(k, { period: k, label: p.periodLabel || (k ? 'P' + k : null), plays: [] });
    /* a block is the blocking team's play (ESPN files it under the shooter's team); ESPN's text tidied: "Avdija 's" and a
       sentence that starts in lower case ("shot clock turnover") */
    const blocked = /^.+?\s+blocks\s+/i.test(p.text || '');
    let side = blocked && (p.side === 'home' || p.side === 'away') ? (p.side === 'home' ? 'away' : 'home') : p.side || null;
    let raw = p.text ? String(p.text) : null;
    /* minor 5: a team play ESPN files with no team but tags in the text ("[Lakers] REF-INITIATED REVIEW") gets its team's mark */
    const tagged = raw && /^\s*(?:\([\d:.]+\)\s*)?\[([^\]]+)\]\s*/.exec(raw);
    if (tagged) {
      const nm = tagged[1].toLowerCase(); const is = (t) => t && [t.short, t.name, t.abbr, t.displayName, t.location].some((x) => x && String(x).toLowerCase() === nm);
      if (!side) side = is(h.away) ? 'away' : is(h.home) ? 'home' : null;
      if (side) raw = raw.slice(tagged[0].length);
    }
    const text = raw ? raw.replace(/\s+'s\b/g, "'s").replace(/\s{2,}/g, ' ').trim().replace(/^[a-z]/, (c) => c.toUpperCase()) : null;
    /* round 5 (Sofascore's play-by-play): the face of the play is the player who made it (the blocker for a block, ESPN
       lists him second), from the box score; a team play with no player shows its team's mark only when the text no
       longer names the team (a "[Lakers]" tag dropped) */
    const pid = blocked ? (p.playerIds || [])[1] : (p.playerIds || [])[0];
    const who = pid ? faces.get(String(pid)) : null;
    const tm = side && h[side] ? h[side] : null;
    const named = tm && text && [tm.short, tm.name, tm.abbr, tm.location].some((x) => x && text.toLowerCase().includes(String(x).toLowerCase()));
    const scored = !!p.scoring && isNum(p.awayScore) && isNum(p.homeScore);
    per.get(k).plays.push({
      id: p.id, period: p.period, periodLabel: p.periodLabel || null, clock: p.clock || null, text,
      clockText: clockOf(p.clock), isEnd: p.kind === 'period' || /^end of /i.test(text || ''), title: p.scoring ? scoreTitle(p) : null,
      player: who ? who.player : null, playerTeam: who ? h[who.side] || null : null, teamMark: !who && tm && !named ? tm : null,
      scoreLine: scored ? [h[side] ? h[side].abbr : null, p.awayScore + ' - ' + p.homeScore].filter(Boolean).join(' ') : null,
      scoring: !!p.scoring, points: isNum(p.points) ? p.points : null, awayScore: p.awayScore, homeScore: p.homeScore,
      scoreText: isNum(p.awayScore) && isNum(p.homeScore) ? p.awayScore + '-' + p.homeScore : null,
      side, teamAbbr: side && h[side] ? h[side].abbr : null, blocked, kind: p.kind || 'other', made: p.made ?? null, three: p.three ?? null,
      playerIds: p.playerIds || [], run: runAt.get(p.id) || null,
    });
  }
  const periods = [...per.values()].sort((a, b) => b.period - a.period);
  periods.forEach((x) => x.plays.reverse());
  const pf = g.playFilters || {};
  return {
    count: plays.length, periods, runs: runs.slice().reverse(),
    filters: {
      periods: [{ key: 'all', label: 'All' }, ...(pf.periods || []).map((x) => ({ key: String(x.period), label: x.label }))],
      teams: [{ key: 'all', label: 'Both' }, ...['away', 'home'].map((s) => ({ key: s, label: h[s] ? h[s].short : s }))],
      players: (pf.players || []).map((x) => ({ key: x.player && x.player.id, label: x.player && x.player.name ? x.player.name.short : null, side: x.side })).filter((x) => x.key).sort((a, b) => String(a.side).localeCompare(String(b.side)) || String(a.label).localeCompare(String(b.label))),
      kinds: (pf.kinds || [{ key: 'all', label: 'All plays' }, { key: 'scoring', label: 'Scoring only' }]).map((x) => ({ key: x.key, label: x.label })),
    },
  };
}

function flowOf(g, h) {
  const lk = g.league; const [len, reg] = CLOCK[lk] || CLOCK.nba;
  const plays = (g.plays || []).filter((p) => p.scoring && isNum(p.homeScore) && isNum(p.awayScore));
  const maxPeriod = Math.max(reg, ...(g.plays || []).map((p) => p.period || 0));
  const total = reg * len + Math.max(0, maxPeriod - reg) * 5;
  const pts = [{ t: 0, x: 0, margin: 0, away: 0, home: 0 }];
  let maxH = 0, maxA = 0, changes = 0, ties = 0, lastSign = 0;
  for (const p of plays) {
    const t = elapsedMin(lk, p.period, p.clock); if (t == null) continue;
    const m = p.homeScore - p.awayScore;
    pts.push({ t: Math.round(t * 100) / 100, x: Math.min(1, Math.round((t / total) * 1000) / 1000), margin: m, away: p.awayScore, home: p.homeScore });
    if (m > maxH) maxH = m; if (-m > maxA) maxA = -m;
    const sgn = Math.sign(m);
    if (sgn === 0 && lastSign !== 0) ties++;
    if (sgn !== 0 && lastSign !== 0 && sgn !== lastSign) changes++;
    if (sgn !== 0) lastSign = sgn;
  }
  const marks = []; for (let p = 2; p <= maxPeriod; p++) { const t = p <= reg ? (p - 1) * len : reg * len + (p - reg - 1) * 5; marks.push({ x: Math.round((t / total) * 1000) / 1000, label: p <= reg ? (reg === 2 ? (p === 2 ? '2H' : '') : 'Q' + p) : (p - reg === 1 ? 'OT' : p - reg + 'OT') }); }
  /* minor 10: when the play log is partial its biggest margin falls short; ESPN's own Largest lead (Team stats) is the
     truth, so the flow card and Team stats never disagree */
  const ll = (g.teamStats || []).find((x) => x && x.key === 'largestLead');
  const llv = (x) => (x && isNum(+x.value) ? +x.value : null);
  if (ll) { if (llv(ll.away) != null) maxA = Math.max(maxA, llv(ll.away)); if (llv(ll.home) != null) maxH = Math.max(maxH, llv(ll.home)); }
  /* time led: game time each side was ahead, from one score to the next (a live game: up to the latest score) */
  let ledA = 0, ledH = 0;
  for (let i = 1; i < pts.length; i++) { const dt = pts[i].t - pts[i - 1].t; if (dt <= 0) continue; if (pts[i - 1].margin > 0) ledH += dt; else if (pts[i - 1].margin < 0) ledA += dt; }
  const lastT = pts[pts.length - 1].t; const endT = h.isFinal ? Math.max(total, lastT) : lastT;
  if (h.isFinal && endT > lastT) { const m = pts[pts.length - 1].margin; if (m > 0) ledH += endT - lastT; else if (m < 0) ledA += endT - lastT; }
  const ledPct = (v) => (endT > 0 ? Math.round((v / endT) * 100) : 0);
  const leader = ledA === ledH ? null : ledA > ledH ? 'away' : 'home';
  /* the drawn line: the margin read once a minute (the score at that minute), plus each side's biggest lead and the
     latest score, so the line is calm and still touches its real peaks. lead = away minus home (away is drawn above). */
  const knots = []; { let j = 0; const step = total > 60 ? 2 : 1;
    for (let t = 0; t <= lastT + 1e-9; t += step) { while (j + 1 < pts.length && pts[j + 1].t <= t + 1e-9) j++; knots.push({ t, lead: -pts[j].margin || 0 }); } }
  const drawn = { away: 0, home: 0 }; const peak = { away: null, home: null };
  pts.forEach((p) => { if (-p.margin > drawn.away) { drawn.away = -p.margin; peak.away = p; } if (p.margin > drawn.home) { drawn.home = p.margin; peak.home = p; } });
  [peak.away, peak.home, pts[pts.length - 1]].forEach((p) => { if (p && p.t > 0) knots.push({ t: p.t, lead: -p.margin || 0 }); });
  knots.sort((a, b) => a.t - b.t);
  const kn = knots.filter((k, i) => i === knots.length - 1 || knots[i + 1].t - k.t > 0.34 || [peak.away, peak.home].some((p) => p && p.t === k.t)).filter((k, i, a) => i === 0 || k.t > a[i - 1].t);
  const ORD = ['1st', '2nd', '3rd', '4th'];
  const bands = []; for (let p = 1; p <= maxPeriod; p++) { const from = p <= reg ? (p - 1) * len : reg * len + (p - reg - 1) * 5; const to = p <= reg ? p * len : from + 5;
    bands.push({ from, to, label: p <= reg ? (reg === 2 ? ORD[p - 1] + ' half' : ORD[p - 1]) : (p - reg === 1 ? 'OT' : p - reg + 'OT') }); }
  const last = pts[pts.length - 1];
  const wcs = g.winChance && Array.isArray(g.winChance.series) && g.winChance.series.length > 1 ? g.winChance.series.filter(isNum) : null;
  return {
    available: pts.length > 1, points: pts, totalMinutes: total, periodMarks: marks,
    maxLead: { away: maxA, home: maxH }, maxLeadText: { away: maxA ? 'Led by ' + maxA : null, home: maxH ? 'Led by ' + maxH : null },
    leadChanges: changes, ties, leadChangesText: plural(changes, 'lead change'), tiesText: plural(ties, 'tie'),
    winChance: wcs,
    knots: kn.map((k) => ({ t: Math.round(k.t * 100) / 100, lead: k.lead })), bands,
    peaks: { away: peak.away ? { t: peak.away.t, lead: drawn.away } : null, home: peak.home ? { t: peak.home.t, lead: -drawn.home } : null },
    end: { t: last.t, lead: -last.margin || 0, away: last.away, home: last.home },
    final: !!h.isFinal, timeLed: endT > 0 && (ledA > 0 || ledH > 0) ? { away: ledPct(ledA), home: ledPct(ledH), leader, text: leader ? ledPct(leader === 'away' ? ledA : ledH) + '%' : null } : null,
    throughText: h.isLive ? 'through ' + (h.pillText && !/\u00b7/.test(h.pillText) ? h.pillText.toLowerCase() : (g.header.clock && g.header.clock.text) || 'now') : null,
  };
}

/* ---------------------------------------------------------------- lineup
   GAME RATING (one game, 0 to 10, one decimal). RIVL's season rating (js/rating.js) cannot rate a single game: it ranks a
   player against every qualified player at his position over a season, with shrinkage toward the position average, so one
   box score has nothing to be ranked against. The game rating is therefore its own, simple and fixed score:

     game score = PTS + 0.4 x FGM - 0.7 x FGA - 0.4 x (FTA - FTM) + 0.7 x OREB + 0.3 x DREB + STL + 0.7 x AST + 0.7 x BLK
                  - 0.4 x PF - TO                                   (John Hollinger's Game Score, box score only)
     rating     = 6.0 + 4 x tanh(game score / 30), held between 0.0 and 10.0 (round 11: a curve that flattens near the top)

   So a player who has done nothing yet is a 6.0, a game score of 25 reads about 8.7, 40 about 9.5, and only a historic
   night (a game score near 76) reaches 10.0. The old straight line (6 + 0.17 x game score) hit 10 at 24, an ordinary
   night for a star, so a star's chart was a flat row of 10.0. When a league's box score has no offensive and defensive rebound split, every rebound counts 0.4.
   A player with no minutes has no rating. The team rating is its players' ratings weighted by minutes.
   Colour scale, Sofascore's six steps (round 5): 9.0 and up blue (top), 8.0 to 8.9 teal (great), 7.0 to 7.9 green (good),
   6.5 to 6.9 yellow (fair), 6.0 to 6.4 orange (mid), under 6.0 red (low). The colours are the --rt-* tokens. */
const FOUL_WARN = { nba: 5, wnba: 5, unrivaled: 5, ncaam: 4, ncaaw: 4 };
export function gameRating(st) {
  if (!st || !isNum(st.min) || st.min <= 0) return null;
  const n = (v) => (isNum(v) ? v : 0);
  const fg = madeAtt(st.fg) || [0, 0], ft = madeAtt(st.ft) || [0, 0];
  const boards = isNum(st.oreb) || isNum(st.dreb) ? 0.7 * n(st.oreb) + 0.3 * n(st.dreb) : 0.4 * n(st.reb);
  const gs = n(st.pts) + 0.4 * fg[0] - 0.7 * fg[1] - 0.4 * (ft[1] - ft[0]) + boards + n(st.stl) + 0.7 * n(st.ast) + 0.7 * n(st.blk) - 0.4 * n(st.pf) - n(st.to);
  return Math.round(ratingCurve(gs) * 10) / 10;
}
/** the game rating's curve on a game score: 6 + 4 x tanh(gs / 30), held between 0 and 10 (shared with models/compare.js) */
export function ratingCurve(gs) {
  return Math.max(0, Math.min(10, 6 + 4 * Math.tanh(gs / 30)));
}
export const ratingBand = (v) => (v == null ? null : v >= 9 ? 'top' : v >= 8 ? 'great' : v >= 7 ? 'good' : v >= 6.5 ? 'fair' : v >= 6 ? 'mid' : 'low');
const ratingOut = (v) => (v == null ? null : { value: v, text: v.toFixed(1), band: ratingBand(v) });

/* Where the five stand on their half (round 5, Ray's layout): the point guard at the top of the key (slot pg), the
   shooting guard and the small forward on the wings (wl, wr), the power forward and the center by the basket (ll, lr).
   Exact positions (PG, SG, SF, PF, C) take their own slot first. The rest go in the feed's starter order, each to the
   first free slot of its kind: a guard (G) to pg, wl, wr; a forward (F) to wr, ll, wl; a center (C) to lr, ll; a
   guard-forward (G-F, F-G) to wl, wr, pg; a forward-center (F-C, C-F) to ll, lr, wr. So of two G the first listed is the
   point guard and the second the shooting guard; of two F the first is the small forward and the second the power
   forward. Anyone left (no position in the feed) takes the free slots in the order pg, wl, wr, ll, lr.
   posTag is the small label on the player: the feed's own position (PG, SG, SF, PF, C, or G, F, C, G-F ...). */
const SLOT_EXACT = { PG: 'pg', SG: 'wl', SF: 'wr', PF: 'll', C: 'lr' };
const SLOT_KIND = { G: ['pg', 'wl', 'wr'], F: ['wr', 'll', 'wl'], C: ['lr', 'll'], 'G-F': ['wl', 'wr', 'pg'], 'F-G': ['wl', 'wr', 'pg'], 'F-C': ['ll', 'lr', 'wr'], 'C-F': ['ll', 'lr', 'wr'] };
const SLOTS = ['pg', 'wl', 'wr', 'll', 'lr'];
function placeFive(players) {
  const pos = (p) => String(p.position || '').toUpperCase().replace(/\s+/g, '');
  const out = new Map(); const taken = new Set();
  const put = (p, slot) => { out.set(p, { slot }); taken.add(slot); };
  players.forEach((p) => { const sl = SLOT_EXACT[pos(p)]; if (sl && pos(p) !== 'C' && !taken.has(sl)) put(p, sl); });
  players.forEach((p) => { if (out.has(p)) return; const sl = (SLOT_KIND[pos(p)] || []).find((x) => !taken.has(x)); if (sl) put(p, sl); });
  players.forEach((p) => { if (out.has(p)) return; const sl = SLOTS.find((x) => !taken.has(x)); if (sl) put(p, sl); });
  return out;
}

/* ON THE COURT (round 5, Ray). During a live game the court shows the five each team has on the floor right now and the
   list under it, Bench, everyone else who has played; before tip and after the final it shows the starters.
   Who is on the floor comes from the game answer's onFloor (next/vm.js PX.game), worked out there from ESPN's game summary:
     1. ESPN's box score: in a live summary each athlete carries `active`, true for exactly the five on the floor (checked
        against a live NBA summary, 9:08 left in the 4th: five a side, starters and bench players mixed). Used when it
        gives five a side.
     2. Otherwise the starters with every substitution play applied in order ("X enters the game for Y": ESPN lists the
        player coming in first). ESPN marks no lineup at the start of a period; changes between periods come as
        substitution plays stamped with the new period's starting clock, so applying them in order stays right. Used when
        every team ends with exactly five.
     3. Neither: onFloor is null and the court shows the starters under "Starters" (the page never guesses).
   Substitution marks: a player who came in within the last minute of game clock (same period, the substitution's clock
   at most 60 seconds above the game clock) shows "In 7:32"; a player who went out in that minute shows "Out 7:32" in the
   Bench list. When the plays or the game carry no clock, each team's latest substitution is the one marked. */
function lineupOf(g, h, ref) {
  const lk = g.league; const warn = FOUL_WARN[lk] || 5;
  const live = h.isLive, started = h.isLive || h.isFinal;
  const plays = g.plays || [];
  const floorIds = (side) => { const f = live && g.onFloor && g.onFloor[side]; return f && f.length === 5 ? new Set(f.map((p) => String(p.id))) : null; };
  const subs = plays.filter((p) => p.kind === 'substitution' && p.side && p.playerIds && p.playerIds.length >= 2);
  const now = g.header && g.header.clock; const nowP = now && now.period; const nowS = now ? clockSecs(now.display) : null;
  const latest = { away: null, home: null }; subs.forEach((p) => { latest[p.side] = p; });
  const recent = (p) => { const s = clockSecs(p.clock); if (s == null || nowS == null || !nowP || !p.period) return latest[p.side] === p; return p.period === nowP && s - nowS >= 0 && s - nowS <= 60; };
  /* the latest substitution that names this player, and whether he came in (0) or went out (1) in it */
  const lastSub = (id, side) => { for (let i = subs.length - 1; i >= 0; i--) { const p = subs[i]; if (p.side !== side) continue; const k = p.playerIds.slice(0, 2).map(String).indexOf(id); if (k >= 0) return { p, k }; } return null; };
  const mark = (id, side, k, word) => { const x = lastSub(id, side); return x && x.k === k && recent(x.p) ? (x.p.clock ? word + ' ' + x.p.clock : word) : null; };
  const rowsOf = (side) => { const T = (g.box && g.box.available && g.box[side]) || null; return T ? (T.players || []).filter((p) => p.player && p.played !== false) : []; };
  /* both teams' fives must be known (and in the box score): one half on the floor now and the other the starters would mislead */
  const ons = {}; ['away', 'home'].forEach((side) => { const f = floorIds(side); const rows = rowsOf(side); ons[side] = f && [...f].every((id) => rows.some((r) => String(r.player.id) === id)) ? f : null; });
  if (!ons.away || !ons.home) ons.away = ons.home = null;
  const sides = {}; let best = null;
  ['away', 'home'].forEach((side) => {
    const rows = rowsOf(side); const on = ons[side];
    const person = (r) => {
      const st = r.stats || {}; const rt = started ? gameRating(st) : null; const pf = isNum(st.pf) ? st.pf : 0; const id = String(r.player.id);
      const o = { player: playerOf(r.player, lk), starter: !!r.starter, minutes: isNum(st.min) ? st.min : 0, rating: ratingOut(rt),
        fouls: pf, foulWarn: pf >= warn, foulNote: pf >= warn - 2 && pf > 0 ? pf + ' PF' : null, onCourt: on ? on.has(id) : false, inText: null, outText: null, star: false,
        posTag: r.player.position ? String(r.player.position).toUpperCase() : null,
        /* round 5: the plain stat line replaces the rating badge. stats: the three numbers under a court player */
        stats: started && isNum(st.min) ? [['PTS', st.pts], ['REB', st.reb], ['AST', st.ast]].map(([label, v]) => ({ label, text: String(isNum(v) ? v : 0) })) : null,
        line: isNum(st.min) ? [st.min + ' MIN', (isNum(st.pts) ? st.pts : 0) + ' PTS', (isNum(st.reb) ? st.reb : 0) + ' REB', (isNum(st.ast) ? st.ast : 0) + ' AST'].join(' · ') : null };
      if (on) { if (o.onCourt) o.inText = mark(id, side, 0, 'In'); else o.outText = mark(id, side, 1, 'Out'); }
      if (rt != null && (!best || rt > best.rating.value || (rt === best.rating.value && o.minutes > best.minutes))) best = o;
      return o;
    };
    const byMin = (a, b) => b.minutes - a.minutes || (b.rating ? b.rating.value : 0) - (a.rating ? a.rating.value : 0);
    const everyone = rows.map(person);
    let starters = everyone.filter((p) => p.starter);
    let source = starters.length ? 'box' : null;
    if (!starters.length) { const x = g.lineups && g.lineups[side]; if (x && x.source === 'announced' && (x.starters || []).length === 5) { source = 'announced';
      starters = x.starters.map((p) => ({ player: playerOf(p, lk), posTag: p.position ? String(p.position).toUpperCase() : null, stats: null, starter: true, minutes: 0, rating: null, fouls: 0, foulWarn: false, foulNote: null, onCourt: false, inText: null, outText: null, star: false, line: null })); } }
    const court = on ? everyone.filter((p) => p.onCourt) : starters;
    const bench = (on ? everyone.filter((p) => !p.onCourt) : everyone.filter((p) => !p.starter)).sort(byMin);
    const spots = placeFive(court.map((s) => s.player)); court.forEach((s) => { s.spot = spots.get(s.player); });
    const played = everyone.filter((p) => p.rating && p.minutes > 0); const mins = played.reduce((a, p) => a + p.minutes, 0);
    const teamRt = mins > 0 ? Math.round((played.reduce((a, p) => a + p.rating.value * p.minutes, 0) / mins) * 10) / 10 : null;
    /* out: the injury report's players who are ruled out (or doubtful, or suspended) and are not in tonight's box score */
    const inBox = new Set([...rows.map((r) => String(r.player.id)), ...starters.map((p) => String(p.player.id))]);
    const out = ((g.injuries && g.injuries[side]) || []).filter((r) => r.player && /out|doubt|suspen/i.test(r.status || '') && !inBox.has(String(r.player.id)))
      .map((r) => ({ player: playerOf(r.player, lk), reason: sentenceCase(clean(r.detail)) || injuryWord(r.status), statusText: injuryWord(r.status), returnText: r.returnDate ? 'Back ' + String(dateOnly(r.returnDate, ref) || '').replace(/^[A-Z][a-z]{2}, /, '') : null, ppg: isNum(r.pointsPerGame) ? r.pointsPerGame : 0 }))
      .sort((a, b) => b.ppg - a.ppg);
    const startersLabel = source === 'announced' ? 'Announced starters' : 'Starters';
    sides[side] = { side, team: h[side], source, starters, court, bench, out, rating: ratingOut(teamRt), startersLabel, courtLabel: on ? 'On the court' : startersLabel, onCourt: !!on };
  });
  if (best && started) best.star = true;
  const any = (k) => sides.away[k].length > 0 || sides.home[k].length > 0;
  const all = [...sides.away.court, ...sides.away.bench, ...sides.home.court, ...sides.home.bench];
  const onCourt = !!ons.away;
  return {
    available: any('starters') || any('out') || h.isPre, hasCourt: sides.away.court.length > 0 && sides.home.court.length > 0,
    away: sides.away, home: sides.home, live, onCourt, courtLabel: onCourt ? 'On the court' : 'Starters', howText: onCourt ? 'On the court now, placed by position' : 'Starters, placed by position',
    rated: started && all.some((p) => p.rating), foulWarnAt: warn,
    /* the feed carries no coaches (ESPN's game summary has none): the Coach block stays hidden until one does */
    coaches: null,
    emptyText: !any('starters') ? (h.isPre ? 'Lineups appear at tip' : 'No lineups for this game') : null,
    key: { fouls: all.some((p) => p.fouls > 0 && p.spot), warn: all.some((p) => p.foulWarn && p.spot), subIn: all.some((p) => p.inText), subOut: all.some((p) => p.outText), star: all.some((p) => p.star), out: any('out') },
  };
}

/* Shots. ESPN's coordinates are feet across (the rim at x 25) and feet out from the rim (y 0 at the rim); the chart draws them
   on a half court measured from the baseline. A three is what ESPN says it is, or, for a miss ESPN only describes as
   "misses 25-foot running jump shot", what its distance says against the league's line. Zones: at the rim is a dunk,
   layup, tip or putback, or anything within 4 feet; the paint is the rest of the lane; mid-range is every other two.
   (The same rule as RV's shotsFrom in next/vm.js, kept here so an answer from before that rule reads the same.)

   The counts always agree with the box score: per player, a shot the play log has and the box score does not count (a
   heave after the horn, a play ESPN later took back) is left off the chart, latest or longest first; a shot the box
   score counts and the play log never placed is counted as "No location". Totals, zones and the players list are the
   box score's numbers; only the dots come from the play log. */
const ARC = { nba: [23.75, 22], wnba: [22.15, 22], ncaam: [22.15, 21.65], ncaaw: [22.15, 21.65], unrivaled: [22.15, 22] };
const AT_RIM = /\b(dunk|layup|lay-up|tip|tip-in|putback|put back|alley oop|finger roll)\b/i;
const ZONE_LABEL = { rim: 'At the rim', paint: 'In the paint', mid: 'Mid-range', none: 'No location', three: 'Three-pointers' };
function shotPlace(lk, sh) {
  const placed = isNum(sh.x) && isNum(sh.y) && Math.abs(sh.x) <= 100 && Math.abs(sh.y) <= 100;
  const dist = placed ? Math.hypot(sh.x - 25, sh.y) : null;
  const [arc, corner] = ARC[lk] || ARC.nba;
  const three = !!sh.three || (dist != null && (dist >= arc - 0.25 || (Math.abs(sh.x - 25) >= corner - 0.25 && sh.y <= 9)));
  const zone = three ? 'three' : !placed ? 'none' : dist <= 4 || AT_RIM.test(sh.kind || '') ? 'rim' : Math.abs(sh.x - 25) <= 8 && sh.y <= 13.75 ? 'paint' : 'mid';
  return { placed, dist, three, zone };
}
function boxShooting(box) {
  const out = { away: null, home: null };
  ['away', 'home'].forEach((side) => {
    const T = box && box[side]; const ps = (T && T.players) || [];
    const rows = ps.filter((p) => p.played !== false && p.stats && p.player && p.player.id).map((p) => {
      const fg = madeAtt(p.stats.fg) || [0, 0], tp = madeAtt(p.stats.tp) || [0, 0];
      return { player: p.player, id: String(p.player.id), fgm: fg[0], fga: fg[1], tpm: tp[0], tpa: tp[1] };
    });
    if (!rows.length) return;
    const tot = T.totals ? [madeAtt(T.totals.fg), madeAtt(T.totals.tp)] : [null, null];
    const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
    out[side] = { rows, fgm: tot[0] ? tot[0][0] : sum('fgm'), fga: tot[0] ? tot[0][1] : sum('fga'), tpm: tot[1] ? tot[1][0] : sum('tpm'), tpa: tot[1] ? tot[1][1] : sum('tpa') };
  });
  return out;
}
function shotsOf(s, h, lk, box) {
  if (!s || !Array.isArray(s.list) || !s.list.length) return null;
  const order = (a) => (a.period || 0) * 10000 - (clockSecs(a.clock) || 0);
  const all = s.list.slice().sort((a, b) => order(a) - order(b)).map((x, i) => Object.assign({ i, raw: x }, shotPlace(lk, x)));
  const B = boxShooting(box);
  const keep = new Set(all.map((x) => x.i));
  const missing = { away: { m2: 0, a2: 0 }, home: { m2: 0, a2: 0 } };
  ['away', 'home'].forEach((side) => {
    const bx = B[side]; if (!bx) return;
    const mine = all.filter((x) => x.raw.side === side);
    const ids = new Set(bx.rows.map((r) => r.id));
    mine.filter((x) => !x.raw.playerId || !ids.has(String(x.raw.playerId))).forEach((x) => keep.delete(x.i));   // no one the box score counts
    bx.rows.forEach((r) => {
      const want = { '3m': r.tpm, '3x': r.tpa - r.tpm, '2m': r.fgm - r.tpm, '2x': (r.fga - r.tpa) - (r.fgm - r.tpm) };
      Object.entries(want).forEach(([k, n]) => {
        const got = mine.filter((x) => String(x.raw.playerId) === r.id && (x.three ? '3' : '2') + (x.raw.made ? 'm' : 'x') === k);
        if (got.length > n) got.slice().sort((a, b) => ((b.dist || 0) > 40) - ((a.dist || 0) > 40) || b.i - a.i).slice(0, got.length - Math.max(0, n)).forEach((x) => keep.delete(x.i));
      });
    });
  });
  const kept = all.filter((x) => keep.has(x.i));
  const zones = {}, totals = {}, players = [];
  ['away', 'home'].forEach((side) => {
    const bx = B[side]; const mine = kept.filter((x) => x.raw.side === side);
    const twos = mine.filter((x) => !x.three);
    const z = ['rim', 'paint', 'mid', 'none'].map((k) => { const l = twos.filter((x) => x.zone === k); return { zone: k, made: l.filter((x) => x.raw.made).length, attempts: l.length }; });
    const loc = mine.filter((x) => x.three);
    let three = { zone: 'three', made: loc.filter((x) => x.raw.made).length, attempts: loc.length };
    if (bx) {
      three = { zone: 'three', made: bx.tpm, attempts: bx.tpa };
      const none = z[3]; const placedM = z[0].made + z[1].made + z[2].made, placedA = z[0].attempts + z[1].attempts + z[2].attempts;
      none.made = Math.max(0, bx.fgm - bx.tpm - placedM); none.attempts = Math.max(none.made, bx.fga - bx.tpa - placedA);
      totals[side] = { made: bx.fgm, attempts: bx.fga };
      bx.rows.filter((r) => r.fga > 0).forEach((r) => players.push({ player: playerOf(r.player, lk), side, made: r.fgm, attempts: r.fga, text: r.fgm + '-' + r.fga, threesText: r.tpa ? r.tpm + '-' + r.tpa : null }));
    } else {
      totals[side] = { made: mine.filter((x) => x.raw.made).length, attempts: mine.length };
    }
    const drawn = mine.filter((x) => x.placed);
    missing[side] = { made: Math.max(0, totals[side].made - drawn.filter((x) => x.raw.made).length), attempts: Math.max(0, totals[side].attempts - drawn.length) };
    zones[side] = [...z, three].filter((q) => q.attempts > 0).map((q) => ({ zone: q.zone, label: ZONE_LABEL[q.zone], made: q.made, attempts: q.attempts, text: q.made + '-' + q.attempts, pctText: pctOf(q.made, q.attempts) }));
  });
  if (!B.away && !B.home) {   // no box score: the play log's own counts
    const per = {};
    kept.forEach((x) => { const k = x.raw.playerId || x.raw.name; if (!k) return; const r = per[k] = per[k] || { id: x.raw.playerId, name: x.raw.name, side: x.raw.side, m: 0, a: 0, tm: 0, ta: 0 }; r.a++; if (x.raw.made) r.m++; if (x.three) { r.ta++; if (x.raw.made) r.tm++; } });
    const sp = (s.players || []).reduce((o, p) => { if (p.playerId) o[p.playerId] = p.player; return o; }, {});
    Object.values(per).forEach((r) => players.push({ player: playerOf(sp[r.id] || { id: r.id, name: r.name }, lk), side: r.side, made: r.m, attempts: r.a, text: r.m + '-' + r.a, threesText: r.ta ? r.tm + '-' + r.ta : null }));
  }
  players.sort((a, b) => b.attempts - a.attempts || b.made - a.made);
  return {
    trusted: s.trusted !== false, court: { width: 50, depth: 47, hoop: { x: 25, y: 5.25 } },
    points: kept.filter((x) => x.placed).map((x) => ({
      x: x.raw.x, y: x.raw.y, made: !!x.raw.made, three: x.three, side: x.raw.side, color: x.raw.side && h[x.raw.side] ? h[x.raw.side].color : null,
      playerId: x.raw.playerId || null, name: x.raw.name || null, period: x.raw.period, clock: x.raw.clock || null, zone: x.zone,
      distanceText: x.dist != null ? Math.round(x.dist) + ' ft' : null, resultText: x.raw.made ? 'Made' : 'Missed',
    })),
    totals, unplaced: missing, fromBox: !!(B.away || B.home),
    players, zones,
  };
}

/* What kind of game a meeting is: the competition note when there is one ("NBA Cup - Quarterfinals" is the NBA Cup),
   else the series' own label (ESPN's "Regular Season Series"). */
function kindOf(note, title, isPost) {
  if (/\bcup\b/i.test(note || '')) return 'NBA Cup';
  if (/play-?in/i.test(note || '')) return 'Play-In';
  if (isPost || /playoff|round|conference finals|\bfinals\b/i.test(note || '')) return 'Playoffs';
  if (/regular/i.test(title || '')) return 'Regular season';
  return null;
}
/* ESPN's "MEM leads series 1-0" is the regular season's head to head, not a series this game is part of: said as such. */
function seasonSeriesText(summary, title) {
  const t = clean(summary); if (!t) return null;
  if (!/regular|season/i.test(title || '')) return t;
  const m = /^(\w+)\s+(?:leads?|lead)\s+series\s+(\d+-\d+)$/i.exec(t) || /^(\w+)\s+(?:wins?|won)\s+series\s+(\d+-\d+)$/i.exec(t);
  if (m) return 'Season series: ' + m[1] + (/win|won/i.test(t) ? ' won ' : ' leads ') + m[2];
  const tie = /^series\s+(?:is\s+)?tied\s+(\d+-\d+)$/i.exec(t);
  if (tie) return 'Season series: tied ' + tie[1];
  return 'Season series: ' + t.replace(/\s*series\s*/i, ' ').replace(/\s+/g, ' ').trim();
}
/* The meetings: this game first while it is on (live, with its score) or once it is over, then the earlier meetings newest
   first; meetings still to come apart, soonest first. Only finished games count as wins. */
function meetingsOf(ss, h, ref) {
  if (!ss || !Array.isArray(ss.games) || !ss.games.length) return null;
  const games = ss.games.map((m) => {
    const w = whenOf(m.when, ref); const cur = !!m.current;
    const live = cur && h.isLive, final = cur ? h.isFinal : m.status === 'final';
    const ht = teamOf(m.home), at = teamOf(m.away);
    const hs = cur && (live || final) ? h.home.scoreValue : m.homeScore, as = cur && (live || final) ? h.away.scoreValue : m.awayScore;
    const winner = final ? (cur ? (h.home.winner ? 'home' : h.away.winner ? 'away' : isNum(hs) && isNum(as) ? (hs > as ? 'home' : as > hs ? 'away' : null) : null) : m.winner) : null;
    const win = winner === 'home' ? ht : winner === 'away' ? at : null;
    return {
      id: m.id, href: href.game(m.home ? m.home.league : h.home.league, m.id), dayText: w ? w.day : null, sortMs: w && w.ms != null ? w.ms : 0,
      away: at, home: ht, isFinal: final, isLive: live, current: cur, statusText: live ? (h.statusText || 'Live') : null,
      tag: kindOf(cur ? h.note : m.note, ss.title, false),
      scoreText: (final || live) && isNum(as) && isNum(hs) ? as + '-' + hs : null,
      resultText: final && win && isNum(hs) ? win.short + ' won ' + Math.max(hs, as) + '-' + Math.min(hs, as) : final ? null : live ? null : w ? w.text : null,
      winnerShort: win ? win.short : null, winner,
    };
  });
  const played = games.filter((m) => m.isFinal || m.isLive).sort((a, b) => (b.isLive - a.isLive) || b.sortMs - a.sortMs);
  const upcoming = games.filter((m) => !m.isFinal && !m.isLive && !m.current).sort((a, b) => a.sortMs - b.sortMs);
  const wins = (side) => played.filter((m) => m.isFinal && m.winner && m[m.winner] && m[m.winner].id === h[side].id).length;
  return { title: ss.title || 'Season series', summaryText: seasonSeriesText(ss.summary, ss.title), playedText: isNum(ss.played) ? plural(ss.played, 'game') + ' played' : null, games: played, upcoming, awayWins: wins('away'), homeWins: wins('home') };
}

function injuriesOf(inj, impact, lk, ref) {
  const list = (rows) => (rows || []).map((r) => ({
    player: playerOf(r.player, lk), statusText: injuryWord(r.status), severity: injurySeverity(r.status), detail: clean(r.detail),
    comment: clean(r.comment), reportedText: r.date ? dateOnly(r.date, ref) : null, returnText: r.returnDate ? 'out until ' + dateOnly(r.returnDate, ref) : null,
    ppg: isNum(r.pointsPerGame) ? r.pointsPerGame : null, ppgText: isNum(r.pointsPerGame) ? oneDec(r.pointsPerGame) + ' PPG' : null,
  })).sort((a, b) => b.severity - a.severity || (b.ppg || 0) - (a.ppg || 0));
  const imp = (x) => (x ? { text: clean(x.text), pointsOutText: isNum(x.pointsOut) ? oneDec(x.pointsOut) + ' points a game out' : null, scoringLeftText: isNum(x.scoringLeftPct) ? x.scoringLeftPct + '% of scoring available' : null } : null);
  return { away: list(inj && inj.away), home: list(inj && inj.home), impact: { away: imp(impact && impact.away), home: imp(impact && impact.home) } };
}

/* ---------------------------------------------------------------- round 5, stream T: Sofascore's Details cards
   Missing players: the injury report's players who are Out (red cross) or Day-to-day, Questionable or Doubtful (orange
   cross), with the reason; probable players and anyone in tonight's box score are left off. */
function missingOf(inj, box, lk) {
  const out = {};
  ['away', 'home'].forEach((side) => {
    const inBox = new Set((((box && box.available && box[side]) || {}).players || []).filter((p) => p.played !== false && p.player).map((p) => String(p.player.id)));
    out[side] = ((inj && inj[side]) || []).filter((r) => r.player && injurySeverity(r.status) >= 2 && !inBox.has(String(r.player.id)))
      .map((r) => { const sev = injurySeverity(r.status); return { player: playerOf(r.player, lk), statusText: injuryWord(r.status), kind: sev >= 4 ? 'out' : 'doubt', reason: sentenceCase(clean(r.detail)) || null, sev, ppg: isNum(r.pointsPerGame) ? r.pointsPerGame : 0 }; })
      .sort((a, b) => b.sev - a.sev || b.ppg - a.ppg);
  });
  return out.away.length || out.home.length ? out : null;
}
/* Head to head: this season's other meetings (this game is the page itself), as game rows the one game row (gameRow) draws */
function h2hOf(ss, h, ref) {
  if (!ss || !Array.isArray(ss.games)) return null;
  const side = (t, score, won) => (t ? Object.assign({}, teamOf(t), { score: isNum(score) ? score : null, winner: !!won }) : null);
  const games = ss.games.filter((m) => !m.current && m.home && m.away).map((m) => {
    const fin = m.status === 'final'; const start = whenOf(m.when, ref);
    return { id: m.id, league: m.home.league || h.home.league, href: href.game(m.home.league || h.home.league, m.id), status: fin ? 'final' : 'pre', statusText: fin ? 'Final' : null, start, tag: kindOf(m.note, ss.title, false),
      dayText: start ? String(start.short || start.day).replace(/, \d{4}$/, '') : null, sortMs: start && start.ms != null ? start.ms : 0, neutral: false,
      away: side(m.away, m.awayScore, fin && m.winner === 'away'), home: side(m.home, m.homeScore, fin && m.winner === 'home') };
  }).sort((a, b) => a.sortMs - b.sortMs);
  if (!games.length) return null;
  const wins = (s) => games.filter((x) => x.status === 'final' && ((x.away.winner && x.away.id === h[s].id) || (x.home.winner && x.home.id === h[s].id))).length;
  return { games, awayWins: wins('away'), homeWins: wins('home'), played: games.filter((x) => x.status === 'final').length, tag: kindOf(h.note, ss.title, false) };
}
/* Player of the game (a final only): the top game rating, the same player the lineup stars */
function potgOf(L, h) {
  if (!h.isFinal || !L) return null;
  for (const side of ['away', 'home']) {
    const S = L[side]; const p = [...S.court, ...S.bench].find((x) => x.star);
    if (p && p.rating) return { side, team: h[side], player: p.player, rating: p.rating, line: p.line, posTag: p.posTag };
  }
  return null;
}
/* Event info: the competition, the date and tip, the arena with its city and capacity, attendance, TV; and for a game still
   to come the calendar entry (an .ics the page builds) */
function eventOf(h, venue, officialsText) {
  const v = venue || {};
  const st = h.start;
  const ics = h.isPre && st && st.iso ? { uid: h.id + '@rivl', startIso: st.iso, minutes: 150, title: h.away.name + ' at ' + h.home.name,
    location: [v.name, v.city].filter(Boolean).join(', ') || null, description: [h.leagueLabel, h.note].filter(Boolean).join(', ') || null } : null;
  return {
    competitionText: [h.leagueLabel, h.note].filter(Boolean).join(', ') || null,
    dateText: st ? (st.relative ? st.relative + ', ' + st.weekday + ', ' + st.short : st.long || st.day) : null, timeText: st && st.time ? st.time : null,
    venueName: v.name || null, cityText: v.city || null, capacityText: isNum(v.capacity) ? thousands(v.capacity) : null,
    attendanceText: isNum(v.attendance) ? thousands(v.attendance) : null, broadcastText: h.broadcastText || null, officialsText, ics,
  };
}
/** recentForm(team model, game model, side): that team's last five finals before this game, oldest first (Sofascore's Team
    form): [{id, href, opponent, won, scoreText (the team's score first), home}] or null */
export function recentForm(tm, gm, side) {
  if (!tm || !tm.schedule || !gm || !gm.header) return null;
  const before = gm.header.sortMs;
  const list = tm.schedule.filter((g) => g.isFinal && g.won != null && g.id !== gm.id && (!isFinite(before) || g.sortMs < before)).slice(-5)
    .map((g) => ({ id: g.id, href: g.href, opponent: g.opponent, won: g.won, home: g.isHome, scoreText: g.resultText ? String(g.resultText).replace(/^[WLT]\s+/, '') : null }));
  return list.length ? list : null;
}

/* ---------------------------------------------------------------- round 6, stream AC: Sofascore's game page
   winProb: the "Time left" chart over the game. From RIVL's win chance series when there is one (each point the away
     side's chance, drawn above the middle line, the home side's below), else the score margin from the play log.
     {kind ('chance' | 'margin'), points:[{x 0..1 of the game, v -1..1, away above}], end (x of the latest point),
      top, bottom (axis texts), startText, endText}
   scoringPlays: [{period, label, scoreText (the period's closing score "51 - 72"), plays:[{id, side, clockText, points,
     scoreText ("51 - 69"), name}]}] newest period first, newest play first.
   periodStats: {tabs:[{key ('all' | '1' ...), label}], by:{key: {rings:[{key, label, away:{made, att, pct, text}, home}],
     bars:[{key, label, away:{text, value}, home, better}]}}}: ALL from the box score and ESPN's team stats, a period from
     the play log.
   timeInLead: {away, home: {minutes, text ("12:00")}, biggest:{away, home}, run:{away, home}} or null.
   leadChart: winProb's margin shape (always the margin), label "Game flow", axis texts with the team ("LAL +12"), and
     bands:[{label, from, to (0..1), now}] under the chart (round 11). */
const mmss = (min) => { const s = Math.round(min * 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function winProbOf(g, h, flow, marginOnly = false) {
  if (!flow || !flow.available || h.isPre) return null;
  const total = flow.totalMinutes || 48; const endX = h.isFinal ? 1 : Math.min(1, (flow.end.t || 0) / total);
  const st = h.start && h.start.time ? h.start.time : null;
  const ws = flow.winChance;
  if (!marginOnly && ws && ws.length > 1) {
    const pts = ws.map((home, i) => ({ x: Math.round(((i / (ws.length - 1)) * endX) * 1000) / 1000, v: Math.round(((100 - home) - 50) / 50 * 1000) / 1000 }));
    return { kind: 'chance', points: pts, end: endX, top: '100%', mid: '50%', bottom: '100%', startText: st, endText: h.isFinal ? 'FT' : null, label: 'Win probability' };
  }
  const max = Math.max(1, ...flow.knots.map((k) => Math.abs(k.lead)));
  const pts = flow.knots.map((k) => ({ x: Math.min(1, Math.round((k.t / total) * 1000) / 1000), v: Math.round((k.lead / max) * 1000) / 1000 }));
  return { kind: 'margin', points: pts, end: endX, top: String(max), mid: '0', bottom: String(max), startText: st, endText: h.isFinal ? 'FT' : null, label: 'Score margin' };
}
/* round 11: Game flow, the lead chart on Details (the score margin over the game, away above), always the margin even when
   a win chance series exists. Axis texts name the side ("LAL +12" above, "ATL +12" below); bands are the periods under the
   chart ({label "Q1", "H1", "OT", from, to as 0..1 of the drawn length}), the live one carrying the time left. */
const BAND_SHORT = { '1st': 'Q1', '2nd': 'Q2', '3rd': 'Q3', '4th': 'Q4', '1st half': 'H1', '2nd half': 'H2' };
function leadChartOf(g, h, flow) {
  const base = winProbOf(g, h, flow, true); if (!base) return null;
  const total = flow.totalMinutes || 48;
  const ab = (t) => (t && (t.abbr || t.short)) || '';
  /* the live band is the period the header names ("Q4 9:08"), not where the play log ends (a log can lag or be partial) */
  const cm = h.isLive && h.clockText ? /^(\S+)\s+(.+)$/.exec(String(h.clockText)) : null;
  const clock = cm ? cm[2] : null;
  const now = h.isLive ? flow.end.t : null;
  const bands = (flow.bands || []).filter((b) => b.to <= total + 1e-9).map((b) => {
    const label = BAND_SHORT[b.label] || b.label; const cur = cm ? cm[1] === label : now != null && now >= b.from && now < b.to;
    return { label: cur && clock ? label + ' \u00b7 ' + clock : label, from: b.from / total, to: b.to / total, now: cur };
  });
  return Object.assign(base, { label: 'Game flow', top: ab(h.away) + ' +' + base.top, mid: '0', bottom: ab(h.home) + ' +' + base.bottom, bands });
}
function scoringPlaysOf(plays, h) {
  return plays.periods.map((q) => {
    const sc = q.plays.filter((p) => p.scoring && p.scoreText && (p.side === 'away' || p.side === 'home'));
    if (!sc.length) return null;
    const last = sc[0];
    return { period: q.period, label: q.label, scoreText: last.awayScore + ' - ' + last.homeScore,
      plays: sc.map((p) => ({ id: p.id, side: p.side, clockText: p.clockText, points: p.points, scoreText: p.awayScore + ' - ' + p.homeScore, name: p.player ? p.player.short || p.player.name : h[p.side] ? h[p.side].short : null, player: p.player })) };
  }).filter(Boolean);
}
const ring = (key, label, a, b) => { const one = (x) => (x ? { made: x[0], att: x[1], pct: x[1] ? Math.round((x[0] / x[1]) * 100) : null, text: x[0] + '/' + x[1] } : null); return a || b ? { key, label, away: one(a), home: one(b) } : null; };
const twoOf = (fg, tp) => (fg && tp ? [fg[0] - tp[0], fg[1] - tp[1]] : null);
function barRow(key, label, a, b, lower, text) {
  if (!isNum(a) && !isNum(b)) return null;
  const better = isNum(a) && isNum(b) && a !== b ? ((lower ? a < b : a > b) ? 'away' : 'home') : null;
  return { key, label, away: { value: isNum(a) ? a : 0, text: text ? text(a) : isNum(a) ? String(a) : '-' }, home: { value: isNum(b) ? b : 0, text: text ? text(b) : isNum(b) ? String(b) : '-' }, better };
}
/* time each side led, biggest lead and longest run (points in a row) from the scores in the play log, between two game minutes */
function leadStats(flow, plays, from, to) {
  if (!flow || !flow.available) return null;
  const pts = flow.points; let la = 0, lh = 0, ba = 0, bh = 0;
  to = Math.min(to, flow.timeLed && flow.end ? Math.max(flow.end.t, flow.final ? flow.totalMinutes : flow.end.t) : to);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], nxt = pts[i + 1]; const t0 = Math.max(from, a.t), t1 = Math.min(to, nxt ? nxt.t : to);
    if (a.t <= to && (!nxt || nxt.t >= from)) { if (a.t >= from) { if (-a.margin > ba) ba = -a.margin; if (a.margin > bh) bh = a.margin; } if (t1 > t0) { if (a.margin > 0) lh += t1 - t0; else if (a.margin < 0) la += t1 - t0; } }
  }
  let run = { away: 0, home: 0 }, cur = null, n = 0;
  plays.forEach((p) => { if (!p.scoring || !isNum(p.points) || !p.side || p.t == null || p.t < from || p.t > to) return; if (p.side === cur) n += p.points; else { cur = p.side; n = p.points; } if (n > run[cur]) run[cur] = n; });
  return { away: { minutes: la, text: mmss(la) }, home: { minutes: lh, text: mmss(lh) }, biggest: { away: ba, home: bh }, run };
}
function periodStatsOf(g, h, flow, ts) {
  if (h.isPre) return null;
  const lk = g.league; const [len, reg] = CLOCK[lk] || CLOCK.nba;
  const raw = (g.plays || []).filter((p) => p && p.id).map((p) => Object.assign({}, p, { t: elapsedMin(lk, p.period, p.clock) }));
  const T = (k) => ts.find((x) => x.key === k);
  const tv = (k, s) => { const x = T(k); return x ? x[s].value : null; };
  const bx = g.box && g.box.available ? g.box : null;
  const tot = (s, k) => madeAtt(bx && bx[s] && bx[s].totals ? bx[s].totals[k] : null) || madeAtt(T(k === 'fg' ? 'fieldGoals' : k === 'tp' ? 'threePointFieldGoals' : 'freeThrows') ? T(k === 'fg' ? 'fieldGoals' : k === 'tp' ? 'threePointFieldGoals' : 'freeThrows')[s].text : null);
  const L0 = leadStats(flow, raw, 0, 1e9);
  const leadRows = (L) => (L ? [barRow('timeLed', 'Time spent in lead', L.away.minutes, L.home.minutes, false, (v) => mmss(v || 0)), barRow('biggestLead', 'Biggest lead', L.biggest.away, L.biggest.home)] : []);
  const all = {
    rings: [ring('ft', 'Free throws', tot('away', 'ft'), tot('home', 'ft')), ring('two', '2 pointers', twoOf(tot('away', 'fg'), tot('away', 'tp')), twoOf(tot('home', 'fg'), tot('home', 'tp'))),
      ring('three', '3 pointers', tot('away', 'tp'), tot('home', 'tp')), ring('fg', 'Field goals', tot('away', 'fg'), tot('home', 'fg'))].filter(Boolean),
    bars: [barRow('rebounds', 'Rebounds', tv('rebounds', 'away'), tv('rebounds', 'home')), barRow('defensiveRebounds', 'Defensive rebounds', tv('defensiveRebounds', 'away'), tv('defensiveRebounds', 'home')),
      barRow('offensiveRebounds', 'Offensive rebounds', tv('offensiveRebounds', 'away'), tv('offensiveRebounds', 'home')), barRow('assists', 'Assists', tv('assists', 'away'), tv('assists', 'home')),
      barRow('turnovers', 'Turnovers', tv('turnovers', 'away'), tv('turnovers', 'home'), true), barRow('steals', 'Steals', tv('steals', 'away'), tv('steals', 'home')),
      barRow('blocks', 'Blocks', tv('blocks', 'away'), tv('blocks', 'home')), barRow('fouls', 'Fouls', tv('fouls', 'away'), tv('fouls', 'home'), true),
      ...leadRows(L0 && Object.assign({}, L0, { biggest: { away: Math.max(L0.biggest.away, tv('largestLead', 'away') || 0), home: Math.max(L0.biggest.home, tv('largestLead', 'home') || 0) } }))].filter(Boolean),
  };
  const tabs = [{ key: 'all', label: 'ALL' }]; const by = { all };
  const pers = [...new Set(raw.map((p) => p.period).filter(isNum))].sort((a, b) => a - b);
  pers.forEach((n) => {
    const ps = raw.filter((p) => p.period === n); const lab = (ps[0] && ps[0].periodLabel) || (n <= reg ? 'Q' + n : 'OT');
    const side = (p) => p.side; const cnt = (s, f) => ps.filter((p) => side(p) === s && f(p)).length;
    const shot = (s, three) => { const l = ps.filter((p) => side(p) === s && p.kind === 'shot' && p.made != null && !!p.three === three); return [l.filter((p) => p.made).length, l.length]; };
    const ft = (s) => { const l = ps.filter((p) => side(p) === s && p.kind === 'freeThrow' && p.made != null); return [l.filter((p) => p.made).length, l.length]; };
    const sum = (a, b) => [a[0] + b[0], a[1] + b[1]];
    const reb = (s, re) => cnt(s, (p) => p.kind === 'rebound' && re.test(p.text || ''));
    const other = (s) => (s === 'away' ? 'home' : 'away');
    const blocks = (s) => ps.filter((p) => /\bblocks\b/i.test(p.text || '') && p.side === other(s)).length;
    const steals = (s) => ps.filter((p) => p.kind === 'turnover' && /steals\)/i.test(p.text || '') && p.side === other(s)).length;
    const from = n <= reg ? (n - 1) * len : reg * len + (n - reg - 1) * 5, to = n <= reg ? n * len : from + 5;
    const L = leadStats(flow, raw, from, to);
    const bars = [barRow('rebounds', 'Rebounds', reb('away', /rebound/i), reb('home', /rebound/i)), barRow('defensiveRebounds', 'Defensive rebounds', reb('away', /defensive/i), reb('home', /defensive/i)),
      barRow('offensiveRebounds', 'Offensive rebounds', reb('away', /offensive/i), reb('home', /offensive/i)), barRow('assists', 'Assists', cnt('away', (p) => p.scoring && /assists\)/i.test(p.text || '')), cnt('home', (p) => p.scoring && /assists\)/i.test(p.text || ''))),
      barRow('turnovers', 'Turnovers', cnt('away', (p) => p.kind === 'turnover'), cnt('home', (p) => p.kind === 'turnover'), true), barRow('steals', 'Steals', steals('away'), steals('home')),
      barRow('blocks', 'Blocks', blocks('away'), blocks('home')), barRow('fouls', 'Fouls', cnt('away', (p) => p.kind === 'foul'), cnt('home', (p) => p.kind === 'foul'), true), ...leadRows(L)].filter(Boolean);
    const a2 = shot('away', false), h2 = shot('home', false), a3 = shot('away', true), h3 = shot('home', true);
    by[String(n)] = { rings: [ring('ft', 'Free throws', ft('away'), ft('home')), ring('two', '2 pointers', a2, h2), ring('three', '3 pointers', a3, h3), ring('fg', 'Field goals', sum(a2, a3), sum(h2, h3))], bars };
    tabs.push({ key: String(n), label: lab });
  });
  return { tabs, by, lead: L0 };
}
/* the header's timeouts (live only, when ESPN sends them): {away, home: {left, total}} */
function timeoutsOf(g, h) {
  const t = g.header && g.header.timeouts; if (!h.isLive || !t) return null;
  const one = (x) => (x && isNum(x.left) && isNum(x.total) && x.total > 0 ? { left: Math.max(0, Math.min(x.left, x.total)), total: x.total } : null);
  const a = one(t.away), b = one(t.home); return a && b ? { away: a, home: b } : null;
}

/* round 10: the header's team fouls (live only): {away, home: {current, toGive, bonus ('BONUS', 'DOUBLE_BONUS') or null}} */
function foulsOf(g, h) {
  const f = g.header && g.header.fouls; if (!h.isLive || !f) return null;
  const one = (x) => (x && (isNum(x.current) || x.bonus) ? { current: isNum(x.current) ? x.current : null, toGive: isNum(x.toGive) ? x.toGive : null, bonus: x.bonus || null } : null);
  const a = one(f.away), b = one(f.home); return a && b ? { away: a, home: b } : null;
}

/* round 11 F2: the recap story as a news card reads it (models/news.js latest items): {id, league, headline, description,
   image, href (#article/<league>/<id>), sourceName, publishedText, sortMs, leagueLabel} */
function recapOf(r, lk) {
  if (!r || !r.id || !r.headline) return null;
  const ms = r.published && r.published.iso ? Date.parse(r.published.iso) : NaN;
  return { id: String(r.id), league: r.league || lk, headline: clean(r.headline), description: clean(r.description), image: r.image || null, href: '#article/' + (r.league || lk) + '/' + r.id,
    sourceName: r.source ? clean(r.source) : 'ESPN', publishedText: r.published ? r.published.day || null : null, sortMs: isFinite(ms) ? ms : null, recap: true };
}

function gameModel(g, opts) {
  opts = opts || {};
  const ref = basketballDay(opts.now);
  const missing = {};
  if (!g || !g.header || !g.header.id) {
    return { id: g ? g.id : null, league: g ? g.league : null, header: null, winChance: null, empty: true, error: (g && g.error) || null, missing: { all: 'No game answer.' } };
  }
  const h = header(g.header, ref, g.venue, g.tv);
  const wc = winChanceOf(g, h);
  if (!wc.value) missing.winChance = wc.why; else if (wc.confidenceWhy) missing.confidence = wc.confidenceWhy;
  const shots = shotsOf(g.shots, h, g.league, g.box);
  if (!shots) missing.shots = h.isPre ? 'No shots before tip.' : 'ESPN sent no shot locations for this game.';
  const lastMeetings = meetingsOf(g.seasonSeries, h, ref);
  missing.olderMeetings = 'RV gives this season\'s meetings only; earlier seasons are not modelled.';
  if (!lastMeetings) missing.lastMeetings = 'ESPN sent no season series for this game.';
  const box = boxOf(g.box, h, g.lineups, g.league);
  if (!box.available) missing.box = h.isPre ? 'No box score before tip.' : 'ESPN sent no box score.';
  const flow = flowOf(g, h);
  if (!flow.available) missing.flow = h.isPre ? 'No game flow before tip.' : 'No scoring plays to draw.';
  missing.market = 'Never shown, by rule; no RV model carries it.';
  missing.callsRecord = 'How the calls have done is RIVL\'s own scorecard page, not game data (parity L).';
  missing.venuePage = 'The venue page linked out of the app (parity D).';
  const lu = (side) => { const x = g.lineups && g.lineups[side]; return x ? { starters: (x.starters || []).map((p) => playerOf(p, g.league)), bench: (x.bench || []).map((p) => playerOf(p, g.league)), dnp: (x.dnp || []).map((d) => ({ player: playerOf(d.player, g.league), reasonText: sentenceCase(d.reason) || 'Did not play' })), sourceText: x.source === 'announced' ? 'Announced' : 'From the box score' } : null; };
  const out = {
    id: g.id, league: g.league, href: href.game(g.league, g.id),
    status: h.status, isLive: h.isLive, isFinal: h.isFinal, isPre: h.isPre, isOff: h.isOff,
    header: h, winChance: wc.value,
    periods: periodsOf(g.lineScore, h), box, teamStats: teamStatsOf(g.teamStats), leaders: leadersOf(g.leaders, g.league),
    plays: playsOf(g, h), shots, lastMeetings, injuries: injuriesOf(g.injuries, g.injuryImpact, g.league, ref), flow,
    matchup: g.matchup && g.matchup.rows ? g.matchup.rows.map((r) => ({ key: r.key, label: r.label, away: clean(r.away && r.away.text), home: clean(r.home && r.home.text), better: r.better || null })) : null,
    seriesChance: g.seriesChance ? { homeText: wholePct(g.seriesChance.homePct), awayText: wholePct(g.seriesChance.awayPct) } : null,
    lineups: g.lineups ? { away: lu('away'), home: lu('home') } : null,
    lineup: lineupOf(g, h, ref),
    /* round 5, stream T: Sofascore's Details cards (null: the card hides) */
    missingPlayers: missingOf(g.injuries, g.box, g.league), h2hRows: h2hOf(g.seasonSeries, h, ref), eventInfo: eventOf(h, g.venue, (g.officialsDetail && g.officialsDetail.length ? g.officialsDetail.map((o) => o.name) : g.officials || []).join(', ') || null),
    onFloor: g.onFloor ? { away: (g.onFloor.away || []).map((p) => playerOf(p, g.league)), home: (g.onFloor.home || []).map((p) => playerOf(p, g.league)) } : null,
    officials: (g.officialsDetail || []).map((o) => ({ name: o.name, position: o.position || null })),
    officialsText: (g.officialsDetail && g.officialsDetail.length ? g.officialsDetail.map((o) => o.name) : g.officials || []).join(', ') || null,
    highlights: (g.highlights || []).map((c) => ({ id: c.id, title: clean(c.title), poster: c.poster || null, durationText: isNum(c.duration) ? Math.floor(c.duration / 60) + ':' + String(c.duration % 60).padStart(2, '0') : null, captionText: c.caption ? clean(c.caption.text) : null, clip: c })),
    sections: (g.sections || []).map((s) => ({ key: s.key, label: s.label, available: !!s.available })),
    /* round 11 F2: ESPN's recap story of this game (For you draws it as a story card); null when the summary has none */
    recap: recapOf(g.recap, g.league),
    updatedText: g.updatedAt ? g.updatedAt.text : null, empty: !!g.empty, error: g.error || null, missing,
  };
  out.potg = potgOf(out.lineup, h);
  /* round 6, stream AC */
  out.winProb = winProbOf(g, h, flow);
  out.leadChart = leadChartOf(g, h, flow);
  out.scoringPlays = scoringPlaysOf(out.plays, h);
  out.periodStats = periodStatsOf(g, h, flow, out.teamStats);
  out.timeouts = timeoutsOf(g, h);
  out.fouls = foulsOf(g, h);
  return out;
}

export const game = memo(gameModel);
export { signed };
