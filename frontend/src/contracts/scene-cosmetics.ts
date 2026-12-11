import catalog from '../../../public/shared/scene-cosmetics.json';
import { record } from '../services/validation';

export const cosmeticSlots = {
  tombstone: '墓碑',
  trail: '走路軌跡',
  outfit: '時裝',
  title: '稱號',
  name: '名字外觀',
  mount: '坐騎',
} as const;
export type CosmeticSlot = keyof typeof cosmeticSlots;
export const visibleCosmeticSlots = [
  'mount',
  'tombstone',
  'trail',
  'title',
  'name',
  'outfit',
] as const;
export type SceneCosmetics = Partial<Record<CosmeticSlot, string>>;
const entries = new Map(catalog.map((item) => [item.id, item]));
export const cosmetics = catalog.map((item) => {
  const value = { ...(item.variantOf ? entries.get(item.variantOf) : undefined), ...item };
  return { ...value, slot: value.slot as CosmeticSlot };
});
const cosmeticsById = new Map(cosmetics.map((item) => [item.id, item]));
export function cosmetic(id?: string) {
  return id ? cosmeticsById.get(id) : undefined;
}
const tombstoneDurations: Record<string, number> = {
  common: 560,
  rare: 800,
  epic: 1300,
  legendary: 1750,
};
export const bossTombstoneId = 'boss-obsidian-memorial';

export function tombstoneDuration(id?: string) {
  if (id === bossTombstoneId) return tombstoneDurations.epic;
  const item = cosmetic(id);
  return item?.slot === 'tombstone' && item.rarity ? (tombstoneDurations[item.rarity] ?? 0) : 0;
}
export function readSceneCosmetics(value: unknown): SceneCosmetics {
  const input = record(value);
  const result: SceneCosmetics = {};
  for (const slot of Object.keys(cosmeticSlots) as CosmeticSlot[]) {
    const value = input[slot];
    const item = typeof value === 'string' ? cosmetic(value) : undefined;
    if (item?.slot === slot) result[slot] = item.id;
  }
  return result;
}
