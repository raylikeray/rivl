# RIVL Deck: notes

## The idea, in one sentence
Every team and player is a card cut from the jersey: a solid team colour **face** that holds a picture or a number, and a paper **plate** that holds the logo, the name and the one answer you came for.

## How it answers the three review notes
- **No photo must look deliberate.** A face shows the photo when one loads. When none does, the jersey number fills the face in the team's second colour on the team colour mesh (initials when there is no number). The frame around it is the same in both cases: same face height, same trim line, same plate. A roster that is half photos and half numbers reads as one set (`shots/dark/team-duke-full.jpg`, and tested with 55 percent of Lakers photos forced to fail). No grey silhouette exists anywhere.
- **A new system, not a remix.** The old poster header put a name over a tall colour wash. Here colour never carries words that matter: the face carries a picture or a number in computed ink (photo, jersey number, record, score), and everything you read sits on paper. Logos never sit on team colour, so a blue Duke logo cannot vanish into a blue card. Headers are 128 px (team) and 208 px (player), not 417.
- **Answers stay readable.** Each full card has an answer block on its plate: live score or next game for a team, the season line for a player. Lists of facts (scores, records, tables, injuries) are plain paper groups, never cards. My Teams is a vertical stack of tickets, not a sideways shelf, so six teams scan top to bottom.

## Fix round after the judge's review (Dec 5)
Every "must fix" item and the coordinator's shared rules, done as token or component changes:

| Item | Change |
|---|---|
| Answer on the face | A tile with no photo shows its fact at 40 px: the stat value with its unit (leaders), the rank (recruits), the jersey number (roster). Never initials. Shots with every image blocked: `shots/no-images/` |
| One loud panel per screen | Today leads with a full card for the followed team that is live or plays today: 40 px score (or the tip time at 28). Nothing else in the first screen is over 28 except the page title at 34. Team and Player: the header card. Game: the two score cards |
| Calm stubs | Superseded in the second round below |
| Game hierarchy | Tile numbers are capped at 40 px, so the 56 px score is the largest thing |
| Team order | Header, Record, Leaders, Injuries, Schedule (compact rows, 8 showing), Roster (all players) |
| Games in the first screen | "Games" title sits at y 620 to 648 on 390 by 844 (bar top 786), 524 to 552 on 360 by 640 (bar top 582), 598 to 626 on 430 by 932. On phones under 700 px tall My teams shows the lead card plus one ticket instead of two. Highlights moved below Games to make this possible |
| Search state | The query lives in the address. Open a result, press Back: same query, same results. Arrive by the Search tab: empty field. Tested |
| Follows | Kept for the visit in sessionStorage under `rivl-deck-preview:follows`. The live app's `hw:` keys are never written (checked: 0 keys). Today and My teams read the overrides |
| Betting lines | Removed. Win chance is drawn nowhere; `SHOW_WIN_CHANCE` in `components.js` is the one switch for any future use |
| From Ledger | Game flow under the score on live and final games. Last games bars against the season average under the season line on Player. Both in team colour on paper, lifted to 3 to 1 against the paper |
| From Arena | "Which one?" groups a school into one tile with its programmes as rows. Two schools end at y 304, clear of a 300 px keyboard on 360 by 640 (keyboard top 340). The school pair ends at 326 |
| Motion | Score digits roll on change (live pages re-ask every 30 s; demo button on the kit), live pulse, card press, sections arrive once on first paint, segment content cross-fades, bars grow, sheet slides up. All off under reduced motion; none moves layout |
| Dead ends | My teams opens a My teams page. The date button opens a day sheet (7 days each way) and redraws Games in place, no reload. Browse doors go to Stats (leaders, standings, recruits) and My teams. Watch is a real page |
| Names | One rule (`name()` and `--name-lines`): up to two lines, breaks only at spaces and after hyphens, a word too long for the line is cut with an ellipsis, size never changes |
| Today height | 2,957 px at 390 wide (was 3,322 in the judge's run) |

Also fixed from the judge's "later" list: avatar discs use computed ink (no contrast failures), whole ticket is one link (no small targets), the view transition error no longer reaches the console, logos are asked for once at the address RV gives (no guessed dark address; dark gets a light contour instead), radii 8 px and 28 percent removed, line score fits at 360, containers documented as two: the card (full, tile, ticket cuts) and the paper group.

## Second fix round, after judge 2 (Dec 5)

| Item | Change |
|---|---|
| My teams stubs | Gone. Every ticket has a paper badge with the logo at 32 px and no contour. No colour band on any list row; the logo is the colour. Tickets are 76 px. The lead card keeps its colour band as the one loud panel |
| Logos | Never on their own team colour, never a contour on a face. The lead card's band carries words only; its logos sit on the paper beside the score. Search "My teams and players" are plain 44 px crests with a name, no ring |
| Fallback mark | The team abbreviation on a flat team colour chip at every size (LAL, LV, DUKE) |
| Face numbers | Second colour only when its saturation is over 40 percent and it reaches 4.5 to 1; otherwise ink. Rule written in `tokens.css` |
| Unrivaled | Game rows and club cards are plain elements, not links, until a page exists |
| Sizes | Every size in both CSS files is a multiple of one unit token `--u` (one sixteenth of a rem; one seventeenth on iPhone, where the page follows Dynamic Type). Type and layout scale together |
| Narrow layouts | Team header: crest and Follow on one row, standing line under. Score rows: name keeps 96 px, status drops under the teams, in a container query. Figures go two by two. Lead score line and day row wrap |
| Tidy | Bold inside heavy text no longer becomes 900. The auto margins that made 20 and 23 px gaps in tiles and school cards are removed. Top "My teams" button removed. My teams sorts live, today, upcoming, off-season last. Date button sits in the day switch row |
| New user | With nothing followed, Today opens with "Pick your teams": a shelf of six teams from tonight's games in their colours, each with Follow, then Games. Review link: hub, "Today, new user" (`?new=1`) |

Measured in this round (same at light and dark):

| Check | 390 by 844 | 360 by 640 | 430 by 932 |
|---|---|---|---|
| Games title, six teams followed | y 524 to 552 | y 438 to 466 | y 524 to 552 |
| First full game row | y 672 to 748 | 586 to 662 | 672 to 748 |
| Bottom bar starts at | 786 | 582 | 874 |
| New user: Games title / first row | 320 / 468 to 544 | 320 / 468 to 544 | 320 / 468 to 544 |
| Today height | 2,857 | 2,821 | 2,857 |

So at 390 by 844 one whole game row is in the first view, and at 360 by 640 the heading is (the first row starts 4 px under the bar). Other numbers: paper on ground 1.36 light and 1.34 dark, lowest coloured face on ground 1.52 and 1.61, lowest text contrast 4.59, 0 contrast failures, 0 tap targets under 44 px, smallest text 13 px, 6 text sizes at most, section gap 32 against 12, 0 px sideways overflow, at all three sizes.

Zoom: at a 300 px wide layout (130 percent page zoom) and at 130 percent text size on 390 and 360 wide, light and dark, nine screens each: 0 px sideways overflow, 0 overlaps (Follow against the standing line, names against scores, record cells), 0 names cut below six letters. Shots in `shots/zoom-130/`. The day switch labels wrap the Date button to its own row at 300 px.

Not re-measured: the judge's own nested gap probe (I removed the cause but did not run his script), and the weight count by his method.

## Live review round (Dec 5, after the first look with real ESPN data)

| Item | Change |
|---|---|
| Search | One function, `find()` in `screens.js`, feeds the results screen, and it only reshapes `RV.search(query)`: pair, which one, more teams, players. The page's own index and `search-standin.js` are deleted. Exact matches lead because the data layer orders them. Team rows and choice rows carry logos |
| Team names | One rule, `DK.teamName` and `DK.teamNode`: a college team prints the data layer's `displayName` ("USC Women"); a pro team its short name. Used on tickets, the lead card, score rows, game headers, team headers, standings, injuries, story labels |
| Names that do not fit | A team name is swapped for its abbreviation (with the gender word) before anything is cut, by `DK.fit`, after every draw, swap and resize. The line score uses the same rule |
| Player chart | Value labels sit above their bars. When the average line would cross a label, the label moves to just above the line. No label is crossed |
| Images | Every logo and photo has an error path to the made mark, jersey number or initials disc. With all images failing, the position and size of every section, card and row on ten screens is identical to the run with images (compared by script). To get there: the mark column in score rows is one fixed width, and a tile keeps its value line when the value moves to the face |
| Logos | Always on paper. Checked by script on nine screens: no logo inside a team colour face. In dark the data layer's `logoDark` is asked for first, then the standard logo with a light contour, then the mark. The story viewer's logo sits on a paper disc |
| Skeleton | Today's skeleton draws the real header, search field and section titles, with bones the size of the lead card, tickets, day switch and game rows. Section titles are at the same y before and after (My teams 136, Games 524) |
| Direct links | Every page opens by itself, live by default, `?fx=1` for sample data, and accepts `l=` or `league=`. An id with no data shows "This team is not available" (also player, game) with a way back |
| Unrivaled | One block per arena from `hub.nextNights`; standings hidden while `standings` is null |
| Small | Empty record figures are dropped; no Neutral tile for a pro team at 0-0; "back tomorrow" in lower case |

Measured again at 360, 390 and 430 wide, light and dark: paper on ground 1.36 and 1.34, lowest text contrast 4.59, 0 contrast failures, 0 tap targets under 44 px, smallest text 13 px, section gap 32 against 12, 0 px sideways overflow. Games title at y 524 to 552 on 390 by 844 with the first row at 672 to 748 (bar 786); at 360 by 640 the title is at 542 to 570 (bar 582): in view, but by 12 px only, because team names with a gender word wrap sooner there. Zoom checks (300 px layout, 130 percent text): 0 overflow, 0 overlaps, 0 hard cuts. Today is 2,939 px tall at 390.

Still not seen: this build on a phone with live data. The fixes above were checked with sample data and drawn stand-in images only.

## Before the phone (Dec 5, after the live pass)

| Item | Change |
|---|---|
| Hub | Live data is the default and hub links carry no `?fx=1` unless Sample data is picked. A quiet "Open the app" row goes to `today.html` |
| Gender word | Never the part that is cut. Player header and bar ("Duke Men"), Watch rail and clip rows, story labels, game rows, ticket lines and search rows all swap the school for its abbreviation first ("SC Women") |
| Rank and jersey numbers on photos | Sit on a chip in the face colour with computed ink |
| Same form in one game | The two names of a game (score row, game header, line score) are both full or both short |
| Numbers | One formatter, `DK.num`: per game averages always one decimal (32.0), percent one decimal only when needed (53%), margin signed with one decimal (+6.0), counts whole |
| Names in tables | Player names wrap to two lines instead of being cut. Leader tiles carry the team abbreviation and the short stat label only |
| Roster tiles | A tile with no stat shows class year or position on the value line, so no tile has an empty half |
| Team | Conference standing hidden while the conference record is 0-0. Record rows use as many columns as they have cells |
| Stamps | "Updated 5 min ago" under an hour; "Last updated" with day and time when older |
| Unrivaled | The date heading comes from the first game's local start |

Checked with sample data at 360, 390 and 430 wide, light and dark: 0 contrast failures (lowest 4.59), 0 tap targets under 44 px, smallest text 13 px, 0 px overflow, section gap 32 against 12. With every image failing, ten screens keep identical positions and sizes. Left as is: at 360 wide one row in a list can show the short form ("SCST Women") beside a full name that fits.

## Live recheck round (Dec 5)

| Item | Change |
|---|---|
| Dates | Injury rows lead with a short date ("Back Dec 9") and the line wraps to two; no date is cut |
| Schedule rows | The channel is dropped before anything is cut; the opponent shortens next |
| One source per number | The player's season line and the current season row of the career table are made the same: the feed with more games played wins, and the games count is printed from it |
| Watch | Clip titles and game titles wrap to two lines. Story labels follow the name rule on two lines. A team name is only abbreviated when it does not fit |
| Faces never blank | A card face and an avatar start as the no-photo face; the photo takes over only when it has loaded. A slow or missing photo leaves the designed face |
| Long single words | A word wider than its line breaks once with a hyphen, both halves showing (Mamukelash-vili on a tile). Sub lines in rows and tile captions wrap to two lines |

Scan for cut text on 25 sample screens at 360, 390 and 430 wide: 0 at 390 and 430; 1 at 360 (a clip title longer than two lines). Other measured checks unchanged: 0 contrast failures, 0 small tap targets, 0 px overflow, layout identical with every image failing. Today is 2,975 px tall at 390. Sample data only: the long real names tested are the ones in the fixtures.

## Token table (all in `tokens.css`)
| Kind | Values |
|---|---|
| Text sizes (6) | 34, 28, 22, 17, 15, 13. Nothing under 13 px. Names: `--name-lines: 2` |
| Numeral sizes (4) | 56 game score, 40 primary figure and the fact on a tile face, 28 row score, 22 tile value |
| Jersey art size (1) | 96, the number on a player's full card when there is no photo |
| Weights (3) | 400, 600, 800 |
| Space (7) | 4, 8, 12, 16, 24, 32, 48 |
| Radius (3) | 12, 20, 28 (circles for people and fallback marks) |
| Motion | easings: one out, one in. Durations: 90, 180, 320 ms |
| Neutrals, light | ground #DCDDE3, paper #FFFFFF, well #EFEFF3, text #0A0A0C, quiet #55565C, line #D3D4DA |
| Neutrals, dark | ground #000000, paper #232327, well #303036, text #FFFFFF, quiet #A6A7AE, line #3F4047 |
| Live red (the only fixed colour) | #B31B13 light, #FF5A4F dark |
| Logo contours | white on a team colour badge; light on dark paper |
| Font | System stack only (SF Pro on iPhone, Roboto on Samsung). `ui-rounded` for numerals on iPhone, falling back to the system face. No downloaded font |

Team colour rule (in `components.js`, `paint`): the face keeps the raw team colour when its luminance is between 0.035 and 0.50. Darker colours are lifted toward white (navy stays navy), lighter ones use the second colour or are lowered. Ink is white when white reaches 4.5 to 1, otherwise black. Quiet ink is ink mixed toward the face and held at 4.5 to 1. A number on a face uses the second colour only when that reaches 4.5 to 1, otherwise ink. No colour gives the slate face. Two teams closer than 0.14 in OKLab in one game: the away team moves to its second colour or is shifted. Faces are the same in light and dark.

## Measured (Chrome, sample data, 20 screens, at 360 by 640, 390 by 844 and 430 by 932, light and dark)
The numbers were the same at all three sizes.

| Check | Light | Dark |
|---|---|---|
| Section edge: paper on ground | 1.36 to 1 | 1.34 to 1 |
| Lowest coloured face against ground | 1.52 to 1 | 1.61 to 1 |
| Lowest text contrast found | 4.61 to 1 | 4.61 to 1 |
| Text runs under the required contrast | 0 | 0 |
| Tap targets under 44 px | 0 | 0 |
| Smallest text | 13 px | 13 px |
| Text sizes on the busiest screen | 6 | 6 |
| Gap between sections / largest gap inside one | 32 / 12 | 32 / 12 |
| Sideways page overflow | 0 px | 0 px |
| Console errors in the interaction run | 0 | not run |

Team colour on a face, earlier run (ink / quiet ink, to 1): Nuggets lifted to #263853: 11.83 / 6.98. Cal lifted to #2b3a45: 11.63 / 6.90. Warriors on second colour #1d428a: 9.55 / 5.80. Aces kept, black ink: 8.82 / 5.62. Lakers: 9.59 / 5.81. Hawks: 5.88 / 4.78. Kentucky at Kansas: Kentucky shifted to #5c7cc2, ink 5.14.

Blur test was looked at in the first round only (sections countable, dark clearer than light). The block colours have not changed since.

## Not verified
- No real phone. No iPhone, no Samsung. SF Pro, SF Rounded and Roboto rendering were not seen; the shots use Chrome's Linux fonts.
- No live data. The sandbox cannot reach ESPN. Every screen was run with `?fx=1`. The live path is written (live unless `?fx=1` or offline, with a fall back to sample data on a feed error) but untested.
- No real logos or headshots. Shots use drawn stand-in emblems and one drawn bust in six tones, served by the test script. How real logos sit on paper, and how real cut out headshots crop in the 104 px tile face, is unseen. Recruit photos from On3 may not be cut outs; the tile crops them with cover, which is untested.
- Logos on a team colour badge and on dark paper rely on a thin contour drawn with a CSS drop shadow. Seen only on drawn stand-in emblems. A real logo on its own team colour is the largest unknown in this direction.
- Cross page card growth uses the View Transitions API (Chrome 126, Safari 18.2). Not seen on a phone. Without support pages simply load.
- Video: the story viewer plays the clip's mp4 when it loads. In the sandbox it never loads, so only the stand-in surface was seen.
- Text size setting of the phone (Dynamic Type) was not tested; sizes are in px.

## What is stand-in or missing
- Search now comes from `RV.search`. "Carolina" answers with the South Carolina pair first, so the "Which one?" state is shown with "Wildcats".
- Postponed, undecided team, halftime and very long names are not in the sample data. They are on the kit page, made by changing real rows.
- Follows and recent searches last for the visit only. A team followed in the visit shows on Today only if `RV.team` can answer for it.
- Stats, Watch and My teams are simple pages built from the same components. History and past seasons are not built.
- The score roll was seen only through the demo button on the kit; live refresh could not run in the sandbox.
- Sample data gives no games for other days, so the day sheet shows empty leagues there.

## Remaining weaknesses
1. Nothing has been seen with a real logo, a real photo or playing video, on any phone. Judge 2's list in his section 8 stands in full.
2. The iPhone Dynamic Type rule (`font: -apple-system-body` with a 17 unit base) is written from memory and untested on an iPhone. If it misbehaves, delete that one line in `tokens.css` and the page falls back to plain rem.
3. My teams is now white rows with logos. With real logos that is the calm reading the judges asked for; with fallback chips it is plainer than before.
4. Today shows three followed teams (one lead card and two tickets); the rest are behind "All 6".
5. In the no-logo fallback the lead score line shows the abbreviation twice (chip and text).
6. Slate cards remain for teams with no colour and uncommitted recruits.
7. Tiles still cost height: a 17 player roster is six rows of cards.
8. System font only; iPhone gets rounded numerals and Samsung does not, so the two phones will not match.
9. Light theme separation (1.36 to 1) passes but is weaker than dark.
10. Day switch labels still shorten with an ellipsis if a phone is both narrow and at large text.
