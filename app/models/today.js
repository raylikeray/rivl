/* Today screen model.

   today(answer, opts) takes RV.today({date, league}) and returns everything the Today screen draws:

   {
     date: {ymd, day ("Today"), long ("Saturday, December 5"), short ("Dec 5"), isToday},
     dateSwitch: {selected, items:[{key: yesterday|today|tomorrow, ymd, label, sub, selected}], picker:{value, min, max}},
     pills: [{key, label, count, countText, live, liveText, hasGames, hasLive, dimmed, failed, selected}]   (All first, then league order)
     liveStrip: [row] every live game of the selected pill (by start)
     followedPlayers: [{player, team, league, state (live|final|upcoming|last|idle), href, statusText, opponentText, lineText,
                        resultText, timeText, tvText, gameHref, dateText and lastText (last: "Dec 3: 28 PTS, 15 REB")}]
                        every followed player, always: live, then upcoming by tip, then final on this day, then the
                        rest with their last game (newest first, dated), then those with no game yet
     followedPlayersElsewhere: count of followed players not playing on this day
     groups: [{key ('following' or a league key), label, gender, count, countText, liveCount, liveText, note, games:[row],
               sections}]
               'following' first (games with a followed team), then leagues in RV order; inside: live, upcoming by
               start (time TBD last), finals, then postponed and cancelled. A followed game is not repeated in its league.
               sections (college cards with BUSY games or more, else null), FotMob's competitions inside a day:
               [{key ('top25', 'conf:<ESPN conference id>', 'other'), label ("Top 25", "SEC", "Other games"), count,
               countText, liveCount, games, open (shown open at first)}]: Top 25 first (either team ranked), then the
               conferences of followed teams, then SEC, Big Ten, Big 12, ACC, Big East, then the rest by name, then games
               with no conference. A game sits in the home team's conference (else the road team's). On a night with
               more than BUSY_SHUT games only Top 25, followed, the five big conferences and any with a live game start open.
     myTeams: [{team, record, state, stateText, game (row or null), lastText}]   (live, then by next tip)
     injuries: null or [{player, team, statusText, detail, returnText}]         (from opts.injuries: RV.injuries())
     topScorers, topRecruits, counts, empty, updatedText, missing
   }

   row (from util.gameRow): {id, href, status, isLive, isFinal, isPre, isOff, isPostponed, timeTbd, statusText
   ("Final", "Final/OT", "Postponed", "Halftime", "Q3 4:39", "7:30 PM", "Time TBD"), clockText, away, home (each:
   name, short, abbr, gender, logo, logoDark, color, score, record, rank, rankText, winner, loser), winner, joiner, tvText,
   venueText, note, winChance ({homeText, awayText, favorite} or null), followed, featured, hasHighlights}

   opts: {league ('all' default; the selected pill), now (ms, for tests), injuries (an RV.injuries() answer)} */
import { memo, dayOf, addDays, basketballDay, gameRow, byStage, teamOf, playerOf, plural, recordText, whenOf, injuryWord, injurySeverity, dateOnly, clean, statText, href, LEAGUE_ORDER, LEAGUE_LABEL, leagueRank } from './util.js';

/** the date switch for any day: yesterday, today and tomorrow around the real today, plus the picker range */
export function dateSwitch(selectedYmd, nowMs) {
  const today = basketballDay(nowMs);
  const sel = selectedYmd || today;
  const items = [['yesterday', -1], ['today', 0], ['tomorrow', 1]].map(([key, n]) => {
    const ymd = addDays(today, n); const d = dayOf(ymd, today);
    return { key, ymd, label: d.relative, sub: d.weekday + ', ' + d.short, selected: ymd === sel };
  });
  return { selected: sel, isOther: !items.some((i) => i.selected), selectedText: dayOf(sel, today).day, items, picker: { value: sel, min: addDays(today, -400), max: addDays(today, 200) } };
}
/** one day's label for any date picked: {ymd, day, long, short} */
export const dateItem = (ymd, nowMs) => dayOf(ymd, basketballDay(nowMs));

function lineOf(l) {
  if (!l) return null;
  const parts = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST']].filter(([k]) => l[k] != null).map(([k, lab]) => statText(l[k], 'num') + ' ' + lab);
  return parts.length ? parts.join(', ') : null;
}
function vsText(isHome, opp) { if (!opp) return null; return (isHome ? 'vs ' : '@ ') + (opp.short || opp.name); }

function playerRow(mp, ymd, ref) {
  const player = playerOf(mp.player, mp.league); const team = teamOf(mp.team, mp.league);
  const base = { player, team, league: mp.league, leagueLabel: mp.leagueLabel || null, href: player && player.href };
  if (mp.state === 'live' && mp.live && mp.live.game && ymd === ref) {   // another day never shows today's live line (minor 1)
    const row = gameRow(mp.live.game, ref); const isHome = row.home && team && row.home.id === team.id;
    return Object.assign(base, { state: 'live', game: row, gameHref: row.href, statusText: row.statusText, opponentText: vsText(isHome, isHome ? row.away : row.home), lineText: lineOf(mp.live.line), resultText: null, timeText: null, tvText: row.tvText, sortMs: row.sortMs });
  }
  if (mp.last && mp.last.when && mp.last.when.ymd === ymd) {
    const r = mp.last.result || {}; const opp = teamOf(mp.last.opponent, mp.league);
    return Object.assign(base, { state: 'final', game: null, gameHref: mp.last.gameId ? href.game(mp.league, mp.last.gameId) : null, statusText: 'Final', opponentText: vsText(mp.last.isHome, opp), lineText: clean(mp.last.text) || lineOf(mp.last.line), resultText: r.text || null, won: r.won === true, timeText: null, tvText: null, sortMs: Infinity });
  }
  if (mp.next && mp.next.game) {
    const row = gameRow(mp.next.game, ref);
    if (row.start && row.start.ymd === ymd) {
      const isHome = mp.next.isHome != null ? mp.next.isHome : row.home && team && row.home.id === team.id;
      return Object.assign(base, { state: 'upcoming', game: row, gameHref: row.href, statusText: row.statusText, opponentText: vsText(isHome, isHome ? row.away : row.home), lineText: null, resultText: null, timeText: row.timeText, tvText: row.tvText || mp.next.channel || null, sortMs: row.sortMs });
    }
  }
  /* not playing on this day: the last game, dated, so a line from another night is never read as this one's (M12) */
  const lastYmd = mp.last && mp.last.when ? (mp.last.when.ymd && !mp.last.when.iso ? mp.last.when.ymd : (whenOf(mp.last.when, ref) || {}).ymd) : null;
  /* an earlier day: a last game played after it is not that day's news (minor 1) */
  if (ymd < ref && lastYmd && lastYmd > ymd) {
    const dd = dayOf(ymd, ref);
    return Object.assign(base, { state: 'idle', game: null, gameHref: null, statusText: 'No game', opponentText: null, lineText: null, lastText: 'No game ' + (dd.relative ? dd.relative.toLowerCase() : dd.short), resultText: null, timeText: null, tvText: null, sortMs: 0 });
  }
  if (mp.last && (mp.last.text || mp.last.line)) {
    const r = mp.last.result || {}; const opp = teamOf(mp.last.opponent, mp.league); const d = mp.last.when ? (mp.last.when.ymd && !mp.last.when.iso ? dayOf(mp.last.when.ymd, ref) : whenOf(mp.last.when, ref)) : null;
    const dateText = d ? (d.relative || d.weekday + ' ' + d.short) : null;   // the day row's own form, "Thu Dec 3" (minor 2)
    const line = clean(mp.last.text) || lineOf(mp.last.line);
    return Object.assign(base, { state: 'last', game: null, gameHref: mp.last.gameId ? href.game(mp.league, mp.last.gameId) : null, statusText: 'Last game', dateText, opponentText: vsText(mp.last.isHome, opp), lineText: line,
      lastText: [dateText, line].filter(Boolean).join(': '), resultText: r.text || null, won: r.won === true, timeText: null, tvText: null, sortMs: d && d.ymd ? -Date.parse(d.ymd + 'T12:00:00Z') : 0 });
  }
  return Object.assign(base, { state: 'idle', game: null, gameHref: null, statusText: 'No games yet', opponentText: null, lineText: null, lastText: 'No games yet', resultText: null, timeText: null, tvText: null, sortMs: 0 });
}
const PLAYER_STAGE = { live: 0, upcoming: 1, final: 2, last: 3, idle: 4 };

function todayModel(t, opts) {
  opts = opts || {};
  const sel = opts.league || (t && t.league && t.league !== 'all' ? t.league : 'all');
  const ref = basketballDay(opts.now);
  const ymd = (t && t.date) || ref;
  const d = dayOf(ymd, ref);
  const missing = {
    news: 'League news and the breaking wire are not modelled in RV (parity L).',
    stories: 'The story row comes from RV.stories(), a separate answer.',
    recapCount: 'Finals carry hasHighlights; the clip count comes from RV.gameReel(league, id).clips.length.',
    aroundTheLeague: 'Streaks for "around the league" come from RV.standings(), a separate answer.',
  };
  const out = {
    date: { ymd, day: d.day, long: d.long, short: d.short, weekday: d.weekday, isToday: ymd === ref },
    dateSwitch: dateSwitch(ymd, opts.now),
    pills: [], liveStrip: [], followedPlayers: [], followedPlayersElsewhere: 0, groups: [], myTeams: [], injuries: null,
    topScorers: [], topRecruits: [], counts: { games: 0, live: 0, final: 0, upcoming: 0 },
    empty: true, error: (t && t.error) || null, updatedText: t && t.updatedAt ? t.updatedAt.text : null, missing,
  };
  if (!t) return out;

  /* pills: All, NBA, WNBA, Men's college, Women's college, Unrivaled (fotmob-brief.md). RV files Unrivaled under the WNBA
     pill; here it is its own pill, counted from its own league block. RV leaves that block out of an answer asked for one
     other league, and then the split cannot be made: Unrivaled's count is null and WNBA's still includes it (wnbaIncludesUnrivaled). */
  const unrL = (t.leagues || []).find((l) => l.league === 'unrivaled');
  const unrKnown = !!unrL || !t.league || t.league === 'all' || t.league === 'wnba' || t.league === 'unrivaled';
  const unrN = unrL ? (unrL.games || []).length : 0; const unrLive = unrL ? (unrL.games || []).filter((g) => g.status === 'live').length : 0;
  const pill = (key, n, live, failed, known) => { known = known && !failed; return {
    key, label: LEAGUE_LABEL[key], count: known ? n : null, countText: known ? String(n) : null, live: known ? live : null, liveText: known && live ? live + ' live' : null,
    hasGames: known && n > 0, hasLive: known && live > 0, dimmed: known ? n === 0 : false, failed: !!failed,   /* M3: a feed that failed has no count and is never dimmed as "no games" */ selected: key === sel, href: key === 'all' ? '#today' : '#today/' + key,
  }; };
  const byKey = {}; (t.pills || []).forEach((p) => { byKey[p.key] = p; });
  out.pills = ['all', ...LEAGUE_ORDER].map((key) => {
    if (key === 'unrivaled') return pill(key, unrN, unrLive, unrL && unrL.failed, unrKnown);
    const p = byKey[key]; if (!p) return pill(key, 0, 0, false, key !== 'all');
    const minus = key === 'wnba' && unrKnown; const n = (p.gameCount || 0) - (minus ? unrN : 0), live = (p.liveCount || 0) - (minus ? unrLive : 0);
    return Object.assign(pill(key, n, live, p.failed, true), key === 'wnba' ? { wnbaIncludesUnrivaled: !unrKnown } : {});
  });

  /* games: following first, then each league */
  const include = (lk) => sel === 'all' || lk === sel;
  const following = []; const leagues = [];
  const lgs = (t.leagues || []).slice().sort((a, b) => leagueRank(a.league) - leagueRank(b.league));
  /* conferences of followed teams (from their games on any league card and from My teams) lead a college card's sections */
  const folConf = new Set();
  lgs.forEach((L) => (L.games || []).forEach((g) => [g.home, g.away].forEach((x) => { if (x && x.followed && x.conferenceId) folConf.add(String(x.conferenceId)); })));
  (t.myTeams || []).forEach((m) => { const c = m.team && (m.team.conferenceId || (m.next && [m.next.home, m.next.away].map((x) => x && x.id === m.team.id && x.conferenceId).find(Boolean))); if (c) folConf.add(String(c)); });
  for (const L of lgs) {
    if (!include(L.league)) continue;
    const rows = (L.games || []).map((g) => gameRow(g, ref)).filter(Boolean);
    rows.forEach((r) => { out.counts.games++; if (r.isLive) out.counts.live++; else if (r.isFinal) out.counts.final++; else if (r.isPre) out.counts.upcoming++; });
    const mine = rows.filter((r) => r.followed || (r.home && r.home.followed) || (r.away && r.away.followed));
    following.push(...mine);
    const rest = rows.filter((r) => !mine.includes(r)).sort(byStage);
    /* M3: a league whose scoreboard did not answer says so; it never reads as a day with no games */
    const note = L.failed && !rows.length ? `Could not load ${LEAGUE_LABEL[L.league] || L.label} games` : L.inSeason === false || !rows.length ? clean(L.note) : null;
    leagues.push(Object.assign(group(L.league, L.label, L.gender, rest, note, L.failed && !rows.length, { followed: folConf }), { inFollowing: mine.length }));
  }
  if (following.length) out.groups.push(group('following', 'Following', null, following.sort(byStage), null, false));
  out.liveStrip = out.groups.concat(leagues).flatMap((g) => g.games).filter((r) => r.isLive).sort(byStage);
  /* a failed feed keeps its card (M3); a league whose games all sit in Following keeps its card too, saying so, so the
     pill's count always matches what is on screen (minor 4) */
  leagues.forEach((g) => { if (!g.count && g.inFollowing) g.note = `${plural(g.inFollowing, 'game')} in Following above`; });
  out.groups.push(...leagues.filter((g) => g.count || g.failed || g.inFollowing || (sel !== 'all' && g.note)));

  /* followed players: who plays on this day */
  const pr = []; let elsewhere = 0;
  for (const mp of t.myPlayers || []) { const r = playerRow(mp, ymd, ref); pr.push(r); if (r.state === 'last' || r.state === 'idle') elsewhere++; }
  out.followedPlayers = pr.sort((a, b) => (PLAYER_STAGE[a.state] - PLAYER_STAGE[b.state]) || (a.sortMs - b.sortMs) || String(a.player && a.player.name).localeCompare(String(b.player && b.player.name)));
  out.followedPlayersElsewhere = elsewhere;

  /* my teams strip. Today: the live game, else the next, else the last result. Another day (minor 1): that day's game
     from the day's own scoreboard, so a past day shows its result and never today's live score; with no game that day,
     the next game after it (a later day) or the last result before it (an earlier day), when RV's answer can tell, else
     "No game" on that day. */
  const other = ymd !== ref;
  const dayGames = other ? (t.leagues || []).flatMap((L) => L.games || []) : [];
  const ymdOfRow = (r) => (r && r.start && r.start.ymd) || null;
  out.myTeams = (t.myTeams || []).map((m) => {
    let game = m.live ? gameRow(m.live, ref) : m.next ? gameRow(m.next, ref) : null;
    let last = m.last && m.last.game ? m.last : null; let none = false;
    if (other) {
      const tid = m.team && String(m.team.id); const tl = m.team && m.team.league;
      const g = dayGames.find((x) => (!tl || !x.league || x.league === tl) && ((x.home && String(x.home.id) === tid) || (x.away && String(x.away.id) === tid)));
      const nx = m.next ? gameRow(m.next, ref) : null; const lr = last ? gameRow(last.game, ref) : null;
      if (g) { game = gameRow(g, ref); last = null; }
      else if (ymd > ref && nx && ymdOfRow(nx) && ymdOfRow(nx) > ymd) { game = nx; last = null; }
      else if (ymd < ref && lr && ymdOfRow(lr) && ymdOfRow(lr) < ymd) { game = null; }
      else { game = null; last = null; none = true; }
    }
    return {
      noGame: none, noGameText: none ? 'No game' : null, dayText: d.relative || d.weekday + ' ' + d.short,
      team: teamOf(m.team), record: recordText(m.record), state: other ? (game ? (game.isLive ? 'live' : game.isFinal ? 'final' : 'upcoming') : last ? 'last' : 'idle') : m.state || (m.live ? 'live' : m.next ? 'upcoming' : 'idle'),
      stateText: game && game.isLive ? game.statusText : game ? (game.start && game.start.relative === 'Today' ? game.timeText : game.dayText) : null,
      game, lastText: last ? [last.text, last.opponent ? vsText(last.game && last.game.home && m.team && last.game.home.id === m.team.id, teamOf(last.opponent)) : null].filter(Boolean).join(' ') : null,
      lastHref: last ? href.game(last.game.league, last.game.id) : null, sortMs: game ? (game.isLive ? -Infinity : game.sortMs) : Infinity, isFinal: !!(game && game.isFinal),
    };
  }).sort((a, b) => a.sortMs - b.sortMs);

  /* who is out on followed teams or followed players (needs RV.injuries()) */
  if (opts.injuries && Array.isArray(opts.injuries.rows)) {
    out.injuries = opts.injuries.rows.filter((r) => (r.player && r.player.followed) || (r.team && r.team.followed))
      .map((r) => ({ player: playerOf(r.player, r.league), team: teamOf(r.team, r.league), statusText: injuryWord(r.statusWord || r.status), severity: injurySeverity(r.status), detail: clean(r.detail), returnText: r.returnDate ? 'out until ' + dateOnly(r.returnDate, ref) : null }))
      .sort((a, b) => b.severity - a.severity || String(a.player && a.player.name).localeCompare(String(b.player && b.player.name)));
  } else missing.injuries = 'Who is out on your teams comes from RV.injuries(); pass it as opts.injuries.';

  out.topScorers = (t.topScorers || []).map((s) => ({
    league: s.league, label: s.label, season: s.season,
    rows: (s.rows || []).slice().sort((a, b) => a.rank - b.rank).map((r) => ({ rank: r.rank, rankText: String(r.rank), player: playerOf(r.player, s.league), team: teamOf(r.team, s.league), valueText: r.text, unitText: 'PPG' })),
  }));
  out.topRecruits = (t.topRecruits || []).map((g) => ({
    gender: g.gender, label: g.genderLabel, cls: g.cls, title: g.genderLabel + ' ' + g.cls,
    rows: (g.rows || []).slice().sort((a, b) => a.rank - b.rank).map((r) => ({ rank: r.rank, rankText: String(r.rank), name: r.name, photo: r.photo || null, position: r.position || null, school: r.school || null, statusText: r.committed && r.committedTo ? r.committedTo.name : r.status || null, href: r.slug ? href.recruit(g.gender, g.cls, r.slug) : null })),
  }));
  out.empty = !out.counts.games && !out.followedPlayers.length;
  return out;
}
function group(key, label, gender, games, note, failed, conf) {
  const live = games.filter((g) => g.isLive).length;
  return { key, label, gender: gender || null, count: games.length, countText: plural(games.length, 'game'), liveCount: live, liveText: live ? live + ' live' : null, note: note || null, failed: !!failed, games,
    sections: conf && /^ncaa/.test(key) && games.length >= BUSY ? sectionsOf(games, conf) : null };
}

/* ESPN's Division I conference ids (the scoreboard's groups list), as FotMob would print a competition */
export const CONFERENCES = { 1: 'America East', 2: 'ACC', 3: 'Atlantic 10', 4: 'Big East', 5: 'Big Sky', 6: 'Big South', 7: 'Big Ten', 8: 'Big 12', 9: 'Big West', 10: 'Coastal Athletic',
  11: 'Conference USA', 12: 'Ivy League', 13: 'MAAC', 14: 'MAC', 16: 'MEAC', 18: 'Missouri Valley', 19: 'Northeast', 20: 'Ohio Valley', 21: 'Pac-12', 22: 'Patriot League', 23: 'SEC',
  24: 'SoCon', 25: 'Southland', 26: 'SWAC', 27: 'Sun Belt', 29: 'West Coast', 30: 'United Athletic', 44: 'Mountain West', 45: 'Horizon League', 46: 'ASUN', 49: 'Summit League', 62: 'American' };
const MAJOR = ['23', '7', '8', '2', '4'];
export const BUSY = 10; export const BUSY_SHUT = 24;
function sectionsOf(games, conf) {
  const top = games.filter((g) => (g.home && g.home.rank) || (g.away && g.away.rank));
  const by = new Map();
  games.filter((g) => !top.includes(g)).forEach((g) => {
    const id = (g.home && CONFERENCES[g.home.conferenceId] && g.home.conferenceId) || (g.away && CONFERENCES[g.away.conferenceId] && g.away.conferenceId) || null;
    const k = id ? 'conf:' + id : 'other'; if (!by.has(k)) by.set(k, []); by.get(k).push(g);
  });
  const fol = conf.followed || new Set();
  const rank = (k) => { const id = k.slice(5); return k === 'other' ? 3 : fol.has(id) ? 0 : MAJOR.includes(id) ? 1 + MAJOR.indexOf(id) / 10 : 2; };
  const keys = [...by.keys()].sort((a, b) => rank(a) - rank(b) || String(CONFERENCES[a.slice(5)] || '').localeCompare(String(CONFERENCES[b.slice(5)] || '')));
  const busy = games.length > BUSY_SHUT;
  const sec = (key, label, list, open) => { const live = list.filter((g) => g.isLive).length; return { key, label, count: list.length, countText: plural(list.length, 'game'), liveCount: live, games: list.sort(byStage), open }; };
  const out = top.length ? [sec('top25', 'Top 25', top, true)] : [];
  keys.forEach((k) => { const id = k.slice(5); out.push(sec(k, k === 'other' ? 'Other games' : CONFERENCES[id], by.get(k), !busy || rank(k) < 2 || by.get(k).some((g) => g.isLive))); });
  return out;
}

export const today = memo(todayModel);
export { whenOf };
