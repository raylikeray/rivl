/* Stats tab root: FotMob's league Stats and Table pages for every league at once.
   Large title "Stats", the league pill row, text tabs Leaders / Standings / Recruits.
     Leaders, All: one Top players card per league (No. 1 scorer with photo, top 3 in points, rebounds, assists).
     Leaders, a league: per game / totals switch and the season dropdown, then one card per category (top 3, See all).
     #stats/<lk>/<stat>: the full list for one category, with every category as text tabs.
     Standings: Short / Full / Form, the zone bar and legend; college conferences and the AP and Coaches polls.
     Recruits: Boys / Girls, the class dropdown, FotMob list rows (photo, rank, position, height, school, commitment).
   Data: query() from core/data.js; models in models/stats.js. Live and fixture answers take the same path. */
import { html, nothing, key } from '../core/html.js';
import { query, later, refresh } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { pillOf as leaguePill } from '../models/util.js';
import { newsSection } from './news.js';
import { standingsBoard } from '../models/standings.js';
import { statsPills, leadersAll, leaderBoard, standings as standingsModel, recruits as recruitsModel } from '../models/stats.js';

export const title = 'Stats';

const LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
const BOARDS = ['pts', 'reb', 'ast'];
const BOARD_WORDS = { pts: 'Points', reb: 'Rebounds', ast: 'Assists' };
/* round 5 K: News left the bottom bar; league news, league injuries and recruiting news live here (screens/news.js newsSection) */
const SECTIONS = [{ key: 'leaders', label: 'Leaders' }, { key: 'standings', label: 'Standings' }, { key: 'injuries', label: 'Injuries' }, { key: 'news', label: 'News' }, { key: 'recruits', label: 'Recruits' }];
const VIEWS = [{ key: 'short', label: 'Short' }, { key: 'full', label: 'Full' }, { key: 'form', label: 'Form' }];
const GIRLS = { wnba: true, ncaaw: true, unrivaled: true };
/* leagues whose headshots are clean transparent cut-outs (ESPN's NBA and WNBA); the rest show a circle crop */
const CUTOUT = { nba: true, wnba: true };

/* screen state: kept while the tab root lives (FotMob keeps a tab where it was left) */
const S = { lastRoute: null, section: 'leaders', view: 'short', mode: 'perGame', season: {}, group: {}, college: {}, gender: null, cls: {}, lastLeague: null, sbMode: {} };

const pillOf = (route) => route.params.league || 'all';
const isCollege = (lk) => lk === 'ncaam' || lk === 'ncaaw';
const shortSeason = (t) => { const m = /\d{4}(-\d{2})?/.exec(t || ''); return m ? m[0] : null; };
/* minor 8: one format per stat. Per game always one decimal ("2.0" beside "2.2"), percentages one decimal with the sign,
   totals and season counts (double-doubles, triple-doubles) whole numbers. A feed that sends the figure as text
   ("2") is read as a number first. */
const COUNT = { dd: true, td: true };
const PCT = { fgPct: true, tpPct: true, ftPct: true };
const num = (v) => (typeof v === 'number' ? v : v == null ? NaN : parseFloat(String(v).replace(/,/g, '')));
function val(r, stat, mode) {
  const pct = PCT[stat] || /%/.test(r.valueText || '');
  const n = pct && /%/.test(r.valueText || '') ? num(r.valueText) : Number.isFinite(num(r.value)) ? num(r.value) : num(r.valueText);
  if (!Number.isFinite(n)) return r.valueText || '-';
  if (pct) return n.toFixed(1) + '%';
  if (COUNT[stat] || mode === 'totals') return Math.round(n).toLocaleString('en-US');
  return n.toFixed(1);
}

/* a model player as the kit's face components want it */
const P = (p) => (p ? { name: { full: p.name, first: p.first, last: p.last || p.name, suffix: null, short: p.short }, photo: p.photo, jersey: p.number } : { name: { full: '' }, photo: null });

function loadingCard(title, mark = null) {
  return ui.card({ title, mark, flush: true, body: ui.skeleton('list', 3) });
}
const errorCard = (title, text, mark = null) => ui.card({ title, mark, body: ui.empty(text) });

/* ================================================================ Leaders */
function leadersOpts(lk, stat, extra) {
  const o = { stat };
  const yr = S.season[lk];
  if (yr) o.season = yr;
  if (extra && extra.mode === 'totals') o.mode = 'totals';
  return o;
}

function leadersAllView(app) {
  const answers = [];
  let loading = false;
  /* round 5: the first league is asked for now; the others (and Unrivaled) load when the browser is idle, one at a time,
     and each card appears as its league arrives. Answers kept from the last visit draw at once (core/data.js). */
  /* a league's card is drawn once all three of its lists are in (or have failed), so it never grows a column at a time */
  LEAGUES.forEach((lk, i) => {
    const qs = BOARDS.map((k) => (i === 0 ? query : later)('leaders', lk, { stat: k }));
    if (qs.some((q) => !q.data && q.status === 'loading')) { loading = true; return; }
    qs.forEach((q) => { if (q.data) answers.push(q.data); });
  });
  const u = later('unrivaled');
  const m = leadersAll(answers, { unrivaled: u.data || null });
  const cards = m.cards.filter((c) => !c.empty);
  return html`${cards.map((c) => key(c.league, ui.topPlayers({
    title: c.label, mark: ui.leagueMark(c.league), aside: shortSeason(c.seasonText), href: c.href,
    cards: c.boards.filter((b) => b.rows.length).map((b) => {
      const [f, ...rest] = b.rows;
      return { label: `${b.label} per game`, photo: CUTOUT[c.league] ? 'cutout' : 'circle', href: app.href('stats', { league: c.league, cat: b.key }),
        first: { player: P(f.player), team: f.team, value: val(f, b.key), href: f.href },
        rest: rest.slice(0, 2).map((r) => ({ player: P(r.player), team: r.team, value: val(r, b.key), href: r.href })) };
    }),
  })))}${loading || u.status === 'loading' ? loadingCard('Leaders') : nothing}
  ${!loading && !cards.length ? errorCard('Leaders', 'No leaders yet') : nothing}`;
}

/* every category's per-game answer for one league and season; in totals mode, the totals answer where the feed has one */
function categoryBoard(lk, stat) {
  const per = query('leaders', lk, leadersOpts(lk, stat));
  if (!per.data) return { status: per.status, board: null };
  const pm = leaderBoard(per.data);
  const totalsOk = pm.modes.some((x) => x.key === 'totals' && x.available);
  if (S.mode === 'totals' && totalsOk) {
    const tot = query('leaders', lk, leadersOpts(lk, stat, { mode: 'totals' }));
    if (!tot.data) return { status: tot.status, board: null, per: pm };
    return { status: tot.status, board: leaderBoard(tot.data, { mode: 'totals' }), per: pm, totals: true };
  }
  return { status: per.status, board: pm, per: pm, perGameOnly: S.mode === 'totals' && !totalsOk };
}

const rowFace = (r, i, b, { top = true, lined = false } = {}) => ui.statRow({ lined, compact: !lined, rank: lined ? r.rankText : null, player: P(r.player), team: r.team, title: r.player ? r.player.name : '',
  sub: lined ? [r.teamText, r.gamesText].filter(Boolean).join(', ') : null, value: val(r, b.stat.key, b.mode), top: top && i === 0, href: r.href });

function seasonTools(lk, base, app) {
  const modes = [{ key: 'perGame', label: 'Per game' }, { key: 'totals', label: 'Totals' }];
  const anyTotals = base && base.modes.some((x) => x.key === 'totals' && x.available);
  return ui.toolRow(
    lk === 'unrivaled' ? null : ui.segmented({ items: anyTotals || lk !== 'unrivaled' ? modes : modes.slice(0, 1), selected: S.mode, label: 'Figures',
      onPick: (v) => { S.mode = v; app.update(); } }),
    base && base.seasons.length > 1 ? ui.menuPill({ label: 'Season', value: String(S.season[lk] || base.seasons[0].year),
      options: base.seasons.map((s) => ({ key: String(s.year), label: s.label })),
      onPick: (v) => { const yr = +v; S.season[lk] = yr === base.seasons[0].year ? null : yr; app.update(); } }) : null,
  );
}

function leadersLeagueView(lk, app) {
  if (lk === 'unrivaled') return unrivaledLeaders(app);
  const first = query('leaders', lk, leadersOpts(lk, 'pts'));
  const base = first.data ? leaderBoard(first.data) : null;
  /* while the first list loads the titles are still the words ("Points"), never the raw keys (r3 b) */
  const defs = (window.RV && RV.stats && RV.stats.defs ? RV.stats.defs() : []);
  const stats = base && base.tabs.length ? base.tabs : BOARDS.map((k) => Object.assign({ key: k, label: k.toUpperCase(), long: BOARD_WORDS[k] || k }, defs.find((d) => d.key === k && d.long && d.long !== k) || {}));
  const mark = ui.leagueMark(lk);
  return html`${seasonTools(lk, base, app)}
    ${base && base.error && base.empty ? errorCard(base.label || 'Leaders', base.error.message || 'No leaders for this season', mark) : nothing}
    ${stats.map((s) => key(s.key, (() => {
      const b = categoryBoard(lk, s.key);
      const titleText = s.long || s.label;
      /* a list the feed does not have for this season or mode says so, instead of leaving the page blank */
      if (!b.board) return b.status === 'error' ? errorCard(titleText, S.mode === 'totals' ? 'No season totals for this season' : 'No list for this season') : loadingCard(titleText);
      if (b.board.empty) return errorCard(titleText, 'No qualified players yet');
      const unit = b.board.mode === 'totals' ? 'Season totals' : b.perGameOnly ? 'Per game only' : (b.board.rows[0] && b.board.rows[0].unitText) || s.label;
      return ui.card({ title: titleText, aside: unit, href: app.href('stats', { league: lk, cat: s.key }), flush: true,
        body: html`${b.board.rows.slice(0, 3).map((r, i) => rowFace(r, i, b.board || b))}` });
    })()))}`;
}

function unrivaledLeaders(app) {
  const u = query('unrivaled');
  if (!u.data) return u.status === 'error' ? errorCard('Unrivaled', 'Unrivaled did not load') : loadingCard('Unrivaled');
  return html`${BOARDS.map((k) => {
    const b = leaderBoard(u.data, { stat: k });
    if (b.empty) return nothing;
    return key(k, ui.card({ title: b.stat.long || k, aside: shortSeason(b.seasonText), href: app.href('stats', { league: 'unrivaled', cat: k }), flush: true,
      body: html`${b.rows.slice(0, 3).map((r, i) => rowFace(r, i, b.board || b))}` }));
  })}`;
}

/* #stats/<lk>/<stat>: the whole list, FotMob's player stats page */
function fullList(lk, stat, app) {
  let b;
  if (lk === 'unrivaled') {
    const u = query('unrivaled');
    b = u.data ? leaderBoard(u.data, { stat }) : null;
    if (!b) return u.status === 'error' ? errorCard('Unrivaled', 'Unrivaled did not load') : loadingCard('Leaders');
  } else {
    const r = categoryBoard(lk, stat);
    b = r.board;
    if (!b) return r.status === 'error' ? errorCard('Leaders', 'Leaders did not load') : loadingCard('Leaders');
    b = Object.assign({}, b, { perGameOnly: r.perGameOnly });
  }
  const tabs = b.tabs && b.tabs.length ? b.tabs : BOARDS.map((k) => ({ key: k, label: k.toUpperCase() }));
  const pick = (k) => app.navigate(app.href('stats', { league: lk, cat: k }), { replace: true });
  const unit = b.mode === 'totals' ? 'Season totals' : b.perGameOnly ? 'Per game only' : (b.rows[0] && b.rows[0].unitText) || null;
  const first = lk === 'unrivaled' ? null : query('leaders', lk, leadersOpts(lk, 'pts')).data;
  return html`
    ${lk === 'unrivaled' ? nothing : seasonTools(lk, first ? leaderBoard(first) : null, app)}
    <section class="card card--flush" aria-label=${b.stat.long || b.stat.label}>
      ${ui.tabRow(tabs.map((t) => ({ key: t.key, label: t.long || t.label })), b.stat.key, { onPick: pick, label: 'Categories' })}
      <div class="card-h"><span class="card-mark">${ui.leagueMark(lk)}</span><h2 class="card-t">${[b.label, shortSeason(b.seasonText)].filter(Boolean).join(' ')}</h2>${unit ? html`<span class="card-aside">${unit}</span>` : nothing}</div>
      ${b.empty ? ui.empty(b.error && b.error.message ? b.error.message : 'No qualified players yet') : b.rows.map((r, i) => key((r.player && r.player.id) || i, rowFace(r, i, b, { lined: true })))}
      ${ui.footNote([b.qualifierText, b.totalsBasis].filter(Boolean).join('. ') || null)}
    </section>`;
}

/* ================================================================ Standings */
function pollCard(poll, app, { limit = null, href = null, lk } = {}) {
  const rows = limit ? poll.rows.slice(0, limit) : poll.rows;
  return ui.card({ title: poll.label, mark: ui.leagueMark(lk), aside: poll.weekText, href, flush: true,
    body: html`${rows.map((r) => key(r.rank + ':' + (r.team && r.team.id), ui.listRow({ rank: r.rankText, lead: { team: r.team }, title: r.team ? r.team.name : '',
      sub: [r.recordText, r.firstVotesText ? r.firstVotesText.replace(/[()]/g, '') + ' first-place votes' : null].filter(Boolean).join(', '),   // the current record (Games and the team page print the same)
      trail: html`<span class=${'pl-tr' + (r.trend ? ' is-' + r.trend : '')}>${r.trendText || ''}</span><span class="pl-pts">${r.pointsText || ''}</span>`, href: r.href })))}
      ${limit && poll.rows.length > limit && href ? ui.seeAll({ href }) : nothing}` });
}

/* Form: each shown team's last five results, from its ESPN schedule (RV.teamForm), asked only while Form is open */
function formsFor(lk, ids) {
  const out = {};
  ids.forEach((id) => {
    const q = query('teamForm', lk, id);
    if (q.data) out[id] = q.data.available === false ? { available: false } : { results: (q.data.results || []).map((r) => ({ letter: r.letter, won: r.won, score: r.score, gameId: r.gameId })) };
    else out[id] = q.status === 'error' ? { available: false } : { loading: true };
  });
  return out;
}
const idsOf = (groups) => groups.flatMap((g) => (g.rows || []).map((r) => r.team && r.team.id).filter(Boolean));

function tableCard(m, g, { lk, legend = true, title = null, aside = null }) {
  /* Form whose every schedule failed: one plain line instead of a column of "Not available" */
  const noForm = S.view === 'form' && g.rows.length && g.rows.every((r) => r.formState === 'none');
  return ui.card({ title: title || g.name, mark: ui.leagueMark(lk), aside: aside || (m.final ? m.seasonText : m.seasonText ? shortSeason(m.seasonText) : null), flush: true,
    body: noForm ? ui.empty('Form not available')
      : html`${ui.standings({ rows: g.rows, view: S.view, columns: m.columns[S.view], caption: g.name })}${legend && m.legend.length && S.view !== 'form' ? ui.legend(m.legend) : nothing}` });
}

function standingsLeague(lk, app, { compact = false } = {}) {
  const q = lk === 'unrivaled' ? query('unrivaled') : query('standings', lk);
  const label = lk === 'unrivaled' ? 'Unrivaled' : { nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college" }[lk];
  const fn = lk === 'unrivaled' ? 'unrivaled' : 'standings';
  const failCard = () => ui.card({ title: label, mark: ui.leagueMark(lk), body: ui.failNote({ text: 'Standings did not load', busy: !!q.promise, onRetry: () => { refresh((e) => e.fn === fn); app.update(); } }) });
  if (!q.data) return q.status === 'error' ? failCard() : loadingCard(label, ui.leagueMark(lk));
  const base = standingsModel(q.data, { view: S.view });
  if (lk === 'unrivaled' && !base.groups.length) {
    /* before the first result there is no table: the clubs, unnumbered, and when the season starts */
    const start = q.data.hub && q.data.hub.nextNight && q.data.hub.nextNight.day ? q.data.hub.nextNight.day.date || q.data.hub.nextNight.day.day : null;
    return base.clubs.length ? ui.card({ title: 'Unrivaled clubs', mark: ui.leagueMark(lk), aside: start ? 'Starts ' + start : shortSeason(base.seasonText), href: '#unr', flush: true,
      body: html`${base.clubs.slice().sort((a, b) => String(a.team && a.team.name).localeCompare(String(b.team && b.team.name))).map((c) => ui.listRow({ lead: { team: c.team }, title: c.team ? c.team.name : '', trail: c.recordText || '0-0', href: '#unr/club/' + (c.team && c.team.id) }))}` }) : nothing;
  }
  /* college Form: one conference at a time (each team's schedule is its own request) */
  const formGroup = S.view === 'form' && isCollege(lk) && !compact && (S.group[lk] || 'all') === 'all' ? ((base.groups.find((g) => g.followed) || base.groups[0] || {}).id || null) : null;
  const formIds = S.view === 'form' && lk !== 'unrivaled' && !(isCollege(lk) && compact)
    ? idsOf(isCollege(lk) ? base.groups.filter((g) => g.id === (formGroup || S.group[lk])) : base.groups) : [];
  const forms = formIds.length ? formsFor(lk, formIds) : null;
  /* formsKey: the model is memoised by its options' printed values, so the answers in hand are spelled out */
  const m = forms ? standingsModel(q.data, { view: S.view, forms, formsKey: JSON.stringify(forms) }) : base;
  if (isCollege(lk)) {
    const polls = m.rankings.polls;
    const mode = compact ? 'conf' : S.college[lk] || 'conf';
    if (compact) {
      return polls[0] ? pollCard(polls[0], app, { lk, limit: 10, href: app.href('stats', { league: lk }) }) : nothing;
    }
    const pills = [{ key: 'conf', label: 'Conferences' }, ...polls.map((p) => ({ key: p.key, label: p.label }))];
    const sel = pills.some((p) => p.key === mode) ? mode : 'conf';
    if (sel !== 'conf') {
      const poll = polls.find((p) => p.key === sel);
      return html`${ui.choicePills(pills, sel, (k) => { S.college[lk] = k; app.update(); }, 'Table')}${pollCard(poll, app, { lk })}`;
    }
    const gsel = formGroup || S.group[lk] || 'all';
    const shown = gsel === 'all' ? m.groups : m.groups.filter((g) => g.id === gsel);
    return html`${ui.choicePills(pills, sel, (k) => { S.college[lk] = k; app.update(); }, 'Table')}
      ${ui.toolRow(ui.segmented({ items: VIEWS, selected: S.view, label: 'Table view', onPick: (v) => { S.view = v; app.update(); } }),
        ui.menuPill({ label: 'Conference', value: gsel, options: [...(S.view === 'form' ? [] : [{ key: 'all', label: 'All conferences', short: 'All' }]), ...m.groups.map((g) => ({ key: g.id, label: g.name, short: g.abbr || null }))],
          onPick: (v) => { S.group[lk] = v; app.update(); } }))}
      ${S.view === 'short' ? collegeBoard(q.data, shown) : shown.filter((g) => g.rows.length).map((g) => key(g.id, tableCard(m, g, { lk })))}`;
  }
  /* round 5, stream M: the Short view is Sofascore's board (Conferences / Divisions / League pills, followed teams green) */
  if (S.view === 'short' && lk !== 'unrivaled' && m.groups.length) return proBoard(lk, q.data, app, compact);
  return html`${m.groups.filter((g) => g.rows.length).map((g) => key(g.id, tableCard(m, g, { lk, title: lk === 'unrivaled' ? 'Unrivaled' : compact ? `${label}, ${g.name.replace(/ Conference$/, '')}` : g.name })))}
    ${!m.groups.length ? (m.feedError ? failCard() : errorCard(label, m.emptyText || 'No standings yet', ui.leagueMark(lk))) : nothing}`;
}

/* Sofascore's board on Stats (round 5, stream M) */
function proBoard(lk, data, app, compact) {
  const b = standingsBoard(data, { mode: S.sbMode[lk] });
  if (compact) {
    return html`<div class="lg-sub" data-league=${lk}>${ui.leagueMark(lk, 'league')}<h2 class="lg-sub-t">${{ nba: 'NBA', wnba: 'WNBA' }[lk]}</h2></div>${ui.standingsBoard({ board: b, followedHi: true, pills: false })}`;
  }
  return ui.standingsBoard({ board: b, followedHi: true, onMode: (k) => { S.sbMode[lk] = k; app.update(); } });
}
function collegeBoard(data, shown) {
  const b = standingsBoard(data, {});
  return ui.standingsBoard({ board: b, followedHi: true, pills: false, groups: shown.map((g) => b.groups.find((x) => x.id === g.id)).filter(Boolean) });
}

function standingsView(pill, app) {
  const seg = ui.segmented({ items: VIEWS, selected: S.view, label: 'Table view', onPick: (v) => { S.view = v; app.update(); } });
  if (pill === 'all') {
    return html`${ui.toolRow(seg)}${['nba', 'wnba', 'ncaam', 'ncaaw', 'unrivaled'].map((lk) => key(lk, standingsLeague(lk, app, { compact: true })))}`;
  }
  return html`${isCollege(pill) ? nothing : ui.toolRow(seg)}${standingsLeague(pill, app)}`;
}

/* ================================================================ Recruits */
function recruitsView(pill, app) {
  const gender = S.gender || (GIRLS[pill] ? 'girls' : 'boys');
  const opts = { gender };
  if (S.cls[gender]) opts.cls = S.cls[gender];
  const q = query('recruits', opts);
  const genders = [{ key: 'boys', label: 'Boys' }, { key: 'girls', label: 'Girls' }];
  const m = q.data ? recruitsModel(q.data) : null;
  const tools = ui.toolRow(ui.choicePills(genders, gender, (k) => { S.gender = k; app.update(); }, 'Recruits'),
    m && m.classes.length ? ui.menuPill({ label: 'Class', value: m.cls, options: m.classes, onPick: (v) => { S.cls[gender] = v; app.update(); } }) : null);
  if (!m) return html`${tools}${q.status === 'error' ? errorCard('Recruits', 'Recruits did not load') : loadingCard('Recruits')}`;
  return html`${tools}${ui.card({ title: `${m.genderLabel}, class of ${m.cls}`, aside: m.rows.length ? `${m.rows.length} players` : null, flush: true,
    body: html`${m.empty ? ui.empty('No rankings for this class yet') : m.rows.map((r) => key(r.id || r.rank + r.name, ui.statRow({
      rank: r.rankText, player: { name: { full: r.name }, photo: r.photo, jersey: null }, team: null, title: r.name,
      sub: [r.position, r.heightText, r.school].filter(Boolean).join(', '), href: r.href,
      value: ui.commitLine(r) })))}
      ${ui.footNote([m.sourceText, m.updatedText].filter(Boolean).join(', ') || null)}` })}`;
}

/* round 5, stream U: the league page and its brackets, from a league pill */
const BRACKETS = { nba: [['nba', 'Playoffs bracket'], ['nbacup', 'NBA Cup bracket']], ncaam: [['ncaam', 'Tournament bracket']], ncaaw: [['ncaaw', 'Tournament bracket']] };
function leagueLinks(lk) {
  return html`<div class="pills lgp-links" aria-label="League pages">
    <a class="pill" href=${'#league/' + lk}>${{ nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college" }[lk]} page</a>
    ${(BRACKETS[lk] || []).map(([ev, label]) => html`<a class="pill" href=${'#bracket/' + ev}>${label}</a>`)}</div>`;
}

/* ================================================================ page */
export function view(route, app) {
  const pill = pillOf(route);
  if (route !== S.lastRoute) {   // a new navigation (repaints keep the same route object)
    S.lastRoute = route;
    if (SECTIONS.some((x) => x.key === route.params.view)) S.section = route.params.view;
    if (route.params.cat) S.section = 'leaders';
  }
  if (S.lastLeague !== pill) {
    if (S.lastLeague !== null && S.gender && !route.params.cat) S.gender = null;
    /* the All page shows this season per game, so a See all from it opens that same list */
    if (S.lastLeague === 'all' && pill !== 'all') { S.season[pill] = null; S.mode = 'perGame'; }
    S.lastLeague = pill;
  }
  const cat = route.params.cat;
  /* colleges publish no injury reports: Injuries has no NCAAM or NCAAW pill (as News had) */
  const noInj = S.section === 'injuries' && /^ncaa/.test(pill);
  const pills = statsPills(pill).map((p) => ({ key: p.key, label: p.label, name: p.name })).filter((p) => !(S.section === 'injuries' && /^ncaa/.test(p.key)));
  const pickLeague = (k) => app.navigate(app.href('stats', { league: k === 'all' ? undefined : k }), { replace: true });
  const pickSection = (k) => { S.section = k; if (cat) app.navigate(app.href('stats', { league: pill === 'all' ? undefined : pill }), { replace: true }); else app.update(); };
  let body;
  if (cat && pill !== 'all' && S.section === 'leaders') body = fullList(pill, cat, app);
  else if (S.section === 'standings') body = standingsView(pill, app);
  else if (S.section === 'recruits') body = html`${newsSection('recruiting', 'all', app)}${recruitsView(pill, app)}`;
  else if (S.section === 'news') body = newsSection('latest', pill, app);
  else if (S.section === 'injuries') body = newsSection('injuries', noInj ? 'all' : pill, app);   // a college pick falls back to All here
  else body = pill === 'all' ? leadersAllView(app) : leadersLeagueView(pill, app);
  /* round 5: no Unrivaled pill. The WNBA pill shows WNBA, then Unrivaled under its own heading */
  if (pill === 'wnba' && !cat && (S.section === 'leaders' || S.section === 'standings')) {
    const u = S.section === 'standings' ? standingsLeague('unrivaled', app) : unrivaledLeaders(app);
    body = html`${body}<div class="lg-sub" data-league="unrivaled">${ui.leagueMark('unrivaled', 'league')}<h2 class="lg-sub-t">Unrivaled</h2></div>${u}`;
  }
  return html`<div class="pg pg--stats">
    ${ui.topBand({ title: 'Stats' })}
    ${ui.bandTabs(SECTIONS, S.section, { onPick: pickSection, label: 'Stats sections' })}
    <div class="stack">
      ${S.section === 'recruits' ? nothing : ui.leaguePills(pills, noInj ? 'all' : leaguePill(pill), pickLeague)}
      ${(S.section === 'leaders' || S.section === 'standings') && pill !== 'all' && !cat ? leagueLinks(pill) : nothing}
      ${cat && S.section === 'leaders' && pill !== 'all' ? html`<a class="crumb" href=${app.href('stats', { league: leaguePill(pill) })}>${ui.glyph('back', { cls: 'gly gly--s' })}All ${pill === 'unrivaled' ? 'WNBA and Unrivaled' : pills.find((p) => p.key === pill).name} leaders</a>` : nothing}
      ${body}
    </div></div>`;
}
