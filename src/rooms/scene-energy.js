const { recoveryFactor } = require('./boss-ailments');
const { HttpError } = require('../http/errors');
const { attackKind } = require('./attack-kind');
const { profile } = require('./archetypes');
const {
  energy: rules,
  authorBonus,
  attackCooldownMs,
  utilitySkills,
} = require('../../public/shared/scene-rules.json');
const effects = require('../../public/shared/attack-effects.json');
const multi = new Set(
  effects.filter((effect) => effect.area || effect.ultimate).map((effect) => effect.id),
);
const ordinary = new Set(
  effects.filter((effect) => !effect.area && !effect.ultimate).map((effect) => effect.id),
);

function fitsSlot(slot, effect) {
  return slot === 'r' ? multi.has(effect) : ['q', 'w', 'e'].includes(slot) && ordinary.has(effect);
}
function attackReadyAt(actor, slot, effect) {
  return Math.max(
    (actor.lastAttacks?.[slot] ?? -Infinity) + attackCooldownMs,
    actor.attackEffectReadyAt?.[attackKind(effect)] ?? -Infinity,
  );
}
function recordAttack(actor, slot, effect, at) {
  (actor.lastAttacks ||= {})[slot] = at;
  const cooldown = utilitySkills[attackKind(effect)]?.cooldownMs;
  if (cooldown) (actor.attackEffectReadyAt ||= {})[attackKind(effect)] = at + cooldown;
}
function mimicRecovery(actor, time) {
  return time < (actor.mimicUntil || 0) ? utilitySkills.nicoco_mimic.recoveryMultiplier : 1;
}
function maximum(actor) {
  return actor.energyMaximum ?? rules.maximum;
}
function ultimateCost(actor) {
  return actor.ultimateCost ?? maximum(actor);
}
function gain(actor, amount, multiplier = profile(actor).energyGain ?? 1, combatGain = true) {
  const author = actor.authorBonus ? authorBonus.energyMultiplier : 1;
  const time = actor.combatAt || 0;
  const bonus = time < (actor.guanyinUntil || 0) ? 1.1 : 1;
  const debuff = combatGain ? recoveryFactor(actor, time) : 1;
  const next =
    (actor.energy || 0) +
    amount * multiplier * author * bonus * debuff * mimicRecovery(actor, time);
  actor.energy = Math.min(maximum(actor), Math.round(next * 10) / 10);
}
function walk(actor, durationMs) {
  if (!actor.health || durationMs <= 0) return;
  if ((actor.energy || 0) >= maximum(actor)) {
    actor.energyWalkMs = 0;
    return;
  }
  const elapsed = (actor.energyWalkMs || 0) + durationMs;
  const seconds = Math.floor((elapsed + 1e-7) / 1000);
  actor.energyWalkMs = elapsed - seconds * 1000;
  gain(actor, seconds * rules.movementPerSecond);
  if (actor.energy === maximum(actor)) actor.energyWalkMs = 0;
}
function check(actor, slot, effect) {
  if (!fitsSlot(slot, effect))
    throw new HttpError(400, 'INVALID_ATTACK_SLOT', 'Q、W、E 請配裝普通招式，R 請配裝大招');
  if (slot === 'r' && (actor.energy || 0) < ultimateCost(actor))
    throw new HttpError(
      409,
      'INSUFFICIENT_SCENE_ENERGY',
      `大招能量不足（${actor.energy || 0}／${ultimateCost(actor)}）`,
    );
}
function spend(actor, slot) {
  if (slot === 'r') {
    actor.energy = Math.max(0, Math.round(((actor.energy || 0) - ultimateCost(actor)) * 10) / 10);
    actor.energyWalkMs = 0;
  }
}
function hit(from, to, effect, damage, phase = '') {
  if (damage <= 0 || to.kind === 'fragment') return;
  if (to.kind !== 'seal-part') gain(to, rules.receivedHit);
  const owner = from.energyActor || from;
  if (
    !multi.has(effect) &&
    owner.health > 0 &&
    (!from.energyActor || owner.lifeId === from.energyLifeId)
  ) {
    if (attackKind(effect) === 'returning_moon' && phase === 'return') return;
    const index = from.energyActor ? from.ordinaryHitIndex || 0 : 0;
    if (from.energyActor) from.ordinaryHitIndex = index + 1;
    const budget = from.reflectionBudget || from;
    const remaining = budget.ordinaryEnergyRemaining;
    const perHit = owner.ordinaryHitEnergy ?? rules.ordinaryHit;
    const lateOrbit = attackKind(effect) === 'orbiting_tops' && phase === 'orbit';
    const base = index === 0 && !lateOrbit ? perHit : index < 3 ? perHit / 2 : 0;
    const desired = base * (attackKind(effect) === 'beam' ? 1.1 : 1);
    const amount = Math.min(remaining ?? desired, desired);
    if (remaining !== undefined) budget.ordinaryEnergyRemaining -= amount;
    const multiplier = owner.archetype === 'energy' ? rules.energyArchetypeHit / perHit : 1;
    gain(owner, amount, multiplier);
  }
}
module.exports = {
  mimicRecovery,
  attackReadyAt,
  recordAttack,
  fitsSlot,
  maximum,
  ultimateCost,
  gain,
  walk,
  check,
  spend,
  hit,
};
