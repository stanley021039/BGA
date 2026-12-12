import { shallowRef } from 'vue';
import { attackEffects } from '../stores/attack-loadout';
import { gachaRarities, type GachaItem, type GachaKind } from '../contracts/gacha';
import { cosmetic, cosmeticSlots } from '../contracts/scene-cosmetics';
import { entranceEffects } from './entrance-effects';

export interface EffectVersion {
  id: string;
  label: string;
  variantOf?: string;
  styleLabel?: string;
}

export function ownedGroupCount(
  groups: readonly { versions: readonly EffectVersion[] }[],
  owns: (id: string) => boolean,
) {
  return groups.filter(({ versions }) => versions.some(({ id }) => owns(id))).length;
}

export function groupEffectVariants<T extends EffectVersion>(
  effects: readonly T[],
  existingPairs: Readonly<Record<string, string>> = {},
) {
  const byId = new Map(effects.map((effect) => [effect.id, effect]));
  const groups = new Map<string, { original: T; versions: T[] }>();
  for (const effect of effects) {
    const parentId = effect.variantOf ?? existingPairs[effect.id];
    const original = (parentId && byId.get(parentId)) || effect;
    let group = groups.get(original.id);
    if (!group) {
      group = { original, versions: [original] };
      groups.set(original.id, group);
    }
    if (effect.id !== original.id) group.versions.push(effect);
  }
  return [...groups.values()];
}

const nameOrder = new Intl.Collator('zh-Hant-TW-u-co-stroke', { numeric: true });
const starters = new Set(['barrage', 'beam']);
export const attackEffectGroups = groupEffectVariants(attackEffects, {
  blade_aura_crimson: 'blade_aura',
}).sort(
  (a, b) =>
    Number(starters.has(b.original.id)) - Number(starters.has(a.original.id)) ||
    nameOrder.compare(a.original.label, b.original.label),
);
export const orderedAttackEffects = attackEffectGroups.flatMap(({ versions }) => versions);
export const entranceEffectGroups = groupEffectVariants(entranceEffects);

export function sortEffectGroups<T extends EffectVersion>(
  groups: readonly { original: T; versions: readonly T[] }[],
  items: readonly GachaItem[],
  kind: 'attacks' | 'entrances',
) {
  const ranks = new Map(
    items
      .filter((item) => item.kind === kind)
      .map((item) => [item.id, gachaRarities.indexOf(item.rarity)]),
  );
  return [...groups].sort(
    (a, b) => (ranks.get(b.original.id) ?? 0) - (ranks.get(a.original.id) ?? 0),
  );
}

const gachaEffectParents = new Map<string, string>();
const gachaEffectVersions = new Map<string, EffectVersion>();
for (const [kind, groups] of [
  ['attacks', attackEffectGroups],
  ['entrances', entranceEffectGroups],
] as const) {
  for (const { original, versions } of groups) {
    for (const version of versions) {
      gachaEffectParents.set(kind + ':' + version.id, kind + ':' + original.id);
      gachaEffectVersions.set(kind + ':' + version.id, version);
    }
  }
}

const gachaKindLabels: Record<GachaKind, string> = {
  attacks: '攻擊招式',
  entrances: '進場特效',
  backgrounds: '大廳背景',
  frames: '彈幕框',
  media: '播放器風格',
  sounds: '標記語音',
  cosmetics: '角色外觀',
};

function versionName(effect: EffectVersion, alternate: boolean) {
  return effect.styleLabel?.match(/^(原版|異色)[・·]/)?.[1] ?? (alternate ? '異色' : '原版');
}

function effectVersionDetail(effect: EffectVersion, original: EffectVersion) {
  const alternate = effect.id !== original.id;
  const detail = effect.styleLabel
    ? effect.styleLabel.replace(/^(原版|異色)[・·]/, '').replaceAll('・', ' · ')
    : effect.label.startsWith(original.label + '・')
      ? effect.label.slice(original.label.length + 1)
      : alternate
        ? effect.label
            .slice(effect.label.startsWith(original.label) ? original.label.length : 0)
            .replace(/^[（(]([^）)]+)[）)]$/, '$1')
        : undefined;
  return alternate && !effect.styleLabel ? detail?.replace(/異色(?:版)?$/, '').trim() : detail;
}

export function effectVersionLabel(effect: EffectVersion, original: EffectVersion) {
  const version = versionName(effect, effect.id !== original.id);
  return version === '原版'
    ? version
    : [version, effectVersionDetail(effect, original)].filter(Boolean).join(' · ');
}

const compactLoadoutNames: Readonly<Record<string, string>> = {
  'mount-25-alt': '碧玉琥珀',
  'mount-23-alt': '青焰黃銅',
  'mount-48-alt': '曜紫金瞳',
};

export function loadoutVersionLabel(effect: EffectVersion, original: EffectVersion) {
  if (effect.id === original.id) return '原版';
  const detail = effectVersionDetail(effect, original)
    ?.replace(/異色(?:版)?$/, '')
    .trim();
  if (versionName(effect, true) === '原版') return detail || '原版';
  return (compactLoadoutNames[effect.id] ?? detail ?? '') + '異色';
}

export function loadoutGroupTitle(original: EffectVersion, cosmeticNames = false) {
  return cosmeticNames ? original.label.split('・')[0] : original.label;
}

export function loadoutSelectionLabel(
  groups: readonly { original: EffectVersion; versions: readonly EffectVersion[] }[],
  id: string,
  fallback: string,
  cosmeticNames = false,
) {
  const group = groups.find(({ versions }) => versions.some((version) => version.id === id));
  const version = group?.versions.find((entry) => entry.id === id);
  if (!group || !version) return fallback;
  const title = loadoutGroupTitle(group.original, cosmeticNames);
  if (version.id === group.original.id) return title;
  return title + '\n（' + loadoutVersionLabel(version, { ...group.original, label: title }) + '）';
}

export function gachaItemDetails(item: GachaItem, includeKind = true, extra?: string) {
  const appearance = item.kind === 'cosmetics' ? cosmetic(item.id) : undefined;
  const effect = gachaEffectVersions.get(item.key);
  const parent = gachaEffectParents.get(item.key);
  const alternate = !!appearance?.variantOf || (!!parent && parent !== item.key);
  return [
    effect ? versionName(effect, alternate) : versionName(item, alternate),
    item.rarityLabel,
    includeKind && (appearance ? cosmeticSlots[appearance.slot] : gachaKindLabels[item.kind]),
    appearance?.speedPercent ? '移速 +' + appearance.speedPercent + '%' : undefined,
    item.redeemOnly && '兌換碼限定',
    extra,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function groupGachaEffects(items: readonly GachaItem[]) {
  const groups = new Map<string, GachaItem[]>();
  for (const item of items) {
    const variantOf = item.kind === 'cosmetics' ? cosmetic(item.id)?.variantOf : undefined;
    const key = variantOf
      ? 'cosmetics:' + variantOf
      : (gachaEffectParents.get(item.key) ?? item.key);
    let versions = groups.get(key);
    if (!versions) {
      versions = [];
      groups.set(key, versions);
    }
    if (item.key === key) versions.unshift(item);
    else versions.push(item);
  }
  return [...groups].map(([key, versions]) => ({ key, versions }));
}

const phoneticMatch = shallowRef<typeof import('./effect-pronunciation').includesPronunciation>();
let loadingPhonetics = false;

export function matchesEffectName(query: string, label: string, id: string, selected: string) {
  const name = query.normalize('NFKC').trim().toLowerCase();
  if (id === selected || !name) return true;
  const target = label.normalize('NFKC').toLowerCase();
  if (target.includes(name)) return true;
  if (!/\p{Script=Han}/u.test(name)) return false;
  if (phoneticMatch.value) return phoneticMatch.value(target, name);
  if (!loadingPhonetics) {
    loadingPhonetics = true;
    void import('./effect-pronunciation')
      .then(({ includesPronunciation }) => (phoneticMatch.value = includesPronunciation))
      .catch(() => {
        loadingPhonetics = false;
      });
  }
  return false;
}
