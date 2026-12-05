const { test } = require('node:test');
const assert = require('node:assert/strict');
const p = require('../src/rooms/boss-passives');
const ailments = require('../src/rooms/boss-ailments');
const boss = (bossId) => ({
  id: bossId,
  bossId,
  lifeId: 1,
  x: 50,
  y: 70,
  health: 1000000,
  maxHealth: 1000000,
});
const cast = (x = 50) => ({ x, y: 70, bossBarBudget: new WeakMap() });

test('all fifteen Bosses expose bounded public descriptions and reset on a new life', () => {
  assert.equal(p.catalog.length, 15);
  for (const spec of p.catalog) {
    const a = boss(spec.boss);
    const initial = p.view(a, 0).bossPassive;
    assert.equal(initial.name, spec.name);
    a.bossPassive.until = 99999;
    a.lifeId++;
    assert.equal(p.incoming(a, 1), 1);
    assert.equal(a.bossPassive.until, 0);
    a.health = 0;
    assert.deepEqual(p.view(a, 2), {});
  }
});
test('orbital and seal passives require distinct successful moves and respect their cooldowns', () => {
  const orbital = boss('orbital-mech');
  const titan = { ...boss('sealed-titan'), bossPhase: 2 };
  const target = { id: 'player', x: 45, y: 60 };
  const source = (actor, slot) => ({
    energyActor: actor,
    bossAbilityId: 'boss_' + actor.bossId.replaceAll('-', '_') + '_' + slot,
    bossBarBudget: {},
  });
  for (const [actor, second] of [
    [orbital, 'e'],
    [titan, 'w'],
  ]) {
    const first = source(actor, 'q');
    p.hit(first, target, 1000, 100);
    p.hit(first, target, 1500, 100);
    p.hit(source(actor, second), target, 1800, 0);
    assert.equal(p.view(actor, 1800).bossPassive.active, false);
    p.hit(source(actor, second), target, 2200, 100);
    assert.equal(p.view(actor, 2200).bossPassive.active, true);
    assert.equal(p.speed(actor, 2200), actor === orbital ? 1.15 : 1);
    assert.equal(p.incoming(actor, 2200), actor === titan ? 0.88 : 1);
    p.hit(source(actor, 'q'), target, 5000, 100);
    p.hit(source(actor, second), target, 5100, 100);
    assert.equal(p.view(actor, 5100).bossPassive.active, false);
  }
  const unmerged = { ...boss('sealed-titan'), bossPhase: 1 };
  p.hit(source(unmerged, 'q'), target, 1000, 100);
  p.hit(source(unmerged, 'w'), target, 1500, 100);
  assert.equal(p.view(unmerged, 1500).bossPassive.active, false);
});
test('Mutalith accumulates real damage, has a finite speed window and cooldown', () => {
  const a = boss('mutalith');
  p.hit(cast(), a, 0, 60000);
  assert.equal(p.speed(a, 0), 1);
  p.hit(cast(), a, 100, 60000);
  assert.equal(p.speed(a, 100), 1.18);
  p.hit(cast(), a, 200, 500000);
  assert.equal(p.speed(a, 2100), 1);
  p.hit(cast(), a, 8100, 120000);
  assert.equal(p.speed(a, 8100), 1.18);
});
test('Arkveld rewards moving after rest; Hyper Zetton counts walking but excludes teleports', () => {
  const a = boss('arkveld');
  p.advance(a, 0);
  a.x++;
  p.advance(a, 3000);
  assert.equal(p.speed(a, 3000), 1.2);
  assert.equal(p.speed(a, 4500), 1);
  const b = boss('hyper-zetton');
  p.advance(b, 0);
  b.x = 80;
  b.teleportId = 1;
  p.advance(b, 1000);
  assert.equal(p.incoming(b, 1000), 1);
  b.x = 60;
  p.advance(b, 2000);
  assert.equal(p.incoming(b, 2000), 0.85);
  assert.equal(p.incoming(b, 4000), 1);
});
test('Greeza ward consumes on the first damaging hit and cannot be extended by polling', () => {
  const a = boss('greeza');
  p.advance(a, 0);
  p.advance(a, 10000);
  assert.equal(p.incoming(a, 10000), 0.75);
  p.hit(cast(), a, 10001, 0);
  assert.equal(p.incoming(a, 10001), 0.75);
  p.hit(cast(), a, 10002, 1);
  p.advance(a, 10003);
  assert.equal(p.incoming(a, 10003), 1);
  p.advance(a, 20000);
  assert.equal(p.incoming(a, 20000), 0.75);
  assert.equal(p.incoming(a, 23000), 1);
});
test('Colossal heat affects contact only and clears on movement', () => {
  const a = boss('colossal');
  p.advance(a, 0);
  p.advance(a, 4000);
  assert.equal(p.speed(a, 4000), 0.85);
  assert.equal(p.outgoing(a, 4000, 'boss_contact'), 1.15);
  assert.equal(p.outgoing(a, 4000, 'boss_colossal_r'), 1);
  a.x++;
  p.advance(a, 4100);
  assert.equal(p.outgoing(a, 4100, 'boss_contact'), 1);
});
test('SAGIUS and XENORPH count different casts rather than each hit of a multihit cast', () => {
  const a = boss('steel-behemoth'),
    from = cast();
  for (let t = 0; t < 10; t++) p.hit(from, a, t, 1);
  assert.equal(p.incoming(a, 10), 1);
  p.hit(cast(), a, 100, 1);
  p.hit(cast(), a, 200, 1);
  assert.equal(p.incoming(a, 200), 1.15);
  assert.equal(p.incoming(a, 3200), 1);
  const b = boss('prismatic-void'),
    near = cast();
  p.hit(near, b, 0, 1);
  near.x = 5;
  p.hit(near, b, 1, 1);
  assert.equal(p.incoming(b, 1), 1);
  p.hit(cast(5), b, 200, 1);
  assert.equal(p.incoming(b, 200), 1.15);
  assert.equal(p.incoming(b, 2200), 1);
});
test('Cthulhu pressure and Gyo trails obey hostility, range, expiry and a two-zone limit', () => {
  const a = boss('cthulhu'),
    enemy = { id: 'enemy', health: 1, x: 55, y: 70 },
    ally = { ...enemy, id: 'ally' };
  const hostile = (_, v) => v.id === 'enemy';
  p.advanceGroup([a, enemy, ally], 0, hostile);
  assert.equal(ailments.healingFactor(enemy, 0), 0.85);
  assert.equal(ailments.healingFactor(ally, 0), 1);
  enemy.x = 80;
  p.advanceGroup([a, enemy], 1000, hostile);
  assert.equal(ailments.healingFactor(enemy, 1500), 1);
  const b = boss('gyo');
  p.advance(b, 0);
  for (let t = 900; t <= 2700; t += 900) {
    b.x++;
    enemy.x = b.x;
    p.advanceGroup([b, enemy, ally], t, hostile);
  }
  assert.equal(p.view(b, 2700).bossPassive.zones.length, 2);
  assert.equal(ailments.recoveryFactor(enemy, 2700), 0.9);
  assert.equal(ailments.recoveryFactor(ally, 2700), 1);
  p.advanceGroup([b], 4500, hostile);
  assert.equal(p.view(b, 4500).bossPassive.zones, undefined);
  assert.equal(ailments.recoveryFactor(enemy, 4500), 1);
});
test('Ghidorah charges once per effective Q/E cast, consumes on R and expires without hits', () => {
  const a = boss('ghidorah-turtle');
  const victim = { id: 'player', health: 100 },
    other = { id: 'other', health: 100 };
  const attack = (slot) => ({
    energyActor: a,
    bossAbilityId: 'boss_ghidorah_turtle_' + slot,
    bossBarBudget: {},
  });
  const q = attack('q');
  p.hit(q, victim, 0, 0);
  assert.equal(p.view(a, 0).bossPassive.charges, 0);
  p.hit(q, victim, 1, 10);
  p.hit(q, other, 2, 10);
  p.hit(q, victim, 3, 10);
  assert.equal(p.view(a, 3).bossPassive.charges, 1);
  p.hit(attack('e'), victim, 1000, 10);
  p.hit(attack('q'), victim, 2000, 10);
  assert.equal(p.view(a, 2000).bossPassive.charges, 3);
  const r = attack('r');
  p.hit(r, victim, 2100, 10);
  p.hit(r, other, 2600, 10);
  assert.equal(p.view(a, 2600).bossPassive.charges, 0);
  assert.equal(ailments.recoveryFactor(victim, 2100), 0.6);
  assert.equal(ailments.recoveryFactor(other, 2600), 0.6);
  assert.equal(ailments.recoveryFactor(victim, 4100), 1);
  p.hit(attack('q'), victim, 3000, 10);
  assert.equal(p.view(a, 3000).bossPassive.charges, 0);
  p.hit(attack('q'), victim, 10100, 10);
  assert.equal(p.view(a, 10100).bossPassive.charges, 1);
  p.advance(a, 22100);
  assert.equal(p.view(a, 22100).bossPassive.charges, 0);
  a.lifeId++;
  assert.equal(p.view(a, 22101).bossPassive.charges, 0);
});

test('Gleam Eyes miss window does not stack', () => {
  const b = boss('gleam-eyes');
  p.missed(b, 0);
  p.missed(b, 1000);
  assert.equal(p.incoming(b, 1999), 1.15);
  assert.equal(p.incoming(b, 2000), 1);
});

test('real Ghidorah casts charge three heads and resonance strengthens the existing R suppression', () => {
  const combat = require('../src/rooms/scene-combat').createSceneCombat(() => 0.99);
  const system = require('../src/rooms/boss-combat').createBossCombat(combat);
  const a = { id: 'boss', bossId: 'ghidorah-turtle', x: 20, y: 70 },
    victim = { id: 'player', x: 50, y: 70 };
  combat.reset(a, 0);
  combat.reset(victim, 0);
  a.health = a.maxHealth = a.baseMaxHealth = 10000000;
  victim.health = victim.maxHealth = victim.baseMaxHealth = 100000000;
  const positions = new Map([
    [a.id, a],
    [victim.id, victim],
  ]);
  for (const [index, time] of [1000, 3000, 5000].entries()) {
    const event = system.prepare({ bossId: a.bossId }, a, 'boss_ghidorah_turtle_q', victim, time);
    system.advance([event], positions, time + 800, () => {});
    assert.ok(event.hits.some((h) => h.damage > 0));
    assert.equal(p.view(a, time + 800).bossPassive.charges, index + 1);
  }
  const event = system.prepare({ bossId: a.bossId }, a, 'boss_ghidorah_turtle_r', victim, 7000);
  system.advance([event], positions, 9700, () => {});
  assert.ok(event.hits.some((h) => h.damage > 0));
  assert.equal(p.view(a, 9700).bossPassive.charges, 0);
  assert.equal(
    ailments.recoveryFactor(victim, 9700),
    0.6,
    'resonance beats the existing 30% R effect',
  );
});
test('Zagi needs an opponent; a real hit clears pursuit while polling cannot refresh it', () => {
  const a = boss('dark-zagi'),
    enemy = { id: 'enemy', health: 1, x: 50, y: 70 };
  p.advanceGroup([a], 0, () => true);
  p.advanceGroup([a], 6000, () => true);
  assert.equal(p.speed(a, 6000), 1);
  p.advanceGroup([a, enemy], 6100, () => true);
  assert.equal(p.speed(a, 6100), 1.15);
  p.hit({ energyActor: a }, enemy, 6200, 1);
  assert.equal(p.speed(a, 6200), 1);
  p.advanceGroup([a, enemy], 13000, () => true);
  assert.equal(p.speed(a, 13000), 1);
});

test('passive damage modifiers run through real combat before segment limits and cannot heal or make devour lethal', () => {
  const { createSceneCombat } = require('../src/rooms/scene-combat');
  const combat = createSceneCombat(() => 0.99);
  const a = boss('greeza'),
    attacker = { id: 'player', x: 40, y: 70 };
  combat.reset(a, 0);
  combat.reset(attacker, 0);
  a.health = a.maxHealth = a.baseMaxHealth = 9000000;
  p.advance(a, 0);
  p.advance(a, 10000);
  const reduced = combat.hit(attacker, a, 10000, 'beam', 1).damage;
  const normal = combat.hit(attacker, a, 10001, 'beam', 1).damage;
  assert.equal(reduced, Math.round(normal * 0.75));
  a.bossId = 'gleam-eyes';
  a.health = 1200000;
  a.bossPhase = 3;
  p.missed(a, 11000);
  assert.equal(combat.hit(attacker, a, 11000, 'shaohua_devour').damage, 600000);
  assert.equal(a.health, 600000);
  combat.reset(a, 12000);
  assert.equal(a.bossPassive, undefined);
});

test('a delayed scene sweep cannot renew an old missed-cast vulnerability', () => {
  const { createSceneCombat } = require('../src/rooms/scene-combat');
  const { createBossCombat } = require('../src/rooms/boss-combat');
  const combat = createSceneCombat(() => 0.99),
    a = boss('gleam-eyes');
  combat.reset(a, 0);
  a.x = 20;
  const system = createBossCombat(combat);
  const event = system.prepare(
    { bossId: a.bossId },
    a,
    'boss_gleam_eyes_q',
    { id: 'absent', x: 50, y: 70 },
    0,
  );
  system.advance([event], new Map([[a.id, a]]), 20000, () => {});
  assert.equal(p.incoming(a, 20000), 1);
  assert.ok(a.bossPassive.until < 20000);
});
