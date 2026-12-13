export type AttackArtworkOptions = {
  bearIndex?: number;
  bossFrom?: { x: number; y: number };
  bossAttackRate?: number;
  bossPhase?: number;
  bossAim?: { x: number; y: number };
  effect: string;
  casterImage?: string;
  ageMs?: number;
  coverClips?: readonly Path2D[];
  readCaster?: () => {
    x: number;
    y: number;
    width?: number;
    height?: number;
    facingLeft?: boolean;
    bossPoint?: (x: number, y: number, part: string) => { x: number; y: number } | null;
  } | null;
  readAnchor?: () => { x: number; y: number } | null;
  readTarget?: () => { x: number; y: number } | undefined;
  rays?: { x: number; y: number }[];
  readHits?: () => {
    toId: string;
    x: number;
    y: number;
    damage: number;
    critical: boolean;
    phase?: string;
    reflectionIndex?: number;
    reflectedEffect?: string;
    reflectedBossEffect?: string;
    reflectedBossPhase?: number;
    reflectedBossStrike?: number;
    reflectedPhase?: string;
    delayMs?: number;
    pending?: boolean;
    missed?: boolean;
    pathX?: number;
    pathY?: number;
  }[];
  preview?: boolean;
  onComplete?: () => void;
  previewUnit?: number;
  renderScale?: number;
  damage?: number;
  critical?: boolean;
  aspectRatio?: number;
  hits?: { x: number; y: number; damage: number; critical: boolean }[];
  color: string;
  width: number;
  height: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
};

export function playAttackArtwork(
  canvas: HTMLCanvasElement,
  options: AttackArtworkOptions,
): () => void;

export function createAttackScene(
  context: CanvasRenderingContext2D,
  options: AttackArtworkOptions & { fx?: { density: number; glow: number } },
): { draw(now: number): boolean; dispose(): void };

export interface CombatImpactPayload {
  x: number;
  y: number;
  dirX?: number;
  dirY?: number;
  damage?: number;
  tier?: number;
  blocked?: boolean;
  weakened?: boolean;
  isSelfAttack?: boolean;
}
export function createAttackStage(
  canvas: HTMLCanvasElement,
  options?: { readCamera?: () => { x: number; y: number }; impactFx?: unknown },
): {
  add(id: string, options: AttackArtworkOptions): boolean;
  addImpact(payload: CombatImpactPayload): void;
  getCombo(): number;
  remove(id: string): void;
  clear(): void;
  detail(): { density: number; glow: number; tier: number };
};
