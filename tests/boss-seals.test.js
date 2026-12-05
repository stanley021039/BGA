const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSceneCombat } = require('../src/rooms/scene-combat');
const { createBossCombat } = require('../src/rooms/boss-combat');
const { sealBoss, viewParts, scatterSeals } = require('../src/rooms/boss-seals');
const { driveBoss } = require('../src/rooms/scene-bosses');
const { bossPhase } = require('../src/rooms/boss-phases');

function encounter() {
  const combat = createSceneCombat(() => 0.5);
  const boss = { id: 'sealed', bossId: sealBoss, x: 50, y: 64 };
  const player = { id: 'player', x: 47, y: 58 };
  combat.reset(boss, 1000);
  combat.reset(player, 1000);
  return { combat, boss, player };
}

test('five independent seals retain 1 HP and only the last seal opens the next bar', () => {
  const { combat, boss, player } = encounter();
  const before = boss.health;
  const parts = combat.targets([boss]);
  const secondFloor = Math.ceil((before * 2) / 3);
  assert.equal(parts.length, 5);
  assert.equal(new Set(parts.map((p) => p.id)).size, 5);
  assert.equal(
    parts.reduce((sum, part) => sum + part.maxHealth, 0),
    before - secondFloor,
  );
  assert.equal(combat.hit(player, boss, 1100, 'beam', 1000).damage, 0);
  const sameCast = { ...player, bossBarBudget: {} };
  const first = parts[0];
  assert.equal(combat.hit(sameCast, first, 1200, 'beam', 1000).damage, first.maxHealth - 1);
  assert.equal(combat.hit(sameCast, first, 1300, 'beam', 1000).damage, 0);
  assert.equal(first.health, 1);
  assert.equal(viewParts(boss).length, 5);
  assert.equal(combat.canControl(first, 1300), false);
  for (const part of parts.slice(1, -1)) combat.hit(sameCast, part, 1400, 'beam', 1000);
  assert.equal(bossPhase(boss), 1);
  const damageBeforeMerge = boss.health;
  combat.advance(boss, 6000);
  assert.equal(boss.health, damageBeforeMerge, 'locked seals do not regenerate');
  combat.hit(sameCast, parts.at(-1), 6200, 'beam', 1000);
  assert.equal(boss.health, secondFloor);
  assert.equal(bossPhase(boss), 2);
  assert.equal(boss.bossPhaseBursts.length, 1);
  const fusionAt = 6200 + 800 + 1188;
  assert.equal(boss.bossPhaseLockUntil, fusionAt);
  assert.equal(boss.bossPhaseBursts[0].at, fusionAt);
  assert.equal(boss.immobileUntil, fusionAt);
  assert.equal(combat.hit(player, boss, fusionAt - 1, 'beam', 1000).damage, 0);
  assert.equal(viewParts(boss).length, 0);
  assert.deepEqual(combat.targets([boss]), [boss]);
  assert.equal(combat.hit(player, boss, 6250, 'beam', 1000).damage, 0);
  assert.equal(combat.hit(sameCast, boss, 10000, 'beam', 1000).damage, 0);
  assert.ok(combat.hit(player, boss, 10200, 'beam', 1000).damage > 0);
  assert.equal(bossPhase(boss), 3);
});

test('the first-stage attack uses its own seal position and cancels when that seal locks', () => {
  const { combat, boss, player } = encounter();
  const parts = combat.targets([boss]);
  const head = parts.find((part) => part.part === 'head');
  const system = createBossCombat(combat);
  const npc = { bossId: sealBoss };
  const positions = new Map([
    [boss.id, boss],
    [player.id, player],
  ]);
  const cast = system.prepare(npc, boss, 'boss_sealed_titan_head', player, 5150);
  assert.deepEqual([cast.fromX, cast.fromY], [head.x, head.y]);
  combat.advance(boss, 5250);
  assert.deepEqual([head.x, head.y], [cast.fromX, cast.fromY], 'windup holds the launch position');
  combat.hit(player, head, 5300, 'beam', 1000);
  assert.equal(head.health, 1);
  system.advance([cast], positions, 7400, () => {});
  assert.equal(cast.cancelled, true);
  assert.equal(system.prepare(npc, boss, 'boss_sealed_titan_head', player, 7500), null);
  const state = { lifeId: boss.lifeId, attackAt: 8000, moveAt: 0 };
  assert.equal(driveBoss(npc, boss, player, 8000, state), 'boss_sealed_titan_left_arm');
  assert.deepEqual([boss.x, boss.y], [50, 60]);
  combat.reset(boss, 9000);
  assert.ok(combat.targets([boss]).every((part) => part.health === part.maxHealth));
  assert.equal(combat.hit(player, head, 9400, 'beam', 1000).damage, 0);
});

test('seals blink separately near their original positions and keep a locked position', () => {
  const { boss, combat } = encounter();
  const positions = () => viewParts(boss).map(({ x, y }) => [x, y]);
  const original = positions();
  for (const [i, [x, y]] of original.entries()) {
    assert.ok(x >= 18 && x <= 81 && y >= 44 && y <= 72);
    for (const [otherX, otherY] of original.slice(i + 1))
      assert.ok(Math.hypot(x - otherX, y - otherY) >= 20);
  }
  const [first] = combat.targets([boss]);
  combat.hit({ ...boss, id: 'opponent' }, first, 2000, 'beam', 1000);
  combat.advance(boss, 5949);
  assert.deepEqual(positions(), original);
  combat.advance(boss, 5950);
  const firstBlink = positions();
  assert.deepEqual(
    viewParts(boss).map((part) => part.blinkId),
    [0, 1, 0, 0, 0],
  );
  combat.advance(boss, 6500);
  assert.deepEqual(positions(), firstBlink, 'positions remain still between blinks');
  for (const at of [6700, 7450, 8200, 12150]) combat.advance(boss, at);
  assert.deepEqual(positions()[0], original[0], 'the sealed card stops moving');
  assert.deepEqual(
    viewParts(boss).map((part) => part.blinkId),
    [0, 2, 1, 1, 1],
  );
  for (const [i, [x, y]] of positions().entries()) {
    assert.ok(Math.abs(x - original[i][0]) <= 5);
    assert.ok(Math.abs(y - original[i][1]) <= 2.5);
  }
  combat.reset(boss, 13000);
  scatterSeals(
    boss,
    13000,
    () => 0.8,
    ({ x, y }) => ({ x, y: Math.min(y, 69) }),
  );
  const next = positions();
  assert.notDeepEqual(next, original);
  assert.ok(viewParts(boss).every((part) => part.blinkId === 0));
  assert.ok(next.every(([, y]) => y <= 69));
});
