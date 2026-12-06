# RIVL app (new shell)

The rebuilt RIVL app. One page, ES modules, no build step, no third-party code. Served at `/rivl/app/`.
It loads the engine and the view model layer from the parent folder and never copies them:
`../config.js`, `../js/core.js`, `../js/rating.js`, `../next/vm.js` (classic deferred scripts, so `window.HW` and
`window.RV` exist before `app.js` runs) and `../next/search.js` (loaded on first search).

Add `?fx=1` to the address to answer from RV's fixtures (no network). Add `?hdr=a`, `?hdr=b` or `?hdr=c` to force a team and player header option.

## Layout

| Path | What it is |
|---|---|
| `index.html` | The shell: `<main id="main">` with one `<section data-tab>` per tab root, one `<section data-child>` for child pages, and the tab bar `<nav id="tabbar">`. Plain markup; the design agent styles it. |
| `app.js` | Entry module: applies prefs, maps route names to screen modules, starts the router. |
| `core/html.js` | The renderer (below). |
| `core/router.js` | Hash routes (old grammar), tab roots kept alive, scroll per route, Back, retap. |
| `core/transition.js` | How navigation moves (round 5): push and pop are a view transition (the page slides in over the list, and back out), bottom tabs draw in the tap's own task and fade, section changes draw at once. The only caller of `document.startViewTransition`. Never throws. |
| `core/swipe.js` | The pager: in-page tab rows (`data-swipe`) and the Games day row (`data-pager`) follow the finger, both panes side by side, snap on release. |
| `core/data.js` | View model cache around RV: time to live, one refresh timer, refresh on resume and on finals, shared in-flight requests. |
| `core/follows.js` | The only writer of follows (`hw:favs`, `hw:v5:players`, `hw:v5:unrfav`), same shapes as the old app. |
| `core/prefs.js` | Theme (shares `hw:v5:theme`), header option `hdr-a`/`hdr-b`/`hdr-c`, hide scores, clip sharpness, Today league. |
| `screens/*.js` | One module per route name. Stubs for now: today, stats, watch, search, game, team, player, recruit, unrivaled, settings. |
| `ui/shell.css` | Structure only (hidden sections, sticky bar). |
| `ui/tokens.css`, `ui/base.css`, `ui/components.css`, `ui/components/*.js` | The design system: FotMob's language for basketball, measured in `/home/claude/audit/fotmob/spec.md`. One design; team and player headers come in options A, B, C (`html.hdr-a/b/c`). `kit.html?fx=1` shows every component, light and dark. The bottom bar component has five tabs (Games, News, Stats, Watch, Search); the shell and router still have four until the News screen lands. |
| `ui/components/lists.js`, `ui/lists.css` | Pieces the Stats, Search and Settings screens add: league marks, the season dropdown pill, selection pills, leader rows, the switch, FotMob's More-page card, check rows, Men and Women side by side, the direct-answer card. |
| `tests/` | Browser unit tests (`index.html?t=<suite>`), run by `tools/test_unit.py`. |

## Renderer: `core/html.js`

A small lit-html-like API. A template is parsed once per call site; rendering the same template into the same place
again keeps every DOM node and writes only values that changed. So a live score updates one text node, focus and
typed text stay, and nothing flashes.

```js
import { html, svg, render, key, nothing, cls } from '../core/html.js';

const scoreRow = (g) => html`
  <a class=${cls({ 'score-row': true, live: g.status === 'live' })} href=${'#game/' + g.league + '/' + g.id}>
    <span class="team">${g.away.displayName}</span> <b>${g.away.score}</b>
    <span class="team">${g.home.displayName}</span> <b>${g.home.score}</b>
    <span class="clock">${g.clock ? g.clock.display : g.statusText}</span>
  </a>`;

const list = (games) => html`<ul>${games.map((g) => key(g.id, html`<li>${scoreRow(g)}</li>`))}</ul>`;

render(list(games), container);     // first call takes over the container
render(list(newerGames), container); // patches in place; keyed rows are moved, not rebuilt
```

| Position | Syntax | Notes |
|---|---|---|
| Text | `${v}` | Strings and numbers become text nodes (escaped by construction). Also template results, arrays (nested too), `key()` items, DOM nodes. `null`, `undefined`, `false`, `''` and `nothing` render nothing. |
| Attribute | `name=${v}` or `name="a ${v} b"` | `null`/`undefined`/`false`/`nothing` remove a single-value attribute. `javascript:` addresses in `href`/`src` become `about:blank`. `on*=` is refused: use `@`. |
| Boolean | `?hidden=${b}` | Adds or removes the attribute. |
| Property | `.value=${v}` | Set only when the value differs from the last render, so what a person typed is not overwritten. |
| Event | `@click=${fn}` | Bound once; the handler can change on every render. Any event name, `@rivl:select` included. |
| Keyed list | `items.map((x) => key(x.id, html\`...\`))` | Matched by key; nodes are moved (with `moveBefore` where the browser has it), and only items out of order move. |
| SVG fragment | `` svg`<circle r=${r}></circle>` `` | For a part that sits inside an `<svg>`. A whole `<svg>` can be written in `html`. |

Not supported, with a clear error at first use: values inside `<script>`, `<style>`, `<textarea>`, `<title>` or
comments, and values in tag or attribute names. Use `.value=${v}` for a textarea. Switching to a different template
(another call site) in a place replaces that place's nodes. The renderer never writes `innerHTML` from a value; its only
`innerHTML` write is of a template's own static strings.

## How screens plug in

Each route name maps to `screens/<name>.js` in `app.js`. A screen module exports:

```js
export const title = 'Team';                       // or title(route, app) => string; the tab title becomes "Team · RIVL"
export function view(route, app) {                 // returns an html result; called on every repaint
  const q = query('team', route.params.league, route.params.id);   // from core/data.js; synchronous
  if (!q.data) return skeleton();                   // q.status: loading | fresh | stale | error
  return teamPage(q.data, route.params.section);   // built only from ui/components
}
```

- `route` is `{name, tab, params}`; `params` holds the parsed address (`league`, `id`, `section`, `player`, `view`, `gender`, `year`, `slug`, `kind`, `cat`).
- `app` is `{route, tab, href(name, params), navigate(hash, {replace, tab}), back(), update(), setState(patch), getState(key)}`.
- The shell repaints the visible screen when any data answer arrives, when follows change (`rivl:follow`) and when prefs change (`rivl:prefs`). A screen with local state (a toggle) calls `app.update()`.
- `view` must be synchronous and must not await the network: it draws from cache or a skeleton (it runs inside a view transition).
- Links are plain `<a href="#team/nba/13">`; the router intercepts them (pushState, so the scroll is saved first). Use `app.href('team', {league, id})` to build them.
- Child pages put a Back control that calls `app.back()`: it goes back in history when the previous entry is ours, otherwise to the tab root.
- Search can keep its typed query on the history entry with `app.setState({q})` and read it with `app.getState('q')`.

## Routes

The old app's grammar, so bookmarks, shared links, push links and manifest shortcuts keep working.

| Address | Screen |
|---|---|
| `#today` (also none, `#home`, `#scores`, `#daily`), `#nba` `#wnba` `#ncaam` `#ncaaw`, `#today/<lk>` | today (tab root) |
| `#stats`, `#stats/<lk>`, `#stats/<lk>/<stat>` (a full leader list), `#standings`, `#record[/<lk>]` | stats (tab root) |
| `#watch` | watch (tab root) |
| `#search` | search (tab root) |
| `#game/<lk>/<id>[/p/<pid>\|/<section>]` | game |
| `#team/<lk>/<id>[/<section>]`, `#player/<lk>/<id>[/<section>]` | team, player |
| `#recruit/<boys\|girls>/<year>/<slug>` | recruit |
| `#unr`, `#unr/<club\|game\|player>/<id>` | unrivaled |
| `#settings[/<cat>]` | settings |
| `#teams`, `#players` (the old app's pickers), `#watch/<clip>` | search, watch |

## The design switch (v520)

The normal link (`/rivl/`) opens the old app or this one. One stored choice, `localStorage['rivl:design']` = `'new'` or
`'old'`; with nothing stored, `RIVL_DEFAULT_DESIGN` in `../config.js` decides. The old `index.html`'s first script sends
a `'new'` visitor here with the same query and hash (the routes above read every old address), hides the old page and
stops it from starting. `?old=1` on the normal link never redirects and stores `'old'`. The old app's You page and
Settings list have "Try the new RIVL"; this app's Settings has the Design card with "Use the old RIVL"
(`core/design.js`). Follows, theme and recent searches use the same keys in both apps. Offline: `../sw.js` keeps this
app, `../next/` and the engine files it loads without a stamp in the cache `rivl-app` (network first), and the old page
only redirects while offline once this app has opened on the device (`rivl:app-seen`). `python3 tools/test_switch.py`
checks all of it, including a v519 install updating.

Behaviour: tab roots stay in the DOM (hidden when not shown). A child page belongs to the tab it was opened from and
keeps that tab lit. Tapping another tab returns to where that tab was left. Tapping the active tab at its root scrolls to
the top and dispatches `rivl:retap` (detail `{tab}`); at a child page it goes to the tab root. Scroll is kept per tab
root and per history entry (Back lands where you were; a new page starts at the top). A section change in the same page
(`#team/nba/13` to `#team/nba/13/roster`) patches the page and keeps the scroll. `rivl:route` is dispatched after each
navigation with `{route, type}`; `<html data-page>` holds the screen name and `<html data-nav>` the transition type
(`push`, `pop`, `tab`, `swap`) while one runs.

## Data

`query(fn, ...args)` returns an entry at once and loads in the background; `load()` returns a promise; `peek()` reads
without loading. Times to live: today 20 s with a live game, else 2 min; a live game 15 s; a final game never (until a
final or resume); team 30 s live, else 10 min; player 10 min; leaders, standings and recruits 30 min. Only entries the
visible screen used in its last render are polled. Polling stops while the page is hidden; after more than 60 s away
everything on screen refreshes. A game seen going from live to final dispatches `rivl:final` (`{league, id, teams}`),
which expires today, that league's standings and leaders, the teams' pages and the game. Round 5: a load asked for while a screen is drawn waits until that frame is painted; `later()` is `query()` for answers that can load when idle, one at a time (Stats: other leagues); leaders, standings and Games answers are kept in `localStorage` (`rivl:dc:*`) and shown as stale at the next visit while the fresh answer loads; a finger going down on a link starts that page's load (`core/router.js` onPress, or a screen's own `prefetch(route)`). A failed refresh keeps the
last good answer (`status: 'stale'`, `error` set). At most 40 answers are kept.

## Tests

From the repo root:

```sh
node tools/lint.mjs app                 # design-system lint; exit 1 on any finding
node --test tools/lint.test.mjs         # the lint's own tests
python3 tools/test_unit.py              # renderer, router, data and follows unit tests in headless Chrome
python3 tools/test_switch.py [-v]       # the design switch: redirects, ?old=1, Settings rows, carried follows and theme, offline, v519 update
python3 tools/test_app.py [-v]          # flow test: every route as a deep link at 360/390/430, rapid taps, Back, scroll, zero console errors
```

The Python tests use Playwright with Chrome at `/usr/bin/google-chrome` and serve the repo themselves (`RV_PORT` to
change the port: 8891 for unit, 8894 for flow). `test_app.py` answers external pictures with a blank image and fails on
any other request outside the local server, any console error and any horizontal overflow. It runs everything twice:
with motion and with reduced motion.

## Lint rules (`tools/lint.mjs`)

Raw hex, `rgb()` or `hsl()` and raw px outside `ui/tokens.css`; `!important` anywhere; inline styles (allowed only as
`style=${fn(...)}` with `fn` imported from `ui/color.js` or `ui/photo.js`, which may set only `--team*` and `--photo-*`);
`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `unsafeHTML`; em dashes. Comments are not checked for
colours, px or dashes. A line with `lint-allow <rule>` in it is exempt from that rule (used once, in the renderer).
