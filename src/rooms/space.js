const { attackKind } = require('./attack-kind');
const {
  selectAttackTargets,
  equationAim,
  validAttackAim,
  closestMimicTarget,
} = require('./attack-targets');
const combatRules = require('../../public/shared/scene-rules.json');
const energy = require('./scene-energy');
const { versionedAsset } = require('../http/asset-version');
const { HttpError } = require('../http/errors');
const { randomBytes } = require('node:crypto');
const { createBotDriver } = require('./scene-bots');
const { builtinCharacters } = require('../profiles/appearance');
const { createSceneCombat, authorSpeed } = require('./scene-combat');
const { createAttackTimeline } = require('./attack-timeline');
const { mineProjection } = require('./fur-mines');
const { createFrenzyDriver } = require('./frenzy-driver');
const {
  sceneWalk,
  sceneWalkWithSpeed,
  passageTarget,
  validPassage,
  isSceneEdge,
  sceneEdgeTarget,
} = require('../../frontend/src/engines/scene-path.js');

// Ephemeral room-local movement. Weak keys prevent positions leaking across a
// deleted/recreated room code; this never mutates gameplay or history versions.
function createRoomSpace(
  now = () => Date.now(),
  random = Math.random,
  authorBonus = () => false,
  attackLoadout = () => null,
) {
  const eligibility = new WeakMap(),
    combat = createSceneCombat(random, (_id, actor) => eligibility.get(actor) === true, {
      cloneAppearance: (actor) => actor.mimicAppearance || actor.roomAppearance,
    }),
    attacks = new WeakMap();
  const spaces = new WeakMap();
  const botDrivers = new WeakMap();
  const timeline = createAttackTimeline(combat);
  const driveFrenzy = createFrenzyDriver();
  function advance(position, time, positions) {
    combat.advance(position, time);
    if (!position.health) return;
    const start = { x: position.x, y: position.y };
    const walkFrom = Math.max(position.at, position.immobileUntil || 0);
    let wrapped = false;
    const step = sceneWalkWithSpeed(
      position,
      { x: position.targetX, y: position.targetY },
      Math.max(0, time - walkFrom),
      position.passage,
      {
        slowMs: Math.max(0, (position.slowUntil || 0) - walkFrom),
        mineSlowMs: Math.max(0, (position.mineSlowUntil || 0) - walkFrom),
        strongSlowMs: Math.max(0, (position.strongSlowUntil || 0) - walkFrom),
        orangeSlowMs: Math.max(0, (position.orangeSlowUntil || 0) - walkFrom),
        bijuuSlowMs: Math.max(0, (position.bijuuSlowUntil || 0) - walkFrom),
        hasteMs: Math.max(0, (position.hasteUntil || 0) - walkFrom),
        speed: authorSpeed(position),
      },
    );
    position.x = step.x;
    energy.walk(position, step.walkedMs);
    position.y = step.y;
    if (step.crossed) position.wrapId = (position.wrapId || 0) + 1;
    for (const axis of ['x', 'y']) {
      const shift =
        position[axis] < 0 || position[axis] > 100 ? Math.floor(position[axis] / 100) * 100 : 0;
      if (shift) {
        wrapped = true;
        position[axis] -= shift;
        position['target' + axis.toUpperCase()] -= shift;
        position.wrapId = (position.wrapId || 0) + 1;
      }
    }
    position.at = time;
    combat.collect(
      position,
      wrapped || step.crossed ? undefined : start,
      positions.values(),
      time,
      Math.min(time, walkFrom),
    );
  }
  function reconcile(room, time) {
    let positions = spaces.get(room);
    if (!positions) spaces.set(room, (positions = new Map()));
    const members = room.players.filter((player) => !player.kicked);
    const active = new Set(members.map((player) => player.id));
    for (const id of positions.keys()) if (!active.has(id)) positions.delete(id);
    members.forEach((player, index) => {
      if (!positions.has(player.id)) {
        const x = index % 2 ? 88 : 12,
          y = 38 + Math.floor(index / 2) * 14;
        positions.set(player.id, {
          id: player.id,
          x,
          y,
          targetX: x,
          targetY: y,
          at: time,
          moveId: 0,
          facing: 'right',
        });
      }
      const position = positions.get(player.id);
      eligibility.set(position, !!authorBonus(player.id, room));
      position.roomAppearance = { name: player.name, image: scenePortrait(player) };
    });
    timeline.advance(attacks.get(room) || [], positions.values(), time, (position, at) =>
      advance(position, at, positions),
    );
    return positions;
  }
  function view(room, playerId, players = room.players, expressions = []) {
    const time = now(),
      positions = reconcile(room, time),
      current = new Map();
    driveFrenzy(
      [...positions.values()],
      time,
      (actor) => attackLoadout(actor.id, room),
      () => true,
      (a, b) => {
        const first = room.players.find((p) => p.id === a.id);
        const second = room.players.find((p) => p.id === b.id);
        return first?.team != null && first.team === second?.team;
      },
      (actor, target, slot, effect, by) =>
        act(
          room,
          actor.id,
          {
            action: 'attack',
            slot,
            aspectRatio: 1.6,
            requestId: 'frenzy-' + randomBytes(12).toString('hex'),
          },
          effect,
          'classic',
          { target, by },
        ),
      1.6,
    );
    let driver = botDrivers.get(room);
    if (!driver) botDrivers.set(room, (driver = createBotDriver(random)));
    driver.drive({
      time,
      positions,
      events: attacks.get(room) || [],
      bots: room.players
        .filter((p) => p.bot && !p.kicked)
        .map((p) => ({ id: p.id, mode: 'attack', q: 'barrage', e: 'beam', r: '' })),
      cast: (bot, slot) =>
        act(
          room,
          bot.id,
          {
            action: 'attack',
            slot,
            aspectRatio: 1.6,
            requestId: 'bot-' + randomBytes(12).toString('hex'),
          },
          bot[slot],
          'classic',
        ),
    });
    for (const event of expressions)
      if (event.at <= time && event.at + 5000 > time) current.set(event.playerId, event);
    return {
      attacks: (attacks.get(room) || []).filter((e) => e.until > time),
      selfId: playerId,
      serverNow: time,
      mines: mineProjection(positions.values(), playerId, time),
      visitors: players
        .filter((player) => positions.has(player.id) && !player.kicked)
        .flatMap((player) => {
          const position = positions.get(player.id);
          return [position, ...(position.shadowClones || [])].map((actor) => ({
            player,
            position: actor,
          }));
        })
        .map(({ player, position }) => {
          const expression = position.kind === 'clone' ? null : current.get(player.id);
          const appearance = position.cloneAppearance || position.mimicAppearance;
          const remainingMs = Math.ceil(
            sceneWalk(position, { x: position.targetX, y: position.targetY }, 0, position.passage)
              .remainingMs / authorSpeed(position),
          );
          return {
            ...combat.view(
              position,
              position.id === playerId,
              (position.owner || position).id === playerId,
            ),
            passage: position.passage || null,
            teleportId: position.teleportId || 0,
            teleportCost: 0,
            wrapId: position.wrapId || 0,
            id: position.id,
            name: appearance?.name ?? player.name,
            image: appearance?.image || scenePortrait(player),
            x: position.x,
            y: position.y,
            targetX: position.targetX,
            targetY: position.targetY,
            moveId: position.moveId,
            remainingMs,
            moving: remainingMs > 0,
            facing: position.facing,
            emote:
              expression && !position.mimicAppearance
                ? {
                    id: expression.id,
                    image: expression.image,
                    label: expression.label,
                    at: expression.at,
                    until: expression.at + 5000,
                  }
                : null,
            entrance: position.entrance || 'classic',
          };
        }),
    };
  }
  function scenePortrait(player) {
    return (
      player.avatar ||
      (player.bot
        ? builtinCharacters[4].expressions.neutral
        : versionedAsset('/assets/playful/game-quacks.svg'))
    );
  }
  function move(room, playerId, input, effect, entrance) {
    if (input?.passage !== undefined && input.passage !== null && !validPassage(input.passage))
      throw new HttpError(400, 'INVALID_MOVEMENT', '場景範圍不正確');
    if (input?.action) return act(room, playerId, input, effect, entrance);
    const edge = input && Object.hasOwn(input, 'edge');
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      (edge
        ? !isSceneEdge(input.edge) ||
          Object.keys(input).some((key) => !['code', 'edge', 'passage'].includes(key))
        : Object.keys(input).some((key) => !['code', 'x', 'y', 'passage'].includes(key)) ||
          ![input.x, input.y].every(
            (value) =>
              typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100,
          ))
    )
      throw new HttpError(400, 'INVALID_MOVEMENT', '目的地不正確');
    const time = now(),
      positions = reconcile(room, time),
      position = positions.get(playerId);
    if (!position) throw new HttpError(403, 'NOT_SEATED', '尚未加入此房間');
    combat.canMove(position, time);
    const target = edge ? sceneEdgeTarget(position, input.edge) : input;
    if (!target) throw new HttpError(409, 'SCENE_EDGE_UNAVAILABLE', '請先靠近可以穿越的場地邊界');
    if (target.x < position.x) position.facing = 'left';
    if (target.x > position.x) position.facing = 'right';
    setTarget(position, target, input.passage);
    position.moveId++;
  }
  function setTarget(position, target, passage) {
    position.passage = passage || null;
    const next = passageTarget(position, target, position.passage);
    position.targetX = next.x;
    position.targetY = next.y;
  }
  function act(room, playerId, input, effect, entrance, forced) {
    const time = now(),
      positions = reconcile(room, time),
      self = positions.get(playerId);
    if (!self) throw new HttpError(403, 'NOT_SEATED', '尚未加入此房間');
    combat.alive(self);
    if (input.action === 'solve-equation') {
      if (Object.keys(input).some((key) => !['code', 'action', 'id', 'answer'].includes(key)))
        throw new HttpError(400, 'INVALID_EQUATION_ANSWER', '操作不正確');
      combat.solveEquation(self, input.id, input.answer, time);
      return;
    }
    self.entrance = entrance || self.entrance || 'classic';
    if (
      !['step', 'teleport', 'attack'].includes(input.action) ||
      Object.keys(input).some(
        (k) =>
          ![
            'code',
            'action',
            'dx',
            'dy',
            'slot',
            'aspectRatio',
            'aim',
            'requestId',
            'entrance',
            'passage',
          ].includes(k),
      )
    )
      throw new HttpError(400, 'INVALID_MOVEMENT', '操作不正確');
    if (input.action === 'step') {
      combat.canMove(self, time);
      if (
        ![input.dx, input.dy].every(
          (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1,
        ) ||
        (!input.dx && !input.dy)
      )
        throw new HttpError(400, 'INVALID_MOVEMENT', '方向不正確');
      setTarget(self, { x: self.x + input.dx * 5, y: self.y + input.dy * 5 }, input.passage);
      if (input.dx) self.facing = input.dx < 0 ? 'left' : 'right';
      self.moveId++;
      return;
    }
    if (input.action === 'teleport') {
      combat.canTeleport(self, time);
      if (self.teleportedAt !== undefined && time - self.teleportedAt < 1000)
        throw new HttpError(429, 'TELEPORT_COOLDOWN', '瞬移冷卻中');
      self.teleportedAt = time;
      self.x = self.targetX = (self.x + 20 + random() * 60) % 100;
      self.y = self.targetY = 15 + random() * 75;
      self.teleportId = (self.teleportId || 0) + 1;
      self.entrance = entrance || 'classic';
      self.moveId++;
      return;
    }
    if (
      !['q', 'w', 'e', 'r'].includes(input.slot) ||
      (input.aim !== undefined && !validAttackAim(input.aim)) ||
      !Number.isFinite(input.aspectRatio) ||
      input.aspectRatio < 0.2 ||
      input.aspectRatio > 5 ||
      !/^[a-zA-Z0-9-]{8,80}$/.test(input.requestId || '')
    )
      throw new HttpError(400, 'INVALID_ATTACK', '攻擊操作不正確');
    self.receipts ||= new Map();
    for (const [id, at] of self.receipts) if (time - at > 60000) self.receipts.delete(id);
    if (self.receipts.has(input.requestId)) return;
    if (time < energy.attackReadyAt(self, input.slot, effect))
      throw new HttpError(429, 'ATTACK_COOLDOWN', '攻擊冷卻中');
    if (input.slot === 'w' && !effect)
      throw new HttpError(409, 'NO_ATTACK_LOADOUT', '請先配裝 W 鍵普通招式');
    energy.check(self, input.slot, effect);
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
    const actors = combat
      .targets(positions.values())
      .filter(
        (actor) =>
          !room.players.find((p) => p.id === playerId)?.bot ||
          !room.players.find((p) => p.id === (actor.ownerId || actor.id))?.bot,
      );
    const targets = forced
      ? [forced.target]
      : aim
        ? []
        : selectAttackTargets(self, actors, effect, input.aspectRatio);
    combat.canCast(self, time, !!forced);
    if (
      (attacks.get(room) || []).filter(
        (event) =>
          event.until > time &&
          !(event.head && event.fromId === playerId && effect.startsWith('shaohua_devour')),
      ).length >= 40
    )
      throw new HttpError(429, 'ATTACK_SCENE_BUSY', '場景特效較多，請稍候再試');
    const target = targets[0] || ((aim || hook || mines) && self);
    if (!target) throw new HttpError(409, 'NO_ATTACK_TARGET', '攻擊範圍內沒有其他玩家');
    const toId = target.id;
    const defensive = target === self && !equation && !takeover && !utility && kind !== 'susanoo';
    energy.spend(self, input.slot);
    const reflection = attackKind(effect) === 'crystal_reflection';
    const archangel = kind === 'archangel_breath';
    const mimic = kind === 'nicoco_mimic';
    const clone = kind === 'shadow_clones';
    const hit =
      defensive && !reflection && !archangel && !mimic && !clone
        ? combat.protect(self, time, effect)
        : { damage: 0, critical: false };
    const events = (attacks.get(room) || []).filter(
      (e) =>
        e.until > time && !(e.head && e.fromId === playerId && effect.startsWith('shaohua_devour')),
    );
    const event = {
      id: randomBytes(12).toString('hex'),
      slot: input.slot,
      effect,
      fromId: playerId,
      toId,
      fromName: room.players.find((p) => p.id === playerId).name,
      toName: target.name || room.players.find((p) => p.id === toId)?.name || '',
      fromX: self.x,
      fromY: self.y,
      toX: aim?.x ?? target.x,
      toY: aim?.y ?? target.y,
      ...hit,
      aspectRatio: input.aspectRatio,
      at: time,
      until: time + (archangel ? combatRules.archangelBreath.seconds * 1000 + 300 : 1800),
    };
    const copy = mimic ? closestMimicTarget(self, positions.values(), input.aspectRatio) : null;
    const copyPlayer = copy && room.players.find((player) => player.id === copy.id);
    combat.cast(
      self,
      effect,
      time,
      copyPlayer
        ? copy.mimicAppearance || { name: copyPlayer.name, image: scenePortrait(copyPlayer) }
        : undefined,
    );
    if (reflection) timeline.armReflection(event, self);
    else if (!defensive || clone)
      timeline.prepare(
        event,
        self,
        targets,
        equation || takeover || utility
          ? actors
          : attackKind(effect) === 'bijuu_beam'
            ? combat.targets(positions.values())
            : targets,
        forced?.by,
      );
    events.push(event);
    attacks.set(room, events.slice(-40));
    energy.recordAttack(self, input.slot, effect, time);
    self.receipts.set(input.requestId, time);
  }
  function rebind(previous, next) {
    if (previous.code !== next.code) throw Error('Cannot rebind another room');
    for (const registry of [spaces, attacks, botDrivers]) {
      if (registry.has(previous)) registry.set(next, registry.get(previous));
      registry.delete(previous);
    }
  }
  function needsFastUpdates(room) {
    const events = attacks.get(room);
    return (
      (!!events && timeline.needsFastUpdates(events, now())) ||
      [...(spaces.get(room)?.values() || [])].some((actor) => actor.mineGroups?.length)
    );
  }
  return { view, move, rebind, needsFastUpdates };
}
module.exports = { createRoomSpace };
