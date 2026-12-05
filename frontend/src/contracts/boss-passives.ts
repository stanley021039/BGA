import catalog from '../../../public/shared/boss-passives.json';
import { array, record } from '../services/validation';
export interface BossPassive {
  name: string;
  description: string;
  active: boolean;
  head?: number;
  charges?: number;
  zones?: { x: number; y: number; until: number }[];
}
export function readBossPassive(
  value: unknown,
  bossId: unknown,
  now: number,
): BossPassive | undefined {
  if (value === undefined) return;
  const spec = catalog.find((entry) => entry.boss === bossId);
  const data = record(value);
  if (!spec || typeof data.active !== 'boolean') throw Error('Boss被動資料不正確');
  const result: BossPassive = {
    name: spec.name,
    description: spec.description,
    active: data.active,
  };
  if (data.charges !== undefined) {
    if (
      bossId !== 'ghidorah-turtle' ||
      typeof data.charges !== 'number' ||
      ![0, 1, 2, 3].includes(data.charges)
    )
      throw Error('蓄雷資料不正確');
    result.charges = data.charges;
  }
  if (data.head !== undefined) {
    if (
      bossId !== 'ghidorah-turtle' ||
      typeof data.head !== 'number' ||
      ![0, 1, 2].includes(data.head)
    )
      throw Error('主導頭資料不正確');
    result.head = data.head;
  }
  if (data.zones !== undefined) {
    const zones = array(data.zones);
    if (bossId !== 'gyo' || !Number.isFinite(now) || zones.length > 2) throw Error('污染區域過多');
    result.zones = zones.map((zone) => {
      const { x, y, until } = record(zone);
      if (
        typeof x !== 'number' ||
        typeof y !== 'number' ||
        typeof until !== 'number' ||
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(until) ||
        x < 0 ||
        x > 100 ||
        y < 0 ||
        y > 100 ||
        until <= now ||
        until > now + 1800
      )
        throw Error('污染區域資料不正確');
      return { x, y, until };
    });
  }
  return result;
}
