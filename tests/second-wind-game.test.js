'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { SecondWindGame } = require('../src/games/second-wind/game');
const { SecondWindRoom } = require('../src/games/second-wind/room');
const { randomUUID } = require('node:crypto');
const replayGame = require('./helpers/second-wind-replay.cjs');

function advance(game, players, choose = 0, trace) {
  const v = game.view(players[0]);
  let id, action;
  if (['draft-rolloff', 'race-rolloff'].includes(v.phase)) {
    id = players.find((p) => !Object.hasOwn(v.rolls, p));
    action = { type: 'roll' };
  } else if (v.phase === 'drafting') {
    id = v.turnId;
    action = { type: 'draft', racerId: v.market[choose % v.market.length] };
  } else if (v.phase === 'choosing') {
    id = players.find((p) => !v.selectedIds.includes(p));
    action = { type: 'select', racerId: v.teams[id][0] };
  } else if (v.pending) {
    id = v.pending.playerId;
    const q = game.view(id).pending;
    action = {
      type: 'choice',
      choiceId: q.id,
      value:
        q.options.find((o) => o.value === 'skip')?.value ||
        // Choosing by step parity could answer "continue" to every loop ruling forever.
        q.options.find((o) => o.value === 'end')?.value ||
        q.options[choose % q.options.length].value,
    };
  } else if (v.phase === 'racing') {
    id = v.turnId;
    action = { type: 'roll' };
  } else if (v.phase === 'race-result') {
    id = v.first;
    action = { type: 'next-race' };
  } else return false;
  trace?.push({ id, action, revision: v.revision });
  game.act(id, action, v.revision);
  return true;
}
test('first secret selection exposes race one before any player locks a racer', () => {
  const players = ['p0', 'p1', 'p2'],
    game = new SecondWindGame({ playerIds: players, seed: 23 });
  for (let i = 0; game.view(players[0]).phase !== 'choosing' && i < 100; i++)
    advance(game, players, i);
  const first = game.view(players[0]);
  assert.equal(first.phase, 'choosing');
  assert.equal(first.race, 1);
  advance(game, players);
  for (const id of players) {
    const view = game.view(id);
    assert.equal(view.race, 1);
    assert.equal(view.ownSelection, id === players[0] ? first.teams[id][0] : null);
  }
});

test('racer events preserve the player identity that owned the racer at event time', () => {
  const game = new SecondWindGame({ playerIds: ['p0', 'p1', 'p2'], seed: 2 });
  game.state = {
    eventId: 0,
    events: [],
    racers: [{ id: 'r1', racerId: 'stunner', playerId: 'p0' }],
  };
  game.emit('die', 'Stunner 擲出 6', { racer: 'r1', value: 6 });
  game.state.racers[0].playerId = 'p1';
  game.emit('eliminate', 'Stunner 淘汰', { racer: 'r1' });
  assert.deepEqual(
    game.state.events.map((e) => e.playerId),
    ['p0', 'p1'],
  );
  assert.deepEqual(
    game.state.events.map((e) => e.racerId),
    ['stunner', 'stunner'],
  );
});

test('complete four races across all three packs, seeded rosters, private choices and preserved racer counts', () => {
  for (let seed = 0; seed < 120; seed++) {
    const { Game, entropy } = replayGame(seed ^ 0x9e3779b9);
    const actions = [];
    const players = Array.from({ length: 3 + (seed % 4) }, (_, i) => 'p' + i),
      game = new Game({
        playerIds: players,
        seed,
        racerSet: ['second-wind', 'base', 'mixed'][seed % 3],
      });
    let steps = 0;
    while (game.view(players[0]).phase !== 'finished' && steps++ < 1800)
      advance(game, players, steps, actions);
    const v = game.view(players[0]);
    assert.equal(
      v.phase,
      'finished',
      JSON.stringify({
        seed,
        entropy,
        actions,
        phase: v.phase,
        steps,
        pending: v.pending,
        events: v.events?.slice(-5),
      }),
    );
    assert.equal(v.results.length, 4);
    assert.ok(v.winners.length);
    assert.ok(Object.values(v.scores).every(Number.isSafeInteger));
    assert.ok(Object.values(v.teams).every((cards) => !cards.length));
    for (const event of v.events.filter((e) =>
      ['turn', 'die', 'move', 'warp', 'trip', 'recover', 'eliminate', 'finish'].includes(e.type),
    )) {
      assert.ok(players.includes(event.playerId), JSON.stringify(event));
      assert.ok(event.racerId, 'public racer event retains its identity');
    }
    assert.equal(JSON.stringify(v).includes('randomKey'), false);
    assert.equal(JSON.stringify(v).includes('secretNumber'), false);
  }
});

test('recorded race entropy and actions replay the same private choices and public events', (t) => {
  t.mock.method(Date, 'now', () => 1796486400000);
  const players = ['p0', 'p1', 'p2'];
  const original = replayGame(404);
  const game = new original.Game({ playerIds: players, seed: 107, racerSet: 'mixed' });
  const actions = [];
  for (let step = 0; step < 100; step++) {
    if (!advance(game, players, step, actions)) break;
  }
  assert.ok(original.entropy.draws.length > 0, 'includes race dice and deck shuffles');
  const replay = replayGame(0, original.entropy.draws);
  const restored = new replay.Game({ playerIds: players, seed: 107, racerSet: 'mixed' });
  for (const { id, action, revision } of actions) restored.act(id, action, revision);
  for (const id of players) assert.deepEqual(restored.view(id), game.view(id));
  assert.deepEqual(replay.entropy.draws, original.entropy.draws);
  assert.equal(replay.entropy.uuidCount, original.entropy.uuidCount);
});
test('invalid choice, outsider and stale revision leave game unchanged', () => {
  const game = new SecondWindGame({ playerIds: ['a', 'b', 'c'], seed: 7 });
  while (!game.state) advance(game, ['a', 'b', 'c']);
  const before = game.view('a');
  assert.throws(() => game.act('outsider', { type: 'roll' }, before.revision), {
    code: 'NOT_SEATED',
  });
  assert.throws(() => game.act('a', { type: 'roll' }, before.revision - 1), {
    code: 'STALE_REVISION',
  });
  assert.throws(() =>
    game.act('a', { type: 'choice', choiceId: 'fake', value: 'fake' }, before.revision),
  );
  assert.deepEqual(game.view('a'), before);
});
test('room receipts are idempotent and leaving interrupts without private history', () => {
  const room = new SecondWindRoom('ABCDEF', '試玩'),
    a = room.add('甲'),
    b = room.add('乙');
  room.add('丙');
  room.start();
  const s = room.view(a.id),
    data = { roundId: s.roundId, requestId: randomUUID(), expectedRevision: s.game.revision };
  room.act(a.id, 'roll', data);
  const after = room.view(a.id);
  room.act(a.id, 'roll', data);
  assert.deepEqual(room.view(a.id), after);
  assert.equal(typeof room.historyState, 'undefined');
  room.kick(a.id, b.id);
  assert.equal(room.view(a.id).game, null);
  assert.equal(room.interrupted, true);
});
module.exports = { advance };
