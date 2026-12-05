# Arena

**The idea in one sentence.** A scoreboard: the number is the largest thing on every screen, sections are opaque blocks on a concrete ground, and each screen has exactly one loud panel, either the black "board" (a game, two teams, neutral) or one solid team colour field (a page about one team or player).

Open `index.html` (hub). `?fx=1` is sample data. `?theme=light|dark` is for review only; the app follows the phone.

## What changed from the written spec, and why

- **Stronger block edge.** Ground went from #F3F3F1 to #E3E2DE and the dark block from #18181A on #0C0C0D to #202023 on #000000. Blocks also carry a 1 px outline. No shadows anywhere.
- **The board.** The spec had the primary score on a plain surface. It is now on an ink panel (near black in light, near white in dark) whose inks flip inside it. This is what stops the neutral screens from reading as a stats terminal, without breaking "two colours never touch".
- **No Archivo.** The font could not be included without a network install, so the system face is used at weight 800 with tabular figures and tight tracking. `font-stretch` is not used, so nothing depends on SF or on a width axis.
- **No tracked caps labels.** The only capitals are stat abbreviations (PTS, REB).
- **Team page.** The logo sits on the ground in the header. The colour field holds type and numbers only, so a logo never sits on its own colour.
- **Player with no photo.** The jersey number fills the photo's place in the field. Initials never sit behind a face.
- **Three plate numbers on the player header, not four.** Four 44 px numerals do not fit 360 px.
- **Game header.** Stacked team lines (the same score row, at 72 px), because two 72 px scores plus two logos do not fit one line at 390 px.

## Tokens (`tokens.css`)

| Kind | Values |
|---|---|
| Text sizes (7) | 34, 28, 22, 17, 15, 13, 12 (12 is column labels only) |
| Numerals (4) | 72 hero, 44 plate, 28 row, 20 cell. Weight 800, tabular |
| Weights (3) | 400, 600, 800 |
| Spacing (7) | 4, 8, 12, 16, 24, 32, 48 |
| Radii (3) | 4, 8, 12 (circles for avatars and story rings) |
| Easings (2) | out (.16, 1, .3, 1), in (.7, 0, .84, 0) |
| Durations (3) | 90, 180, 300 ms |
| Light | ground #E3E2DE, block #FFFFFF, inset #EEEDE9, ink #0B0B0C, ink2 #55555A, line #DCDBD6, edge #C4C3BD, live #B42318, board #0B0B0C |
| Dark | ground #000000, block #202023, inset #2D2D31, ink #F4F4F2, ink2 #A8A8AE, line #36363B, edge #3F3F45, live #FF5347, board #F4F4F2 |

No brand colour. Buttons and the active segment are the ink colour. Team colour and one live red are the only colours.

## Team colour rule (`AR.field`, `AR.key`, `AR.keys` in `components.js`)

- **Field** (one team): the team colour if it stands off the ground by 1.3 to 1; else the second colour; else, for a real hue, lightness is moved until it does; else (black, white, grey, none) a neutral ink field. Ink on the field is white when white reaches 4.5 to 1, otherwise near black. Quiet text on a field is ink mixed 80 percent, used only if it still reaches 4.5.
- **Colour key and fallback crest** (on a block): needs 1.6 to 1 against the block; a real hue is lightened or darkened, otherwise the second colour.
- **Two teams with similar colours** (Lab distance under 28): the away side takes its second colour if that is different enough, otherwise its key is drawn hollow. Duke against Kentucky: distance 12.7, so Duke's key is hollow in light and white in dark.

## Measured numbers

Measured in Chrome from computed styles (the kit page prints them live).

**Rule 3, block edge**

| | Light | Dark |
|---|---|---|
| Block against ground | 1.30 to 1 | 1.29 to 1 |
| Block outline against ground / block | 1.36 / 1.77 | 2.01 / 1.55 |
| Board against ground | 15.18 | 19.07 |

The shade difference alone passes the 1.25 rule in both themes. The outline is extra; it passes 1.5 against both sides only in dark.

- Gap between sections: 32 px on every screen (measured on all screens). Largest gap inside a section: 16 px.
- Blur test: `shots/blur-light.png`, `shots/blur-dark.png` (12 px gaussian at 1x). Sections stay countable and the board or field is the first thing seen.

**Rule 4, text**

| Pair | Light | Dark |
|---|---|---|
| Text on block | 19.7 | 14.8 |
| Quiet text on block / on ground | 7.4 / 5.7 | 6.9 / 8.9 |
| Live red on block | 6.6 | 5.1 |

Text on team colour, ink / quiet / field against ground:

| Team | Light | Dark |
|---|---|---|
| Dark: California #031522 | white 18.5 / 12.0 / 14.28 | swaps to gold #ffc423, black 12.3 / 8.1 / 13.17 |
| Light: Aces #a7a8aa | black 8.3 / 6.0 / 1.84 | black 8.3 / 6.0 / 8.82 |
| Mid: Clemson #f56600 | black 6.4 / 5.0 / 2.39 | black 6.4 / 5.0 / 6.78 |
| Lakers #5c2f83 | white 9.6 / 6.7 / 7.40 | white 9.6 / 6.7 / 2.19 |
| Texas #bf5700 (worst found) | white 4.6 / 4.6 / 3.54 | white 4.6 / 4.6 / 4.58 |
| Warriors #fdb927 | black 11.4 / 7.7 / 1.33 | black 11.4 / 7.7 / 12.15 |
| No colour (Mercyhurst) | neutral, 19.7 | neutral, 17.9 |

An automated pass over every text node on every screen (light at 390, dark at 360) found no text under 4.5 to 1 (3 to 1 for large), no text under 12 px, no tap target under 44 by 44, and no sideways page scroll. The one exclusion is the decorative jersey number on a no-photo player header.

## Components (`components.css`, `components.js`)

Score row (three sizes: row, plate, hero), section block, board, colour field, list row, segmented control (filled, no sliding box), page header, team header, player plate, follow mark, crest, avatar, colour key, story circle, bottom bar, stat table (name and PTS pinned, rest swipes), figures, two-sides compare row, tiles, search field, buttons, skeleton, empty state, stamp. `kit.html` shows all of them in both themes. Screens (`screens.js`) add no styles.

## Motion

Digits of the primary number roll in once on load (40 ms stagger). On a live game page the score is asked for every 20 seconds; only a changed digit rolls, then that team's colour key flashes. The colour field wipes in from the leading edge in 300 ms. Live has a pulsing dot. Press scales to 0.96 in 90 ms. Everything stops under Reduce Motion. The kit has a "Score a basket" button to see the roll.

## Data

Every number comes from RV. After the data layer review: a score shows only when `status` is live or final; clocks are built from `clock.periodLabel` and `clock.display`; a missing team, logo, photo, leaders team, reel game or season renders cleanly; every script and stylesheet carries `?v=`; a league with more than 12 games shows followed, live and ranked games first, then "All N games".

Three review stand-ins, none used in live mode:
- `standin-search.js`: **invented** South Carolina men (6-3, next game). The fixtures hold only the women, and RV has no search function. Search is built from RV team models (standings rows, Today's game rows and followed teams).
- `standin-states.js`: halftime, postponed, "team to be decided", very long names and a 49 game slate, made by copying real RV rows and changing status fields. See `today.html?fx=1&state=edge` and the kit.
- The keyboard on the search screens is a 300 px grey stand-in.

## Could not verify

- **A real phone.** Everything was tested in desktop Chrome with a phone viewport (360, 390, 430 wide). No iPhone, no Samsung, no real safe areas, no real keyboard.
- **SF Pro.** The sandbox rendered the system stack with its own font, so the iPhone look is unseen. Nothing depends on SF-only features.
- **Real logos and photos.** The sandbox cannot reach ESPN's image host. Every screenshot shows the designed fallback crest (a solid chip in the team colour) and initials or jersey numbers. The "with a photo" player shot uses a drawn stand-in bust. How real logos sit on the black board in light theme, and how dark logos sit on dark blocks, is unseen.
- **Live data.** Only fixtures were used. The live path, the 20 second refresh and the number roll on a real score change did not run against ESPN.
- **Video.** Clips cannot be reached here, so the viewer shows its placeholder. Playback, hold to pause and auto advance timing against real clips are untested.
- **Text size setting.** Sizes are in rem, but large text settings were not tested.
- The `impeccable` skill's context launcher would not run (permission denied); its written guidance was followed by hand.

## Honest weaknesses

- Outside the one board or field, the page is black, white and grey. With real logos there is more colour than the screenshots show, but Today has no team colour field at all. If Ray reads that as lifeless, this direction loses.
- The white board in dark theme is bright. It is the point of the screen, but it may feel harsh at night.
- A neutral field (a team with no usable colour) looks the same as the board.
- 28 px scores on every row make a long college slate heavy. It is easy to read and not quiet.
- No condensed display face, so the numerals are plain system heavy. It is less distinctive than the Archivo plan.
- Follow buttons show the tap but do not save (RV follows are read only). The calendar button, settings button and browse doors lead nowhere yet. Watch in the bottom bar opens the story viewer; there is no Watch tab. Stats holds leaders only.
- Story viewer: tap zones, pause, sound, close and swipe down exist; swipe between accounts, hold to pause and the shrink-to-circle close do not.
- Back and scroll restoration rely on the browser's own history.
- Tables swipe sideways with name and PTS pinned. The only hint is the "Swipe for more" note.
