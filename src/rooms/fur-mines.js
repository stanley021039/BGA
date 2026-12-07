'use strict';
const { utilitySkills, maximumAreaTargets } = require('../../public/shared/scene-rules.json');
const { sceneDistance } = require('./scene-combat');
const mineRules = utilitySkills.green_fur_mines;
const stepMs = 50;

function placeMines(actor, source, event, walls) {
  const aspect = event.aspectRatio;
  const d = Math.max(1, aspect);
  const expiresAt = event.at + mineRules.durationMs;
  const locations = [
    [0, -2.8],
    [-2.5, 1.5],
    [2.5, 1.5],
  ].map(([dx, dy]) => {
    const target = {
      x: Math.max(2, Math.min(98, event.toX + (dx * d) / aspect)),
      y: Math.max(2, Math.min(98, event.toY + dy * d)),
    };
    const point = { x: event.toX, y: event.toY };
    return walls ? walls.clip(walls.safePoint(point), target) : target;
  });
  const group = {
    actor,
    source,
    expiresAt,
    effect: event.effect,
    copiedBoss: event.copiedBoss,
    aspect,
    nextCheckAt: event.at + stepMs,
    targets: new Set(),
    mines: locations.map((point, index) => ({
      id: event.id + '-' + index,
      ...point,
      triggerAt: 0,
      detonateAt: 0,
      spentAt: 0,
    })),
  };
  actor.mineGroups = [...(actor.mineGroups || []).slice(1 - mineRules.groups), group];
}
function queueMineChecks(actors, time) {
  const pending = [];
  for (const actor of actors) {
    for (const group of actor.mineGroups || []) {
      const limit = Math.min(time, group.expiresAt + mineRules.warningMs);
      if (group.mines.every((mine) => mine.spentAt)) continue;
      for (; group.nextCheckAt <= limit; group.nextCheckAt += stepMs)
        pending.push({ job: { at: group.nextCheckAt, mineGroup: group } });
    }
  }
  return pending;
}
function checkMines(group, actors, time, combat, walls, onHit) {
  const { actor, source, aspect } = group;
  if (
    !actor.health ||
    actors.get(actor.id) !== actor ||
    actor.lifeId !== source.energyLifeId ||
    !combat.canContinueCast(source, actor, time)
  ) {
    group.expiresAt = Math.min(group.expiresAt, time);
    group.mines = [];
    return;
  }
  for (const mine of group.mines) {
    if (mine.spentAt) continue;
    const targets = (radius) =>
      [...actors.values()]
        .filter(
          (target) =>
            target !== actor &&
            target.ownerId !== actor.id &&
            target.health > 0 &&
            !group.targets.has(target.id) &&
            sceneDistance(mine, target, aspect) <= radius &&
            (!walls || walls.clear(mine, target)),
        )
        .filter((target) => {
          const origin = { ...source, originX: mine.x, originY: mine.y };
          return combat.canHit(origin, target, time, group.effect);
        })
        .slice(0, maximumAreaTargets);
    if (mine.detonateAt && time >= mine.detonateAt) {
      mine.spentAt = mine.detonateAt;
      for (const target of targets(mineRules.radius)) {
        group.targets.add(target.id);
        source.originX = mine.x;
        source.originY = mine.y;
        onHit(source, target, group.effect, mine, group.aspect);
      }
    } else if (
      !mine.detonateAt &&
      time < group.expiresAt &&
      targets(mineRules.triggerRadius).length
    ) {
      mine.triggerAt = time;
      mine.detonateAt = time + mineRules.warningMs;
    }
  }
}
function mineProjection(actors, viewer, time) {
  return [...actors].flatMap((actor) =>
    (actor.mineGroups || []).flatMap((group) =>
      group.mines.flatMap((mine) => {
        const phase = mine.spentAt ? 'burst' : mine.detonateAt ? 'warning' : 'armed';
        if (
          (phase === 'armed' && (actor.id !== viewer || time >= group.expiresAt)) ||
          (phase === 'burst' && time >= mine.spentAt + mineRules.burstMs)
        )
          return [];
        return [
          {
            id: mine.id,
            x: mine.x,
            y: mine.y,
            aspectRatio: group.aspect,
            effect: group.effect,
            ...(group.copiedBoss ? { copiedBoss: true } : {}),
            phase,
            elapsedMs:
              phase === 'burst'
                ? time - mine.spentAt
                : phase === 'warning'
                  ? time - mine.triggerAt
                  : 0,
          },
        ];
      }),
    ),
  );
}
function pruneMines(actors, time) {
  for (const actor of actors) {
    if (!actor.mineGroups?.length) continue;
    actor.mineGroups = actor.mineGroups.filter((group) =>
      group.mines.some((mine) =>
        mine.spentAt
          ? time < mine.spentAt + mineRules.burstMs
          : mine.detonateAt
            ? time <= mine.detonateAt
            : time < group.expiresAt,
      ),
    );
  }
}
module.exports = { placeMines, queueMineChecks, checkMines, mineProjection, pruneMines };
