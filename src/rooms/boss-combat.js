const { randomBytes } = require('node:crypto');
const abilities = require('../../public/shared/boss-abilities.json');
const {
  bossStageSpec,
  bossAttackPlan,
  bossSweepZones,
  inBossZones,
} = require('../../frontend/src/engines/boss-geometry.js');
const abilityFor = (id) => abilities.find((s) => s.id === id);
const { phaseStats, bossPhase } = require('./boss-phases');
const ailments = require('./boss-ailments');
const passives = require('./boss-passives');
const { drainBossCharge, finalCycle } = require('./boss-interactions');
const { activePart, isSealed, partsFor } = require('./boss-seals');
function createBossCombat(combat, intercept = () => false, clipMovement = (_from, to) => to) {
  const runtime = new WeakMap();
  function displace(actor, requested, time, blink = false) {
    const from = { x: actor.x, y: actor.y };
    const point = clipMovement(from, {
      x: Math.max(6, Math.min(94, requested.x)),
      y: Math.max(12, Math.min(97, requested.y)),
    });
    if (Math.hypot(point.x - from.x, point.y - from.y) < 0.1) return;
    actor.x = actor.targetX = point.x;
    actor.y = actor.targetY = point.y;
    actor.wallRoute = [];
    actor.updatedAt = Math.max(actor.updatedAt || 0, time);
    actor.moveId = (actor.moveId || 0) + 1;
    if (blink) {
      actor.teleportId = (actor.teleportId || 0) + 1;
      actor.bossBlinkSafeUntil = time + finalCycle.teleportContactGraceMs;
    } else {
      actor.facing = point.x < from.x ? 'left' : 'right';
      actor.knockback = {
        id: `boss-dash:${actor.lifeId}:${time}`,
        fromX: from.x,
        fromY: from.y,
        at: time,
      };
    }
  }
  function prepare(bot, actor, abilityId, aim, time) {
    const phase = actor.bossId ? bossPhase(actor) : 1;
    const spec = bossStageSpec(abilityFor(abilityId), phase);
    if (!spec || spec.boss !== bot.bossId) return null;
    const part = isSealed(actor)
      ? partsFor(actor).find(
          (entry) => activePart(entry) && (!spec.part || entry.part === spec.part),
        )
      : null;
    if ((isSealed(actor) || spec.part) && !part) return null;
    let origin = part || actor;
    if (spec.echoOrigin) {
      const previous = actor.bossBlinkOrigin;
      origin = previous && time - previous.at <= 8000 ? previous : { x: actor.x, y: actor.y };
      if (actor.controlledBoss && time >= (actor.teleportBlockedUntil || 0)) {
        origin = { x: actor.x, y: actor.y, at: time };
        const dx = aim.x - actor.x;
        const dy = (aim.y - actor.y) / 1.6;
        const length = Math.hypot(dx, dy) || 1;
        const side = actor.y < 56 ? 1 : -1;
        displace(
          actor,
          { x: actor.x - (side * dy * 12) / length, y: actor.y + (side * (dx || 1) * 14) / length },
          time,
          true,
        );
      }
    }
    const rate = actor.bossId ? phaseStats(actor).attackRate : 1;
    if (part) part.holdUntil = time + (spec.windup + spec.duration) / rate;
    const event = {
      id: randomBytes(12).toString('hex'),
      effect: spec.id,
      ...(phase > 1 ? { bossPhase: phase } : {}),
      slot: spec.slot,
      fromId: actor.id,
      toId: aim.id,
      fromName: actor.name,
      toName: aim.name,
      fromX: origin.x,
      fromY: origin.y,
      toX: aim.x,
      toY: aim.y,
      at: time,
      until: time + Math.ceil(4400 / rate),
      ...(rate !== 1 ? { bossAttackRate: rate } : {}),
      aspectRatio: 1.6,
      hits: [],
      damage: 0,
      critical: false,
    };
    runtime.set(event, {
      actor,
      lifeId: actor.lifeId,
      epoch: actor.combatEpoch || 0,
      next: 0,
      rate,
      part,
      plan: bossAttackPlan(spec, origin, aim).flatMap((strike) => {
        if (!strike.spec.sweepMs) return [strike];
        const samples = Math.ceil(strike.spec.sweepMs / 45);
        const hit = new Set();
        return Array.from({ length: samples }, (_, sample) => {
          const elapsed = (sample * strike.spec.sweepMs) / samples;
          return {
            ...strike,
            at: strike.at + elapsed,
            zones: bossSweepZones(strike, elapsed),
            sweepHit: hit,
          };
        });
      }),
      phase,
      drained: new Set(),
      victims: new Map(),
      bossBarBudget: {},
    });
    return event;
  }
  function advance(events, positions, time, moveActor) {
    for (const event of events) {
      const state = runtime.get(event),
        spec = abilityFor(event.effect);
      if (!state || !spec || event.cancelled) continue;
      const caster = state.actor;
      if (
        positions.get(caster.id) !== caster ||
        !caster.health ||
        caster.lifeId !== state.lifeId ||
        (caster.combatEpoch || 0) !== state.epoch ||
        caster.immobileUntil > event.at ||
        (state.part && !activePart(state.part)) ||
        (caster.bossInterruptedAt || 0) > event.at
      ) {
        event.cancelled = true;
        continue;
      }
      while (state.next < state.plan.length) {
        const strike = state.plan[state.next];
        const at = event.at + strike.at / state.rate;
        if (at > time) break;
        state.next++;
        if (strike.spec.dashDistance || strike.spec.dashBack) {
          moveActor(caster, at);
          if (!caster.health || caster.immobileUntil > at || caster.bossPhaseLockUntil > at) {
            event.cancelled = true;
            break;
          }
          const [lane] = strike.zones;
          const length = Math.hypot(lane.x2 - lane.x, lane.y2 - lane.y) || 1;
          const ratio = Math.min(1, (strike.spec.dashDistance || 0) / length);
          const destination = strike.spec.dashBack
            ? { x: event.fromX, y: event.fromY }
            : {
                x: lane.x + (lane.x2 - lane.x) * ratio,
                y: (lane.y + (lane.y2 - lane.y) * ratio) * event.aspectRatio,
              };
          displace(caster, destination, at);
        }
        for (const victim of combat
          .targets(positions.values())
          .filter(
            (v) =>
              v.id !== caster.id &&
              v.ownerId !== caster.id &&
              v.kind !== 'fragment' &&
              v.health > 0,
          )
          .slice(0, 80)) {
          if (victim.kind === 'clone') moveActor(victim.owner, at);
          else if (victim.kind !== 'seal-part') moveActor(victim, at);
          if (!inBossZones(strike.zones, victim) || !combat.canHit(caster, victim, at, spec.id))
            continue;
          if (strike.sweepHit?.has(victim.id)) continue;
          if (!state.victims.has(victim.id) && state.victims.size >= 32) continue;
          strike.sweepHit?.add(victim.id);
          const source = {
            ...caster,
            bossPhase: state.phase,
            energyActor: caster,
            energyLifeId: caster.lifeId,
            originX: event.fromX,
            originY: event.fromY,
            slot: spec.slot,
            ordinaryEnergyRemaining: 0,
            bossBarBudget: state.bossBarBudget,
            bossAbilityId: spec.id,
            bossStrikeIndex: strike.index,
          };
          if (spec.slot !== 'r' && intercept(source, victim, at, strike.damage, positions))
            continue;
          const hit = combat.hit(source, victim, at, spec.id, strike.damage);
          if (
            hit.damage > 0 &&
            victim.health > 0 &&
            victim.kind !== 'clone' &&
            victim.kind !== 'seal-part'
          ) {
            const fx = strike.effects;
            if (fx.slow && combat.canControl(victim, at)) {
              if (fx.slow === 20) victim.slowUntil = Math.max(victim.slowUntil || 0, at + fx.ms);
              else {
                victim.bossSlowPercent = fx.slow;
                victim.bossSlowUntil = Math.max(victim.bossSlowUntil || 0, at + fx.ms);
              }
            }
            for (const type of ['armor', 'healing', 'recovery', 'dimension', 'stone'])
              if (fx[type])
                ailments.mark(victim, type, fx[type] === true ? 1 : fx[type], at, fx.ms || 2000);
            if (fx.root && at >= (victim.bossControlProtectUntil || 0)) {
              const duration = combat.freeze(victim, at, fx.root);
              if (duration) victim.bossControlProtectUntil = at + duration + 1000;
            }
            if (fx.drain && !state.drained.has(victim.id)) {
              const extra =
                fx.markedDrain && ailments.percent(victim, 'dimension', at) ? fx.markedDrain : 0;
              if (extra) delete victim.bossAilments.dimension;
              if (victim.bossId) drainBossCharge(victim, fx.drain + extra);
              else victim.energy = Math.max(0, (victim.energy || 0) - fx.drain - extra);
              state.drained.add(victim.id);
            }
            if (fx.pull && combat.canControl(victim, at)) {
              const zone = strike.zones.find((entry) => inBossZones([entry], victim)),
                d = 1.6;
              const point =
                zone.shape === 'line'
                  ? { x: event.toX, y: event.toY }
                  : { x: zone.x, y: zone.y * d };
              const dx = point.x - victim.x,
                dy = point.y - victim.y,
                length = Math.hypot(dx, dy) || 1;
              victim.x = Math.max(
                0,
                Math.min(100, victim.x + (dx / length) * Math.min(length, fx.pull)),
              );
              victim.y = Math.max(
                12,
                Math.min(97, victim.y + (dy / length) * Math.min(length, fx.pull)),
              );
              victim.targetX = victim.x;
              victim.targetY = victim.y;
              victim.moveId = (victim.moveId || 0) + 1;
            }
          }
          let record = state.victims.get(victim.id);
          if (!record) {
            record = { toId: victim.id, toX: victim.x, toY: victim.y, damage: 0, critical: false };
            state.victims.set(victim.id, record);
            event.hits.push(record);
          }
          record.damage += hit.damage;
          record.critical ||= hit.critical;
        }
      }
      if (state.next === state.plan.length && !state.completed) {
        state.completed = true;
        if (!event.hits.some((hit) => hit.damage > 0))
          passives.missed(caster, event.at + state.plan.at(-1).at / state.rate);
      }
    }
  }
  return { prepare, advance };
}
module.exports = { abilities, abilityFor, createBossCombat };
