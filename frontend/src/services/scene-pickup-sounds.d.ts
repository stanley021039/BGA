import type { LobbySnapshot } from '../contracts/lobby';
export function createScenePickupSounds(): {
  update(snapshot: LobbySnapshot | null | undefined, connected: boolean, scope?: string): void;
  destroy(): void;
};
