import type { LobbySnapshot } from '../contracts/lobby';
export interface SceneHitImpact {
  toId: string;
  toX: number;
  toY: number;
  fromX?: number;
  fromY?: number;
  fromId?: string;
  damage: number;
  critical?: boolean;
  blocked?: boolean;
  weakened?: boolean;
  tier: number;
  key: string;
}
export function createSceneHitFeedback(options: {
  root: () => HTMLElement | null;
  now?: () => number;
  onImpact?: (
    hit: SceneHitImpact,
    info: { local: boolean; isSelfAttack: boolean; motion: boolean; sound: boolean },
  ) => void;
}): {
  update(
    snapshot: LobbySnapshot | null,
    options?: { connected?: boolean; motion?: boolean; sound?: boolean; scope?: string },
  ): void;
  stopVisuals(): void;
  reset(): void;
  destroy(): void;
  size(): { seen: number; bossReceipts: number; reactions: number; bursts: number; shakes: number };
};
