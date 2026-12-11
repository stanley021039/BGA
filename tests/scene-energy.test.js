const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLobby } = require('../src/rooms/lobby');
const { createRoomSpace } = require('../src/rooms/space');
const { createSceneCombat } = require('../src/rooms/scene-combat');
const energy = require('../src/rooms/scene-energy');

test('hex barrier absorbs damage first, then full and half guard each last two seconds', () => {
  const combat = createSceneCombat(() => 0.5);
  const attacker = { id: 'attacker' },
    hex = { id: 'hex' },
    sphere = { id: 'sphere' };
  for (const actor of [attacker, hex, sphere]) combat.advance(actor, 0);
  combat.protect(hex, 0, 'shield');
  combat.protect(sphere, 0, 'sphere');
  const initial = hex.maxHealth / 10;
  assert.equal(combat.view(hex, true).shieldHealth, initial);
  assert.equal(combat.hit(attacker, hex, 300, 'beam', 0.01).damage, 0);
  combat.advance(hex, 300);
  assert.ok(combat.view(hex, true).shieldHealth < initial);
  for (const actor of [hex, sphere]) {
    combat.advance(actor, 2000);
    combat.hit(attacker, actor, 2000, 'beam');
  }
  assert.equal(hex.energy, 20);
  assert.equal(sphere.energy, 5);
  assert.equal(combat.view(hex, true).shieldHealth, 0);
  assert.equal(combat.view(hex, true).combatStatus.shield, 'full');
  combat.advance(hex, 4000);
  assert.equal(combat.view(hex, true).combatStatus.shield, 'residual');
  combat.advance(hex, 6000);
  assert.equal(combat.view(hex, true).combatStatus.shield, 'none');
});

test('energy counts actual fractional walking time, caps at 100, and never banks overflow', () => {
  const actor = { health: 1 };
  energy.walk(actor, 999);
  assert.equal(actor.energy, 0);
  energy.walk(actor, 1);
  assert.equal(actor.energy, 2);
  energy.walk(actor, 200000);
  assert.equal(actor.energy, 100);
  energy.spend(actor, 'r');
  energy.walk(actor, 999);
  assert.equal(actor.energy, 0);
  actor.health = 0;
  energy.walk(actor, 10000);
  assert.equal(actor.energy, 0);
});

test('ordinary hits give 12/5; multi hits only give the victim 5, and shields/invalid targets give none', () => {
  const combat = createSceneCombat(() => 0.5);
  const a = { id: 'a' },
    b = { id: 'b' };
  combat.advance(a, 0);
  combat.advance(b, 0);
  combat.hit(a, b, 100, 'barrage');
  assert.equal(a.energy, 12);
  assert.equal(b.energy, 5);
  combat.hit(a, b, 200, 'guanyin_barrage');
  assert.equal(a.energy, 12);
  assert.equal(b.energy, 10);
  combat.protect(a, 200);
  combat.hit(a, a, 300, 'barrage');
  assert.equal(a.energy, 12);
  b.health = 0;
  combat.hit(a, b, 400, 'barrage');
  assert.equal(a.energy, 12);
  assert.equal(b.energy, 10);
});

test('energy archetype boosts each gain, preserves tenths and respects the scene cap', () => {
  const actor = { archetype: 'energy', health: 1, energyMaximum: 150, ordinaryHitEnergy: 12 };
  const target = { health: 1 };
  energy.walk(actor, 1000);
  assert.equal(actor.energy, 2.4);
  energy.hit(actor, target, 'beam', 1);
  assert.equal(actor.energy, 17.8);
  energy.hit(target, actor, 'beam', 1);
  assert.equal(actor.energy, 23.8);
  energy.gain(actor, 25);
  assert.equal(actor.energy, 53.8);
  actor.energy = 149.8;
  assert.throws(() => energy.check(actor, 'r', 'explosion'), { code: 'INSUFFICIENT_SCENE_ENERGY' });
  energy.gain(actor, 2);
  assert.equal(actor.energy, 150);
  energy.check(actor, 'r', 'explosion');
  energy.spend(actor, 'r');
  assert.equal(actor.energy, 0);
});

test('author energy stacks with the chosen archetype without raising the cap', () => {
  const target = { health: 1 };
  for (const [archetype, perHit] of [
    [null, 14.5],
    ['energy', 16.9],
  ]) {
    const actor = {
      archetype,
      authorBonus: true,
      health: 1,
      energyMaximum: 150,
      ordinaryHitEnergy: 12,
    };
    energy.hit(actor, target, 'beam', 1);
    assert.equal(actor.energy, perHit);
    energy.gain(actor, 200);
    assert.equal(actor.energy, 150);
  }
});

function fixture(kind, cosmetics) {
  let now = 1000;
  const users = ['a', 'b'].map((id) => ({ id, display_name: id, name: id }));
  const room = { players: users };
  const scene =
    kind === 'lobby'
      ? createLobby(
          () => now,
          undefined,
          () => 0.5,
          undefined,
          { cosmetics },
        )
      : createRoomSpace(
          () => now,
          () => 0.5,
        );
  const view = (id = 'a') =>
    kind === 'lobby' ? scene.view(users.find((u) => u.id === id)) : scene.view(room, id);
  const move = (id, position) =>
    kind === 'lobby'
      ? scene.move(
          users.find((u) => u.id === id),
          position,
        )
      : scene.move(room, id, position);
  const attack = (slot, effect, requestId = 'energy-request-0001', id = 'a') =>
    kind === 'lobby'
      ? scene.attack(
          users.find((user) => user.id === id),
          { slot, effect, requestId, aspectRatio: 1 },
        )
      : scene.move(room, id, { action: 'attack', slot, requestId, aspectRatio: 1 }, effect);
  const tick = (ms) => {
    now += ms;
    view();
    view('b');
  };
  view();
  view('b');
  const actor = (id = 'a') => view().visitors.find((v) => v.id === id);
  function charge() {
    for (let i = 0; i < 25; i++) {
      move('a', { x: i % 2 ? 10 : 90, y: 50 });
      tick(6500);
    }
    move('a', { x: 40, y: 50 });
    move('b', { x: 45, y: 50 });
    tick(6500);
  }
  return { view, move, attack, tick, actor, charge, scene, room };
}

test('Archangel grants a half-HP shield without scaling life and keeps five healing ticks', () => {
  const combat = createSceneCombat(() => 0.5);
  const player = { id: 'angel' };
  combat.advance(player, 0);
  const max = player.maxHealth;
  player.health = max * 0.4;
  player.regenBlockedUntil = 1000;
  player.lastHitAt = 4000;
  combat.cast(player, 'archangel_breath', 0);
  assert.equal(player.health, max * 0.4);
  assert.equal(player.maxHealth, max);
  assert.equal(combat.view(player, true).shieldHealth, max / 2);
  combat.advance(player, 999);
  assert.equal(player.health, max * 0.4);
  combat.advance(player, 1000);
  assert.equal(player.health, max * 0.5);
  combat.advance(player, 4000);
  assert.equal(player.health, max * 0.8);
  combat.advance(player, 5100);
  assert.equal(player.maxHealth, max);
  assert.equal(player.health, max * 0.9);
  assert.equal(combat.view(player, true).shieldHealth, 0);
});
for (const kind of ['lobby', 'room']) {
  test(kind + ': Archangel exposes shield HP without changing max health', () => {
    const f = fixture(kind);
    f.charge();
    const max = f.actor().maxHealth;
    f.attack('r', 'archangel_breath');
    assert.equal(f.actor().maxHealth, max);
    assert.equal(f.actor().shieldHealth, max / 2);
    f.tick(4999);
    assert.equal(f.actor().shieldHealth, max / 2);
    f.tick(1);
    assert.equal(f.actor().shieldHealth, 0);
  });
  test(kind + ': sphere grants guard energy once and only during full protection', () => {
    const f = fixture(kind);
    f.move('a', { x: 40, y: 50 });
    f.move('b', { x: 45, y: 50 });
    f.tick(6500);
    const baseline = f.actor('b').energy;
    f.attack('q', 'sphere', 'guard-request-001', 'b');
    f.attack('q', 'barrage');
    f.tick(1200);
    const b = f.view('b').visitors.find((v) => v.id === 'b');
    assert.equal(b.energy - baseline, 30);
    assert.equal(b.combatStatus.guardEnergy, 15);
    assert.equal(f.actor('b').combatStatus, undefined);
    f.attack('q', 'sphere', 'guard-request-001', 'b');
    f.tick(800);
    f.attack('q', 'barrage', 'barrage-request-002');
    f.tick(1200);
    assert.equal(f.actor('b').energy - baseline, 45);
    assert.equal(f.view('b').visitors.find((v) => v.id === 'b').combatStatus.guardEnergy, 0);
  });
  test(kind + ': frost slows movement once and a blade hit speeds up the caster', () => {
    const f = fixture(kind);
    f.move('a', { x: 40, y: 50 });
    f.move('b', { x: 45, y: 50 });
    f.tick(6500);
    f.attack('q', 'frost_spikes');
    f.tick(400);
    assert.equal(f.actor('b').slowMs, 1000);
    f.move('b', { x: 80, y: 50 });
    f.tick(600);
    assert.equal(f.actor('b').slowMs, 400, 'later hits do not refresh the timer');
    assert.ok(Math.abs(f.actor('b').x - 50.76) < 1e-6);
    f.tick(900);
    assert.equal(f.actor('b').slowMs, 0);
    assert.ok(Math.abs(f.actor('b').x - 60.6) < 1e-6);
    f.attack('e', 'blade_aura_crimson', 'blade-request-001');
    f.tick(650);
    assert.equal(f.actor().hasteMs, 800);
    assert.equal(f.view('b').visitors.find((v) => v.id === 'a').hasteMs, 800);
    f.move('a', { x: 70, y: 50 });
    f.tick(1000);
    assert.equal(f.actor().hasteMs, 0);
    assert.ok(Math.abs(f.actor().x - 53.44) < 1e-6);
  });

  for (const effect of ['shaohua_devour', 'shaohua_devour_alt']) {
    test(`${kind}: ${effect} requires full R energy and never funds its own next cast`, () => {
      const f = fixture(kind);
      assert.throws(() => f.attack('q', effect), { code: 'INVALID_ATTACK_SLOT' });
      assert.throws(() => f.attack('r', effect), { code: 'INSUFFICIENT_SCENE_ENERGY' });
      f.charge();
      f.attack('r', effect);
      assert.equal(f.actor().energy, kind === 'lobby' ? 20 : 0);
      f.attack('r', effect);
      assert.equal(f.actor().energy, kind === 'lobby' ? 20 : 0);
      f.tick(1600);
      const event = f.view().attacks.find((event) => event.effect === effect);
      assert.ok(event?.head);
      assert.equal(event.hits.length, 1);
      assert.equal(f.actor().energy, kind === 'lobby' ? 20 : 0);
      assert.throws(() => f.attack('r', effect, 'second-devour-001'), {
        code: 'INSUFFICIENT_SCENE_ENERGY',
      });
    });
  }
  for (const effect of ['gate_of_heroes', 'gate_of_heroes_alt', 'reaper_seal', 'reaper_seal_alt']) {
    test(`${kind}: ${effect} follows R energy, retry and flight/seal restrictions`, () => {
      const f = fixture(kind);
      const initialHp = f.actor().health;
      assert.throws(() => f.attack('q', effect), { code: 'INVALID_ATTACK_SLOT' });
      assert.throws(() => f.attack('r', effect), { code: 'INSUFFICIENT_SCENE_ENERGY' });
      assert.equal(f.actor().health, initialHp);
      f.charge();
      const before = f.actor().health;
      f.attack('r', effect);
      assert.equal(f.actor().energy, kind === 'lobby' ? 20 : 0);
      const after = f.actor().health;
      if (effect.startsWith('reaper')) assert.equal(after, before - Math.ceil(before * 0.1));
      f.attack('r', effect);
      assert.equal(f.actor().energy, kind === 'lobby' ? 20 : 0);
      assert.equal(f.actor().health, after, 'retry never repeats health cost');
      if (effect.startsWith('gate')) {
        assert.throws(() => f.attack('q', 'railgun', 'flight-blocked-001'), {
          code: 'SCENE_FLYING',
        });
        f.tick(2100);
      } else {
        f.tick(2600);
        const b = { id: 'b', display_name: 'b' };
        const teleport = () =>
          kind === 'lobby'
            ? f.scene.teleport(b)
            : f.scene.move(f.room, 'b', { action: 'teleport' });
        assert.throws(teleport, { code: 'SCENE_SEALED' });
        f.move('b', { x: 46, y: 50 });
      }
      assert.equal(
        f.actor().energy,
        kind === 'lobby' ? 20 : 0,
        'new R skills never recharge their caster on impact',
      );
    });
  }
  test(`${kind}: walking accrues only until arrival; idle, repeats and teleport add no energy`, () => {
    const f = fixture(kind);
    const before = f.actor();
    f.move('a', { x: before.x + 12, y: before.y });
    f.tick(1000);
    assert.equal(f.actor().energy, before.energy + 2);
    f.tick(5000);
    assert.equal(f.actor().energy, before.energy + 2);
    for (let i = 0; i < 10; i++) f.view();
    assert.equal(f.actor().energy, before.energy + 2);
    if (kind === 'lobby') f.scene.teleport({ id: 'a', display_name: 'a' });
    else f.scene.move(f.room, 'a', { action: 'teleport' });
    f.tick(1000);
    assert.equal(f.actor().energy, before.energy + 2 - (kind === 'lobby' ? 20 : 0));
  });
  test(`${kind}: rejects empty R, category bypass and forged energy; consumes once after a valid cast`, () => {
    const f = fixture(kind);
    assert.throws(() => f.attack('r', 'explosion'), { code: 'INSUFFICIENT_SCENE_ENERGY' });
    assert.throws(() => f.attack('q', 'explosion'), { code: 'INVALID_ATTACK_SLOT' });
    assert.throws(() => f.attack('r', 'beam'), { code: 'INVALID_ATTACK_SLOT' });
    if (kind === 'lobby')
      assert.throws(
        () =>
          f.scene.attack(
            { id: 'a', display_name: 'a' },
            {
              slot: 'r',
              effect: 'explosion',
              requestId: 'forged-energy-001',
              aspectRatio: 1,
              energy: 100,
            },
          ),
        { code: 'INVALID_ATTACK' },
      );
    else
      assert.throws(
        () =>
          f.scene.move(
            f.room,
            'a',
            {
              action: 'attack',
              slot: 'r',
              requestId: 'forged-energy-001',
              aspectRatio: 1,
              energy: 100,
            },
            'explosion',
          ),
        { code: 'INVALID_MOVEMENT' },
      );
    f.charge();
    assert.equal(f.actor().energy, kind === 'lobby' ? 150 : 100);
    const before = f.actor('b').energy;
    f.attack('r', 'guanyin_barrage');
    assert.equal(f.actor().energy, kind === 'lobby' ? 20 : 0);
    f.attack('r', 'guanyin_barrage');
    assert.equal(
      f.actor().energy,
      kind === 'lobby' ? 20 : 0,
      'same request succeeds without another charge',
    );
    f.tick(4100);
    assert.equal(
      f.actor().energy,
      kind === 'lobby' ? 20 : 0,
      'multi caster does not refill on damage',
    );
    assert.ok(f.actor('b').energy > before);
    assert.throws(() => f.attack('r', 'guanyin_barrage', 'energy-request-0002'), {
      code: 'INSUFFICIENT_SCENE_ENERGY',
    });
  });
  test(`${kind}: each ordinary impact credits the real caster and victim; polling and retries never duplicate energy`, () => {
    const f = fixture(kind);
    f.move('a', { x: 40, y: 50 });
    f.move('b', { x: 45, y: 50 });
    f.tick(6500);
    const before = f.actor().energy,
      received = f.actor('b').energy;
    f.attack('q', 'barrage');
    f.tick(1600);
    assert.equal(f.actor().energy, before + 24);
    assert.equal(f.actor('b').energy, received + 15);
    f.view();
    f.attack('q', 'barrage');
    assert.equal(f.actor().energy, before + 24);
  });
}

test('new lobby visitors start at 20 and each successful teleport costs 20', () => {
  const f = fixture('lobby');
  const user = { id: 'a', display_name: 'a' };
  assert.equal(f.actor().energy, 20);
  f.scene.teleport(user);
  assert.equal(f.actor().energy, 0);
  const before = f.actor();
  assert.throws(() => f.scene.teleport(user), { code: 'INSUFFICIENT_SCENE_ENERGY' });
  const after = f.actor();
  assert.equal(after.energy, 0);
  assert.equal(after.teleportId, before.teleportId);
});
for (const kind of ['lobby', 'room']) {
  test(kind + ': equation challenge belongs to the target and gates both step and teleport', () => {
    const f = fixture(kind);
    f.charge();
    f.attack('r', 'zero_equation');
    f.tick(require('../public/shared/attack-timing.json').zero_equation[0][0]);
    const target = f.view('b').visitors.find((actor) => actor.id === 'b');
    assert.ok(target.equation.id);
    assert.equal(target.equation.options.length, 5);
    assert.equal(f.actor('b').equationLocked, true);
    assert.equal(f.actor('b').equation, undefined);
    assert.equal(target.equation.answer, undefined);
    assert.throws(() => f.move('b', { x: 55, y: 50 }), { code: 'SCENE_EQUATION_LOCKED' });
    const teleport = () =>
      kind === 'lobby'
        ? f.scene.teleport({ id: 'b', display_name: 'b' }, 'classic')
        : f.move('b', { action: 'teleport' });
    assert.throws(teleport, { code: 'SCENE_EQUATION_LOCKED' });
    const attempt = { action: 'solve-equation', id: target.equation.id };
    assert.throws(() => f.move('b', { ...attempt, answer: 999 }), {
      code: 'INVALID_EQUATION_ANSWER',
    });
    assert.equal(f.actor('b').health, target.health);
    const wrong = target.equation.options.find((option) => option !== 30);
    for (let i = 0; i < 2; i++) {
      assert.throws(() => f.move('b', { ...attempt, answer: wrong }), {
        code: 'SCENE_EQUATION_WRONG',
      });
      assert.equal(f.actor('b').health, target.health - Math.ceil(target.maxHealth * 0.05));
      assert.equal(f.actor('b').equationLocked, true);
    }
    assert.deepEqual(
      f.view('b').visitors.find((actor) => actor.id === 'b').equation.rejectedOptions,
      [wrong],
    );
    f.move('b', { ...attempt, answer: 30 });
    assert.equal(f.view('b').visitors.find((actor) => actor.id === 'b').equation, undefined);
    f.move('b', { x: 55, y: 50 });
    teleport();
  });
}

test('Mimic breaks appearance on attack while both recovery boosts run to their common expiry', () => {
  const combat = createSceneCombat(() => 0.5);
  const caster = { id: 'mimic', x: 20, y: 50 };
  const enemy = { id: 'foe', x: 25, y: 50 };
  combat.advance(caster, 0);
  combat.advance(enemy, 0);
  const identity = { name: '附近角色', image: '/fixture.webp' };
  combat.cast(caster, 'nicoco_mimic', 0, identity);
  combat.hit(enemy, caster, 50, 'barrage');
  assert.equal(caster.mimicAppearance, identity);
  assert.equal(caster.energy, 6);
  combat.cast(caster, 'beam', 100);
  assert.equal(caster.mimicAppearance, null);
  assert.equal(energy.mimicRecovery(caster, 7999), 1.2);
  assert.equal(energy.mimicRecovery(caster, 8000), 1);
});

for (const scope of ['lobby', 'room']) {
  test(scope + ': Mimic copies the nearest living player name and maintains the caster id', () => {
    const f = fixture(scope);
    f.move('a', { x: 40, y: 50 });
    f.move('b', { x: 45, y: 50 });
    f.tick(6500);
    f.attack('w', 'nicoco_mimic_alt');
    assert.equal(f.actor().id, 'a');
    assert.equal(f.actor().name, 'b');
    assert.equal(f.actor().guardMs, 0);
    assert.equal(f.actor().identityHint, 'disguise');
    const rival = f.view('b').visitors.find((v) => v.id === 'a');
    assert.equal(rival.name, 'b');
    assert.equal(Object.hasOwn(rival, 'identityHint'), false);
    f.attack('q', 'beam', 'mimic-attack-002');
    assert.equal(f.actor().name, 'a');
    assert.equal(Object.hasOwn(f.actor(), 'identityHint'), false);
  });
}

for (const scope of ['lobby', 'room']) {
  test(
    scope + ': shadow clones appear after smoke, move independently and expire six seconds later',
    () => {
      const f = fixture(scope);
      f.move('a', { x: 45, y: 60 });
      f.tick(6500);
      const own = f.actor();
      const clones = () => f.view().visitors.filter((visitor) => visitor.id.startsWith('a:clone:'));
      f.attack('w', 'shadow_clones_alt');
      f.tick(179);
      assert.equal(clones().length, 0);
      f.tick(1);
      const before = clones();
      assert.equal(before.length, 2);
      assert.equal(f.actor().identityHint, 'original');
      assert.ok(before.every((copy) => copy.identityHint === 'clone'));
      const rival = f.view('b').visitors.filter((visitor) => visitor.id !== 'b');
      assert.equal(rival.length, 3);
      assert.ok(rival.every((visitor) => !Object.hasOwn(visitor, 'identityHint')));
      assert.ok(before.every((copy) => copy.health === Math.round(own.maxHealth * 0.3)));
      assert.notDeepEqual([f.actor().x, f.actor().y], [own.x, own.y]);
      assert.ok(before.every((copy) => Math.hypot(copy.x - own.x, copy.y - own.y) <= 5.51));
      f.tick(500);
      assert.ok(clones().some((copy, i) => copy.x !== before[i].x || copy.y !== before[i].y));
      f.tick(5499);
      assert.equal(clones().length, 2);
      f.tick(1);
      assert.equal(clones().length, 0);
      assert.equal(Object.hasOwn(f.actor(), 'identityHint'), false);
    },
  );
}

test('lobby disguise and clones snapshot visible cosmetics without inheriting mount speed', () => {
  const original = { mount: 'mount-08', trail: 'starlit-steps' };
  const copied = {
    mount: 'mount-22',
    title: 'title-citizen',
    name: 'name-citizen',
    trail: 'trail-rainbow',
  };
  const loadouts = { a: original, b: copied };
  const f = fixture('lobby', (id) => loadouts[id]);
  f.move('a', { x: 40, y: 50 });
  f.move('b', { x: 45, y: 50 });
  f.tick(6500);
  f.attack('w', 'nicoco_mimic');
  assert.deepEqual(f.actor().cosmetics, copied);
  assert.equal(f.actor().mountSpeedMultiplier, 1.1);
  loadouts.b = {};
  assert.deepEqual(f.actor().cosmetics, copied);
  f.tick(8000);
  assert.deepEqual(f.actor().cosmetics, original);
  f.attack('w', 'shadow_clones', 'copy-appearance-002');
  f.tick(180);
  loadouts.a = {};
  const copies = f.view('b').visitors.filter((visitor) => visitor.id.startsWith('a:clone:'));
  assert.equal(copies.length, 2);
  for (const clone of copies) {
    assert.deepEqual(clone.cosmetics, original);
    assert.equal(clone.mountSpeedMultiplier, 1);
    assert.equal(clone.cosmeticWalk, true);
  }
});

test('destroying a shadow clone does not alter its owner or award kill points or energy', () => {
  const combat = createSceneCombat(() => 0.5);
  const self = { id: 'real', x: 50, y: 50, name: 'Real' };
  const foe = { id: 'foe', x: 45, y: 50, name: 'Foe' };
  combat.advance(self, 0);
  combat.advance(foe, 0);
  combat.spawnClones(self, 0);
  const clone = combat.targets([self])[1];
  const hp = self.health;
  combat.hit(foe, clone, 100, 'beam', 5);
  assert.equal(clone.health, 0);
  assert.equal(self.health, hp);
  assert.equal(foe.energy, 0);
  assert.deepEqual(foe.kda, { kills: 0, deaths: 0, assists: 0 });
  combat.advance(self, 200);
  assert.equal(combat.targets([self]).length, 2);
});

for (const scope of ['lobby', 'room']) {
  test(
    scope + ': hostile takeover never attacks its instigator when there is no other target',
    () => {
      const f = fixture(scope);
      f.charge();
      const enemy = f.actor('b');
      const hp = f.actor().health;
      f.attack('r', 'hostile_takeover');
      f.tick(849);
      assert.equal(f.actor('b').frenzyMs, undefined);
      f.tick(1);
      assert.equal(f.actor('b').frenzyMs, 2000);
      assert.equal(f.actor('b').health, enemy.health);
      f.tick(300);
      assert.throws(() => f.attack('q', 'beam', 'blocked-attack-123', 'b'), {
        code: 'SCENE_FRENZY',
      });
      assert.ok(f.view().attacks.every((attack) => attack.fromId !== 'b'));
      assert.equal(f.actor().health, hp);
      f.tick(1700);
      assert.equal(f.actor('b').frenzyMs, undefined);
    },
  );
}

test('frenzy driver prefers teammates and can never choose the instigator', () => {
  const { createFrenzyDriver } = require('../src/rooms/frenzy-driver');
  const driven = {
    id: 'victim',
    team: 'red',
    health: 100,
    x: 20,
    y: 50,
    frenzy: { fromId: 'instigator', nextAt: 100, until: 2100 },
  };
  const source = { id: 'instigator', team: 'blue', health: 100, x: 21, y: 50 };
  const peer = { id: 'ally', team: 'red', health: 100, x: 40, y: 50 };
  const opponent = { id: 'enemy', team: 'blue', health: 100, x: 25, y: 50 };
  const events = [];
  createFrenzyDriver()(
    [driven, source, peer, opponent],
    200,
    () => ({ q: 'shield', w: 'beam', e: 'barrage', r: 'explosion' }),
    () => true,
    (a, b) => a.team === b.team,
    (...args) => events.push(args),
    1,
  );
  assert.equal(events.length, 1);
  assert.deepEqual(events[0], [driven, peer, 'w', 'beam', 'instigator']);
  const combat = createSceneCombat(() => 0.5);
  combat.advance(source, 0);
  assert.equal(combat.hit({ ...driven, frenzyBy: source.id }, source, 200, 'barrage').damage, 0);
});

test('fully charged lobby players can teleport once and still cast their ultimate', () => {
  const f = fixture('lobby');
  f.charge();
  assert.equal(f.actor().energy, 150);
  f.scene.teleport({ id: 'a', display_name: 'a' });
  assert.equal(f.actor().energy, 130);
  f.attack('r', 'archangel_breath');
  assert.equal(f.actor().energy, 0);
});
