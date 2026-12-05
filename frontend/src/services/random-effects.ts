import {
  attackEffects,
  attackFamily,
  fitsAttackSlot,
  ordinaryAttackSlots,
} from '../stores/attack-loadout';
import { entranceEffects } from './entrance-effects';
import type { RandomLock } from '../stores/random-locks';

export function randomEffect(ids: string[], current = '', random = Math.random): string {
  const unique = [...new Set(ids)];
  const choices = unique.length > 1 ? unique.filter((id) => id !== current) : unique;
  return choices[Math.floor(random() * choices.length)] || '';
}

export function randomAttacks(
  current: { q: string; w?: string; e: string; r: string },
  allowed: (id: string) => boolean = () => true,
  locks: readonly RandomLock[] = [],
) {
  const ordinary = attackEffects
    .filter((e) => fitsAttackSlot('q', e.id) && allowed(e.id))
    .map((e) => e.id);
  const ultimate = attackEffects
    .filter((e) => fitsAttackSlot('r', e.id) && allowed(e.id))
    .map((e) => e.id);
  const loadout = { ...current, w: current.w ?? '' };
  const used = new Set(
    ordinaryAttackSlots
      .filter((slot) => locks.includes(slot))
      .map((slot) => attackFamily(loadout[slot])),
  );
  // Reserve locked families before filling the required slots, including their alternate colors.
  for (const slot of ['q', 'e', 'w'] as const) {
    if (locks.includes(slot)) continue;
    loadout[slot] = randomEffect(
      ordinary.filter((id) => !used.has(attackFamily(id))),
      loadout[slot],
    );
    used.add(attackFamily(loadout[slot]));
  }
  if (!locks.includes('r')) loadout.r = randomEffect(ultimate, current.r);
  return loadout;
}

export function randomEntrance(
  current: string,
  allowed: (id: string) => boolean = () => true,
  locked = false,
) {
  if (locked) return current;
  return randomEffect(
    entranceEffects.filter((e) => allowed(e.id)).map((e) => e.id),
    current,
  );
}
