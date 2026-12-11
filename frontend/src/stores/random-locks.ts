import { computed, shallowRef, watch } from 'vue';
import { defineStore } from 'pinia';
import { useSessionStore } from './session';
import type { AttackSlot } from './attack-loadout';

export type RandomLock =
  | AttackSlot
  | 'entrance'
  | 'character'
  | 'mount'
  | 'tombstone'
  | 'trail'
  | 'title'
  | 'name'
  | 'outfit';
const fields: RandomLock[] = [
  'q',
  'w',
  'e',
  'r',
  'entrance',
  'character',
  'mount',
  'tombstone',
  'trail',
  'title',
  'name',
  'outfit',
];

function read(key: string): RandomLock[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(saved)) return fields.filter((field) => saved.includes(field));
  } catch {
    // A disabled or malformed browser preference starts unlocked.
  }
  return [];
}

export const useRandomLockStore = defineStore('random-locks', () => {
  const session = useSessionStore();
  const key = computed(() => 'bga-random-locks:' + (session.user?.id || 'guest'));
  const personal = shallowRef<RandomLock[]>([]);
  const training = shallowRef<RandomLock[]>([]);

  function refresh() {
    personal.value = read(key.value);
    training.value = read(key.value + ':training');
  }
  watch(key, refresh, { immediate: true, flush: 'sync' });

  function toggle(field: RandomLock, isTraining = false) {
    const locks = isTraining ? training : personal;
    const next = locks.value.includes(field)
      ? locks.value.filter((value) => value !== field)
      : [...locks.value, field];
    locks.value = next;
    try {
      localStorage.setItem(key.value + (isTraining ? ':training' : ''), JSON.stringify(next));
    } catch {
      // The preference still applies for this page.
    }
  }
  return { personal, training, toggle };
});
