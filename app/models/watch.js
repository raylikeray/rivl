/* Watch tab and story circles.

   watch(answer, opts) takes RV.watch({feed, limit, page}) and returns the full-screen highlights feed:
     {feed, feeds:[{key, label, selected}], items:[item], total, nextPage, empty, error, updatedText, missing}
   item: {id, clip (RV's clip, for the player: RV.fmt.clipSource(clip) picks the file), title, poster, duration,
          durationText ("0:23"), orientation ('upright' | 'wide'), upright, fit ('cover' | 'contain': contain only for talk clips), talk, league, leagueLabel, team (the team the clip
          is about: see subjectTeam; null when that cannot be told), teams, players, gameId, gameHref, dayText, timeText,
          seen, followed (the clip's own team, a followed player in it, or a followed team's game reel), big}
   opts: {seen: Set or array of clip ids already watched, now}
   For you (feed 'forYou'): nothing older than three days, no clip twice (same id, or the same title in the same game),
   followed teams and players first (newest first), then big games (pro games, game winners, clutch shots, big swings,
   the leagues' leading players), then the rest, newest first.

   storyCircles(storiesAnswer, opts) takes RV.stories() plus opts.watch (an RV.watch() answer, for the league circles) and
   returns the circle row on Games: followed teams and players first (RV's order: teams, then players, as followed), then
   one circle per league for the rest of the recent clips (pill order).
     {circles:[{key, kind (team | player | league), league, label, short, image, color, href, items:[item], count,
                unseen, firstUnseen, newestText}], empty, missing}
   opts.seen: the hw:v5:storyseen map ({circle key: [clip ids]}); when given, unseen and firstUnseen are worked out from it,
   so the row updates the moment a story is watched. League circles use the keys 'league:<lk>'. */
import { memo, teamOf, playerOf, clean, href, clockText, dateOnly, whenOf, basketballDay, LEAGUE_ORDER, LEAGUE_LABEL, leagueRank } from './util.js';

const seenSet = (s) => (s instanceof Set ? s : new Set(Array.isArray(s) ? s : []));

/* Which team a clip is about. The feed tags both teams of the game on every clip, home team first (c.teamIds is
   [home, away]), so the first tag is the home team, which is the opponent on every road team's play (B3, Dec 5 audit:
   UAlbany's buzzer beater at Siena tagged Siena). In order:
     1. the title: a team named after "vs", "over", "against", "past" or "beat" is the opponent; a team named anywhere
        else ("UAlbany's", "for the Timberwolves", "gives Heat win") is the subject;
     2. a play's swing (c.swing, the change in the home team's win chance the play made): up is the home team's play,
        down the road team's. Tiny swings (under 0.003) say nothing;
     3. a clip with one team tagged is that team's;
     4. a game reel or other non-play clip is both teams' story: the followed one, else the first.
   A play that none of these settle names no team (better no chip than the wrong one). */
const ALIAS = { Mavericks: ['Mavs'], Timberwolves: ['Wolves', 'T-Wolves'], '76ers': ['Sixers'], Cavaliers: ['Cavs'], 'Trail Blazers': ['Blazers'], Pelicans: ['Pels'] };
const OPP = /(?:\bvs\.?|\bversus|\bagainst|\bover|\bpast|\bbeats?|\bbeating|\bdefeats?|\bdowns?|\btops?|\bat|\bon)\s+(?:the\s+)?(?:no\.\s*\d+\s+)?$/i;
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function namesOf(t) {
  const n = new Set([t.name, t.fullName, t.short, t.location, t.nickname].filter((x) => x && x.length > 2));
  [t.short, t.nickname].forEach((x) => (ALIAS[x] || []).forEach((a) => n.add(a)));
  if (t.abbr && t.abbr.length >= 3 && /^[A-Z&]+$/.test(t.abbr)) n.add(t.abbr);
  return [...n].sort((a, b) => b.length - a.length);
}
/** {subject: bool, opponent: bool} for each mention of team t in a title (other teams' longer names masked first) */
function mentions(title, t, mask) {
  let s = ' ' + title + ' '; mask.forEach((m) => { s = s.replace(new RegExp(esc(m), 'gi'), (x) => '#'.repeat(x.length)); });
  const out = { subject: false, opponent: false };
  for (const n of namesOf(t)) {
    const re = new RegExp('(^|[^A-Za-z0-9])' + esc(n) + "(?=$|[^A-Za-z0-9]|'s)", n === n.toUpperCase() ? 'g' : 'gi'); let m;
    while ((m = re.exec(s))) { const before = s.slice(0, m.index + m[1].length); if (OPP.test(before)) out.opponent = true; else out.subject = true; }
    s = s.replace(new RegExp(esc(n), 'gi'), (x) => '#'.repeat(x.length));
  }
  return out;
}
export function subjectTeam(c, teams) {
  if (!teams.length) return null;
  const ids = (c.teamIds || []).map(String); const byId = (id) => teams.find((t) => String(t.id) === String(id)) || null;
  if (teams.length === 1 && ids.length <= 1) return teams[0];
  const play = !c.kind || c.kind === 'play';
  const title = c.title || '';
  if (title && teams.length === 2) {
    const [a, b] = teams; const longer = (x, y) => namesOf(y).filter((n) => namesOf(x).some((m) => n.length > m.length && n.toLowerCase().includes(m.toLowerCase())));
    const ma = mentions(title, a, longer(a, b)), mb = mentions(title, b, longer(b, a));
    if (play) {
      if (ma.subject && !mb.subject) return a; if (mb.subject && !ma.subject) return b;
      if (ma.opponent && !mb.opponent && !mb.subject) return b; if (mb.opponent && !ma.opponent && !ma.subject) return a;
    }
  }
  if (play && ids.length === 2 && typeof c.swing === 'number' && Math.abs(c.swing) >= 0.003) return byId(c.swing > 0 ? ids[0] : ids[1]);
  if (ids.length === 1) return byId(ids[0]) || teams[0];
  if (!play) return teams.find((t) => t.followed) || teams[0];
  return null;
}

const TALK_TITLE = /\b(interview|press conference|presser|news conference|post-?game|pre-?game|media day|speaks|talks|discuss(es)?|reacts?|sits down|breaks down|panel|podcast|on what|explains|weighs in|addresses)\b/i;
export function clipItem(c, ref, seen) {
  const teams = (c.teams || []).map((t) => teamOf(t, c.league)).filter((t) => t && t.name);
  const players = (c.players || []).map((p) => playerOf(p, c.league)).filter((p) => p && p.name);
  const team = subjectTeam(c, teams);
  const play = !c.kind || c.kind === 'play';
  const upright = !!(c.vertical || c.mp4Vertical || (c.sources || []).some((s) => s.shape === 'upright'));
  const w = whenOf(c.at, ref);
  /* round 5: how the clip sits on the screen is decided here, from the clip's own data, before it is ever shown.
     Everything fills the screen (cover) from its first frame, poster included. Only studio talk stays whole and
     letterboxed: a clip ESPN files as an interview, analysis, feature, press conference, sound or show (RV: kind 'talk'),
     or one whose title says so (TALK_TITLE). A play that only comes as a wide file is cropped to fill, not letterboxed. */
  const talk = c.kind === 'talk' || TALK_TITLE.test(c.title || '');
  return {
    fit: talk ? 'contain' : 'cover', talk,
    id: c.id, clip: c, title: clean(c.title), poster: c.poster || null, duration: c.duration || null, durationText: clockText(c.duration),
    orientation: upright ? 'upright' : 'wide', upright, league: c.league || null, leagueLabel: LEAGUE_LABEL[c.league] || null,
    team, teams, players, gameId: c.gameId || null, gameHref: c.gameId && c.league ? href.game(c.league, c.gameId) : null,
    dayText: w ? w.day : null, timeText: w ? w.text : null, sortMs: w && w.ms != null ? w.ms : 0, seen: seen ? seen.has(c.id) : false,
    followed: !!((team && team.followed) || players.some((p) => p.followed) || (!play && teams.some((t) => t.followed))),
    big: c.league === 'nba' || c.league === 'wnba' || !!c.gameWinner || !!c.clutch || Math.abs(c.swing || 0) >= 0.2 || players.length > 0 || teams.some((t) => t.rank),
  };
}
const DAY = 864e5;
/** For you: three days at most, no repeats, followed first (newest first), then big games, then the rest (newest first) */
export function forYouOrder(items, nowMs) {
  const cut = (nowMs == null ? Date.now() : nowMs) - 3 * DAY; const ids = new Set(); const same = new Set(); const out = [];
  items.slice().sort((p, q) => q.sortMs - p.sortMs).forEach((i) => {
    if (!i.sortMs || i.sortMs < cut || ids.has(i.id)) return;
    const k = (i.gameId || '') + '|' + String(i.title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (same.has(k)) return; ids.add(i.id); same.add(k); out.push(i);
  });
  const rank = (i) => (i.followed ? 0 : i.big ? 1 : 2);
  return out.sort((p, q) => rank(p) - rank(q) || q.sortMs - p.sortMs);
}

function watchModel(a, opts) {
  opts = opts || {}; const ref = basketballDay(opts.now); const seen = seenSet(opts.seen);
  const missing = {};
  if (!a) return { feed: null, feeds: [], items: [], empty: true, error: null, missing: { all: 'No watch answer.' } };
  let items = (a.clips || []).map((c) => clipItem(c, ref, seen)).filter((i) => i.title);
  if ((a.feed || 'forYou') === 'forYou') items = forYouOrder(items, opts.now);
  if (items.some((i) => !i.team)) missing.team = 'Some clips name no team the app knows (a team outside the league lists).';
  if (items.some((i) => !i.gameHref)) missing.game = 'Some clips are not tied to a game in the feed.';
  missing.saved = 'Saved and liked clips are the phone\'s own lists, not data (parity n/a).';
  return {
    feed: a.feed || null, feeds: (a.feeds || []).map((f) => ({ key: f.key, label: f.label, selected: f.key === a.feed })),
    items, total: a.total || items.length, nextPage: a.nextPage == null ? null : a.nextPage, unseenCount: items.filter((i) => !i.seen).length,
    updatedText: a.updatedAt ? a.updatedAt.text : null, empty: !items.length, error: a.error || null, missing,
  };
}

/* a league circle's label under the NCAA mark: one short word, never "Men's colle..." (M1) */
const STORY_SHORT = { ncaam: "Men's", ncaaw: "Women's" };
const textOf = (v) => (typeof v === 'string' && v.trim() && v !== 'null' && v !== 'undefined' ? v.trim() : null);
function storyCirclesModel(s, opts) {
  opts = opts || {}; const ref = basketballDay(opts.now); const map = opts.seen || null; const missing = {};
  const seenOf = (key) => new Set((map && map[key]) || []);
  const circle = (o, clips) => {
    const seen = seenOf(o.key); const items = clips.map((c) => clipItem(c, ref, seen)).filter((i) => i.title);
    const first = items.findIndex((i) => !i.seen); const newest = items.reduce((m, i) => Math.max(m, i.sortMs), 0);
    return Object.assign(o, { items, count: items.length, unseen: map ? first >= 0 : o.unseen != null ? o.unseen : first >= 0, firstUnseen: map ? Math.max(0, first) : o.firstUnseen || 0, newestText: newest ? dateOnly(new Date(newest).toISOString(), ref) : null });
  };
  const circles = []; const used = new Set();
  ((s && s.subjects) || []).forEach((x) => {
    (x.clips || []).forEach((c) => used.add(c.id));
    const isTeam = x.kind === 'team';
    /* a college team says Men or Women under its circle (minor 9): "Duke Men", never a bare "Duke". A name that has not
       loaded falls back to the team's short name or abbreviation (the answer's, then follows storage via opts.teamNames);
       with none of them the circle is left out, never "null Men" */
    const t = x.team || {}; const known = opts.teamNames ? opts.teamNames[x.league + ':' + x.id] : null;
    const nm = textOf(x.name) || (isTeam ? textOf(x.short) || textOf(t.short) || textOf(t.abbr) || textOf(known) : textOf(x.short));
    if (!nm) return;
    const sh = textOf(x.short) || (isTeam ? textOf(t.short) || textOf(t.abbr) || textOf(known) : null) || nm;
    const g = isTeam && t.gender ? ' ' + t.gender : '';
    circles.push(circle({ key: x.key, kind: x.kind, league: x.league, label: nm + (g && !/\b(Men|Women)$/.test(nm) ? g : ''), short: (g && sh.length > 9 && textOf(t.abbr) ? t.abbr : sh) + (g && !/\b(Men|Women)$/.test(sh) ? g : ''), image: x.image || null, color: x.color || null,
      href: isTeam ? href.team(x.league, x.id) : href.player(x.league, x.id), unseen: x.unseen, firstUnseen: x.firstUnseen }, x.clips || []));
  });
  if (!s || !(s.subjects || []).length) missing.followed = 'No followed team or player has clips (or nothing is followed).';
  const w = opts.watch;
  if (w && (w.clips || []).length) {
    const by = {}; w.clips.forEach((c) => { if (used.has(c.id) || !c.league) return; (by[c.league] = by[c.league] || []).push(c); });
    Object.keys(by).sort((p, q) => leagueRank(p) - leagueRank(q)).forEach((lk) => {
      const clips = by[lk].slice().sort((p, q) => Date.parse((q.at && q.at.iso) || 0) - Date.parse((p.at && p.at.iso) || 0)).slice(0, 12);
      circles.push(circle({ key: 'league:' + lk, kind: 'league', league: lk, label: LEAGUE_LABEL[lk], short: STORY_SHORT[lk] || LEAGUE_LABEL[lk], image: null, color: null, href: href.stats(lk) }, clips));
    });
    if (!by.unrivaled) missing.unrivaled = 'The clip library has no Unrivaled clips (ESPN files none).';
  } else missing.leagues = 'League circles come from an RV.watch() answer passed as opts.watch.';
  return { circles, empty: !circles.length, missing };
}

export const watch = memo(watchModel);
export const storyCircles = memo(storyCirclesModel);
export { LEAGUE_ORDER };
