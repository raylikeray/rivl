/* Settings screen model (behind the small icon at the top of Games).

   settings(state, opts) -> {sections:[section], followCount, followText, missing}
   state: {theme ('system' | 'light' | 'dark', hw:v5:theme), prefs (core/prefs.js all()), follows ({teams:{lk:[ids]} as
           core/follows.js teams(), players: follows.players() snapshots, clubs: [club names]}), alerts (null, or the old
           app's V.alerts state: {available, on, prefs:{pre, close, final, inj, news}, why})}
   opts:  {teams: [RV team objects] to name and badge followed teams (any answers: standings rows, today rows), clubs:
           RV.unrivaled() clubs, for the Unrivaled crests}
   section keys, in order: look (Appearance), league (Default league), following, alerts, video (Clip quality),
   scores (Hide scores), about. Each: {key, label, ...}. Choices are {key, label, selected}; switches are {key, label,
   body, on}. Every follow row carries `remove`: {kind ('team' | 'player' | 'club'), league, id} for core/follows.js.

   Round 4 (mockup section 13): the page is five groups of rows, and `groups` holds what each row prints:
     groups: {appearance: {theme: {value, label ("Follows your phone" | "Light" | "Dark"), choices}},
              games: {hideScores, league: {value, label ("All leagues"), choices}, clips: {value, label, choices},
                      timeZone: {id, label ("Central Time")}},
              notifications: {available, on, switches, note},
              following: {teams, players, teamsText, playersText},
              about: {sources (the data sources text)}}
   opts.timeZone: the zone the app prints times in (models/util.js zone()); opts.now for the zone's name on that day. */
import { LEAGUE_ORDER, PILL_ORDER, pillOf, LEAGUE_LABEL, leagueRank, teamOf, plural, href } from './util.js';

const SEG = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
const THEME_SUB = { system: 'Follows your phone', light: 'Light', dark: 'Dark' };
/** "Central Time" for America/Chicago: the zone's everyday name, else the zone id with spaces */
export function zoneLabel(tz, nowMs) {
  if (!tz) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longGeneric' }).formatToParts(new Date(nowMs == null ? Date.now() : nowMs));
    const n = (parts.find((p) => p.type === 'timeZoneName') || {}).value;
    if (n && !/^GMT/.test(n)) return n;
  } catch (e) { /* an old browser: the id below */ }
  return String(tz).split('/').pop().replace(/_/g, ' ');
}

const THEMES = [['system', 'Match my phone'], ['light', 'Light'], ['dark', 'Dark']];
const CLIPS = [['auto', 'Automatic', 'Sharp on Wi-Fi, lighter on cellular'], ['sharp', 'Always sharp', 'The full 1080 by 1920 file'], ['data', 'Save data', 'The lighter 406 by 720 stream']];
const ALERTS = [['pre', 'Tip-off', '20 minutes before your teams play'], ['close', 'Close games', 'Within 5 in the last 3 minutes'], ['final', 'Finals', 'The score when it ends'], ['inj', 'Injuries', 'Status changes for your players, and anyone newly out on your teams'], ['news', 'Breaking news', 'News posts about your teams and players, as they land']];

export function settings(state, opts) {
  state = state || {}; opts = opts || {}; const missing = {};
  const prefs = state.prefs || {}; const theme = state.theme || prefs.theme || 'system';
  const idx = {}; (opts.teams || []).forEach((t) => { if (t && t.id && t.league) idx[t.league + ':' + t.id] = t; });
  const F = Object.assign({}, state.follows || {});
  /* RV.follows.all() lists teams as [{league, id}]; core/follows.js teams() keys them by league. Both are taken. */
  if (Array.isArray(F.teams)) { const m = {}; F.teams.forEach((t) => { (m[t.league] = m[t.league] || []).push(String(t.id)); }); F.teams = m; }
  const teams = []; Object.keys(F.teams || {}).sort((a, b) => leagueRank(a) - leagueRank(b)).forEach((lk) => (F.teams[lk] || []).forEach((id) => {
    const t = idx[lk + ':' + id] ? teamOf(idx[lk + ':' + id], lk) : null;
    teams.push({ league: lk, leagueLabel: LEAGUE_LABEL[lk] || null, id: String(id), name: t ? t.name : null, logo: t ? t.logo : null, color: t ? t.color : null, href: href.team(lk, id), remove: { kind: 'team', league: lk, id: String(id) } });
  }));
  if (teams.some((t) => !t.name)) missing.teamNames = 'Follows store team ids only; pass RV team objects as opts.teams to name them (a row without one shows its league).';
  /* a player's team in one style, the team's short name ("Thunder", "Mavericks", "Duke"), whatever the follow stored
     (an abbreviation, "OKC", "DUKE", or a name): minor 10 */
  const byAbbr = {}; (opts.teams || []).forEach((t) => { if (t && t.abbr && t.league) byAbbr[t.league + ':' + String(t.abbr).toUpperCase()] = t; });
  const teamText = (p, lk) => {
    const t = (p.teamId && idx[lk + ':' + p.teamId]) || byAbbr[lk + ':' + String(p.team || p.teamAbbr || '').toUpperCase()] || null;
    if (t) { const m = teamOf(t, lk); return m.short || m.name; }
    const raw = p.teamName || p.team || p.teamAbbr || null;
    return raw && raw === raw.toUpperCase() && raw.length > 3 ? raw.charAt(0) + raw.slice(1).toLowerCase() : raw;
  };
  const players = (F.players || []).map((p) => { const lk = p.lk || p.league; return { league: lk, leagueLabel: LEAGUE_LABEL[lk] || null, id: String(p.id), name: p.name || null, teamText: teamText(p, lk), photo: p.img || p.photo || null, color: p.color || null, href: href.player(lk, p.id), remove: { kind: 'player', league: lk, id: String(p.id) } }; })
    .sort((a, b) => leagueRank(a.league) - leagueRank(b.league));
  const clubIdx = {}; (opts.clubs || []).forEach((c) => { if (c && c.team) clubIdx[c.team.name] = c.team; });
  const clubs = (F.clubs || []).map((name) => { const t = clubIdx[name]; return { league: 'unrivaled', leagueLabel: 'Unrivaled', id: t ? t.id : null, name, logo: t ? t.logo : null, color: t ? t.color : null, href: t ? href.team('unrivaled', t.id) : null, remove: { kind: 'club', league: 'unrivaled', id: name } }; });
  const groups = [...LEAGUE_ORDER].map((lk) => ({ league: lk, label: LEAGUE_LABEL[lk], teams: lk === 'unrivaled' ? clubs : teams.filter((t) => t.league === lk), players: players.filter((p) => p.league === lk) })).filter((g) => g.teams.length || g.players.length);
  const n = teams.length + clubs.length;
  const followText = plural(n, 'team') + ', ' + plural(players.length, 'player');

  const sections = [
    { key: 'look', label: 'Appearance', choices: THEMES.map(([key, label]) => ({ key, label, selected: key === theme })) },
    { key: 'league', label: 'Default league', body: 'The league Games and Watch open on (the strip at the top of Games)', choices: ['all', ...PILL_ORDER].map((key) => ({ key, label: LEAGUE_LABEL[key], selected: key === pillOf(prefs.league || 'all') })) },
    { key: 'following', label: 'Following', summary: followText, groups, teams, players, clubs, empty: !n && !players.length },
  ];
  const A = state.alerts;
  if (A && A.available) {
    const p = Object.assign({ pre: true, close: true, final: true, inj: true, news: true }, A.prefs || {});
    sections.push({ key: 'alerts', label: 'Alerts', master: { key: 'alerts', label: 'Alerts for my teams and players', on: !!A.on }, switches: A.on ? ALERTS.map(([key, label, body]) => ({ key, label, body, on: p[key] !== false })) : [], whyText: A.why || null });
  } else missing.alerts = A ? 'Alerts need the RIVL server and a home-screen install; the old app hides the row when they are not available.' : 'Pass the alerts state (the old app\'s V.alerts: available, on, prefs, why) as state.alerts; the new app has no alerts module yet.';
  sections.push({ key: 'video', label: 'Clip quality', choices: CLIPS.map(([key, label, body]) => ({ key, label, body, selected: key === (prefs.clipSharp || 'auto') })) });
  sections.push({ key: 'scores', label: 'Scores', switches: [{ key: 'hideScores', label: 'Hide scores', body: null, on: !!prefs.hideScores }] });
  sections.push({ key: 'about', label: 'About', body: 'RIVL is a personal fan project. Team names and logos belong to the leagues and their teams. Scores, stats and injury reports come from ESPN; recruit rankings from PrepRanks; Unrivaled from Unrivaled.' });
  missing.sync = 'Sync (a six-character code) and Where you watch were in the old Settings; both need the RIVL server or the TV service list and are not modelled here.';
  missing.homeSections = 'The old "Home shows" switches (Breaking, Live now, Tonight and the rest) belong to the old Home screen, which Games replaces.';
  const lg = sections.find((x) => x.key === 'league'), vid = sections.find((x) => x.key === 'video'), al = sections.find((x) => x.key === 'alerts');
  const pick = (sec) => { const c = sec.choices.find((x) => x.selected) || sec.choices[0]; return { value: c.key, label: c.key === 'all' ? 'All leagues' : c.label, choices: sec.choices }; };
  const rows = {
    appearance: { theme: { value: theme, label: THEME_SUB[theme] || THEME_SUB.system, choices: SEG.map(([key, label]) => ({ key, label, selected: key === theme })) } },
    games: { hideScores: !!prefs.hideScores, league: pick(lg), clips: pick(vid), timeZone: opts.timeZone ? { id: opts.timeZone, label: zoneLabel(opts.timeZone, opts.now) } : null },
    notifications: al ? { available: true, on: al.master.on, switches: al.switches, note: al.whyText } : { available: false, on: false, switches: [], note: 'Not set up in the new RIVL yet' },
    following: { teams: n, players: players.length, teamsText: String(n), playersText: String(players.length) },
    about: { sources: sections.find((x) => x.key === 'about').body },
  };
  missing.textSize = 'Text size (mockup) has no setting behind it: type follows the browser\'s own text size.';
  missing.version = 'The app has no version value at run time, so the Version row is left out.';
  missing.feedback = 'Send feedback (mockup) has no address to send to yet.';
  return { sections, groups: rows, followCount: n + players.length, followText, missing };
}
