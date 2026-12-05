# RIVL tests

These are the checks run before each release. They were written during the 2027 redesign and saved here on 2026-11-10 so they are not lost.

## What is here
- `ui/`: the app opened in a test browser at phone size, with stand-in game data and drawn stand-in faces (no real photos). Each script prints what it checked and ends with `errs []` when nothing broke.
- `job/`: the clip job (`scripts/stories.mjs`) run against made-up games.

## Running the screen tests
They need Python 3 with Playwright (`pip install playwright pillow`, then `playwright install chromium`).

1. Serve the folder that holds this repo, with the repo folder named `rivl`:
   `cd <folder above the repo> && python3 -m http.server 8777`
2. From `tests/ui`, run a script: `python3 p27w_r.py`

| Script | What it covers |
|---|---|
| `p27w_r.py` | Watch: open, loop, pull up and down, pause, tabs, underline, like, follow, share link |
| `p27lib.py real` | Watch against the real clip library in `data/` (also `all`, `nolib`) |
| `p27real.py`, `p27mix.py` | The Watch order rules |
| `st460.py` | Home's For you ring and what it learns |
| `p27q.py` | Search |
| `p27you.py`, `p27crop.py` | The You page and the photo crop screen |
| `p27sub.py`, `left5.py` | Teams, Players, Record, Settings and its pages: title bar, back, league pills, stars, switches; screenshots of each |
| `p27lead.py`, `p27lead_shots.py` | Players' league view at 384 wide: the Leaders heading, More clear of the switches, the stat column measured; screenshots with the Following list |
| `star.py` | The follow star on Following, Teams, Players and Leaders: centered in its circle, centered in its row, 14px from the card's edge |
| `p27v511.py` | Watch's Game button and the way back, a name turning the scroll into that player's or team's clips, the highlights card on a game's page, hide scores, the way out of a story; screenshots at 384 wide |
| `p27catch.py` | Catch up: made on a first run and after six hours away, leads the story row, its recap, line and closing cards, not made after a short absence, with scores hidden, or in the legacy design |
| `p516_search.py` | Search logic (v516): gender words, the two tiles for a school's women's and men's teams (order, labels, both inside the first screen and the top 500 px), Which one? lists, Men or Women on every college answer card, stray letters, whole-name headlines, tonight's games. Has its own stand-in feeds and server (`--port`, `--root`, `--shots DIR`, `--md`); prints PASS or FAIL per case |
| `p27qhead.py` | Search: the top of the player answer (photo, name, arrow) opens the player's page |
| `p27night.py` | The night data in the app: streaks and firsts as posts in Home's feed (one with a clip plays it), honors leading the league's story (Player, Thriller, Upset, Rookie, the season's count), the same lines in Catch up |
| `p27daily.py` | The Daily: Home's strip, the list of games, each game played through (misses and clues in Mystery line, a wrong pick in More or less, the reveal in Blind pick), the result kept through a reload, the share text, the way back |
| `p27all.py` | The story row with many follows: cut to eight with an All card, the Following sheet (rings, the find field, a ringed cell plays, a plain one opens the page, Back and X close it), the order by what is opened most, the ring in Search |
| `p27default.py` | The new design as the default, the Legacy design switch both ways, a brand new visitor, the Watch shortcut |
| `p27sc.py`, `p27gh.py`, `p27ring.py` | Score cards, the game header, the profile ring |
| `audit.py`, `audit_b.py` | The audit: every page, light and dark, with counts for small tap targets, small text, faint text, missing names |
| `audit2.py`, `audit3.py` | Start-up timing on a slowed processor, and what Home asks for |
| `audit4.py` | The app with the score feeds cut off, and as a new visitor |
| `shots.py`, `tapbox.py` | Clean screenshots; the box score column heads' touch area |

Screenshots land in `tests/ui` and `tests/ui/audit` and are not committed.

## Running the job tests
`sh tests/job/run.sh` from the repo root. Needs Node 20 or newer. It also dry-runs the nightly job (`scripts/night.mjs`) over seven made-up nights, twice, to show nothing is counted twice.

## Helpers
`srv.py` starts the local server for you if none is running. `fixtures.py`, `feedfx.py`, `feedfx3.py` and `tourney.py` are the stand-in feeds.

## Not done yet
These do not run by themselves on each push. That is the next step.

## The two designs
Since v510 the 2027 design is the default. A test that wants the legacy design stores `hw:v5:rv27` as `false` before the page loads (`st460.py`, `st459.py`, and the old-design passes of the audit scripts do).
