/* Article, FotMob's: full-bleed photo under Back and Share, large heavy headline, source and date line, the story,
   the related game card and highlight, Categories (Following / Follow pills), Related news.
   The story text comes from ESPN's content API per article (query('newsArticle')). If the browser cannot fetch it, the
   page shows the description and a "Read on ESPN" link. An article that is not in the news lists (a shared link to an
   older story) is drawn from the content answer alone. */
import { html, nothing } from '../core/html.js';
import { query } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import * as follows from '../core/follows.js';
import { news } from '../models/news.js';
import { newsModel } from './news.js';
import { openStory } from './watch.js';
import { clipItem } from '../models/watch.js';
import { basketballDay } from '../models/util.js';

export const title = (route) => 'Article';

const LEAGUE_LOGO = {
  nba: 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png', wnba: 'https://a.espncdn.com/i/teamlogos/leagues/500/wnba.png',
  ncaam: 'https://a.espncdn.com/i/teamlogos/ncaa/500/ncaa.png', ncaaw: 'https://a.espncdn.com/i/teamlogos/ncaa/500/ncaa.png',
};
const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const stamp = (iso) => { const d = new Date(iso || ''); return isFinite(d) ? DATE.format(d) + ' at ' + TIME.format(d) : null; };

function share(a) {
  const url = location.href;
  if (navigator.share) { navigator.share({ title: a.headline, url }).catch(() => {}); return; }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).catch(() => {});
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
    return html`<div class="art-miss">${ui.navBar({ back: '#news' })}${gone ? ui.empty('This story could not load') : ui.skeleton('list', 4)}</div>`;
  }
  const failed = full.data && full.data.failed;
  const body = a.story.available ? a.story.paragraphs : [a.description].filter(Boolean);

  /* the related game card and its highlight */
  let game = null; let clip = null;
  if (a.game) {
    const g = query('game', league, a.game.id).data;
    const h = g && g.header;
    if (h && h.home) game = { game: h, day: (h.start && (h.start.relative || h.start.day)) || null, label: a.leagueLabel, href: app.href('game', { league, id: a.game.id }) };
    const hl = g && (g.highlights || [])[0];
    if (hl) {
      const it = clipItem(hl, basketballDay());
      clip = { image: it.poster, title: it.title, duration: it.durationText, onClick: () => openStory([{ key: 'article:' + a.id, kind: 'game', label: it.title, items: (g.highlights || []).map((c) => clipItem(c, basketballDay())) }], 0, { app }) };
    }
  }
  const cats = a.tags.map((t) => {
    const f = followOf(t);
    const team = t.kind === 'team' ? { logo: t.logo } : t.kind === 'league' ? { logo: LEAGUE_LOGO[t.league] || null } : null;
    return { team, player: t.kind === 'player' ? { photo: t.photo, name: { full: t.label } } : null, label: t.label, href: t.href,
      following: f ? f.on : null, onToggle: f ? () => { f.toggle(); app.update(); } : null };
  }).filter((c) => c.label);
  return ui.articlePage({
    image: a.image ? a.image.url : null, headline: a.headline, source: a.byline ? a.byline + ', ESPN' : 'ESPN', when: stamp(a.published),
    body, loading: !a.story.available && !failed && full.status === 'loading', readMore: !a.story.available && failed ? a.story.webUrl : null,
    game, clip, categories: cats, related: a.related.map((r) => ({ image: r.image, headline: r.headline, source: 'ESPN', when: r.publishedText, href: r.href })),
    onBack: back, onShare: () => share(a),
  });
}
