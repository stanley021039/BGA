'use strict';
const { utilitySkills } = require('../../public/shared/scene-rules.json');
const { passageTarget, sceneWalk } = require('../../frontend/src/engines/scene-path.js');
const rules = utilitySkills.shadow_clones;

const bound = (n) => Math.max(3, Math.min(97, n));
function destination(from, x, y, clip) {
  const point = passageTarget(from, { x: bound(x), y: bound(y) }, from.passage);
  return clip?.(from, point) || point;
}

function spawnShadowClones(actor, time, random, maxHealth, clip, appearance) {
  const heading = random() * Math.PI * 2;
  const points = [];
  for (let i = 0; points.length < 3 && i < 12; i++) {
    const angle = heading + (((i * 4 + Math.floor(i / 3)) % 12) * Math.PI) / 6;
    const point = destination(
      actor,
      actor.x + Math.cos(angle) * rules.spread,
      actor.y + Math.sin(angle) * rules.spread,
      clip,
    );
    if (!points.some((p) => Math.hypot(p.x - point.x, p.y - point.y) < 2)) points.push(point);
  }
  while (points.length < 3) points.push({ x: actor.x, y: actor.y });
  const body = points.splice(Math.floor(random() * points.length), 1)[0];
  const health = Math.max(1, Math.round(maxHealth * rules.healthFraction));
  const generation = (actor.shadowGeneration || 0) + 1;
  actor.shadowGeneration = generation;
  actor.shadowClones = points.map((point, index) => ({
    kind: 'clone',
    id: actor.id + ':clone:' + generation + ':' + index,
    ownerId: actor.id,
    owner: actor,
    lifeId: generation,
    name: appearance?.name || actor.mimicAppearance?.name || actor.name,
    cloneAppearance: appearance,
    ...point,
    combatAt: time,
    updatedAt: time,
    expiresAt: time + rules.durationMs,
    nextMoveAt: time,
    targetX: point.x,
    targetY: point.y,
    moveId: 0,
    teleportId: 0,
    health,
    maxHealth: health,
    facing: actor.facing,
    passage: actor.passage,
  }));
  Object.assign(actor, body, { targetX: body.x, targetY: body.y, wallRoute: [] });
  actor.moveId = (actor.moveId || 0) + 1;
  actor.teleportId = (actor.teleportId || 0) + 1;
}
function advanceShadowClones(actor, time, random, clip) {
  if (!actor.shadowClones?.length) return;
  if (!actor.health) {
    actor.shadowClones = [];
    return;
  }
  for (const clone of actor.shadowClones) {
    if (clone.health <= 0 || time >= clone.expiresAt) continue;
    const end = Math.max(clone.updatedAt, time);
    while (clone.updatedAt < end) {
      if (clone.nextMoveAt <= clone.updatedAt) {
        const angle = random() * Math.PI * 2;
        const distance = 7 + random() * 7;
        const point = destination(
          clone,
          clone.x + Math.cos(angle) * distance,
          clone.y + Math.sin(angle) * distance,
          clip,
        );
        clone.targetX = point.x;
        clone.targetY = point.y;
        clone.moveId++;
        clone.facing = point.x < clone.x ? 'left' : 'right';
        clone.nextMoveAt = clone.updatedAt + 800 + Math.floor(random() * 550);
      }
      const stepUntil = Math.min(end, clone.nextMoveAt);
      const step = sceneWalk(
        clone,
        { x: clone.targetX, y: clone.targetY },
        stepUntil - clone.updatedAt,
        clone.passage,
      );
      clone.x = step.x;
      clone.y = step.y;
      clone.updatedAt = clone.combatAt = stepUntil;
    }
  }
  actor.shadowClones = actor.shadowClones.filter(
    (clone) => clone.health > 0 && time < clone.expiresAt,
  );
}
module.exports = { spawnShadowClones, advanceShadowClones };
