# Arena

**The idea in one sentence.** A scoreboard: the number is the largest thing on every screen, sections are opaque blocks on a concrete ground, team colour is solid and flat wherever one team owns something, and each screen has exactly one loud panel that holds the answer.

Open `index.html` (hub). `?fx=1` is sample data. `?theme=light|dark` is for review only; the app follows the phone.

## Fix round after the judge's review (6.5, "life" 5)

All changes are rules in tokens and components. No screen has its own styles.

**Colour rules, the main fix**
1. **The loud panel belongs to a team when it can.** `AR.panel` draws a game's panel as that team's colour field when exactly one side is a followed team (Today's lead game, the game header). The neutral board is kept for games with no followed team or two followed teams, so two team colours never sit side by side. Team and Player pages already had a field; Stats has the leader's.
2. **No grey discs.** Every avatar disc is the player's team colour (ink when no team is known). With no photo it shows the jersey number, then initials, in the ink the contrast rule picks. Applies to leaders, roster, injuries, recruits, search recents, story circles.
3. **Team colour marks in rows.** Score rows keep their colour keys. Team stats on a game page carry flat proportional bars in each team's colour. The two charts are drawn in team colour.
4. **Dark board.** The near white board was too harsh. In dark it is now a raised #2D2D31 panel with a 2 px ink outline; in light it stays black.

**Must-fix items**
- Team header is stacked: crest and Follow on one row, name on its own full width line (two lines, then an ellipsis), quiet line under.
- One wrapping rule in tokens (`--wrap`, `--lines`; classes `.clamp2` and `.cut`): names break between words or at a hyphen, never inside a word; two lines, then an ellipsis. The game header drops names to 17 px when either is over 10 characters. Season averages use short labels (FG%, 3P%, FT%). Box score names end in an ellipsis.
- Search tiles on 360 by 640: the "Search" title hides while the field has text and the game lines are one line each.

**Shared rules**
- Today: My teams is compact (three rows, two on a short phone, then "All N"); Highlights moved below Games; the lead panel has no separate title.
- Search: the query lives in the address, so Back from a result returns to the same query and results; the bottom bar links to Search with no query, so a tab return is empty.
- Follow saves for the session under `arena-next:follows` in sessionStorage. The live app's `hw:` keys are never written (checked: none written).
- No betting lines are drawn anywhere. Win chance is behind `AR.SHOW_WIN_CHANCE`, off.
- From Ledger: `AR.flow` (game flow, under the score on live and final games) and `AR.bars` (last games against the season average, on the player page), both flat and in team colour. No other chart types.
- Motion set: digit roll (load, and on a score change on Game and on Today's lead), live pulse, press (rows darken, panels and tiles scale), section rise on first paint only, segment content swap (180 ms), field wipe, chart draw. Transform, opacity and clip-path only, so nothing shifts layout. All off under Reduce Motion.
- Numerals: system face only, weight 800, tabular lining figures, tracking -0.02 to -0.045 em by size, units (PM, %) small and semibold, and a thin regular-weight dash inside score pairs and records ("83 - 76", "17 - 5").
- Dead ends closed: the gear opens My teams (`mine.html`), the calendar opens a date sheet (one sheet style), browse doors open Stats (Leaders, Standings, Recruits), the Watch tab is a real page (`watch.html`). The story viewer has hold to pause and words under Pause, Sound and Close (52 px).
- Line score: Total is the pinned first number column, so it fits at 360.

## Tokens (`tokens.css`)

| Kind | Values |
|---|---|
| Text sizes (7) | 34, 28, 22, 17, 15, 13, 12 (12 is column labels and chart ticks only) |
| Numerals (4) | 72 hero, 44 plate, 28 row, 20 cell |
| Weights (3) | 400, 600, 800 |
| Spacing (7) | 4, 8, 12, 16, 24, 32, 48 |
| Radii (3) | 4, 8, 12 (circles for avatars and story rings) |
| Easings (2) | out (.16, 1, .3, 1), in (.7, 0, .84, 0) |
| Durations (3) | 90, 180, 300 ms |
| Light | ground #E3E2DE, block #FFFFFF, inset #EEEDE9, ink #0B0B0C, ink2 #55555A, line #DCDBD6, edge #C4C3BD, live #B42318, board #0B0B0C |
| Dark | ground #000000, block #202023, inset #2D2D31, ink #F4F4F2, ink2 #A8A8AE, line #36363B, edge #3F3F45, live #FF5347, board #2D2D31 with 2 px ink outline |

## Team colour rule (`AR.field`, `AR.key`, `AR.keys`, `AR.owner`)

- **Field:** the team colour if it stands off the ground by 1.3 to 1; else the second colour; else, for a real hue, lightness is moved until it does; else a neutral ink field. Ink is white when white reaches 4.5 to 1, otherwise near black. Inside a field, fallback crests and keys are drawn in the field's ink, so no second colour touches it.
- **Key, fallback crest, avatar disc** (on a block): 1.6 to 1 against the block; a real hue is lightened or darkened, otherwise the second colour.
- **Two similar teams** (Lab distance under 28): the away side takes its second colour, otherwise its key is hollow.

## Measured numbers

**Rule 3**

| | Light | Dark |
|---|---|---|
| Block against ground | 1.30 to 1 | 1.29 to 1 |
| Block outline against ground / block | 1.36 / 1.77 | 2.01 / 1.55 |
| Board against ground | 15.18 | 1.52, plus a 2 px ink outline at 19 to 1 |

Section gap 32 px on every page; largest inner gap 16. Blur sheets: `shots/blur-light.png`, `shots/blur-dark.png`.

**Rule 4.** Text on block 19.7 light, 14.8 dark; quiet text 7.4 and 6.9; live red 6.6 and 5.1. On team colour (ink / quiet): California 18.5 / 12.0 (gold in dark, 12.3 / 8.1), Aces 8.3 / 6.0, Clemson 6.4 / 5.0, Lakers 9.6 / 6.7, Texas 4.6 / 4.6 (worst found).

**Audit this round.** 26 pages (every screen and state, the hub and the kit) at 360, 390 and 430 wide, light and dark: no text under 12 px, no tap target under 44 px, no sideways scroll, no block overflow, no console errors. The only contrast finding was the new thin dash at 55 percent opacity (4.36 to 1); it is now full strength.

**Positions**
- "Games" heading on Today with six followed teams: y 669 at 390 by 844 (bar top 787); y 538 at 360 by 640 (bar top 583). Visible on both. It was 1,136.
- South Carolina tiles at 360 by 640: end at y 291, keyboard top 340. They were 45 px under it.
- Search "duke", open the team, Back: field reads "duke", results shown. Leave by Today, return by the Search tab: field empty.
- Follow, reload: still Following.

## Data

Every number comes from RV. A score shows only when `status` is live or final; clocks are built from `clock.periodLabel` and `clock.display`; null teams, logos, photos, seasons and reel games render cleanly; every script and stylesheet carries `?v=`; a league with more than 12 games shows followed, live and ranked games first, then "All N games".

Review stand-ins, never used in live mode: `standin-search.js` (**invented** South Carolina men, 6-3; the fixtures hold only the women and RV has no search function, so Search is built from RV team models), `standin-states.js` (halftime, postponed, team to be decided, long names, a 49 game slate, copied from real RV rows), and the 300 px grey keyboard.

## Could not verify

- A real phone: no iPhone, no Samsung, no SF Pro, no real safe areas or keyboard, no phone text size setting.
- Real logos and photos. The sandbox cannot reach the image hosts, so every crest and face in the screenshots is the fallback, and the "with photo" player uses a drawn stand-in. Unseen and most at risk: a team's real logo sitting on its own colour field in the Today and Game panels, cut-out photos on colour discs, logos on the black board.
- Live data, the 20 and 30 second refresh, and the roll on a real score change.
- Video playback, auto advance and hold to pause against real clips.
- The `impeccable` launcher would not run (permission denied); its written guidance was followed by hand.

## Honest weaknesses

- Colour now depends on following teams. A person who follows nothing gets the black board and coloured chips only.
- Followed teams are still read from RV. A session follow changes the button, the search tile order and the panel colour, but does not add a row to My teams.
- The lead team is left out of the My teams rows because it is the panel above. Some may look for it in the list.
- Highlights sits below the day's games on Today, the price of getting tonight's games onto the first screen.
- No condensed display face; the numerals rely on weight, tracking and the thin dash.
- The neutral field (a team with no usable colour) is black in light and near white in dark, which is brighter than the new dark board.
- On the player chart a value can sit on the average line.
- Story viewer has no swipe between accounts and no shrink-to-circle close. Standings and Recruits are plain lists; there is no History.
- Tables swipe sideways with only a "Swipe for more" note as the hint.
