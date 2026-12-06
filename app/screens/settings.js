/* Settings (#settings[/<cat>]), behind the gear. Round 4 mockup section 13: grouped rows with coloured icons under
   Appearance, Games, Notifications, Following and About. Theme is a three-way choice in the card; Hide scores is a
   switch; Open Games on and Clip quality open a choice sheet; My teams and My players open Following; Use the old RIVL
   switches the design; Data sources opens a short sheet.
   Left out because nothing real stands behind them yet (models/settings.js `missing`): Text size, the four notification
   switches (the new app has no alerts yet; one row says so), Send feedback, Version.
   Model: models/settings.js. Writes go through core/prefs.js, which repaints the app. */
import { html } from '../core/html.js';
import * as prefs from '../core/prefs.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import { settings as settingsModel } from '../models/settings.js';
import { zone } from '../models/util.js';
import * as design from '../core/design.js';
import { openSheet } from '../ui/overlay.js';

export const title = 'Settings';

/* #settings/<cat> opens with that group in view (old links: follows, theme, league, alerts, clips, scores) */
const CAT = { follows: 'following', following: 'following', theme: 'look', look: 'look', league: 'games', scores: 'games', video: 'games', clips: 'games', alerts: 'alerts', about: 'about' };

function model() {
  const p = prefs.all();
  /* the follows RV answers with (the same list the Following tab draws), else storage */
  const f = window.RV && window.RV.follows ? window.RV.follows.all() : { teams: follows.teams(), players: follows.players(), clubs: follows.clubs() };
  return settingsModel({ theme: p.theme, prefs: p, follows: f, alerts: null }, { timeZone: zone() });
}

/* a choice sheet over the page: one option checked, a tap picks it and closes */
function choose(titleText, key, read) {
  let sheet = null;
  const paint = () => ui.choiceSheet({ title: titleText, items: read().choices.map((c) => ({ key: c.key, label: c.key === 'all' ? 'All leagues' : c.label, sub: c.body || null, on: c.selected })),
    onPick: (k) => { prefs.set(key, k); sheet.close(); }, onDone: () => sheet.close() });
  sheet = openSheet(paint, { label: titleText });
}
function sources(text) {
  let sheet = null;
  sheet = openSheet(() => ui.choiceSheet({ title: 'Data sources', note: text, onDone: () => sheet.close() }), { label: 'Data sources' });
}

export function view(route, app) {
  const m = model(); const g = m.groups;
  const want = CAT[route.params.cat];
  if (want) requestAnimationFrame(() => { const el = document.getElementById('set-' + want); if (el && !el.dataset.seen) { el.dataset.seen = '1'; el.scrollIntoView({ block: 'center' }); } });
  return html`<div class="pg pg--set2">
    <header class="set2-nav">${ui.iconButton({ icon: 'back', label: 'Back', onClick: () => app.back() })}<h1 class="set2-t">Settings</h1><span></span></header>

    ${ui.setGroup('Appearance', html`
      ${ui.setRow({ icon: 'moon', tone: 'indigo', title: 'Theme', sub: g.appearance.theme.label })}
      ${ui.setSegment({ items: g.appearance.theme.choices, selected: g.appearance.theme.value, label: 'Theme', onPick: (k) => prefs.set('theme', k) })}`, 'set-look')}

    ${ui.setGroup('Games', html`
      ${ui.setToggle({ icon: 'eyeoff', tone: 'orange', title: 'Hide scores', sub: 'Scores stay hidden until you tap a game', on: g.games.hideScores, id: 'set-scores', onToggle: (e) => prefs.set('hideScores', e.target.checked) })}
      ${ui.setRow({ icon: 'ball', tone: 'green', title: 'Open Games on', value: g.games.league.label, id: 'set-league', onClick: () => choose('Open Games on', 'league', () => model().groups.games.league) })}
      ${ui.setRow({ icon: 'video', tone: 'purple', title: 'Clip quality', value: g.games.clips.label, id: 'set-video', onClick: () => choose('Clip quality', 'clipSharp', () => model().groups.games.clips) })}
      ${g.games.timeZone ? ui.setRow({ icon: 'clock', tone: 'blue', title: 'Time zone', sub: 'Times follow your phone', value: g.games.timeZone.label, id: 'set-zone' }) : ''}`, 'set-games')}

    ${ui.setGroup('Notifications', html`
      ${ui.setRow({ icon: 'bell', tone: 'red', title: 'Game alerts', sub: g.notifications.available ? (g.notifications.on ? 'On' : 'Off') : g.notifications.note, value: g.notifications.available ? null : 'Off' })}`, 'set-alerts')}

    ${ui.setGroup('Following', html`
      ${ui.setRow({ icon: 'shield', tone: 'accent', title: 'My teams', value: g.following.teamsText, href: '#following/teams', id: 'set-teams' })}
      ${ui.setRow({ icon: 'user', tone: 'purple', title: 'My players', value: g.following.playersText, href: '#following/players', id: 'set-players' })}`, 'set-following')}

    ${ui.setGroup('About', html`
      <div id="set-design">${ui.setRow({ icon: 'undo', tone: 'grey', title: 'Use the old RIVL', sub: 'Your follows and theme come along', onClick: () => design.useOld() })}</div>
      ${ui.setRow({ icon: 'db', tone: 'teal', title: 'Data sources', onClick: () => sources(g.about.sources) })}`, 'set-about')}
  </div>`;
}
