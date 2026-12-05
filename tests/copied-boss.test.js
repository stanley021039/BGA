const { test } = require('node:test');
const assert = require('node:assert/strict');
const attacks = require('../public/shared/attack-effects.json');
const { createSceneCombat } = require('../src/rooms/scene-combat');
const { fitsSlot } = require('../src/rooms/scene-energy');
const { driveBoss } = require('../src/rooms/scene-bosses');
const { copiedBossId, drawCopiedAbility } = require('../src/rooms/copied-boss');

test('the complete player catalogue can be drawn, including support abilities and variants', () => {
  const actor = { x: 20, y: 65 };
  for (const slot of ['q', 'r']) {
    const reachable = new Set();
    for (let sample = 0; sample < 512; sample++) {
      for (const variation of [0, 0.2, 0.4, 0.6, 0.8, 0.999]) {
        const rolls = [sample / 512, variation];
        reachable.add(
          drawCopiedAbility(actor, { x: 34, y: 66 }, slot, 900, () => rolls.shift()).id,
        );
      }
    }
    assert.deepEqual(
      reachable,
      new Set(attacks.filter((a) => fitsSlot(slot, a.id)).map((a) => a.id)),
    );
  }
});

test('ALL FOR ONE AI draws one ultimate after four, three and two ordinary casts', () => {
  for (const phase of [1, 2, 3]) {
    const actor = { id: 'copy', bossId: copiedBossId, x: 25, y: 65 };
    createSceneCombat(() => 0.25).reset(actor, 0);
    actor.bossPhase = phase;
    actor.health = Math.ceil((actor.maxHealth * (4 - phase)) / 3);
    const target = { id: 'target', x: 50, y: 65 };
    const state = {};
    const bot = { bossId: copiedBossId };
    const slots = [];
    driveBoss(bot, actor, target, 0, state, () => 0.3);
    for (let i = 0; i < 5; i++) {
      const cast = driveBoss(bot, actor, target, state.attackAt, state, () => 0.3);
      assert.ok(cast?.copied);
      assert.ok(fitsSlot(cast.slot, cast.id));
      slots.push(cast.slot);
      assert.equal(driveBoss(bot, actor, target, state.pending.until - 1, state), null);
      assert.equal(driveBoss(bot, actor, target, state.pending.until, state), null);
    }
    assert.equal(slots.indexOf('r'), [4, 3, 2][phase - 1]);
  }
});
