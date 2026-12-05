export interface Passage {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface Point {
  x: number;
  y: number;
}
export function validPassage(value: unknown): value is Passage;
export function passageTarget(from: Point, target: Point, box?: Passage | null): Point;
export interface SceneSpeed {
  slowMs?: number;
  hasteMs?: number;
  bossSlowMs?: number;
  mineSlowMs?: number;
  bossSlowMultiplier?: number;
}
export function sceneWalk(
  from: Point,
  target: Point,
  elapsedMs: number,
  box?: Passage | null,
): Point & { remainingMs: number; crossed: boolean };
export function sceneWalkWithSpeed(
  from: Point,
  target: Point,
  elapsedMs: number,
  box: Passage | null | undefined,
  speed: SceneSpeed,
): Point & { remainingMs: number; crossed: boolean; walkedMs: number };
