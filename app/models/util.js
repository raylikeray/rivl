/* Shared helpers for the screen models (app/models/*.js).

   The models turn RV answers (next/vm.js, read through app/core/data.js) into plain, display-ready objects, so a
   screen only lays out. Every function here is pure: same input, same output, no DOM, no storage, no network.

   Conventions every model follows:
     - Every string a screen prints is already formatted here (records, clocks, dates, ranks, heights, percents).
     - Every list is sorted here; the sort is named in the model's comment.
     - A value that cannot be shown is null. Where a parity item (audit/parity.md) is null for a whole screen, the
       model says why in `missing` ({key: reason}).
     - Dates and times are in the phone's own time zone (RV.config.timeZone wins when a test forces one).
     - No betting words anywhere: prose from the feed that reads as betting is dropped (see `clean`). */

export const BETTING = /\b(spreads?|odds|o\/u|over\/under|money ?lines?|lines?|point spread|vig|parlay|cover(ed|s)? the)\b/i;
/** prose that names a betting market is dropped (null); anything else passes as is */
export const clean = (s) => (s == null || s === '' ? null : BETTING.test(String(s)) ? null : String(s));

/* ---------------------------------------------------------------- memo: one model per answer object */
const memos = new WeakMap();
/** memo(fn)(answer, opts) returns the same model object for the same answer and the same opts (shallow) */
export function memo(fn) {
  return function (answer, opts) {
    if (!answer || typeof answer !== 'object') return fn(answer, opts);
    let per = memos.get(answer); if (!per) { per = new Map(); memos.set(answer, per); }
    const k = fn.name + ':' + stableKey(opts);
    if (per.has(k)) return per.get(k);
    const out = fn(answer, opts); per.set(k, out); return out;
  };
}
function stableKey(o) {
  if (!o || typeof o !== 'object') return String(o);
  return Object.keys(o).sort().map((k) => {
    const v = o[k];
    return k + '=' + (v && typeof v === 'object' ? (v.updatedAt && v.updatedAt.iso) || (Array.isArray(v) ? 'a' + v.length : 'o') : String(v));
  }).join('&');
}

/* ---------------------------------------------------------------- dates, in the phone's time zone */
export function zone() {
  const RV = typeof window !== 'undefined' ? window.RV : null;
  if (RV && RV.config && RV.config.timeZone) return RV.config.timeZone;
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
}
const fmtCache = new Map();
function F(kind, opts) {
  const z = zone(); const k = z + '|' + kind;
  if (!fmtCache.has(k)) fmtCache.set(k, new Intl.DateTimeFormat(kind === 'ymd' ? 'en-CA' : 'en-US', Object.assign({ timeZone: z }, opts)));
  return fmtCache.get(k);
}
export const ymdOf = (ms) => F('ymd', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
export const addDays = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
/** the basketball day on the phone's clock. Round 11 (Ray's pick): it turns at midnight; a game from last night still
    being played is gathered by the Live pill (RV.today carries it) and stays on Yesterday. */
export function basketballDay(nowMs) {
  return ymdOf(nowMs == null ? Date.now() : nowMs);
}
const noonUTC = (ymd) => new Date(ymd + 'T12:00:00Z');
const U = (o) => Object.assign({ timeZone: 'UTC' }, o);
/** a calendar day, by itself: {ymd, weekday "Sat", short "Dec 5", day ("Today", "Tomorrow", "Yesterday", "Sat, Dec 5"), long "Saturday, December 5"} */
const dayFmt = {};
const DF = (k, o) => dayFmt[k] || (dayFmt[k] = new Intl.DateTimeFormat('en-US', U(o)));
const dayMemo = new Map();
export function dayOf(ymd, ref) {
  if (!ymd) return null;
  const k = ymd + '|' + (ref || ''); const hit = dayMemo.get(k); if (hit) return Object.assign({}, hit);
  const d = noonUTC(ymd); const sameYear = !ref || ymd.slice(0, 4) === ref.slice(0, 4);
  const weekday = DF('wd', { weekday: 'short' }).format(d);
  const short = (sameYear ? DF('md', { month: 'short', day: 'numeric' }) : DF('mdy', { month: 'short', day: 'numeric', year: 'numeric' })).format(d);
  const long = (sameYear ? DF('long', { weekday: 'long', month: 'long', day: 'numeric' }) : DF('longy', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })).format(d);
  const relative = !ref ? null : ymd === ref ? 'Today' : ymd === addDays(ref, 1) ? 'Tomorrow' : ymd === addDays(ref, -1) ? 'Yesterday' : null;
  const out = { ymd, weekday, short, long, relative, day: relative || weekday + ', ' + short };
  if (dayMemo.size > 2000) dayMemo.clear();
  dayMemo.set(k, out);
  return Object.assign({}, out);
}
/** a moment from an RV `when` (or an ISO string): {iso, ymd, day, short, weekday, time ("7:30 PM" or null), timeText
    ("7:30 PM" or "Time TBD"), text ("Today, 7:30 PM"), ms}. A time ESPN has not set keeps RV's own day (Eastern), with no time. */
export function whenOf(w, ref) {
  if (!w) return null;
  const iso = typeof w === 'string' ? w : w.iso;
  const tbd = typeof w === 'object' && w.timeTbd === true;
  if (!iso) { if (typeof w === 'object' && w.ymd) { const d = dayOf(w.ymd, ref); return Object.assign(d, { iso: null, ms: null, time: null, timeText: 'Time TBD', text: d.day }); } return null; }
  const ms = Date.parse(iso); if (!isFinite(ms)) return null;
  const ymd = tbd && w.ymd ? w.ymd : ymdOf(ms);
  const d = dayOf(ymd, ref);
  const time = tbd ? null : F('time', { hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
  return Object.assign(d, { iso, ms, time, timeText: time || 'Time TBD', text: time ? d.day + ', ' + time : d.day });
}
/** a day only (no time) from an RV when, for reported dates and return dates */
export const dateOnly = (w, ref) => { if (!w) return null; const x = w.ymd && !w.iso ? dayOf(w.ymd, ref) : whenOf(w, ref); return x ? x.day : null; };

/* ---------------------------------------------------------------- injuries: one wording for every screen */
/** "out until Sat, Dec 12" ("out until tomorrow") from an RV returnDate; null when there is none or it has passed */
export function untilText(returnDate, ref) {
  if (!returnDate) return null;
  const ymd = returnDate.ymd || (returnDate.iso ? ymdOf(Date.parse(returnDate.iso)) : null);
  if (!ymd || (ref && ymd < ref)) return null;
  const d = dayOf(ymd, ref);
  return 'out until ' + (d.relative ? d.relative.toLowerCase() : d.day);
}
/** The injury line every screen prints, the body part then the return, with no word said twice:
    injuryLine({detail: 'Back', returnDate, ref}) is "Back, out until Sat, Dec 12"; no detail gives "Out until Sat, Dec 12";
    no date gives "Back". A detail that only repeats the status word ("Out", "Day-to-day") is dropped. */
export function injuryLine({ detail = null, returnDate = null, status = null, ref = null } = {}) {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  const d = detail && norm(detail) && norm(detail) !== norm(status) && norm(detail) !== norm(injuryWord(status)) ? String(detail).trim() : null;
  const u = untilText(returnDate, ref);
  const t = [d, u].filter(Boolean).join(', ');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : null;
}

/* ---------------------------------------------------------------- numbers and words */
export const isNum = (v) => typeof v === 'number' && isFinite(v);
export const pctText = (v) => (isNum(v) ? (Math.round(v * 10 + 1e-9) / 10).toFixed(1) + '%' : null);
/** A percentage from made and attempted, one decimal, rounded half up: pctOf(5, 13) is "38.5%". */
export const pctOf = (made, att) => (isNum(made) && isNum(att) && att > 0 ? (Math.round((made * 1000) / att) / 10).toFixed(1) + '%' : null);
export const wholePct = (v) => (isNum(v) ? Math.round(v) + '%' : null);
export const signed = (v) => (isNum(v) ? (v > 0 ? '+' : v < 0 ? '-' : '') + (Number.isInteger(v) ? String(Math.abs(v)) : Math.abs(v).toFixed(1)) : null);
export const oneDec = (v) => (isNum(v) ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : null);
export const thousands = (v) => (isNum(v) ? v.toLocaleString('en-US') : null);
/** statRank(v, tied): ESPN's league rank in one style for the player page and team stats: "36th", "Tied-36th" within
    the top 150, "150+" past it (ESPN's own pages). v: ESPN's text ("Tied-1,539th", "Tied 12th", "19th") or a number. */
export function statRank(v, tied = false) {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : parseInt(String(v).replace(/[^\d]/g, ''), 10);
  if (!isFinite(n) || n <= 0) return null;
  if (n > 150) return '150+';
  return (tied || (typeof v === 'string' && /^\s*tied/i.test(v)) ? 'Tied-' : '') + ordinal(n);
}
export function ordinal(n) { if (!isNum(n)) return null; const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
/** a record as "17-5" from text or numbers */
export function recordText(r) {
  if (r == null) return null;
  if (typeof r === 'string') return /^\d+-\d+(-\d+)?$/.test(r.trim()) ? r.trim() : null;
  if (isNum(r.wins) && isNum(r.losses)) return r.wins + '-' + r.losses;
  return r.text ? recordText(r.text) : null;
}
/** ESPN heights ("6' 6\"") as 6'6" ; already-tidy text passes */
export function heightText(h) {
  if (h == null) return null;
  if (isNum(h)) { const ft = Math.floor(h / 12), inch = Math.round(h - ft * 12); return `${ft}'${inch}"`; }
  const m = /(\d+)\s*'\s*(\d+)?/.exec(String(h)); if (m) return `${m[1]}'${m[2] || 0}"`;
  const n = /^(\d+)-(\d+)$/.exec(String(h).trim()); if (n) return `${n[1]}'${n[2]}"`;
  return String(h);
}
export function weightText(w) { if (w == null) return null; const m = /(\d+)/.exec(String(w)); return m ? m[1] + ' lb' : null; }
export const rankText = (r) => (isNum(r) && r > 0 ? 'No. ' + r : null);
export const jerseyText = (j) => (j == null || j === '' ? null : '#' + String(j).replace(/^#|^No\.\s*/i, ''));
const WORDS = { G: 'Guard', F: 'Forward', C: 'Center', PG: 'Point guard', SG: 'Shooting guard', SF: 'Small forward', PF: 'Power forward', 'G-F': 'Guard-forward', 'F-C': 'Forward-center', 'F-G': 'Forward-guard', 'C-F': 'Center-forward' };
export const positionWord = (p, label) => label || (p ? WORDS[p] || p : null);
const STATUS_WORD = { 'day-to-day': 'Day to day', out: 'Out', questionable: 'Questionable', doubtful: 'Doubtful', probable: 'Probable', 'out for season': 'Out for season', suspension: 'Suspended', suspended: 'Suspended' };
export const injuryWord = (s) => (s ? STATUS_WORD[String(s).toLowerCase()] || String(s).replace(/-/g, ' ').replace(/\b(\w)(\w*)/g, (m, a, b, i) => (i === 0 ? a.toUpperCase() : a.toLowerCase()) + b.toLowerCase()) : null);
/** 5 out for the season ... 0 probable; the sort key for injury lists */
export function injurySeverity(s) {
  const k = String(s || '').toLowerCase();
  if (/season/.test(k)) return 5; if (/^out|suspen|injured/.test(k)) return 4; if (/doubt/.test(k)) return 3;
  if (/question|day-to-day|day to day|game time/.test(k)) return 2; if (/probab/.test(k)) return 1; return 0;
}
export const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
const REASONS = { "COACH'S DECISION": "Coach's decision", 'DNP-COACH\'S DECISION': "Coach's decision" };
export const sentenceCase = (s) => { if (!s) return null; const t = REASONS[s] || s; return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t; };

/* ---------------------------------------------------------------- teams and players */
/* Unrivaled has its own pages in the old grammar (#unr/club|game|player/<id>); every other league uses the shared ones */
const UNR = 'unrivaled';
export const href = {
  game: (lk, id) => (lk === UNR ? `#unr/game/${id}` : `#game/${lk}/${id}`),
  team: (lk, id) => (lk === UNR ? `#unr/club/${id}` : `#team/${lk}/${id}`),
  player: (lk, id) => (lk === UNR ? `#unr/player/${id}` : `#player/${lk}/${id}`),
  recruit: (gender, cls, slug) => `#recruit/${gender}/${cls}/${slug}`,
  /** the Stats tab on a league pill. #stats/unrivaled and #today/unrivaled need 'unrivaled' in core/router.js LEAGUES. */
  stats: (lk) => (!lk || lk === 'all' ? '#stats' : `#stats/${lk}`),
  unrivaled: () => '#unr',
};

/* ---------------------------------------------------------------- leagues, as the pill row prints them */
/** the pill row on every tab: All, NBA, WNBA, Men's college, Women's college, Unrivaled (fotmob-brief.md) */
export const LEAGUE_ORDER = ['nba', 'wnba', 'ncaam', 'ncaaw', 'unrivaled'];
export const LEAGUE_LABEL = { all: 'All', nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college", unrivaled: 'Unrivaled' };
/** the league pills' short names, so all six sit in one row at 360. The one label map for every screen's pill row;
    card headers and section headings keep the long names (LEAGUE_LABEL). */
export const PILL_LABEL = { all: 'All', nba: 'NBA', wnba: 'WNBA', ncaam: 'NCAAM', ncaaw: 'NCAAW', unrivaled: 'Unrivaled' };
/** round 5: the pill row has no Unrivaled pill; Unrivaled sits under WNBA. pillOf maps any league to its pill. */
export const PILL_ORDER = ['nba', 'wnba', 'ncaam', 'ncaaw'];
export const pillOf = (lk) => (lk === 'unrivaled' ? 'wnba' : lk || 'all');
export const underPill = (lk, pill) => pill === 'all' || lk === pill || (pill === 'wnba' && lk === 'unrivaled');
export const leagueRank = (lk) => { const i = LEAGUE_ORDER.indexOf(lk); return i < 0 ? 99 : i; };
/** {key, label (short, the pill), name (long), selected, href} for All plus every league; `tab` picks the address family (today or stats) */
export function leaguePills(selected, tab) {
  const sel = pillOf(selected);
  return ['all', ...PILL_ORDER].map((key) => ({ key, label: PILL_LABEL[key], name: LEAGUE_LABEL[key], selected: key === sel, href: tab === 'stats' ? href.stats(key) : key === 'all' ? '#today' : '#today/' + key }));
}
/** "0:23", "1:05" from seconds */
export const clockText = (sec) => (isNum(sec) && sec >= 0 ? Math.floor(sec / 60) + ':' + String(Math.round(sec % 60)).padStart(2, '0') : null);
/** a team as every screen prints it. `name` is the label to print (college: "Duke Men", "USC Women"). */
export function teamOf(t, lk) {
  if (!t) return null;
  const league = t.league || lk || null;
  return {
    id: t.id || null, league, href: t.id && league && !t.tbd ? href.team(league, t.id) : null,
    name: t.tbd ? 'TBD' : t.displayName || t.name || t.short || null,
    fullName: t.name || null, short: t.tbd ? 'TBD' : t.short || t.abbr || null, abbr: t.abbr || (t.short ? t.short.slice(0, 4).toUpperCase() : null),
    gender: t.gender || null, genderLabel: t.gender || null, leagueLabel: t.leagueLabel || null,
    logo: t.logo || null, logoDark: t.logoDark || null, logoGuessed: !!t.logoGuessed,
    color: t.color || null, altColor: t.altColor || null, followed: !!t.followed, tbd: !!t.tbd,
  };
}
/** a player as every screen prints them. `photo` null means draw initials; photoGuessed means keep the error fallback. */
export function playerOf(p, lk) {
  if (!p) return null;
  const n = p.name || {}; const league = p.league || lk || null;
  return {
    id: p.id || null, league, href: p.id && league ? href.player(league, p.id) : null,
    name: n.full || null, short: n.short || n.full || null, first: n.first || null, last: n.last || null, initials: n.initials || null,
    photo: p.photo || null, photoGuessed: !!p.photoGuessed, hasPhoto: !!p.photo,
    number: jerseyText(p.jersey), position: p.position || null, followed: !!p.followed,
  };
}

/* ---------------------------------------------------------------- game rows */
const LIVE_WORDS = /half|end of|^ht$/i;
/** status words as the app prints them: Final, Final/OT, Final/2OT, Postponed, Halftime, a start time, Time TBD */
export function statusWords(g, start) {
  const s = g.status; const t = g.statusText || '';
  if (s === 'final') { const m = /(\d*OT)/i.exec(t); return m ? 'Final/' + m[1].toUpperCase() : 'Final'; }
  if (s === 'postponed') return 'Postponed';
  if (s === 'cancelled') return 'Cancelled';
  if (s === 'suspended') return 'Suspended';
  if (s === 'delayed') return 'Delayed';
  if (s === 'live') { if (/half/i.test(t) && !/1H|2H/.test(t)) return 'Halftime'; return g.clock && g.clock.text ? g.clock.text : t || 'Live'; }
  return start ? start.timeText : 'Time TBD';
}
function sideOf(t, g, which) {
  const team = teamOf(t, g.league);
  if (!team) return null;
  const final = g.status === 'final'; const other = which === 'home' ? g.away : g.home;
  const hasScore = (g.status === 'live' || final) && isNum(t.score);
  const winner = final && (t.winner === true || (isNum(t.score) && other && isNum(other.score) && t.score > other.score));
  return Object.assign(team, {
    score: hasScore ? String(t.score) : null, scoreValue: hasScore ? t.score : null,
    record: recordText(t.record), recordThen: t.recordThen ? recordText(t.recordThen) : null, rank: isNum(t.rank) && t.rank > 0 ? t.rank : null, rankText: rankText(t.rank), conferenceId: t.conferenceId || null,
    winner: !!winner, loser: final && !winner, side: which,
  });
}
/** one game row, display-ready, for every list of games (Today, a team's schedule, a player's next game) */
export function gameRow(g, ref) {
  if (!g || !g.id) return null;
  const start = whenOf(g.start, ref);
  const away = sideOf(g.away, g, 'away'), home = sideOf(g.home, g, 'home');
  const live = g.status === 'live', final = g.status === 'final', pre = g.status === 'pre';
  const off = ['postponed', 'cancelled', 'suspended', 'delayed'].includes(g.status);
  const tv = g.tv && (g.tv.national || []).length ? g.tv.national.join(', ') : g.tv && g.tv.label ? g.tv.label.replace(/ · /g, ', ') : null;
  const wc = g.winChance && !final && !off && isNum(g.winChance.homePct) ? g.winChance : null;
  return {
    id: g.id, league: g.league, leagueLabel: g.leagueLabel || null, href: href.game(g.league, g.id),
    status: g.status, isLive: live, isFinal: final, isPre: pre, isOff: off, isPostponed: g.status === 'postponed',
    timeTbd: !!(start && !start.time) && pre,
    statusText: statusWords(g, start),
    clockText: live && g.clock ? g.clock.text || null : null,
    halftime: live && LIVE_WORDS.test(g.statusText || '') && /half/i.test(g.statusText || ''),
    start, dayText: start ? start.day : null, timeText: start ? start.timeText : null,
    /* a game with no time set sorts after the day's timed games */
    sortMs: !start ? Infinity : start.time && start.ms != null ? start.ms : Date.parse(start.ymd + 'T00:00:00Z') + 30 * 36e5,
    away, home, winner: final ? (home && home.winner ? 'home' : away && away.winner ? 'away' : null) : null,
    neutral: !!g.neutral, joiner: g.neutral ? 'vs' : '@', conferenceGame: !!g.conferenceGame,
    note: clean(g.note), seriesText: g.series && g.series.playoff !== false && !/regular season|season series/i.test(g.series.title || '') ? clean(g.series.summary || g.series.text || null) : null,   // a playoff series only, never ESPN's regular season head to head
    tvText: tv, venueText: g.venue ? [g.venue.name, g.venue.city].filter(Boolean).join(', ') || null : null,
    winChance: wc ? {
      homePct: wc.homePct, awayPct: wc.awayPct, homeText: wholePct(wc.homePct), awayText: wholePct(wc.awayPct),
      favorite: wc.homePct > wc.awayPct ? 'home' : wc.awayPct > wc.homePct ? 'away' : null,
    } : null,
    followed: !!g.followed, featured: !!g.featured, hasHighlights: !!g.hasHighlights,
  };
}
/** Today's order inside a group: live, then upcoming by start (time TBD last), then finals by start, then postponed and the like */
const STAGE = { live: 0, delayed: 0, pre: 1, final: 2, suspended: 3, postponed: 3, cancelled: 4 };
export function byStage(a, b) {
  const s = (STAGE[a.status] ?? 5) - (STAGE[b.status] ?? 5); if (s) return s;
  return (a.sortMs - b.sortMs) || String(a.id).localeCompare(String(b.id));
}
/** a stat cell's text from an RV stat value and unit */
export function statText(v, unit) {
  if (v == null) return null;
  if (unit === 'made-att') return String(v);
  if (!isNum(+v)) return null;
  if (unit === 'pct') return pctText(+v);
  if (unit === 'plusminus') return signed(+v);
  if (unit === 'count') return String(Math.round(+v));
  return oneDec(+v);
}
