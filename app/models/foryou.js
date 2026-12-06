/* For you tab (round 6, stream AB): Sofascore's "Never Miss" grid.

   forYouFeed({today, yesterday, news, clips, follows, view, league, now}) -> {
     view ('foryou' | 'popular' | 'leagues'), league (the league shown on My leagues), cells: [cell], games (count),
     followed (count of followed games), empty (true when there is nothing at all), emptyText
   }
   cell: {kind: 'game', key, game (util.gameRow), mine, score}
       | {kind: 'clip', key, clip (models/watch item)}
       | {kind: 'story', key, story: {id, headline, image, tagText, whenText, href, league}}
   today, yesterday: models/today today() answers (yesterday: the day before, for followed teams' recent finals; may be null).
   news: models/news news() answer (or null). clips: models/watch watch() items (or []).
   follows: RV.follows.all() ({teams, players, clubs}).

   Ranking.
     For you: followed teams' and players' games first (live, then today's upcoming by tip, then today's finals, then
              yesterday's finals), then the biggest other games (bigness below), then stories and clips about followed
              teams mixed in at fixed places in the grid (a clip after every fourth game tile, a story after every
              eighth; at most a story per eight games and a clip per four, plus one or two); with nothing followed, the biggest games and the top stories and big clips.
     Popular: the biggest games across leagues, then top stories and big clips mixed in the same way.
     My leagues: every game of the league picked in the Games tab's league strip (localStorage 'rivl:leagues:last'),
              live, then upcoming, then finals; that league's stories and clips mixed in. 'all': every league.
   Bigness (a number, higher is bigger): a live game that is close late (within 8 in the second half or the fourth
   quarter) 70, any other live game 40 (a live game outranks a televised one still to come); both teams ranked 45 plus the better the ranks the more, one ranked 20;
   national TV 25; NBA 12, WNBA 8; a final -25 (a finished game is less to catch); postponed and cancelled are left out.
   No betting data is read. */
import { byStage, underPill } from './util.js';

const NATIONAL = /\b(ESPN2?|ABC|TNT|truTV|NBC|Peacock|Prime Video|Amazon|NBA TV|CBS|FOX|FS1|ION)\b/i;
const MAX_BIG = { foryou: 16, popular: 30, leagues: 80 };

const mineOf = (r) => !!(r.followed || (r.home && r.home.followed) || (r.away && r.away.followed));
const n = (v) => (typeof v === 'number' && isFinite(v) ? v : null);

/** how big a game is (see the head comment) */
export function bigness(r) {
  if (!r || r.isOff) return -Infinity;
  let s = 0;
  if (r.isLive) {
    const a = n(r.away && r.away.scoreValue), h = n(r.home && r.home.scoreValue);
    const late = /(^|\s)(Q4|4th|2H|2nd half|OT)/i.test(r.statusText || '') || /OT/.test(r.clockText || '');
    s += a != null && h != null && Math.abs(a - h) <= 8 && late ? 70 : 40;
  }
  const ra = r.away && r.away.rank, rh = r.home && r.home.rank;
  if (ra && rh) s += 45 + Math.max(0, 50 - ra - rh) / 2;
  else if (ra || rh) s += 20;
  if (r.tvText && NATIONAL.test(r.tvText)) s += 25;
  if (r.league === 'nba') s += 12; else if (r.league === 'wnba') s += 8;
  if (r.featured) s += 10;
  if (r.isFinal) s -= 25;
  return s;
}

const rowsOf = (m) => (m && m.groups ? m.groups.flatMap((g) => g.games || []) : []);
const STAGE = (r) => (r.isLive ? 0 : r.isPre ? 1 : r.isFinal ? 2 : 3);

function mixIn(games, media) {
  /* a clip after every fourth game tile, a story after every eighth; what is left of the media follows the games */
  const clips = media.filter((x) => x.kind === 'clip'); const stories = media.filter((x) => x.kind === 'story');
  const out = [];
  games.forEach((g, i) => {
    out.push(g);
    const k = i + 1;
    if (k % 8 === 0 && stories.length) out.push(stories.shift());
    else if (k % 4 === 0 && clips.length) out.push(clips.shift());
  });
  /* after the games: stories and clips in turn */
  while (stories.length || clips.length) { if (stories.length) out.push(stories.shift()); if (clips.length) out.push(clips.shift()); }
  return out;
}

function storyOf(a) {
  return { id: a.id, headline: a.headline, image: a.image ? (typeof a.image === 'string' ? a.image : a.image.url) : null,
    tagText: a.tagText || a.leagueLabel || null, whenText: a.whenText || a.publishedText || null, href: a.href, league: a.league || null };
}

export function forYouFeed({ today = null, yesterday = null, news = null, clips = [], follows = null, view = 'foryou', league = 'all', followedGames = [] } = {}) {
  const f = follows || {};
  const anyFollow = !!((f.teams || []).length || (f.players || []).length || (f.clubs || []).length);
  const seen = new Set();
  const uniq = (rows) => rows.filter((r) => r && r.id && !seen.has(r.league + ':' + r.id) && seen.add(r.league + ':' + r.id));
  const todayRows = uniq(rowsOf(today)).filter((r) => !r.isOff);
  const yRows = rowsOf(yesterday).filter((r) => r.isFinal);
  const fg = new Set(followedGames);
  const isMine = (r) => mineOf(r) || fg.has(r.league + ':' + r.id);
  let games = [];
  let mediaPick;
  if (view === 'leagues') {
    games = todayRows.filter((r) => underPill(r.league, league)).sort((a, b) => STAGE(a) - STAGE(b) || byStage(a, b)).slice(0, MAX_BIG.leagues)
      .map((r) => ({ kind: 'game', key: 'g:' + r.league + ':' + r.id, game: r, mine: isMine(r), score: bigness(r) }));
    mediaPick = { clip: (c) => underPill(c.league, league), story: (s) => !s.league || underPill(s.league, league) };
  } else {
    let mine = [];
    if (view === 'foryou') {
      const yMine = yRows.filter((r) => isMine(r) && !seen.has(r.league + ':' + r.id));
      mine = todayRows.filter(isMine).sort((a, b) => STAGE(a) - STAGE(b) || byStage(a, b)).concat(yMine.sort((a, b) => b.sortMs - a.sortMs));
    }
    const big = todayRows.filter((r) => !mine.includes(r)).map((r) => [r, bigness(r)]).filter((x) => x[1] > -Infinity)
      .sort((a, b) => b[1] - a[1] || byStage(a[0], b[0])).slice(0, MAX_BIG[view] || 20);
    games = mine.map((r) => ({ kind: 'game', key: 'g:' + r.league + ':' + r.id, game: r, mine: true, score: bigness(r) }))
      .concat(big.map(([r, s]) => ({ kind: 'game', key: 'g:' + r.league + ':' + r.id, game: r, mine: false, score: s })));
    mediaPick = view === 'foryou' && anyFollow ? { clip: (c) => c.followed, story: () => true, mineStories: true } : { clip: (c) => c.big, story: () => true };
  }
  /* media */
  let stories = [];
  if (news && news.latest) {
    if (mediaPick.mineStories && news.forYouStories) stories = news.forYouStories.map(storyOf);
    else stories = news.latest.filter((a) => a.image).map(storyOf);
  }
  /* enough to mix in, never a long tail of media under a short list of games */
  const gN = games.length;
  stories = stories.filter(mediaPick.story).slice(0, Math.min(6, Math.max(2, Math.ceil(gN / 8) + 1)));
  const cl = (clips || []).filter(mediaPick.clip).slice(0, Math.min(8, Math.max(2, Math.ceil(gN / 4) + 1)));
  const media = stories.map((s) => ({ kind: 'story', key: 's:' + s.id, story: s })).concat(cl.map((c) => ({ kind: 'clip', key: 'c:' + c.id, clip: c })));
  const cells = mixIn(games, media);
  const followed = games.filter((g) => g.mine).length;
  const emptyText = view === 'leagues' ? 'No games in this league today' : view === 'popular' ? 'No games today' : 'Nothing to show yet';
  return { view, league, cells, games: games.length, followed, anyFollow, empty: !cells.length, emptyText };
}
