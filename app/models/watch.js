/* Watch tab and story circles.

   watch(answer, opts) takes RV.watch({feed, limit, page}) and returns the full-screen highlights feed:
     {feed, feeds:[{key, label, selected}], items:[item], total, nextPage, empty, error, updatedText, missing}
   item: {id, clip (RV's clip, for the player: RV.fmt.clipSource(clip) picks the file), title, poster, duration,
          durationText ("0:23"), orientation ('upright' | 'wide'), upright, league, leagueLabel, team (the followed team
          in the clip, else the first), teams, players, gameId, gameHref, dayText, timeText, seen, followed}
   opts: {seen: Set or array of clip ids already watched, now}

   storyCircles(storiesAnswer, opts) takes RV.stories() plus opts.watch (an RV.watch() answer, for the league circles) and
   returns the circle row on Games: followed teams and players first (RV's order: teams, then players, as followed), then
   one circle per league for the rest of the recent clips (pill order).
     {circles:[{key, kind (team | player | league), league, label, short, image, color, href, items:[item], count,
                unseen, firstUnseen, newestText}], empty, missing}
   opts.seen: the hw:v5:storyseen map ({circle key: [clip ids]}); when given, unseen and firstUnseen are worked out from it,
   so the row updates the moment a story is watched. League circles use the keys 'league:<lk>'. */
import { memo, teamOf, playerOf, clean, href, clockText, dateOnly, whenOf, basketballDay, LEAGUE_ORDER, LEAGUE_LABEL, leagueRank } from './util.js';

const seenSet = (s) => (s instanceof Set ? s : new Set(Array.isArray(s) ? s : []));
export function clipItem(c, ref, seen) {
  const teams = (c.teams || []).map((t) => teamOf(t, c.league)).filter((t) => t && t.name);
  const players = (c.players || []).map((p) => playerOf(p, c.league)).filter((p) => p && p.name);
  const team = teams.find((t) => t.followed) || teams[0] || null;
  const upright = !!(c.vertical || c.mp4Vertical || (c.sources || []).some((s) => s.shape === 'upright'));
  const w = whenOf(c.at, ref);
  return {
    id: c.id, clip: c, title: clean(c.title), poster: c.poster || null, duration: c.duration || null, durationText: clockText(c.duration),
    orientation: upright ? 'upright' : 'wide', upright, league: c.league || null, leagueLabel: LEAGUE_LABEL[c.league] || null,
    team, teams, players, gameId: c.gameId || null, gameHref: c.gameId && c.league ? href.game(c.league, c.gameId) : null,
    dayText: w ? w.day : null, timeText: w ? w.text : null, sortMs: w && w.ms != null ? w.ms : 0, seen: seen ? seen.has(c.id) : false,
    followed: !!(c.followed || teams.some((t) => t.followed) || players.some((p) => p.followed)),
  };
}

function watchModel(a, opts) {
  opts = opts || {}; const ref = basketballDay(opts.now); const seen = seenSet(opts.seen);
  const missing = {};
  if (!a) return { feed: null, feeds: [], items: [], empty: true, error: null, missing: { all: 'No watch answer.' } };
  const items = (a.clips || []).map((c) => clipItem(c, ref, seen)).filter((i) => i.title);
  if (items.some((i) => !i.team)) missing.team = 'Some clips name no team the app knows (a team outside the league lists).';
  if (items.some((i) => !i.gameHref)) missing.game = 'Some clips are not tied to a game in the feed.';
  missing.saved = 'Saved and liked clips are the phone\'s own lists, not data (parity n/a).';
  return {
    feed: a.feed || null, feeds: (a.feeds || []).map((f) => ({ key: f.key, label: f.label, selected: f.key === a.feed })),
    items, total: a.total || items.length, nextPage: a.nextPage == null ? null : a.nextPage, unseenCount: items.filter((i) => !i.seen).length,
    updatedText: a.updatedAt ? a.updatedAt.text : null, empty: !items.length, error: a.error || null, missing,
  };
}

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
    circles.push(circle({ key: x.key, kind: x.kind, league: x.league, label: x.name, short: x.short || x.name, image: x.image || null, color: x.color || null,
      href: isTeam ? href.team(x.league, x.id) : href.player(x.league, x.id), unseen: x.unseen, firstUnseen: x.firstUnseen }, x.clips || []));
  });
  if (!s || !(s.subjects || []).length) missing.followed = 'No followed team or player has clips (or nothing is followed).';
  const w = opts.watch;
  if (w && (w.clips || []).length) {
    const by = {}; w.clips.forEach((c) => { if (used.has(c.id) || !c.league) return; (by[c.league] = by[c.league] || []).push(c); });
    Object.keys(by).sort((p, q) => leagueRank(p) - leagueRank(q)).forEach((lk) => {
      const clips = by[lk].slice().sort((p, q) => Date.parse((q.at && q.at.iso) || 0) - Date.parse((p.at && p.at.iso) || 0)).slice(0, 12);
      circles.push(circle({ key: 'league:' + lk, kind: 'league', league: lk, label: LEAGUE_LABEL[lk], short: LEAGUE_LABEL[lk], image: null, color: null, href: href.stats(lk) }, clips));
    });
    if (!by.unrivaled) missing.unrivaled = 'The clip library has no Unrivaled clips (ESPN files none).';
  } else missing.leagues = 'League circles come from an RV.watch() answer passed as opts.watch.';
  return { circles, empty: !circles.length, missing };
}

export const watch = memo(watchModel);
export const storyCircles = memo(storyCirclesModel);
export { LEAGUE_ORDER };
