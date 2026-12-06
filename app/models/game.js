/* Game screen model.

   game(answer, opts) takes RV.game(league, id) and returns:

   {
     id, league, href, status, isLive, isFinal, isPre, isOff,
     header: {away, home (team plus score, record, rankText, winner, loser), statusText ("Final/OT", "Halftime",
              "Q3 4:39", "7:30 PM", "Postponed"), clockText (live only), dayText, timeText, startText, venueText,
              venueName, cityText, attendanceText ("15,561"), broadcastText, note, seriesText, neutral, joiner},
     winChance: null or {label ("Win chance", "Live win chance", "Before tip"), homePct, awayPct, homeText, awayText,
              favorite (home|away|null), favoriteName, headline ("Lakers 75%"), live, final, reasons:[{text, favors,
              teamShort, against}] (the favourite's first; `against` marks one that favours the other side; never only
              reasons against the favourite), confidence (low|normal|null), confidenceText, pregame ({homeText, awayText} or null),
              projected ({awayText, homeText, text} or null), version},
     periods: null or {labels:[...,"T"], away:{team, cells, total}, home:{...}}       scoring by period
     box: {available, columns:[{key, label, long}], teams:[{side, team, starters:[row], bench:[row], dnp:[{player, reasonText}],
           totals:[text]}]}       starters in ESPN's order, bench by minutes (most first); away team first
     teamStats: [{key, label, away:{text, value}, home:{text, value}, better (home|away|null), awayShare, homeShare}]
     leaders: {label ("Game leaders" or "Season leaders"), rows:[{key, label, away:{player, valueText}, home:{...}}]}
     plays: {count, filters:{periods:[{key, label}], teams:[{key, label}], players:[{key, label, side}], kinds:[{key, label}]},
             periods:[{period, label, plays:[play]}] (latest period first, latest play first), runs:[run]}
             play: {id, period, periodLabel, clock, text, scoring, points, awayScore, homeScore, scoreText, side, teamAbbr,
                    kind, made, three, playerIds, run (run text when a scoring run ends here, else null)}
             run: {side, teamShort, text ("Lakers 10-0 run"), points, against, period, periodLabel, fromPeriodLabel, fromClock,
                   toClock, spanText ("Q2 3:07 to Q3 11:29"), endPlayId}
     shots: null or {court:{width, depth, hoop}, points:[...], players:[...], zones:{away, home}}
     lastMeetings: null or {title, summaryText, playedText, games:[{id, href, dayText, away, home, scoreText, resultText,
              winnerShort, current, isFinal}] (played and this one, newest first), upcoming:[same] (soonest first)}
     injuries: {away:[...], home:[...], impact:{away, home}}   most serious first, then scoring
     flow: {available, points:[{t, x, margin, away, home}], totalMinutes, periodMarks:[{x, label}], maxLead:{away, home},
            maxLeadText:{away, home}, leadChanges, ties, winChance: null or [home pct numbers]}
     matchup, lineups, onFloor, officialsText, highlights, sections, updatedText, empty, error, missing
   }

   No betting words: the win chance model may use a market number inside the engine, but nothing here names it, and
   any reason text that reads as betting is dropped. */
import { memo, gameRow, teamOf, playerOf, whenOf, basketballDay, statText, thousands, wholePct, clean, injuryWord, injurySeverity, dateOnly, oneDec, plural, isNum, href, sentenceCase, signed } from './util.js';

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
  });
}

/* The reasons as the card shows them: each names the side it favours; the favourite's come first and at most one for the
   other side follows, marked `against`. A list where nothing favours the favourite would read as the opposite of the
   number, so it is replaced by the projected margin when there is one, or dropped. */
function reasonsFor(list, favorite, shortOf, margin) {
  const all = list.map((r) => ({ text: clean(r.text), favors: r.favors || r.side || null })).filter((r) => r.text)
    .map((r) => ({ text: r.text, favors: r.favors, teamShort: shortOf(r.favors), against: !!(favorite && r.favors && r.favors !== favorite) }));
  if (!favorite) return all.filter((r) => !r.favors);
  const pro = all.filter((r) => r.favors === favorite), con = all.filter((r) => r.against);
  if (!pro.length) {
    const e = isNum(margin) ? Math.round(Math.abs(margin)) : 0;
    if (e < 1) return all.filter((r) => !r.favors).slice(0, 1);
    pro.push({ text: 'Projected to win by ' + e, favors: favorite, teamShort: shortOf(favorite), against: false });
  }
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
  const reasons = reasonsFor(reasonsIn, favorite, shortOf, isNum(wc.margin) ? wc.margin : wc.projected && wc.projected.margin);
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
  const row = (p) => ({ player: playerOf(p.player, lk), starter: !!p.starter, ejected: !!p.ejected, minutes: p.stats && isNum(p.stats.min) ? p.stats.min : 0, cells: cells(p.stats), pts: p.stats && isNum(p.stats.pts) ? p.stats.pts : 0 });
  const teams = ['away', 'home'].map((side) => {
    const T = box[side] || {}; const ps = T.players || [];
    const starters = ps.filter((p) => p.starter && p.played !== false).map(row);
    const bench = ps.filter((p) => !p.starter && p.played !== false).map(row).sort((a, b) => b.minutes - a.minutes || b.pts - a.pts);
    const dnp = ps.filter((p) => p.played === false).map((p) => ({ player: playerOf(p.player, lk), reasonText: sentenceCase(p.reason) || 'Did not play' }));
    return { side, team: h[side], starters, bench, dnp, totals: cells(T.totals) };
  });
  return { available: true, columns: cols, teams, source: lineups && lineups.home && lineups.home.source === 'announced' ? 'Announced starters' : null };
}

function teamStatsOf(list) {
  return (list || []).map((s) => {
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
  const pick = (side, k) => { const x = (L[side] || []).find((y) => y.key === k); return x ? { player: playerOf(x.player, lk), valueText: x.text || statText(x.value, 'num') } : null; };
  return { label: L.basis === 'season' ? 'Season leaders' : 'Game leaders', basis: L.basis || null, rows: keys.map((k) => { const any = [...(L.away || []), ...(L.home || [])].find((x) => x.key === k); return { key: k, label: any.label, away: pick('away', k), home: pick('home', k) }; }) };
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

function playsOf(g, h) {
  const plays = (g.plays || []).filter((p) => p && p.id);
  const runs = runsOf(plays, h); const runAt = new Map(runs.map((r) => [r.endPlayId, r.text]));
  const per = new Map();
  for (const p of plays) {
    const k = p.period || 0;
    if (!per.has(k)) per.set(k, { period: k, label: p.periodLabel || (k ? 'P' + k : null), plays: [] });
    per.get(k).plays.push({
      id: p.id, period: p.period, periodLabel: p.periodLabel || null, clock: p.clock || null, text: p.text || null,
      scoring: !!p.scoring, points: isNum(p.points) ? p.points : null, awayScore: p.awayScore, homeScore: p.homeScore,
      scoreText: isNum(p.awayScore) && isNum(p.homeScore) ? p.awayScore + '-' + p.homeScore : null,
      side: p.side || null, teamAbbr: p.side && h[p.side] ? h[p.side].abbr : null, kind: p.kind || 'other', made: p.made ?? null, three: p.three ?? null,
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
  const wcs = g.winChance && Array.isArray(g.winChance.series) && g.winChance.series.length > 1 ? g.winChance.series.filter(isNum) : null;
  return {
    available: pts.length > 1, points: pts, totalMinutes: total, periodMarks: marks,
    maxLead: { away: maxA, home: maxH }, maxLeadText: { away: maxA ? 'Led by ' + maxA : null, home: maxH ? 'Led by ' + maxH : null },
    leadChanges: changes, ties, leadChangesText: plural(changes, 'lead change'), tiesText: plural(ties, 'tie'),
    winChance: wcs,
  };
}

function shotsOf(s, h, lk) {
  if (!s || !Array.isArray(s.list) || !s.list.length) return null;
  const order = (a) => (a.period || 0) * 10000 - (clockSecs(a.clock) || 0);
  return {
    trusted: s.trusted !== false, court: { width: 50, depth: 47, hoop: s.hoop || { x: 25, y: 5.25 } },
    points: s.list.slice().sort((a, b) => order(a) - order(b)).map((x) => ({
      x: x.x, y: x.y, made: !!x.made, three: !!x.three, side: x.side, color: x.side && h[x.side] ? h[x.side].color : null,
      playerId: x.playerId || null, name: x.name || null, period: x.period, clock: x.clock || null, zone: x.zone || null,
      distanceText: isNum(x.distance) ? Math.round(x.distance) + ' ft' : null, resultText: x.made ? 'Made' : 'Missed',
    })),
    players: (s.players || []).slice().sort((a, b) => b.attempts - a.attempts || b.made - a.made).map((p) => ({
      player: playerOf(p.player, lk), side: p.side, text: p.made + '-' + p.attempts, threesText: isNum(p.threes) && p.threes ? p.threesMade + '-' + p.threes : null,
    })),
    zones: Object.fromEntries(['away', 'home'].map((side) => [side, ((s.zones || {})[side] || []).map((z) => ({ zone: z.zone, label: z.label, text: z.made + '-' + z.attempts, pctText: isNum(z.pct) ? oneDec(z.pct) + '%' : null }))])),
  };
}

function meetingsOf(ss, h, ref) {
  if (!ss || !Array.isArray(ss.games) || !ss.games.length) return null;
  const games = ss.games.map((m) => {
    const w = whenOf(m.when, ref); const final = m.status === 'final';
    const ht = teamOf(m.home), at = teamOf(m.away);
    const win = m.winner === 'home' ? ht : m.winner === 'away' ? at : null;
    return {
      id: m.id, href: href.game(m.home ? m.home.league : h.home.league, m.id), dayText: w ? w.day : null, sortMs: w && w.ms != null ? w.ms : 0,
      away: at, home: ht, isFinal: final, current: !!m.current,
      scoreText: final && isNum(m.awayScore) && isNum(m.homeScore) ? m.awayScore + '-' + m.homeScore : null,
      resultText: final && win && isNum(m.homeScore) ? win.short + ' won ' + Math.max(m.homeScore, m.awayScore) + '-' + Math.min(m.homeScore, m.awayScore) : final ? null : w ? w.text : null,
      winnerShort: win ? win.short : null,
    };
  });
  const played = games.filter((m) => m.isFinal || m.current).sort((a, b) => b.sortMs - a.sortMs);
  const upcoming = games.filter((m) => !m.isFinal && !m.current).sort((a, b) => a.sortMs - b.sortMs);
  return { title: ss.title || 'Season series', summaryText: clean(ss.summary), playedText: isNum(ss.played) ? plural(ss.played, 'game') + ' played' : null, games: played, upcoming };
}

function injuriesOf(inj, impact, lk, ref) {
  const list = (rows) => (rows || []).map((r) => ({
    player: playerOf(r.player, lk), statusText: injuryWord(r.status), severity: injurySeverity(r.status), detail: clean(r.detail),
    comment: clean(r.comment), reportedText: r.date ? dateOnly(r.date, ref) : null, returnText: r.returnDate ? 'Back ' + dateOnly(r.returnDate, ref) : null,
    ppg: isNum(r.pointsPerGame) ? r.pointsPerGame : null, ppgText: isNum(r.pointsPerGame) ? oneDec(r.pointsPerGame) + ' PPG' : null,
  })).sort((a, b) => b.severity - a.severity || (b.ppg || 0) - (a.ppg || 0));
  const imp = (x) => (x ? { text: clean(x.text), pointsOutText: isNum(x.pointsOut) ? oneDec(x.pointsOut) + ' points a game out' : null, scoringLeftText: isNum(x.scoringLeftPct) ? x.scoringLeftPct + '% of scoring available' : null } : null);
  return { away: list(inj && inj.away), home: list(inj && inj.home), impact: { away: imp(impact && impact.away), home: imp(impact && impact.home) } };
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
  const shots = shotsOf(g.shots, h, g.league);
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
  return {
    id: g.id, league: g.league, href: href.game(g.league, g.id),
    status: h.status, isLive: h.isLive, isFinal: h.isFinal, isPre: h.isPre, isOff: h.isOff,
    header: h, winChance: wc.value,
    periods: periodsOf(g.lineScore, h), box, teamStats: teamStatsOf(g.teamStats), leaders: leadersOf(g.leaders, g.league),
    plays: playsOf(g, h), shots, lastMeetings, injuries: injuriesOf(g.injuries, g.injuryImpact, g.league, ref), flow,
    matchup: g.matchup && g.matchup.rows ? g.matchup.rows.map((r) => ({ key: r.key, label: r.label, away: clean(r.away && r.away.text), home: clean(r.home && r.home.text), better: r.better || null })) : null,
    seriesChance: g.seriesChance ? { homeText: wholePct(g.seriesChance.homePct), awayText: wholePct(g.seriesChance.awayPct) } : null,
    lineups: g.lineups ? { away: lu('away'), home: lu('home') } : null,
    onFloor: g.onFloor ? { away: (g.onFloor.away || []).map((p) => playerOf(p, g.league)), home: (g.onFloor.home || []).map((p) => playerOf(p, g.league)) } : null,
    officials: (g.officialsDetail || []).map((o) => ({ name: o.name, position: o.position || null })),
    officialsText: (g.officialsDetail && g.officialsDetail.length ? g.officialsDetail.map((o) => o.name) : g.officials || []).join(', ') || null,
    highlights: (g.highlights || []).map((c) => ({ id: c.id, title: clean(c.title), poster: c.poster || null, durationText: isNum(c.duration) ? Math.floor(c.duration / 60) + ':' + String(c.duration % 60).padStart(2, '0') : null, captionText: c.caption ? clean(c.caption.text) : null, clip: c })),
    sections: (g.sections || []).map((s) => ({ key: s.key, label: s.label, available: !!s.available })),
    updatedText: g.updatedAt ? g.updatedAt.text : null, empty: !!g.empty, error: g.error || null, missing,
  };
}

export const game = memo(gameModel);
export { signed };
