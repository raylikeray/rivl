/* Round 5, stream E: News rows name the right player and team, Injuries holds injury news only (models/news.js
   subjectOf, injuryOf; models/newsfeed.js playerTeams). RV fixtures plus the made-up round 5 posts in newsfeed.js. */
import { test, eq, ok, run } from '../../tests/harness.js';
import { news, subjectOf, injuryOf } from '../news.js';
import { newsFeed } from '../newsfeed.js';

const RV = window.RV;
await RV.useFixtures(true);
const input = await newsFeed();
const O = { now: Date.now() };
const n = news(input, O);
const byId = (id) => n.article(id);

test('subject: the loader knows each tagged player\'s own team from the season file', () => {
  eq(input.playerTeams['nba:4065648'] && String(input.playerTeams['nba:4065648'].id), '2', 'Jayson Tatum: Celtics');
  eq(input.playerTeams['nba:4432166'] && String(input.playerTeams['nba:4432166'].id), '8', 'Cade Cunningham: Pistons');
});

test('subject: the player the headline names, with his own team, never the first tag (Ray, Dec 6)', () => {
  const a = byId('990105');
  eq(a.subject.player && a.subject.player.label, 'Jayson Tatum', 'the named player, not Payton Pritchard');
  eq(a.subject.team && String(a.subject.team.id), '2', 'his own team, the Celtics, not the Pistons tag');
  const c = byId('990106');
  eq(c.subject.player.label, 'Cade Cunningham'); eq(String(c.subject.team.id), '8', 'Pistons, not the Celtics tagged first');
});

test('subject: without roster data, the team put before the name; an opponent alone gives no team', () => {
  const pistons = { kind: 'team', id: '8', label: 'Detroit Pistons', names: ['detroit pistons', 'detroit', 'pistons'] };
  const celtics = { kind: 'team', id: '2', label: 'Boston Celtics', names: ['boston celtics', 'boston', 'celtics'] };
  const tatum = { kind: 'player', id: '4065648', label: 'Jayson Tatum' }; const pp = { kind: 'player', id: '4066354', label: 'Payton Pritchard' };
  let s = subjectOf([pistons, pp, tatum], "Jayson Tatum takes 'big step' in Celtics' NBA Cup win", '', null, 'nba');
  eq(s.player.label, 'Jayson Tatum'); eq(s.team, null, 'the Pistons tag is the opponent: no team rather than the wrong one');
  s = subjectOf([pistons, celtics, tatum], 'Big night in Detroit', 'Boston Celtics forward Jayson Tatum scored 30.', null, 'nba');
  eq(s.player.label, 'Jayson Tatum', 'named in the description'); eq(s.team.id, '2', '"Boston Celtics forward Jayson Tatum"');
  s = subjectOf([pistons, tatum], 'Tatum scores 30 against Pistons', '', null, 'nba');
  eq(s.team, null, 'a team named as the opponent is never the player\'s team');
  s = subjectOf([pistons, pp], 'Celtics roll past Detroit in Cup quarterfinal', '', null, 'nba');
  eq(s.player, null, 'a tagged player the story does not name is not the subject'); eq(s.team.id, '8', 'then the tagged team the headline names');
  eq(subjectOf([pp], 'League sets its calendar', '', null, 'nba').team, null, 'nothing named: the league');
});

test('injuries: injury news only, with the real status on the chip (Ray, Dec 6)', () => {
  const ids = n.injuries.items.map((i) => String(i.id));
  ok(!ids.includes('990105'), 'a big night is not injury news');
  ok(!ids.includes('990107'), 'a starting-five quote is not injury news');
  ok(!ids.includes('990202'), 'a season calendar is not injury news');
  ok(!ids.includes('990103'), 'a lineup post about an injured forward is lineup news');
  ok(n.injuries.items.every((i) => i.kind === 'injury'), 'no Lineup items');
  const cade = n.injuries.items.find((i) => String(i.id) === '990106');
  ok(cade, 'the ruled-out post is in'); eq(cade.status, 'Out'); eq(cade.players[0].label, 'Cade Cunningham'); eq(String(cade.teams[0].id), '8');
  const sga = n.injuries.items.find((i) => String(i.id) === '990102'); eq(sga && sga.status, 'Probable');
  const wnba = n.injuries.items.find((i) => String(i.id) === '990203'); ok(wnba, 'an untagged injury post still counts'); eq(wnba.players.length, 0); eq(wnba.teams.length, 0);
  ok(byId('990105') && byId('990107') && byId('990202'), 'they all stay in Latest');
});

test('injuries: the rule on words', () => {
  const st = (h, d = '') => { const r = injuryOf({ headline: h, description: d, categories: [] }); return r ? r.status : null; };
  eq(st('Stephen Curry back at Warriors practice as he nears return'), 'Returning');
  eq(st("Pacers' Quenton Jackson out 10-12 weeks with foot fracture"), 'Out');
  eq(st('Raptors say Kawhi Leonard will miss at least 1 more week due to knee swelling'), 'Out');
  eq(st('Embiid questionable for Friday'), 'Questionable'); eq(st('Booker day-to-day after the game'), 'Day-to-day'); eq(st('Murray doubtful vs. Suns'), 'Doubtful');
  eq(st('Lakers will start Vanderbilt in place of injured forward'), null); eq(st('Lakers will start Vanderbilt with James ruled out'), 'Out');
  eq(st("Wings' Paige Bueckers, Azzi Fudd talk relationship on pod"), null);
  eq(st("Jayson Tatum takes 'big step' with efficient night", 'Tatum, in his return from Achilles surgery, scored 22.'), null, 'an old injury in passing is not injury news');
  eq(st('Guard has news', 'He will miss Saturday with a sprain and is listed as doubtful.'), 'Doubtful', 'a status in the description counts');
  eq(injuryOf({ headline: 'Team notes', description: '', categories: [{ type: 'topic', description: 'injuries' }] }).status, 'Injury', 'ESPN\'s own injuries topic counts');
});

run();
