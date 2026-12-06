/* News tab root, FotMob's News: large title with the filter icon, text tabs (For you, Latest, Injuries, Recruiting),
   the league pills, then the section. For you: Trending title, hero article, list rows (followed teams and players
   first, in follow order, then the newest). Latest: every league, newest first. Injuries: short reports in a compact
   card. Recruiting: new commitments as FotMob's Top transfers cards, then recruiting stories.
   Data: query('newsFeed') (models/newsfeed.js) shaped by news() (models/news.js). */
import { html, nothing, key } from '../core/html.js';
import { query, define } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { news, forYouFeed } from '../models/news.js';
import { newsFeed, newsArticle } from '../models/newsfeed.js';
import { leaguePills } from '../models/util.js';
import { openSheet } from '../ui/overlay.js';

define('newsFeed', newsFeed, () => 5 * 60000);
define('newsArticle', newsArticle, (d) => (d && d.failed ? 60000 : Infinity));

export const title = 'News';

const SECTIONS = [{ key: 'foryou', label: 'For you' }, { key: 'latest', label: 'Latest' }, { key: 'injuries', label: 'Injuries' }, { key: 'recruiting', label: 'Recruiting' }];
const MODEL_KEY = { foryou: 'forYou', latest: 'latest', injuries: 'injuries', recruiting: 'recruiting' };
const OFF = 'rivl:news:off';   // follows switched off in the For you filter: ['team:nba:13', 'player:nba:3945274']
const st = { league: 'all' };

/* one model per answer (the screen repaints often; the model is pure) */
let memo = { data: null, follows: null, model: null };
export function newsModel(data) {
  const f = JSON.stringify(window.RV ? window.RV.follows.all() : null);
  if (memo.data !== data || memo.follows !== f) memo = { data, follows: f, model: news(Object.assign({}, data, { follows: JSON.parse(f) }), {}) };
  return memo.model;
}

export const offList = () => { try { return JSON.parse(localStorage.getItem(OFF) || '[]'); } catch (e) { return []; } };
const setOff = (l) => { try { localStorage.setItem(OFF, JSON.stringify(l)); } catch (e) { /* not kept */ } };

/* what a list row shows */
const teamOfRow = (a) => (a.teams || []).find((t) => t.logo) || ((a.tags || []).find((t) => t.kind === 'team' && t.logo)) || null;
const row = (a) => ({ image: a.image ? a.image.url : null, team: teamOfRow(a), headline: a.headline, source: 'ESPN', when: a.publishedText, href: a.href });
const byLeague = (list) => (st.league === 'all' ? list : list.filter((a) => a.league === st.league));

function articleList(list, { trend = false } = {}) {
  if (!list.length) return ui.empty(st.league === 'unrivaled' ? 'No Unrivaled news yet' : 'No news here yet');
  const [first, ...rest] = list;
  /* the big card only for a story with a picture (a short wire post as the hero was an empty grey block) */
  return html`${trend ? html`<div class="nw-st">${ui.trending()}</div>` : nothing}
    <div class="na-list">${first.image ? key(first.id, ui.heroArticle(row(first))) : key(first.id, ui.listArticle(row(first)))}${rest.slice(0, 40).map((a) => key(a.id, ui.listArticle(row(a))))}</div>`;
}

/* For you (M4): followed teams and players first, newest first, each story once; then the followed leagues' own stories.
   The Trending title only over a story from the last 12 hours (models/news.js forYouFeed). */
function forYou(m) {
  const f = forYouFeed(m, { off: offList(), league: st.league });
  return articleList(f.items, { trend: !!f.trending });
}

function injuries(m) {
  const items = byLeague(m.injuries.items);
  if (!items.length) return ui.empty(st.league === 'ncaam' || st.league === 'ncaaw' ? 'College teams file no injury report' : 'No injury news right now');
  const rows = items.slice(0, 60).map((i) => {
    const p = i.players[0]; const t = i.teams[0] || null;
    const team = t ? { logo: t.logo, short: t.label, name: t.label } : null;
    return key(i.id, ui.newsInjuryRow({
      player: p ? { photo: p.photo || null, name: { full: p.label } } : null, team, lead: p ? null : team,
      name: p ? p.label : t ? t.label : i.headline, status: i.status || i.kindText, severe: (i.severity || 0) >= 4 || /^out/i.test(i.status || ''),
      note: i.source === 'wire' ? i.headline : i.description, when: i.publishedText, href: i.href,
    }));
  });
  return html`<div class="nw-cards">${ui.card({ title: 'Injuries and lineups', flush: true, body: html`<div class="ir-l">${rows}</div>` })}</div>`;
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

function filter(app) {
  const RV = window.RV; const f = RV.follows.all(); const m = memo.model;
  const teamTag = {}; const playerTag = {};
  if (m) m.latest.forEach((a) => a.tags.forEach((t) => { if (t.kind === 'team') teamTag[t.league + ':' + t.id] = t; if (t.kind === 'player') playerTag[t.league + ':' + t.id] = t; }));
  const teamsIdx = {}; ((memo.data && memo.data.teams) || []).forEach((t) => { teamsIdx[t.league + ':' + t.id] = t; });
  const items = [
    ...(f.teams || []).map((t) => { const tm = teamsIdx[t.league + ':' + t.id] || null; const tg = teamTag[t.league + ':' + t.id];
      return { key: 'team:' + t.league + ':' + t.id, team: tm, label: tm ? tm.displayName || tm.name : tg ? tg.label : 'Team ' + t.id }; }),
    ...(f.players || []).map((p) => ({ key: 'player:' + (p.league || p.lk) + ':' + p.id, player: { photo: p.photo || p.img || null, name: { full: p.name } }, team: null, label: p.name || 'Player' })),
  ];
  const paint = () => {
    const off = new Set(offList());
    return ui.filterSheet({ items: items.map((i) => Object.assign({}, i, { on: !off.has(i.key) })),
      onToggle: (n) => { const k = items[n].key; const l = offList(); setOff(l.includes(k) ? l.filter((x) => x !== k) : l.concat(k)); sheet.update(); app.update(); },
      onDone: () => sheet.close() });
  };
  const sheet = openSheet(paint, { label: 'Filter' });
}

export function view(route, app) {
  const sec = SECTIONS.some((s) => s.key === route.params.section) ? route.params.section : 'foryou';
  const q = query('newsFeed');
  const m = q.data && q.data.feeds ? newsModel(q.data) : null;
  const pills = leaguePills(st.league, 'news').map((p) => ({ key: p.key, label: p.label }));
  let body;
  if (!m) body = q.status === 'error' ? ui.empty('News could not load') : ui.skeleton('list', 6);
  else if (sec === 'foryou') body = forYou(m);
  else if (sec === 'latest') body = articleList(byLeague(m.latest));
  else if (sec === 'injuries') body = injuries(m);
  else body = recruiting(m);
  return html`<div class="nw" data-section=${sec}>
    ${ui.pageHeader({ title: 'News', actions: [
      { icon: 'find', label: 'Search', href: '#search' },
      ...(sec === 'foryou' ? [{ icon: 'sliders', label: 'Filter For you', onClick: () => filter(app) }] : []),
    ] })}
    ${ui.tabRow(SECTIONS, sec, { onPick: (k) => app.navigate(k === 'foryou' ? '#news' : '#news/' + k, { replace: true }), label: 'News sections' })}
    <div class="nw-pills">${ui.newsPills(pills, st.league, (k) => { st.league = k; app.update(); })}</div>
    <div class="nw-body" data-key=${MODEL_KEY[sec]}>${body}</div>
  </div>`;
}

export { newsArticle };
