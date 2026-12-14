import { record, text } from '../services/validation';
export const pingTypes = [
  'ping',
  'attention',
  'question',
  'help',
  'look',
  'angry',
  'sleep',
  'speechless',
  'surprised',
  'admire',
] as const;
export type PingType = (typeof pingTypes)[number];
export function pingWheel(value: Partial<Record<PingType, PingPreference>>): PingType[] {
  const selected = pingTypes.filter(
    (type) =>
      Number.isInteger(value[type]?.wheelSlot) &&
      Number(value[type]?.wheelSlot) >= 0 &&
      Number(value[type]?.wheelSlot) < 5,
  );
  return selected.length === 5 && new Set(selected.map((type) => value[type]?.wheelSlot)).size === 5
    ? selected.sort((a, b) => Number(value[a]?.wheelSlot) - Number(value[b]?.wheelSlot))
    : pingTypes.slice(0, 5);
}
export type PingTarget =
  | { kind: 'viewport'; x: number; y: number }
  | { kind: 'element'; key: string; x: number; y: number }
  | { kind: 'surface'; key: string; epoch: string; x: number; y: number };
export interface PingContext {
  roomInstanceId: string;
  scene: string;
  serverNow: number;
}
export type PingSound = { effect: string } | { url: string; durationMs: number } | null;
export interface PingEvent {
  id: string;
  roomInstanceId: string;
  scene: string;
  playerId: string;
  name: string;
  type: PingType;
  target: PingTarget;
  sound?: PingSound;
  at: number;
  expiresAt: number;
}
export interface PingReceipt {
  event: PingEvent;
  serverNow: number;
}
export interface PingPreference {
  iconType?: PingType;
  wheelSlot?: number;
  imageUrl?: string;
  sound?: { effect: string } | { url: string; durationMs: number } | null;
}
export type PingPreferences = Record<PingType, PingPreference>;
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
function invalid(): never {
  throw Error('標記資料格式不正確。');
}
export function readPingContext(value: unknown): PingContext | null {
  if (value === undefined || value === null) return null;
  const row = record(value);
  if (
    !text(row.roomInstanceId) ||
    !text(row.scene) ||
    text(row.scene).length > 512 ||
    !finite(row.serverNow)
  )
    return invalid();
  return {
    roomInstanceId: text(row.roomInstanceId),
    scene: text(row.scene),
    serverNow: row.serverNow,
  };
}
export function readPingTarget(value: unknown): PingTarget {
  const row = record(value);
  if (!finite(row.x) || !finite(row.y) || row.x < 0 || row.x > 1 || row.y < 0 || row.y > 1)
    return invalid();
  const point = { x: row.x, y: row.y };
  if (row.kind === 'viewport') return { kind: 'viewport', ...point };
  const key = text(row.key);
  if (
    row.kind === 'element' &&
    /^(header|chat|players|lobby-stage|game-list|room-list|player:.{1,128})$/.test(key)
  )
    return { kind: 'element', key, ...point };
  if (
    row.kind === 'surface' &&
    (key === 'draw-canvas' || /^race-cell:[0-5]:[0-9]{1,6}$/.test(key)) &&
    text(row.epoch) &&
    text(row.epoch).length <= 512
  )
    return { kind: 'surface', key, epoch: text(row.epoch), ...point };
  return invalid();
}
function readPingEventSound(value: unknown): PingSound | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const s = value as Record<string, unknown>;
  if (typeof s.effect === 'string' && /^ping-(?:voice-)?[a-z0-9_-]{1,64}$/i.test(s.effect))
    return { effect: s.effect };
  if (
    typeof s.url === 'string' &&
    s.url.startsWith('/assets/characters/sounds/') &&
    finite(s.durationMs) &&
    s.durationMs >= 1 &&
    s.durationMs <= 10000
  )
    return { url: s.url, durationMs: s.durationMs };
  return undefined;
}
export function readPingReceipt(value: unknown): PingReceipt {
  const row = record(value),
    item = record(row.event);
  if (
    !finite(row.serverNow) ||
    !finite(item.at) ||
    !finite(item.expiresAt) ||
    item.expiresAt <= item.at ||
    item.expiresAt - item.at > 5000 ||
    !text(item.id) ||
    !text(item.roomInstanceId) ||
    !text(item.scene) ||
    !text(item.playerId) ||
    !text(item.name) ||
    !pingTypes.includes(item.type as PingType)
  )
    return invalid();
  return {
    serverNow: row.serverNow,
    event: {
      id: text(item.id),
      roomInstanceId: text(item.roomInstanceId),
      scene: text(item.scene),
      playerId: text(item.playerId),
      name: text(item.name),
      type: item.type as PingType,
      target: readPingTarget(item.target),
      ...(item.sound !== undefined ? { sound: readPingEventSound(item.sound) } : {}),
      at: item.at,
      expiresAt: item.expiresAt,
    },
  };
}
export interface PingModel {
  colors: Record<PingType, string>;
  types: Record<PingType, { label: string; icon: string }>;
  pick(dx: number, dy: number, threshold?: number, preferences?: unknown): PingType;
  wheel(preferences?: unknown): PingType[];
  point(rect: DOMRect, x: number, y: number): { x: number; y: number };
  place(
    rect: { left: number; top: number; width: number; height: number },
    target: { x: number; y: number },
    width: number,
    height: number,
  ): { x: number; y: number; edge: boolean; dx: number; dy: number };
  preferences(value?: unknown): PingPreferences;
}
declare global {
  interface Window {
    PingModel?: PingModel;
    RoomPings?: { setPreferences(value?: unknown): void; disconnect(): void; stop(): void };
  }
}
