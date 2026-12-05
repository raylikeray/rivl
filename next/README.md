# RIVL next: the view model layer

Plain data for the redesign. Every screen asks `RV` for an object and draws it. `RV` builds no HTML and writes nothing to storage.

## Layout

| Path | What it is |
|---|---|
| `vm.js` | The layer. One global, `window.RV`. Return shapes are documented in the comment block at the top. |
| `fixtures/` | Script-loadable sample answers. Generated, do not edit by hand. |
| `index.html` | Developer check page. Calls every function, prints the object and a pass or fail line per required field. Not a design. |
| `tools/build-fixtures.mjs` | Rebuilds `fixtures/`. `TZ=America/Chicago node next/tools/build-fixtures.mjs` from the repo root. |
| `tools/test_next.py` | Playwright check. See "Testing". |
| `tools/standin.json` | The stand-in ESPN answers the browser test serves. Generated. |
| `tools/live-calls.txt` | Every address the live path asked for during the fixture build. Generated. |

## Using it on a page inside `next/`

```html
<script src="../config.js"></script>
<script src="../js/core.js"></script>
<script src="../js/rating.js"></script>   <!-- optional: adds the player rating -->
<script src="vm.js"></script>
<script>
  RV.useFixtures(true);                    // offline. Leave out on a phone to fetch live.
  RV.today().then(function (t) { /* draw t */ });
</script>
```

Do not load `../js/hub.js` from a page in `next/`: it reads `data/` relative to the page, which is the wrong folder here. `vm.js` supplies the same readers when `hub.js` is absent. `views.js`, `screens.js` and the other screen files are not needed and are not loaded.

## Functions

`RV.today({date, league})`, `RV.game(league, id)`, `RV.team(league, id)`, `RV.player(league, id)`, `RV.leaders(league, {stat, rookies, limit})`, `RV.standings(league, {group})`, `RV.recruits({cls, gender})`, `RV.unrivaled({club, player, game})`, `RV.stories()`, `RV.gameReel(league, id)`.

All return a promise and never reject. A failure comes back as the empty shape with `error: {code, message}`.

Helpers: `RV.follows.all()`, `RV.fmt.when(iso)`, `RV.fmt.stat(value, unit)`, `RV.fmt.name(full)`, `RV.stats.defs()`, `RV.leagues()`, `RV.check(fn, object)`, `RV.required`, `RV.fixtureCases()`, `RV.config.timeZone` (force a zone when testing in a sandbox).

## Rules every answer follows

- `null` for anything missing. Never `''` or `undefined`. The check page fails a call that breaks this.
- `empty`, `error` and `updatedAt` on every answer.
- Names: `{full, first, last, suffix, short, initials}`. `last` is never Jr., Sr., II, III, IV or V.
- Dates and times: one `when` object, in the device time zone: `{iso, ymd, weekday, date, day, relative, time, zone, timeTbd, text}`.
- Stats carry a unit: `num`, `pct`, `made-att`, `count`, `plusminus`. A percent is `46.1` with `text` "46.1%".
- One column order everywhere, points first: PTS REB AST STL BLK TO MIN FG FG% 3PT 3P% FT FT% OREB DREB PF +/-.
- One game row model for every list of games, Unrivaled included.
- College teams carry `gender` "Men" or "Women".
- `photo`, `logo` and `color` can be null. `logoGuessed: true` means the feed gave no logo and the address was built from ESPN's numeric team id, so it can fail to load. Draw a fallback on image error.
- Margin per game is points for minus points against. A season-total differential is never shown as a per-game figure.
- Home, road and neutral records are counted from the team schedule when it covers every game in the record. Otherwise home and road come from the standings and neutral is the remainder.

## Follows

Read only, from the app's own keys: `hw:favs`, `hw:v5:players`, `hw:v5:unrfav`, `hw:v5:storyseen`. Team colours and the team list are also read from the app's kept copies (`hw:v5:colors:<league>`, `hw:v5:teams:<league>`) when present. `RV` itself never calls `store.set`. One engine function it calls can: `HW.leaguePlayers` (inside `HW.forecastCtx`) keeps its list under `hw:v5:lp:<league>`, exactly as the live app does.

## Live or fixture

| Function | Live source | In fixture mode |
|---|---|---|
| `today` | ESPN scoreboard, standings, team schedules; `data/leaders.json`, `recruits.json`, `feed.json`, `unrivaled.json` | Saved answer |
| `game` | ESPN game summary; `data/` for clips and injured players' scoring | Saved answer |
| `team` | ESPN roster, schedule, standings, injuries, rankings, scoreboard; `data/leaders.json` | Saved answer |
| `player` | ESPN athlete bio, overview, game log, career stats; rating from `data/leaders.json` | Saved answer |
| `standings` | ESPN standings and rankings | Saved answer, group filter applied |
| `leaders` | `data/leaders.json` | Worked out from the trimmed copy in `fixtures/data.js`, so every stat and the rookies switch work |
| `recruits` | `data/recruits.json` | Same, all four classes |
| `unrivaled` | `data/unrivaled.json` | Same; `{fixture: 'inseason'}` gives a version with results |
| `stories` | `data/feed.json`, `data/stories.json`, `data/leaders.json` | Same, with the fixture follows |
| `gameReel` | `data/feed.json`, then `data/feed-old.json`; ESPN game summary for captions | Saved answer for the captioned game, worked out for the others |

Fixture follows: Lakers, Aces, Duke men, Cal men, USC women, South Carolina women; players Luka Doncic, Shai Gilgeous-Alexander, Hannah Hidalgo; club Breeze.

`RV.fixtureCases()` lists every case with its arguments. Any function called with `'empty'` as a league or id, or `{fixture: 'empty'}`, returns its empty state. An id with no fixture returns the empty shape with `error.code` "not-found".

Fixture dates move with the calendar. They are stored against Dec 4 2026 and shifted on the way out, so the live game is always tonight.

## How the fixtures are made, and what is real in them

The build runs the real live code path in Node with the clock frozen, `fetch` replaced by stand-in ESPN answers and the app's storage keys filled with the fixture follows. What the live path returns is saved. So a fixture is what the app would show if ESPN answered with the stand-ins.

- Real: the final game (ESPN summary captured Nov 9 2026, Lakers at Hawks: box score, 467 plays, shots, team stats, injuries, six clips), Jalen Brunson's career table, everything from `data/*.json` (leaders, recruits, Unrivaled, clips), the Lakers' last two results.
- Derived from real: the live game (the capture cut at 4:39 of the third quarter; box score numbers scaled down, so they are approximate), clip captions (each clip tied to the named player's last make before it was published).
- Invented: tonight's other games, schedules, college standings and rankings, rosters' heights and numbers, game logs (built around real season averages), NBA home and road splits, Unrivaled in-season scores, the pregame.

## Testing

`RV_SERVE=<folder holding a link named rivl to the repo> python3 next/tools/test_next.py -v`

It runs the check page in Chrome five ways: fixtures in Central time, in UTC, in Tokyo with the zone forced, with the clock moved sixteen days, and the live code path with ESPN replaced by `tools/standin.json`.

The live path against real ESPN was not tested. The sandbox cannot reach ESPN. Open `next/index.html?live=1` on a phone to check it.

## Known gaps

See `/home/claude/audit/next-vm-notes.md` in the audit workspace for the full list. The main ones:

- No search view model yet (`js/ask.js` answers are still HTML).
- No brackets, no History, no past seasons.
- `stories` is clips only. It does not fetch a box score per game, so a play whose player is not in `data/leaders.json` is left out of a team's story.
- Standings carry no tie-break notes and no season odds.
- Team stats are points for, points against and margin only.
- College team leaders and roster stats cover only players in the top 994 scorers.
