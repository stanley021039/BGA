import { computed, onScopeDispose, ref, watch } from 'vue';
import type { useRoomStore } from '../stores/room';

// After a result has been up for a while anyone seated may move on. The server decides;
// this only counts down to the time it sent.
export function useRoomContinue(
  room: ReturnType<typeof useRoomStore>,
  nextAt: () => number | null | undefined,
) {
  const now = ref(Date.now());
  let timer: ReturnType<typeof setInterval> | undefined;
  const waitSeconds = computed(() => {
    const at = nextAt();
    return at ? Math.max(0, Math.ceil((at - (now.value - room.clockOffset)) / 1000)) : 0;
  });
  const anyoneMayContinue = computed(() => !!nextAt() && !waitSeconds.value);
  watch(
    [nextAt, () => room.clockOffset, () => waitSeconds.value > 0],
    ([, , waiting]) => {
      now.value = Date.now();
      clearInterval(timer);
      timer = waiting ? setInterval(() => (now.value = Date.now()), 500) : undefined;
    },
    { immediate: true, flush: 'sync' },
  );
  onScopeDispose(() => clearInterval(timer));
  return { waitSeconds, anyoneMayContinue };
}
