const { phases, transformation } = require('../../public/shared/boss-rules.json');
const assemblyDuration = (phase, bossId) =>
  phase === 2 && bossId === 'sealed-titan' ? transformation.sealAssemblyMs : 0;
const phaseLockDuration = (phase, bossId) =>
  Math.round(
    transformation.baseDurationMs[phase - 1] *
      transformation.durationMultiplier *
      transformation.burstFraction,
  ) + assemblyDuration(phase, bossId);
const { beginPhaseImmunity } = require('./boss-interactions');
// Cast sources carry an inert shared token; mutable budgets stay out of actor state.
const castTargets = new WeakMap();
function bossPhase(actor) {
  if (!actor.bossId || !(actor.maxHealth > 0)) return 1;
  const current =
    actor.health <= Math.ceil(actor.maxHealth / 3)
      ? 3
      : actor.health <= Math.ceil((actor.maxHealth * 2) / 3)
        ? 2
        : 1;
  return Math.max(1, Math.min(3, actor.bossPhase || 1), current);
}
const phaseStats = (actor) => phases[bossPhase(actor) - 1];
function capBossDamage(actor, damage, time = actor.combatAt || 0, budget) {
  if (!actor.bossId || !(actor.maxHealth > 0)) return damage;
  if (time < (actor.bossPhaseLockUntil || 0)) return 0;
  let floor = Math.ceil((actor.maxHealth * (3 - bossPhase(actor))) / 3);
  if (budget && damage > 0) {
    let targets = castTargets.get(budget);
    if (!targets) castTargets.set(budget, (targets = new WeakMap()));
    let entry = targets.get(actor);
    // A cast cannot hit a newly respawned life of the same boss either.
    if (entry && entry.lifeId !== actor.lifeId) return 0;
    if (!entry) targets.set(actor, (entry = { lifeId: actor.lifeId, floor }));
    floor = Math.max(floor, entry.floor);
  }
  return Math.min(damage, Math.max(0, actor.health - floor));
}
function advanceBossPhase(actor, time = actor.combatAt || 0, random = Math.random) {
  if (!actor.bossId) return;
  const previous = actor.bossPhase || 1;
  actor.bossPhase = bossPhase(actor);
  if (actor.health > 0 && actor.bossPhase > previous) {
    actor.bossPhaseLockUntil = time + phaseLockDuration(actor.bossPhase, actor.bossId);
    actor.bossPhaseBursts ||= [];
    actor.bossPhaseBursts.push({
      at: actor.bossPhaseLockUntil,
      phase: actor.bossPhase,
      lifeId: actor.lifeId,
      token: {},
    });
    actor.bossPhaseBursts = actor.bossPhaseBursts.slice(-2);
    beginPhaseImmunity(actor, time, actor.bossPhase, random);
    if (assemblyDuration(actor.bossPhase, actor.bossId)) {
      actor.immobileUntil = Math.max(actor.immobileUntil || 0, actor.bossPhaseLockUntil);
      actor.targetX = actor.x;
      actor.targetY = actor.y;
    }
  }
}
function bossHealingCeiling(actor) {
  return actor.bossId ? Math.ceil((actor.maxHealth * (4 - bossPhase(actor))) / 3) : actor.maxHealth;
}
function advancePhaseBursts(actors, time, combat, moveActor = () => {}) {
  const bodies = [...actors];
  for (const boss of bodies) {
    const pending = boss.bossPhaseBursts || [];
    if (!pending.length) continue;
    boss.bossPhaseBursts = pending.filter(
      (event) => event.at > time && event.lifeId === boss.lifeId && boss.health > 0,
    );
    for (const event of pending) {
      if (event.at > time || event.lifeId !== boss.lifeId || !boss.health || !boss.bossId) continue;
      moveActor(boss, event.at);
      const from = {
        ...boss,
        bossPhase: event.phase,
        energyActor: boss,
        energyLifeId: boss.lifeId,
        slot: 'r',
        ordinaryEnergyRemaining: 0,
        bossBarBudget: event.token,
      };
      for (const target of bodies.slice(0, 80)) {
        if (
          target.id === boss.id ||
          !target.health ||
          !combat.canHit(from, target, event.at, 'boss_phase_shards')
        )
          continue;
        moveActor(target, event.at);
        if (
          Math.hypot(target.x - boss.x, (target.y - boss.y) / 1.6) <= transformation.shardRadius
        ) {
          const hit = combat.hit(
            from,
            target,
            event.at,
            'boss_phase_shards',
            transformation.shardDamageWeight,
          );
          if (hit.damage > 0)
            target.dotPulse = {
              id: `boss-phase:${boss.id}:${event.lifeId}:${event.phase}:${event.at}`,
              at: event.at,
              ...hit,
            };
        }
      }
    }
  }
}
module.exports = {
  bossPhase,
  phaseStats,
  capBossDamage,
  advanceBossPhase,
  bossHealingCeiling,
  phaseLockDuration,
  advancePhaseBursts,
};
