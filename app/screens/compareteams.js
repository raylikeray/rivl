/* Team compare (#compare-teams/<lk>/<id1>/<id2>, round 6, stream AC): Sofascore's team compare, opened from the game
   page's "Compare teams". The player compare screen's frame (ui/compare.css): the dark header with the back arrow, the
   two team logos, under each the team name, the season and Regular season fields; then white cards Summary, Offense,
   Rebounds, Defense and Other, each row left figure, the label centred, right figure, the better figure in the light
   blue box (lower is better for points allowed, turnovers and fouls). Numbers: the team answer's season stats
   (app/models/team.js stats.perGame and stats.groups); a row neither team has is left out. */
import { html, nothing } from '../core/html.js';
import { query } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { team as teamModel } from '../models/team.js';

export const title = 'Compare teams';

/* [card key, title, rows: [stat key, label, lower is better]] */
const GROUPS = [
  ['summary', 'Summary', [['pointsFor', 'Points per game'], ['pointsAgainst', 'Points allowed per game', true], ['margin', 'Margin per game'], ['assists', 'Assists per game'], ['assistTurnoverRatio', 'Assist to turnover ratio']]],
  ['offense', 'Offense', [['fieldGoalPct', 'Field goal %'], ['threePointFieldGoalPct', 'Three point %'], ['freeThrowPct', 'Free throw %'], ['effectiveFGPct', 'Effective field goal %'], ['trueShootingPct', 'True shooting %'], ['pointsInPaint', 'Points in the paint per game']]],
  ['rebounds', 'Rebounds', [['offensiveRebounds', 'Offensive per game'], ['defensiveRebounds', 'Defensive per game'], ['totalRebounds', 'Total per game'], ['reboundRate', 'Rebound rate']]],
  ['defense', 'Defense', [['steals', 'Steals per game'], ['blocks', 'Blocks per game'], ['fouls', 'Fouls per game', true]]],
  ['other', 'Other', [['turnovers', 'Turnovers per game', true], ['paceFactor', 'Pace']]],
];
const num = (t) => { const n = parseFloat(String(t == null ? '' : t).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : null; };
function statOf(tm, k) {
  if (!tm) return null;
  const pg = tm.stats.perGame.find((r) => r.key === k); if (pg) return pg.text;
  for (const g of tm.stats.groups) { const r = g.rows.find((x) => x.key === k); if (r) return r.text; }
  return null;
}
/** compareTeamRows(a, b): the cards, team models in; rows neither has are left out */
export function compareTeamRows(a, b) {
  return GROUPS.map(([key, title, defs]) => ({ key, title, rows: defs.map(([k, label, lower]) => {
    const ta = statOf(a, k), tb = statOf(b, k); if (ta == null && tb == null) return null;
    const va = num(ta), vb = num(tb);
    const better = va == null || vb == null || va === vb ? null : (lower ? va < vb : va > vb) ? 'l' : 'r';
    return { key: k, label, left: ta || '-', right: tb || '-', better };
  }).filter(Boolean) })).filter((g) => g.rows.length);
}

const val = (text, best) => html`<span class=${'pcx-v' + (best ? ' is-best' : '')}>${text}</span>`;
const row = (r) => html`<div class="pcx-r" data-row=${r.key}>${val(r.left, r.better === 'l')}<span class="pcx-l">${r.label}</span>${val(r.right, r.better === 'r')}</div>`;

function slot(q, tm, i, lk) {
  const t = tm ? tm.header.team : null;
  return html`<div class="pcx-col" data-side=${i ? 'r' : 'l'}>
    <span class="pcx-face ctx-face">${t ? ui.logo(t, 'head') : ui.logo(null, 'head')}</span>
    <a class=${'pcx-fld pcx-name' + (t ? '' : ' is-empty')} href=${t ? '#team/' + lk + '/' + t.id : null}><span class="pcx-fld-t">${t ? t.name : q.status === 'loading' ? '' : 'Team'}</span></a>
    <span class="pcx-fld"><span class="pcx-fld-t">${seasonText(lk)}</span>${ui.glyph('chevronDown', { cls: 'gly gly--s' })}</span>
    <span class="pcx-fld pcx-rs"><span class="pcx-fld-t">Regular season</span></span>
  </div>`;
}
/* the season the team answer covers: Sofascore's "2026/2027" (college and the NBA run over the new year; the WNBA does not) */
function seasonText(lk) {
  const d = new Date(); const y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return lk === 'wnba' ? String(d.getFullYear()) : y + '/' + (y + 1);
}

export function view(route, app) {
  const { league: lk, id, id2 } = route.params;
  const qa = query('team', lk, id), qb = query('team', lk, id2);
  const a = qa.data && !qa.data.empty ? teamModel(qa.data) : null, b = qb.data && !qb.data.empty ? teamModel(qb.data) : null;
  const loading = (!a && qa.status === 'loading') || (!b && qb.status === 'loading');
  const groups = a || b ? compareTeamRows(a, b) : [];
  return html`<div class="pcx ctx" data-compare-teams>
    <header class="pcx-h eh" data-eh><div class="pcx-top eh-bar"><button type="button" class="ib pcx-back" aria-label="Back" @click=${() => app.back()}>${ui.glyph('back')}</button>
      <span class="eh-mini"><span class="eh-mini-n">${a && b ? a.header.name + ' and ' + b.header.name : 'Compare teams'}</span></span></div>
      <div class="pcx-cols" data-eh-title>${slot(qa, a, 0, lk)}${slot(qb, b, 1, lk)}</div></header>
    <h1 class="vh">${a && b ? a.header.name + ' and ' + b.header.name + ' compared' : 'Compare teams'}</h1>
    <div class="pcx-body">
      ${loading && !groups.length ? ui.card({ body: ui.skeleton('list', 4) }) : groups.length
        ? groups.map((g) => html`<section class="card pcx-card" data-card=${g.key}><h2 class="pcx-ct">${g.title}</h2>${g.rows.map(row)}</section>`)
        : ui.card({ body: ui.empty('No season numbers for these teams yet') })}
      ${!loading && (!a || !b) && groups.length ? html`<p class="pcx-note">${(a ? '' : 'The first team') + (!a && !b ? ' and ' : '') + (b ? '' : 'the second team')} had no season numbers to show.</p>` : nothing}
    </div></div>`;
}
