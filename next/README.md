# RIVL next: the view model layer

Plain data for the redesign. Every screen asks `RV` for an object and draws it. `RV` builds no HTML and writes nothing to storage.

## Layout

| Path | What it is |
|---|---|
| `vm.js` | The layer. One global, `window.RV`. Return shapes are documented in the comment block at the top. |
| `search.js` | `RV.search(query)`. Load it after `vm.js`. Its answer shapes are documented at the top of the file and in `SEARCH.md`. |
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
<script src="search.js"></script>              <!-- adds RV.search -->
<script>
  RV.useFixtures(true);                    // offline. Leave out on a phone to fetch live.
  RV.today().then(function (t) { /* draw t */ });
</script>
```

Do not load `../js/hub.js` from a page in `next/`: it reads `data/` relative to the page, which is the wrong folder here. `vm.js` supplies the same readers when `hub.js` is absent. `views.js`, `screens.js` and the other screen files are not needed and are not loaded.

## Functions

`RV.today({date, league})`, `RV.game(league, id)`, `RV.team(league, id)`, `RV.player(league, id)`, `RV.leaders(league, {stat, rookies, limit})`, `RV.standings(league, {group})`, `RV.recruits({cls, gender})`, `RV.unrivaled({club, player, game})`, `RV.stories()`, `RV.gameReel(league, id)`, and `RV.search(query)` from `search.js`.

Round 2 (parity) adds `RV.recruit(id)`, `RV.injuries({league})`, `RV.watch({feed, limit})`, `RV.playerShots(league, id, {games})` and `RV.fmt.clipSource(clip)`, plus new keys on today, game, team, player, leaders and recruits. All of them are listed under "ROUND 2 PARITY ADDITIONS" at the top of `vm.js`. The checklist of everything the current app shows, and where RV has it, is `/home/claude/audit/parity.md` in the audit workspace.

Pills at the top of a page come from each answer's `sections[]` (`key`, `label`, `available`): game, team and player. Today's league pills come from `today().pills[]`.

`league` is one of `nba`, `wnba`, `ncaam`, `ncaaw`. ESPN's own names (`mens-college-basketball`, `womens-college-basketball`) are accepted too.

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
| `today` | ESPN scoreboard (every league, for the pills), standings, team schedules, followed players' game logs; `data/leaders.json`, `recruits.json`, `feed.json`, `unrivaled.json` | Saved answer |
| `recruit` | `data/recruits.json` | Worked out from the fixture copy |
| `injuries` | ESPN injury report and `data/injuries.json` | `data/injuries.json` only (trimmed) |
| `watch` | `data/feed.json`, `feed-old.json` for one team, player or game | Worked out from the trimmed feed |
| `playerShots` | ESPN game log, then one game summary per game | Saved answer (Luka Doncic, the captured final) |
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

## Fields added after the first live run (Dec 5 2026)

- Every team model: `displayName` ("USC Women", "South Carolina Men"; a pro team's full name), `gender` ("Men", "Women" or null), `nickname` ("Trojans"), `logo` (light page), `logoDark` (dark page), `logoGuessed`. Print `displayName`, or `short` plus `gender`, wherever a men's and a women's team can sit side by side. `short` for a college is the school, never the nickname.
- Every player model: `photo` and `photoGuessed`. A guessed photo (NBA only, when ESPN sent none) can fail to load, so keep the fallback on the image's error. College and WNBA players without a picture get `photo: null`.
- `RV.unrivaled()`: `preseason` (true until a game is final), `standings` is null while it is true, and `hub.nextNights` is the next date split by arena and city (`hub.nextNight` is the first of them).
- `RV.team().next` skips a game still marked as not started long after its time. `record` falls back to the schedule feed's own record line when the team has no standings row.
- `RV.search(query)`: now in `search.js`. It answers questions too (injuries, scores, schedules, standings, leaders, champions, recruits, Unrivaled and more): every answer is a typed model under `answer`, with `kind`. The kinds and how to draw them: top of `search.js` and `SEARCH.md`. `best` then `teams` then `players`, or `whichOne` when the person must choose.

Pictures: the app's service worker (`sw.js`) answers every `espncdn.com` picture for pages under `/rivl/`, `next/` included. When its cache write fails (storage full, as in the cloud test browser) it returns an error in place of the picture it had just fetched, and the page falls back to letters. That is why logos and photos were missing live while RV returned correct addresses. The fix belongs in `sw.js`, outside this folder.

## Testing

`RV_SERVE=<folder holding a link named rivl to the repo> RV_PORT=8881 python3 next/tools/test_next.py -v -d`

`-d` prints a one-line digest of each answer (logos, photos, labels, next game, search order). The check page prints the same line under each call.

It runs the check page in Chrome five ways: fixtures in Central time, in UTC, in Tokyo with the zone forced, with the clock moved sixteen days, and the live code path with ESPN replaced by `tools/standin.json`.

The sandbox cannot reach ESPN. The stand-in team, roster, schedule and scoreboard shapes were matched to real ESPN answers read on Dec 5 2026 (see the comment on `espnTeam` in `tools/build-fixtures.mjs`). Open `next/index.html?live=1` on the deployed copy to check the live path; it now also calls the team pages, the player and the searches that failed on the first live run.

## Testing search

`python3 next/tools/test_search.py` (add `--browser` for a fixture-mode pass in Chrome, `-v` to print each answer). It runs the live code path of `search.js` in Node against the stand-in world in `tools/search-run.mjs`, with the v516 search cases and the Dec 5 2026 breadth cases.

## Known gaps

See `/home/claude/audit/next-vm-notes.md` in the audit workspace for the full list. The main ones:

- No brackets, no History, no past seasons.
- `stories` is clips only. It does not fetch a box score per game, so a play whose player is not in `data/leaders.json` is left out of a team's story.
- Standings carry no tie-break notes and no season odds.
- Team stats are points for, points against and margin only.
- College team leaders and roster stats cover only players in the top 994 scorers.
