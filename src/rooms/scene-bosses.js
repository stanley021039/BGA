const { versionedAsset } = require('../http/asset-version');
const abilities = require('../../public/shared/boss-abilities.json');
const { bossStageSpec } = require('../../frontend/src/engines/boss-geometry.js');
const { phases, strength } = require('../../public/shared/boss-rules.json');
const { bossPhase, phaseStats } = require('./boss-phases');
const bossInteractions = require('./boss-interactions');
const { sealBoss, isSealed, partsFor, activePart } = require('./boss-seals');
const {
  copiedBossId,
  copiedSlots,
  copiedCharge,
  copyUltimateRecovery,
  drawCopiedAbility,
} = require('./copied-boss');
const definitions = [
  ['mutalith', '漩渦獸', 'orbit', 0.65, '繞行拉扯，交替漩渦與雷擊'],
  ['cthulhu', '克蘇魯', 'pursue', 0.55, '緩慢追獵，以鎖鏈與寒霜封路'],
  ['gatanozoa', '加坦杰厄', 'anchor', 0.35, '駐守砲台，間歇瞬移換點'],
  ['arkveld', '鎖刃龍', 'pounce', 1.05, '追擊逼近，鎖鏈與翼刃橫掃'],
  ['greeza', '格利札', 'blink', 1.1, '錯位閃現，折射與雷擊交替'],
  ['hyper-zetton', '海帕杰頓', 'stalk', 1.2, '迂迴突進，突刺後接連射'],
  ['colossal', '超巨型巨人', 'march', 0.4, '大步逼近，熱浪與重擊輪替'],
  ['steel-behemoth', '無人機航空母艦機器・SAGIUS', 'strafe', 0.7, '側向巡航，以浮游砲與飛彈壓制'],
  ['prismatic-void', '次元生命體・XENORPH', 'drift', 0.8, '飄移迴旋，折射與能量波輪替'],
  ['gyo', '魚', 'crawl', 0.45, '緩慢爬行，觸管與污濁能量侵襲'],
  ['ghidorah-turtle', '基多龜', 'triad', 0.75, '側翼盤旋，三首引力壓制'],
  ['gleam-eyes', '閃耀魔眼', 'duelist', 0.9, '持劍逼近，橫斬與蒼炎交替'],
  ['dark-zagi', '黑暗超人札基', 'aerial', 1.05, '側步穿梭，暗翼切裂與終焉光線交替'],
  ['orbital-mech', '天帝鋼彈', 'battery', 0.82, '拉開射距，部署浮遊砲與電磁主砲'],
  [sealBoss, '黑暗大法師', 'relic', 0.75, '五個封印部位，合體後以掌擊與封印術壓制'],
  [copiedBossId, 'ALL FOR ONE', 'adaptive', 0.94, '依交戰距離隨機施放玩家招式'],
];
const bosses = definitions.map(([id, name, movement, speed, description]) => ({
  id,
  name,
  movement,
  speed,
  sequence: abilities.filter((a) => a.boss === id && !a.part).map((a) => a.id),
  // Each phase has its own sequence slot; future phases may choose different IDs.
  phases: phases.map((p) => ({
    ...p,
    sequence: abilities.filter((a) => a.boss === id && !a.part).map((a) => a.id),
  })),
  abilities: id === copiedBossId ? copiedSlots : abilities.filter((a) => a.boss === id && !a.part),
  description:
    id === copiedBossId ? description : description.split('，')[0] + '，專屬普攻與蓄力大招',
  image: versionedAsset('/assets/characters/boss-' + id + '.webp'),
}));
function bossFor(id) {
  return bosses.find((b) => b.id === id);
}
function sealedAbilities(actor) {
  const available = new Set(
    partsFor(actor)
      .filter(activePart)
      .map((part) => part.part),
  );
  return abilities.filter((ability) => ability.boss === sealBoss && available.has(ability.part));
}
// Called only by the existing, bounded scene driver. No extra clock or scheduling.
function driveBoss(bot, actor, target, time, state, random = Math.random) {
  const copied = bot.bossId === copiedBossId;
  if (actor.lifeId !== state.lifeId) {
    state.lifeId = actor.lifeId;
    state.step = 0;
    actor.bossCharge = 0;
    state.appliedRDelayMs = 0;
    actor.bossRDelayMs = 0;
    state.pending = null;
    state.rate = actor.bossId ? phaseStats(actor).attackRate : 1;
    state.attackAt = time + 1200;
    state.moveAt = time + 400;
    state.anchorMoveAt = time + 7000;
    state.anchorIndex = 0;
  }
  if (time < (actor.immobileUntil || 0) && !state.pending?.ability?.copied) {
    state.pending = null;
    actor.bossIntent = null;
    return null;
  }
  const spec = bossFor(bot.bossId);
  if (!spec || !target) {
    actor.bossIntent = null;
    return null;
  }
  state.step ||= 0;
  const sealed = isSealed(actor);
  if (state.wasSealed && !sealed) {
    state.pending = null;
    state.step = 0;
    state.attackAt = Math.max(time, actor.bossPhaseLockUntil || 0) + 400;
    actor.bossIntent = null;
  }
  state.wasSealed = sealed;
  const rate = actor.bossId ? phaseStats(actor).attackRate : 1;
  if (state.rate && state.rate !== rate && !state.pending && state.attackAt > time)
    state.attackAt = time + ((state.attackAt - time) * state.rate) / rate;
  state.rate = rate;
  const cycle = bossInteractions.cycleState(actor, time);
  const chainMotion = state.pending?.ability?.steps?.some(
    (step) => step.dashDistance || step.dashBack,
  );
  const bursting =
    cycle &&
    ['dash', 'teleport'].includes(cycle.mode) &&
    !chainMotion &&
    !(copied && state.pending);
  if (bursting && time >= (state.burstMoveAt || 0)) {
    const points = [
      [12, 6],
      [-12, 6],
      [12, -6],
      [-12, -6],
    ].map(([dx, dy]) => ({
      x: Math.max(12, Math.min(88, target.x + dx)),
      y: Math.max(16, Math.min(88, target.y + dy)),
    }));
    const destination =
      points.find((p) => Math.hypot(p.x - target.x, p.y - target.y) >= 8) || points[0];
    actor.targetX = cycle.mode === 'dash' ? target.x : destination.x;
    actor.targetY = cycle.mode === 'dash' ? target.y : destination.y;
    actor.moveId++;
    if (cycle.mode === 'teleport') {
      if (bot.bossId === 'greeza') actor.bossBlinkOrigin = { x: actor.x, y: actor.y, at: time };
      actor.x = actor.targetX;
      actor.y = actor.targetY;
      actor.teleportId++;
      actor.bossBlinkSafeUntil = time + bossInteractions.finalCycle.teleportContactGraceMs;
    }
    state.burstMoveAt =
      time +
      (cycle.mode === 'teleport'
        ? bossInteractions.finalCycle.teleportIntervalMs
        : bossInteractions.finalCycle.dashRetargetMs);
  }
  if (!sealed && !bursting && time >= state.moveAt && !state.pending) {
    const phase = state.step + Math.floor(time / 2500),
      side = phase % 2 ? 1 : -1;
    let x = target.x - side * 9,
      y = target.y + side * 6;
    if (spec.movement === 'anchor') {
      x = actor.x;
      y = actor.y;
      if (time >= state.anchorMoveAt && time >= (actor.teleportBlockedUntil || 0)) {
        const points = [
          [18, 72],
          [78, 84],
          [42, 88],
          [84, 68],
          [30, 78],
        ];
        for (let i = 0; i < points.length; i++) {
          const index = (state.anchorIndex + i) % points.length;
          const [px, py] = points[index];
          if (
            Math.hypot(px - actor.x, py - actor.y) < 18 ||
            Math.hypot(px - target.x, py - target.y) < 14
          )
            continue;
          state.anchorIndex = (index + 1) % points.length;
          x = px;
          y = py;
          actor.x = x;
          actor.y = y;
          actor.teleportId++;
          actor.bossBlinkSafeUntil = time + bossInteractions.finalCycle.teleportContactGraceMs;
          break;
        }
        state.anchorMoveAt = time + [9000, 7000, 5500][bossPhase(actor) - 1];
      }
    }
    if (spec.movement === 'orbit') {
      x = target.x + Math.cos(phase) * 17;
      y = target.y + Math.sin(phase) * 12;
    }
    if (spec.movement === 'triad') {
      const head = state.step % 3;
      x = target.x + side * [23, 10, 18][head];
      y = target.y + [-8, 6, -14][head] + Math.sin(phase) * 5;
    }
    if (spec.movement === 'duelist') {
      x = target.x + side * (state.step % 3 === 1 ? 18 : 7);
      y = target.y + 6;
    }
    if (spec.movement === 'aerial') {
      x = target.x + side * 20;
      y = target.y - 8 + Math.sin(phase) * 5;
    }
    if (spec.movement === 'pounce') {
      x = target.x - side * 4;
      y = target.y + side * 10;
    }
    if (spec.movement === 'stalk') {
      x = target.x + side * 18;
      y = target.y + 8;
    }
    if (spec.movement === 'march') {
      x = target.x;
      y = target.y + 9;
    }
    if (spec.movement === 'strafe') {
      x = target.x + side * 23;
      y = 40 + (phase % 3) * 12;
    }
    if (spec.movement === 'battery') {
      const keepDistance = [25, 22, 19][bossPhase(actor) - 1];
      const flank = target.x < 34 ? 1 : target.x > 66 ? -1 : actor.x < target.x ? -1 : 1;
      x = target.x + flank * keepDistance;
      y = target.y + Math.sin(phase * 0.7) * 11;
    }
    if (spec.movement === 'adaptive') {
      const close = state.step % 3 !== 1;
      x = target.x + side * (close ? 10 : 24);
      y = target.y + side * 6;
    }
    if (spec.movement === 'drift') {
      x = 50 + Math.sin(phase * 0.7) * 26;
      y = 56 + Math.cos(phase) * 15;
    }
    if (spec.movement === 'crawl') {
      x = phase % 2 ? target.x : actor.x;
      y = phase % 2 ? actor.y : target.y + 7;
    }
    actor.targetX = Math.max(12, Math.min(88, x));
    actor.targetY = Math.max(65, Math.min(88, y));
    actor.facing = x < actor.x ? 'left' : 'right';
    actor.moveId++;
    if (spec.movement === 'blink' && time >= (actor.teleportBlockedUntil || 0)) {
      if (Math.hypot(actor.x - actor.targetX, actor.y - actor.targetY) > 0.1)
        actor.bossBlinkOrigin = { x: actor.x, y: actor.y, at: time };
      actor.x = actor.targetX;
      actor.y = actor.targetY;
      actor.teleportId++;
    }
    state.moveAt = time + (spec.movement === 'stalk' ? 1100 : 1800);
  }
  if (state.pending) {
    if (time < state.pending.until) return null;
    const { ultimate, ability } = state.pending;
    state.pending = null;
    actor.bossIntent = null;
    state.step++;
    if (ultimate) {
      actor.bossCharge = 0;
      actor.bossRDelayMs = 0;
      state.appliedRDelayMs = 0;
    } else if (!ability?.cancelled) {
      const suppressed = time < (actor.energyDebuffUntil || 0);
      const charge = copied ? copiedCharge(actor) : 50;
      actor.bossCharge = Math.min(100, (actor.bossCharge || 0) + charge * (suppressed ? 0.9 : 1));
      if (suppressed)
        actor.bossRDelayMs = Math.min(
          bossInteractions.rules.drainDelayMaximumMs,
          (actor.bossRDelayMs || 0) + 5 * bossInteractions.rules.drainDelayPerEnergyMs,
        );
    }
    const recovery =
      ((ultimate ? 4200 : 2600) *
        (bossPhase(actor) === 3 ? strength.finalCooldownMultiplier : strength.cooldownMultiplier)) /
      rate;
    state.attackAt = time + ((copied && copyUltimateRecovery(actor, ultimate)) || recovery);
    return null;
  }
  if (time >= state.attackAt) {
    if (
      time < (actor.sealedUntil || 0) ||
      ((bot.bossId === sealBoss || copied) && time < (actor.bossPhaseLockUntil || 0))
    )
      return null;
    const sequence = sealed
      ? sealedAbilities(actor).map((ability) => ability.id)
      : spec.phases[bossPhase(actor) - 1]?.sequence || spec.sequence;
    if (!sequence.length && !copied) return null;
    const effect = sequence[state.step % sequence.length];
    const ability = copied
      ? drawCopiedAbility(actor, target, actor.bossCharge >= 100 ? 'r' : 'q', time, random)
      : bossStageSpec(
          abilities.find((a) => a.id === effect),
          bossPhase(actor),
        );
    if (!ability) return null;
    if (ability.slot === 'r') {
      const extra = Math.max(0, (actor.bossRDelayMs || 0) - (state.appliedRDelayMs || 0));
      state.attackAt += extra;
      state.appliedRDelayMs = (state.appliedRDelayMs || 0) + extra;
      if (time < state.attackAt) return null;
      actor.bossCharge = 100;
    }
    state.pending = {
      ability,
      ultimate: ability.slot === 'r',
      until: time + (ability.windup + ability.duration) / (copied ? 1 : rate),
    };
    actor.facing = target.x < actor.x ? 'left' : 'right';
    actor.bossIntent = {
      effect: ability.id,
      name: ability.name,
      ultimate: ability.slot === 'r',
      until: time + ability.windup / (copied ? 1 : rate),
      ...(rate !== 1 ? { attackRate: rate } : {}),
    };
    actor.targetX = actor.x;
    actor.targetY = actor.y;
    return copied ? ability : effect;
  }
  return null;
}
module.exports = { bosses, bossFor, driveBoss, sealedAbilities };
