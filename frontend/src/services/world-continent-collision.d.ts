import type { ContinentSpec, ContinentPortal } from './world-continent-renderer';

export interface ContinentCollisionCheck {
  walkable: boolean;
  reason: string;
  id?: string;
}

export interface ContinentMoveResult {
  x: number;
  y: number;
  blocked: boolean;
  collided: boolean;
  reason: string | null;
}

export interface PortalCollisionBox {
  id: string;
  kind: 'building';
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface CircleCollisionObstacle {
  id: string;
  kind: 'circle';
  x: number;
  y: number;
  r: number;
}

export function getPortalCollisionBox(p: ContinentPortal): PortalCollisionBox;
export function getContinentObstacles(
  spec: ContinentSpec,
): Array<PortalCollisionBox | CircleCollisionObstacle>;
export function checkContinentPointWorld(
  x: number,
  y: number,
  spec: ContinentSpec,
): ContinentCollisionCheck;
export function isWalkableWorld(x: number, y: number, spec: ContinentSpec): boolean;
export function isWalkablePercent(xPct: number, yPct: number, spec: ContinentSpec): boolean;
export function findNearestWalkableWorld(
  x: number,
  y: number,
  spec: ContinentSpec,
  maxRadius?: number,
): { x: number; y: number; snapped: boolean };
export function findNearestWalkablePercent(
  xPct: number,
  yPct: number,
  spec: ContinentSpec,
): { x: number; y: number; snapped: boolean };
export function resolveContinentMove(
  fromXPct: number,
  fromYPct: number,
  toXPct: number,
  toYPct: number,
  spec: ContinentSpec,
): ContinentMoveResult;
export function resolveContinentStep(
  fromXPct: number,
  fromYPct: number,
  dx: number,
  dy: number,
  spec: ContinentSpec,
  stepWorldPx?: number,
): ContinentMoveResult;
