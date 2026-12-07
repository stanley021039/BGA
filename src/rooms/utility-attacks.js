'use strict';
const { utilitySkills, maximumAreaTargets } = require('../../public/shared/scene-rules.json');
const { passageTarget } = require('../../frontend/src/engines/scene-path.js');

const stepMs = 50;
const mix = (a, b, fraction) => ({
  x: a.x + (b.x - a.x) * fraction,
  y: a.y + (b.y - a.y) * fraction,
});
function hookPath(from, aim, aspect, walls) {
  const spec = utilitySkills.grappling_hook;
  let dx = aim.x - from.x,
    dy = aim.y - from.y;
  if (!dx && !dy) dx = from.facing === 'left' ? -1 : 1;
  const length = Math.hypot(dx * aspect, dy) / Math.max(1, aspect);
  const full = { x: from.x + (dx * spec.range) / length, y: from.y + (dy * spec.range) / length };
  const usable = (point) =>
    point.x >= 0 &&
    point.x <= 100 &&
    point.y >= 0 &&
    point.y <= 100 &&
    (!walls || walls.clear(from, point));
  if (usable(full)) return { end: full, fraction: 1 };
  let clear = 0,
    blocked = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (clear + blocked) / 2;
    if (usable(mix(from, full, mid))) clear = mid;
    else blocked = mid;
  }
  return { end: mix(from, full, clear), fraction: clear };
}
function topPosition(from, aspect, index, elapsed, heading) {
  const spec = utilitySkills.orbiting_tops;
  const stage = Math.max(0, (elapsed - spec.launchMs) / spec.orbitMs);
  const distance = spec.radius * Math.min(1, elapsed / spec.launchMs) * Math.max(1, aspect);
  const angle = (index / 5 + stage) * Math.PI * 2 + heading;
  return {
    x: from.x + (Math.cos(angle) * distance) / aspect,
    y: from.y + Math.sin(angle) * distance,
  };
}
function contact(point, from, to, radius, aspect) {
  const scale = Math.max(1, aspect);
  const x = ((point.x - from.x) * aspect) / scale,
    y = (point.y - from.y) / scale,
    dx = ((to.x - from.x) * aspect) / scale,
    dy = (to.y - from.y) / scale;
  const fraction = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
  if (Math.hypot(x - dx * fraction, y - dy * fraction) <= radius) return fraction;
  return Infinity;
}
function prepareUtility(effect, event, actor, actors, walls) {
  if (effect !== 'grappling_hook' && effect !== 'orbiting_tops') return null;
  const spec = utilitySkills[effect];
  const from = { x: event.fromX, y: event.fromY, facing: actor.facing };
  const hook = effect === 'grappling_hook';
  const duration = hook ? spec.travelMs : spec.launchMs + spec.orbitMs;
  const path = hook
    ? hookPath(from, { x: event.toX, y: event.toY }, event.aspectRatio, walls)
    : null;
  const end = path ? Math.max(1, Math.round(duration * path.fraction)) : duration;
  const jobs = [];
  for (let elapsed = Math.min(stepMs, end); ; elapsed = Math.min(elapsed + stepMs, end)) {
    jobs.push({
      at: event.at + elapsed,
      utility: true,
      elapsed,
      previous: jobs.at(-1)?.elapsed || 0,
      done: false,
    });
    if (elapsed === end) break;
  }
  event.hits = [];
  event.until = event.at + (hook ? duration + 450 : duration + spec.fadeMs);
  if (path) {
    event.toX = path.end.x;
    event.toY = path.end.y;
    // A zero-damage marker lets artwork stop at the same wall and flight time as the server.
    if (path.fraction < 1)
      event.hits.push({
        toId: actor.id,
        toX: path.end.x,
        toY: path.end.y,
        phase: 'hook-wall',
        delayMs: end,
        damage: 0,
        critical: false,
        pending: true,
      });
  }
  return {
    jobs,
    utility: {
      from,
      hook,
      path,
      heading:
        !hook && event.copiedBoss
          ? Math.atan2(event.toY - from.y, (event.toX - from.x) * event.aspectRatio)
          : -Math.PI / 2,
      end,
      actor,
      lives: new Map(actors.map((a) => [a, a.lifeId])),
      marked: new Set(),
      phaseHits: { outbound: 0, orbit: 0 },
    },
  };
}
function utilityContacts(event, state, job, map, combat, walls) {
  const u = state.utility;
  if (
    u.stopped ||
    u.actor.health <= 0 ||
    map.get(u.actor.id) !== u.actor ||
    u.actor.lifeId !== state.source.energyLifeId ||
    !combat.canContinueCast(state.source, u.actor, job.at)
  )
    return [];
  const aspect = event.aspectRatio;
  const ready = (a) =>
    a !== u.actor &&
    a.ownerId !== u.actor.id &&
    a.health > 0 &&
    u.lives.get(a) === a.lifeId &&
    map.get(a.id) === a &&
    combat.canHit(state.source, a, job.at, event.effect);
  if (u.hook) {
    const previous = mix(u.from, u.path.end, job.previous / u.end);
    const next = mix(u.from, u.path.end, job.elapsed / u.end);
    const targets = [...map.values()]
      .filter(ready)
      .map((a) => ({
        actor: a,
        fraction: contact(a, previous, next, utilitySkills.grappling_hook.radius, aspect),
      }))
      .filter(
        ({ actor, fraction }) =>
          Number.isFinite(fraction) && (!walls || walls.clear(previous, actor)),
      )
      .sort((a, b) => a.fraction - b.fraction || a.actor.id.localeCompare(b.actor.id));
    if (targets.length) {
      u.stopped = true;
      const wall = event.hits.find((h) => h.phase === 'hook-wall');
      if (wall) wall.missed = true;
      return [{ actor: targets[0].actor, phase: 'hook', weight: 1 }];
    }
    if (job.elapsed === u.end) {
      const wall = event.hits.find((h) => h.phase === 'hook-wall');
      if (wall) wall.pending = false;
    }
    return [];
  }
  const spec = utilitySkills.orbiting_tops;
  const phase = job.elapsed <= spec.launchMs ? 'outbound' : 'orbit';
  if (u.phaseHits[phase] >= maximumAreaTargets) return [];
  const segments = Array.from({ length: 5 }, (_, i) => [
    topPosition(u.from, aspect, i, job.previous, u.heading),
    topPosition(u.from, aspect, i, job.elapsed, u.heading),
  ]);
  const victims = [];
  for (const actor of map.values()) {
    const key = phase + ':' + actor.id;
    if (u.marked.has(key) || !ready(actor)) continue;
    if (
      !segments.some(([from, to]) => contact(actor, from, to, spec.hitRadius, aspect) !== Infinity)
    )
      continue;
    u.marked.add(key);
    victims.push({ actor, phase, weight: 0.5 });
    if (++u.phaseHits[phase] >= maximumAreaTargets) break;
  }
  return victims;
}
function pullHookTarget(caster, target, time, aspect, combat, walls) {
  if (
    target.kind === 'fragment' ||
    target.kind === 'seal-part' ||
    target.bossId ||
    !target.health ||
    !combat.canControl(target, time)
  )
    return;
  const dx = caster.x - target.x,
    dy = caster.y - target.y;
  const d = Math.hypot(dx * aspect, dy) / Math.max(1, aspect);
  if (d <= utilitySkills.grappling_hook.stopDistance) return;
  const requested = mix(caster, target, utilitySkills.grappling_hook.stopDistance / d);
  const point = passageTarget(target, requested, target.passage);
  if (walls && !walls.clear(target, point)) return;
  const from = { x: target.x, y: target.y };
  Object.assign(target, point, {
    targetX: point.x,
    targetY: point.y,
    wallRoute: [],
    intentX: point.x,
    intentY: point.y,
  });
  target.moveId = (target.moveId || 0) + 1;
  target.knockback = {
    id: 'hook:' + target.lifeId + ':' + time,
    fromX: from.x,
    fromY: from.y,
    at: time,
  };
}
module.exports = { prepareUtility, utilityContacts, pullHookTarget };
