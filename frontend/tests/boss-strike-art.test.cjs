const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const abilities = require('../../public/shared/boss-abilities.json');
const source = require('../../tests/helpers/boss-artwork-module.cjs')();
const { bossStageSpec, bossAttackPlan } = require('../src/engines/boss-geometry.js');

test('emission follows the live SVG body part instead of the unanimated portrait rectangle', () => {
  const sandbox = { performance: { now: () => 0 }, Math };
  vm.runInNewContext(
    source.replace('return createBossArtwork;', 'return {drawBossStrike};') +
      '\nthis.draw=createBossArtwork.drawBossStrike;',
    sandbox,
  );
  for (const id of [
    'boss_ghidorah_turtle_q',
    'boss_gatanozoa_r',
    'boss_steel_behemoth_r',
    'boss_hyper_zetton_e',
  ]) {
    const spec = bossStageSpec(
        abilities.find((a) => a.id === id),
        1,
      ),
      moves = [],
      parts = [];
    const ctx = new Proxy(
      {},
      {
        set: () => true,
        get:
          (_, key) =>
          (...args) => {
            if (key === 'moveTo') moves.push(args);
          },
      },
    );
    sandbox.draw(
      ctx,
      spec,
      bossAttackPlan(spec, { x: 20, y: 65 }, { x: 58, y: 65 })[0].zones,
      {
        bossFrom: { x: 20, y: 65 },
        width: 1000,
        height: 625,
        aspectRatio: 1.6,
        readCaster: () => ({
          x: 999,
          y: 999,
          width: 300,
          height: 300,
          bossPoint: (x, y, part) => {
            parts.push(part);
            return { x: 250, y: 200 };
          },
        }),
      },
      spec.windup - 100,
    );
    assert.ok(parts.length > 0, id + ' actual posed source');
    assert.ok(parts.every((p) => ['head', 'torso', 'lower'].includes(p)));
    assert.ok(
      moves.some(([x, y]) => Math.abs(x - 25) < 1e-8 && Math.abs(y - 20) < 1e-8),
      id + ' mapped muzzle in stage space',
    );
  }
});

test('flying projectile trails end at their actual projectile and follow the same curved equation', () => {
  const sandbox = { performance: { now: () => 0 }, Math };
  vm.runInNewContext(
    source.replace('return createBossArtwork;', 'return {drawBossStrike};') +
      '\nthis.draw=createBossArtwork.drawBossStrike;',
    sandbox,
  );
  const spec = bossStageSpec(
      abilities.find((a) => a.id === 'boss_steel_behemoth_e'),
      1,
    ),
    lines = [],
    translations = [];
  const ctx = new Proxy(
    {},
    {
      set: () => true,
      get:
        (_, key) =>
        (...args) => {
          if (key === 'lineTo') lines.push(args);
          if (key === 'translate') translations.push(args);
        },
    },
  );
  sandbox.draw(
    ctx,
    spec,
    bossAttackPlan(spec, { x: 20, y: 65 }, { x: 58, y: 65 })[0].zones,
    {
      bossFrom: { x: 20, y: 65 },
      width: 1000,
      height: 625,
      aspectRatio: 1.6,
      readCaster: () => ({ x: 200, y: 400, width: 100, height: 100 }),
    },
    spec.windup - 195,
  );
  assert.ok(
    translations.some(([x, y]) => lines.some(([a, b]) => Math.hypot(x - a, y - b) < 1e-8)),
    'trail meets the emitted missile',
  );
});

test('aerial beams and reaching limbs survive outside floor clips while impact materials remain clipped', () => {
  const sandbox = { performance: { now: () => 0 }, Math };
  vm.runInNewContext(
    source.replace('return createBossArtwork;', 'return {drawBossStrike};') +
      '\nthis.draw=createBossArtwork.drawBossStrike;',
    sandbox,
  );
  for (const id of [
    'boss_gatanozoa_r',
    'boss_dark_zagi_r',
    'boss_ghidorah_turtle_q',
    'boss_cthulhu_q',
  ]) {
    const spec = bossStageSpec(
        abilities.find((a) => a.id === id),
        3,
      ),
      plan = bossAttackPlan(spec, { x: 20, y: 65 }, { x: 58, y: 65 }),
      strike = plan.find((entry) => entry.spec.motif === 'beam') || plan[0];
    let clipped = false,
      path = [],
      unclipped = 0,
      clippedPaint = 0;
    const stack = [];
    const ctx = new Proxy(
      {},
      {
        set: () => true,
        get:
          (_, key) =>
          (...args) => {
            if (key === 'save') stack.push(clipped);
            if (key === 'restore') clipped = stack.pop();
            if (key === 'clip') clipped = true;
            if (key === 'beginPath') path = [];
            if (['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo'].includes(key))
              path.push(args);
            if (key === 'stroke' || key === 'fill') {
              if (clipped) clippedPaint++;
              else if (path.length > 1) unclipped++;
            }
          },
      },
    );
    sandbox.draw(
      ctx,
      { ...strike.spec, windup: strike.at, duration: 350, pulses: 1 },
      strike.zones,
      {
        bossFrom: { x: 20, y: 65 },
        width: 1280,
        height: 800,
        aspectRatio: 1.6,
        readCaster: () => ({ x: 240, y: 440, width: 200, height: 218 }),
      },
      strike.at + 30,
    );
    assert.ok(unclipped > 0, id + ' complete aerial path');
    assert.ok(clippedPaint > 0, id + ' bounded ground impact');
    assert.equal(stack.length, 0);
  }
});
test('attack lanes stay rigid and only anatomically flexible arms use curved silhouettes', () => {
  const scope = { Math };
  vm.runInNewContext(
    source.replace('return createBossArtwork;', 'return { drawBossExtension, drawBossLane };') +
      '\nthis.tools = createBossArtwork;',
    scope,
  );
  for (const [boss, motif, mayBend] of [
    ['arkveld', 'chains', false],
    ['gyo', 'hoses', false],
    ['cthulhu', 'tendril', true],
    ['mutalith', 'tendril', true],
    ['greeza', 'rifts', false],
    ['hyper-zetton', 'dash', false],
    ['gleam-eyes', 'flame', false],
    ['dark-zagi', 'blades', false],
    ['sealed-titan', 'stones', false],
  ]) {
    const commands = [];
    const ctx = new Proxy(
      {},
      {
        set: () => true,
        get: (_, name) => (name === 'globalAlpha' ? 1 : () => commands.push(name)),
      },
    );
    const spec = { boss, motif, slot: 'q', color: '#123456', accent: '#89abcd' };
    if (['chains', 'hoses', 'tendril'].includes(motif))
      scope.tools.drawBossExtension(ctx, spec, { x: 10, y: 35 }, { x: 68, y: 44 }, 0.92, -20);
    else scope.tools.drawBossLane(ctx, spec, 5, 55, 0.3, 1100);
    assert.ok(commands.includes('fill'), boss);
    assert.equal(
      commands.some((name) => /CurveTo$/.test(name)),
      mayBend,
      boss,
    );
  }
});

test('every boss cast draws finite source-anchored windup, travel and timed impact, then stops cleanly', () => {
  const sandbox = { performance: { now: () => 0 }, Math };
  vm.runInNewContext(source + '\nthis.create=createBossArtwork;', sandbox);
  for (const spec of abilities) {
    let commands = 0,
      saves = 0,
      anchors = 0;
    const ctx = new Proxy(
      {},
      {
        get:
          (_, key) =>
          (...args) => {
            for (const n of args)
              if (typeof n === 'number') assert.ok(Number.isFinite(n), spec.id + ':' + key);
            if (key === 'save') saves++;
            if (key === 'restore') saves--;
            commands++;
          },
        set: () => true,
      },
    );
    const from = { x: 20, y: 70 },
      aim = { x: 55, y: 65 };
    const before = JSON.stringify({ from, aim });
    const art = sandbox.create(ctx, {
      effect: spec.id,
      bossFrom: from,
      bossAim: aim,
      width: 1280,
      height: 800,
      aspectRatio: 1.6,
      readCaster: () => {
        anchors++;
        return { x: 240, y: 440, width: 200, height: 218 };
      },
    });
    for (const t of [
      0,
      spec.windup - 150,
      spec.windup,
      spec.windup + 250,
      spec.windup + 550,
      3700,
    ]) {
      const last = commands;
      assert.equal(art.draw(t), true, spec.id);
      const staged = bossStageSpec(spec, 1);
      const visible =
        (!staged.steps?.length &&
          staged.pulses === 1 &&
          !['ghidorah-turtle', 'orbital-mech'].includes(spec.boss)) ||
        bossAttackPlan(staged, from, aim).some(
          (strike) => t >= strike.at - staged.windup && t <= strike.at + 550,
        );
      assert.ok(commands - last < 1800, spec.id + ' bounded draw');
      if (visible) assert.ok(commands - last > 10, spec.id + ' visible cast beat');
      else assert.ok(commands - last <= 10, spec.id + ' clean interval after its final strike');
      assert.equal(saves, 0, spec.id + ' balanced context');
    }
    assert.equal(anchors, 6);
    assert.equal(art.draw(4201), false);
    assert.equal(
      JSON.stringify({ from, aim }),
      before,
      'visuals preserve fixed authority geometry',
    );
    art.dispose();
    const end = commands;
    assert.equal(art.draw(100), false);
    assert.equal(commands, end);
  }
});
test('weapon muzzle mirrors with the actual boss facing without moving its fixed ground target', () => {
  const sandbox = { performance: { now: () => 0 }, Math };
  vm.runInNewContext(source + '\nthis.create=createBossArtwork;', sandbox);
  const origins = [];
  for (const facingLeft of [false, true]) {
    const centres = [];
    const ctx = new Proxy(
      {},
      {
        get:
          (_, key) =>
          (...args) => {
            if (key === 'translate') centres.push(args);
          },
        set: () => true,
      },
    );
    const art = sandbox.create(ctx, {
      effect: 'boss_gatanozoa_q',
      bossFrom: { x: 20, y: 70 },
      bossAim: { x: 55, y: 65 },
      width: 1280,
      height: 800,
      aspectRatio: 1.6,
      readCaster: () => ({ x: 240, y: 440, width: 200, height: 218, facingLeft }),
    });
    art.draw(0);
    art.dispose();
    origins.push(centres[0][0]);
  }
  // Gatanozoa's right pincer sits at 74% of the portrait width.
  assert.ok(Math.abs(origins[0] - 22.5) < 0.001);
  assert.ok(Math.abs(origins[1] - 15) < 0.001);
});

test('staged attacks share their authoritative sequence, keep numeric drawing finite and release the shared clock', () => {
  const sandbox = { performance: { now: () => 0 }, Math };
  vm.runInNewContext(source + '\nthis.create=createBossArtwork;', sandbox);
  for (const spec of abilities)
    for (const bossPhase of [2, 3]) {
      let commands = 0,
        balance = 0;
      const ctx = new Proxy(
        {},
        {
          get:
            (_, key) =>
            (...args) => {
              for (const v of args)
                if (typeof v === 'number') assert.ok(Number.isFinite(v), spec.id + ':' + key);
              if (key === 'save') balance++;
              if (key === 'restore') balance--;
              commands++;
            },
          set: () => true,
        },
      );
      const rate = bossPhase === 2 ? 1.15 : 1.3;
      const art = sandbox.create(ctx, {
        effect: spec.id,
        bossPhase,
        bossAttackRate: rate,
        bossFrom: { x: 20, y: 65 },
        bossAim: { x: 55, y: 65 },
        from: { x: 200, y: 400 },
        to: { x: 550, y: 400 },
        width: 1000,
        height: 625,
        readCaster: () => ({ x: 200, y: 400, width: 200, height: 218 }),
      });
      for (const at of [0, 400, 715, 1200, 2200, 2600, 3150, 3700, 4190]) {
        const before = commands;
        assert.equal(art.draw(at / rate), true);
        assert.equal(balance, 0);
        assert.ok(commands - before < 8000, spec.id);
      }
      assert.equal(art.draw(4201 / rate), false);
      art.dispose();
      assert.equal(art.draw(0), false);
    }
});
