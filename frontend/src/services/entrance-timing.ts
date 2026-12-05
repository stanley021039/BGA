// Shared safety cap; only the requested time-domain entrance has a longer default.
export const MAX_ENTRANCE_DURATION_MS = 1500;
export function entrancePlaybackDuration(id: string, authoredMs: number): number {
  const duration = ['stitch-stand-time', 'stitch-stand-time-alt'].includes(id) ? 1250 : 1000;
  return Math.min(authoredMs, duration, MAX_ENTRANCE_DURATION_MS);
}
