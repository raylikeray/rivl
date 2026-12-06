/* Following tab model (round 5, stream H: Sofascore's Favorites). The page is four swipeable tabs, Games, Teams, Players,
   Leagues, under one league pill row (All, NBA, WNBA, NCAAM, NCAAW; Unrivaled counts under WNBA) that filters the tab
   in view. Stories and injuries moved to News (For you, screens/news.js).

   following(input, opts) ->
     {empty, league, pills: [{key, label}],
      games:   {days: [{key (ymd), title ("Today · Sun, Dec 6", "Tue · Dec 8"), today, past,
                        leagues: [{league, label, games: [row]}]}],
                anchor (the ymd the list opens at: today, else the first day after it, else the last day), loading}
               every game of the followed teams' seasons (RV.team schedule), each game once, oldest first
      teams:   {items: [{key, kind ('team' | 'club'), league, id, team, sub ("NBA · 17-5"), href}] in follow order,
                popular: [{key, league, id, team, sub, href}], rule}  (not followed yet)
      players: {items: [{key, league, id, player, sub, href, snap}], popular: [{..., snap}], rule}
      leagues: {items: [{key, league, label, name, sub, href, followed}] followed, all: [the same, every league]}
      missing}
   input: {follows: RV.follows.all(), leagues: followedLeagues() (core/follows.js), today: RV.today() (names, optional),
           schedules: {'nba:13': RV.team answer, ...}, clubs: RV.unrivaled().clubs or null,
           standings: {nba: RV.standings answer, ...}, leaders: {nba: RV.leaders answer, ...},
           known: {'nba:20': team} teams the screen has shown before (a Popular team just followed is named at once)}
   opts:  {now (ms, for tests), league ('all' or a pill key)}
   Popular teams (the rule): NBA and WNBA, the best records in the standings (win share, then wins); NCAAM and NCAAW, the
   AP Top 25 in rank order. Popular players: the league's points leaders (RV.leaders, the Stats default). Under All, the
   first three of each league in league order; under a league pill, the first ten. Followed ones are left out.
   Pure: same input, same output. */
import { basketballDay, gameRow, teamOf, playerOf, recordText, dayOf, href, LEAGUE_LABEL, PILL_LABEL, PILL_ORDER, LEAGUE_ORDER, leagueRank, underPill } from './util.js';

const key = (lk, id) => lk + ':' + id;
const ALL_N = 3, ONE_N = 10;

/* "Today · Sun, Dec 6", "Tomorrow · Mon, Dec 7", "Tue · Dec 8" */
export function dayTitle(ymd, ref) {
  const d = dayOf(ymd, ref); if (!d) return 'Date to be set';
  return d.relative ? d.relative + ' · ' + d.weekday + ', ' + d.short : d.weekday + ' · ' + d.short;
}

/* the followed team as a full team, from any answer that names it */
function teamFrom(lk, id, input) {
  const t = input.today && (input.today.myTeams || []).find((m) => m && m.team && m.team.league === lk && String(m.team.id) === String(id));
  if (t) return teamOf(t.team, lk);
  const a = input.schedules && input.schedules[key(lk, id)];
  if (input.known && input.known[key(lk, id)]) return input.known[key(lk, id)];
  if (a && Array.isArray(a.schedule)) {
    for (const s of a.schedule) { const g = s && s.game; if (!g) continue; const side = [g.home, g.away].find((x) => x && String(x.id) === String(id)); if (side) return teamOf(side, lk); }
  }
  return null;
}

function gamesOf(input, ref, inL) {
  const seen = new Set(); const rows = [];
  const f = input.follows || {};
  let asked = 0, have = 0;
  (f.teams || []).forEach((t) => {
    if (!inL(t.league)) return;
    asked++;
    const a = input.schedules && input.schedules[key(t.league, t.id)];
    if (!a) return; have++;
    (a.schedule || []).forEach((s) => { const g = s && s.game; if (!g || seen.has(g.id)) return; const r = gameRow(g, ref); if (!r || !r.start || !r.start.ymd) return; seen.add(g.id); rows.push(r); });
  });
  rows.sort((a, b) => (a.start.ymd < b.start.ymd ? -1 : a.start.ymd > b.start.ymd ? 1 : 0) || leagueRank(a.league) - leagueRank(b.league) || a.sortMs - b.sortMs);
  const days = [];
  rows.forEach((r) => {
    let d = days[days.length - 1];
    if (!d || d.key !== r.start.ymd) { d = { key: r.start.ymd, title: dayTitle(r.start.ymd, ref), today: r.start.ymd === ref, past: r.start.ymd < ref, leagues: [] }; days.push(d); }
    let L = d.leagues.find((x) => x.league === r.league);
    if (!L) { L = { league: r.league, label: LEAGUE_LABEL[r.league] || r.league, games: [] }; d.leagues.push(L); d.leagues.sort((a, b) => leagueRank(a.league) - leagueRank(b.league)); }
    L.games.push(r);
  });
  days.forEach((d) => d.leagues.forEach((L) => L.games.sort((a, b) => a.sortMs - b.sortMs || String(a.id).localeCompare(String(b.id)))));
  const next = days.find((d) => d.key >= ref);
  return { days, anchor: next ? next.key : days.length ? days[days.length - 1].key : null, loading: asked > 0 && have < asked };
}

function popularTeams(input, league, followed) {
  const per = league === 'all' ? ALL_N : ONE_N; const out = [];
  PILL_ORDER.filter((lk) => league === 'all' || lk === league).forEach((lk) => {
    const s = input.standings && input.standings[lk]; if (!s) return;
    let list = [];
    if (/^ncaa/.test(lk)) list = ((s.rankings && s.rankings.rows) || []).slice().sort((a, b) => a.rank - b.rank).map((r) => ({ team: r.team, rec: r.record, rank: r.rank }));
    else {
      (s.groups || []).forEach((g) => (g.rows || []).forEach((r) => list.push({ team: r.team, rec: r.wins != null && r.losses != null ? r.wins + '-' + r.losses : null, pct: +r.pct || 0, wins: +r.wins || 0 })));
      list.sort((a, b) => b.pct - a.pct || b.wins - a.wins);
    }
    list.filter((x) => x.team && x.team.id && !followed.has(key(lk, x.team.id))).slice(0, per).forEach((x) => {
      const team = teamOf(x.team, lk);
      out.push({ key: key(lk, team.id), league: lk, id: String(team.id), team, href: team.href, sub: [x.rank ? 'No. ' + x.rank : null, PILL_LABEL[lk], recordText(x.rec)].filter(Boolean).join(' · ') });
    });
  });
  return out;
}

function popularPlayers(input, league, followed) {
  const per = league === 'all' ? ALL_N : ONE_N; const out = [];
  PILL_ORDER.filter((lk) => league === 'all' || lk === league).forEach((lk) => {
    const l = input.leaders && input.leaders[lk]; if (!l) return;
    (l.rows || []).filter((r) => r.player && r.player.id && !followed.has(key(lk, r.player.id))).slice(0, per).forEach((r) => {
      const player = playerOf(r.player, lk); const team = teamOf(r.team, lk);
      out.push({ key: key(lk, player.id), league: lk, id: String(player.id), player, team, href: player.href,
        sub: [team ? team.short || team.name : null, r.text && l.stat ? r.text + ' ' + l.stat.label : null].filter(Boolean).join(' · '),
        snap: { lk, id: String(player.id), name: player.name, short: player.short || player.name, team: team ? team.short || team.abbr || '' : '', teamId: team && team.id != null ? String(team.id) : '', img: player.photo || '', color: (team && team.color) || '' } });
    });
  });
  return out;
}

function followingModel(input, opts) {
  input = input || {}; opts = opts || {};
  const ref = basketballDay(opts.now);
  const f = input.follows || { teams: [], players: [], clubs: [] };
  const lfol = (input.leagues || []).filter((lk) => LEAGUE_ORDER.includes(lk));
  const league = opts.league && PILL_ORDER.includes(opts.league) ? opts.league : 'all';
  const inL = (lk) => underPill(lk, league);
  const missing = {
    schedules: 'Games lists the seasons of followed teams (RV.team schedule); Unrivaled clubs have no schedule feed here.',
  };

  /* teams, in follow order, then the clubs */
  const tFollowed = new Set();
  const teams = (f.teams || []).map((x) => {
    tFollowed.add(key(x.league, x.id));
    const team = teamFrom(x.league, x.id, input) || { id: String(x.id), league: x.league, name: (LEAGUE_LABEL[x.league] || 'Team') + ' team', short: null, abbr: null, logo: null, color: null, href: href.team(x.league, x.id) };
    const m = input.today && (input.today.myTeams || []).find((y) => y && y.team && y.team.league === x.league && String(y.team.id) === String(x.id));
    return { key: key(x.league, x.id), kind: 'team', league: x.league, id: String(x.id), team, href: team.href || href.team(x.league, x.id), sub: [PILL_LABEL[x.league], m ? recordText(m.record) : null].filter(Boolean).join(' · ') };
  });
  const clubIdx = {}; (input.clubs || []).forEach((c) => { if (c && c.team) clubIdx[c.team.name] = c; });
  (f.clubs || []).forEach((name) => {
    const c = clubIdx[name]; const team = c ? teamOf(c.team, 'unrivaled') : { id: null, league: 'unrivaled', name, short: name, abbr: null, logo: null, color: null, href: href.unrivaled() };
    teams.push({ key: 'club:' + name, kind: 'club', league: 'unrivaled', id: name, team, href: href.unrivaled(), sub: ['Unrivaled', c ? recordText(c.record) : null].filter(Boolean).join(' · ') });
  });

  /* players, in follow order */
  const pFollowed = new Set();
  const players = (f.players || []).map((p) => {
    const lk = p.league || p.lk; pFollowed.add(key(lk, p.id));
    const mp = input.today && (input.today.myPlayers || []).find((y) => y && y.player && y.league === lk && String(y.player.id) === String(p.id));
    const player = mp ? playerOf(mp.player, lk) : { id: String(p.id), league: lk, name: p.name || 'Player', short: p.short || p.name || 'Player', photo: p.photo || p.img || null, initials: null, href: href.player(lk, p.id) };
    const team = mp ? teamOf(mp.team, lk) : null;
    return { key: key(lk, p.id), league: lk, id: String(p.id), player, team, href: player.href || href.player(lk, p.id),
      sub: [team ? team.short || team.name : p.teamAbbr || p.team || null, PILL_LABEL[lk]].filter(Boolean).join(' · ') };
  });

  const lg = (lk) => ({ key: lk, league: lk, label: PILL_LABEL[lk], name: LEAGUE_LABEL[lk], sub: PILL_LABEL[lk] === LEAGUE_LABEL[lk] ? null : PILL_LABEL[lk],
    href: lk === 'unrivaled' ? href.unrivaled() : href.stats(lk), followed: lfol.includes(lk) });
  const leagues = { items: lfol.filter(inL).map(lg), all: LEAGUE_ORDER.filter(inL).map(lg) };

  return {
    empty: !teams.length && !players.length && !lfol.length,
    league, pills: ['all', ...PILL_ORDER].map((k) => ({ key: k, label: PILL_LABEL[k] })),
    games: gamesOf(input, ref, inL),
    teams: { items: teams.filter((x) => inL(x.league)), popular: popularTeams(input, league, tFollowed), rule: 'NBA and WNBA: best records; NCAAM and NCAAW: AP Top 25' },
    players: { items: players.filter((x) => inL(x.league)), popular: popularPlayers(input, league, pFollowed), rule: 'Points leaders' },
    leagues, missing,
  };
}

export const following = followingModel;

/** moved(keys, key, by): the list with one key moved up (by -1) or down (by +1); the same list when it cannot move. */
export function moved(keys, k, by) {
  const i = keys.indexOf(k); const j = i + by;
  if (i < 0 || j < 0 || j >= keys.length) return keys.slice();
  const out = keys.slice(); out.splice(i, 1); out.splice(j, 0, k); return out;
}
