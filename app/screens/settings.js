/* Settings (#settings[/<cat>]), behind the gear at the top of Games. FotMob's More page: one card per setting, icon
   left, title and the current choice under it, the choices in the card. Theme, default league, follows (with remove),
   alerts, clip quality, hide scores, and the profile header option A / B / C (temporary, for Ray's review).
   Model: models/settings.js. Writes go through core/prefs.js and core/follows.js, which repaint the app. */
import { html, nothing, key } from '../core/html.js';
import { query, peek } from '../core/data.js';
import * as prefs from '../core/prefs.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import { settings as settingsModel } from '../models/settings.js';
import * as design from '../core/design.js';

export const title = 'Settings';

const HEADERS = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }];
const ICON = { look: 'theme', league: 'ball', following: 'star', alerts: 'bell', video: 'watch', scores: 'eye', about: 'info' };
const CAT = { follows: 'following', following: 'following', theme: 'look', look: 'look', league: 'league', alerts: 'alerts', video: 'video', clips: 'video', scores: 'scores' };

/* team objects to name followed teams: the standings answers already cached (no extra load for a settings page) */
function knownTeams() {
  const out = [];
  ['nba', 'wnba', 'ncaam', 'ncaaw'].forEach((lk) => {
    const q = query('standings', lk);
    if (q.data && q.data.groups) q.data.groups.forEach((g) => (g.rows || []).forEach((r) => { if (r.team) out.push(r.team); }));
  });
  /* and every team on the Games answer already cached (colleges outside the standings tables) */
  const t = peek('today', {}); ((t && t.leagues) || []).forEach((l) => (l.games || []).forEach((g) => { [g.home, g.away].forEach((x) => { if (x && x.id && x.abbr) out.push(x); }); }));
  return out;
}

function remove(r) {
  if (r.kind === 'team') follows.toggleTeam(r.league, r.id);
  else if (r.kind === 'player') follows.togglePlayer({ lk: r.league, id: r.id });
  else if (r.kind === 'club') follows.toggleClub(r.id);
}

function choiceCard(sec, onPick, extra = {}) {
  const cur = sec.choices.find((c) => c.selected);
  return ui.setCard({ icon: ICON[sec.key], title: sec.label, sub: cur ? cur.label : null, id: 'set-' + sec.key,
    body: html`<div role="radiogroup" aria-label=${sec.label}>${sec.choices.map((c) => key(c.key, ui.checkRow({ label: c.label, sub: extra.subs ? c.body : null, on: c.selected, name: sec.key, onPick: () => onPick(c.key) })))}</div>` });
}

function followingCard(sec) {
  const lead = (row, kind) => (kind === 'player' ? { player: { name: { full: row.name || '' }, photo: row.photo, jersey: null }, team: null } : { team: { logo: row.logo, name: row.name } });
  return ui.setCard({ icon: ICON.following, title: sec.label, sub: sec.summary, id: 'set-following',
    body: sec.empty ? html`<p class="set-about">Follow teams and players from their pages</p>` : html`${sec.groups.map((g) => key(g.league, html`
      <p class="set-grp">${g.label}</p>
      ${g.teams.map((t) => key('t' + t.id, ui.listRow({ lead: lead(t, 'team'), title: t.name || t.leagueLabel, sub: t.name ? t.leagueLabel : null,
        trail: ui.followButton({ following: true, kind: 'list', name: t.name || t.leagueLabel, onToggle: (e) => { e.preventDefault(); remove(t.remove); } }) })))}
      ${g.players.map((p) => key('p' + p.id, ui.listRow({ lead: lead(p, 'player'), title: p.name, sub: [p.teamText, p.leagueLabel].filter(Boolean).join(', '),
        trail: ui.followButton({ following: true, kind: 'list', name: p.name, onToggle: (e) => { e.preventDefault(); remove(p.remove); } }) })))}`))}` });
}

function alertsCard(sec) {
  if (!sec) return ui.setCard({ icon: ICON.alerts, title: 'Alerts', sub: 'Off on this device', id: 'set-alerts' });
  return ui.setCard({ icon: ICON.alerts, title: sec.label, sub: sec.master.on ? 'On' : 'Off', id: 'set-alerts',
    body: html`${ui.toggle({ label: sec.master.label, on: sec.master.on })}${sec.switches.map((s) => ui.toggle({ label: s.label, sub: s.body, on: s.on }))}` });
}

export function view(route, app) {
  const p = prefs.all();
  const m = settingsModel({ theme: p.theme, prefs: p, follows: { teams: follows.teams(), players: follows.players(), clubs: follows.clubs() }, alerts: null },
    { teams: knownTeams(), clubs: (query('unrivaled').data || {}).clubs || [] });
  const sec = (k) => m.sections.find((s) => s.key === k);
  const scores = sec('scores'), about = sec('about');
  const want = CAT[route.params.cat];
  if (want) requestAnimationFrame(() => { const el = document.getElementById('set-' + want); if (el && !el.dataset.seen) { el.dataset.seen = '1'; el.scrollIntoView({ block: 'start' }); } });
  return html`<div class="pg pg--set">
    <header class="ph"><div class="nav">${ui.iconButton({ icon: 'back', label: 'Back', onClick: () => app.back() })}</div>
    <h1 class="ph-title">Settings</h1></header>
    <div class="stack">
      ${ui.setCard({ icon: 'history', title: 'Design', sub: 'New RIVL is on', id: 'set-design',
        body: html`<div>${ui.linkRow({ label: 'Use the old RIVL', sub: 'Your follows and theme come along', onClick: () => design.useOld() })}</div>` })}
      ${choiceCard(sec('look'), (k) => prefs.set('theme', k))}
      ${choiceCard(sec('league'), (k) => prefs.set('league', k))}
      ${followingCard(sec('following'))}
      ${alertsCard(sec('alerts'))}
      ${choiceCard(sec('video'), (k) => prefs.set('clipSharp', k), { subs: true })}
      ${ui.setCard({ icon: ICON.scores, title: scores.label, sub: scores.switches[0].on ? 'Scores hidden' : 'Scores shown', id: 'set-scores',
        body: ui.toggle({ label: scores.switches[0].label, on: scores.switches[0].on, onToggle: (e) => prefs.set('hideScores', e.target.checked) }) })}
      ${ui.setCard({ icon: 'sliders', title: 'Profile header (review)', sub: `Option ${String(p.hdr || 'a').toUpperCase()}`, id: 'set-header',
        body: ui.segmented({ items: HEADERS, selected: p.hdr || 'a', label: 'Profile header', onPick: (k) => prefs.set('hdr', k) }) })}
      ${ui.setCard({ icon: ICON.about, title: about.label, id: 'set-about', body: html`<p class="set-about">${about.body}</p>` })}
    </div></div>`;
}
