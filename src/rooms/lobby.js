const { attackKind } = require('./attack-kind');
const {
  selectAttackTargets,
  equationAim,
  validAttackAim,
  closestMimicTarget,
} = require('./attack-targets');
const { profile } = require('./archetypes');
const { randomArenaLoadout } = require('./arena-random-loadout');
const { createWalls, layoutCount } = require('./walls');
const { createHazards } = require('./hazards');
const { createBushes, bushAt } = require('./lobby-bushes');
const combatRules = require('../../public/shared/scene-rules.json');
const energy = require('./scene-energy');
const { HttpError } = require('../http/errors');
const { createLobbyPickups, rules: pickupRules } = require('./lobby-pickups');
const {
  center,
  boundary,
  portals,
  mapPortals,
  portalRadius,
  traversePortal,
  rollArenaRegions,
} = require('./arena-expanded-map');
const { createLobbyArena, covers: legacyCovers } = require('./lobby-arena');
const { createSceneCombat, authorSpeed } = require('./scene-combat');
const { mountSpeed } = require('../profiles/scene-cosmetics');
const { createAttackTimeline } = require('./attack-timeline');
const { mineProjection } = require('./fur-mines');
const { createFrenzyDriver } = require('./frenzy-driver');
const {
  isSceneEdge,
  sceneEdgeTarget,
  sceneWalkWithSpeed,
} = require('../../frontend/src/engines/scene-path.js');
const { randomBytes } = require('node:crypto');
const { botSettings, createBotDriver } = require('./scene-bots');
const { bosses: bossCatalog, bossFor, sealedAbilities } = require('./scene-bosses');
const { createBossCombat, abilityFor } = require('./boss-combat');
const { copiedBossId, copiedAttackAims, noteCopiedHit } = require('./copied-boss');
const { createBossRewards } = require('./boss-rewards');
const bossPassives = require('./boss-passives');
const { advancePhaseBursts } = require('./boss-phases');
const { bossPhase } = require('./boss-phases');
const bossSeals = require('./boss-seals');
const {
  contact: bossContact,
  lobbyLimits,
  strength: bossStrength,
} = require('../../public/shared/boss-rules.json');
const { builtinFrameDescriptor } = require('../barrage/builtins');

// Percentages of the lobby page background, below the site header.
const MIN_X = 6,
  MAX_X = 94,
  MIN_Y = 12,
  MAX_Y = 97;
const { starters, variants } = require('../../public/shared/entrance-palette.json');
const ENTRANCE_EFFECTS = new Set(
  [...starters, ...require('../../public/shared/entrance-requirements.json'), ...variants].map(
    (effect) => effect.id,
  ),
);
const PRESENCE_MS = 15000,
  EMOTE_MS = 5000,
  MAX_VISITORS = 80;
const ATTACK_EFFECTS = new Set(require('../../public/shared/attack-effects.json').map((e) => e.id));
const WALK_X_PER_SECOND = 12,
  WALK_Y_PER_SECOND = 16;

function createLobby(
  now = () => Date.now(),
  portrait = (userId) => `/characters/${userId}`,
  random = Math.random,
  authorBonus = () => false,
  arenaOptions = {},
) {
  const expanded = !!arenaOptions.expandedMap;
  const sceneBots = new Map(),
    botDriver = createBotDriver(random);
  let nextBotNumber = 1;
  const botCharacters = arenaOptions.botCharacters || [];
  let wide = expanded;
  let activePortals = [];
  function buildMap(layout, wide, offsets, pattern) {
    const walls = createWalls(layout, wide, offsets, pattern);
    const extraTraps =
      pattern === 4
        ? [
            {
              id: 'wing-trap-extra-nw',
              kind: 'embers',
              shape: 'emberPatch',
              x: 17,
              y: 16,
              width: 8,
              height: 7,
            },
            {
              id: 'wing-trap-extra-ne',
              kind: 'mud',
              shape: 'mudElbow',
              x: 73,
              y: 15,
              width: 8,
              height: 8,
            },
            {
              id: 'wing-trap-extra-sw',
              kind: 'embers',
              shape: 'emberCross',
              x: 21,
              y: 75,
              width: 9,
              height: 8,
            },
          ]
        : pattern === 0
          ? [
              {
                id: 'twin-trap-nw',
                kind: 'mud',
                shape: 'mudElbow',
                x: 25,
                y: 29,
                width: 8,
                height: 7,
              },
              {
                id: 'twin-trap-se',
                kind: 'embers',
                shape: 'emberScar',
                x: 76,
                y: 55,
                width: 8,
                height: 7,
              },
            ]
          : pattern === 1
            ? [
                {
                  id: 'cross-trap-nw',
                  kind: 'embers',
                  shape: 'emberCross',
                  x: 10,
                  y: 16,
                  width: 9,
                  height: 8,
                },
                {
                  id: 'cross-trap-se',
                  kind: 'mud',
                  shape: 'mudElbow',
                  x: 85,
                  y: 77,
                  width: 8,
                  height: 9,
                },
              ]
            : [];
    const hazards = createHazards(
      layout,
      wide,
      offsets,
      random,
      expanded,
      pattern === undefined ? [] : walls.covers,
      extraTraps,
    );
    const extraBushes =
      pattern === 2
        ? [
            { id: 'wing-bush-extra-nw', shape: 'bushGrove', x: 17, y: 18, width: 9, height: 8 },
            { id: 'wing-bush-extra-ne', shape: 'bushBank', x: 72, y: 16, width: 9, height: 7 },
            { id: 'wing-bush-extra-sw', shape: 'bushElbow', x: 23, y: 75, width: 8, height: 8 },
          ]
        : pattern === 1
          ? [
              { id: 'cross-bush-ne', shape: 'bushGrove', x: 79, y: 19, width: 11, height: 8 },
              { id: 'cross-bush-sw', shape: 'bushElbow', x: 7, y: 72, width: 8, height: 11 },
            ]
          : [];
    const bushes = createBushes(
      layout,
      [...walls.covers, ...hazards.zones],
      wide,
      offsets,
      extraBushes,
    );
    return { walls, hazards, bushes };
  }
  const mapNames = ['雙巷', '十字走廊', '四門庭院', '中央長牆', '三島外環'];
  const rollMaps = () =>
    Array.from({ length: 5 }, (_, index) => {
      const wide = index >= 2;
      const layout = 1 + Math.min(layoutCount - 2, Math.floor(random() * (layoutCount - 1)));
      const map = buildMap(layout, wide, rollArenaRegions(random), index);
      const entrances = mapPortals(index);
      return {
        id: index + 1,
        name: mapNames[index],
        wide,
        layout,
        ...map,
        entrances,
        preview: {
          walls: map.walls.covers,
          hazards: map.hazards.zones,
          bushes: map.bushes,
          portals: entrances.map(({ id, pair, x, y }) => ({ id, pair, x, y })),
        },
      };
    });
  let mapChoices = expanded && arenaOptions.requireReady ? rollMaps() : [];
  let walls = null,
    hazards = createHazards(),
    bushes = [],
    layoutId = 0;
  const geometry = {
    get covers() {
      return walls?.covers || legacyCovers;
    },
  };
  const arena = createLobbyArena(
    now,
    geometry,
    (visitors, players, map, mode) => {
      const choices = Array.from({ length: layoutCount - 1 }, (_, i) => i + 1).filter(
        (i) => i !== layoutId,
      );
      layoutId =
        choices[
          Math.min(
            choices.length - 1,
            Math.floor(Math.max(0, Math.min(0.999999, random())) * choices.length),
          )
        ];
      if (map) {
        wide = map.wide;
        layoutId = map.layout;
        mapChoices = rollMaps();
      }
      const terrain =
        map || buildMap(layoutId, wide, expanded ? rollArenaRegions(random) : undefined);
      ({ walls, hazards, bushes } = terrain);
      activePortals = map?.entrances || (wide ? portals : []);
      const gap = wide ? 6 : 12;
      const starts = [];
      const occupied = [];
      const safeStart = (point) =>
        walls.clear(point, point) &&
        !hazards.at(point) &&
        !bushAt(bushes, point) &&
        activePortals.every(({ x, y }) => Math.hypot(point.x - x, point.y - y) > portalRadius);
      if (expanded) {
        for (let y = 8; y <= 92; y += gap / 2)
          for (let x = 8; x <= 92; x += gap / 2) {
            const point = { x, y };
            if (safeStart(point)) starts.push(point);
          }
      }
      for (const p of players) {
        const actor = visitors.get(p.id);
        const origin = walls.safePoint(wide ? center(actor) : actor);
        let point = origin;
        if (expanded) {
          const spaced = (candidate) =>
            occupied.every(({ x, y }) => Math.hypot(candidate.x - x, candidate.y - y) >= gap);
          if (!safeStart(origin) || !spaced(origin)) {
            let bestDistance = Infinity;
            for (const candidate of starts) {
              const distance = Math.hypot(candidate.x - origin.x, candidate.y - origin.y);
              if (distance < bestDistance && spaced(candidate)) {
                point = candidate;
                bestDistance = distance;
              }
            }
          }
          occupied.push(point);
        }
        actor.x = actor.targetX = point.x;
        actor.y = actor.targetY = point.y;
        actor.wallRoute = [];
        actor.arenaPortalLocked = false;
        actor.hazardId = actor.hazardKind = null;
        actor.hazardTickAt = actor.emberTrailUntil = 0;
        actor.bushRevealUntil = 0;
        actor.bushEntryId = null;
        actor.bushEnteredAt = 0;
        actor.moveId++;
        actor.updatedAt = now();
        const loadout =
          mode === 'brawl'
            ? randomArenaLoadout()
            : sceneBots.get(p.id) || arenaOptions.attackLoadout?.(p.id);
        actor.lockedAttackLoadout = loadout
          ? Object.freeze({ q: loadout.q, w: loadout.w || '', e: loadout.e, r: loadout.r || '' })
          : null;
        p.loadout = actor.lockedAttackLoadout ? { ...actor.lockedAttackLoadout } : null;
        if (mode === 'brawl') {
          actor.lockedEntrance = loadout.entrance;
          p.entrance = loadout.entrance;
          actor.teleportId++;
        }
      }
    },
    (teams, user) => {
      const bots = arenaOptions.practiceBots;
      if (bots?.length !== 5 || bots.some((bot) => bot.id === user.id)) return [];
      const ids = new Set(bots.map((bot) => bot.id));
      const humans = [...teams.keys()].filter((id) => !ids.has(id));
      if (humans.length !== 1 || humans[0] !== user.id) return [];
      const side = teams.get(user.id),
        other = side === 'red' ? 'blue' : 'red';
      if (visitors.size + bots.filter((bot) => !visitors.has(bot.id)).length > MAX_VISITORS)
        return [];
      bots.forEach((bot, index) => {
        enter(bot);
        teams.set(bot.id, index < 3 ? other : side);
      });
      return [...ids];
    },
    arenaOptions.startDelayMs,
    arenaOptions.requireReady,
    () => mapChoices,
    arenaOptions.onFinish,
    (id) => sceneBots.has(id),
  );
  const isBoss = (id) => !!visitors.get(id)?.bossId || !!sceneBots.get(id)?.bossId;
  function bossPair(from, to, time) {
    if (to.kind === 'seal-part') to = to.owner;
    if (!isBoss(from.id) && !isBoss(to.id)) return null;
    if (
      from.id === to.id ||
      time < (from.bossArrivalAt || 0) + 700 ||
      time < (to.bossArrivalAt || 0) + 700 ||
      (isBoss(from.id) && time < (from.bossBlinkSafeUntil || 0))
    )
      return false;
    if (!expanded) return arena.canPair(from.id, to.ownerId || to.id);
    const other = isBoss(from.id) ? to.owner || to : from;
    const scope = arena.pickupScope();
    if (!scope) return !arena.active(other.id) && !from.matchId;
    return (
      arena.active(other.id) &&
      !arena.preparing(other.id, time) &&
      time < arena.deadline(other.id) &&
      (!from.matchId || from.matchId === scope)
    );
  }
  const rewardBossKill = createBossRewards(
    { get: (id) => visitors.get(id) },
    sceneBots,
    (event) => {
      barrages.push(event);
      if (barrages.length > 50) barrages.shift();
    },
  );
  const combat = createSceneCombat(
    random,
    (id, actor) => !actor?.controlledBoss && authorBonus(id, actor),
    {
      ...arena,
      cloneAppearance: sceneAppearance,
      cloneClip: (actor) => (arena.active(actor.id) ? walls.clip : undefined),
      sealPosition: (point) => (walls ? walls.safePoint(point) : point),
      sealTravel: (from, to) => (walls ? walls.clip(from, to) : to),
      sourcePresent: (actor) => visitors.get(actor.id) === actor,
      canHit: (from, to, time, effect) =>
        bossPair(from, to, time) ?? arena.canHit(from, to, time, effect),
      onDamage: (from, to, time, damage) => {
        if (!isBoss(from.id) && !isBoss(to.id)) arena.onDamage(from, to, time, damage);
      },
      onHit: (from, to, time, damage) => {
        if (!isBoss(from.id) && !isBoss(to.id)) arena.onHit(from, to, time, damage);
      },
      onKill: rewardBossKill,
      isObjective: (actor) => isBoss(actor.id),
    },
  );
  const pickupArena = {
    pickupScope: () =>
      arena.pickupScope() || (!expanded && !arenaOptions.training ? 'lobby' : null),
    canCollect: (id, time) =>
      !isBoss(id) &&
      (arena.pickupScope() ? arena.canCollect(id, time) : !expanded && !arenaOptions.training),
  };
  const pickups = createLobbyPickups(
    now,
    random,
    pickupArena,
    () => (arena.pickupScope() ? geometry.covers : []),
    expanded,
  );
  const timeline = createAttackTimeline(
    combat,
    (actors, time) => pickups.advance(actors, time),
    (source) =>
      source.matchId || (source.energyActor?.bossId === copiedBossId && arena.pickupScope())
        ? walls
        : null,
  );
  const bossCombat = createBossCombat(combat, timeline.interceptBoss, (from, point) =>
    expanded ? walls.clip(from, point) : point,
  );
  const driveFrenzy = createFrenzyDriver();
  let background = { id: 'default', changedAt: now(), nextChangeAt: 0 };
  const visitors = new Map(),
    barrages = [],
    attacks = [],
    receipts = new Map();
  let bossScope = null;
  const copiedCasts = new WeakMap();
  function queueCopiedCast(actor, ability, target, time, aspectRatio = 1.6) {
    actor.lastCopiedFamily = ability.family;
    actor.copyFollowUpUntil = 0;
    copiedCasts.set(actor, {
      ability,
      aim: { x: target.x, y: target.y },
      aspectRatio,
      at: time + ability.windup,
      life: actor.lifeId,
      phase: bossPhase(actor),
      epoch: actor.combatEpoch || 0,
    });
  }
  function advanceCopiedCast(actor, time) {
    const cast = copiedCasts.get(actor);
    if (!cast || time < cast.at) return;
    copiedCasts.delete(actor);
    const { ability, life, epoch } = cast;
    if (
      actor.bossId !== copiedBossId ||
      !actor.health ||
      actor.lifeId !== life ||
      bossPhase(actor) !== cast.phase ||
      (actor.combatEpoch || 0) !== epoch ||
      actor.bossPhaseLockUntil > time ||
      actor.immobileUntil > time ||
      actor.bossInterruptedAt > cast.at - ability.windup
    ) {
      ability.cancelled = true;
      return;
    }
    try {
      const aims = copiedAttackAims(actor, cast.aim, cast.aspectRatio, ability);
      if (attacks.length + aims.length > 40) {
        ability.cancelled = true;
        return;
      }
      for (const aim of aims)
        attack(
          { id: actor.id },
          {
            requestId: 'copy-' + randomBytes(12).toString('hex'),
            slot: ability.slot,
            effect: ability.id,
            aspectRatio: cast.aspectRatio,
            aim,
          },
          undefined,
          { ...cast, aim },
        );
    } catch (error) {
      ability.cancelled = true;
      if (!(error instanceof HttpError)) throw error;
    }
  }
  const playerBoss = require('./player-boss-control').createPlayerBossControl({
    now,
    enabled: !expanded,
    training: !!arenaOptions.training,
    settings: arenaOptions.playerBoss,
    combat,
    bossCombat,
    random,
    queueCopiedCast,
    actors: visitors,
    events: attacks,
    receipts,
    bossCount: () =>
      [...sceneBots.values()].filter((b) => b.bossId).length +
      [...visitors.values()].filter((a) => a.controlledBoss).length,
    canTarget: (from, to, time) =>
      (bossPair(from, to, time) ?? arena.canPair(from.id, to.id)) && canSee(from.id, to.id, time),
  });
  function controlBoss(user, input) {
    const actor = enter(user);
    if (input && arena.active(actor.id))
      throw new HttpError(409, 'BOSS_CONTROL_SCOPE', '請先離開競技場再切換 Boss');
    return input ? playerBoss.configure(user, actor, input) : playerBoss.state(user, actor);
  }
  function removeBot(id) {
    sceneBots.delete(id);
    visitors.delete(id);
    for (let i = attacks.length - 1; i >= 0; i--)
      if (attacks[i].fromId === id || attacks[i].toId === id) attacks.splice(i, 1);
  }
  function clean(time) {
    for (const [id, bot] of sceneBots)
      if (!visitors.has(bot.ownerId) || time - visitors.get(bot.ownerId).seenAt > PRESENCE_MS) {
        removeBot(id);
      } else if (visitors.has(id)) visitors.get(id).seenAt = time;
    for (const bot of sceneBots.values()) {
      if (!bot.spawnAt || bot.arrived || time < bot.spawnAt) continue;
      bot.arrived = true;
      if (!bot.bossId) {
        const actor = enter(bot.user, bot.entrance);
        actor.x = actor.targetX = bot.spawnX;
        actor.y = actor.targetY = bot.spawnY;
        actor.botArrivalAt = bot.spawnAt;
        continue;
      }
      const actor = enter(bot.user);
      actor.bossId = bot.bossId;
      const spec = bossFor(bot.bossId);
      actor.bossSpeed = spec.speed;
      actor.bossHealthMultiplier = bossStrength.healthMultiplier;
      combat.reset(actor, time);
      actor.bossArrivalAt = bot.spawnAt;
      actor.x = actor.targetX = bot.spawnX;
      actor.y = actor.targetY = 65;
    }
    if (expanded && bossScope !== arena.pickupScope()) {
      bossScope = arena.pickupScope();
      botDriver.clear();
      for (const actor of visitors.values()) {
        actor.bossBlessingUntil = 0;
        if (isBoss(actor.id)) {
          actor.combatEpoch = (actor.combatEpoch || 0) + 1;
          if (actor.health > 0) combat.reset(actor, time);
        }
      }
    }
    for (const [id, visitor] of visitors)
      if (time - visitor.seenAt > PRESENCE_MS) visitors.delete(id);
    timeline.advance(attacks, visitors.values(), time, advance);
    bossCombat.advance(attacks, visitors, time, advance);
    advancePhaseBursts(visitors.values(), time, combat, advance);
    for (const actor of visitors.values()) {
      advanceCopiedCast(actor, time);
      playerBoss.advance(actor, time);
    }
    bossPassives.advanceGroup(visitors.values(), time, (from, to) =>
      combat.canHit(from, to, time, 'boss_passive'),
    );
    arena.finish(time, visitors);
    pickups.advance(visitors.values(), time);
    for (let i = attacks.length - 1; i >= 0; i--)
      if (attacks[i].until <= time) attacks.splice(i, 1);
    while (barrages.length && time - barrages[0].at >= 8000) barrages.shift();
    for (const [key, value] of receipts) if (time - value.at > 60000) receipts.delete(key);
  }
  const mountFactor = (visitor) => (visitor.bossId ? 1 : mountSpeed(visitor.cosmetics?.mount));
  function arenaSpeed(visitor, time) {
    const status =
      time < (visitor.strongSlowUntil || 0)
        ? 0.5
        : time < (visitor.orangeSlowUntil || 0)
          ? 0.6
          : time < (visitor.bijuuSlowUntil || 0)
            ? 0.7
            : time < (visitor.slowUntil || 0)
              ? combatRules.frost.speedMultiplier
              : time < (visitor.bossSlowUntil || 0)
                ? 1 - (visitor.bossSlowPercent || 0) / 100
                : time < (visitor.hasteUntil || 0)
                  ? combatRules.bladeHaste.speedMultiplier
                  : 1;
    return (
      hazards.speed(visitor) *
      profile(visitor).speed *
      authorSpeed(visitor, time) *
      mountFactor(visitor) *
      Math.min(
        status,
        time < (visitor.mineSlowUntil || 0)
          ? combatRules.utilitySkills.green_fur_mines.slowMultiplier
          : Infinity,
      ) *
      (wide ? 0.5 : 1)
    );
  }
  function advance(visitor, time) {
    if (arena.warmingUp(time) && sceneBots.has(visitor.id)) {
      if (visitor.targetX !== visitor.x || visitor.targetY !== visitor.y) {
        visitor.targetX = visitor.x;
        visitor.targetY = visitor.y;
        visitor.moveId++;
      }
      visitor.updatedAt = Math.max(visitor.updatedAt, time);
      return;
    }
    if (!arena.active(visitor.id) || !walls) return advanceOrdinary(visitor, time);
    if (arena.preparing(visitor.id, time)) {
      visitor.updatedAt = Math.max(visitor.updatedAt, time);
      return;
    }
    const end = Math.min(time, arena.deadline(visitor.id));
    while (visitor.updatedAt < end) {
      const at = Math.min(
          end,
          visitor.updatedAt + 100,
          ...[
            visitor.slowUntil,
            visitor.strongSlowUntil,
            visitor.orangeSlowUntil,
            visitor.bijuuSlowUntil,
            visitor.bossSlowUntil,
            visitor.mineSlowUntil,
            visitor.hasteUntil,
          ].filter((until) => until > visitor.updatedAt),
        ),
        teleportId = visitor.teleportId;
      combat.advance(visitor, at);
      if (!visitor.health) {
        visitor.updatedAt = at;
        continue;
      }
      const safe = walls.safePoint(visitor);
      if (teleportId !== visitor.teleportId || safe.x !== visitor.x || safe.y !== visitor.y) {
        visitor.x = visitor.targetX = safe.x;
        visitor.y = visitor.targetY = safe.y;
        visitor.wallRoute = [];
      }
      hazards.advance(visitor, at, combat.environmentDamage);
      if (!visitor.health) {
        visitor.updatedAt = at;
        continue;
      }
      if (
        Math.hypot(visitor.x - visitor.targetX, visitor.y - visitor.targetY) < 0.01 &&
        visitor.wallRoute?.length
      ) {
        const next = visitor.wallRoute.shift();
        visitor.targetX = next.x;
        visitor.targetY = next.y;
        visitor.moveId++;
      }
      const fromAt = Math.max(visitor.updatedAt, visitor.immobileUntil || 0),
        start = { x: visitor.x, y: visitor.y };
      const factor = arenaSpeed(visitor, fromAt);
      const boosted = Math.max(
        0,
        Math.min(at, visitor.pickupSpeedUntil || 0) - Math.max(fromAt, visitor.pickupSpeedAt || 0),
      );
      const elapsed =
        ((Math.max(0, at - fromAt) + (pickupRules.speed - 1) * boosted) / 1000) * factor;
      const dx = visitor.targetX - visitor.x,
        dy = visitor.targetY - visitor.y,
        duration = Math.hypot(dx / WALK_X_PER_SECOND, dy / WALK_Y_PER_SECOND),
        ratio = duration ? Math.min(1, elapsed / duration) : 1;
      const point = walls.clip(start, { x: start.x + dx * ratio, y: start.y + dy * ratio });
      const shiftX = expanded ? 0 : Math.floor(point.x / 100) * 100,
        shiftY = expanded ? 0 : Math.floor(point.y / 100) * 100;
      visitor.x = point.x - shiftX;
      visitor.y = point.y - shiftY;
      visitor.targetX -= shiftX;
      visitor.targetY -= shiftY;
      const usedPortal = activePortals.length > 0 && traversePortal(visitor, activePortals, random);
      const bushId = bushAt(bushes, visitor)?.id || null;
      if (bushId !== visitor.bushEntryId) {
        visitor.bushEntryId = bushId;
        visitor.bushEnteredAt = at;
      }
      if (shiftX || shiftY) visitor.wrapId = (visitor.wrapId || 0) + 1;
      pickups.record(
        visitor,
        start,
        visitor.updatedAt,
        at,
        !!(shiftX || shiftY) || teleportId !== visitor.teleportId,
        {
          distance:
            Math.hypot(
              (point.x - start.x) / WALK_X_PER_SECOND,
              (point.y - start.y) / WALK_Y_PER_SECOND,
            ) / factor,
          start: Math.min(at, fromAt),
          speedAt: visitor.pickupSpeedAt || 0,
          speedUntil: visitor.pickupSpeedUntil || 0,
        },
      );
      if (ratio > 0) {
        const moved = Math.hypot(
          (point.x - start.x) / WALK_X_PER_SECOND,
          (point.y - start.y) / WALK_Y_PER_SECOND,
        );
        energy.walk(
          visitor,
          elapsed > 0 ? Math.max(0, at - fromAt) * Math.min(1, moved / elapsed) : 0,
        );
      }
      combat.collect(
        visitor,
        shiftX || shiftY || usedPortal ? undefined : start,
        visitors.values(),
        at,
        Math.min(at, fromAt),
      );
      visitor.updatedAt = at;
    }
    visitor.updatedAt = Math.max(visitor.updatedAt, time);
  }
  function advanceOrdinary(visitor, time) {
    if (visitor.bossBlessingUntil > visitor.updatedAt && visitor.bossBlessingUntil < time)
      advanceOrdinary(visitor, visitor.bossBlessingUntil);
    combat.advance(visitor, time);
    if (!visitor.health) return;
    const start = { x: visitor.x, y: visitor.y };
    const walkFrom = Math.max(visitor.updatedAt, visitor.immobileUntil || 0);
    const {
      x: rawX,
      y: rawY,
      walkedMs,
    } = sceneWalkWithSpeed(
      visitor,
      { x: visitor.targetX, y: visitor.targetY },
      Math.max(0, time - walkFrom),
      null,
      {
        slowMs: Math.max(0, (visitor.slowUntil || 0) - walkFrom),
        strongSlowMs: Math.max(0, (visitor.strongSlowUntil || 0) - walkFrom),
        orangeSlowMs: Math.max(0, (visitor.orangeSlowUntil || 0) - walkFrom),
        bijuuSlowMs: Math.max(0, (visitor.bijuuSlowUntil || 0) - walkFrom),
        bossSlowMs: Math.max(0, (visitor.bossSlowUntil || 0) - walkFrom),
        mineSlowMs: Math.max(0, (visitor.mineSlowUntil || 0) - walkFrom),
        bossSlowMultiplier: 1 - (visitor.bossSlowPercent || 0) / 100,
        hasteMs: Math.max(0, (visitor.hasteUntil || 0) - walkFrom),
        speed: authorSpeed(visitor, walkFrom) * mountFactor(visitor),
      },
    );
    energy.walk(visitor, Math.min(walkedMs, Math.max(0, time - walkFrom)));
    const shiftX = Math.floor(rawX / 100) * 100,
      shiftY = Math.floor(rawY / 100) * 100;
    visitor.x = rawX - shiftX;
    visitor.y = rawY - shiftY;
    visitor.targetX -= shiftX;
    visitor.targetY -= shiftY;
    if (shiftX || shiftY) visitor.wrapId = (visitor.wrapId || 0) + 1;
    combat.collect(
      visitor,
      shiftX || shiftY ? undefined : start,
      visitors.values(),
      time,
      Math.min(time, walkFrom),
    );
    visitor.updatedAt = time;
  }
  function enter(user, entrance) {
    const time = now();
    clean(time);
    let visitor = visitors.get(user.id);
    if (!visitor) {
      if (
        visitors.size + [...sceneBots.values()].filter((b) => b.spawnAt && !b.arrived).length >=
        MAX_VISITORS
      )
        throw new HttpError(503, 'LOBBY_FULL', '大廳目前已滿');
      const seed = [...user.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
      // Arrive at the central Style-C Spawn Plaza (45%, 48.18%) with subtle scatter.
      const x =
          arenaOptions.training && !sceneBots.has(user.id)
            ? 72
            : expanded
              ? seed % 2
                ? 67 + (seed % 3) * 2
                : 12 + (seed % 3) * 3
              : Number((50 + ((seed % 5) - 2) * 1.2).toFixed(2)),
        y =
          arenaOptions.training && !sceneBots.has(user.id)
            ? 70
            : expanded
              ? 40 + (seed % 4) * 10
              : Number((65 + ((Math.floor(seed / 5) % 3) - 1) * 0.85).toFixed(2));
      visitor = {
        id: user.id,
        x,
        y,
        targetX: x,
        targetY: y,
        moveId: 0,
        teleportId: 0,
        wrapId: 0,
        updatedAt: time,
        facing: 'right',
        energy: expanded ? 0 : combatRules.energy.lobbyInitial,
        energyMaximum: combatRules.energy.lobbyMaximum,
        ultimateCost: combatRules.energy.lobbyUltimateCost,
        ordinaryHitEnergy: combatRules.energy.lobbyOrdinaryHit,
      };
      visitors.set(user.id, visitor);
    }
    arena.attach(visitor);
    visitor.name = user.display_name;
    visitor.seenAt = time;
    if (!sceneBots.has(user.id)) playerBoss.attach(visitor);
    if (ENTRANCE_EFFECTS.has(entrance)) visitor.entrance = entrance;
    return visitor;
  }
  function canSee(viewerId, targetId, time) {
    targetId = targetId.split(/:lower:|:clone:|:seal:/)[0];
    if (viewerId === targetId || !arena.active(targetId) || arena.areAllies(viewerId, targetId))
      return true;
    const target = visitors.get(targetId);
    const bush = bushAt(bushes, target);
    if (
      !bush ||
      time < (target.bushRevealUntil || 0) ||
      (expanded && time - target.bushEnteredAt >= 1000)
    )
      return true;
    return arena.active(viewerId) && bushAt(bushes, visitors.get(viewerId)) === bush;
  }
  function view(user, { entrance } = {}) {
    enter(user, entrance);
    const time = now();
    for (const visitor of visitors.values()) {
      advance(visitor, time);
      if (!visitor.bossId && !sceneBots.has(visitor.id) && arenaOptions.cosmetics)
        visitor.cosmetics = arenaOptions.cosmetics(visitor.id);
    }
    driveFrenzy(
      [...visitors.values()],
      time,
      (actor) =>
        actor.lockedAttackLoadout ||
        sceneBots.get(actor.id) ||
        arenaOptions.attackLoadout?.(actor.id),
      (from, to) =>
        (bossPair(from, to, time) ?? arena.active(from.id) === arena.active(to.id)) &&
        canSee(from.id, to.id, time),
      (from, to) => arena.areAllies(from.id, to.id),
      (actor, target, slot, effect, by) =>
        attack(
          { id: actor.id, display_name: actor.name },
          {
            slot,
            effect,
            aspectRatio: 1.6,
            requestId: 'frenzy-' + randomBytes(12).toString('hex'),
          },
          { target, by },
        ),
      1.6,
    );
    botDriver.drive({
      time,
      bots: [...sceneBots.values()],
      manualBosses: [...visitors.values()]
        .filter((a) => a.controlledBoss)
        .map((a) => ({ id: a.id, bossId: a.bossId, manual: true })),
      positions: visitors,
      events: attacks,
      canAct: () => !arena.warmingUp(time),
      isHuman: (actor) =>
        !sceneBots.has(actor.id) && !arenaOptions.practiceBots?.some((b) => b.id === actor.id),
      touchBoss: (bot, target, at, origin) => {
        const actor = visitors.get(bot.id);
        if (!actor?.health || !combat.canHit(actor, target, at, 'boss_contact')) return false;
        if (expanded && !walls.clear(origin, target)) return false;
        const source = {
          ...actor,
          originX: origin.x,
          originY: origin.y,
          energyActor: actor,
          energyLifeId: actor.lifeId,
          ordinaryEnergyRemaining: 0,
        };
        const hit = combat.hit(source, target, at, 'boss_contact', bossContact.damageWeight);
        if (hit.damage > 0)
          target.dotPulse = { id: `boss-contact:${actor.id}:${target.lifeId}:${at}`, at, ...hit };
        return hit.damage > 0;
      },
      canTarget: (from, to) =>
        (bossPair(from, to, time) ?? arena.canPair(from.id, to.id)) && canSee(from.id, to.id, time),
      castBoss: (bot, effect, target, at) => {
        const actor = visitors.get(bot.id);
        if (effect.copied) {
          queueCopiedCast(actor, effect, target, at);
          return;
        }
        if (attacks.length >= 40) return;
        const event = bossCombat.prepare(bot, actor, effect, target, at);
        if (event) attacks.push(event);
      },
      cast: (bot, slot) =>
        attack(bot.user, {
          requestId: 'bot-' + randomBytes(12).toString('hex'),
          aspectRatio: 1.6,
          slot,
          effect: bot[slot],
        }),
    });
    const visible = new Map();
    const canView = (id) => {
      if (!visible.has(id)) visible.set(id, canSee(user.id, id, time));
      return visible.get(id);
    };
    const arrivals = [...sceneBots.values()]
      .filter((b) => b.bossId && time < b.spawnAt + 1500)
      .map((b) => ({
        id: b.id,
        name: b.user.display_name,
        at: b.spawnAt - 5000,
        spawnAt: b.spawnAt,
        x: b.spawnX,
        y: 65,
      }));
    return {
      selfId: user.id,
      arena: {
        ...arena.view(visitors, user.id),
        ...pickups.view(),
        layoutId: arena.pickupScope() ? layoutId : 0,
        ...(wide && arena.pickupScope() ? { expanded: true } : {}),
        ...(arena.pickupScope() && activePortals.length
          ? {
              portals: activePortals.map(({ id, pair, x, y, exits }) => ({
                id,
                pair,
                x,
                y,
                exitCount: exits?.length || 1,
              })),
              portalRadius,
            }
          : {}),
        hazards: arena.pickupScope() && walls ? hazards.zones : [],
        bushes: arena.pickupScope() ? bushes : [],
      },
      attacks: attacks
        .filter((event) => event.until > time && canView(event.fromId) && canView(event.toId))
        .map((event) =>
          event.hits
            ? {
                ...event,
                hits: event.hits.filter((hit) => canView(hit.toId)),
              }
            : event,
        ),
      background: { ...background },
      mines: mineProjection(visitors.values(), user.id, time),
      botArrivals: [...sceneBots.values()]
        .filter((b) => !b.bossId && b.spawnAt && !b.arrived)
        .map((b) => ({
          id: b.id,
          name: b.user.display_name,
          at: b.spawnAt - 3000,
          spawnAt: b.spawnAt,
        })),
      ...(arrivals.length ? { bossArrivals: arrivals } : {}),
      barrages: barrages.filter((event) => time - event.at < 8000 && canView(event.playerId)),
      visitors: [...visitors.values()]
        .filter((visitor) => canView(visitor.id))
        .flatMap((visitor) => [visitor, ...(visitor.shadowClones || [])])
        .map((visitor) => {
          const appearance = visitor.cloneAppearance || sceneAppearance(visitor);
          return {
            ...combat.view(
              visitor,
              visitor.id === user.id,
              (visitor.owner || visitor).id === user.id,
            ),
            ...pickups.effects(visitor, time),
            ...bossPassives.view(visitor, time),
            id: visitor.id,
            name: appearance.name,
            ...(appearance.cosmetics
              ? {
                  cosmetics: appearance.cosmetics,
                  cosmeticWalk:
                    visitor.kind === 'clone' || visitor.cosmeticWalkId === visitor.moveId,
                }
              : {}),
            ...(visitor.kind === 'clone' || visitor.mimicAppearance
              ? { mountSpeedMultiplier: mountFactor(visitor) }
              : {}),
            archetype: visitor.archetype || null,
            ...(visitor.bossId
              ? {
                  bossId: visitor.bossId,
                  ...(visitor.mimicAppearance ? { bossDisguised: true } : {}),
                  bossPhase: bossPhase(visitor),
                  ...(bossSeals.isSealed(visitor)
                    ? { bossParts: bossSeals.viewParts(visitor) }
                    : {}),
                  bossPhaseLockMs: Math.max(0, (visitor.bossPhaseLockUntil || 0) - time),
                  bossArrivalAt: visitor.bossArrivalAt || 0,
                  energy: visitor.bossCharge || 0,
                  energyMaximum: 100,
                  ultimateCost: 100,
                  bossIntent: visitor.bossIntent?.until > time ? visitor.bossIntent : null,
                  ...(visitor.controlledBoss
                    ? {
                        controlledBoss: true,
                        bossCastUntil: visitor.health > 0 ? visitor.bossCastUntil || 0 : 0,
                        bossReadyAt: visitor.health > 0 ? visitor.bossReadyAt || 0 : 0,
                        bossRReadyAt:
                          visitor.health > 0
                            ? (visitor.bossReadyAt || 0) + (visitor.bossRDelayMs || 0)
                            : 0,
                        bossLoadout: Object.fromEntries(
                          bossFor(visitor.bossId).abilities.map((a) => [
                            a.slot,
                            bossSeals.isSealed(visitor) && a.slot !== 'r'
                              ? sealedAbilities(visitor).find((entry) => entry.slot === a.slot)
                                  ?.id || ''
                              : a.id,
                          ]),
                        ),
                      }
                    : {}),
                }
              : {}),
            concealed: !!(
              arena.active(visitor.id) &&
              bushAt(bushes, visitor) &&
              time >= (visitor.bushRevealUntil || 0) &&
              (!expanded || time - visitor.bushEnteredAt < 1000)
            ),
            hazardKind: arena.active(visitor.id) ? visitor.hazardKind || null : null,
            x: visitor.x,
            y: visitor.y,
            targetX: visitor.targetX,
            targetY: visitor.targetY,
            moveId: visitor.moveId,
            teleportId: visitor.teleportId,
            wrapId: visitor.wrapId || 0,
            remainingMs: remainingMs(visitor, time),
            facing: visitor.facing,
            moving: Math.hypot(visitor.targetX - visitor.x, visitor.targetY - visitor.y) > 0.05,
            image: appearance.image,
            emote:
              !visitor.mimicAppearance && visitor.emote && visitor.emote.until > time
                ? visitor.emote
                : null,
            entrance: visitor.lockedEntrance || visitor.entrance || 'classic',
          };
        }),
    };
  }
  function sceneAppearance(visitor) {
    return (
      visitor.mimicAppearance || {
        name: visitor.name,
        image: scenePortrait(visitor),
        cosmetics:
          visitor.bossId || sceneBots.has(visitor.id) ? undefined : { ...visitor.cosmetics },
      }
    );
  }
  function scenePortrait(visitor) {
    if (visitor.bossId) return bossFor(visitor.bossId).image;
    const bot = sceneBots.get(visitor.id);
    return bot
      ? botCharacters.find((item) => item.id === bot.characterId)?.image
      : portrait(visitor.id);
  }
  function remainingMs(visitor, time) {
    const factor =
      arena.active(visitor.id) && walls
        ? arenaSpeed(visitor, time)
        : authorSpeed(visitor, time) * mountFactor(visitor);
    const duration = Math.hypot(
      (visitor.targetX - visitor.x) / WALK_X_PER_SECOND / factor,
      (visitor.targetY - visitor.y) / WALK_Y_PER_SECOND / factor,
    );
    const boosted = Math.max(0, (visitor.pickupSpeedUntil || 0) - time) / 1000;
    return Math.ceil(
      (duration <= boosted * pickupRules.speed
        ? duration / pickupRules.speed
        : duration - boosted * (pickupRules.speed - 1)) * 1000,
    );
  }
  function move(user, input) {
    if (input?.action === 'solve-equation') {
      if (Object.keys(input).some((key) => !['action', 'id', 'answer'].includes(key)))
        throw new HttpError(400, 'INVALID_EQUATION_ANSWER', '操作不正確');
      const visitor = enter(user);
      const time = now();
      advance(visitor, time);
      combat.solveEquation(visitor, input.id, input.answer, time);
      return view(user);
    }
    const edge = input && Object.hasOwn(input, 'edge');
    const step = input && (Object.hasOwn(input, 'dx') || Object.hasOwn(input, 'dy'));
    if (edge) {
      if (Object.keys(input).length !== 1 || !isSceneEdge(input.edge))
        throw new HttpError(400, 'INVALID_MOVEMENT', '穿越方向不正確');
    } else if (step) {
      if (
        ![input.dx, input.dy].every(
          (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1,
        ) ||
        (!input.dx && !input.dy) ||
        Object.hasOwn(input, 'x') ||
        Object.hasOwn(input, 'y')
      )
        throw new HttpError(400, 'INVALID_MOVEMENT', '方向不正確');
    } else if (
      !input ||
      typeof input !== 'object' ||
      ![input.x, input.y].every(
        (value) =>
          typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100,
      )
    )
      throw new HttpError(400, 'INVALID_MOVEMENT', '目的地不正確');
    const visitor = enter(user),
      time = now();
    arena.assertStarted(visitor.id, time);
    advance(visitor, time);
    if (bossSeals.isSealed(visitor)) return view(user);
    if (visitor.controlledBoss && time < (visitor.bossCastUntil || 0))
      throw new HttpError(409, 'SCENE_IMMOBILIZED', 'Boss 施放招式中，請稍候移動');
    combat.canMove(visitor, time);
    const edgeTarget =
      edge && !(expanded && arena.active(visitor.id)) ? sceneEdgeTarget(visitor, input.edge) : null;
    if (edge && !edgeTarget)
      throw new HttpError(409, 'SCENE_EDGE_UNAVAILABLE', '請先靠近可以穿越的場地邊界');
    if (arena.active(visitor.id) && walls) {
      const dest =
        edgeTarget ||
        (step
          ? {
              x: visitor.x + input.dx * (wide ? 2.5 : 5),
              y: visitor.y + input.dy * (wide ? 2.5 : 5),
            }
          : { x: input.x, y: input.y });
      const target = expanded ? boundary(dest) : dest;
      visitor.wallRoute =
        step || edge ? [walls.clip(visitor, target)] : walls.route(visitor, target);
      const first = visitor.wallRoute.shift() || visitor;
      visitor.targetX = first.x;
      visitor.targetY = first.y;
    } else if (edgeTarget) {
      visitor.targetX = edgeTarget.x;
      visitor.targetY = edgeTarget.y;
    } else if (
      input.zoneWarp === true &&
      !step &&
      !arena.active(visitor.id) &&
      !visitor.controlledBoss
    ) {
      const zx = Math.max(MIN_X, Math.min(MAX_X, input.x));
      const zy = Math.max(MIN_Y, Math.min(MAX_Y, input.y));
      visitor.x = visitor.targetX = zx;
      visitor.y = visitor.targetY = zy;
      visitor.wrapId = (visitor.wrapId || 0) + 1;
    } else {
      visitor.targetX = step ? visitor.x + input.dx * 5 : Math.max(MIN_X, Math.min(MAX_X, input.x));
      visitor.targetY = step ? visitor.y + input.dy * 5 : Math.max(MIN_Y, Math.min(MAX_Y, input.y));
    }
    visitor.moveId += 1;
    visitor.cosmeticWalkId = visitor.moveId;
    if (visitor.targetX < visitor.x - 0.1) visitor.facing = 'left';
    if (visitor.targetX > visitor.x + 0.1) visitor.facing = 'right';
    return view(user);
  }
  function attack(user, input, forced, copied) {
    const time = now();
    if (!copied) clean(time);
    const self = visitors.get(user.id);
    if (!self) throw new HttpError(403, 'LOBBY_PRESENCE_REQUIRED', '請先進入大廳');
    if (!copied) arena.assertStarted(self.id, time);
    if (
      !input ||
      typeof input !== 'object' ||
      typeof input.requestId !== 'string' ||
      !/^[a-zA-Z0-9-]{8,80}$/.test(input.requestId) ||
      !Number.isFinite(input.aspectRatio) ||
      input.aspectRatio < 0.2 ||
      input.aspectRatio > 5 ||
      (input.slot !== undefined && !['q', 'w', 'e', 'r'].includes(input.slot)) ||
      (input.aim !== undefined && !validAttackAim(input.aim)) ||
      (input.effect !== undefined && !ATTACK_EFFECTS.has(input.effect)) ||
      (input.builtinFrameId !== undefined && typeof input.builtinFrameId !== 'string') ||
      Object.keys(input).some(
        (k) => !['requestId', 'aspectRatio', 'slot', 'effect', 'builtinFrameId', 'aim'].includes(k),
      )
    )
      throw new HttpError(400, 'INVALID_ATTACK', '攻擊操作不正確');
    const slot = input.slot || 'q';
    if (self.controlledBoss && !copied) {
      for (const actor of visitors.values()) advance(actor, time);
      playerBoss.attack(self, input);
      return view(user);
    }
    const locked = arena.active(self.id) ? self.lockedAttackLoadout : null;
    const selected = locked && !copied ? locked[slot] : input.effect;
    if (slot === 'w' && !selected)
      throw new HttpError(409, 'NO_ATTACK_LOADOUT', '請先配裝 W 鍵普通招式');
    if (slot === 'r' && !selected)
      throw new HttpError(409, 'NO_MULTI_ATTACK_LOADOUT', '請先在設定配裝 R 鍵多人招式');
    const effect = selected || 'barrage';
    const frame = builtinFrameDescriptor(input.builtinFrameId);
    const kind = attackKind(effect);
    const equation = kind === 'zero_equation';
    const hook = kind === 'grappling_hook';
    const mines = kind === 'green_fur_mines';
    const takeover = kind === 'hostile_takeover';
    const utility = hook || mines || kind === 'orbiting_tops';
    const aim =
      equation || mines || takeover
        ? equationAim(self, input.aim, input.aspectRatio)
        : hook
          ? input.aim
          : null;
    const fingerprint = JSON.stringify([
      input.aspectRatio,
      slot,
      effect,
      frame.id,
      aim ? input.aim?.x : null,
      aim ? input.aim?.y : null,
    ]);
    const key = 'attack:' + user.id + ':' + input.requestId,
      prior = receipts.get(key);
    if (prior) {
      if (prior.fingerprint !== fingerprint)
        throw new HttpError(409, 'REQUEST_CONFLICT', '同一操作內容不一致');
      return view(user);
    }
    const readyAt = copied ? 0 : energy.attackReadyAt(self, slot, effect);
    if (time < readyAt)
      throw new HttpError(
        429,
        'ATTACK_COOLDOWN',
        `${slot.toUpperCase()} 攻擊冷卻中，請稍候 ${Math.ceil((readyAt - time) / 100) / 10} 秒`,
      );
    for (const visitor of visitors.values()) advance(visitor, time);
    if (!copied) energy.check(self, slot, effect);
    const actors = combat
      .targets(visitors.values())
      .filter(
        (actor) =>
          (forced
            ? (actor.ownerId || actor.id) !== forced.by &&
              (bossPair(self, actor, time) ??
                arena.active(self.id) === arena.active(actor.ownerId || actor.id))
            : (bossPair(self, actor, time) ?? arena.canPair(self.id, actor.ownerId || actor.id))) &&
          canSee(self.id, actor.ownerId || actor.id, time),
      );
    const targets = forced
      ? [forced.target]
      : aim
        ? []
        : selectAttackTargets(self, actors, effect, input.aspectRatio, copied?.aim);
    if (
      attacks.filter(
        (e) => !(e.head && e.fromId === self.id && effect.startsWith('shaohua_devour')),
      ).length >= 40
    )
      throw new HttpError(429, 'ATTACK_SCENE_BUSY', '場景特效較多，請稍候再試');
    const target = targets[0] || ((aim || hook || mines || copied) && self);
    if (!target) throw new HttpError(409, 'NO_ATTACK_TARGET', '目前沒有其他玩家可以互動');
    combat.alive(self);
    combat.canCast(self, time, !!forced);
    if (!copied) energy.spend(self, slot);
    const defensive =
      targets[0] === self && !equation && !takeover && !utility && kind !== 'susanoo';
    const reflection = attackKind(effect) === 'crystal_reflection';
    const archangel = kind === 'archangel_breath';
    const mimic = kind === 'nicoco_mimic';
    const clone = kind === 'shadow_clones';
    if (!defensive && arena.active(self.id)) self.bushRevealUntil = time + 2000;
    const hit =
      defensive && !reflection && !archangel && !mimic && !clone
        ? combat.protect(self, time, effect)
        : { damage: 0, critical: false };
    self.barrageFrameId = frame.id;
    energy.recordAttack(self, slot, effect, time);
    const aimPoint = aim ?? (copied && !defensive ? copied.aim : target);
    const event = {
      id: randomBytes(12).toString('hex'),
      fromId: self.id,
      ...hit,
      aspectRatio: input.aspectRatio,
      slot,
      effect,
      ...(copied ? { copiedBoss: true } : {}),
      toId: target.id,
      fromName: self.name,
      toName: target.name,
      fromX: self.x,
      fromY: self.y,
      toX: aimPoint.x,
      toY: aimPoint.y,
      at: time,
      until: time + (archangel ? combatRules.archangelBreath.seconds * 1000 + 300 : 1800),
    };
    const copy = mimic
      ? closestMimicTarget(
          self,
          [...visitors.values()].filter((actor) => canSee(self.id, actor.id, time)),
          input.aspectRatio,
        )
      : null;
    combat.cast(self, effect, time, copy ? sceneAppearance(copy) : undefined);
    if (reflection) timeline.armReflection(event, self);
    else if (!defensive || clone)
      timeline.prepare(
        event,
        self,
        targets,
        equation || takeover || utility || kind === 'bijuu_beam' ? actors : targets,
        forced?.by,
        copied ? noteCopiedHit : undefined,
      );
    if (event.head)
      for (let i = attacks.length - 1; i >= 0; i--)
        if (attacks[i].head && attacks[i].fromId === self.id) attacks.splice(i, 1);
    attacks.push(event);
    if (attacks.length > 40) attacks.shift();
    receipts.set(key, { at: time, fingerprint });
    if (receipts.size > 4000) receipts.delete(receipts.keys().next().value);
    if (!forced && !copied) return view(user);
  }
  function emote(user, selected) {
    const visitor = enter(user),
      time = now();
    if (visitor.lastEmoteAt !== undefined && time - visitor.lastEmoteAt < 1200)
      throw new HttpError(429, 'EMOTE_RATE_LIMIT', '表情太快了，請稍後再試');
    visitor.lastEmoteAt = time;
    visitor.emote = {
      id: randomBytes(8).toString('hex'),
      image: selected.image,
      label: selected.label,
      at: time,
      until: time + EMOTE_MS,
      ...(selected.sound ? { sound: selected.sound, soundUntil: time + 10000 } : {}),
    };
    return view(user);
  }
  function barrage(user, input) {
    const message = typeof input.message === 'string' ? input.message.trim() : '';
    if (!message || [...message].length > 160 || /[\u0000-\u001f\u007f]/.test(message))
      throw new HttpError(400, 'INVALID_MESSAGE', '請輸入1–160字的彈幕');
    if (typeof input.requestId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(input.requestId))
      throw new HttpError(400, 'INVALID_REQUEST_ID', '操作識別碼不正確');
    const frame = builtinFrameDescriptor(input.builtinFrameId),
      visitor = enter(user),
      time = now(),
      key = user.id + ':' + input.requestId,
      fingerprint = JSON.stringify([message, frame.id]),
      prior = receipts.get(key);
    if (prior) {
      if (prior.fingerprint !== fingerprint)
        throw new HttpError(409, 'REQUEST_CONFLICT', '同一操作內容不一致');
      return view(user);
    }
    if (visitor.lastBarrageAt !== undefined && time - visitor.lastBarrageAt < 1500)
      throw new HttpError(429, 'BARRAGE_RATE_LIMIT', '彈幕太快了，請稍後再試');
    visitor.lastBarrageAt = time;
    barrages.push({
      id: randomBytes(12).toString('hex'),
      kind: 'barrage',
      playerId: user.id,
      name: user.display_name,
      message,
      frame,
      at: time,
    });
    if (barrages.length > 50) barrages.shift();
    receipts.set(key, { fingerprint, at: time });
    if (receipts.size > 4000) receipts.delete(receipts.keys().next().value);
    return view(user);
  }
  function mediaAudience(viewerId) {
    const time = now(),
      present = [...visitors.values()].filter((visitor) => time - visitor.seenAt <= PRESENCE_MS);
    if (!present.some((visitor) => visitor.id === viewerId)) return null;
    return {
      id: 'lobby',
      userIds: new Set([...present.map((visitor) => visitor.id), ...arena.mediaParticipants()]),
      expressions: present
        .filter((visitor) => visitor.emote && visitor.emote.until > time)
        .map((visitor) => ({ userId: visitor.id, ...visitor.emote })),
    };
  }
  function rename(userId, name) {
    const visitor = visitors.get(userId);
    if (visitor) visitor.name = name;
  }
  function clearExpression(image) {
    for (const visitor of visitors.values())
      if (visitor.emote?.image?.split('?')[0] === image) delete visitor.emote;
  }
  function teleport(user, entrance) {
    const visitor = enter(user, entrance);
    if (visitor.controlledBoss)
      throw new HttpError(409, 'BOSS_TELEPORT_UNAVAILABLE', 'Boss 請使用方向鍵或搖桿移動');
    arena.assertStarted(visitor.id, now());
    combat.advance(visitor, now());
    combat.canTeleport(visitor, now());
    const cost = combat.teleportCost(visitor, now());
    if (visitor.energy < cost)
      throw new HttpError(409, 'INSUFFICIENT_SCENE_ENERGY', `瞬移需要 ${cost} 點能量`);
    // Open gutters and the lower floor keep arrivals clear of the game carousel.
    const zones = [
      [6, 18, 45, 76],
      [66, 74, 40, 75],
      [8, 70, 82, 93],
    ];
    const zone = zones[Math.min(2, Math.floor(random() * zones.length))];
    let x = zone[0] + random() * (zone[1] - zone[0]),
      y = zone[2] + random() * (zone[3] - zone[2]);
    if (Math.hypot(x - visitor.x, y - visitor.y) < 2) x = x + 3 <= zone[1] ? x + 3 : x - 3;
    if (arena.active(visitor.id) && walls) {
      const safe = walls.safePoint({ x, y });
      x = safe.x;
      y = safe.y;
      visitor.wallRoute = [];
      visitor.arenaPortalLocked = activePortals.some(
        (portal) => Math.hypot(x - portal.x, y - portal.y) <= portalRadius,
      );
    }
    visitor.x = visitor.targetX = x;
    visitor.y = visitor.targetY = y;
    visitor.updatedAt = now();
    visitor.moveId++;
    visitor.teleportId++;
    visitor.energy -= cost;
    return view(user);
  }
  function changeBackground(user, input) {
    if (
      !require('../../public/shared/lobby-backgrounds.json').some((item) => item.id === input?.id)
    )
      throw new HttpError(400, 'INVALID_BACKGROUND', '請選擇可用的大廳背景');
    if (input.id === background.id) return view(user);
    const time = now();
    if (time < background.nextChangeAt)
      throw new HttpError(429, 'BACKGROUND_COOLDOWN', '大廳背景每 30 秒只能更換一次');
    background = {
      id: input.id,
      changedAt: Math.max(time, background.changedAt + 1),
      nextChangeAt: time + 30000,
    };
    return view(user);
  }
  function arenaCommand(user, input) {
    const self = enter(user);
    if (self.controlledBoss)
      throw new HttpError(403, 'BOSS_CONTROL_SCOPE', '請先恢復普通角色再參加競技場');
    arena.view(visitors);
    arena.command(user, input, visitors, combat.reset);
    return view(user);
  }
  function bots(user, input = { action: 'list' }) {
    enter(user);
    if (!input || !['list', 'add', 'update', 'remove', 'replay', 'reset'].includes(input.action))
      throw new HttpError(400, 'INVALID_SCENE_BOT', '機器人操作不正確');
    const limit = expanded ? 15 : lobbyLimits.bots;
    if (input.action !== 'list') {
      if (arena.view(visitors).match?.phase === 'running')
        throw new HttpError(409, 'ARENA_LOCKED', '對戰中不能調整機器人');
      let bot = sceneBots.get(input.id);
      if (input.action !== 'add' && (!bot || bot.bossId || bot.ownerId !== user.id))
        throw new HttpError(403, 'BOT_NOT_OWNED', '只能調整自己加入的機器人');
      if (input.action === 'add' || input.action === 'update') {
        const next = {
          ...input,
          w: input.w ?? bot?.w ?? '',
          randomLocks: input.randomLocks ?? bot?.randomLocks,
        };
        const settings = botSettings(expanded ? { ...next, mode: 'attack' } : next, botCharacters);
        if (expanded && input.action === 'add') {
          const teams = arena.view(visitors).teams;
          const red = teams.filter((member) => member.team === 'red').length;
          const blue = teams.filter((member) => member.team === 'blue').length;
          settings.team = red < blue ? 'red' : 'blue';
        }
        if (
          expanded &&
          arena
            .view(visitors)
            .teams.filter((member) => member.id !== bot?.id && member.team === settings.team)
            .length >= 8
        )
          throw new HttpError(409, 'TEAM_FULL', '這隊已滿 8 人');
        if (input.action === 'add') {
          if (
            [...sceneBots.values()].filter((b) => !b.bossId).length >= limit ||
            visitors.size + [...sceneBots.values()].filter((b) => b.spawnAt && !b.arrived).length >=
              MAX_VISITORS
          )
            throw new HttpError(409, 'SCENE_BOTS_FULL', `最多 ${limit} 隻機器人`);
          const id = 'scene-bot:' + randomBytes(12).toString('hex');
          bot = {
            id,
            ownerId: user.id,
            user: { id, display_name: '陪練機器人 ' + nextBotNumber++ },
            ...settings,
          };
          sceneBots.set(id, bot);
          const self = visitors.get(user.id),
            index = sceneBots.size - 1;
          bot.spawnX = Math.max(
            8,
            Math.min(92, self.x + (self.x > 50 ? -1 : 1) * (12 + (index % 3) * 9)),
          );
          bot.spawnY = Math.max(18, Math.min(92, self.y + (index % 2 ? -10 : 10)));
          if (!expanded && !arenaOptions.training) {
            bot.spawnAt = now() + 3000;
            bot.arrived = false;
          } else {
            bot.arrived = true;
            const actor = enter(bot.user, bot.entrance);
            actor.x = actor.targetX = bot.spawnX;
            actor.y = actor.targetY = bot.spawnY;
          }
          if (arenaOptions.training) {
            const actor = visitors.get(bot.id);
            actor.x = actor.targetX = 88 - (index % 2) * 8;
            actor.y = actor.targetY = 78 - index * 16;
          }
        } else Object.assign(bot, settings);
        const actor = visitors.get(bot.id);
        if (actor) {
          actor.entrance = bot.entrance;
          actor.teleportId++;
        }
        if (expanded) {
          arena.command(bot.user, { action: 'team', team: bot.team }, visitors, combat.reset);
          arena.command(bot.user, { action: 'ready', ready: true }, visitors, combat.reset);
        }
      } else if (input.action === 'remove') {
        if (expanded)
          arena.command(bot.user, { action: 'team', team: null }, visitors, combat.reset);
        removeBot(bot.id);
      } else if (!visitors.has(bot.id)) {
        throw new HttpError(409, 'BOT_ARRIVING', '機器人正在倒數進場');
      } else if (input.action === 'replay') visitors.get(bot.id).teleportId++;
      else {
        combat.reset(visitors.get(bot.id), now());
        if (arenaOptions.training) visitors.get(bot.id).energy = combatRules.energy.lobbyMaximum;
      }
    }
    return {
      limit,
      selfId: user.id,
      characters: botCharacters,
      bots: [...sceneBots.values()]
        .filter((b) => !b.bossId)
        .map(({ user, ...bot }) => ({
          ...bot,
          name: user.display_name,
        })),
    };
  }
  function bosses(user, input = { action: 'list' }) {
    enter(user);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).some((k) => !['action', 'id', 'bossId'].includes(k)) ||
      !['list', 'add', 'remove', 'reset'].includes(input.action)
    )
      throw new HttpError(400, 'INVALID_BOSS', 'Boss操作不正確');
    const current = () => [...sceneBots.values()].filter((b) => b.bossId);
    if (input.action === 'add') {
      const spec = bossFor(input.bossId);
      if (!spec) throw new HttpError(400, 'INVALID_BOSS', '請選擇有效Boss');
      const limit = expanded || arenaOptions.training ? 1 : lobbyLimits.bosses;
      if (
        current().length +
          (arenaOptions.training
            ? 0
            : [...visitors.values()].filter((a) => a.controlledBoss).length) >=
          limit ||
        visitors.size + [...sceneBots.values()].filter((b) => b.spawnAt && !b.arrived).length >=
          MAX_VISITORS
      )
        throw new HttpError(
          409,
          'BOSSES_FULL',
          arenaOptions.training
            ? '訓練場最多一隻Boss'
            : expanded
              ? '競技場最多一隻Boss'
              : '大廳最多五隻Boss',
        );
      const id = 'scene-boss:' + randomBytes(12).toString('hex');
      const bot = {
        id,
        ownerId: user.id,
        bossId: spec.id,
        mode: 'attack',
        spawnAt: now() + 5000,
        arrived: false,
        spawnX: [25, 75, 10, 50, 90].find((x) => !current().some((b) => b.spawnX === x)) ?? 50,
        entrance: 'classic',
        q: spec.sequence[0],
        e: spec.sequence[1],
        user: { id, display_name: spec.name },
      };
      sceneBots.set(id, bot);
    } else if (input.action !== 'list') {
      const bot = sceneBots.get(input.id);
      if (!bot?.bossId || bot.ownerId !== user.id)
        throw new HttpError(403, 'BOSS_NOT_OWNED', '只能調整自己加入的Boss');
      if (input.action === 'remove') removeBot(bot.id);
      else if (visitors.has(bot.id)) combat.reset(visitors.get(bot.id), now());
    }
    return {
      selfId: user.id,
      limit: expanded || arenaOptions.training ? 1 : lobbyLimits.bosses,
      catalog: bossCatalog.map(({ sequence, speed, ...spec }) => spec),
      bosses: current().map(({ user, ...b }) => ({ ...b, name: user.display_name })),
    };
  }
  function training(user, action, entrance) {
    if (!arenaOptions.training) throw new HttpError(403, 'TRAINING_ONLY', '僅限訓練場');
    const self = enter(user, entrance);
    if (action === 'reset') {
      for (const actor of visitors.values()) {
        if (actor.controlledBoss) playerBoss.reset(actor);
        else combat.reset(actor, now());
        actor.energy = combatRules.energy.lobbyMaximum;
        actor.lastAttacks = {};
        actor.attackEffectReadyAt = {};
        actor.kda = { kills: 0, deaths: 0, assists: 0 };
      }
      botDriver.clear();
      attacks.length = 0;
    }
    if (['refill', 'reset'].includes(action)) {
      self.energy = combatRules.energy.lobbyMaximum;
      if (self.controlledBoss) self.bossCharge = 100;
    }
    if (action === 'replay' || action === 'settings') self.teleportId++;
    return view(user);
  }
  function leaveArenaRoom(user) {
    arena.finish(now(), visitors);
    if (arena.active(user.id) && visitors.has(user.id)) {
      const matchId = arena.view(visitors).match.id;
      arena.command(user, { action: 'leave', matchId }, visitors, combat.reset);
    }
    visitors.delete(user.id);
    arena.view(visitors);
  }
  return {
    controlBoss,
    bosses,
    training,
    bots,
    leaveArenaRoom,
    hasActiveArenaPlayer: arena.active,
    arena: arenaCommand,
    view,
    move,
    attack,
    emote,
    barrage,
    mediaAudience,
    rename,
    clearExpression,
    changeBackground,
    teleport,
  };
}

module.exports = { createLobby };
