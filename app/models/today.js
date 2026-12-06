/* Today screen model.

   today(answer, opts) takes RV.today({date, league}) and returns everything the Today screen draws:

   {
     date: {ymd, day ("Today"), long ("Saturday, December 5"), short ("Dec 5"), isToday},
     dateSwitch: {selected, items:[{key: yesterday|today|tomorrow, ymd, label, sub, selected}], picker:{value, min, max}},
     pills: [{key, label, count, countText, live, liveText, hasGames, hasLive, dimmed, failed, selected}]   (All first, then league order)
     liveStrip: [row] every live game of the selected pill (by start)
     followedPlayers: [{player, team, league, state (live|final|upcoming), href, statusText, opponentText, lineText,
                        resultText, timeText, tvText, gameHref}]                    (live, then upcoming by tip, then final)
     followedPlayersElsewhere: count of followed players not playing on this day
     groups: [{key ('following' or a league key), label, gender, count, countText, liveCount, liveText, note, games:[row]}]
               'following' first (games with a followed team), then leagues in RV order; inside: live, upcoming by
               start (time TBD last), finals, then postponed and cancelled. A followed game is not repeated in its league.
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
  if (mp.state === 'live' && mp.live && mp.live.game) {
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
  return null;
}
const PLAYER_STAGE = { live: 0, upcoming: 1, final: 2 };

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
  const pill = (key, n, live, failed, known) => ({
    key, label: LEAGUE_LABEL[key], count: known ? n : null, countText: known ? String(n) : null, live: known ? live : null, liveText: known && live ? live + ' live' : null,
    hasGames: known && n > 0, hasLive: known && live > 0, dimmed: known ? n === 0 : false, failed: !!failed, selected: key === sel, href: key === 'all' ? '#today' : '#today/' + key,
  });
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
  for (const L of lgs) {
    if (!include(L.league)) continue;
    const rows = (L.games || []).map((g) => gameRow(g, ref)).filter(Boolean);
    rows.forEach((r) => { out.counts.games++; if (r.isLive) out.counts.live++; else if (r.isFinal) out.counts.final++; else if (r.isPre) out.counts.upcoming++; });
    const mine = rows.filter((r) => r.followed || (r.home && r.home.followed) || (r.away && r.away.followed));
    following.push(...mine);
    const rest = rows.filter((r) => !mine.includes(r)).sort(byStage);
    leagues.push(group(L.league, L.label, L.gender, rest, L.inSeason === false || !rows.length ? clean(L.note) : null, L.failed));
  }
  if (following.length) out.groups.push(group('following', 'Following', null, following.sort(byStage), null, false));
  out.liveStrip = out.groups.concat(leagues).flatMap((g) => g.games).filter((r) => r.isLive).sort(byStage);
  out.groups.push(...leagues.filter((g) => g.count || (sel !== 'all' && (g.note || g.failed))));

  /* followed players: who plays on this day */
  const pr = []; let elsewhere = 0;
  for (const mp of t.myPlayers || []) { const r = playerRow(mp, ymd, ref); if (r) pr.push(r); else elsewhere++; }
  out.followedPlayers = pr.sort((a, b) => (PLAYER_STAGE[a.state] - PLAYER_STAGE[b.state]) || (a.sortMs - b.sortMs) || String(a.player && a.player.name).localeCompare(String(b.player && b.player.name)));
  out.followedPlayersElsewhere = elsewhere;

  /* my teams strip */
  out.myTeams = (t.myTeams || []).map((m) => {
    const game = m.live ? gameRow(m.live, ref) : m.next ? gameRow(m.next, ref) : null;
    const last = m.last && m.last.game ? m.last : null;
    return {
      team: teamOf(m.team), record: recordText(m.record), state: m.state || (m.live ? 'live' : m.next ? 'upcoming' : 'idle'),
      stateText: m.live ? game.statusText : game ? (game.start && game.start.relative === 'Today' ? game.timeText : game.dayText) : null,
      game, lastText: last ? [last.text, last.opponent ? vsText(last.game && last.game.home && m.team && last.game.home.id === m.team.id, teamOf(last.opponent)) : null].filter(Boolean).join(' ') : null,
      lastHref: last ? href.game(last.game.league, last.game.id) : null, sortMs: game ? (game.isLive ? -Infinity : game.sortMs) : Infinity,
    };
  }).sort((a, b) => a.sortMs - b.sortMs);

  /* who is out on followed teams or followed players (needs RV.injuries()) */
  if (opts.injuries && Array.isArray(opts.injuries.rows)) {
    out.injuries = opts.injuries.rows.filter((r) => (r.player && r.player.followed) || (r.team && r.team.followed))
      .map((r) => ({ player: playerOf(r.player, r.league), team: teamOf(r.team, r.league), statusText: injuryWord(r.statusWord || r.status), severity: injurySeverity(r.status), detail: clean(r.detail), returnText: r.returnDate ? 'Back ' + dateOnly(r.returnDate, ref) : null }))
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
function group(key, label, gender, games, note, failed) {
  const live = games.filter((g) => g.isLive).length;
  return { key, label, gender: gender || null, count: games.length, countText: plural(games.length, 'game'), liveCount: live, liveText: live ? live + ' live' : null, note: note || null, failed: !!failed, games };
}

export const today = memo(todayModel);
export { whenOf };
