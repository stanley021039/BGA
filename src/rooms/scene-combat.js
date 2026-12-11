const bossAilments = require('./boss-ailments');
const bossPassives = require('./boss-passives');
const { rules: pickupRules } = require('./lobby-pickups');
const { profile } = require('./archetypes');
const { HttpError } = require('../http/errors');
const { attackKind } = require('./attack-kind');
const rules = require('../../public/shared/scene-rules.json');
const energy = require('./scene-energy');
const { mimicRecovery } = energy;
const shadowClones = require('./shadow-clones');
const bossSeals = require('./boss-seals');
const bossInteractions = require('./boss-interactions');
const { strength: bossStrength } = require('../../public/shared/boss-rules.json');
const { passageTarget } = require('../../frontend/src/engines/scene-path.js');
const {
  phaseStats,
  capBossDamage,
  advanceBossPhase,
  bossHealingCeiling,
} = require('./boss-phases');
const attackEffects = require('../../public/shared/attack-effects.json');
const areaEffects = new Set(
  attackEffects.filter((effect) => effect.area).map((effect) => effect.id),
);
const damageMultipliers = new Map(
  attackEffects.map((effect) => [effect.id, effect.damageMultiplier ?? 1]),
);

function authorSpeed(actor, time = actor.combatAt || 0) {
  return (
    (actor.authorBonus ? rules.authorBonus.speedMultiplier : 1) *
    (actor.bossSpeed || 1) *
    (actor.bossId ? phaseStats(actor).speed * bossStrength.speedMultiplier : 1) *
    bossInteractions.burstSpeed(actor, time) *
    bossPassives.speed(actor, time) *
    (time < (actor.bossBlessingUntil || 0) ? 1.08 : 1)
  );
}
// Radius as a percentage of the scene's longer edge, independent of aspect ratio.
function sceneDistance(from, to, aspectRatio) {
  return Math.hypot((to.x - from.x) * aspectRatio, to.y - from.y) / Math.max(1, aspectRatio);
}

// Decorative scene combat has no connection to board-game scores or player lives.
function createSceneCombat(random = Math.random, authorBonus = () => false, policy = {}) {
  const contributions = new WeakMap();
  const stats = (actor) => (actor.kda ||= { kills: 0, deaths: 0, assists: 0 });
  const healthFactor = (actor) =>
    (actor.bossHealthMultiplier || 1) *
    (actor.authorBonus ? rules.authorBonus.healthMultiplier : 1) *
    (actor.guanyinActive ? rules.guanyinBonus.multiplier : 1) *
    profile(actor).health;
  function reset(actor, time) {
    delete actor.bossPassive;
    delete actor.bossPhaseBursts;
    if (actor.bossId) {
      bossInteractions.resetBossInteractions(actor);
      actor.bossPhase = 1;
      actor.bossPhaseLockUntil = 0;
    }
    actor.bossBlessingUntil = 0;
    actor.bossIntent = null;
    actor.bossBlinkOrigin = null;
    actor.copyFollowUpUntil = 0;
    actor.lastCopiedFamily = undefined;
    actor.energy ||= 0;
    actor.energyWalkMs = 0;
    actor.lifeId = (actor.lifeId || 0) + 1;
    stats(actor);
    contributions.delete(actor);
    actor.guanyinUntil = 0;
    actor.guanyinActive = false;
    actor.archangelBreath = null;
    actor.mimicUntil = 0;
    actor.mimicAppearance = null;
    actor.shadowClones = [];
    actor.mineGroups = [];
    actor.mineSlowUntil = 0;
    actor.frenzy = null;
    actor.excaliburUntil = 0;
    actor.baseMaxHealth =
      (rules.health.min + Math.floor(random() * (rules.health.max - rules.health.min + 1))) *
      rules.unitScale;
    actor.maxHealth = actor.health = Math.round(actor.baseMaxHealth * healthFactor(actor));
    bossSeals.scatterSeals(actor, time, random, policy.sealPosition);
    actor.respawnAt = 0;
    actor.shieldUntil = 0;
    actor.shieldStartsAt = 0;
    actor.hexBarrier = null;
    actor.archangelBarrier = null;
    actor.shieldResidualUntil = 0;
    actor.guardEnergyReady = false;
    actor.guardEnergy = null;
    actor.bijuuSlowUntil =
      actor.strongSlowUntil =
      actor.orangeSlowUntil =
      actor.critBuffUntil =
      actor.energyDebuffUntil =
      actor.regenBuffUntil =
      actor.regenDebuffUntil =
        0;
    actor.slowUntil = 0;
    actor.bossSlowUntil = actor.bossSlowPercent = 0;
    actor.teleportBlockedUntil = 0;
    actor.hasteUntil = 0;
    actor.immobileUntil = actor.stasisUntil = 0;
    actor.heroFlightUntil = 0;
    actor.sealedUntil = 0;
    actor.summon = null;
    actor.blackoutUntil = 0;
    actor.kissedUntil = 0;
    actor.equation = null;
    actor.regenBlockedUntil = 0;
    actor.fragment = null;
    actor.hazardId = actor.hazardKind = null;
    actor.hazardTickAt = actor.emberTrailUntil = 0;
    actor.severed = false;
    actor.drillDot = null;
    actor.amaterasuDot = null;
    actor.ordinaryDot = null;
    actor.bearCompanion = null;
    actor.bossAilments = {};
    actor.bossControlProtectUntil = 0;
    actor.dotPulse = null;
    actor.knockback = null;
    actor.pickupSpeedAt =
      actor.pickupSpeedUntil =
      actor.pickupShieldUntil =
      actor.pickupAttackUntil =
        0;
    actor.lastPickup = null;
    actor.regenAt = time;
    actor.lastHitAt = time;
  }
  function advance(actor, time) {
    if (['fragment', 'clone', 'seal-part'].includes(actor.kind)) return;
    // Settle an expiring health modifier at its real boundary, even after a late poll.
    const scaleBoundary = actor.guanyinActive ? actor.guanyinUntil : Infinity;
    if (time > scaleBoundary) advance(actor, scaleBoundary);
    actor.combatAt = time;
    const entitled = !!authorBonus(actor.id, actor);
    if (actor.health === undefined) {
      actor.authorBonus = entitled;
      reset(actor, time);
    }
    bossSeals.advanceSeals(actor, time, policy.sealTravel);
    while (actor.health > 0) {
      const next = ['drillDot', 'ordinaryDot', 'amaterasuDot', 'archangelBreath']
        .filter((key) => actor[key])
        .sort((a, b) => actor[a].nextAt - actor[b].nextAt)[0];
      const dot = actor[next];
      if (!dot || dot.nextAt > time) break;
      const at = dot.nextAt;
      if (next === 'archangelBreath') {
        if (at >= actor.regenBlockedUntil)
          actor.health = Math.min(
            actor.maxHealth,
            actor.health +
              Math.round(
                actor.maxHealth *
                  rules.archangelBreath.healFractionPerTick *
                  bossAilments.healingFactor(actor, at) *
                  mimicRecovery(actor, at),
              ),
          );
        dot.nextAt += 1000;
        if (dot.nextAt > dot.until) dot.nextAt = Infinity;
        continue;
      }
      if (next === 'amaterasuDot') {
        const owner = dot.from.energyActor || dot.from;
        if (
          !owner.health ||
          owner.lifeId !== dot.from.energyLifeId ||
          (owner.combatEpoch || 0) !== dot.from.combatEpoch ||
          policy.sourcePresent?.(owner) === false ||
          !canContinueCast(dot.from, actor, at)
        ) {
          actor.amaterasuDot = null;
          continue;
        }
      }
      dot.nextAt += next === 'ordinaryDot' ? rules.ordinaryDot.intervalMs : 1000;
      if (--dot.remaining === 0) actor[next] = null;
      const result =
        next === 'amaterasuDot'
          ? hit(dot.from, actor, at, 'susanoo', dot.weight, 'ordinary-dot')
          : next === 'ordinaryDot'
            ? hit(dot.from, actor, at, dot.effect, rules.ordinaryDot.damageWeight, 'ordinary-dot')
            : hit(dot.from, actor, at, 'giga_drill', 0.1);
      actor.dotPulse = { id: `${actor.lifeId}:${at}`, at, ...result };
    }
    collect(actor);
    const bear = actor.bearCompanion;
    if (bear) {
      const owner = bear.source.energyActor || bear.source;
      if (
        !actor.health ||
        !owner.health ||
        owner.lifeId !== bear.source.energyLifeId ||
        policy.sourcePresent?.(owner) === false ||
        !canContinueCast(bear.source, actor, time)
      ) {
        actor.bearCompanion = null;
      } else {
        while (bear.nextAt <= time && bear.nextAt <= bear.until) {
          const amount = rollInteger(rules.rainbowBear.drainMin, rules.rainbowBear.drainMax);
          if (actor.bossId) bear.lastDrain = bossInteractions.drainBossCharge(actor, amount);
          else {
            const before = actor.energy || 0;
            actor.energy = Math.max(0, before - amount);
            bear.lastDrain = before - actor.energy;
          }
          bear.nextAt += rules.rainbowBear.drainIntervalMs;
        }
        if (time >= bear.until) actor.bearCompanion = null;
      }
    }
    bossInteractions.advanceCycle(actor, time, random);
    if (actor.bossId) actor.respawnAt = 0;
    else if (actor.respawnAt && time >= actor.respawnAt) {
      const oldX = actor.x;
      actor.authorBonus = entitled;
      reset(actor, time);
      actor.x = actor.targetX = (oldX + 20 + random() * 60) % 100;
      actor.y = actor.targetY = 15 + random() * 75;
      actor.teleportId = (actor.teleportId || 0) + 1;
    }
    if (actor.health > 0 && !bossSeals.isSealed(actor)) {
      // The first tick may occur exactly when the burn lock expires. Do not
      // bank healing ticks from the five seconds in which healing was blocked.
      const blockedUntil = actor.regenBlockedUntil || 0;
      const start = Math.max(
        actor.regenAt,
        actor.lastHitAt + rules.regeneration.delayMs,
        blockedUntil - 1000,
      );
      const ticks = time < blockedUntil ? 0 : Math.max(0, Math.floor((time - start) / 1000));
      if (ticks) {
        const modifiers = [
          [actor.guanyinUntil || 0, rules.guanyinBonus.multiplier],
          [actor.regenBuffUntil || 0, 1.1],
          [actor.mimicUntil || 0, rules.utilitySkills.nicoco_mimic.recoveryMultiplier],
        ];
        const boundaries = [
          ...new Set([
            1,
            ticks + 1,
            ...[actor.regenDebuffUntil || 0, actor.bossAilments?.healing?.until || 0].map((until) =>
              Math.max(1, Math.min(ticks + 1, Math.ceil((until - start) / 1000))),
            ),
            ...modifiers.map(([until]) =>
              Math.max(1, Math.min(ticks + 1, Math.ceil((until - start) / 1000))),
            ),
          ]),
        ].sort((a, b) => a - b);
        let healing = 0;
        for (let i = 1; i < boundaries.length; i++) {
          const tickAt = start + boundaries[i - 1] * 1000;
          const multiplier = modifiers.reduce(
            (m, [until, factor]) => m * (tickAt < until ? factor : 1),
            1,
          );
          healing +=
            (boundaries[i] - boundaries[i - 1]) *
            multiplier *
            bossAilments.healingFactor(actor, tickAt);
        }
        actor.health = Math.min(
          bossHealingCeiling(actor),
          actor.health +
            Math.round(
              healing *
                rules.regeneration.perSecond *
                rules.unitScale *
                (actor.authorBonus ? rules.authorBonus.regenerationMultiplier : 1),
            ),
        );
        actor.regenAt = start + ticks * 1000;
      }
    }
    // Live redemption changes scale the current health ratio, never refill a
    // wounded player or stack another multiplier on repeated polls/redemptions.
    syncScale(actor, time, entitled);
    if (time >= actor.archangelBreath?.until) actor.archangelBreath = null;
    if (time >= (actor.mimicUntil || 0)) actor.mimicAppearance = null;
    if (time >= actor.frenzy?.until) actor.frenzy = null;
    shadowClones.advanceShadowClones(actor, time, random, policy.cloneClip?.(actor));
  }
  function syncScale(actor, time, entitled = actor.authorBonus) {
    const active = actor.health > 0 && time < (actor.guanyinUntil || 0);
    if (actor.authorBonus !== entitled || actor.guanyinActive !== active) {
      const fraction = actor.health / actor.maxHealth;
      actor.authorBonus = entitled;
      actor.guanyinActive = active;
      actor.maxHealth = Math.round(actor.baseMaxHealth * healthFactor(actor));
      actor.health = Math.round(actor.maxHealth * fraction);
    }
  }
  function alive(actor) {
    if (actor.health === 0) throw new HttpError(409, 'SCENE_RESPAWNING', '正在重生，請稍候');
  }
  function barrier(actor, fraction, until) {
    const health = Math.round(actor.maxHealth * fraction);
    return { health, until };
  }
  function absorb(actor, damage, time) {
    for (const shield of [actor.hexBarrier, actor.archangelBarrier]) {
      if (!shield || shield.until <= time || !shield.health) continue;
      const absorbed = Math.min(damage, shield.health);
      shield.health -= absorbed;
      damage -= absorbed;
    }
    return damage;
  }
  function protect(actor, time, effect) {
    alive(actor);
    const kind = attackKind(effect);
    actor.shieldStartsAt = time + (kind === 'shield' ? rules.shield.barrierDurationMs : 0);
    if (kind === 'shield')
      actor.hexBarrier = barrier(actor, rules.shield.barrierFraction, actor.shieldStartsAt);
    actor.shieldUntil = actor.shieldStartsAt + rules.shield.durationMs;
    actor.guardEnergyReady = kind === 'shield' || kind === 'sphere';
    actor.shieldResidualUntil =
      actor.shieldUntil +
      (kind === 'shield' ? rules.shield.guardResidualDurationMs : rules.shield.residualDurationMs);
    return { damage: 0, critical: false };
  }
  function cast(actor, effect, time, appearance) {
    effect = attackKind(effect);
    if ((damageMultipliers.get(effect) || 0) > 0 || effect === 'hostile_takeover')
      actor.mimicAppearance = null;
    if (effect === 'nicoco_mimic') {
      actor.mimicUntil = time + rules.utilitySkills.nicoco_mimic.durationMs;
      actor.mimicAppearance = appearance || null;
    }
    if (effect === 'gate_of_heroes') {
      actor.heroFlightUntil = time + rules.heroLanding.delayMs;
      freeze(actor, time, rules.heroLanding.delayMs);
      protect(actor, time);
    }
    if (effect === 'reaper_seal')
      spendHealth(actor, time, Math.ceil(actor.health * rules.reaperSeal.currentHealthCost));
    if (effect === 'gate_of_babylon')
      spendHealth(actor, time, Math.ceil(actor.health * rules.babylon.currentHealthCost));

    if (effect === 'excalibur') actor.excaliburUntil = time + rules.excaliburGuard.durationMs;
    if (effect === 'archangel_breath') {
      actor.archangelBreath = {
        nextAt: time + 1000,
        until: time + rules.archangelBreath.seconds * 1000,
      };
      actor.archangelBarrier = barrier(
        actor,
        rules.archangelBreath.shieldFraction,
        actor.archangelBreath.until,
      );
    }
  }
  function spendHealth(actor, time, amount) {
    const cost = Math.min(actor.health - 1, amount);
    actor.health -= capBossDamage(actor, cost, time);
    if (actor.bossId) advanceBossPhase(actor, time, random);
    actor.lastHitAt = actor.regenAt = time;
  }
  function freeze(actor, time, duration = 1000) {
    if (actor.kind === 'seal-part' || bossSeals.isSealed(actor)) return 0;
    duration = bossInteractions.paralysisDuration(actor, time, duration);
    if (!duration) return 0;
    actor.immobileUntil = Math.max(actor.immobileUntil || 0, time + duration);
    actor.targetX = actor.x;
    actor.targetY = actor.y;
    return duration;
  }
  function trapEquation(actor, id, time = actor.combatAt || 0) {
    if (actor.kind === 'clone') return;
    if (actor.bossId) {
      actor.bossEquationUntil = time + bossInteractions.rules.weaknessMs;
      return;
    }
    const digit = () => 2 + Math.floor(random() * 7);
    const a = digit(),
      b = digit(),
      c = digit(),
      d = digit(),
      e = digit();
    const flat = random() < 0.5;
    const prompt = flat
      ? `${a} + ${b} × ${c} − ${d * e} ÷ ${e}`
      : `${a} × (${b + c} − ${c}) + ${d * e} ÷ ${e}`;
    const answer = flat ? a + b * c - d : a * b + d;
    const offsets = [-9, -6, -3, -1, 1, 4, 7, 10];
    const options = [answer];
    while (options.length < 5) {
      const [offset] = offsets.splice(Math.floor(random() * offsets.length), 1);
      options.push(answer + offset);
    }
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    actor.equation = { id, prompt, answer, options, rejectedOptions: [] };
    actor.targetX = actor.x;
    actor.targetY = actor.y;
    actor.knockback = null;
  }
  function solveEquation(actor, id, answer, time) {
    alive(actor);
    if (typeof id !== 'string' || !id || id.length > 80 || !Number.isSafeInteger(answer))
      throw new HttpError(400, 'INVALID_EQUATION_ANSWER', '請輸入整數答案');
    if (!actor.equation || actor.equation.id !== id)
      throw new HttpError(409, 'SCENE_EQUATION_EXPIRED', '這道題已經解除');
    if (!actor.equation.options.includes(answer))
      throw new HttpError(400, 'INVALID_EQUATION_ANSWER', '請選擇題目提供的答案');
    if (actor.equation.answer !== answer) {
      if (!actor.equation.rejectedOptions.includes(answer)) {
        actor.equation.rejectedOptions.push(answer);
        const damage = Math.min(
          actor.health - 1,
          Math.ceil(actor.maxHealth * rules.zeroEquation.wrongAnswerHpFraction),
        );
        if (damage > 0) {
          actor.health -= damage;
          actor.lastHitAt = actor.regenAt = time;
          actor.dotPulse = {
            id: 'equation:' + id + ':' + answer,
            at: time,
            damage,
            critical: false,
          };
        }
      }
      throw new HttpError(409, 'SCENE_EQUATION_WRONG', '答錯會扣 5% 最大 HP，請再試一次');
    }
    actor.equation = null;
  }
  function canMove(actor, time) {
    alive(actor);
    if (actor.equation) throw new HttpError(409, 'SCENE_EQUATION_LOCKED', '答對方程式後才能移動');
    if (time < (actor.immobileUntil || 0))
      throw new HttpError(409, 'SCENE_IMMOBILIZED', '暫時無法移動');
  }
  function canCast(actor, time, forced = false) {
    alive(actor);
    if (!forced && time < (actor.frenzy?.until || 0))
      throw new HttpError(409, 'SCENE_FRENZY', '狂亂中，由角色暫時自動攻擊');
    if (time < (actor.stasisUntil || 0))
      throw new HttpError(409, 'SCENE_TIME_STOPPED', '時間暫停中');
    if (time < (actor.heroFlightUntil || 0))
      throw new HttpError(409, 'SCENE_FLYING', '降臨途中暫時無法施法');
    if (time < (actor.sealedUntil || 0))
      throw new HttpError(409, 'SCENE_SEALED', '封印中暫時無法攻擊或瞬移');
  }
  function canTeleport(actor, time) {
    canMove(actor, time);
    canCast(actor, time);
    if (time < (actor.teleportBlockedUntil || 0))
      throw new HttpError(409, 'SCENE_TELEPORT_BLOCKED', '光柱封鎖中，暫時無法瞬移');
  }
  function touchesFragment(actor, from, part) {
    let closest = actor;
    if (from) {
      const dx = (actor.x - from.x) * part.aspect,
        dy = actor.y - from.y;
      const length = dx * dx + dy * dy;
      const t = length
        ? Math.max(
            0,
            Math.min(1, ((part.x - from.x) * part.aspect * dx + (part.y - from.y) * dy) / length),
          )
        : 1;
      closest = { x: from.x + (actor.x - from.x) * t, y: from.y + (actor.y - from.y) * t };
    }
    return sceneDistance(closest, part, part.aspect) <= 3;
  }
  function collect(actor, from, actors = [], time = actor.combatAt, fromAt = time) {
    if (!actor.health) return;
    if (actor.fragment && touchesFragment(actor, from, actor.fragment)) {
      actor.fragment = null;
      actor.severed = false;
    }
    for (const owner of actors) {
      const part = owner.fragment;
      if (
        owner === actor ||
        !owner.health ||
        !part?.health ||
        time < part.stealableAt ||
        (actor.combatEpoch || 0) !== (owner.combatEpoch || 0)
      )
        continue;
      let eligibleFrom = from;
      if (from && fromAt < part.stealableAt && time > fromAt) {
        const progress = (part.stealableAt - fromAt) / (time - fromAt);
        eligibleFrom = {
          x: from.x + (actor.x - from.x) * progress,
          y: from.y + (actor.y - from.y) * progress,
        };
      }
      if (!touchesFragment(actor, eligibleFrom, part)) continue;
      owner.fragment = null;
      energy.gain(actor, rules.fragment.stealEnergy, undefined, false);
    }
  }
  function applyEffect(
    from,
    actor,
    time,
    effect,
    origin,
    aspect = 1,
    phase = '',
    firstContact = false,
  ) {
    effect = attackKind(effect);
    if (!actor.health || actor.kind === 'fragment' || actor.kind === 'clone') return;
    const owner = from.energyActor || from;
    const valid = owner.health > 0 && (!from.energyActor || owner.lifeId === from.energyLifeId);
    const controllable = !bossInteractions.immune(actor, time);
    if (effect === 'hostile_takeover' && !actor.bossId && controllable && valid)
      actor.frenzy = {
        fromId: owner.id,
        until: time + rules.utilitySkills.hostile_takeover.durationMs,
        nextAt: time + 140,
      };
    if (effect === 'green_fur_mines' && controllable)
      actor.mineSlowUntil = Math.max(
        actor.mineSlowUntil || 0,
        time + rules.utilitySkills.green_fur_mines.slowMs,
      );
    if (effect === 'chain_lightning' && random() < 0.1) freeze(actor, time, 1000);
    if (
      ['tidal_blades', 'magnetic_disc'].includes(effect) &&
      controllable &&
      random() < (effect === 'tidal_blades' ? 0.15 : 0.1)
    )
      actor.slowUntil = Math.max(actor.slowUntil || 0, time + 1500);
    if (firstContact) {
      if (effect === 'chains' && controllable) {
        if (random() < 0.2)
          actor.strongSlowUntil = Math.max(actor.strongSlowUntil || 0, time + 1500);
        if (random() < 0.3) actor.slowUntil = Math.max(actor.slowUntil || 0, time + 1500);
      }
      if (effect === 'arrow_volley' && valid) owner.critBuffUntil = time + 2000;
      if (effect === 'bell_shockwave' && valid) {
        owner.hasteUntil = time + 800;
        owner.regenBuffUntil = time + 2000;
      }
      if (effect === 'seeking_talismans') actor.energyDebuffUntil = time + 2000;
      if (effect === 'sakura_swarm') actor.regenDebuffUntil = time + 2000;
    }
    if (effect === 'reaper_seal') {
      if (actor.bossId) bossInteractions.sealBoss(actor, time, rules.reaperSeal.durationMs);
      else actor.sealedUntil = Math.max(actor.sealedUntil || 0, time + rules.reaperSeal.durationMs);
    }
    if (effect === 'gate_of_heroes' && controllable) {
      const duration = freeze(actor, time, rules.heroLanding.knockupMs);
      if (duration)
        actor.knockback = {
          id: `${actor.lifeId}:${time}`,
          fromX: actor.x,
          fromY: actor.y,
          at: time,
          durationMs: duration,
          vertical: true,
        };
    }
    if (effect === 'bijuu_beam') {
      const config = effect === 'chains' ? rules.chains : rules.bijuuImmobilize;
      if (random() < (config.immobilizeChance ?? config.chance))
        freeze(actor, time, config.immobilizeMs ?? config.durationMs);
      if (controllable && random() < config.slowChance)
        actor.bijuuSlowUntil = Math.max(
          actor.bijuuSlowUntil || 0,
          Math.max(time, actor.immobileUntil || 0) + rules.frost.durationMs,
        );
    }
    if (
      firstContact &&
      controllable &&
      effect === 'orbital' &&
      random() < rules.orbitalTeleportBlock.chance
    )
      actor.teleportBlockedUntil = Math.max(
        actor.teleportBlockedUntil || 0,
        time + rules.orbitalTeleportBlock.durationMs,
      );
    if (firstContact && effect === 'flame_vortex' && random() < rules.ordinaryDot.chance)
      actor.ordinaryDot = {
        from,
        effect,
        nextAt: time + rules.ordinaryDot.intervalMs,
        remaining: rules.ordinaryDot.ticks,
      };
    if (effect === 'solar_phoenix' && phase.startsWith('burn'))
      actor.regenBlockedUntil = Math.max(
        actor.regenBlockedUntil || 0,
        time + rules.phoenixHealingBlockMs,
      );
    if (effect === 'giant_orange_cat') {
      freeze(actor, time, rules.orangeCat.immobilizeMs);
      if (controllable)
        actor.slowUntil = Math.max(
          actor.slowUntil || 0,
          Math.max(time, actor.immobileUntil || 0) + rules.orangeCat.slowMs,
        );
    }
    if (effect === 'giant_orange_cat' && controllable)
      actor.orangeSlowUntil = Math.max(time, actor.immobileUntil || 0) + rules.orangeCat.slowMs;
    if (effect === 'dimension_cleave' && actor.bossId) {
      actor.bossArmorUntil = time + bossInteractions.rules.weaknessMs;
    }
    if (effect === 'dimension_cleave' && !actor.bossId && !actor.severed) {
      const angle = random() * Math.PI * 2;
      let point = {
        x: Math.max(
          8,
          Math.min(92, actor.x + ((Math.cos(angle) * 9) / aspect) * Math.max(1, aspect)),
        ),
        y: Math.max(16, Math.min(94, actor.y + Math.sin(angle) * 9 * Math.max(1, aspect))),
      };
      if (sceneDistance(actor, point, aspect) < 4)
        point = {
          x: actor.x < 50 ? Math.min(92, actor.x + 10) : Math.max(8, actor.x - 10),
          y: Math.max(16, Math.min(94, actor.y)),
        };
      point = passageTarget(actor, point, actor.passage);
      actor.severed = true;
      actor.fragment = {
        id: `${actor.id}:lower:${actor.lifeId}:${time}`,
        kind: 'fragment',
        owner: actor,
        ownerId: actor.id,
        lifeId: actor.lifeId,
        name: (actor.name || actor.id) + '的下半身',
        ...point,
        maxHealth: Math.round(actor.maxHealth / 2),
        health: Math.round(actor.maxHealth / 2),
        aspect,
        stealableAt: time + rules.fragment.ownerOnlyMs,
      };
    }
    if (controllable && effect === 'singularity' && phase === 'finish') {
      const distance = sceneDistance(actor, origin, aspect);
      if (distance > 0) {
        const fraction = Math.min(1, rules.singularityPull / distance);
        const point = passageTarget(
          actor,
          {
            x: actor.x + (origin.x - actor.x) * fraction,
            y: actor.y + (origin.y - actor.y) * fraction,
          },
          actor.passage,
        );
        // A short pull should never send the target through the central panel.
        if (sceneDistance(actor, point, aspect) <= rules.singularityPull + 1e-8) {
          const stationary = actor.x === actor.targetX && actor.y === actor.targetY;
          actor.x = point.x;
          actor.y = point.y;
          if (stationary) {
            actor.targetX = actor.x;
            actor.targetY = actor.y;
          }
          actor.moveId = (actor.moveId || 0) + 1;
        }
      }
    }
    if (effect === 'giga_drill') {
      if (controllable && (!actor.bossId || time >= (actor.bossParalysisProtectUntil || 0))) {
        const dx = (actor.x - origin.x) * aspect,
          dy = actor.y - origin.y;
        const distance = Math.hypot(dx, dy) || 1;
        const fromX = actor.x,
          fromY = actor.y;
        actor.x = Math.max(
          1,
          Math.min(99, actor.x + ((dx / distance) * 12 * Math.max(1, aspect)) / aspect),
        );
        actor.y = Math.max(1, Math.min(99, actor.y + (dy / distance) * 12 * Math.max(1, aspect)));
        Object.assign(actor, passageTarget({ x: fromX, y: fromY }, actor, actor.passage));
        freeze(actor, time, 450);
        actor.moveId = (actor.moveId || 0) + 1;
        actor.knockback = { id: `${actor.lifeId}:${time}`, fromX, fromY, at: time };
      }
      actor.drillDot = { from, nextAt: time + 1000, remaining: 3 };
    }
  }
  function rollChance(chance) {
    return random() < chance;
  }
  function rollInteger(min, max) {
    return min + Math.min(max - min, Math.floor(random() * (max - min + 1)));
  }
  function attachBear(from, actor, time, index) {
    if (!actor.health || random() >= rules.rainbowBear.lingerChance) return false;
    actor.bearCompanion = {
      source: from,
      index,
      until: time + rules.rainbowBear.durationMs,
      nextAt: time + rules.rainbowBear.drainIntervalMs,
      lastDrain: 0,
    };
    return true;
  }
  function targets(actors) {
    return [...actors].flatMap((actor) =>
      bossSeals.isSealed(actor)
        ? bossSeals.partsFor(actor).filter(bossSeals.activePart)
        : actor.health > 0
          ? [actor, ...(actor.fragment ? [actor.fragment] : []), ...(actor.shadowClones || [])]
          : [actor],
    );
  }
  function spawnClones(actor, time) {
    const base =
      actor.baseMaxHealth *
      (actor.authorBonus ? rules.authorBonus.healthMultiplier : 1) *
      profile(actor).health;
    shadowClones.spawnShadowClones(
      actor,
      time,
      random,
      base,
      policy.cloneClip?.(actor),
      policy.cloneAppearance?.(actor),
    );
  }
  function rollBabylonDamage(actor) {
    const reference =
      rules.babylon.authorComboMin +
      Math.floor(random() * (rules.babylon.authorComboMax - rules.babylon.authorComboMin + 1));
    return Math.round(reference / (actor.authorBonus ? 1 : rules.authorBonus.damageMultiplier));
  }
  function canHit(from, to, time, effect) {
    if (from.frenzyBy && (to.ownerId || to.id) === from.frenzyBy) return false;
    if (bossSeals.isSealed(to) || (to.kind === 'seal-part' && !bossSeals.activePart(to)))
      return false;
    return policy.canHit?.(from, to, time, attackKind(effect)) ?? true;
  }
  function canContinueCast(source, actor, time) {
    return policy.canContinueCast?.(source, actor, time) ?? true;
  }
  function hit(from, to, time, effect, weight = 1, phase = '') {
    const susanooStyle = from.susanooStyle || (attackKind(effect) === 'susanoo' ? effect : '');
    effect = attackKind(effect);
    if (!canHit(from, to, time, effect)) {
      const coverImpact = policy.coverImpact?.(from, to, time, effect);
      return { damage: 0, critical: false, blocked: true, ...(coverImpact && { coverImpact }) };
    }
    alive(from);
    // A downed actor cannot award another kill, even through a repeated event.
    if (to.health === 0 || from === to) return { damage: 0, critical: false };
    if (to.kind === 'fragment' && (to.ownerId === from.id || to.owner.fragment !== to))
      return { damage: 0, critical: false };
    const minimum = rules.damage.min * rules.unitScale;
    const babylon = effect === 'gate_of_babylon';
    const base = babylon
      ? (from.comboDamage ?? rollBabylonDamage(from))
      : minimum +
        Math.floor(random() * ((rules.damage.max - rules.damage.min) * rules.unitScale + 1));
    const caster = from.energyActor || from;
    const validCaster =
      caster.health > 0 && (!from.energyActor || caster.lifeId === from.energyLifeId);
    if (effect === 'guanyin_barrage' && validCaster && !from.guanyinTriggered) {
      from.guanyinTriggered = true;
      caster.guanyinUntil = from.guanyinUntil = time + rules.guanyinBonus.durationMs;
      syncScale(caster, time);
    }
    const critical =
      effect !== 'shaohua_devour' &&
      phase !== 'ordinary-dot' &&
      random() <
        (effect === 'barrage'
          ? 0.3
          : effect === 'photon_sniper'
            ? 0.4
            : rules.damage.criticalChance) +
          (validCaster && !energy.fitsSlot('r', effect) && time < (caster.critBuffUntil || 0)
            ? 0.05
            : 0);
    // A whole-cast budget preserves the requested author range. Integer partitions
    // sum exactly; Ea takes two thirds, the four weapon salvos share one third.
    const weapons = Math.round(base / 3);
    const salvo = /^volley[1-4]$/.test(phase) ? Number(phase.slice(-1)) : 0;
    const portion =
      phase === 'ea'
        ? base - weapons
        : salvo
          ? Math.round((weapons * salvo) / 4) - Math.round((weapons * (salvo - 1)) / 4)
          : (base * weight) / 3;
    const incoming = Math.round(
      (caster.bossId ? phaseStats(caster).damage * bossStrength.damageMultiplier : 1) *
        (babylon
          ? portion *
            (critical ? rules.damage.criticalMultiplier : 1) *
            (time < (from.guanyinUntil || 0) ? rules.guanyinBonus.multiplier : 1) *
            (validCaster && time < (caster.bossBlessingUntil || 0) ? 1.1 : 1)
          : base *
            weight *
            (damageMultipliers.get(effect === 'susanoo' ? susanooStyle : effect) ??
              damageMultipliers.get(effect) ??
              1) *
            (effect === 'explosion' ? 1.5 : 1) *
            (areaEffects.has(effect) ? rules.areaDamageMultiplier : 1) *
            (critical ? rules.damage.criticalMultiplier : 1) *
            (from.authorBonus ? rules.authorBonus.damageMultiplier : 1) *
            (validCaster && time < (caster.bossBlessingUntil || 0) ? 1.1 : 1) *
            (time < (from.guanyinUntil || 0) ? rules.guanyinBonus.multiplier : 1)),
    );
    let blockedPercent = 0;
    if (
      time >= (to.shieldStartsAt || 0) &&
      time < (to.shieldResidualUntil || to.shieldUntil || 0)
    ) {
      const min = to.authorBonus ? rules.shield.authorMinimumPercent : rules.shield.minimumPercent;
      const max = to.authorBonus ? rules.shield.authorMaximumPercent : rules.shield.maximumPercent;
      blockedPercent = min + Math.floor(random() * (max - min + 1));
      if (time >= to.shieldUntil) blockedPercent *= rules.shield.residualMultiplier;
    }
    const pierce =
      effect === 'susanoo' && susanooStyle === 'susanoo_cyan' && phase === 'sweep3'
        ? rules.susanoo.styles.susanoo_cyan.shieldPierce
        : 0;
    blockedPercent *= 1 - pierce;
    const susanooGuard =
      to.summon?.effect === 'susanoo_orange' && to.summon.until > time
        ? 1 - rules.susanoo.styles.susanoo_orange.guardReduction
        : 1;
    const cover = policy.damageThroughCover?.(from, to, effect) ?? 1;
    const owner = from.energyActor;
    const outgoing =
      (!owner || owner.lifeId === from.energyLifeId) && time < ((owner ?? from).kissedUntil || 0)
        ? rules.rainbowBear.outgoingMultiplier
        : 1;
    const rawDamage =
      effect === 'shaohua_devour'
        ? Math.min(
            to.health - 1,
            Math.round(
              Math.max(
                0,
                to.health * (to.bossId ? bossInteractions.rules.devourCurrentHealthFraction : 0.9),
              ) *
                cover *
                susanooGuard,
            ),
          )
        : Math.round(
            incoming *
              (1 + bossInteractions.vulnerability(to, time)) *
              (1 + (from.bossId ? bossAilments.percent(to, 'armor', time) / 100 : 0)) *
              cover *
              (profile(from).damage +
                (from.pickupAttackBonus ??
                  (time < (from.pickupAttackUntil || 0) ? pickupRules.attackBonus : 0))) *
              profile(to).defense *
              outgoing *
              (1 - blockedPercent / 100) *
              susanooGuard *
              (time < (to.pickupShieldUntil || 0) ? 1 - 0.3 * (1 - pierce) : 1) *
              (time < (to.excaliburUntil || 0)
                ? 1 - (rules.excaliburGuard.reductionPercent / 100) * (1 - pierce)
                : 1),
          );
    const passiveIncoming = bossPassives.incoming(to, time);
    const passiveOutgoing = bossPassives.outgoing(caster, time, effect);
    const mitigated = Math.round(rawDamage * passiveIncoming * passiveOutgoing);
    const adjusted = absorb(to, mitigated, time);
    const damage = capBossDamage(
      to,
      effect === 'zero_equation'
        ? Math.min(adjusted, Math.max(0, to.health - 1))
        : effect === 'shaohua_devour'
          ? Math.min(
              Math.round(adjusted * outgoing),
              to.bossId || to.kind === 'seal-part' ? Math.floor(to.health * 0.5) : Infinity,
            )
          : adjusted,
      time,
      from.bossBarBudget,
    );
    const weakened =
      damage > 0 &&
      (passiveIncoming < 1 ||
        cover < 1 ||
        susanooGuard < 1 ||
        (effect !== 'shaohua_devour' &&
          (mitigated > adjusted ||
            blockedPercent > 0 ||
            profile(to).defense < 1 ||
            time < (to.pickupShieldUntil || 0) ||
            time < (to.excaliburUntil || 0))));
    if (to.kind === 'clone') {
      const applied = Math.min(to.health, damage);
      to.health -= applied;
      return { damage: applied, critical, ...(weakened && { weakened }) };
    }
    if (to.kind === 'seal-part') {
      const owner = to.owner;
      const budgeted = capBossDamage(owner, damage, time, from.bossBarBudget);
      const applied = bossSeals.strikePart(to, budgeted);
      if (applied > 0) {
        energy.hit(from, to, effect, applied, phase);
        owner.lastHitAt = owner.regenAt = time;
        advanceBossPhase(owner, time, random);
      }
      return { damage: applied, critical, ...(weakened && { weakened }) };
    }
    if (to.kind === 'fragment') {
      to.health = Math.max(0, to.health - damage);
      if (!to.health && to.owner.fragment === to && to.owner.health > 0) {
        to.owner.health -= capBossDamage(
          to.owner,
          Math.floor(to.owner.health / 2),
          time,
          from.bossBarBudget,
        );
        advanceBossPhase(to.owner, time, random);
        to.owner.lastHitAt = to.owner.regenAt = time;
        to.owner.fragment = null;
      }
      return { damage, critical, ...(weakened && { weakened }) };
    }
    let helpers = contributions.get(to);
    if (!helpers) contributions.set(to, (helpers = new Map()));
    for (const [id, entry] of helpers) if (time - entry.at > 10000) helpers.delete(id);
    if (damage > 0 && from.id && from.id !== to.id) {
      helpers.set(from.id, { actor: from, at: time });
    }
    if (phase !== 'ordinary-dot' && !(effect === 'starburst_stream' && phase !== 'slash1'))
      energy.hit(from, to, effect, damage, phase);
    if (damage > 0 && phase !== 'ordinary-dot' && validCaster) {
      if (['funnel', 'plasma_pulse', 'railgun'].includes(effect))
        if (to.bossId) bossInteractions.drainBossCharge(to, effect === 'railgun' ? 10 : 5);
        else to.energy = Math.max(0, (to.energy || 0) - (effect === 'railgun' ? 10 : 5));
      if (effect === 'refracting_prism') {
        const count = from.healCount || 0;
        if (count < 3) {
          caster.health = Math.min(
            caster.maxHealth,
            caster.health +
              Math.round(
                caster.maxHealth *
                  0.01 *
                  bossAilments.healingFactor(caster, time) *
                  mimicRecovery(caster, time),
              ),
          );
          from.healCount = count + 1;
        }
      }
      if (effect === 'shadow_lunge' && !from.directHealed) {
        from.directHealed = true;
        caster.health = Math.min(
          caster.maxHealth,
          caster.health +
            Math.round(
              caster.maxHealth *
                0.02 *
                bossAilments.healingFactor(caster, time) *
                mimicRecovery(caster, time),
            ),
        );
      }
    }
    if (
      to.guardEnergyReady &&
      time < to.shieldUntil &&
      blockedPercent > 0 &&
      damage > 0 &&
      damage < incoming &&
      effect !== 'shaohua_devour'
    ) {
      to.guardEnergyReady = false;
      const before = to.energy || 0;
      energy.gain(to, rules.shield.guardEnergy);
      to.guardEnergy = { at: time, amount: Math.round((to.energy - before) * 10) / 10 };
    }
    policy.onDamage?.(from, to, time, Math.min(to.health, damage));
    bossPassives.hit(from, to, time, Math.min(to.health, damage));
    to.health = Math.max(0, to.health - damage);
    advanceBossPhase(to, time, random);
    if (
      to.health > 0 &&
      damage > 0 &&
      validCaster &&
      effect === 'susanoo' &&
      phase !== 'ordinary-dot'
    ) {
      const style = rules.susanoo.styles[susanooStyle] || {};
      if (style.burnTicks) {
        from.susanooBurned ||= new WeakSet();
        if (!from.susanooBurned.has(to)) {
          from.susanooBurned.add(to);
          to.amaterasuDot = {
            from,
            nextAt: time + 1000,
            remaining: style.burnTicks,
            weight: style.burnWeight,
          };
        }
      }
      if (!bossInteractions.immune(to, time)) {
        if (style.slowMs) to.slowUntil = Math.max(to.slowUntil || 0, time + style.slowMs);
        if (phase === 'sweep3' && style.sealMs) {
          if (to.bossId) bossInteractions.sealBoss(to, time, style.sealMs);
          else to.sealedUntil = Math.max(to.sealedUntil || 0, time + style.sealMs);
        }
        if (phase === 'sweep3' && style.knockback) {
          const aspect = from.aspectRatio || 1.6,
            origin = from.energyActor || from;
          const dx = (to.x - origin.x) * aspect || 0.001,
            dy = to.y - origin.y;
          const length = Math.hypot(dx, dy);
          const before = { x: to.x, y: to.y };
          const point = passageTarget(
            to,
            {
              x: Math.max(
                1,
                Math.min(
                  99,
                  to.x + ((dx / length) * style.knockback * Math.max(1, aspect)) / aspect,
                ),
              ),
              y: Math.max(
                1,
                Math.min(99, to.y + (dy / length) * style.knockback * Math.max(1, aspect)),
              ),
            },
            to.passage,
          );
          to.x = to.targetX = point.x;
          to.y = to.targetY = point.y;
          to.moveId = (to.moveId || 0) + 1;
          freeze(to, time, 200);
          to.knockback = { id: `${to.lifeId}:${time}`, fromX: before.x, fromY: before.y, at: time };
        }
      }
    }
    to.lastHitAt = to.regenAt = time;
    if (!to.health) {
      if (!policy.isObjective?.(to)) {
        stats(to).deaths++;
        if (from.id && from.id !== to.id) stats(from).kills++;
        for (const [id, entry] of helpers)
          if (id !== from.id && id !== to.id) stats(entry.actor).assists++;
      }
      contributions.delete(to);
      clearDeath(to, time);
      policy.onKill?.(from, to, time);
    }
    policy.onHit?.(from, to, time, damage);
    return { damage, critical, ...(weakened && { weakened }) };
  }
  function clearDeath(actor, time) {
    actor.amaterasuDot = null;
    actor.bearCompanion = null;
    actor.bossAilments = {};
    actor.bossControlProtectUntil = 0;
    if (actor.bossId) bossInteractions.resetBossInteractions(actor);
    actor.bossPhaseLockUntil = 0;
    actor.bossBlessingUntil = 0;
    actor.bijuuSlowUntil =
      actor.strongSlowUntil =
      actor.orangeSlowUntil =
      actor.critBuffUntil =
      actor.energyDebuffUntil =
      actor.regenBuffUntil =
      actor.regenDebuffUntil =
      actor.stasisUntil =
      actor.immobileUntil =
        0;
    actor.summon = null;
    actor.kissedUntil = 0;
    actor.equation = null;
    actor.blackoutUntil = 0;
    actor.shieldUntil = 0;
    actor.shieldStartsAt = 0;
    actor.hexBarrier = null;
    actor.archangelBarrier = null;
    actor.shieldResidualUntil = 0;
    actor.guardEnergyReady = false;
    actor.guardEnergy = null;
    actor.slowUntil = 0;
    actor.bossSlowUntil = actor.bossSlowPercent = 0;
    actor.teleportBlockedUntil = 0;
    actor.hasteUntil = 0;
    actor.heroFlightUntil = 0;
    actor.sealedUntil = 0;
    actor.ordinaryDot = null;
    actor.guanyinUntil = 0;
    actor.archangelBreath = null;
    actor.mimicUntil = 0;
    actor.mimicAppearance = null;
    actor.shadowClones = [];
    actor.mineGroups = [];
    actor.mineSlowUntil = 0;
    actor.frenzy = null;
    syncScale(actor, time);
    actor.excaliburUntil = 0;
    actor.regenBlockedUntil = 0;
    actor.fragment = null;
    actor.drillDot = null;
    actor.pickupSpeedAt =
      actor.pickupSpeedUntil =
      actor.pickupShieldUntil =
      actor.pickupAttackUntil =
        0;
    actor.lastPickup = null;
    actor.respawnAt = actor.bossId ? 0 : time + rules.respawnMs;
    actor.targetX = actor.x;
    actor.targetY = actor.y;
    actor.wallRoute = [];
  }
  function environmentDamage(actor, time, fraction) {
    if (!actor.health || bossSeals.isSealed(actor)) return;
    const reduction = time < (actor.pickupShieldUntil || 0) ? 0.7 : 1;
    const damage = capBossDamage(
      actor,
      Math.min(
        actor.health,
        Math.max(1, Math.round(actor.maxHealth * fraction * reduction * profile(actor).defense)),
      ),
      time,
    );
    policy.onEnvironmentDamage?.(actor, time, damage);
    actor.health -= damage;
    advanceBossPhase(actor, time, random);
    actor.dotPulse = { id: `terrain:${actor.lifeId}:${time}`, at: time, damage, critical: false };
    actor.lastHitAt = actor.regenAt = time;
    if (!actor.health) {
      stats(actor).deaths++;
      contributions.delete(actor);
      clearDeath(actor, time);
    }
  }
  function view(actor, includeStatus = false, ownedByViewer = includeStatus) {
    const time = actor.combatAt || 0;
    const living = actor.health > 0;
    const guanyin = living && time < (actor.guanyinUntil || 0);
    const guardFullUntil = Math.max(
      time >= (actor.shieldStartsAt || 0) ? actor.shieldUntil || 0 : 0,
      actor.excaliburUntil || 0,
    );
    const guardUntil = Math.max(guardFullUntil, actor.shieldResidualUntil || 0);
    const identityHint =
      ownedByViewer && living
        ? actor.kind === 'clone'
          ? 'clone'
          : actor.mimicAppearance
            ? 'disguise'
            : actor.shadowClones?.length
              ? 'original'
              : null
        : null;
    return {
      ...(identityHint ? { identityHint } : {}),
      ...(includeStatus
        ? {
            combatStatus: {
              authorBonus: !!actor.authorBonus,
              guardEnergy:
                living &&
                actor.guardEnergy &&
                time < actor.guardEnergy.at + rules.shield.guardNoticeMs
                  ? actor.guardEnergy.amount
                  : 0,
              guanyin,
              paralysisMs: living ? Math.max(0, (actor.immobileUntil || 0) - time) : 0,
              excalibur: living && time < (actor.excaliburUntil || 0),
              shield:
                !living ||
                time < (actor.shieldStartsAt || 0) ||
                time >= (actor.shieldResidualUntil || 0)
                  ? 'none'
                  : time < actor.shieldUntil
                    ? 'full'
                    : 'residual',
              regenerating:
                living &&
                actor.health < actor.maxHealth &&
                time >= (actor.regenBlockedUntil || 0) &&
                time >= actor.lastHitAt + rules.regeneration.delayMs,
              regenWaitMs: living
                ? Math.max(
                    0,
                    actor.lastHitAt + rules.regeneration.delayMs - time,
                    (actor.regenBlockedUntil || 0) - time,
                  )
                : 0,
              regenBlockedMs: living ? Math.max(0, (actor.regenBlockedUntil || 0) - time) : 0,
              sealedMs: living ? Math.max(0, (actor.sealedUntil || 0) - time) : 0,
              amaterasuMs:
                living && actor.amaterasuDot
                  ? Math.max(
                      0,
                      actor.amaterasuDot.nextAt + (actor.amaterasuDot.remaining - 1) * 1000 - time,
                    )
                  : 0,
              teleportBlockedMs: living ? Math.max(0, (actor.teleportBlockedUntil || 0) - time) : 0,
              ordinaryDotMs:
                living && actor.ordinaryDot
                  ? Math.max(
                      0,
                      actor.ordinaryDot.nextAt +
                        (actor.ordinaryDot.remaining - 1) * rules.ordinaryDot.intervalMs -
                        time,
                    )
                  : 0,
              regenPerSecond: Math.round(
                rules.regeneration.perSecond *
                  rules.unitScale *
                  (actor.authorBonus ? rules.authorBonus.regenerationMultiplier : 1) *
                  (guanyin ? rules.guanyinBonus.multiplier : 1) *
                  (time < (actor.regenBuffUntil || 0) ? 1.1 : 1) *
                  mimicRecovery(actor, time) *
                  bossAilments.healingFactor(actor, time),
              ),
            },
          }
        : {}),
      ...(bossAilments.view(actor, time).length
        ? { bossAilments: bossAilments.view(actor, time) }
        : {}),
      energy: actor.energy || 0,
      teleportCost: teleportCost(actor, time),
      bossBlessingMs: living ? Math.max(0, (actor.bossBlessingUntil || 0) - time) : 0,
      energyMaximum: energy.maximum(actor),
      ultimateCost: energy.ultimateCost(actor),
      shieldHealth: living
        ? [actor.hexBarrier, actor.archangelBarrier].reduce(
            (total, shield) => total + (shield && shield.until > time ? shield.health : 0),
            0,
          )
        : 0,
      health: actor.health,
      maxHealth: actor.maxHealth,
      respawnAt: actor.respawnAt,
      ...(actor.bossId && !living ? { bossTombstoneUntil: actor.lastHitAt + 3000 } : {}),
      kda: { ...stats(actor) },
      immobileUntil: actor.immobileUntil || 0,
      guardFullMs: living ? Math.max(0, guardFullUntil - time) : 0,
      guardMs: living ? Math.max(0, guardUntil - time) : 0,
      slowMultiplier: Math.min(
        time < (actor.mineSlowUntil || 0) ? rules.utilitySkills.green_fur_mines.slowMultiplier : 1,
        time < (actor.bossSlowUntil || 0)
          ? Math.min(
              1 - (actor.bossSlowPercent || 0) / 100,
              time < (actor.strongSlowUntil || 0)
                ? 0.5
                : time < (actor.orangeSlowUntil || 0)
                  ? 0.6
                  : time < (actor.bijuuSlowUntil || 0)
                    ? 0.7
                    : time < (actor.slowUntil || 0)
                      ? rules.frost.speedMultiplier
                      : 1,
            )
          : time < (actor.strongSlowUntil || 0)
            ? 0.5
            : time < (actor.orangeSlowUntil || 0)
              ? 0.6
              : time < (actor.bijuuSlowUntil || 0)
                ? 0.7
                : rules.frost.speedMultiplier,
      ),
      slowMs:
        living && time >= (actor.immobileUntil || 0)
          ? Math.max(
              0,
              Math.max(
                actor.slowUntil || 0,
                actor.strongSlowUntil || 0,
                actor.orangeSlowUntil || 0,
                actor.bijuuSlowUntil || 0,
                actor.bossSlowUntil || 0,
                actor.mineSlowUntil || 0,
              ) - time,
            )
          : 0,
      teleportBlockedUntil: actor.teleportBlockedUntil || 0,
      hasteMs: living ? Math.max(0, (actor.hasteUntil || 0) - time) : 0,
      heroFlightUntil: actor.heroFlightUntil || 0,
      sealedUntil: actor.sealedUntil || 0,
      ...(living && time < (actor.frenzy?.until || 0)
        ? { frenzyMs: actor.frenzy.until - time }
        : {}),
      ...(living && actor.kissedUntil > time ? { kissedUntil: actor.kissedUntil } : {}),
      ...(living && actor.equation ? { equationLocked: true } : {}),
      ...(living && includeStatus && actor.equation
        ? {
            equation: {
              id: actor.equation.id,
              prompt: actor.equation.prompt,
              options: [...actor.equation.options],
              rejectedOptions: [...actor.equation.rejectedOptions],
            },
          }
        : {}),
      ...(includeStatus && actor.blackoutUntil > time
        ? { blackoutUntil: actor.blackoutUntil }
        : {}),
      ...(living && actor.summon?.until > time
        ? { summon: { ...actor.summon, remainingMs: actor.summon.until - time } }
        : {}),
      ...(living && actor.bearCompanion?.until > time
        ? {
            bearCompanion: {
              index: actor.bearCompanion.index,
              remainingMs: actor.bearCompanion.until - time,
              lastDrain: actor.bearCompanion.lastDrain,
            },
          }
        : {}),
      ...(living && actor.bossId && time < (actor.bossControlImmuneUntil || 0)
        ? { bossControlImmuneMs: actor.bossControlImmuneUntil - time }
        : {}),
      knockback:
        actor.knockback && actor.combatAt - actor.knockback.at < 1200
          ? { ...actor.knockback }
          : null,
      dotPulse:
        actor.dotPulse && actor.combatAt - actor.dotPulse.at < 1000 ? { ...actor.dotPulse } : null,
      fragment: actor.fragment
        ? {
            id: actor.fragment.id,
            x: actor.fragment.x,
            y: actor.fragment.y,
            health: actor.fragment.health,
            maxHealth: actor.fragment.maxHealth,
            stealable: time >= actor.fragment.stealableAt,
          }
        : null,
      severed: actor.severed === true,
    };
  }
  function teleportCost(actor, time = actor.combatAt || 0) {
    return (
      rules.energy.lobbyTeleportCost *
      (actor.health > 0 && time < (actor.bossBlessingUntil || 0) ? 0.5 : 1)
    );
  }
  return {
    rollChance,
    teleportCost,
    reset,
    environmentDamage,
    spendHealth,
    advance,
    alive,
    protect,
    hit,
    canHit,
    canContinueCast,
    view,
    freeze,
    canControl: (actor, time) =>
      actor.kind !== 'seal-part' &&
      !bossSeals.isSealed(actor) &&
      !bossInteractions.immune(actor, time),
    canMove,
    trapEquation,
    solveEquation,
    canCast,
    canTeleport,
    applyEffect,
    targets,
    spawnClones,
    collect,
    cast,
    rollBabylonDamage,
    rollInteger,
    attachBear,
  };
}
module.exports = { createSceneCombat, sceneDistance, authorSpeed };
