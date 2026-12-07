// Every component, one import for screens: import * as ui from '../ui/components/index.js'
export { icon, logo, tc, timeParts, perGame, pct, ordinal, teamName, rowName, shortName } from './util.js';
export { glyph, calendarGlyph } from './glyphs.js';
export { avatar, initialsOf } from './avatar.js';
export { iconButton, navBar, pageHeader, tabRow, leaguePills, segmented, hideAll, followButton } from './chrome.js';
export { gameRow, showScore, describe, leagueCard, leagueMark, clockParts, formChips } from './games.js';   // round 10: one game row family
export { card, secTitle, strip, listRow, followRow, factsGrid, topPlayers, empty, failNote, skeleton, badge, statusBadge, resultBadge } from './blocks.js';
export { standings, legend, statTable } from './table.js';
export { sourceLine, trending, heroArticle, listArticle, gameEmbed, clipEmbed, categoryRow, articlePage, injuryRow as newsInjuryRow, recruitCard } from './news.js';
export { lastGames, shotChart } from './charts.js';
export { menuPill, choicePills, toolRow, face, statRow, schoolMark, commitLine, seeAll, footNote, toggle, chips, schoolPair, answerCard, compareCard } from './lists.js';
export { nextCard, teamForm, seasonTable, injuryRow, commitCard, clipTile, lastGameCard, shootingCard } from './profile.js';
export { bandShell, rootHead, entityHead, plainHead, headStrip, subLine, backButton } from './headers.js';
export { wglyph, watchSlide, watchTop, storyView } from './watch.js';
export { h2h, lineScore, playRow } from './match.js';
export { matchHeader } from './matchhead.js';
export { lineupTab, court, bench, outList, lineupKey, ratingBadge, tapPlayer } from './lineup.js';
export { lineIcon, followingSection, followStory, followInjury, setGroup, setRow, setToggle, setSegment, choiceSheet } from './following.js';
export { dayTabs, dayRow } from './chrome.js';   // round 4, stream A; dayRow round 5, stream G
export { schedSwitch, schedFilter, schedRow, schedHead, seasonList, seasonCalendar, todayPill, syncSchedule, forgetSchedule, schedTop } from './schedule.js';   // round 5, stream G
export { starButton, favTile, addTile, favGrid, favRow, fwDays, todayPill as followTodayPill } from './following.js';   // round 5, stream H
export { topBand, bandTabs } from './chrome.js';   // round 5, stream K: Sofascore's frame
export { leagueHead, liveClock } from './games.js';   // round 5, stream J
export { standingsBoard, sbCard, sbPills, sbRules } from './standingsboard.js';   // round 5, stream M
export { bandLogo, bandOf } from './util.js';   // round 5, stream V: real logos on dark team-colour headers
export { heatCourt, zoneCourt, shotmapBody, filterShots } from './shotmap.js';   // round 5, stream W
export { leagueStrip } from './chrome.js';   // round 5, stream X: the league strip in the top band
