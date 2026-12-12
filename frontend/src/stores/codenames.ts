import { computed } from 'vue';
import { defineStore } from 'pinia';
import { useRoomStore } from './room';
import type { CodenamesSnapshot } from '../contracts/codenames';

export const useCodenamesStore = defineStore('codenames', () => {
  const room = useRoomStore(),
    state = computed(() => room.snapshot as CodenamesSnapshot | null);

  async function act(action: string, data: Record<string, unknown> = {}) {
    const s = state.value;
    if (!s || !room.connected || room.busy) return false;
    return room.command('action', {
      action,
      roundId: s.roundId,
      turn: s.turn,
      requestId: crypto.randomUUID(),
      ...data,
    });
  }

  return { state, act };
});
