import { readPickupEffects, type PickupEffects } from './lobby-pickups';
import { readBossPassive, type BossPassive } from './boss-passives';
import { readSceneCosmetics, type SceneCosmetics } from './scene-cosmetics';
import {
  readArenaRooms,
  readArchetype,
  readLobbyArena,
  type ArenaArchetype,
  type LobbyArena,
} from './lobby-arena';
import sceneRules from '../../../public/shared/scene-rules.json';
import bossAbilities from '../../../public/shared/boss-abilities.json';
import sealParts from '../../../public/shared/boss-seal-parts.json';

export type SceneBossPart = {
  id: string;
  part: string;
  x: number;
  y: number;
  health: number;
  maxHealth: number;
  lifeId: number;
  blinkId: number;
};

function readBossParts(value: unknown, bossId: string): SceneBossPart[] {
  const entries = array(value)
    .slice(0, sealParts.length)
    .map((entry) => record(entry));
  return sealParts.flatMap(({ id }) => {
    const part = entries.find((candidate) => candidate.part === id);
    return part &&
      part.id === bossId + ':seal:' + id &&
      finite(part.x) &&
      part.x >= 0 &&
      part.x <= 100 &&
      finite(part.y) &&
      part.y >= 0 &&
      part.y <= 100 &&
      finite(part.maxHealth) &&
      part.maxHealth >= 1 &&
      finite(part.lifeId) &&
      Number.isSafeInteger(part.lifeId) &&
      part.lifeId > 0 &&
      finite(part.health) &&
      part.health >= 1 &&
      part.health <= part.maxHealth
      ? [
          {
            id: part.id,
            part: id,
            x: part.x,
            y: part.y,
            health: part.health,
            maxHealth: part.maxHealth,
            lifeId: part.lifeId,
            blinkId:
              finite(part.blinkId) && Number.isSafeInteger(part.blinkId) && part.blinkId > 0
                ? part.blinkId
                : 0,
          },
        ]
      : [];
  });
}
import attackEffects from '../../../public/shared/attack-effects.json';

import { attackArtworkKind, isReflectableAttack } from '../services/attack-variants.js';
import attackTiming from '../../../public/shared/attack-timing.json';
import combatRules from '../../../public/shared/scene-rules.json';
import { validPassage, type Passage } from '../engines/scene-path.js';
import backgrounds from '../../../public/shared/lobby-backgrounds.json';
import { readBarrages, type BarrageEvent } from './social';
import { array, record, text } from '../services/validation';
import { isGameType, type GameType } from './room';
import { readPingContext, type PingContext } from './pings';
import { isEntranceEffect, type EntranceEffectId } from '../services/entrance-effects';

const { windowMs, travelMs, settleMs } = combatRules.crystalReflection;
const reflectionLifetime = windowMs + travelMs + settleMs;
const summonEffects = new Set(
  attackEffects.filter((entry) => 'summonStyle' in entry).map((entry) => entry.id),
);

export interface PublicRoom {
  code: string;
  name: string;
  type: GameType;
  phase: string;
  playMode?: 'oracle' | 'unselected';
  playerCount: number;
  maxPlayers: number;
  seated: boolean;
  kicked: boolean;
  joinable: boolean;
  watchable: boolean;
}
export interface LobbyEmote {
  id: string;
  image: string;
  label: string;
  at: number;
  until: number;
  sound?: { url: string; durationMs: number };
}
export interface SceneCombatStatus {
  authorBonus: boolean;
  guanyin: boolean;
  excalibur: boolean;
  shield: 'none' | 'full' | 'residual';
  guardEnergy?: number;
  regenerating: boolean;
  regenWaitMs: number;
  paralysisMs?: number;
  regenBlockedMs?: number;
  sealedMs?: number;
  teleportBlockedMs?: number;
  ordinaryDotMs?: number;
  amaterasuMs?: number;
  regenPerSecond: number;
}
export interface SceneEquationPuzzle {
  id: string;
  prompt: string;
  options: number[];
  rejectedOptions: number[];
}
export interface LobbyVisitor {
  bossPassive?: BossPassive;
  cosmetics?: SceneCosmetics;
  cosmeticWalk?: boolean;
  mountSpeedMultiplier?: number;
  bossArrivalAt?: number;
  bossBlessingMs?: number;
  frenzyMs?: number;
  identityHint?: 'original' | 'clone' | 'disguise';
  teleportCost?: number;
  bossId?: string;
  controlledBoss?: boolean;
  bossCastUntil?: number;
  bossReadyAt?: number;
  bossRReadyAt?: number;
  bossLoadout?: { q: string; w: string; e: string; r: string };
  bossDisguised?: boolean;
  bossPhase?: number;
  bossParts?: SceneBossPart[];
  bossPhaseLockMs?: number;
  bossControlImmuneMs?: number;
  bossAilments?: {
    type: 'armor' | 'healing' | 'recovery' | 'dimension' | 'stone';
    percent: number;
    remainingMs: number;
  }[];
  bearCompanion?: { index: number; remainingMs: number; lastDrain: number };
  bossIntent?: { effect: string; until: number; ultimate?: boolean; attackRate?: number } | null;
  concealed?: boolean;
  heroFlightUntil?: number;
  sealedUntil?: number;
  blackoutUntil?: number;
  kissedUntil?: number;
  equationLocked?: boolean;
  equation?: SceneEquationPuzzle;
  summon?: { effect: string; until: number; remainingMs: number };
  teleportBlockedUntil?: number;
  energy?: number;
  energyMaximum?: number;
  ultimateCost?: number;
  shieldHealth?: number;
  archetype?: ArenaArchetype | null;
  hazardKind?: 'mud' | 'embers' | null;
  pickupEffects?: PickupEffects;
  combatStatus?: SceneCombatStatus;
  severed?: boolean;
  immobileUntil?: number;
  guardFullMs?: number;
  guardMs?: number;
  slowMs?: number;
  slowMultiplier?: number;
  hasteMs?: number;
  knockback?: {
    id: string;
    fromX: number;
    fromY: number;
    at: number;
    durationMs?: number;
    vertical?: boolean;
  } | null;
  dotPulse?: {
    id: string;
    damage: number;
    critical: boolean;
    weakened?: boolean;
    at: number;
  } | null;
  fragment?: {
    id: string;
    x: number;
    y: number;
    health: number;
    maxHealth: number;
    stealable?: boolean;
  } | null;
  kda?: { kills: number; deaths: number; assists: number };
  passage?: Passage | null;
  health?: number;
  maxHealth?: number;
  respawnAt?: number;
  respawnRemainingMs?: number;
  bossTombstoneRemainingMs?: number;
  id: string;
  name: string;
  image: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  moveId: number;
  teleportId: number;
  wrapId: number;
  remainingMs: number;
  moving: boolean;
  facing: 'left' | 'right';
  emote: LobbyEmote | null;
  entrance: EntranceEffectId;
}
export interface LobbyAttackHit {
  blocked?: boolean;
  weakened?: boolean;
  coverImpact?: { x: number; y: number };
  reflectionIndex?: number;
  reflectedEffect?: string;
  reflectedBossEffect?: string;
  reflectedBossPhase?: number;
  reflectedBossStrike?: number;
  reflectedPhase?: string;
  aimX?: number;
  aimY?: number;
  phase?: string;
  delayMs?: number;
  pending?: boolean;
  missed?: boolean;
  toId: string;
  toX: number;
  toY: number;
  damage: number;
  critical: boolean;
}
export interface LobbyAttack {
  copiedBoss?: boolean;
  bossPhase?: number;
  bearIndex?: number;
  bossAttackRate?: number;
  cancelled?: boolean;
  head?: AttackHead;
  rays?: { x: number; y: number }[];
  ageMs?: number;
  hits?: LobbyAttackHit[];
  aspectRatio?: number;
  damage?: number;
  critical?: boolean;
  weakened?: boolean;
  effect: string;
  slot: 'q' | 'w' | 'e' | 'r';
  id: string;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  at: number;
  until: number;
}
export interface AttackHead {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  at: number;
  contactAt: number;
  biteAt: number;
  finished: boolean;
  cancelled: boolean;
  exploded?: boolean;
}
export type SceneMine = {
  copiedBoss?: boolean;
  id: string;
  x: number;
  y: number;
  aspectRatio: number;
  effect: 'green_fur_mines' | 'green_fur_mines_alt';
  phase: 'armed' | 'warning' | 'burst';
  elapsedMs: number;
};
export interface LobbySnapshot {
  mines?: SceneMine[];
  botArrivals?: { id: string; name: string; at: number; spawnAt: number }[];
  bossArrivals?: { id: string; name: string; at: number; spawnAt: number; x: number; y: number }[];
  arena?: LobbyArena | null;
  arenaRoom?: { currentId: string | null; rooms: { id: string; name: string; count: number }[] };
  attacks: LobbyAttack[];
  background: { id: string; changedAt: number; nextChangeAt: number };
  barrages: BarrageEvent[];
  selfId: string;
  serverNow: number;
  visitors: LobbyVisitor[];
  pingContext: PingContext | null;
}
export interface LobbyExpression {
  expression: string;
  image: string;
  label: string;
}
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const coordinate = (value: unknown): value is number => finite(value) && value >= 0 && value <= 100;
const counter = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : 0;
export function readPublicRooms(value: unknown): PublicRoom[] {
  return array(record(value).rooms).map((value) => {
    const row = record(value);
    if (
      !/^[a-f0-9]{6}$/i.test(text(row.code)) ||
      !isGameType(row.type) ||
      !text(row.name) ||
      !text(row.phase) ||
      !Number.isSafeInteger(row.playerCount) ||
      Number(row.playerCount) < 0 ||
      !Number.isSafeInteger(row.maxPlayers) ||
      Number(row.maxPlayers) < 1 ||
      !['seated', 'kicked', 'joinable'].every((key) => typeof row[key] === 'boolean')
    )
      throw Error('房間列表資料格式不正確。');
    return {
      code: text(row.code).toUpperCase(),
      type: row.type,
      ...(row.type === 'draw' && (row.playMode === 'oracle' || row.playMode === 'unselected')
        ? { playMode: row.playMode }
        : {}),
      name: text(row.name),
      phase: text(row.phase),
      playerCount: Number(row.playerCount),
      maxPlayers: Number(row.maxPlayers),
      seated: row.seated === true,
      kicked: row.kicked === true,
      joinable: row.joinable === true,
      watchable: row.watchable === true,
    };
  });
}
function readEnergyMaximum(value: unknown) {
  return value === sceneRules.energy.lobbyMaximum || value === sceneRules.energy.lobbyUltimateCost
    ? value
    : sceneRules.energy.maximum;
}
function readMines(value: unknown): SceneMine[] {
  return array(value).flatMap((entry) => {
    const mine = record(entry);
    if (
      !text(mine.id) ||
      !coordinate(mine.x) ||
      !coordinate(mine.y) ||
      !finite(mine.aspectRatio) ||
      mine.aspectRatio < 0.2 ||
      mine.aspectRatio > 5 ||
      (mine.effect !== 'green_fur_mines' && mine.effect !== 'green_fur_mines_alt') ||
      (mine.phase !== 'armed' && mine.phase !== 'warning' && mine.phase !== 'burst') ||
      !finite(mine.elapsedMs) ||
      mine.elapsedMs < 0 ||
      mine.elapsedMs > 1000
    )
      return [];
    return [
      {
        id: text(mine.id),
        x: mine.x,
        y: mine.y,
        aspectRatio: mine.aspectRatio,
        effect: mine.effect,
        ...(mine.copiedBoss === true ? { copiedBoss: true } : {}),
        phase: mine.phase,
        elapsedMs: mine.elapsedMs,
      },
    ];
  });
}
// Some attacks may roll one more hit after their regular schedule. The scene must
// accept it, otherwise a single lucky roll rejects the whole lobby view (#496).
function attackStages(kind: string): (string | number)[][] {
  const stages: (string | number)[][] = attackTiming[kind as keyof typeof attackTiming] || [];
  const { effects, delayMs, weight, phase } = combatRules.extraHit;
  return effects.includes(kind) && stages.length
    ? [...stages, [Number(stages.at(-1)![0]) + delayMs, weight, phase]]
    : stages;
}
export function readLobbySnapshot(value: unknown): LobbySnapshot {
  const row = record(value);
  if (!text(row.selfId) || !finite(row.serverNow)) throw Error('大廳身分資料格式不正確。');
  const visitors = array(row.visitors).map<LobbyVisitor>((value) => {
    const item = record(value);
    if (
      !text(item.id) ||
      !text(item.name) ||
      !text(item.image) ||
      ![item.x, item.y].every(coordinate) ||
      ![item.targetX, item.targetY].every((v) => finite(v) && v >= -5 && v <= 105) ||
      !Number.isSafeInteger(item.moveId) ||
      Number(item.moveId) < 0 ||
      !finite(item.remainingMs) ||
      item.remainingMs < 0 ||
      typeof item.moving !== 'boolean' ||
      !['left', 'right'].includes(text(item.facing))
    )
      throw Error('大廳角色資料格式不正確。');
    let emote: LobbyEmote | null = null;
    if (item.emote) {
      const entry = record(item.emote);
      if (
        !text(entry.id) ||
        !text(entry.image) ||
        !text(entry.label) ||
        !finite(entry.at) ||
        !finite(entry.until) ||
        entry.until <= entry.at
      )
        throw Error('大廳表情資料格式不正確。');
      const sound = entry.sound ? record(entry.sound) : null;
      if (
        sound &&
        (!text(sound.url) ||
          !finite(sound.durationMs) ||
          sound.durationMs <= 0 ||
          sound.durationMs > 10000)
      )
        throw Error('大廳音效資料格式不正確。');
      emote = {
        id: text(entry.id),
        image: text(entry.image),
        label: text(entry.label),
        at: entry.at,
        until: entry.until,
        ...(sound ? { sound: { url: text(sound.url), durationMs: Number(sound.durationMs) } } : {}),
      };
    }
    return {
      ...(item.archetype !== undefined ? { archetype: readArchetype(item.archetype) } : {}),
      ...(item.hazardKind !== undefined
        ? {
            hazardKind: (() => {
              if (![null, 'mud', 'embers'].includes(item.hazardKind as null | 'mud' | 'embers'))
                throw Error('陷阱狀態不正確。');
              return item.hazardKind as null | 'mud' | 'embers';
            })(),
          }
        : {}),
      ...(item.pickupEffects !== undefined
        ? { pickupEffects: readPickupEffects(item.pickupEffects) }
        : {}),
      kda: {
        kills: counter(item.kda && record(item.kda).kills),
        deaths: counter(item.kda && record(item.kda).deaths),
        assists: counter(item.kda && record(item.kda).assists),
      },
      slowMultiplier: [0.5, 0.6, 0.7, 0.75, 0.8].includes(Number(item.slowMultiplier))
        ? Number(item.slowMultiplier)
        : 0.8,
      immobileUntil: finite(item.immobileUntil) ? item.immobileUntil : 0,
      guardFullMs: Math.min(5000, counter(item.guardFullMs)),
      guardMs: Math.min(5000, counter(item.guardMs)),
      concealed: item.concealed === true,
      slowMs: counter(item.slowMs),
      hasteMs: counter(item.hasteMs),
      severed: item.severed === true,
      fragment: (() => {
        if (!item.fragment) return null;
        const part = record(item.fragment);
        if (
          !text(part.id) ||
          !coordinate(part.x) ||
          !coordinate(part.y) ||
          !finite(part.health) ||
          !finite(part.maxHealth) ||
          part.health <= 0 ||
          part.health > part.maxHealth
        )
          throw Error('下半身資料格式不正確。');
        return {
          id: text(part.id),
          x: part.x,
          y: part.y,
          health: part.health,
          maxHealth: part.maxHealth,
          ...(part.stealable === true ? { stealable: true } : {}),
        };
      })(),
      knockback: (() => {
        if (!item.knockback) return null;
        const pulse = record(item.knockback);
        if (
          !text(pulse.id) ||
          !coordinate(pulse.fromX) ||
          !coordinate(pulse.fromY) ||
          !finite(pulse.at)
        )
          throw Error('擊飛資料格式不正確。');
        return {
          id: text(pulse.id),
          fromX: pulse.fromX,
          fromY: pulse.fromY,
          at: pulse.at,
          ...(pulse.durationMs === 1000 && pulse.vertical === true
            ? { durationMs: 1000, vertical: true }
            : {}),
        };
      })(),
      dotPulse: (() => {
        if (!item.dotPulse) return null;
        const pulse = record(item.dotPulse);
        if (
          !text(pulse.id) ||
          !Number.isSafeInteger(pulse.damage) ||
          Number(pulse.damage) < 0 ||
          !finite(pulse.at) ||
          typeof pulse.critical !== 'boolean'
        )
          throw Error('持續傷害資料格式不正確。');
        return {
          id: text(pulse.id),
          damage: Number(pulse.damage),
          critical: pulse.critical,
          ...(pulse.weakened === true && { weakened: true }),
          at: pulse.at,
        };
      })(),
      passage: validPassage(item.passage) ? item.passage : null,
      bossTombstoneRemainingMs: finite(item.bossTombstoneUntil)
        ? Math.max(0, Math.min(3000, item.bossTombstoneUntil - Number(row.serverNow)))
        : 0,
      respawnRemainingMs: finite(item.respawnAt)
        ? Math.max(0, item.respawnAt - Number(row.serverNow))
        : 0,
      combatStatus: (() => {
        if (item.combatStatus === undefined) return undefined;
        const status = record(item.combatStatus);
        if (
          !['authorBonus', 'guanyin', 'excalibur', 'regenerating'].every(
            (key) => typeof status[key] === 'boolean',
          ) ||
          !['none', 'full', 'residual'].includes(text(status.shield)) ||
          !finite(status.regenWaitMs) ||
          status.regenWaitMs < 0 ||
          status.regenWaitMs > 5000 ||
          (status.regenBlockedMs !== undefined &&
            (!finite(status.regenBlockedMs) ||
              status.regenBlockedMs < 0 ||
              status.regenBlockedMs > 5000)) ||
          (status.sealedMs !== undefined &&
            (!finite(status.sealedMs) || status.sealedMs < 0 || status.sealedMs > 2000)) ||
          !Number.isSafeInteger(status.regenPerSecond) ||
          Number(status.regenPerSecond) <= 0
        )
          throw Error('自身戰鬥狀態格式不正確。');
        return {
          authorBonus: status.authorBonus === true,
          guanyin: status.guanyin === true,
          excalibur: status.excalibur === true,
          shield: status.shield as SceneCombatStatus['shield'],
          guardEnergy: finite(status.guardEnergy) ? Math.max(0, status.guardEnergy) : 0,
          regenerating: status.regenerating === true,
          regenWaitMs: status.regenWaitMs,
          paralysisMs: finite(status.paralysisMs) ? Math.max(0, status.paralysisMs) : 0,
          regenBlockedMs: Number(status.regenBlockedMs || 0),
          sealedMs: Number(status.sealedMs || 0),
          teleportBlockedMs: Math.min(1000, counter(status.teleportBlockedMs)),
          ordinaryDotMs: Math.min(2000, counter(status.ordinaryDotMs)),
          amaterasuMs: Math.min(2000, counter(status.amaterasuMs)),
          regenPerSecond: Number(status.regenPerSecond),
        };
      })(),
      energy: finite(item.energy)
        ? Math.max(0, Math.min(readEnergyMaximum(item.energyMaximum), item.energy))
        : 0,
      energyMaximum: readEnergyMaximum(item.energyMaximum),
      ultimateCost:
        finite(item.ultimateCost) && item.ultimateCost > 0
          ? Math.min(item.ultimateCost, readEnergyMaximum(item.energyMaximum))
          : readEnergyMaximum(item.energyMaximum),
      shieldHealth: finite(item.shieldHealth) ? Math.max(0, item.shieldHealth) : 0,
      health: finite(item.health) ? item.health : undefined,
      bossArrivalAt: finite(item.bossArrivalAt) ? item.bossArrivalAt : 0,
      teleportCost: finite(item.teleportCost)
        ? Math.max(0, Math.min(combatRules.energy.lobbyTeleportCost, item.teleportCost))
        : combatRules.energy.lobbyTeleportCost,
      frenzyMs: Math.min(2000, counter(item.frenzyMs)),
      bossBlessingMs: finite(item.bossBlessingMs)
        ? Math.max(0, Math.min(15000, item.bossBlessingMs))
        : 0,
      heroFlightUntil: finite(item.heroFlightUntil) ? item.heroFlightUntil : 0,
      sealedUntil: finite(item.sealedUntil) ? item.sealedUntil : 0,
      ...(finite(item.blackoutUntil) ? { blackoutUntil: item.blackoutUntil } : {}),
      ...(finite(item.kissedUntil) && item.kissedUntil > Number(row.serverNow)
        ? { kissedUntil: item.kissedUntil }
        : {}),
      ...(item.equationLocked === true ? { equationLocked: true } : {}),
      ...(item.id === row.selfId && item.equation
        ? (() => {
            const { id, prompt, options, rejectedOptions } = record(item.equation);
            return typeof id === 'string' &&
              id.length <= 80 &&
              typeof prompt === 'string' &&
              prompt.length <= 80 &&
              Array.isArray(options) &&
              options.length === 5 &&
              options.every(Number.isSafeInteger) &&
              new Set(options).size === 5 &&
              Array.isArray(rejectedOptions) &&
              rejectedOptions.length <= 4 &&
              rejectedOptions.every((value) => options.includes(value))
              ? {
                  equation: {
                    id,
                    prompt,
                    options: options.map(Number),
                    rejectedOptions: rejectedOptions.map(Number),
                  },
                }
              : {};
          })()
        : {}),
      ...(() => {
        if (item.summon === undefined) return {};
        const summon = record(item.summon);
        const { effect, until, remainingMs } = summon;
        return typeof effect === 'string' &&
          summonEffects.has(effect) &&
          finite(until) &&
          finite(remainingMs) &&
          remainingMs > 0 &&
          remainingMs <= 5000
          ? { summon: { effect, until, remainingMs } }
          : {};
      })(),
      teleportBlockedUntil: finite(item.teleportBlockedUntil) ? item.teleportBlockedUntil : 0,
      maxHealth: finite(item.maxHealth) ? item.maxHealth : undefined,
      respawnAt: finite(item.respawnAt) ? item.respawnAt : undefined,
      id: text(item.id),
      name: text(item.name),
      image: text(item.image),
      ...(item.identityHint === 'original' ||
      item.identityHint === 'clone' ||
      item.identityHint === 'disguise'
        ? { identityHint: item.identityHint }
        : {}),
      ...(item.cosmetics ? { cosmetics: readSceneCosmetics(item.cosmetics) } : {}),
      ...(item.cosmeticWalk === true ? { cosmeticWalk: true } : {}),
      ...(typeof item.mountSpeedMultiplier === 'number' &&
      item.mountSpeedMultiplier >= 1 &&
      item.mountSpeedMultiplier <= 1.2
        ? { mountSpeedMultiplier: item.mountSpeedMultiplier }
        : {}),
      ...(typeof item.bossId === 'string' ? { bossId: item.bossId } : {}),
      ...(typeof item.bossId === 'string'
        ? {
            ...(item.controlledBoss === true
              ? {
                  controlledBoss: true,
                  bossCastUntil: finite(item.bossCastUntil) ? item.bossCastUntil : 0,
                  bossReadyAt: finite(item.bossReadyAt) ? item.bossReadyAt : 0,
                  bossRReadyAt: finite(item.bossRReadyAt) ? item.bossRReadyAt : 0,
                  bossLoadout: {
                    q: text(record(item.bossLoadout).q),
                    w: text(record(item.bossLoadout).w),
                    e: text(record(item.bossLoadout).e),
                    r: text(record(item.bossLoadout).r),
                  },
                }
              : {}),
            bossPhase: [1, 2, 3].includes(Number(item.bossPhase)) ? Number(item.bossPhase) : 1,
            ...(item.bossDisguised === true ? { bossDisguised: true } : {}),
            ...(item.bossId === 'sealed-titan' && item.bossPhase === 1
              ? { bossParts: readBossParts(item.bossParts, text(item.id)) }
              : {}),
            ...(item.bossPassive !== undefined
              ? {
                  bossPassive: readBossPassive(
                    item.bossPassive,
                    item.bossId,
                    Number(row.serverNow),
                  ),
                }
              : {}),
            bossPhaseLockMs: finite(item.bossPhaseLockMs)
              ? Math.max(0, Math.min(2000, item.bossPhaseLockMs))
              : 0,
            ...(finite(item.bossControlImmuneMs) && item.bossControlImmuneMs > 0
              ? { bossControlImmuneMs: Math.min(5000, item.bossControlImmuneMs) }
              : {}),
          }
        : {}),
      ...(item.bossAilments !== undefined
        ? {
            bossAilments: array(item.bossAilments)
              .map((value) => {
                const entry = record(value);
                if (
                  !['armor', 'healing', 'recovery', 'dimension', 'stone'].includes(
                    String(entry.type),
                  ) ||
                  !finite(entry.percent) ||
                  entry.percent <= 0 ||
                  entry.percent > 50 ||
                  !finite(entry.remainingMs) ||
                  entry.remainingMs <= 0 ||
                  entry.remainingMs > 3000
                )
                  throw Error('Boss狀態資料格式不正確。');
                return {
                  type: entry.type as NonNullable<LobbyVisitor['bossAilments']>[number]['type'],
                  percent: entry.percent,
                  remainingMs: entry.remainingMs,
                };
              })
              .slice(0, 5),
          }
        : {}),
      ...(item.bearCompanion !== undefined
        ? {
            bearCompanion: (() => {
              const b = record(item.bearCompanion);
              if (
                !Number.isSafeInteger(b.index) ||
                Number(b.index) < 0 ||
                Number(b.index) > 4 ||
                !finite(b.remainingMs) ||
                b.remainingMs <= 0 ||
                b.remainingMs > 3000 ||
                !finite(b.lastDrain) ||
                b.lastDrain < 0 ||
                b.lastDrain > 10
              )
                throw Error('彩虹熊附身資料格式不正確。');
              return { index: Number(b.index), remainingMs: b.remainingMs, lastDrain: b.lastDrain };
            })(),
          }
        : {}),
      bossIntent:
        item.bossIntent &&
        typeof item.bossIntent === 'object' &&
        finite((item.bossIntent as Record<string, unknown>).until)
          ? {
              effect: text((item.bossIntent as Record<string, unknown>).effect),
              until: Number((item.bossIntent as Record<string, unknown>).until),
              ...((item.bossIntent as Record<string, unknown>).ultimate === true
                ? { ultimate: true }
                : {}),
              ...([1.15, 1.3].includes(
                Number((item.bossIntent as Record<string, unknown>).attackRate),
              )
                ? { attackRate: Number((item.bossIntent as Record<string, unknown>).attackRate) }
                : {}),
            }
          : null,
      x: Number(item.x),
      y: Number(item.y),
      targetX: Number(item.targetX),
      targetY: Number(item.targetY),
      moveId: Number(item.moveId),
      wrapId:
        Number.isSafeInteger(item.wrapId) && Number(item.wrapId) >= 0 ? Number(item.wrapId) : 0,
      teleportId:
        Number.isSafeInteger(item.teleportId) && Number(item.teleportId) >= 0
          ? Number(item.teleportId)
          : 0,
      remainingMs: item.remainingMs,
      moving: item.moving,
      facing: item.facing as 'left' | 'right',
      emote,
      entrance: isEntranceEffect(item.entrance) ? item.entrance : 'classic',
    };
  });
  if (
    new Set(visitors.map((visitor) => visitor.id)).size !== visitors.length ||
    !visitors.some((visitor) => visitor.id === row.selfId)
  )
    throw Error('大廳角色身分不一致。');
  return {
    arena: readLobbyArena(row.arena),
    ...(row.mines !== undefined ? { mines: readMines(row.mines) } : {}),
    botArrivals: array(row.botArrivals || [])
      .slice(0, 5)
      .map((value) => {
        const a = record(value);
        if (
          !text(a.id) ||
          !text(a.name) ||
          !finite(a.at) ||
          !finite(a.spawnAt) ||
          a.spawnAt - a.at !== 3000
        )
          throw Error('機器人登場資料格式不正確。');
        return { id: text(a.id), name: text(a.name), at: a.at, spawnAt: a.spawnAt };
      }),
    bossArrivals: array(row.bossArrivals || [])
      .slice(0, 5)
      .map((value) => {
        const a = record(value);
        if (
          !text(a.id) ||
          !text(a.name) ||
          !finite(a.at) ||
          !finite(a.spawnAt) ||
          a.spawnAt - a.at !== 5000 ||
          !coordinate(a.x) ||
          !coordinate(a.y)
        )
          throw Error('Boss登場資料格式不正確。');
        return { id: text(a.id), name: text(a.name), at: a.at, spawnAt: a.spawnAt, x: a.x, y: a.y };
      }),
    ...(row.arenaRoom ? { arenaRoom: readArenaRooms(row.arenaRoom) } : {}),
    // Older lobby servers sent plain messages without the room event discriminator.
    barrages: readBarrages(
      array(row.barrages).map((value) => {
        const item = record(value);
        return item.kind === undefined ? { ...item, kind: 'barrage' } : item;
      }),
    ),
    attacks: array(row.attacks || [])
      .slice(-40)
      .map((value) => {
        const a = record(value);
        const kind = attackArtworkKind(text(a.effect));
        if (
          !['id', 'fromId', 'toId', 'fromName', 'toName'].every((k) => text(a[k])) ||
          ![a.fromX, a.fromY, a.toX, a.toY].every(coordinate) ||
          !finite(a.at) ||
          !finite(a.until) ||
          (a.bearIndex !== undefined &&
            (kind !== 'rainbow_bear' ||
              !Number.isSafeInteger(a.bearIndex) ||
              Number(a.bearIndex) < 0 ||
              Number(a.bearIndex) > 4)) ||
          (a.bossPhase !== undefined &&
            (!bossAbilities.some((s) => s.id === a.effect) ||
              ![1, 2, 3].includes(Number(a.bossPhase)))) ||
          !(bossAbilities.some((s) => s.id === a.effect)
            ? (a.bossAttackRate === undefined ||
                [1, 1.15, 1.3].includes(Number(a.bossAttackRate))) &&
              a.until - a.at === Math.ceil(4400 / (Number(a.bossAttackRate) || 1))
            : a.head && ['shaohua_devour', 'shaohua_devour_alt'].includes(String(a.effect))
              ? Number.isSafeInteger(a.until - a.at) && a.until > a.at
              : kind === 'susanoo'
                ? a.until - a.at === 5000
                : [1800, 4400].includes(a.until - a.at) ||
                  (kind === 'crystal_reflection' && a.until - a.at === reflectionLifetime) ||
                  (kind === 'archangel_breath' &&
                    a.until - a.at === combatRules.archangelBreath.seconds * 1000 + 300) ||
                  (kind === 'grappling_hook' &&
                    a.until - a.at === combatRules.utilitySkills.grappling_hook.travelMs + 450))
        )
          throw Error('大廳攻擊資料格式不正確。');
        return {
          cancelled: a.cancelled === true,
          ...(a.head !== undefined
            ? (() => {
                const h = record(a.head);
                if (
                  ![h.x, h.y, h.targetX, h.targetY].every(coordinate) ||
                  ![h.at, h.contactAt, h.biteAt].every(
                    (v) => Number.isSafeInteger(v) && Number(v) >= 0,
                  ) ||
                  typeof h.finished !== 'boolean' ||
                  typeof h.cancelled !== 'boolean' ||
                  !['shaohua_devour', 'shaohua_devour_alt'].includes(String(a.effect))
                )
                  throw Error('吞噬追蹤資料格式不正確。');
                return {
                  head: {
                    x: Number(h.x),
                    y: Number(h.y),
                    targetX: Number(h.targetX),
                    targetY: Number(h.targetY),
                    at: Number(h.at),
                    contactAt: Number(h.contactAt),
                    biteAt: Number(h.biteAt),
                    finished: h.finished,
                    cancelled: h.cancelled,
                    exploded: h.exploded === true,
                  },
                };
              })()
            : {}),
          ...(a.rays !== undefined
            ? (() => {
                if (kind !== 'bijuu_beam' || !Array.isArray(a.rays) || a.rays.length !== 3)
                  throw Error('尾獸玉射線資料格式不正確。');
                return {
                  rays: a.rays.map((value) => {
                    const ray = record(value);
                    if (!coordinate(ray.x) || !coordinate(ray.y))
                      throw Error('尾獸玉射線方向不正確。');
                    return { x: ray.x, y: ray.y };
                  }),
                };
              })()
            : {}),
          ...(a.hits !== undefined
            ? (() => {
                const stages = attackStages(kind);
                if (
                  !Array.isArray(a.hits) ||
                  a.hits.length > Math.min(160, Math.max(1, stages.length) * 32)
                )
                  throw Error('範圍攻擊資料格式不正確。');
                const hits = a.hits.map((value) => {
                  const hit = record(value);
                  const reflectedEffect = text(hit.reflectedEffect);
                  const reflectedBossEffect = text(hit.reflectedBossEffect);
                  const reflectedPhase = text(hit.reflectedPhase);
                  const reflectedKind = attackArtworkKind(reflectedEffect);
                  const hookWall =
                    kind === 'grappling_hook' &&
                    hit.phase === 'hook-wall' &&
                    hit.damage === 0 &&
                    hit.toId === a.fromId;
                  if (
                    !text(hit.toId) ||
                    (hit.toId === a.fromId && !hookWall) ||
                    ![hit.toX, hit.toY].every(coordinate) ||
                    !Number.isSafeInteger(hit.damage) ||
                    Number(hit.damage) < 0 ||
                    typeof hit.critical !== 'boolean' ||
                    ((hit.aimX !== undefined || hit.aimY !== undefined) &&
                      ![hit.aimX, hit.aimY].every(coordinate))
                  )
                    throw Error('範圍攻擊目標資料格式不正確。');
                  if (
                    (hit.reflectedEffect !== undefined || hit.reflectedPhase !== undefined) &&
                    (kind !== 'crystal_reflection' ||
                      hit.phase !== 'reflection' ||
                      !attackEffects.some((effect) => effect.id === reflectedEffect) ||
                      !isReflectableAttack(reflectedEffect) ||
                      !attackStages(reflectedKind).some((stage) => stage[2] === reflectedPhase))
                  )
                    throw Error('反彈招式資料格式不正確。');
                  if (
                    (hit.reflectedBossPhase !== undefined ||
                      hit.reflectedBossStrike !== undefined) &&
                    (!reflectedBossEffect ||
                      ![1, 2, 3].includes(Number(hit.reflectedBossPhase)) ||
                      !Number.isInteger(hit.reflectedBossStrike) ||
                      Number(hit.reflectedBossStrike) < 0 ||
                      Number(hit.reflectedBossStrike) > 2)
                  )
                    throw Error('Boss反彈階段格式不正確。');
                  const reflectionIndex = hit.reflectionIndex;
                  if (
                    hit.reflectedBossEffect !== undefined &&
                    (kind !== 'crystal_reflection' ||
                      hit.phase !== 'reflection' ||
                      !bossAbilities.some((s) => s.id === reflectedBossEffect && s.slot !== 'r'))
                  )
                    throw Error('Boss反彈招式格式不正確。');
                  if (
                    reflectionIndex !== undefined &&
                    (kind !== 'crystal_reflection' ||
                      !reflectedEffect ||
                      !Number.isSafeInteger(reflectionIndex) ||
                      Number(reflectionIndex) < 0 ||
                      Number(reflectionIndex) >= combatRules.crystalReflection.maximumReturns)
                  )
                    throw Error('反彈段次資料格式不正確。');
                  return {
                    ...(reflectionIndex !== undefined
                      ? { reflectionIndex: Number(reflectionIndex) }
                      : {}),
                    ...(reflectedEffect ? { reflectedEffect, reflectedPhase } : {}),
                    ...(reflectedBossEffect ? { reflectedBossEffect } : {}),
                    ...(hit.reflectedBossPhase !== undefined
                      ? {
                          reflectedBossPhase: Number(hit.reflectedBossPhase),
                          reflectedBossStrike: Number(hit.reflectedBossStrike),
                        }
                      : {}),
                    ...(hit.aimX !== undefined && coordinate(hit.aimX) && coordinate(hit.aimY)
                      ? { aimX: hit.aimX, aimY: hit.aimY }
                      : {}),
                    ...(hit.phase !== undefined
                      ? (() => {
                          const stage = hookWall
                            ? stages[0]
                            : stages.find((stage) => stage[2] === hit.phase);
                          if (
                            !stage ||
                            !finite(hit.delayMs) ||
                            hit.delayMs < 0 ||
                            (a.head
                              ? !Number.isSafeInteger(hit.delayMs)
                              : hit.delayMs > Math.max(4100, Number(stage[0]))) ||
                            typeof hit.pending !== 'boolean' ||
                            (hit.missed !== undefined && typeof hit.missed !== 'boolean')
                          )
                            throw Error('攻擊階段資料格式不正確。');
                          return {
                            phase: text(hit.phase),
                            delayMs: Number(hit.delayMs),
                            pending: hit.pending,
                            ...(hit.missed !== undefined ? { missed: hit.missed === true } : {}),
                          };
                        })()
                      : {}),
                    ...(hit.blocked !== undefined ? { blocked: hit.blocked === true } : {}),
                    ...(hit.coverImpact !== undefined
                      ? (() => {
                          const impact = record(hit.coverImpact);
                          if (!finite(impact.x) || !finite(impact.y))
                            throw Error('Invalid cover impact');
                          return { coverImpact: { x: Number(impact.x), y: Number(impact.y) } };
                        })()
                      : {}),
                    toId: text(hit.toId),
                    toX: Number(hit.toX),
                    toY: Number(hit.toY),
                    damage: Number(hit.damage),
                    critical: hit.critical,
                    ...(hit.weakened === true && { weakened: true }),
                  };
                });
                if (
                  new Set(
                    hits.map(
                      (hit) => hit.reflectionIndex ?? hit.toId + ':' + (hit.phase || 'legacy'),
                    ),
                  ).size !== hits.length ||
                  new Set(hits.map((hit) => hit.toId)).size >
                    (kind === 'crystal_reflection' ? 1 : 32) ||
                  (kind === 'crystal_reflection' &&
                    hits.length > 1 &&
                    hits.some((hit) => hit.reflectionIndex === undefined)) ||
                  !finite(a.aspectRatio) ||
                  a.aspectRatio < 0.2 ||
                  a.aspectRatio > 5
                )
                  throw Error('範圍攻擊目標重複或比例不正確。');
                return { hits, aspectRatio: a.aspectRatio };
              })()
            : {}),
          damage: finite(a.damage) ? Math.max(0, a.damage) : undefined,
          critical: a.critical === true,
          ...(a.copiedBoss === true ? { copiedBoss: true } : {}),
          ...(a.bossPhase !== undefined ? { bossPhase: Number(a.bossPhase) } : {}),
          ...(a.bearIndex !== undefined ? { bearIndex: Number(a.bearIndex) } : {}),
          ...([1.15, 1.3].includes(Number(a.bossAttackRate))
            ? { bossAttackRate: Number(a.bossAttackRate) }
            : {}),
          ...(a.weakened === true && { weakened: true }),
          effect: [...attackEffects, ...bossAbilities].some((e) => e.id === a.effect)
            ? String(a.effect)
            : 'barrage',
          slot: a.slot === 'r' ? 'r' : a.slot === 'w' ? 'w' : a.slot === 'e' ? 'e' : 'q',
          id: text(a.id),
          fromId: text(a.fromId),
          toId: text(a.toId),
          fromName: text(a.fromName),
          toName: text(a.toName),
          fromX: Number(a.fromX),
          fromY: Number(a.fromY),
          toX: Number(a.toX),
          toY: Number(a.toY),
          at: a.at,
          until: a.until,
        };
      }),
    selfId: text(row.selfId),
    background: (() => {
      const bg = record(row.background || {});
      return {
        id: backgrounds.some((item) => item.id === bg.id) ? String(bg.id) : 'default',
        changedAt: finite(bg.changedAt) ? bg.changedAt : 0,
        nextChangeAt: finite(bg.nextChangeAt) ? bg.nextChangeAt : 0,
      };
    })(),
    serverNow: row.serverNow,
    visitors,
    pingContext: readPingContext(row.pingContext),
  };
}
export function readLobbyExpressions(value: unknown): LobbyExpression[] {
  return array(record(value).emotes).map((value) => {
    const row = record(value);
    if (
      !text(row.expression) ||
      row.expression === 'neutral' ||
      !text(row.image) ||
      !text(row.label)
    )
      throw Error('大廳表情選項格式不正確。');
    return { expression: text(row.expression), image: text(row.image), label: text(row.label) };
  });
}
