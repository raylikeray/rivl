/* Recruit page (#recruit/<boys|girls>/<year>/<slug>), in FotMob's player page language: band with the photo, name and
   a chip with the class and rank; Profile (facts, commitment with the school's logo, top schools) and Rankings (the
   board around the recruit, teammates committed to the same school). The band takes the committed school's colour. */
import { html, nothing } from '../core/html.js';
import { query, peek } from '../core/data.js';
import { hasRecruit, toggleRecruit } from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import { recruits as recruitsModel } from '../models/stats.js';
import { loadingPage, errorPage } from './player.js';
import { presetRecruitClass } from './league.js';

const idOf = (p) => `${p.gender}-${p.year}-${p.slug}`;

export function title(route) {
  const e = route.params && route.params.slug ? peek('recruit', idOf(route.params)) : null;
  const r = e && e.data && e.data.recruit;
  return (r && (r.name && r.name.full ? r.name.full : r.name)) || 'Recruit';
}

/* one model per answer: the stats model shapes recruit rows */
const cache = new WeakMap();
function model(a) {
  let m = cache.get(a);
  if (m) return m;
  const shape = (rows) => recruitsModel({ rows, gender: a.gender, genderLabel: a.genderLabel, cls: a.cls }).rows;
  m = { me: shape([a.recruit])[0], around: shape([a.recruit, ...(a.around || [])]), same: shape(a.sameSchool || []), genderLabel: a.genderLabel, cls: a.cls,
    source: a.source && a.source.name ? a.source.name : null, rankBasis: a.rankBasis || null };
  cache.set(a, m);
  return m;
}

const face = (r) => ({ name: { full: r.name, initials: r.initials }, photo: r.photo, jersey: null });

function profile(m) {
  const r = m.me;
  const c = r.commitment;
  return html`
    ${ui.card({ body: ui.factsGrid([
      { label: 'Height', value: r.heightText },
      { label: 'Position', value: r.position },
      { label: 'Weight', value: r.weightText },
      { label: 'Class', value: m.cls },
      { label: 'Rank', value: r.rankText ? 'No. ' + r.rankText : null },
      { label: 'Position rank', value: r.positionRankText },
      { label: 'Consensus rank', value: r.consensusRankText },
      ...r.services.map((x) => ({ label: x.name + (x.rankText ? ' rank' : ' rating'), value: x.rankText || x.ratingText })),
      { label: 'High school', value: r.school },
      { label: 'Hometown', value: r.hometown },
      { label: 'Club', value: r.club },
    ]) })}
    ${c ? ui.card({ title: 'Committed', aside: c.dayText, body: ui.commitCard({ name: c.name, team: c.team, logoSrc: c.logo, flip: c.flip, href: c.href,
        line: [m.genderLabel === 'Girls' ? "Women's college" : "Men's college", c.dayText ? 'since ' + c.dayText : null].filter(Boolean).join(', ') }) })
      : ui.card({ title: r.schoolsKind || 'Offers', aside: r.statusText, flush: !!r.schools.length,
        /* every school gets a mark (its logo, or its letter) so the names line up with no empty indent */
        body: r.schools.length ? r.schools.map((s) => ui.listRow({ lead: null, title: html`<span class="rc-s">${ui.schoolMark({ logo: s.logo, name: s.name }, 'row')}<span>${s.name}</span></span>`, href: s.href }))
          : ui.empty('No offers listed yet') })}
    ${r.sourceRankText ? html`<p class="pf-note">${r.sourceRankText}</p>` : nothing}
    ${m.source ? html`<p class="pf-note">Rankings from ${m.source}</p>` : nothing}`;
}

const boardRow = (x, me) => ui.listRow({ rank: x.rankText, lead: { player: face(x) }, title: x.name, href: x === me ? null : x.href,
  sub: [x.position, x.heightText, x.school].filter(Boolean).join(', '),
  trail: ui.commitLine(x) });

function rankings(m) {
  const me = m.me;
  /* round 6 AD: the class card opens the Recruits section of the college league (boys: NCAAM, girls: NCAAW) on this class */
  const lk = m.genderLabel === 'Girls' ? 'ncaaw' : 'ncaam';
  presetRecruitClass(lk, m.cls);
  return html`
    ${ui.card({ title: `${m.genderLabel} class of ${m.cls}`, href: `#league/${lk}/recruits`, flush: true, body: m.around.map((x) => (x.id === me.id ? html`<div class="row-me">${boardRow(x, x)}</div>` : boardRow(x, me))) })}
    ${m.same.length ? ui.card({ title: 'Also committed to ' + me.commitment.name, flush: true, body: m.same.map((x) => boardRow(x, me)) }) : nothing}
    ${m.rankBasis ? html`<p class="pf-note">${m.rankBasis}</p>` : nothing}`;
}

export function view(route, app) {
  const back = () => app.back();
  const q = query('recruit', idOf(route.params));
  if (!q.data) return q.status === 'error' ? errorPage(back, 'This recruit could not be loaded') : loadingPage(back);
  if (!q.data.recruit) return errorPage(back, 'No recruit found');
  const m = model(q.data);
  const r = m.me;
  const sel = app.getState('section') === 'rankings' ? 'rankings' : 'profile';
  const tabs = [{ key: 'profile', label: 'Profile' }, { key: 'rankings', label: 'Rankings' }];
  const c = r.commitment;
  const chipText = [r.rankText ? 'No. ' + r.rankText : null, `Class of ${m.cls}`].filter(Boolean).join(', ');
  const header = ui.bandShell({
    team: c && c.team ? c.team : null, title: r.name, back, tabs, selected: sel,
    following: hasRecruit(r.id), onFollow: () => { toggleRecruit(r.id); app.update(); },
    onPick: (k) => { app.setState({ section: k }); app.update(); },
    small: ui.avatar(face(r), null, 'xs'),
    ident: html`<span class="band-av">${ui.avatar(face(r), null, 'l', { ring: true })}</span><div class="band-t"><h1 class="band-name">${r.name}</h1>
      <p class="band-chip">${c ? ui.logo(c.team || { logo: c.logo }, 'xs', { onTeam: true }) : nothing}<span>${chipText}</span></p></div>`,
  });
  return html`<div class="pf">${header}<div class="stack">${sel === 'rankings' ? rankings(m) : profile(m)}</div></div>`;
}
