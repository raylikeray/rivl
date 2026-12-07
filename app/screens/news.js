/* News tab root, FotMob's News: large title, text tabs (Latest, Injuries, Recruiting), the league pills, then the
   section. Latest: every league, newest first. Injuries: injury news only (models/news.js injuryOf) in a compact card. Recruiting: new commitments
   as FotMob's Top transfers cards, then recruiting stories.
   Round 4: the personal For you feed and its filter moved to the Following tab; an old #news/foryou address opens Latest.
   Round 5 (stream H): For you is back as the first section of Latest whenever the person follows anything: stories
   about followed teams and players, then injuries on followed teams (models/news.js forYou; RV.injuries()). It left
   Following, which is now Sofascore's Favorites.
   Data: query('newsFeed') (models/newsfeed.js) shaped by news() (models/news.js). */
import { html, nothing, key } from '../core/html.js';
import { query, define } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { news, forYou } from '../models/news.js';
import { newsFeed, newsArticle } from '../models/newsfeed.js';
import { leaguePills, underPill } from '../models/util.js';

define('newsFeed', newsFeed, () => 5 * 60000);
define('newsArticle', newsArticle, (d) => (d && d.failed ? 60000 : Infinity));

export const title = 'News';

const SECTIONS = [{ key: 'latest', label: 'Latest' }, { key: 'injuries', label: 'Injuries' }, { key: 'recruiting', label: 'Recruiting' }];
const MODEL_KEY = { latest: 'latest', injuries: 'injuries', recruiting: 'recruiting' };
const st = { league: 'all', allStories: false, allInjuries: false };
const FY_STORIES = 3, FY_INJURIES = 5;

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

function articleList(list, { trend = false, max = 41 } = {}) {
  if (!list.length) return ui.empty('No news here yet');
  const [first, ...rest] = list;
  /* the big card only for a story with a picture (a short wire post as the hero was an empty grey block) */
  return html`${trend ? html`<div class="nw-st">${ui.trending()}</div>` : nothing}
    <div class="na-list">${first.image ? key(first.id, ui.heroArticle(row(first))) : key(first.id, ui.listArticle(row(first)))}${rest.slice(0, max - 1).map((a) => key(a.id, ui.listArticle(row(a))))}</div>`;
}

/* For you (round 5, stream H): followed stories, then injuries on followed teams; nothing when there is nothing */
function forYouBlock(m, app, latest = true) {
  const f = window.RV && window.RV.follows ? window.RV.follows.all() : null;
  const iq = f && ((f.teams || []).length || (f.clubs || []).length) ? query('injuries', {}) : null;
  const fy = forYou(m, iq && iq.data ? iq.data : null, { follows: f, league: st.league });
  if (!fy) return nothing;
  const stories = st.allStories ? fy.stories.slice(0, 20) : fy.stories.slice(0, FY_STORIES);
  const inj = fy.injuries || []; const injRows = st.allInjuries ? inj : inj.slice(0, FY_INJURIES);
  if (!stories.length && !injRows.length) return nothing;
  return html`<section class="nw-fy" aria-label="For you">
    ${ui.followingSection('For you', fy.stories.length > FY_STORIES ? { action: { label: st.allStories ? 'Show less' : 'See all', onClick: () => { st.allStories = !st.allStories; app.update(); } } } : {})}
    ${stories.length ? html`<section class="card" aria-label="Stories for you">${stories.map((s) => key(s.id, ui.followStory({ headline: s.headline, image: s.image, team: s.team, tag: s.tagText, when: s.whenText, href: s.href })))}</section>` : nothing}
    ${injRows.length ? html`<h3 class="nw-fy-h">Injuries on your teams</h3>
      <section class="card" aria-label="Injuries on your teams">${injRows.map((i) => key(i.key, ui.followInjury({ player: i.player, team: i.team, detail: i.detail, status: i.statusText, severe: i.severe, ret: i.returnText, href: i.href })))}
        ${inj.length > FY_INJURIES ? html`<button type="button" class="fw-more" @click=${() => { st.allInjuries = !st.allInjuries; app.update(); }}>${st.allInjuries ? 'Show less' : 'Show all ' + inj.length}</button>` : nothing}</section>` : nothing}
    ${latest ? html`<h2 class="nw-fy-l">Latest</h2>` : nothing}
  </section>`;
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
      injury: p && (i.status || i.kindText) ? { statusText: i.status || i.kindText, severity: (i.severity || 0) >= 4 || /^out/i.test(i.status || '') ? 3 : 1,
        line: i.source === 'report' ? [i.description, i.returnText ? 'until ' + i.returnText : null].filter(Boolean).join(', ') || null : null } : null,
    }));
  });
  return html`<div class="nw-cards">${ui.card({ title: 'Injuries', flush: true, body: html`<div class="ir-l">${rows}</div>` })}</div>`;
}

function recruiting(m, max = 41) {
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
    ${arts.length ? html`<div class="nw-gap"></div>${articleList(arts, { max })}` : nothing}`;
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
  else if (sec === 'latest') body = html`${forYouBlock(m, app)}${articleList(byLeague(m.latest))}`;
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

/* ---------- round 5, stream K: News left the bottom bar ----------
   newsSection(key, league, app): one News section drawn inside another tab. Following's News tab: 'foryou' (stories on
   followed teams and players, then injuries on followed teams). Stats: 'latest' (league news), 'injuries', 'recruiting'.
   league: the pill of the tab it sits in. Articles open as before (#article/...), and Back returns to that tab. */
export function newsSection(sec, league, app) {
  const q = query('newsFeed');
  const m = q.data && q.data.feeds ? newsModel(q.data) : null;
  if (!m) return q.status === 'error' ? ui.empty('News could not load') : ui.skeleton('list', 6);
  const saved = st.league; st.league = league || 'all';
  let body;
  try {
    if (sec === 'foryou') { const fy = forYouBlock(m, app, false); body = fy === nothing ? ui.empty('No news on the teams and players you follow yet') : fy; }
    else if (sec === 'injuries') body = injuries(m);
    else if (sec === 'recruiting') body = recruiting(m, 3);   // on Stats' Recruits: commitments and the three newest stories, then the rankings
    else body = articleList(byLeague(m.latest));
  } finally { st.league = saved; }
  return html`<div class="nw nw--in" data-section=${sec}><div class="nw-body" data-key=${MODEL_KEY[sec] || sec}>${body}</div></div>`;
}
