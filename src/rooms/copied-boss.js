const effects = require('../../public/shared/attack-effects.json');
const { attackFamily, attackKind } = require('./attack-kind');
const { fitsSlot } = require('./scene-energy');
const { bossPhase } = require('./boss-phases');
const { phases, strength } = require('../../public/shared/boss-rules.json');

const copiedBossId = 'all-for-one';
const copiedSlots = ['q', 'w', 'e', 'r'].map((slot) => ({
  id: 'copy_' + slot,
  slot,
  name: slot === 'r' ? '隨機大招' : '隨機普通招式',
}));
const ordinaryPerUltimate = (actor) => [4, 3, 2][bossPhase(actor) - 1];
const copiedCharge = (actor) => 100 / ordinaryPerUltimate(actor);
const damagingKinds = new Set(
  effects
    .filter((effect) => !effect.variantOf && (effect.damageMultiplier ?? 1) > 0)
    .map((effect) => attackKind(effect.id)),
);
function copiedAttackAims(actor, aim, aspect, ability) {
  if (ability.slot === 'r' || !damagingKinds.has(attackKind(ability.id))) return [aim];
  const dx = (aim.x - actor.x) * aspect;
  const dy = aim.y - actor.y;
  const length = Math.hypot(dx, dy);
  const heading = length ? Math.atan2(dy, dx) : actor.facing === 'left' ? Math.PI : 0;
  const distance = Math.max(6 * Math.max(1, aspect), length);
  const offset = Math.PI * 0.29;
  function rotated(turn) {
    const x = (Math.cos(heading + turn) * distance) / aspect;
    const y = Math.sin(heading + turn) * distance;
    const room = Math.min(
      1,
      x ? ((x > 0 ? 100 : 0) - actor.x) / x : Infinity,
      y ? ((y > 0 ? 100 : 0) - actor.y) / y : Infinity,
    );
    return {
      point: {
        x: Math.max(0, Math.min(100, actor.x + x * room)),
        y: Math.max(0, Math.min(100, actor.y + y * room)),
      },
      room,
    };
  }
  const left = rotated(-offset),
    right = rotated(offset);
  return [length ? aim : rotated(0).point, left.room > right.room ? left.point : right.point];
}
const closeRange = new Set([
  'chains',
  'blade_aura',
  'flame_vortex',
  'frost_spikes',
  'grappling_hook',
  'shadow_lunge',
  'orbiting_tops',
  'quicksand_trap',
  'venom_thorn',
]);
const ranged = new Set([
  'barrage',
  'beam',
  'orbital',
  'arrow_volley',
  'chain_lightning',
  'railgun',
  'plasma_pulse',
  'micro_missiles',
  'photon_sniper',
  'returning_moon',
  'tidal_blades',
  'seeking_talismans',
  'magnetic_disc',
]);
const followThrough = new Set(['grappling_hook', 'chains', 'singularity', 'frost_spikes']);
const pools = Object.fromEntries(
  ['q', 'r'].map((slot) => {
    const families = new Map();
    for (const effect of effects.filter((entry) => fitsSlot(slot, entry.id))) {
      const family = attackFamily(effect.id);
      if (!families.has(family)) families.set(family, []);
      families.get(family).push(effect);
    }
    return [slot, [...families.values()]];
  }),
);

function drawCopiedAbility(actor, target, slot, time, random) {
  const distance = Math.hypot(target.x - actor.x, (target.y - actor.y) / 1.6);
  const followUp = actor.copyFollowUpUntil > time;
  const choices = pools[slot === 'r' ? 'r' : 'q']
    .map((variants) => ({
      variants,
      kind: attackKind(variants[0].id),
      family: attackFamily(variants[0].id),
    }))
    .filter(({ kind }) => time >= (actor.attackEffectReadyAt?.[kind] || 0));
  const alternate = choices.filter(({ family }) => family !== actor.lastCopiedFamily);
  const available = alternate.length ? alternate : choices;
  if (!available.length) return null;
  let total = 0;
  const weighted = available.map((entry) => {
    const { kind } = entry;
    const favored = distance < 19 ? closeRange.has(kind) : ranged.has(kind);
    total += (favored ? 2.8 : 1) * (followUp && entry.variants[0].damageMultiplier > 0 ? 1.5 : 1);
    return { ...entry, total };
  });
  const roll = random() * total;
  const selected = weighted.find((entry) => entry.total > roll) || weighted.at(-1);
  const effect =
    selected.variants[
      Math.min(selected.variants.length - 1, Math.floor(random() * selected.variants.length))
    ];
  return {
    id: effect.id,
    name: effect.label,
    slot,
    windup: slot === 'r' ? 1400 : 750,
    duration: slot === 'r' ? 2050 : 950,
    family: selected.family,
    copied: true,
  };
}

function copyUltimateRecovery(actor, ultimate) {
  return ultimate && bossPhase(actor) === 3
    ? (4200 * strength.cooldownMultiplier * 0.75) / phases[1].attackRate
    : null;
}

function noteCopiedHit(source, effect, time) {
  const actor = source.energyActor;
  if (actor?.bossId === copiedBossId && bossPhase(actor) >= 2 && followThrough.has(effect))
    actor.copyFollowUpUntil = time + 5500;
}

module.exports = {
  copiedBossId,
  copiedSlots,
  copiedCharge,
  copiedAttackAims,
  copyUltimateRecovery,
  drawCopiedAbility,
  noteCopiedHit,
};
