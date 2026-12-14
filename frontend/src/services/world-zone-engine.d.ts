import type { SceneCameraState } from './scene-camera';
import type { GameType } from '../contracts/room';

export interface ZoneWallRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface ZonePortal {
  id: string;
  gameType: GameType | 'market' | 'arena' | 'gacha' | 'rules';
  kind: 'game' | 'route';
  route?: string;
  label: string;
  icon?: string;
  sub: string;
  seats: string;
  accent: string;
  xPct: number;
  yPct: number;
  doorXPct: number;
  doorYPct: number;
  radius: number;
  wall?: ZoneWallRect;
}

export interface ZoneExit {
  id: string;
  label: string;
  icon: string;
  kind: 'road' | 'bridge' | 'ferry';
  direction: 'N' | 'S' | 'E' | 'W';
  xPct: number;
  yPct: number;
  radius: number;
  toZone: string;
  arriveXPct: number;
  arriveYPct: number;
}

export type ZoneObstacle =
  | ({ kind: 'rect'; id: string } & ZoneWallRect)
  | { kind: 'circle'; id: string; xPct: number; yPct: number; rPct: number };

export interface WorldZone {
  id: string;
  name: string;
  shortName: string;
  theme: string;
  themeLabel: string;
  subtitle: string;
  accent: string;
  image: string;
  worldMapPos: { x: number; y: number };
  spawn: { xPct: number; yPct: number };
  portals: ZonePortal[];
  exits: ZoneExit[];
  obstacles: ZoneObstacle[];
  walkableZones?: ZoneWallRect[];
}

export interface WorldZonesSpec {
  version: number;
  defaultZone: string;
  world: { width: number; height: number };
  zones: WorldZone[];
}

export interface ZoneMoveResult {
  x: number;
  y: number;
  blocked: boolean;
  collided: boolean;
  reason: string | null;
}

export interface ZoneRenderer {
  renderFrame(
    ctx: CanvasRenderingContext2D,
    camera: SceneCameraState,
    state?: {
      zoneId?: string;
      tSec?: number;
      activeRoomsByType?: Record<string, number>;
      reducedMotion?: boolean;
    },
  ): void;
  renderMinimapFrame(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camera: SceneCameraState,
    state?: {
      zoneId?: string;
      visitors?: { id: string; x: number; y: number }[];
      selfId?: string;
      activeRoomsByType?: Record<string, number>;
    },
  ): void;
  preloadZone(zoneId: string): void;
  destroy(): void;
}

export function preloadZoneImage(zone: WorldZone): unknown;
export function prefetchAdjacentZones(zoneId: string, spec: WorldZonesSpec): void;
export function getZoneById(zoneId: string | undefined, spec: WorldZonesSpec): WorldZone | null;
export function findPortalAcrossZones(
  portalId: string,
  spec: WorldZonesSpec,
): { zone: WorldZone; portal: ZonePortal } | null;
export function getAllZonePortals(
  spec: WorldZonesSpec,
): Array<ZonePortal & { zoneId: string; zoneName: string }>;
export function checkZonePointPercent(
  xPct: number,
  yPct: number,
  zone: WorldZone,
): { walkable: boolean; reason: string; id?: string };
export function isWalkableInZone(xPct: number, yPct: number, zone: WorldZone): boolean;
export function findNearestWalkableInZone(
  xPct: number,
  yPct: number,
  zone: WorldZone,
): { x: number; y: number; snapped: boolean };
export function resolveZoneMove(
  fx: number,
  fy: number,
  tx: number,
  ty: number,
  zone: WorldZone,
): ZoneMoveResult;
export function resolveZoneStep(
  fx: number,
  fy: number,
  dx: number,
  dy: number,
  zone: WorldZone,
  stepPct?: number,
): ZoneMoveResult;
export function findNearestZonePortal(
  xPct: number,
  yPct: number,
  zone: WorldZone,
): { item: ZonePortal; dist: number } | null;
export function findNearestZoneExit(
  xPct: number,
  yPct: number,
  zone: WorldZone,
): { item: ZoneExit; dist: number } | null;
export function createZoneRenderer(spec: WorldZonesSpec): ZoneRenderer;
