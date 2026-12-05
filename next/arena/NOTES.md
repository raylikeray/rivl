# Arena

**The idea in one sentence.** A scoreboard: the number is the largest thing on every screen, sections are opaque blocks on a concrete ground, team colour is solid and flat wherever one team owns something, and each screen has exactly one loud panel that holds the answer.

Open `index.html` (hub). `?fx=1` is sample data. `?theme=light|dark` is for review only; the app follows the phone.

## Live recheck fixes

- **Gender rule, one statement (`vs` in `components.js`).** A college name carries Men or Women everywhere, except inside a context that states it in plain sight: a games group under a "Men's College" or "Women's College" heading, a team page (the title now carries a "Men" or "Women" tag at title weight directly under the name), and a search tile headed Men or Women. My teams sublines read "Today vs Arizona Men"; when space forces it the school is abbreviated and the word stays ("at TEX Women"). Watch clip lines read "Duke Men, 97 sec".
- **Unrivaled:** the hero day, the hero time and "Season starts" all come from one Date in the device zone (`AR.when`).
- **No cut text:** row titles and sublines wrap to two lines; a line with shorter versions that still does not fit wraps; table names wrap inside their column; clip titles are shown in full; a long surname narrows the photo. A scan of 20 screens at 360, 390 and 430 with the long names in the fixtures found one remaining case class: a single word wider than its box (a story bubble label) ends in an ellipsis.

## Last list before the owner's phone

- **Hub** opens on live data; its links carry `fx=1` only after the reviewer switches to sample data.
- **No id, no link.** A row, tile or table name whose player or team has no id is drawn as plain content (one check, `hasId`, behind `playerHref` and `teamHref`).
- **Name rule for teams** (`AR.tname`, `AR.tnameHtml`): a college team always carries its gender word ("USC Men", "SC Women") and that word is never cut; the school drops to its abbreviation first. Applies to the Today hero, game header, Watch bubbles and cards, team page rows and a college player's header. Lists under a "Men's College" or "Women's College" heading leave the word to the heading.
- **Name rule for people and rows:** a row title wraps to two lines instead of being cut; box score and game log names wrap or use the wider name column.
- **Fit rule** (`AR.fit`, `data-fit`): text that may not fit carries shorter versions, tried in order after drawing: opponent's abbreviation, then no channel, then no weekday. Dates and times are never cut; an injury row leads with "Back Dec 9".
- **Unrivaled hero** shows the first listed tip time; "TBD" only when no game has a time.
- **Record card:** Neutral is hidden at 0-0, "Last 10" needs ten games played, a one game streak reads "Won 1".
- **Player chart:** a value label the average line would cross moves inside its bar, or above the line when the bar is short.
- **Skeletons** for Search (tiles) and Watch match their final layout, and Search shows the tile skeleton while it waits.
- **Roster:** the points column shows only when at least half the roster has a figure; every row shows number and position; a player with none says "No games".
- **One number formatter** (`AR.num`): per-game averages always one decimal ("16.0", "6.0"), whole counts whole, percentages one decimal.

Checked with fixtures at 360, 390 and 430 and with every image forced to fail: no cut text in any of the named places, no link with a missing id.

## Live round (after the first look with real ESPN data)

- **Live by default.** Every page fetches live data when opened by its address. Sample data is used only with `?fx=1`. Nothing stored by the hub is read. The cause of the failed team page: the link used `league=` while the pages read only `l=`, so it asked for NBA team 2579. Every page now reads both `l=` and `league=`. Separately, the old rule that switched a page to sample data after a failed live call is removed.
- **Not available is a designed state** (`AR.gone`): what happened in plain words, Try again when it was a load failure, Go back, Search. No mention of sample data.
- **Crest rule reworked, no dark plates** (`AR.crest`). Light neutral ground: the logo, plain. Dark neutral ground: the feed's `logoDark` when it exists, otherwise the logo with a hard 1 px light contour. On a team colour field or tile: the logo on a small white rounded chip, the same shape as the lettered chip a team with no logo gets. On light grounds and on the chip a faint dark hairline keeps a white mark visible. Checked with drawn stand-ins: a logo the same colour as its field, a white logo and a dark logo all stay visible in light and dark.
- **Search runs through one function, `AR.searchFn(text)`, which is `RV.search`.** The page draws what it returns (pair, team, whichOne, player, none) and does no ranking or pairing of its own. My own search index and the invented South Carolina men stand-in are deleted. Checked on the fixtures: South Carolina (Women 9-0, Men 7-1 with a next game), Carolina, Duke, Wildcats, Luka Doncic, zzqx.
- **Fit rules, measured against the screen width.** A followed team's name is "USC Women" (the model's `displayName`), or the school's abbreviation with the gender when name and record would not fit. The next game line drops to the opponent's abbreviation, then the channel, then the weekday. Search tiles let the day and time wrap and keep the channel only when it fits. Nothing is cut below an abbreviation; at 360, 390 and 430 no My teams line is cut.
- **Skeletons match the final layout.** Today's skeleton holds the real title, search field, bar and the same boxes; measured tops of the first six blocks are identical before and after data (8, 56, 108, 124, 324, 530).
- **Unrivaled before the season** (the model's `preseason`): Standings shows "Season starts Jan 8" instead of zeros, and games are grouped by the model's `hub.nextNights` (Boston and Los Angeles are separate).
- **Images.** Every image has an error path to the designed fallback in the same box, and a dark logo falls back to the normal logo first. No other workaround. The crest uses `logo` and `logoDark`; the player header uses the model's `photo`.

## Second fix round (judge 2: 7.4, "life" 6.5)

All rules live in tokens and components.

- **Logos:** first rule used dark plates in colour fields. Replaced in the live round above.
- **One neutral panel in dark.** A team or player with no usable colour now gets the same #2D2D31 board with the 2 px outline. The near white field is gone.
- **Zoom and narrow layouts.** Hero score is `min(72px, 18vw)`. Under 340 px the game header stacks name above score, score rows move their status under the teams, the player photo shrinks, the day switch wraps. Names never break inside a word: each word is its own box, lines break between words or after a hyphen, and a word wider than its line ends in an ellipsis. Table name and PTS columns are sized in rem so they grow with the text.
- **Charts.** Drawn at the real container width, so tick text is always 12 px and values 13 px. Game flow uses its full height (the empty band is gone).
- **One photo fallback.** Jersey number where known, otherwise initials, on team colour. Numbers seen on any page (roster, box score, player page) are remembered for the session, so Leaders and Roster agree.
- **Nothing followed.** A new user gets: the lead game on the home team's colour field, a compact "Pick your teams" row with Follow buttons, and tonight's games straight under it. A session follow adds a row to My teams and to the My teams page; an unfollow removes it. Order: live, today, upcoming, off-season last.
- **Where colour comes from, in order.** A game's loud panel is the followed side's colour; if neither side is followed, the home team's; the neutral board only when both sides are followed or the owner has no usable colour.
- **No grey pages.** Search shows followed teams, school answers and "Which one?" as solid team colour tiles. Watch opens on the latest missed game as a colour panel with its reel. Unrivaled clubs are colour tiles. Standings rows carry colour keys.
- **Motion that is felt.** Moving between pages uses cross-document view transitions: the loud panel carries over from Today to a game or a team, the bottom bar stays put, the rest cross-fades in 180 ms. Browsers without it simply cut. Off under Reduce Motion. The rest of the set is unchanged (digit roll, pulse, press, section rise, segment swap, field wipe, chart draw).
- **Today first screen.** My teams rows are 66 px (name, record, time, then one line with the next game and the last result with its play mark). With a team in the panel two rows show, otherwise three.

## Fix round after the first review (6.5, "life" 5)

- The loud panel takes a team's colour; avatar discs are team colour; team stat bars and the two charts (game flow, last games) are in team colour.
- Stacked team header; one wrapping rule; Search keeps its query for Back and clears on a tab return; follows save for the session under `arena-next:follows` (the live app's `hw:` keys are never written); no betting lines; win chance behind `AR.SHOW_WIN_CHANCE`, off.
- The gear opens My teams, the calendar opens a date sheet, browse doors open Stats (Leaders, Standings, Recruits), Watch is a real page, the story viewer has hold to pause and words under its buttons.
- Numerals: system face, weight 800, tabular, tight tracking, small units, a thin dash in score pairs.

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

- **Field:** the team colour if it stands off the ground by 1.3 to 1; else the second colour; else, for a real hue, lightness is moved until it does; else the neutral board. Ink is white when white reaches 4.5 to 1, otherwise near black. Inside a field, crests sit on dark plates and keys are drawn in the field's ink, so no second colour touches it.
- **Key, fallback crest, avatar disc** (on a block): 1.6 to 1 against the block; a real hue is lightened or darkened, otherwise the second colour.
- **Two similar teams** (Lab distance under 28): the away side takes its second colour, otherwise its key is hollow.

## Measured numbers

**Rule 3**

| | Light | Dark |
|---|---|---|
| Block against ground | 1.30 to 1 | 1.29 to 1 |
| Block outline against ground / block | 1.36 / 1.77 | 2.01 / 1.55 |
| Board (and neutral field) against ground | 15.18 | 1.52, plus a 2 px ink outline at 19 to 1 |

Section gap 32 px on every page; largest inner gap 16. Blur sheets: `shots/blur-light.png`, `shots/blur-dark.png`.

**Rule 4.** Text on block 19.7 light, 14.8 dark; quiet text 7.4 and 6.9; live red 6.6 and 5.1. On team colour (ink / quiet): California 18.5 / 12.0 (gold in dark, 12.3 / 8.1), Aces 8.3 / 6.0, Clemson 6.4 / 5.0, Lakers 9.6 / 6.7, Texas 4.6 / 4.6 (worst found).

**Audit this round.** 27 pages (every screen and state, the hub and the kit) in light and dark at 360, 390 and 430 wide, at a 300 px layout (130 percent page zoom) and at 130 percent text size. Checked: text under 12 px, contrast, tap targets under 44 px, sideways scroll, block overflow, the hero score overlapping a name, chart text scale, table name running under PTS, page errors. The first pass found a figures block 7 px too wide on Player at 300 px, a game label running under PTS on one player table, and kit charts scaled down; all three are fixed and re-checked.

**Positions on Today, six followed teams**
- 390 by 844: "Games" heading at y 530 to 557; the first game row at y 680 to 776; bar top 787. One full row is in view.
- 360 by 640: "Games" heading at y 530 to 557; bar top 583. The heading is in view; the first row is not.
- New user, 390 by 844: heading at 541; first row at y 691 to 787, ending exactly at the bar top (787).
- South Carolina tiles at 360 by 640 end at y 308; keyboard top 340.

## Data

Every number comes from RV. A score shows only when `status` is live or final; clocks are built from `clock.periodLabel` and `clock.display`; null teams, logos, photos, seasons and reel games render cleanly; every script and stylesheet carries `?v=`; a league with more than 12 games shows followed, live and ranked games first, then "All N games".

Review stand-ins, never used in live mode: `standin-states.js` (halftime, postponed, team to be decided, long names, a 49 game slate, copied from real RV rows) and the 300 px grey keyboard.

## Could not verify

- A real phone: no iPhone, no Samsung, no SF Pro, no real safe areas or keyboard. Zoom and text size were emulated, not set on a phone.
- Real logos and photos inside this sandbox. Every crest and face in the screenshots is the fallback; the crest rule was checked only with drawn stand-ins. The live paths could not be run here (ESPN is blocked), so the live fixes were checked only as far as: the page stays in live mode, reads the right league, and shows the designed state when the call fails. Four stacked contour shadows on every logo in dark theme may cost scrolling speed on an old phone.
- View transitions between pages: Chrome here supports them, but they were not watched on a phone; Safari needs 18.2 or later.
- Live data, the 20 and 30 second refresh, the roll on a real score change, video playback and hold to pause.
- One sample recruit photo address in the data returns 404 and falls back cleanly.
- The `impeccable` launcher would not run (permission denied); its written guidance was followed by hand.

## Honest weaknesses

- Inside a colour panel each logo sits on a small white chip. It is consistent with the lettered chips, but it is still a chip behind a logo; only the phone will say whether it reads as a box.
- Dark and light logo variants are chosen when the page is drawn, so flipping the phone's theme with a page open needs a reload to swap them.
- Search and Unrivaled now show several colour tiles at once. That is a deliberate break of "one loud panel", kept to pages where teams are the answer.
- A neutral-site or unfollowed game takes the listed home team's colour, which is a convention, not a fact about the game.
- Highlights sits below the day's games on Today.
- No condensed display face; the numerals rely on weight, tracking and the thin dash.
- On a 640 px tall phone only the Games heading, not a row, is in the first view.
- Story viewer has no swipe between accounts. Standings and Recruits are plain lists; there is no History.
- Tables swipe sideways with only a "Swipe for more" note as the hint.
