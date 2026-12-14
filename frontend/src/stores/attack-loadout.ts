import { computed, onScopeDispose, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { useSessionStore } from './session';
import { requestJson } from '../services/http';
import effects from '../../../public/shared/attack-effects.json';
export const ordinaryAttackSlots = ['q', 'w', 'e'] as const;
export const attackSlots = [...ordinaryAttackSlots, 'r'] as const;
export type AttackSlot = (typeof attackSlots)[number];
export const attackSlotKeys: Record<AttackSlot, string> = {
  q: '1',
  w: '2',
  e: '3',
  r: '4',
};
export const attackSlotKey = (slot: string) =>
  attackSlotKeys[slot as AttackSlot] ?? slot.toUpperCase();
export type AttackLoadout = Record<AttackSlot, string>;
export const attackEffects = effects;
const families = new Map(
  effects.map((e) => [
    e.id,
    ('loadoutFamily' in e && e.loadoutFamily) ||
      ('behaviorOf' in e && e.behaviorOf) ||
      ('variantOf' in e && e.variantOf) ||
      e.id,
  ]),
);
export const attackFamily = (id: string) => families.get(id) || id;
export function attackAlreadyEquipped(loadout: AttackLoadout, slot: AttackSlot, id: string) {
  return (
    slot !== 'r' &&
    ordinaryAttackSlots.some(
      (key) => key !== slot && attackFamily(loadout[key]) === attackFamily(id),
    )
  );
}
export const fitsAttackSlot = (slot: AttackSlot, id: string) => {
  const effect = effects.find((item) => item.id === id);
  return (
    !!effect &&
    (slot === 'r') ===
      (('area' in effect && !!effect.area) || ('ultimate' in effect && !!effect.ultimate))
  );
};
export const useAttackLoadoutStore = defineStore('attack-loadout', () => {
  const session = useSessionStore(),
    identity = computed(() => session.user?.id || '');
  const loadout = ref<AttackLoadout>({ q: 'barrage', w: '', e: 'beam', r: '' }),
    ready = ref(false),
    pending = ref(false),
    message = ref('');
  let generation = 0,
    job: Promise<void> | null = null,
    controller: AbortController | null = null;
  const valid = (v: unknown): v is Omit<AttackLoadout, 'w'> & { w?: string } =>
    !!v &&
    typeof v === 'object' &&
    attackSlots.every((slot) => {
      const id = (v as Record<string, unknown>)[slot];
      return (
        (slot === 'w' && id === undefined) ||
        ((slot === 'w' || slot === 'r') && id === '') ||
        (typeof id === 'string' && fitsAttackSlot(slot, id))
      );
    });
  async function load() {
    if (ready.value || !identity.value) return;
    if (job) return job;
    const epoch = generation;
    controller = new AbortController();
    const signal = controller.signal;
    job = (async () => {
      try {
        const result = await requestJson('/api/profile/attacks', { signal });
        if (epoch !== generation) return;
        if (!valid(result)) throw Error('攻擊設定格式不正確');
        loadout.value = { ...result, w: result.w ?? '' };
        ready.value = true;
        message.value = '';
      } catch (e) {
        if (epoch === generation)
          message.value = e instanceof Error ? e.message : '無法載入攻擊設定';
      } finally {
        if (epoch === generation) job = null;
      }
    })();
    return job;
  }
  async function chooseAll(next: Omit<AttackLoadout, 'w'> & { w?: string }) {
    if (!ready.value || pending.value || !valid(next)) return;
    pending.value = true;
    message.value = '';
    const epoch = generation;
    controller = new AbortController();
    try {
      const result = await requestJson('/api/profile/attacks', {
        method: 'POST',
        body: { ...next },
        signal: controller.signal,
      });
      if (epoch !== generation) return;
      if (!valid(result)) throw Error('攻擊設定格式不正確');
      loadout.value = { ...result, w: result.w ?? '' };
    } catch (e) {
      if (epoch === generation) message.value = e instanceof Error ? e.message : '儲存失敗';
    } finally {
      if (epoch === generation) pending.value = false;
    }
  }
  async function choose(slot: AttackSlot, effect: string) {
    await chooseAll({ ...loadout.value, [slot]: effect });
  }
  watch(
    identity,
    () => {
      generation++;
      controller?.abort();
      job = null;
      ready.value = false;
      pending.value = false;
      loadout.value = { q: 'barrage', w: '', e: 'beam', r: '' };
      message.value = '';
      if (identity.value) void load();
    },
    { flush: 'sync' },
  );
  onScopeDispose(() => {
    generation++;
    controller?.abort();
  });
  return { loadout, ready, pending, message, load, choose, chooseAll };
});
