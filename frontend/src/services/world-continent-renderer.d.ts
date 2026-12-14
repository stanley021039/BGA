import type { SceneCameraState } from './scene-camera';

export const DEFAULT_CHUNK_SIZE: number;
export const DEFAULT_MAX_CHUNKS: number;

export interface ContinentPortal {
  id: string;
  kind: 'game' | 'route';
  gameType?: string;
  route?: string;
  biome: string;
  theme: string;
  x: number;
  y: number;
  xPct: number;
  yPct: number;
  radius: number;
  label: string;
  sub: string;
  seats: string;
  accent: string;
  bld: string;
  icon?: string;
}

export interface ContinentDevice {
  id: string;
  type: 'firework' | 'boost' | 'warp' | 'lever' | 'beat';
  dir?: number;
  pair?: string;
  x: number;
  y: number;
  xPct: number;
  yPct: number;
  radius: number;
  label: string;
  accent: string;
  icon?: string;
}

export interface ContinentSecret {
  id: string;
  x: number;
  y: number;
  xPct: number;
  yPct: number;
  radius: number;
  label: string;
  homage: string;
  accent: string;
  lore: string;
}

export interface ContinentBiome {
  id: string;
  theme: string;
  label: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  inner: string;
  mid: string;
  stitchAsset?: string;
}

export interface ContinentPlaza {
  x: number;
  y: number;
  rx: number;
  ry: number;
  label: string;
  sub?: string;
}

export interface ContinentSpec {
  version: number;
  name: string;
  world: {
    width: number;
    height: number;
    chunkSize: number;
    spawn: { xPct: number; yPct: number };
  };
  plaza?: ContinentPlaza;
  themes: { id: string; label: string; accent: string }[];
  mainland: [number, number][];
  islands: {
    id: string;
    theme: string;
    pts: [number, number][];
    crater?: { x: number; y: number; rx: number; ry: number };
  }[];
  biomes: ContinentBiome[];
  roads: {
    from: [number, number];
    ctrl?: [number, number];
    to: [number, number];
    points?: [number, number][];
    fromTheme?: string;
    toTheme?: string;
    island?: string | null;
    cFrom: string;
    cMid?: string;
    cTo: string;
    edgeFrom: string;
    edgeTo: string;
    dash?: [number, number];
    dashCol?: string;
  }[];
  bridges: { from: [number, number]; to: [number, number]; style: string }[];
  portals: ContinentPortal[];
  devices: ContinentDevice[];
  secrets: ContinentSecret[];
  tallGrass: { x: number; y: number; rx: number; ry: number }[];
  expansions: {
    id: string;
    theme: string;
    x: number;
    y: number;
    xPct: number;
    yPct: number;
    label: string;
    accent: string;
    locked: boolean;
  }[];
}

export function percentToWorld(
  xPct: number,
  yPct: number,
  spec: ContinentSpec,
): { x: number; y: number };
export function worldToScreen(
  x: number,
  y: number,
  camera: SceneCameraState | null | undefined,
): { x: number; y: number };
export function worldToPercent(x: number, y: number, spec: ContinentSpec): { x: number; y: number };
export function findNearestPortal(
  xPct: number,
  yPct: number,
  spec: ContinentSpec,
  padding?: number,
): { item: ContinentPortal; dist: number } | null;
export function findNearestDevice(
  xPct: number,
  yPct: number,
  spec: ContinentSpec,
  padding?: number,
): { item: ContinentDevice; dist: number } | null;
export function findNearestSecret(
  xPct: number,
  yPct: number,
  spec: ContinentSpec,
  padding?: number,
): { item: ContinentSecret; dist: number } | null;
export function findBiomeAt(xPct: number, yPct: number, spec: ContinentSpec): ContinentBiome | null;
export function isInTallGrass(
  xPct: number,
  yPct: number,
  spec: ContinentSpec,
): { x: number; y: number; rx: number; ry: number } | null;

export interface ChunkCache {
  readonly size: number;
  get(key: string): HTMLCanvasElement | null;
  set(key: string, canvas: HTMLCanvasElement): HTMLCanvasElement;
  clear(): void;
}

export function createChunkCache(maxChunks?: number): ChunkCache;

export interface ContinentRenderState {
  tSec?: number;
  dt?: number;
  lampsOn?: boolean;
  discoveredSecrets?: Set<string>;
  activeRoomsByType?: Record<string, number>;
  reducedMotion?: boolean;
}

export interface ContinentRenderer {
  cache: ChunkCache;
  renderFrame(
    ctx: CanvasRenderingContext2D,
    camera: SceneCameraState,
    state?: ContinentRenderState,
  ): void;
  getMinimapCanvas(width?: number, height?: number): HTMLCanvasElement | null;
  renderMinimapFrame(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    camera: SceneCameraState,
    state?: {
      visitors?: { id: string; x: number; y: number }[];
      selfId?: string;
      discoveredSecrets?: Set<string>;
      activeRoomsByType?: Record<string, number>;
    },
  ): void;
  setStitchTile(biomeId: string, image: HTMLImageElement | null): void;
  setLandmarkSprite(landmarkId: string, image: HTMLImageElement | null): void;
  spawnFireworks(x: number, y: number): void;
  spawnBeatWave(x: number, y: number): void;
  spawnGrassRustle(x: number, y: number): void;
  spawnWarpBurst(x: number, y: number, col?: string): void;
  destroy(): void;
}

export function createContinentRenderer(
  spec: ContinentSpec,
  options?: { maxChunks?: number },
): ContinentRenderer;
