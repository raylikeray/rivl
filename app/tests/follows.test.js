import { test, eq, ok, deep, run } from './harness.js';
import * as F from '../core/follows.js';

const clear = () => ['hw:favs', 'hw:v5:players', 'hw:v5:unrfav'].forEach((k) => localStorage.removeItem(k));
const read = (k) => JSON.parse(localStorage.getItem(k));

test('teams: toggle, order and the old key shape', () => {
  clear();
  let events = 0;
  const on = () => events++;
  document.addEventListener('rivl:follow', on);
  ok(F.toggleTeam('nba', 13)); ok(F.toggleTeam('nba', '1')); ok(F.toggleTeam('ncaaw', 30));
  deep(read('hw:favs').nba, ['13', '1']);
  ok(F.hasTeam('nba', '13'));
  F.reorderTeams('nba', ['1']);
  deep(read('hw:favs').nba, ['1', '13']);
  ok(!F.toggleTeam('nba', 13));
  deep(read('hw:favs').nba, ['1']);
  eq(events, 5);
  document.removeEventListener('rivl:follow', on);
});

test('players: snapshot shape matches the old app', () => {
  clear();
  const snap = F.snapshot('ncaaw', { id: 5240010, name: { full: 'Sarah Strong', short: 'S. Strong' }, photo: 'p.png' }, { id: 41, short: 'UConn', color: '0e1a3c' });
  deep(Object.keys(snap), ['lk', 'id', 'name', 'short', 'team', 'teamId', 'img', 'color']);
  ok(F.togglePlayer(snap));
  ok(F.hasPlayer('ncaaw', 5240010));
  eq(read('hw:v5:players')[0].id, '5240010');
  F.togglePlayer({ lk: 'ncaaw', id: '1', name: 'A' });
  F.reorderPlayers('ncaaw', ['1']);
  deep(read('hw:v5:players').map((p) => p.id), ['1', '5240010']);
  ok(F.updatePlayer('ncaaw', '5240010', { team: 'Huskies', img: '' }));
  eq(read('hw:v5:players')[1].team, 'Huskies'); eq(read('hw:v5:players')[1].img, 'p.png');
  ok(!F.togglePlayer(snap));
  eq(F.players().length, 1);
});

test('Unrivaled clubs by name', () => {
  clear();
  ok(F.toggleClub('Breeze')); ok(F.hasClub('Breeze'));
  deep(read('hw:v5:unrfav'), ['Breeze']);
  ok(!F.toggleClub('Breeze')); deep(read('hw:v5:unrfav'), []);
  clear();
});

run();
