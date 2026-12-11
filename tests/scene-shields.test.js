const test = require('node:test');
const assert = require('node:assert/strict');
const { createSceneCombat } = require('../src/rooms/scene-combat');
const { createLobby } = require('../src/rooms/lobby');
const { createRoomSpace } = require('../src/rooms/space');

test('active shields block inclusive 30–40% or author 40–50% on each incoming hit', () => {
  for (const author of [false, true])
    for (const [roll, percent] of [
      [0, author ? 40 : 30],
      [0.999999, author ? 50 : 40],
    ]) {
      let values = [];
      const combat = createSceneCombat(
        () => values.shift() ?? 0.5,
        (id) => author && id === 'target',
      );
      const caster = { id: 'caster', x: 10, y: 10 },
        target = { id: 'target', x: 20, y: 10 };
      combat.advance(caster, 0);
      combat.advance(target, 0);
      const before = target.health;
      assert.deepEqual(combat.protect(target, 100), { damage: 0, critical: false });
      assert.equal(target.health, before);
      values = [0.5, 0.5, roll];
      const hit = combat.hit(caster, target, 200);
      assert.equal(hit.damage, 200000 * (1 - percent / 100));
      assert.equal(target.health, before - hit.damage);
      values = [0.5, 0.5, roll];
      assert.equal(
        combat.hit(caster, target, 2100).damage,
        Math.round(200000 * (1 - percent / 200)),
        'the residual stage halves the same inclusive mitigation range',
      );
    }
});

test('each protected hit rolls again and mitigation follows critical and author attack scaling', () => {
  let values = [];
  const combat = createSceneCombat(
    () => values.shift() ?? 0.5,
    () => true,
  );
  const from = { id: 'from', x: 0, y: 0 },
    to = { id: 'to', x: 0, y: 0 };
  combat.advance(from, 0);
  combat.advance(to, 0);
  combat.protect(to, 0);
  values = [0.5, 0.5, 0];
  assert.equal(combat.hit(from, to, 100).damage, 138000);
  values = [0.5, 0.5, 0.999999];
  assert.equal(combat.hit(from, to, 200).damage, 115000);
  values = [0, 0, 0.5];
  assert.deepEqual(combat.hit(from, to, 300), { damage: 170775, critical: true, weakened: true });
});

test('recasting refreshes two full seconds plus three half-strength seconds; death clears both', () => {
  const combat = createSceneCombat(() => 0.5),
    from = { x: 0, y: 0 },
    to = { x: 0, y: 0 };
  combat.advance(from, 0);
  combat.advance(to, 0);
  combat.protect(to, 1000);
  combat.protect(to, 1500);
  assert.equal(to.shieldUntil, 3500);
  assert.equal(combat.hit(from, to, 3499).damage, 130000);
  assert.equal(combat.hit(from, to, 3500).damage, 165000);
  assert.equal(combat.hit(from, to, 6499).damage, 165000);
  assert.equal(combat.hit(from, to, 6500).damage, 200000);
  combat.protect(to, 6600);
  to.health = 1;
  combat.hit(from, to, 6700);
  assert.equal(to.shieldUntil, 0);
  assert.throws(() => combat.protect(to, 6800), { code: 'SCENE_RESPAWNING' });
  combat.advance(to, 9700);
  assert.equal(to.shieldUntil, 0);
  assert.equal(combat.hit(from, to, 9701).damage, 200000);
});

for (const effect of ['shield', 'sphere'])
  for (const author of [false, true]) {
    test(`${effect} grants the same mitigation in lobby and room scenes (author=${author})`, () => {
      let now = 1000;
      const eligible = (id) => author && id === 'b';
      const lobby = createLobby(
        () => now,
        undefined,
        () => 0.5,
        eligible,
      );
      const a = { id: 'a', display_name: 'A' },
        b = { id: 'b', display_name: 'B' };
      lobby.move(a, { x: 50, y: 50 });
      lobby.move(b, { x: 55, y: 50 });
      now += 10000;
      lobby.view(a);
      lobby.view(b);
      const defensive = { slot: 'q', effect, aspectRatio: 1.6, requestId: 'shield-cast-001' };
      lobby.attack(b, defensive);
      if (effect === 'shield') now += 2000;
      const offense = { slot: 'q', effect: 'beam', aspectRatio: 1.6, requestId: 'shield-hit-001' };
      const event = lobby.attack(a, offense).attacks.at(-1);
      assert.equal(event.damage, 0, 'no damage before beam arrival');
      now += 450;
      assert.equal(
        lobby.view(a).attacks.find((attack) => attack.id === event.id).damage,
        author ? 110000 : 130000,
      );
      now += 2100;
      const expired = lobby.attack(a, { ...offense, requestId: 'shield-hit-002' }).attacks.at(-1);
      now += 450;
      assert.equal(
        lobby.view(a).attacks.find((attack) => attack.id === expired.id).damage,
        author ? 155000 : 165000,
      );
      // Replaying the old cast must not grant another shield.
      lobby.attack(b, defensive);
      const replayed = lobby
        .attack(a, { ...offense, slot: 'e', requestId: 'shield-hit-003' })
        .attacks.at(-1);
      now += 450;
      assert.equal(
        lobby.view(a).attacks.find((attack) => attack.id === replayed.id).damage,
        author ? 155000 : 165000,
      );

      const space = createRoomSpace(
          () => now,
          () => 0.5,
          eligible,
        ),
        room = {
          players: [
            { id: 'a', name: 'A' },
            { id: 'b', name: 'B' },
          ],
        };
      space.view(room, 'a');
      space.move(room, 'b', { x: 15, y: 38 });
      now += 10000;
      space.move(
        room,
        'b',
        { action: 'attack', slot: 'q', aspectRatio: 1.6, requestId: 'room-shield-001' },
        effect,
      );
      if (effect === 'shield') now += 2000;
      space.move(
        room,
        'a',
        { action: 'attack', slot: 'q', aspectRatio: 1.6, requestId: 'room-hit-001' },
        'beam',
      );
      now += 450;
      assert.equal(space.view(room, 'a').attacks.at(-1).damage, author ? 110000 : 130000);
      now += 2100;
      space.move(
        room,
        'a',
        { action: 'attack', slot: 'q', aspectRatio: 1.6, requestId: 'room-hit-002' },
        'beam',
      );
      now += 450;
      assert.equal(space.view(room, 'a').attacks.at(-1).damage, author ? 155000 : 165000);
    });
  }

test('both shields, hero landing and Excalibur publish their visual lifetime to other players', () => {
  const combat = createSceneCombat(() => 0.5);
  for (const [effect, startup, full, total] of [
    ['shield', 2000, 2000, 6000],
    ['sphere', 0, 2000, 5000],
    ['gate_of_heroes', 0, 2000, 5000],
    ['excalibur', 0, 4000, 4000],
  ]) {
    const actor = { health: undefined, x: 0, y: 0 };
    combat.advance(actor, 100);
    if (effect === 'shield' || effect === 'sphere') combat.protect(actor, 100, effect);
    else combat.cast(actor, effect, 100);
    if (startup) {
      const shield = combat.view(actor, true);
      assert.equal(shield.guardFullMs, 0);
      assert.equal(shield.shieldHealth, actor.maxHealth / 10);
      combat.advance(actor, 100 + startup);
    }
    const view = combat.view(actor);
    assert.equal(view.guardFullMs, full, effect);
    assert.equal(view.guardMs, total - startup, effect);
    assert.equal(view.combatStatus, undefined, effect);
    combat.advance(actor, 100 + startup + full);
    assert.equal(combat.view(actor).guardFullMs, 0, effect);
    assert.equal(combat.view(actor).guardMs, total - startup - full, effect);
    combat.advance(actor, 100 + total);
    assert.equal(combat.view(actor).guardMs, 0, effect);
  }
});
