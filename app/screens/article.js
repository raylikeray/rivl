/* Article, FotMob's: full-bleed photo under Back and Share, large heavy headline, source and date line, the story,
   the related game card and highlight, Categories (Following / Follow pills), Related news.
   The story text comes from ESPN's content API per article (query('newsArticle')). If the browser cannot fetch it, the
   page shows the description and a "Read on ESPN" link. An article that is not in the news lists (a shared link to an
   older story) is drawn from the content answer alone. */
import { html, nothing } from '../core/html.js';
import { query } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import * as follows from '../core/follows.js';
import { news, gameForArticle } from '../models/news.js';
import { newsModel } from './news.js';
import { openStory } from './watch.js';
import { clipItem } from '../models/watch.js';
import { basketballDay, addDays, teamOf } from '../models/util.js';

export const title = (route) => 'Article';

const LEAGUE_LOGO = {
  nba: 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png', wnba: 'https://a.espncdn.com/i/teamlogos/leagues/500/wnba.png',
  ncaam: 'https://a.espncdn.com/i/espn/misc_logos/500/ncaa.png', ncaaw: 'https://a.espncdn.com/i/espn/misc_logos/500/ncaa.png',   // the NCAA mark Games uses (leagueMark)
};
const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const stamp = (iso) => { const d = new Date(iso || ''); return isFinite(d) ? DATE.format(d) + ' at ' + TIME.format(d) : null; };

function share(a) {
  const url = location.href;
  if (navigator.share) { navigator.share({ title: a.headline, url }).catch(() => {}); return; }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).catch(() => {});
}

/* Round 5, item 4: a game story with no photo of its own (ESPN's automatic previews and recaps, "William & Mary Tribe
   (7-3) at Ole Miss Rebels (7-1)", come with ESPN's two-logo graphic, which a 300 px tall header crops to two cut-off,
   blurry halves) gets RIVL's own matchup header: the two teams' colours on a diagonal, each logo whole at 112 px. It
   applies when the story has no picture, its picture is ESPN's logo art, or it is one of those automatic game stories
   (no byline; the description is "Team (record) at Team (record)"), and two teams are known. */
const AUTO = /^.+\(\d+-\d+[^)]*\)\s+(at|vs\.?)\s+.+\(\d+-\d+[^)]*\)\.?$/i;
const LOGO_ART = /combiner\/i\?img=.*teamlogos|\/teamlogos\/|matchup/i;
/* ESPN's logo art at 500 px, so a 112 px logo stays sharp at three device pixels a point */
const art500 = (u) => (u ? String(u).replace(/(\/i\/teamlogos\/[a-z]+\/)\d+(-dark)?\//, '$1500$2/').replace(/([?&])(w|h)=\d+/g, '$1$2=500') : null);
function matchupOf(a, header, tags) {
  const auto = !a.byline && AUTO.test(String(a.description || '').trim());
  if (a.image && !LOGO_ART.test(a.image.url || '') && !auto) return null;
  const side = (t) => (t ? { logo: art500(t.logo), logoDark: art500(t.logoDark), name: t.short || t.name || t.label, color: t.color || null, altColor: t.altColor || null } : null);
  let away = null; let home = null;
  if (header && header.home && header.away) { away = side(header.away); home = side(header.home); }
  else { const ts = tags.filter((t) => t.kind === 'team'); if (ts.length >= 2) { away = side(ts[0]); home = side(ts[1]); } }
  return away && home && away.name && home.name ? { away, home } : null;
}

function followOf(t) {
  if (t.kind === 'team') return { on: follows.hasTeam(t.league, t.id), toggle: () => follows.toggleTeam(t.league, t.id) };
  if (t.kind === 'player') return { on: follows.hasPlayer(t.league, t.id), toggle: () => follows.togglePlayer({ lk: t.league, id: String(t.id), name: t.label, short: t.label, img: t.photo || '' }) };
  return null;
}

export function view(route, app) {
  const { league, id } = route.params;
  const feed = query('newsFeed');
  const full = query('newsArticle', league, id);
  const m = feed.data && feed.data.feeds ? newsModel(feed.data) : null;
  let a = m ? m.article(id) : null;
  const fa = full.data && full.data.full;
  if (fa) {
    /* the content answer has the list's shape: shape it with the same model, then keep the list's related stories */
    const one = news({ feeds: { [league]: { articles: fa.headlines.slice(0, 1) } }, full: { [id]: fa }, teams: feed.data ? feed.data.teams : [], follows: window.RV.follows.all() }, {}).article(id);
    if (one) a = Object.assign({}, one, { related: a ? a.related : one.related });
  }
  const back = () => app.back();
  if (!a) {
    const gone = (full.status !== 'loading' && full.data && full.data.failed) && feed.status !== 'loading';
    return html`<div class="art-miss">${ui.navBar({ back: () => app.back() })}${gone ? ui.empty('This story could not load') : ui.skeleton('list', 4)}</div>`;
  }
  const failed = full.data && full.data.failed;
  const body = a.story.available ? a.story.paragraphs : [a.description].filter(Boolean);

  /* the related game: the one the feed tags, else the one the story is about (a tagged team's game on the day the story
     came out or the day before, whose opponent the story names: models/news.js gameForArticle) */
  let gameRef = a.game; let opponent = null;
  if (!gameRef && a.published && a.tags.some((t) => t.kind === 'team')) {
    const day = basketballDay(Date.parse(a.published));
    const rows = [day, addDays(day, -1)].flatMap((d) => { const t = query('today', { date: d, league }).data; return ((t && t.leagues) || []).flatMap((l) => l.games || []); });
    const hit = gameForArticle(a, rows); if (hit) { gameRef = hit; opponent = hit.opponent; }
  }
  /* the related game card and its highlight */
  let game = null; let clip = null;
  if (gameRef) {
    const g = query('game', league, gameRef.id).data;
    if (!opponent && g && g.header) { const ids = new Set(a.tags.filter((t) => t.kind === 'team').map((t) => String(t.id))); const h = g.header; opponent = ids.has(String(h.home.id)) && !ids.has(String(h.away.id)) ? h.away : ids.has(String(h.away.id)) && !ids.has(String(h.home.id)) ? h.home : null; }
    const h = g && g.header;
    if (h && h.home) game = { game: h, day: (h.start && (h.start.relative || h.start.day)) || null, label: a.leagueLabel, href: app.href('game', { league, id: gameRef.id }) };
    const hl = g && (g.highlights || [])[0];
    if (hl) {
      const it = clipItem(hl, basketballDay());
      clip = { image: it.poster, title: it.title, duration: it.durationText, onClick: () => openStory([{ key: 'article:' + a.id, kind: 'game', label: it.title, items: (g.highlights || []).map((c) => clipItem(c, basketballDay())) }], 0, { app }) };
    }
  }
  /* Categories: every team the story is about (the game's other team too: M6, the Maryland row), then players, then the league */
  const tags = a.tags.slice();
  if (opponent && opponent.id && !tags.some((t) => t.kind === 'team' && String(t.id) === String(opponent.id))) {
    const o = teamOf(opponent, league); const at = tags.findIndex((t) => t.kind !== 'team');
    tags.splice(at < 0 ? tags.length : at, 0, { kind: 'team', id: String(o.id), league, label: o.name, logo: o.logo, href: o.href, followed: follows.hasTeam(league, o.id) });
  }
  const cats = tags.map((t) => {
    const f = followOf(t);
    const team = t.kind === 'team' ? { logo: t.logo } : t.kind === 'league' ? { logo: LEAGUE_LOGO[t.league] || null } : null;
    return { team, player: t.kind === 'player' ? { photo: t.photo, name: { full: t.label } } : null, label: t.label, href: t.href,
      following: f ? f.on : null, onToggle: f ? () => { f.toggle(); app.update(); } : null };
  }).filter((c) => c.label);
  return ui.articlePage({
    image: a.image ? a.image.url : null, matchup: matchupOf(a, game && game.game, tags), headline: a.headline, source: a.byline ? a.byline + ', ESPN' : 'ESPN', when: stamp(a.published),
    body, loading: !a.story.available && !failed && full.status === 'loading', readMore: !a.story.available && failed ? a.story.webUrl : null,
    game, clip, categories: cats, related: a.related.map((r) => ({ image: r.image, headline: r.headline, source: 'ESPN', when: r.publishedText, href: r.href })),
    onBack: back, onShare: () => share(a),
  });
}
