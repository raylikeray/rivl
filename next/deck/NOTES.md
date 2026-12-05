# RIVL Deck: notes

## The idea, in one sentence
Every team and player is a card cut from the jersey: a solid team colour **face** that holds a picture or a number, and a paper **plate** that holds the logo, the name and the one answer you came for.

## How it answers the three review notes
- **No photo must look deliberate.** A face shows the photo when one loads. When none does, the jersey number fills the face in the team's second colour on the team colour mesh (initials when there is no number). The frame around it is the same in both cases: same face height, same trim line, same plate. A roster that is half photos and half numbers reads as one set (`shots/dark/team-duke-full.jpg`, and tested with 55 percent of Lakers photos forced to fail). No grey silhouette exists anywhere.
- **A new system, not a remix.** The old poster header put a name over a tall colour wash. Here colour never carries words that matter: the face carries a picture or a number in computed ink (photo, jersey number, record, score), and everything you read sits on paper. Logos never sit on team colour, so a blue Duke logo cannot vanish into a blue card. Headers are 128 px (team) and 208 px (player), not 417.
- **Answers stay readable.** Each full card has an answer block on its plate: live score or next game for a team, the season line for a player. Lists of facts (scores, records, tables, injuries) are plain paper groups, never cards. My Teams is a vertical stack of tickets, not a sideways shelf, so six teams scan top to bottom.

## Token table (all in `tokens.css`)
| Kind | Values |
|---|---|
| Text sizes (6) | 34, 28, 22, 17, 15, 13. Nothing under 13 px |
| Numeral sizes (4) | 56 game score, 40 primary figure, 28 row score, 22 tile value |
| Jersey art sizes (2) | 64 tile, 152 full card (the number as the picture, not text to read) |
| Weights (3) | 400, 600, 800 |
| Space (7) | 4, 8, 12, 16, 24, 32, 48 |
| Radius (3) | 12, 20, 28 |
| Motion | easings: one out, one in. Durations: 90, 180, 320 ms |
| Neutrals, light | ground #DCDDE3, paper #FFFFFF, well #EFEFF3, text #0A0A0C, quiet #55565C, line #D3D4DA |
| Neutrals, dark | ground #000000, paper #232327, well #303036, text #FFFFFF, quiet #A6A7AE, line #3F4047 |
| Live red (the only fixed colour) | #B31B13 light, #FF5A4F dark |
| Font | System stack only (SF Pro on iPhone, Roboto on Samsung). `ui-rounded` for numerals on iPhone, falling back to the system face. No downloaded font |

Team colour rule (in `components.js`, `paint`): the face keeps the raw team colour when its luminance is between 0.035 and 0.50. Darker colours are lifted toward white (navy stays navy), lighter ones use the second colour or are lowered. Ink is white when white reaches 4.5 to 1, otherwise black. Quiet ink is ink mixed toward the face and held at 4.5 to 1. No colour gives the slate face. Two teams closer than 0.14 in OKLab in one game: the away team moves to its second colour or is shifted. Faces are the same in light and dark.

## Measured (Chrome, 390 by 844, sample data, 16 screens per theme)
| Check | Light | Dark |
|---|---|---|
| Section edge: paper on ground | 1.36 to 1 | 1.34 to 1 |
| Lowest card face against ground | 1.52 to 1 | 1.61 to 1 |
| Lowest text contrast found | 4.61 to 1 | 4.61 to 1 |
| Text runs under the required contrast | 0 | 0 |
| Quiet text on paper / ground / well | 7.31 / 5.40 / 6.38 | 6.53 / 8.76 / 5.47 |
| Live red on paper / ground | 6.81 / 5.03 | 5.09 / 6.83 |
| Tap targets under 44 px | 0 | 0 |
| Text under 12 px | 0 (smallest is 13) | 0 |
| Text sizes on the busiest screen | 6 | 6 |
| Gap between sections / largest gap inside one | 32 / 12 | 32 / 12 |
| Sideways page overflow | 0 px | 0 px |

Team colour on a face (ink / quiet ink / jersey number, to 1): dark team Nuggets #0e2240 lifted to #263853: 11.83 / 6.98 / 7.45. Dark team Cal #031522 lifted to #2b3a45: 11.63 / 6.90 / 7.30. Light team Warriors #fdb927 uses second colour #1d428a: 9.55 / 5.80 / 5.52. Light team Aces #a7a8aa kept, black ink: 8.82 / 5.62. Mid team Lakers: 9.59 / 5.81 / 5.55. Mid team Hawks: 5.88 / 4.78 / 3.40. Similar pair Kentucky at Kansas: Kentucky shifted to #5c7cc2, ink 5.14.

Blur test: full page shots blurred at 12 CSS px were looked at for Today, Team, Game and Player. Sections stay countable in both themes. Dark is the clearer of the two; light relies on white blocks against a mid grey ground.

Search above a 300 px keyboard area: the Women and Men pair ends at y 334. That clears the keyboard on 390 by 844 (keyboard top 544), 375 by 667 (367) and 360 by 640 (340, by 6 px). The three "Which one?" tickets end at y 392: clear on 844 tall phones, but the third is partly covered on phones 667 px tall or shorter.

## Not verified
- No real phone. No iPhone, no Samsung. SF Pro, SF Rounded and Roboto rendering were not seen; the shots use Chrome's Linux fonts.
- No live data. The sandbox cannot reach ESPN. Every screen was run with `?fx=1`. The live path is written (live unless `?fx=1` or offline, with a fall back to sample data on a feed error) but untested.
- No real logos or headshots. Shots use drawn stand-in emblems and one drawn bust in six tones, served by the test script. How real logos sit on paper, and how real cut out headshots crop in the 104 px tile face, is unseen. Recruit photos from On3 may not be cut outs; the tile crops them with cover, which is untested.
- In dark, logos are asked for from ESPN's `500-dark` folder first, with a fall back to the standard file, and every logo gets a thin light contour. The dark folder address is a guess from memory and must be checked on a phone.
- Cross page card growth uses the View Transitions API (Chrome 126, Safari 18.2). Not seen on a phone. Without support pages simply load.
- Video: the story viewer plays the clip's mp4 when it loads. In the sandbox it never loads, so only the stand-in surface was seen.
- Text size setting of the phone (Dynamic Type) was not tested; sizes are in px.

## What is stand-in or missing
- Search: RV has no search model. The screen builds an index from `RV.today`, `RV.standings` and `RV.leaders`. The sample data has no South Carolina men's team, so `search-standin.js` adds one in sample mode only, with an invented record and game line. Live, the screen should ask `RV.team` for both programmes.
- Postponed, undecided team, halftime and very long names are not in the sample data. They are on the kit page, made by changing real rows.
- Follow buttons change for the visit only (RV does not write follows). Recent searches are kept for the visit only.
- Stats is a small extra screen (leaders) so the bottom bar has no dead tab. Watch opens the story viewer. Standings, rankings, recruits list and the Watch tab are not built.
- The day switch reloads the page. Back keeps scroll through the browser, not through code.

## Honest weaknesses
1. It still leans on pictures. With real photos missing for most college and high school players, many screens will be walls of numbers on colour. That is designed, but it is a different, louder app than the photo version in these shots.
2. Slate cards. Teams with no colour and uncommitted recruits all get the same dark grey face, so a recruits shelf is mostly grey.
3. Length. Tiles cost height: a 17 player roster is six rows of cards, and Today is about 3,500 px tall. Lookups that are a glance in a table take a scroll here.
4. Colour is loud on Today. Four tickets with coloured stubs sit above everything. Stacked colour bands were rejected before; these are separate rounded cards with gaps, but the risk is real.
5. Tile names. Last names over 9 letters drop to 13 px and wrap; a single word over about 13 letters is clipped.
6. Same player twice. Team and game leaders can show one player on two tiles (points and assists).
7. Light theme separation (1.36 to 1) passes the rule but is plainly weaker than dark.
8. The trim line under a face disappears when a team's second colour is white on a light theme.
