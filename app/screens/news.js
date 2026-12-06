/* News tab root, FotMob's News: large title, text tabs (Latest, Injuries, Recruiting), the league pills, then the
   section. Latest: every league, newest first. Injuries: injury news only (models/news.js injuryOf) in a compact card. Recruiting: new commitments
   as FotMob's Top transfers cards, then recruiting stories.
   Round 4: the personal For you feed and its filter moved to the Following tab (Stories, screens/following.js), which
   shows the same followed stories; an old #news/foryou address opens Latest.
   Data: query('newsFeed') (models/newsfeed.js) shaped by news() (models/news.js). */
import { html, nothing, key } from '../core/html.js';
import { query, define } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { news } from '../models/news.js';
import { newsFeed, newsArticle } from '../models/newsfeed.js';
import { leaguePills, underPill } from '../models/util.js';

define('newsFeed', newsFeed, () => 5 * 60000);
define('newsArticle', newsArticle, (d) => (d && d.failed ? 60000 : Infinity));

export const title = 'News';

const SECTIONS = [{ key: 'latest', label: 'Latest' }, { key: 'injuries', label: 'Injuries' }, { key: 'recruiting', label: 'Recruiting' }];
const MODEL_KEY = { latest: 'latest', injuries: 'injuries', recruiting: 'recruiting' };
const st = { league: 'all' };

/* one model per answer (the screen repaints often; the model is pure) */
let memo = { data: null, follows: null, model: null };
export function newsModel(data) {
  const f = JSON.stringify(window.RV ? window.RV.follows.all() : null);
  if (memo.data !== data || memo.follows !== f) memo = { data, follows: f, model: news(Object.assign({}, data, { follows: JSON.parse(f) }), {}) };
  return memo.model;
}

/* what a list row shows */
/* the team a row shows is the one the story is about (models/news.js subjectOf), never the first team ESPN tags */
const teamOfRow = (a) => (a.subject && a.subject.team && a.subject.team.logo ? a.subject.team : null);
const row = (a) => ({ image: a.image ? a.image.url : null, team: teamOfRow(a), headline: a.headline, source: 'ESPN', when: a.publishedText, href: a.href });
const byLeague = (list) => (st.league === 'all' ? list : list.filter((a) => underPill(a.league, st.league)));

function articleList(list, { trend = false } = {}) {
  if (!list.length) return ui.empty('No news here yet');
  const [first, ...rest] = list;
  /* the big card only for a story with a picture (a short wire post as the hero was an empty grey block) */
  return html`${trend ? html`<div class="nw-st">${ui.trending()}</div>` : nothing}
    <div class="na-list">${first.image ? key(first.id, ui.heroArticle(row(first))) : key(first.id, ui.listArticle(row(first)))}${rest.slice(0, 40).map((a) => key(a.id, ui.listArticle(row(a))))}</div>`;
}

function injuries(m) {
  const items = byLeague(m.injuries.items);
  if (!items.length) return ui.empty('No injury news right now');
  const rows = items.slice(0, 60).map((i) => {
    const p = i.players[0]; const t = i.teams[0] || null;
    const team = t ? { logo: t.logo, short: t.label, name: t.label, color: t.color || null, altColor: t.altColor || null } : null;
    /* no player: the team's logo, else the league's mark, on the soft disc (never an empty grey circle) */
    return key(i.id, ui.newsInjuryRow({
      player: p ? { photo: p.photo || null, name: { full: p.label } } : null, team, lead: p && p.photo ? null : team || { league: i.league },
      name: p ? p.label : t ? t.label : i.headline, status: i.status || i.kindText, severe: (i.severity || 0) >= 4 || /^out/i.test(i.status || ''),
      note: i.source === 'wire' ? i.headline : i.description, when: i.publishedText, href: i.href,
    }));
  });
  return html`<div class="nw-cards">${ui.card({ title: 'Injuries', flush: true, body: html`<div class="ir-l">${rows}</div>` })}</div>`;
}

function recruiting(m) {
  const lk = st.league;
  const college = lk === 'all' || lk === 'ncaam' || lk === 'ncaaw';
  const changes = college ? m.recruiting.changes.filter((c) => lk === 'all' || (lk === 'ncaam' ? /boys/i.test(c.classText) : /girls/i.test(c.classText))) : [];
  const arts = byLeague(m.recruiting.articles);
  if (!changes.length && !arts.length) return ui.empty('No recruiting news right now');
  const cards = changes.slice(0, 12).map((c) => {
    const parts = String(c.name || '').split(' ');
    return ui.recruitCard({ first: parts[0], last: parts.slice(1).join(' '), when: c.classText.trim(), rank: c.rankText, classText: c.classText, to: c.logo ? { logo: c.logo } : null,
      school: c.school, flip: c.kind === 'flip', photo: c.photo, href: c.href });
  });
  return html`${changes.length ? html`<div class="nw-st nw-rec">${ui.secTitle('Top commitments')}</div>${ui.strip(cards, 'Top commitments')}` : nothing}
    ${arts.length ? html`<div class="nw-gap"></div>${articleList(arts)}` : nothing}`;
}

export function view(route, app) {
  const sec = SECTIONS.some((s) => s.key === route.params.section) ? route.params.section : 'latest';
  const q = query('newsFeed');
  const m = q.data && q.data.feeds ? newsModel(q.data) : null;
  /* round 5: colleges publish no injury reports, so Injuries has no NCAAM or NCAAW pill; a college pill picked on
     another section falls back to All there (the pick itself is kept for the other sections) */
  const noCollege = sec === 'injuries';
  const saved = st.league;
  if (noCollege && /^ncaa/.test(st.league)) st.league = 'all';
  const pills = leaguePills(st.league, 'news').filter((p) => !(noCollege && /^ncaa/.test(p.key))).map((p) => ({ key: p.key, label: p.label }));
  let body;
  if (!m) body = q.status === 'error' ? ui.empty('News could not load') : ui.skeleton('list', 6);
  else if (sec === 'latest') body = articleList(byLeague(m.latest));
  else if (sec === 'injuries') body = injuries(m);
  else body = recruiting(m);
  const shown = st.league; st.league = saved;
  return html`<div class="nw" data-section=${sec}>
    ${ui.pageHeader({ title: 'News', actions: [
      { icon: 'find', label: 'Search', href: '#search' },
    ] })}
    ${ui.tabRow(SECTIONS, sec, { onPick: (k) => app.navigate(k === 'latest' ? '#news' : '#news/' + k, { replace: true }), label: 'News sections' })}
    <div class="nw-pills">${ui.leaguePills(pills, shown, (k) => { st.league = k; app.update(); })}</div>
    <div class="nw-body" data-key=${MODEL_KEY[sec]}>${body}</div>
  </div>`;
}

export { newsArticle };
