const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sceneWalk, passageTarget, validPassage } = require('../frontend/src/engines/scene-path.js');
const { createRoomSpace } = require('../src/rooms/space');
const { createLobby } = require('../src/rooms/lobby');
const box = { left: 30, right: 70, top: 25, bottom: 75 };
test('clicking a nearby edge walks across once in the lobby and a board game room', () => {
  const actor = { id: 'a', name: 'A', display_name: 'A' };
  for (const [edge, approach, exit] of [
    ['up', { x: 50, y: 12 }, { x: 50, y: 98 }],
    ['down', { x: 50, y: 92 }, { x: 50, y: 2 }],
    ['left', { x: 6, y: 50 }, { x: 98, y: 50 }],
    ['right', { x: 94, y: 50 }, { x: 2, y: 50 }],
  ]) {
    let time = 1000;
    const lobby = createLobby(() => time);
    const space = createRoomSpace(() => time);
    const room = { code: 'AAAAAA', phase: 'waiting', version: 7, players: [actor] };
    for (const scene of [
      { move: (input) => lobby.move(actor, input), view: () => lobby.view(actor) },
      {
        move: (input) => space.move(room, actor.id, input),
        view: () => space.view(room, actor.id),
      },
    ]) {
      scene.move({ x: 50, y: 50 });
      time += 8000;
      scene.view();
      assert.throws(() => scene.move({ edge }), { code: 'SCENE_EDGE_UNAVAILABLE' }, edge);
      assert.throws(() => scene.move({ edge: 'constructor' }), { code: 'INVALID_MOVEMENT' });
      assert.throws(() => scene.move({ edge, x: 50, y: 50 }), { code: 'INVALID_MOVEMENT' });
      scene.move(approach);
      time += 4000;
      const before = scene.view().visitors[0];
      scene.move({ edge });
      time += 100;
      assert.equal(scene.view().visitors[0].wrapId, before.wrapId, edge);
      time += 2000;
      const crossed = scene.view().visitors[0];
      assert.deepEqual({ x: crossed.x, y: crossed.y }, exit, edge);
      assert.equal(crossed.wrapId, before.wrapId + 1, edge);
      assert.equal(crossed.teleportId, before.teleportId, edge);
      assert.equal(room.version, 7);
    }
  }
});

test('a 15 percent boss slow only affects its 800ms interval and never replaces a stronger slow', () => {
  const { sceneWalkWithSpeed } = require('../frontend/src/engines/scene-path.js');
  const from = { x: 10, y: 50 },
    to = { x: 90, y: 50 };
  const slowed = sceneWalkWithSpeed(from, to, 1000, null, {
    bossSlowMs: 800,
    bossSlowMultiplier: 0.85,
  });
  const expected = sceneWalk(from, to, 800 * 0.85 + 200, null);
  assert.ok(Math.abs(slowed.x - expected.x) < 1e-9);
  const stronger = sceneWalkWithSpeed(from, to, 1000, null, {
    bossSlowMs: 800,
    bossSlowMultiplier: 0.85,
    strongSlowMs: 500,
  });
  assert.ok(
    Math.abs(stronger.x - sceneWalk(from, to, 500 * 0.5 + 300 * 0.85 + 200, null).x) < 1e-9,
  );
});

test('central passage skips only the covered segment in all four directions, without slowing free-floor walking', () => {
  for (const [from, to, before, after, ms] of [
    [{ x: 20, y: 50 }, { x: 80, y: 50 }, 'x', 70, 1000],
    [{ x: 80, y: 50 }, { x: 20, y: 50 }, 'x', 30, 1000],
    [{ x: 50, y: 10 }, { x: 50, y: 90 }, 'y', 75, 1000],
    [{ x: 50, y: 90 }, { x: 50, y: 10 }, 'y', 25, 1000],
  ]) {
    const start = sceneWalk(from, to, 100, box);
    assert.equal(start.crossed, false);
    const crossed = sceneWalk(from, to, ms, box);
    assert.equal(crossed.crossed, true);
    assert.ok(from[before] < to[before] ? crossed[before] >= after : crossed[before] <= after);
    assert.deepEqual(
      { ...sceneWalk(from, to, 10000, box), crossed: false },
      { ...to, remainingMs: 0, crossed: false },
    );
  }
  assert.equal(sceneWalk({ x: 20, y: 20 }, { x: 80, y: 20 }, 1000, box).x, 32);
  assert.equal(sceneWalk({ x: 40, y: 50 }, { x: 40, y: 50 }, 500, box).crossed, false);
});

test('diagonal and inside destinations exit in the movement direction; edge gliding does not jump', () => {
  const from = { x: 20, y: 50 };
  assert.deepEqual(passageTarget(from, { x: 32, y: 50 }, box), { x: 70, y: 50 });
  const diagonal = passageTarget({ x: 20, y: 10 }, { x: 40, y: 40 }, box);
  assert.equal(diagonal.bottom, undefined);
  assert.ok(diagonal.x === box.right || diagonal.y === box.bottom);
  assert.equal(sceneWalk({ x: 20, y: 25 }, { x: 80, y: 25 }, 1000, box).crossed, false);
  for (const invalid of [
    { ...box, right: NaN },
    { ...box, top: -1 },
    { ...box, extra: 1 },
    { ...box, left: 80 },
  ])
    assert.equal(validPassage(invalid), false);
});

test('fractional DOM boundary cannot strand a finished walk at the entry edge', () => {
  const fractional = { left: 12.974683544303797, right: 85.33755274261603, top: 2, bottom: 98 };
  const from = { x: fractional.left - 1, y: 50 };
  const target = passageTarget(from, { x: from.x + 5, y: 50 }, fractional);
  const result = sceneWalk(from, target, 550, fractional);
  assert.equal(result.x, fractional.right);
  assert.equal(result.remainingMs, 0);
  assert.equal(result.crossed, true);
  assert.equal(sceneWalk(target, target, 550, fractional).crossed, false);
});

test('room state and interpolation share the portal, preserve four-edge wrap, validate input and never modify gameplay', () => {
  let now = 0;
  const space = createRoomSpace(
    () => now,
    () => 0.5,
  );
  const room = { phase: 'brewing', version: 5, players: [{ id: 'a', name: 'A' }] };
  space.view(room, 'a');
  space.move(room, 'a', { x: 28, y: 50 });
  now += 10000;
  let own = space.view(room, 'a').visitors[0];
  space.move(room, 'a', { action: 'step', dx: 1, dy: 0, passage: box });
  now += 300;
  own = space.view(room, 'a').visitors[0];
  assert.equal(own.x, 70);
  assert.equal(own.wrapId, 1);
  assert.equal(own.passage.right, 70);
  assert.equal(room.version, 5);
  assert.equal(room.phase, 'brewing');
  space.move(room, 'a', { x: 99, y: 10, passage: null });
  now += 10000;
  space.view(room, 'a');
  space.move(room, 'a', { action: 'step', dx: 1, dy: 0 });
  now += 1000;
  assert.equal(space.view(room, 'a').visitors[0].x, 4);
  assert.throws(
    () => space.move(room, 'a', { action: 'step', dx: 1, dy: 0, passage: { ...box, right: 101 } }),
    { code: 'INVALID_MOVEMENT' },
  );
});

test('speed intervals give frost priority and count only the real time until arrival', () => {
  const { sceneWalkWithSpeed } = require('../frontend/src/engines/scene-path.js');
  const from = { x: 20, y: 20 };
  const end = sceneWalkWithSpeed(from, { x: 80, y: 20 }, 1000, null, { slowMs: 200, hasteMs: 700 });
  assert.ok(Math.abs(end.x - 32.42) < 1e-8);
  assert.equal(end.walkedMs, 1000);
  const arrived = sceneWalkWithSpeed(from, { x: 26, y: 20 }, 2000, null, { slowMs: 1000 });
  assert.equal(arrived.x, 26);
  assert.equal(arrived.walkedMs, 625);
});
