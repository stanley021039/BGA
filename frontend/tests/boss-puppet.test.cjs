const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
function fixture() {
  const callbacks = new Set(),
    created = [];
  const abilities = require('../../public/shared/boss-abilities.json');
  const source = fs
    .readFileSync(path.join(__dirname, '../src/services/boss-puppet.js'), 'utf8')
    .replace(/^import .*;\r?\n/gm, '')
    .replace(/export function /g, 'function ');
  const scope = {
    abilities,
    motionAllowed: () => true,
    bossStageSpec: require('../src/engines/boss-geometry.js').bossStageSpec,
    watchMotionCancellation: (cb) => {
      callbacks.add(cb);
      return () => callbacks.delete(cb);
    },
  };
  vm.runInNewContext(
    source + '\nthis.create=createBossPuppet;this.profile=bossMotionProfile;',
    scope,
  );
  function element() {
    return {
      setAttribute() {},
      removeAttribute() {},
      querySelector() {
        return element();
      },
      animate(frames, options) {
        const a = {
          frames,
          options,
          cancelled: false,
          cancel() {
            this.cancelled = true;
          },
        };
        created.push(a);
        return a;
      },
    };
  }
  return { scope, element, created, callbacks };
}
test('boss puppets cap native tracks, synchronise windup and impact, and release on death or policy cancellation', () => {
  const f = fixture(),
    first = f.scope.create(f.element(), 'cthulhu'),
    second = f.scope.create(f.element(), 'colossal');
  assert.ok(first && second);
  const extra = [
    f.scope.create(f.element(), 'gyo'),
    f.scope.create(f.element(), 'arkveld'),
    f.scope.create(f.element(), 'mutalith'),
  ];
  assert.ok(extra.every(Boolean));
  assert.equal(f.scope.create(f.element(), 'gyo'), null);
  const authored = require('../../public/shared/boss-abilities.json').find(
    (a) => a.boss === 'colossal' && a.slot === 'r',
  );
  const spec = require('../src/engines/boss-geometry.js').bossStageSpec(authored);
  const state = {
    moving: true,
    connected: true,
    health: 100,
    intent: { effect: spec.id, until: 3600 },
  };
  first.update(state, 1000);
  assert.equal(f.created.length, 4);
  assert.equal(f.created[3].options.duration, spec.windup + spec.duration);
  assert.equal(f.created[3].frames[2].offset, (spec.windup / (spec.windup + spec.duration)) * 0.98);
  first.update(state, 1100);
  assert.equal(f.created.length, 4, 'polling does not restart cast');
  first.update({ ...state, health: 90 }, 1200);
  assert.equal(f.created.length, 5);
  first.dispose();
  assert.ok(f.created.every((a) => a.cancelled));
  assert.ok(f.scope.create(f.element(), 'gyo'), 'released quota can be reused');
  for (const stop of [...f.callbacks]) stop();
  second.dispose();
  extra.forEach((p) => p.dispose());
  assert.ok(f.created.every((a) => a.cancelled));
  const third = f.scope.create(f.element(), 'greeza');
  third.update({ ...state, intent: null }, 1000);
  third.update({ ...state, health: 0 }, 1100);
  assert.ok(f.created.every((a) => a.cancelled));
});
test('organic, flying, mechanical, stalking and heavy bosses have different gait profiles', () => {
  const f = fixture(),
    profiles = ['cthulhu', 'greeza', 'steel-behemoth', 'arkveld', 'colossal'].map((id) =>
      f.scope.profile(id),
    );
  assert.equal(new Set(profiles.map((p) => p.gait)).size, 5);
  assert.ok(profiles.every((p) => p.period >= 1000 && p.sway <= 3.5 && p.lift <= 7));
});
test('boss fall is finite, seeks the authoritative arrival time and is not replayed by late snapshots', () => {
  const f = fixture(),
    puppet = f.scope.create(f.element(), 'colossal');
  const state = { moving: false, connected: true, health: 100, arrivalAt: 1000 };
  puppet.update(state, 1200);
  const fall = f.created.find((a) => a.options.duration === 1000);
  assert.ok(fall);
  assert.equal(fall.currentTime, 200);
  assert.equal(fall.frames[1].offset, 700 / 1100);
  puppet.update(state, 1300);
  assert.equal(f.created.filter((a) => a.options.duration === 1000).length, 1);
  puppet.dispose();
  assert.ok(f.created.every((a) => a.cancelled));
  const late = f.scope.create(f.element(), 'colossal');
  late.update(state, 3000);
  assert.equal(f.created.filter((a) => a.options.duration === 1000).length, 1);
  late.dispose();
});

test('passives animate original body poses once per state, cancel expired tracks and release on policy changes', () => {
  const f = fixture(),
    puppet = f.scope.create(f.element(), 'ghidorah-turtle');
  const state = {
    moving: false,
    connected: true,
    health: 100,
    passive: { active: false, charges: 1 },
  };
  puppet.update(state, 0);
  const count = f.created.length;
  assert.ok(count <= 5, 'three gait plus at most two passive tracks');
  puppet.update({ ...state, passive: { ...state.passive } }, 100);
  assert.equal(f.created.length, count, 'polling does not restart the pose');
  const previous = f.created.slice(0, 2);
  puppet.update({ ...state, passive: { active: false, charges: 2 } }, 200);
  assert.ok(previous.every((a) => a.cancelled));
  puppet.update({ ...state, passive: { active: false, charges: 0 } }, 300);
  assert.ok(
    [...previous, ...f.created.slice(count)].every((a) => a.cancelled),
    'expiry removes passive-only movement',
  );
  puppet.update({ ...state, passive: { active: true, charges: 0 } }, 400);
  for (const stop of [...f.callbacks]) stop();
  assert.ok(f.created.every((a) => a.cancelled));
});

test('all fifteen body reactions stay small and distinct; poison falls while steam rises', () => {
  const f = fixture();
  vm.runInNewContext('this.passiveProfile=bossPassiveMotion;', f.scope);
  const profiles = require('../../public/shared/boss-passives.json').map((p) =>
    f.scope.passiveProfile(p.boss),
  );
  assert.ok(
    profiles.every((p) => p && p.duration >= 650 && p.duration <= 2900 && p.opacity >= 0.6),
  );
  assert.equal(new Set(profiles.map((p) => p.transform)).size, 15);
  for (const boss of ['gyo', 'colossal']) {
    const p = f.scope.create(f.element(), boss),
      before = f.created.length;
    p.update({ moving: false, connected: true, health: 100, passive: { active: true } }, 0);
    const air = f.created.slice(before).find((a) => a.frames.at(-1).opacity === 0);
    assert.equal(
      air.frames.at(-1).transform,
      boss === 'gyo' ? 'translateY(23px)' : 'translateY(-20px)',
    );
    p.dispose();
  }
});
