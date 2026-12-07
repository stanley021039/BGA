const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { createSceneCombat } = require('../src/rooms/scene-combat');
const { attackKind, isReflectableAttack } = require('../src/rooms/attack-kind');
const { fitsSlot } = require('../src/rooms/scene-energy');
const { createAttackTimeline } = require('../src/rooms/attack-timeline');
const { selectAttackTargets } = require('../src/rooms/attack-targets');
const definitions = require('../public/shared/attack-effects.json');
const timing = require('../public/shared/attack-timing.json');
function fixture(
  effect,
  points = [
    { id: 'a', x: 20, y: 50 },
    { id: 'b', x: 40, y: 50 },
    { id: 'c', x: 50, y: 50 },
  ],
  random = () => 0.5,
  walls = null,
) {
  const combat = createSceneCombat(random),
    timeline = createAttackTimeline(combat, undefined, () => walls);
  points.forEach((a) => combat.advance(a, 0));
  const event = {
    id: 'cast',
    effect,
    at: 0,
    fromId: 'a',
    fromX: 20,
    fromY: 50,
    toId: 'b',
    toX: 40,
    toY: 50,
    aspectRatio: 1,
  };
  const targets = selectAttackTargets(points[0], points, effect, 1);
  timeline.prepare(
    event,
    points[0],
    targets,
    ['zero_equation', 'grappling_hook', 'orbiting_tops'].includes(attackKind(effect))
      ? points
      : targets,
  );
  const advance = (t) =>
    timeline.advance([event], points, t, (actor, time) => combat.advance(actor, time));
  return { points, event, advance, fastUpdates: (t) => timeline.needsFastUpdates([event], t) };
}
test('every current offensive attack has a bounded authoritative arrival, no eager damage, and no duplicate settlement', () => {
  for (const definition of definitions.filter(
    (e) =>
      e.damageMultiplier !== 0 &&
      ![
        'gate_of_heroes',
        'shaohua_devour',
        'susanoo',
        'grappling_hook',
        'orbiting_tops',
        'green_fur_mines',
      ].includes(e.behaviorOf || e.variantOf || e.id),
  )) {
    const f = fixture(definition.id);
    const first = Math.min(
      ...f.event.hits.filter((h) => h.phase !== 'stasis').map((h) => h.delayMs),
    );
    assert.ok(first > 0 && first <= 4100, definition.id);
    f.advance(first - 1);
    assert.equal(f.points[1].health, 1200000, definition.id);
    f.advance(first);
    assert.ok(f.points[1].health < 1200000, definition.id);
    const health = f.points[1].health;
    f.advance(first);
    assert.equal(f.points[1].health, health);
  }
  assert.deepEqual(
    Object.keys(timing).sort(),
    definitions
      .filter((e) => !('paletteHue' in e) && !e.rewardOf && !e.behaviorOf)
      .map((e) => e.id)
      .sort(),
  );
});
test('the first hit of each direct attack misses after the target escapes its existing range', () => {
  const separateTimelines = new Set([
    'susanoo',
    'shaohua_devour',
    'grappling_hook',
    'orbiting_tops',
    'green_fur_mines',
  ]);
  for (const spec of definitions) {
    if (spec.damageMultiplier === 0 || separateTimelines.has(attackKind(spec.id))) continue;
    const f = fixture(spec.id);
    const target = f.points[1];
    f.advance(1);
    target.x = 96;
    target.y = 94;
    f.advance(4300);
    assert.equal(target.health, target.maxHealth, spec.id);
    assert.equal(target.immobileUntil || 0, 0, spec.id);
    assert.ok(!target.equation, spec.id);
  }
  const controlled = fixture('hostile_takeover_alt');
  controlled.points[1].x = 96;
  controlled.points[1].y = 94;
  controlled.advance(850);
  assert.ok(!controlled.points[1].frenzy);
});
test('Hostile Takeover hits in its expanded fan and can still be dodged', () => {
  for (const effect of ['hostile_takeover', 'hostile_takeover_alt']) {
    const f = fixture(effect, [
      { id: 'a', x: 20, y: 50 },
      { id: 'b', x: 90, y: 81 },
      { id: 'c', x: 99, y: 50 },
      { id: 'd', x: 90, y: 83 },
    ]);
    f.advance(849);
    assert.ok(!f.points[1].frenzy);
    f.points[3].y = 86;
    f.advance(850);
    assert.ok(f.points[1].frenzy, effect);
    assert.ok(!f.points[2].frenzy, 'outside maximum range');
    assert.ok(!f.points[3].frenzy, 'left the fan before it hit');
  }
});
test('a reflected hit can be outrun while staying in the match', () => {
  const combat = createSceneCombat(() => 0.5);
  const timeline = createAttackTimeline(combat);
  const [a, b] = [
    { id: 'attacker', x: 45, y: 50 },
    { id: 'reflector', x: 5, y: 50 },
  ];
  [a, b].forEach((actor) => combat.advance(actor, 0));
  const cast = {
    effect: 'beam',
    at: 0,
    fromId: a.id,
    fromX: a.x,
    fromY: a.y,
    toX: b.x,
    toY: b.y,
    aspectRatio: 1,
  };
  const guard = { effect: 'crystal_reflection', at: 0, fromId: b.id, aspectRatio: 1 };
  timeline.prepare(cast, a, [b]);
  timeline.armReflection(guard, b);
  const advance = (time) => timeline.advance([cast, guard], [a, b], time, combat.advance);
  advance(450);
  assert.equal(guard.hits[0].pending, true);
  a.x = 61;
  advance(1950);
  assert.equal(guard.hits[0].missed, true);
  assert.equal(a.health, a.maxHealth);
});
test('Susanoo follows the caster for five seconds, rechecking nearby opponents for every sweep', () => {
  const combat = createSceneCombat(() => 0.5);
  const timeline = createAttackTimeline(combat);
  const [caster, near, entering, far] = [20, 30, 58, 96].map((x, index) => ({
    id: String(index),
    x,
    y: 50,
  }));
  const actors = [caster, near, entering, far];
  actors.forEach((actor) => combat.advance(actor, 0));
  const effect = 'susanoo_alt';
  assert.deepEqual(selectAttackTargets(caster, [caster], effect, 1), [caster]);
  const event = {
    effect,
    at: 0,
    fromId: caster.id,
    fromX: caster.x,
    fromY: caster.y,
    toId: caster.id,
    toX: caster.x,
    toY: caster.y,
    aspectRatio: 1,
  };
  timeline.prepare(event, caster, [caster]);
  const advance = (at) => timeline.advance([event], actors, at, combat.advance);
  assert.equal(event.until, 5000);
  assert.equal(combat.view(caster).summon.effect, effect);
  advance(1000);
  assert.deepEqual(
    event.hits.map((h) => h.toId),
    [near.id],
  );
  caster.x = 64;
  advance(2450);
  advance(3900);
  assert.deepEqual(
    event.hits.map((h) => h.toId),
    [near.id, entering.id, entering.id],
  );
  assert.equal(event.hits[1].aimX, 64);
  assert.equal(caster.health, 1200000);
  advance(4999);
  assert.equal(combat.view(caster).summon.remainingMs, 1);
  advance(5000);
  assert.equal(combat.view(caster).summon, undefined);
});
test('black coffin blacks out only each hit player’s own view for two seconds and keeps controls enabled', () => {
  const combat = createSceneCombat(() => 0.5);
  const timeline = createAttackTimeline(combat);
  const [caster, a, b] = [20, 32, 44].map((x, index) => ({ id: String(index), x, y: 50 }));
  const actors = [caster, a, b];
  actors.forEach((actor) => combat.advance(actor, 0));
  const event = {
    effect: 'black_coffin_alt',
    at: 0,
    fromId: caster.id,
    fromX: caster.x,
    fromY: caster.y,
    toId: a.id,
    toX: a.x,
    toY: a.y,
    aspectRatio: 1,
  };
  timeline.prepare(event, caster, [a, b]);
  const advance = (at) => timeline.advance([event], actors, at, combat.advance);
  advance(1660);
  for (const target of [a, b]) {
    assert.equal(combat.view(target, true).blackoutUntil, 3660);
    assert.equal(combat.view(target).blackoutUntil, undefined);
    combat.canMove(target, 1660);
    combat.canCast(target, 1660);
  }
  assert.equal(combat.view(caster, true).blackoutUntil, undefined);
  advance(2790);
  assert.equal(combat.view(a, true).blackoutUntil, 3660);
  advance(3660);
  assert.equal(combat.view(a, true).blackoutUntil, undefined);
});
test('crystal blocks eligible stages and returns multiple stages only to the first attacker', () => {
  const combat = createSceneCombat(() => 0.5);
  const timeline = createAttackTimeline(combat);
  const actors = [
    { id: 'a', x: 20, y: 50 },
    { id: 'b', x: 40, y: 50 },
    { id: 'c', x: 60, y: 50 },
  ];
  const [a, b, c] = actors;
  actors.forEach((actor) => combat.advance(actor, 0));
  const makeEvent = (effect, from, to, at) => ({
    effect,
    at,
    fromId: from.id,
    toId: to.id,
    fromX: from.x,
    fromY: from.y,
    toX: to.x,
    toY: to.y,
    aspectRatio: 1,
    until: at + 1800,
  });
  const cast = makeEvent('tidal_blades_alt', a, b, 0);
  const other = makeEvent('returning_moon', c, b, 0);
  const guardB = makeEvent('crystal_reflection_alt', b, b, 0);
  timeline.prepare(cast, a, [b]);
  timeline.prepare(other, c, [b]);
  timeline.armReflection(guardB, b);
  const events = [cast, guardB, other];
  const advance = (at) => timeline.advance(events, actors, at, combat.advance);
  advance(799);
  assert.equal(guardB.hits[0].pending, true);
  assert.equal(guardB.hits[0].delayMs, 1930);
  assert.equal(guardB.hits[0].reflectedEffect, 'tidal_blades_alt');
  assert.equal(guardB.hits[0].reflectedPhase, 'hit1');
  assert.equal(a.health, 1200000);
  assert.equal(b.health, 1200000);
  assert.deepEqual(
    guardB.hits.map(({ toId, reflectionIndex, delayMs }) => [toId, reflectionIndex, delayMs]),
    [
      ['a', 0, 1930],
      ['a', 1, 2290],
    ],
  );
  assert.equal(other.hits[0].pending, false);
  assert.equal(other.hits[0].damage, 0);
  assert.deepEqual(
    cast.hits.map((hit) => [hit.pending, hit.damage]),
    [
      [false, 0],
      [false, 0],
    ],
  );
  advance(1500);
  a.x = 90;
  const guardA = makeEvent('crystal_reflection', a, a, 1500);
  timeline.armReflection(guardA, a);
  events.push(guardA);
  advance(1929);
  assert.equal(a.health, 1200000);
  assert.equal(guardB.hits[0].toX, 90);
  advance(1930);
  assert.equal(guardA.hits.length, 0);
  assert.equal(guardB.hits[0].toX, 90);
  assert.equal(a.health, 1110000);
  assert.equal(b.health, 1100000);
  advance(2290);
  assert.equal(guardA.hits.length, 0);
  assert.equal(a.health, 1020000);
  assert.equal(c.health, 1200000);
  advance(2290);
  assert.equal(a.health, 1020000);

  // A late poll should settle an already-due return in chronological order.
  a.x = 20;
  const expired = makeEvent('crystal_reflection', a, a, 2500);
  const straightBeam = makeEvent('beam', b, a, 2600);
  const lateProjectile = makeEvent('barrage', b, a, 2850);
  const armedAgain = makeEvent('crystal_reflection', b, b, 2500);
  const earlyProjectile = makeEvent('barrage', a, b, 2550);
  timeline.armReflection(expired, a);
  timeline.armReflection(armedAgain, b);
  timeline.prepare(straightBeam, b, [a]);
  timeline.prepare(lateProjectile, b, [a]);
  timeline.prepare(earlyProjectile, a, [b]);
  events.push(expired, straightBeam, lateProjectile, armedAgain, earlyProjectile);
  advance(4500);
  assert.equal(straightBeam.hits[0].damage, 0);
  assert.ok(lateProjectile.hits[0].damage > 0, 'a hit at the exact expiry is outside the guard');
  assert.equal(expired.hits.length, 1);
  assert.equal(expired.hits[0].reflectedEffect, 'beam');
  assert.equal(armedAgain.hits[0].pending, false);
  assert.ok(armedAgain.hits[0].damage > 0);
});
test('crystal reflects each ordinary attack and variant, while ultimate attacks keep their normal hit', () => {
  for (const definition of definitions.filter((e) => e.damageMultiplier !== 0)) {
    const ordinary = fitsSlot('q', definition.id);
    assert.equal(isReflectableAttack(definition.id), ordinary, definition.id);
    if (!ordinary || attackKind(definition.id) === 'green_fur_mines') continue;
    const combat = createSceneCombat(() => 0.5);
    const timeline = createAttackTimeline(combat);
    const a = { id: 'a', x: 20, y: 50 },
      b = { id: 'b', x: 28, y: 50 };
    const actors = [a, b];
    actors.forEach((actor) => combat.advance(actor, 0));
    const event = {
      id: 'cast',
      effect: definition.id,
      at: 0,
      fromId: 'a',
      toId: 'b',
      fromX: 20,
      fromY: 50,
      toX: 28,
      toY: 50,
      aspectRatio: 1,
    };
    timeline.prepare(event, a, [b]);
    const utility = ['grappling_hook', 'orbiting_tops'].includes(attackKind(definition.id));
    if (attackKind(definition.id) === 'orbiting_tops') {
      b.x = a.x;
      b.y = a.y - 8;
    }
    const first = utility ? 400 : event.hits[0].delayMs;
    if (!utility) timeline.advance([event], actors, first - 100, combat.advance);
    const guard = {
      effect: 'crystal_reflection_alt',
      at: utility ? 0 : first - 100,
      fromId: 'b',
      toId: 'b',
      fromX: b.x,
      fromY: b.y,
      toX: b.x,
      toY: b.y,
      aspectRatio: 1,
    };
    timeline.armReflection(guard, b);
    timeline.advance([event, guard], actors, first, combat.advance);
    assert.equal(b.health, 1200000, definition.id);
    assert.equal(event.hits[0].damage, 0, definition.id);
    assert.equal(guard.hits[0]?.reflectedEffect, definition.id, definition.id);
    timeline.advance([event, guard], actors, first + 1500, combat.advance);
    assert.ok(guard.hits[0].damage > 0, definition.id);
  }
  const f = fixture('explosion', [
    { id: 'a', x: 20, y: 50 },
    { id: 'b', x: 28, y: 50 },
  ]);
  const guard = { effect: 'crystal_reflection', at: 2700 };
  const combat = createSceneCombat(() => 0.5),
    timeline = createAttackTimeline(combat);
  timeline.prepare(f.event, f.points[0], [f.points[1]]);
  timeline.armReflection(guard, f.points[1]);
  timeline.advance([f.event, guard], f.points, 2750, combat.advance);
  assert.ok(f.event.hits[0].damage > 0);
  assert.equal(guard.hits.length, 0);
});

test('crystal does not reflect attacks already rejected by cover or team policy', () => {
  const combat = createSceneCombat(
    () => 0.5,
    () => false,
    { canHit: () => false },
  );
  const timeline = createAttackTimeline(combat);
  const actors = [
    { id: 'a', x: 20, y: 50 },
    { id: 'b', x: 28, y: 50 },
  ];
  actors.forEach((actor) => combat.advance(actor, 0));
  const event = {
    effect: 'beam',
    at: 0,
    fromId: 'a',
    toId: 'b',
    fromX: 20,
    fromY: 50,
    toX: 28,
    toY: 50,
    aspectRatio: 1,
  };
  const guard = { effect: 'crystal_reflection', at: 0 };
  timeline.prepare(event, actors[0], [actors[1]]);
  timeline.armReflection(guard, actors[1]);
  timeline.advance([event, guard], actors, 450, combat.advance);
  assert.equal(guard.hits.length, 0);
  assert.equal(event.hits[0].blocked, true);
  assert.equal(actors[1].health, 1200000);
});

test('reflected attacks preserve the defender arena epoch and cannot hit a respawned attacker', () => {
  const combat = createSceneCombat(
    () => 0.5,
    () => false,
    {
      canHit: (from, to) => from.combatEpoch === to.combatEpoch && from.matchId === to.matchId,
    },
  );
  const timeline = createAttackTimeline(combat);
  const actors = ['a', 'b'].map((id, i) => ({
    id,
    x: 20 + i * 8,
    y: 50,
    matchId: 'arena-1',
    combatEpoch: 'arena-1',
  }));
  actors.forEach((actor) => combat.advance(actor, 0));
  const [a, b] = actors;
  const event = {
    id: 'beam',
    effect: 'beam',
    at: 0,
    fromId: 'a',
    toId: 'b',
    fromX: 20,
    fromY: 50,
    toX: 28,
    toY: 50,
    aspectRatio: 1,
  };
  const guard = { effect: 'crystal_reflection', at: 0 };
  timeline.prepare(event, a, [b]);
  timeline.armReflection(guard, b);
  timeline.advance([event, guard], actors, 1950, combat.advance);
  assert.ok(guard.hits[0].damage > 0);
  const health = a.health;
  timeline.advance([event, guard], actors, 1950, combat.advance);
  assert.equal(a.health, health);
  const later = { ...event, id: 'later', at: 2500 };
  const nextGuard = { effect: 'crystal_reflection', at: 2500 };
  timeline.prepare(later, a, [b]);
  timeline.armReflection(nextGuard, b);
  timeline.advance([later, nextGuard], actors, 2950, combat.advance);
  a.lifeId++;
  timeline.advance([later, nextGuard], actors, 4450, combat.advance);
  assert.equal(nextGuard.hits[0].missed, true);
});

test('Babylon/Ea has a double-strength second stage; the two dragoon salvos share the balanced combo total', () => {
  for (const [effect, first, last, total] of [
    ['gate_of_babylon', 2400, 3880, 761239],
    ['funnel', 750, 1200, 180000],
  ]) {
    const f = fixture(effect);
    f.advance(first);
    const initial = f.points[1].health;
    assert.ok(initial < 1200000 && initial > 1200000 - total);
    f.advance(last - 1);
    assert.equal(f.points[1].health, effect === 'gate_of_babylon' ? 946254 : initial);
    f.advance(last);
    assert.equal(f.points[1].health, 1200000 - total);
    f.advance(last);
    assert.equal(f.points[1].health, 1200000 - total);
  }
});
test('time stop locks nearby opponents until one shared release without damaging the caster', () => {
  const combat = createSceneCombat(() => 0.5);
  const timeline = createAttackTimeline(combat);
  const [a, b, c, far] = [20, 30, 40, 90].map((x, index) => ({ id: String(index), x, y: 50 }));
  const actors = [a, b, c, far];
  actors.forEach((actor) => combat.advance(actor, 0));
  const event = {
    effect: 'world_stasis_alt',
    at: 0,
    fromId: a.id,
    fromX: a.x,
    fromY: a.y,
    toId: b.id,
    toX: b.x,
    toY: b.y,
    aspectRatio: 1,
  };
  timeline.prepare(event, a, selectAttackTargets(a, actors, event.effect, 1));
  const advance = (at) => timeline.advance([event], actors, at, combat.advance);
  advance(850);
  for (const target of [b, c]) {
    assert.equal(target.health, 1200000);
    assert.throws(() => combat.canMove(target, 849 + 1), { code: 'SCENE_IMMOBILIZED' });
    assert.throws(() => combat.canCast(target, 2249), { code: 'SCENE_TIME_STOPPED' });
  }
  for (const target of [a, far]) combat.canMove(target, 850);
  advance(2250);
  for (const target of [b, c]) {
    combat.canCast(target, 2250);
    assert.equal(target.health, 800000);
  }
  assert.equal(far.health, 1200000);
});
test('malice detonates at its current caster location and includes a nearby late entrant', () => {
  const combat = createSceneCombat(() => 0.5);
  const timeline = createAttackTimeline(combat);
  const [a, original, entrant, far] = [10, 24, 88, 12].map((x, index) => ({
    id: String(index),
    x,
    y: index === 3 ? 95 : 50,
  }));
  const actors = [a, original, entrant, far];
  actors.forEach((actor) => combat.advance(actor, 0));
  const event = {
    effect: 'human_malice',
    at: 0,
    fromId: a.id,
    fromX: a.x,
    fromY: a.y,
    toId: original.id,
    toX: original.x,
    toY: original.y,
    aspectRatio: 1,
  };
  timeline.prepare(event, a, selectAttackTargets(a, actors, event.effect, 1));
  timeline.advance([event], actors, 1569, combat.advance);
  assert.equal(original.health, 1200000);
  timeline.advance([event], actors, 1570, combat.advance);
  assert.deepEqual(
    event.hits.filter((hit) => hit.toId === original.id && hit.damage > 0).map((hit) => hit.phase),
    ['salvo'],
  );
  assert.equal(original.health, 980000);
  a.x = 80;
  timeline.advance([event], actors, 3310, combat.advance);
  assert.equal(entrant.health, 1020000);
  assert.equal(a.health, 1200000);
  assert.equal(original.health, 980000);
  assert.equal(event.hits.find((hit) => hit.phase === 'detonation').aimX, 80);
});
test('bijuu selects three different players on their own paths, and Excalibur reaches both screen edges', () => {
  const source = { id: 'a', x: 50, y: 50, health: 1 };
  const targets = [
    source,
    { id: 'left', x: 0, y: 50, health: 1 },
    { id: 'right', x: 100, y: 50, health: 1 },
    { id: 'off', x: 100, y: 90, health: 1 },
  ];
  assert.deepEqual(
    selectAttackTargets(source, targets, 'excalibur', 1)
      .map((a) => a.id)
      .sort(),
    ['left', 'right'],
  );
  const rays = [
    source,
    ...[-0.32, 0, 0.32].map((a, i) => ({
      id: String(i),
      x: 50 + (i === 1 ? 20 : 40) * Math.cos(a),
      y: 50 + (i === 1 ? 20 : 40) * Math.sin(a),
      health: 1,
    })),
  ];
  assert.equal(selectAttackTargets(source, rays, 'bijuu_beam', 1).length, 3);
});
test('phoenix scorches only actors on its passed ground, including a newly entering actor, and stops after its lifetime', () => {
  const f = fixture('solar_phoenix', [
    { id: 'a', x: 20, y: 50 },
    { id: 'b', x: 40, y: 50 },
    { id: 'c', x: 45, y: 80 },
  ]);
  f.advance(2900);
  const base = f.points[1].health;
  f.advance(3000);
  assert.equal(f.points[1].health, base - 40000);
  assert.equal(f.points[2].health, 1200000);
  f.points[2].y = 50;
  f.advance(3900);
  assert.equal(f.points[2].health, 1160000);
  const unchanged = f.points[2].health;
  f.advance(3999);
  assert.equal(f.points[2].health, unchanged);
  assert.equal(f.event.hits.filter((h) => h.toId === 'c').length, 1);
});
test('leaving the frozen ray before impact misses, and an old second stage cannot hit a respawned life', () => {
  const f = fixture('bijuu_beam');
  f.points[1].y = 100;
  f.advance(2900);
  assert.equal(f.points[1].health, 1200000);
  assert.equal(f.event.hits.find((h) => h.toId === 'b').missed, true);
  const g = fixture('gate_of_babylon');
  g.points[1].health = 1;
  g.advance(3120);
  assert.equal(g.points[1].health, 0);
  g.points[1].lifeId++;
  g.points[1].health = 1200000;
  g.points[1].respawnAt = 0;
  g.advance(3880);
  assert.equal(g.points[1].health, 1200000);
});

test('new attack palettes use identical slots, targets, timing and settlement as their originals', () => {
  const actors = [
    { id: 'a', x: 20, y: 50, health: 1 },
    { id: 'b', x: 40, y: 50, health: 1 },
  ];
  const snapshot = ({ effect, ...event }) => event;
  const gameplay = ({ summon, mineGroups, ...actor }) => ({
    ...actor,
    summon: summon?.until,
    mines: (mineGroups || []).map(({ effect, actor, source, ...group }) => group),
  });
  const random = () => 0.1;
  for (const { id, variantOf } of definitions.filter((e) => 'paletteHue' in e || e.rewardOf)) {
    assert.equal(attackKind(id), variantOf);
    for (const slot of ['q', 'e', 'r'])
      assert.equal(fitsSlot(slot, id), fitsSlot(slot, variantOf), id);
    assert.deepEqual(
      selectAttackTargets(actors[0], actors, id, 1),
      selectAttackTargets(actors[0], actors, variantOf, 1),
      id,
    );
    if (['shield', 'sphere', 'susanoo'].includes(variantOf)) continue;
    const original = fixture(variantOf, undefined, random),
      alternate = fixture(id, undefined, random);
    assert.deepEqual(snapshot(alternate.event), snapshot(original.event), id);
    for (const time of [600, 1300, 2400, 4400, 7400]) {
      original.advance(time);
      alternate.advance(time);
      assert.deepEqual(snapshot(alternate.event), snapshot(original.event), id);
      assert.deepEqual(alternate.points.map(gameplay), original.points.map(gameplay), id);
      if (original.points[0].summon) assert.equal(alternate.points[0].summon?.effect, id);
      assert.equal(alternate.fastUpdates(time), original.fastUpdates(time), id);
    }
  }
});

test('black hole pulls only on a landed final hit and leaves ongoing movement available', () => {
  const hit = fixture('singularity');
  const victim = hit.points[1];
  victim.targetX = 48;
  victim.targetY = 50;
  hit.advance(850);
  assert.equal(victim.x, 40);
  hit.advance(1250);
  assert.equal(victim.x, 35);
  assert.equal(victim.targetX, 48);
  assert.equal(victim.immobileUntil, 0);
  hit.advance(1250);
  assert.equal(victim.x, 35);

  const dodged = fixture('singularity');
  dodged.advance(850);
  dodged.points[1].x = 80;
  dodged.advance(1250);
  assert.equal(dodged.event.hits.at(-1).missed, true);
  assert.equal(dodged.points[1].x, 80);
});

test('missile casts cap attacker energy after three real hits, including an earlier miss', () => {
  for (const effect of ['micro_missiles', 'micro_missiles_alt']) {
    const full = fixture(effect);
    full.advance(1600);
    assert.equal(full.points[0].energy, 24);
    assert.equal(full.points[1].energy, 20);

    const partial = fixture(effect);
    partial.points[1].x = 80;
    partial.advance(580);
    partial.points[1].x = 40;
    partial.advance(1100);
    assert.equal(partial.event.hits[0].missed, true);
    assert.equal(partial.points[0].energy, 24);
    assert.equal(partial.points[1].energy, 15);
  }
});

test('both whip palettes settle two strikes on the original target', () => {
  for (const effect of ['venom_thorn', 'venom_thorn_alt']) {
    const f = fixture(effect);
    const [, target, neighbor] = f.points;
    f.advance(649);
    assert.equal(target.health, 1200000);
    f.advance(650);
    const afterFirst = target.health;
    assert.ok(afterFirst < 1200000);
    neighbor.x = 26;
    f.advance(929);
    assert.equal(target.health, afterFirst);
    f.advance(930);
    assert.ok(target.health < afterFirst);
    assert.equal(neighbor.health, 1200000);
    assert.deepEqual(
      f.event.hits.map(({ phase, toId }) => [phase, toId]),
      [
        ['hit1', 'b'],
        ['hit2', 'b'],
      ],
    );
  }
});

test('sakura waves track the original target in range and never jump to a nearer opponent', () => {
  for (const effect of ['sakura_swarm', 'sakura_swarm_alt']) {
    const f = fixture(effect);
    const [, target, neighbor] = f.points;
    f.advance(539);
    assert.equal(target.health, 1200000);
    target.x = 46;
    neighbor.x = 26;
    f.advance(540);
    assert.equal(f.event.hits[0].toX, 46);
    target.x = 90;
    f.advance(760);
    assert.equal(f.event.hits[1].missed, true);
    target.x = 36;
    f.advance(1030);
    assert.equal(f.event.hits[2].toX, 36);
    assert.deepEqual(
      f.event.hits.map((hit) => hit.toId),
      ['b', 'b', 'b'],
    );
    assert.equal(neighbor.health, 1200000);
  }
});
test('Starburst locks one life for sixteen strikes and halves the target energy once', () => {
  const f = fixture('starburst_stream');
  const [, target, neighbor] = f.points;
  target.energy = 75;
  f.advance(759);
  assert.equal(target.energy, 75);
  f.advance(760);
  assert.equal(target.energy, 37);
  target.x = 99;
  f.advance(2330);
  assert.equal(f.event.hits.length, 16);
  assert.deepEqual(
    f.event.hits.map((hit) => hit.phase),
    Array.from({ length: 16 }, (_, i) => 'slash' + (i + 1)),
  );
  assert.ok(f.event.hits.every((hit) => hit.toId === target.id && hit.damage > 0));
  assert.equal(target.energy, 37);
  assert.equal(neighbor.health, 1200000);
});

test('Rainbow Bear holds one target for three seconds and reduces its outgoing damage during the mark', () => {
  const f = fixture('rainbow_bear');
  const [caster, target, neighbor] = f.points;
  const combat = createSceneCombat(() => 0.5);
  const hugAt = timing.rainbow_bear[0][0];
  const expires = hugAt + 3000;
  f.advance(hugAt - 1);
  assert.equal(target.health, 1200000);
  f.advance(hugAt);
  assert.equal(target.kissedUntil, expires);
  target.x = 98;
  const reduced = combat.hit(target, caster, hugAt + 50, 'beam').damage;
  const normal = combat.hit(target, caster, expires, 'beam').damage;
  assert.equal(reduced, Math.round(normal * 0.7));
  f.advance(expires);
  assert.ok(f.event.hits.every((hit) => hit.toId === target.id && hit.damage > 0));
  assert.equal(neighbor.health, 1200000);
  assert.equal(combat.view(target).kissedUntil, undefined);
});

test('Zero Equation is nonlethal, accepts only the current correct answer, and hides it from others', () => {
  const f = fixture('zero_equation');
  const [caster, target, neighbor] = f.points;
  const combat = createSceneCombat(() => 0.5);
  const timeline = createAttackTimeline(combat);
  const second = { ...f.event, id: 'second', fromId: neighbor.id, fromX: neighbor.x, at: 10 };
  timeline.prepare(second, neighbor, [target]);
  target.health = 10;
  const hitAt = timing.zero_equation[0][0];
  f.advance(hitAt - 1);
  assert.equal(target.health, 10);
  assert.equal(combat.view(target, true).equation, undefined);
  f.advance(hitAt);
  assert.equal(target.health, 1);
  assert.equal(combat.view(target).equation, undefined);
  const question = combat.view(target, true).equation;
  assert.equal(question.id, 'cast');
  assert.equal(question.prompt, '5 × (10 − 5) + 25 ÷ 5');
  assert.equal(new Set(question.options).size, 5);
  assert.ok(question.options.includes(30));
  assert.equal(combat.view(target).equationLocked, true);
  assert.throws(() => combat.canMove(target, hitAt), { code: 'SCENE_EQUATION_LOCKED' });
  assert.throws(() => combat.canTeleport(target, hitAt), { code: 'SCENE_EQUATION_LOCKED' });
  timeline.advance([second], f.points, hitAt + 10, (actor, time) => combat.advance(actor, time));
  assert.equal(second.hits[0].missed, true);
  assert.throws(() => combat.solveEquation(target, 'second', 30), {
    code: 'SCENE_EQUATION_EXPIRED',
  });
  assert.throws(() => combat.solveEquation(target, 'cast', 29, hitAt + 10), {
    code: 'SCENE_EQUATION_WRONG',
  });
  assert.equal(target.health, 1);
  combat.solveEquation(target, 'cast', 30);
  combat.canMove(target, hitAt + 20);
  assert.equal(combat.view(target, true).equation, undefined);
  assert.equal(combat.view(target).equationLocked, undefined);
  assert.equal(caster.health, 1200000);
});

test('Zero Equation checks the fixed ground area at 900ms, letting a target leave and a new target walk in', () => {
  const f = fixture('zero_equation', [
    { id: 'a', x: 20, y: 50 },
    { id: 'b', x: 40, y: 50 },
    { id: 'c', x: 46, y: 50 },
  ]);
  const [, target, entrant] = f.points;
  f.advance(899);
  assert.equal(target.health, 1200000);
  target.x = 60;
  entrant.x = 42;
  f.advance(900);
  assert.equal(target.health, 1200000);
  assert.equal(target.equation, null);
  assert.ok(entrant.equation);
  assert.equal(f.event.toX, 40);
});

test('Zero Equation uses multiplication and division precedence and reduced impact damage', () => {
  const combat = createSceneCombat(() => 0.25);
  const attacker = { id: 'caster' },
    target = { id: 'target' };
  combat.advance(attacker, 0);
  combat.advance(target, 0);
  combat.trapEquation(target, 'precedence');
  const { prompt, options } = combat.view(target, true).equation;
  assert.equal(prompt, '3 + 3 × 3 − 9 ÷ 3');
  assert.equal(new Set(options).size, 5);
  assert.ok(options.includes(9));
  combat.solveEquation(target, 'precedence', 9, 0);
  assert.equal(combat.hit(attacker, target, 0, 'zero_equation').damage, 304000);
});

test('hook pulls only its first hit and respects solid cover', () => {
  const hit = fixture('grappling_hook');
  hit.advance(149);
  assert.equal(hit.points[1].health, 1200000);
  hit.advance(450);
  assert.equal(hit.event.hits.filter((stage) => stage.damage > 0).length, 1);
  assert.equal(hit.points[1].x, 25);
  assert.equal(hit.points[2].health, 1200000);
  const blocked = fixture('grappling_hook_alt', undefined, undefined, {
    clear: (_, to) => to.x < 33,
  });
  blocked.advance(450);
  assert.equal(blocked.event.hits[0].phase, 'hook-wall');
  assert.equal(blocked.event.hits[0].pending, false);
  assert.equal(blocked.points[1].health, 1200000);
});

test('five tops stay at the cast center and can hit once per movement phase', () => {
  const f = fixture('orbiting_tops', [
    { id: 'a', x: 20, y: 50 },
    { id: 'b', x: 20, y: 35.5 },
    { id: 'c', x: 20, y: 32 },
  ]);
  const caster = f.points[0];
  f.advance(300);
  assert.equal(f.event.hits.length, 0);
  caster.x = 85;
  f.advance(450);
  assert.deepEqual(
    f.event.hits.map((hit) => hit.phase),
    ['outbound'],
  );
  f.advance(1800);
  assert.deepEqual(
    f.event.hits.map((hit) => hit.phase),
    ['outbound', 'orbit'],
  );
  assert.equal(caster.energy, 18);
  assert.equal(f.points[2].health, f.points[2].maxHealth);
  const health = f.points[1].health;
  f.advance(1900);
  assert.equal(f.points[1].health, health);
});

test('fur mines hide their armed positions and give a 450ms real dodge window', () => {
  const { mineProjection } = require('../src/rooms/fur-mines');
  const create = () =>
    fixture('green_fur_mines', [
      { id: 'a', x: 20, y: 50 },
      { id: 'b', x: 40, y: 47.2 },
    ]);
  const f = create();
  assert.equal(mineProjection(f.points, 'a', 0).length, 3);
  assert.deepEqual(mineProjection(f.points, 'b', 0), []);
  f.advance(50);
  assert.deepEqual(
    mineProjection(f.points, 'b', 50).map((mine) => mine.phase),
    ['warning'],
  );
  f.advance(499);
  assert.equal(f.points[1].health, 1200000);
  f.points[1].x = 55;
  f.advance(500);
  assert.equal(f.points[1].health, 1200000);
  assert.equal(mineProjection(f.points, 'b', 500)[0].phase, 'burst');

  const hit = create();
  hit.advance(500);
  assert.equal(hit.points[1].mineSlowUntil, 1500);
  const hp = hit.points[1].health;
  assert.ok(hp < 1200000);
  hit.points[1].x = 42.5;
  hit.points[1].y = 51.5;
  hit.advance(1100);
  assert.equal(hit.points[1].health, hp);
  assert.equal(hit.points[1].mineSlowUntil, 1500);
});

test('Crystal can return a triggered mine without damaging the protected victim', () => {
  const caster = { id: 'a', x: 20, y: 50 };
  const victim = { id: 'b', x: 40, y: 47.2 };
  const actors = [caster, victim];
  const combat = createSceneCombat(() => 0.5);
  const timeline = createAttackTimeline(combat);
  for (const actor of actors) combat.advance(actor, 0);
  const event = {
    id: 'mine',
    effect: 'green_fur_mines_alt',
    fromId: 'a',
    fromX: 20,
    fromY: 50,
    toId: 'a',
    toX: 40,
    toY: 50,
    aspectRatio: 1,
    at: 0,
  };
  timeline.prepare(event, caster, [caster], actors);
  const reflection = { effect: 'crystal_reflection', at: 0, fromId: 'b' };
  timeline.armReflection(reflection, victim);
  timeline.advance([event, reflection], actors, 500, combat.advance);
  assert.equal(victim.health, 1200000);
  assert.equal(reflection.hits[0].reflectedEffect, 'green_fur_mines_alt');
  timeline.advance([reflection], actors, 2000, combat.advance);
  assert.ok(caster.health < 1200000);
});

test('Starburst and Rainbow Bear allow a sidestep from the first locked position', () => {
  for (const effect of ['starburst_stream', 'rainbow_bear']) {
    const f = fixture(effect);
    const [, target] = f.points;
    const first = timing[effect][0][0];
    f.advance(first - 1);
    target.y += 12;
    f.advance(first);
    target.y -= 12;
    f.advance(timing[effect].at(-1)[0]);
    assert.ok(
      f.event.hits.every((hit) => hit.missed),
      effect,
    );
    assert.equal(target.health, 1200000, effect);
  }
});
