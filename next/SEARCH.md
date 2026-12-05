# Search: how to draw each answer

`RV.search(text)` (in `next/search.js`, load it after `vm.js`) answers anything typed: a name, a nickname, a misspelling or a question. It returns one model. The Search page draws it and decides nothing: no ranking, pairing or wording happens on the page.

```html
<script src="../vm.js"></script>
<script src="../search.js"></script>
```

Offline, `RV.useFixtures(true)` works as for every other function. Every query gets an answer from the fixture data; parts that need a live feed say so in `line` ("... is not in the offline sample").

## The result

```
{ query, text, gender, kind, answer, corrected, alternatives, best, pair, whichOne, teams, moreTeams, players, empty, error, updatedAt }
```

Draw, top to bottom:

1. `corrected` (when not null): one quiet line, "Showing Giannis Antetokounmpo".
2. The answer block for `kind` (below). Start every block with `answer.title` as the section heading and `answer.line` as the first sentence under it. `line` is the answer in words, so a person who reads only that line is answered.
3. `answer.note` (when not null) as a plain note at the end of the block. It says what is not available and why. Never hide it.
4. `alternatives` as a row of chips, each a button that runs `RV.search(chip.query)` and puts `chip.query` in the field. Examples: "Men's instead", "Back soonest", "Girls", "Class of 2028", "WNBA".
5. `teams` (when not empty) under the heading **Also**, drawn like Which one? options.
6. `players` (only for kinds `player` and `players`, and for `none`) as player rows.

`kind` is never `none` when an answer exists. When it is `none`, draw `answer.near` ("Did you mean") and `answer.suggestions` as chips. Never draw a bare "Nothing found" without them.

`error.code === 'error'` means the search itself failed: show "Search did not load" with a Try again button.

## Taps: `go`

Every tappable model has `go`. Map it to an Arena address and nothing else:

| `go.to` | Opens |
|---|---|
| `team` | team page `{league, id}` |
| `player` | player page `{league, id}` |
| `game` | game page `{league, id}` |
| `recruit` | the recruit in Stats, Recruits `{gender, cls, slug}` |
| `recruits` | Stats, Recruits `{gender, cls}` |
| `standings` | Stats, Standings `{league, group}` (group null: the whole league) |
| `leaders` | Stats, Leaders `{league, stat, rookies}` |
| `unrivaled` | Unrivaled hub `{club}` (club null: the hub) |
| `scores` | Today on that date and league `{date, league}` |
| `search` | run `RV.search(go.query)` in place |

A row says what it opens: a team row shows the crest and `team.displayName`; a player row shows the photo, `name.full` and team. Nothing links out of the app.

## Rules for every kind

- Print `team.displayName` for a team ("South Carolina Women", "Washington Women", "Los Angeles Lakers"). Never the abbreviation unless the full name truly does not fit, and then `short` plus `gender`.
- A game is always the shared game row component, with its win chance when `winChance` is set.
- A stat is `{label, text}`; print `text`. A percent already has its % sign.
- A date or time is a `when`; print `day` and `time` (or `text`).
- Text is at least 12 px, chips and rows at least 44 px tall, contrast 4.5 to 1. No em dashes in any copy.
- Draw only what the model has. A null field is left out, not shown as a dash, except inside a stat table.

## The kinds

| Kind | Draw |
|---|---|
| `pair` | Two team tiles side by side, one per `tiles[]` item, in that order: the word Women or Men large, crest, record and rank, the live score or next game (`live` or `next`, else `last`). Each tile opens its team. When `named` is 0 the first tile is marked as the one asked for and `detail` (a `team` answer) follows under the pair. Heading: `school`. |
| `team` | The team card: crest and `team.displayName`, `line`, then `live` or `next` and `last` as game rows, `topScorers` (photo, name, value with "PPG"), `injuries` (injury rows), `news` (headline text and `when.text`, not links). Under it, a "Team page" row (`go`). |
| `whichOne` | "Which one?" and one row per `options[]`: crest, `school`, and the teams it has. A school with two teams shows two buttons, Women and Men (`teams[i].team.gender`), each 44 px or taller. When `asks` is true each button runs `ask[i].query` (the same question for that team); otherwise it opens the team. Show `note` when there are more. |
| `player` | Photo, `player.name.full`, team and position, `stats` as a short stat strip (PTS REB AST, then the rest), `status` (Available, or the injury row), `next` as a game row, `rating` when present, `facts` as label and value pairs, `news` as text. Under it, "Full profile" (`go`). |
| `players` | One player row per `rows[]`: photo, name, team and league, points per game. |
| `injuries` | `sorts` as four chips (the `on` one selected). Then one section per `reports[]`: `title`, `line`, then for each `teams[]` item a team heading (crest and `displayName`; in scope `tonight` also the team's `game` row), then its `players` as injury rows. `log` when present: "The season so far" with `listings`, `players` and the last few `cleared`. `glossary` when present goes first. A report with no players shows only its `line`. |
| `injury` | The player row, then the injury row (or "Available" when `onReport` is false), then `next`. |
| injury row | Photo, `name`, team, `detail`; on the right the status pill (`status`, coloured by `statusKey`: season and out red, doubtful and questionable amber, dayToDay and gameTime amber, probable green) and `returnText`. Tap opens the player. |
| `glossary` | One row per `words[]`: the status pill (`key` picks the colour) and `meaning`. |
| `leaders` | The Stats leader list component with `rows` (rank, photo, name, team, value). `qualifier.text` and `note` under it. "All leaders" row (`go`). |
| `nightLeaders` | Same list, `rows` carry `opponent` and the line `{pts, reb, ast}`; the day comes from `day`. |
| `standings` | One standings table per `tables[]` (the Stats table component), headed by `group.name` and the gender for college. `poll` when present (no conference named): the poll list. Each table's `go` opens it in Stats. |
| `rankings` | The poll list (`poll.rows`: rank, crest, team, record, trend). |
| `record` | `line`, then the rows around the team from its table (`rows`), the team's row marked. |
| `schedule` | `line`, then `games` as game rows, then `last` as a result row. |
| `nextGame` | `line`, then `game` as one game row with its win chance, channel and time. |
| `score` | `line`, then `game` as a game row (live clock or final); `totals` when present as a two-column table (`us`, `them`, `label`). |
| `channel` | `line`, then `game` as a game row; the channel names from `tv.national` then `tv.local`, large. |
| `playerGame` | `line`, the game row, the player's line as a stat strip from `stats` (PTS REB AST, FG, 3PT, FT, MIN, +/-). `shots` when present: the shot chart component for this player. `played` false: only `line`. |
| `slate` | `line`, then `mine` under "My teams" (game rows), then one section per `leagues[]` headed by `label` with its `games`; when `more` is above 0, a "See all" row (`go`, the Scores screen for that day). |
| `compare` | `what` players: one column per `sides[]` (photo or crest, name, team), then `rows` (label, one value per side; mark `best`). `basisText` above the table. `what` teams: the same, with `prediction.pcts` as a two-colour bar and `prediction.basis` as its caption. |
| `champion` | `line`, then `rows` as a list (year, champion, result over runner-up, Finals MVP). `team` when present: titles, years, last year. |
| `recruit` | Photo, `recruit.name.full`, rank, class, position, height, school and hometown; commitment (school name, and its crest when `committedTo.team` is set) or `topSchools`. `profile` when present (offers, stats, videos: drawn as the recruit page draws them). `note` says what is not in the data yet. |
| `recruits` | The recruit list component, `rows` (rank, photo, name, position, school, commitment). |
| `unrivaled` | `line`, the next night (`nextNights`), then `clubs` as rows (logo, name, record); `standings` once the season has games. `club` when one was asked for: its players. |
| `career` | `total.text` large with the stat name, `perGame.text`, `seasons`. `note` (regular season only). |
| `playerStats` | Photo and name, then `stats` as a stat strip, `highlight` drawn larger. |
| `bio` | The player row, `line` large (the answer), then `facts` as label and value pairs. |
| `roster` | `line`, then `players` as rows (photo, name, height, class, points), and `coach` when asked. |
| `whatIf` | `line`, the game row, two figures: "With" `withPct`% and "Without" `withoutPct`%, then `note` (it is an estimate). |
| `facts` | `sentences` as a short quoted list, `people` as name and age chips, and the source in words: "From Wikipedia, LeBron James". Never a link. |
| `none` | `title` ("Nothing found for ..."), `line`, `near` as rows, `suggestions` as chips. |

## Fix on the current page

- The leftover "Keyboard area, 300 px (review stand-in)" box on Search must go.
- The page reads only `best`, `pair`, `whichOne`, `teams` and `players` today. Those still work for name searches, but every question now comes back in `answer` with its own `kind`: draw it with the table above, or "injuries" stays blank.

## Testing

`python3 next/tools/test_search.py` runs every case in Node against a stand-in world (no browser). `--browser` adds a fixture-mode pass in Chrome. `-v` prints each answer's line. The cases and the world are documented at the top of `test_search.py` and `search-run.mjs`.
