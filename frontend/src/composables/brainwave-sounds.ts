import AudioSettings from '../engines/audio-settings.js';
import { onScopeDispose, watch } from 'vue';
import type { useRoomStore } from '../stores/room';
import { useDrawingPartySounds } from './drawing-party-sounds';

const WARNING_MS = 5000;

// 電波畫家: tell the new leader it is their turn, and warn once before each drawing deadline.
export function useBrainwaveSounds(room: ReturnType<typeof useRoomStore>) {
  useDrawingPartySounds(room);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let warned = '';
  watch(
    [() => room.snapshot, () => room.connected],
    ([snapshot, connected]) => {
      clearTimeout(timer);
      const state = snapshot as { roundId?: string; deadline?: number | null } | null;
      if (!connected || snapshot?.type !== 'brainwave' || snapshot.phase !== 'drawing') return;
      const round = state?.roundId,
        deadline = state?.deadline;
      if (!round || !deadline || warned === round) return;
      const wait = deadline - WARNING_MS - (Date.now() - room.clockOffset);
      // Joining or returning inside the last seconds stays quiet.
      if (wait <= 0) return;
      timer = setTimeout(() => {
        warned = round;
        if (!document.hidden) AudioSettings?.playEffect?.('countdown-warning');
      }, wait);
    },
    { immediate: true },
  );
  onScopeDispose(() => clearTimeout(timer));
}
