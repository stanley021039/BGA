const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { createSceneCombat } = require('../src/rooms/scene-combat');
const {
  advanceBossPhase,
  advancePhaseBursts,
  phaseLockDuration,
} = require('../src/rooms/boss-phases');
function fixture() {
  const combat = createSceneCombat(() => 0.99),
    boss = { id: 'boss', bossId: 'mutalith', x: 50, y: 70 };
  const near = { id: 'near', x: 59, y: 70 },
    far = { id: 'far', x: 61, y: 70 },
    ally = { id: 'ally', x: 50, y: 70 };
  for (const a of [boss, near, far, ally]) combat.reset(a, 0);
  boss.baseMaxHealth = boss.maxHealth = 9000000;
  boss.health = 6000000;
  advanceBossPhase(boss, 1000, () => 0.99);
  return { combat, boss, near, far, ally, actors: [boss, near, far, ally] };
}
test('cocoon lock ends exactly when its fragments burst, separately for both phases', () => {
  const { combat, boss, near } = fixture();
  assert.equal(phaseLockDuration(2), 1188);
  assert.equal(phaseLockDuration(3), 1404);
  assert.equal(combat.hit(near, boss, 2187, 'beam').damage, 0);
  assert.ok(combat.hit(near, boss, 2188, 'beam').damage > 0);
  boss.health = 3000000;
  advanceBossPhase(boss, 3000);
  assert.equal(boss.bossPhaseLockUntil, 4404);
  assert.equal(combat.hit(near, boss, 4403, 'beam').damage, 0);
  assert.ok(combat.hit(near, boss, 4404, 'beam').damage > 0);
});
test('phase fragments damage nearby eligible targets once, exclude allies and respect distance', () => {
  const { combat, boss, near, far, ally, actors } = fixture();
  const policy = {
    canHit: (from, to, at, effect) => to !== ally && combat.canHit(from, to, at, effect),
    hit: combat.hit,
  };
  const before = near.health;
  advancePhaseBursts(actors, 2187, policy);
  assert.equal(near.health, before);
  advancePhaseBursts(actors, 2188, policy);
  assert.ok(near.health < before);
  assert.ok(near.dotPulse.damage > 0);
  assert.equal(near.dotPulse.at, 2188);
  assert.equal(far.health, far.maxHealth);
  assert.equal(ally.health, ally.maxHealth);
  const after = near.health;
  advancePhaseBursts(actors, 5000, policy);
  assert.equal(near.health, after);
  assert.equal(boss.bossPhaseBursts.length, 0);
});
test('dead, reset and replaced lives never emit queued fragments', () => {
  for (const mode of ['dead', 'reset', 'newLife']) {
    const { combat, boss, near, actors } = fixture();
    if (mode === 'dead') boss.health = 0;
    if (mode === 'reset') combat.reset(boss, 1500);
    if (mode === 'newLife') boss.lifeId++;
    advancePhaseBursts(actors, 5000, combat);
    assert.equal(near.health, near.maxHealth, mode);
  }
});
