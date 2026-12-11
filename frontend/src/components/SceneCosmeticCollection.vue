<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useMutation } from '../composables/mutation';
import { gachaRarities, readGachaState, type GachaItem } from '../contracts/gacha';
import {
  cosmetics,
  cosmeticSlots,
  visibleCosmeticSlots,
  readSceneCosmetics,
  type CosmeticSlot,
  type SceneCosmetics,
} from '../contracts/scene-cosmetics';
import EffectVariantGroup from './EffectVariantGroup.vue';
import {
  effectVersionLabel,
  gachaItemDetails,
  groupEffectVariants,
  ownedGroupCount,
} from '../services/effect-variants';
import ResourcePanel from './ResourcePanel.vue';
import SceneCosmeticPreview from './SceneCosmeticPreview.vue';
import StatusSlot from './StatusSlot.vue';
import UiButton from './UiButton.vue';
import UiChoiceCard from './UiChoiceCard.vue';
import UiHeading from './UiHeading.vue';
import UiLink from './UiLink.vue';
import UiTabs from './UiTabs.vue';

const props = defineProps<{ characterId?: string; image?: string }>();
const { pending, message, failed, run } = useMutation();
const equipped = ref<SceneCosmetics>({});
const rewards = ref<Map<string, GachaItem>>();
const selectedSlot = ref<CosmeticSlot>('mount');
const previewing = ref<string>();
type Cosmetic = (typeof cosmetics)[number];
const grouped = new Map(
  visibleCosmeticSlots.map((slot) => [
    slot,
    groupEffectVariants(
      cosmetics.filter(
        (item) =>
          item.slot === slot &&
          (slot !== 'outfit' || item.art === 'back-wings') &&
          (slot !== 'title' || item.id.startsWith('title-')) &&
          (slot !== 'name' || item.redeemOnly),
      ),
    ),
  ]),
);
const allowed = (id: string) => id === 'basic-memorial' || rewards.value?.get(id)?.owned === true;
const tabs = computed(() =>
  visibleCosmeticSlots.map((id) => {
    const versions = grouped.get(id) || [];
    return {
      id,
      label: cosmeticSlots[id],
      count: ownedGroupCount(versions, allowed) + '/' + versions.length,
    };
  }),
);
const groups = computed(() => {
  const rank = (item: Cosmetic) =>
    item.starter
      ? gachaRarities.length
      : gachaRarities.findIndex(
          (rarity) => rarity === (rewards.value?.get(item.id)?.rarity ?? item.rarity ?? 'common'),
        );
  return [...(grouped.get(selectedSlot.value as (typeof visibleCosmeticSlots)[number]) || [])].sort(
    (a, b) => rank(b.original) - rank(a.original),
  );
});
const preferred = computed(() => [equipped.value[selectedSlot.value] ?? '']);
const canEquip = (item: Cosmetic) => !pending.value && ['裝備', '卸下'].includes(actionLabel(item));
function concealed(item: Cosmetic) {
  return item.concealUntilOwned === true && !allowed(item.id);
}
function displayName(item: Cosmetic) {
  return concealed(item) ? '未知' : item.label;
}
function versionName(item: Cosmetic, original: Cosmetic) {
  if (concealed(item)) return '未知';
  const name = original.label.split('・')[0];
  return effectVersionLabel(item, { ...original, label: name });
}
function supportsPlayback(item: Cosmetic) {
  return (
    (item.slot === 'tombstone' || item.slot === 'mount' || item.id.startsWith('trail-')) &&
    !item.starter
  );
}
function chooseSlot(id: string) {
  if (visibleCosmeticSlots.some((slot) => slot === id)) selectedSlot.value = id as CosmeticSlot;
  previewing.value = undefined;
}
function finishPreview(id: string) {
  if (previewing.value === id) previewing.value = undefined;
}
function description(item: (typeof cosmetics)[number]) {
  if (item.starter) return '免費使用';
  const reward = rewards.value?.get(item.id);
  return reward ? gachaItemDetails(reward, false) : '';
}
function actionLabel(item: (typeof cosmetics)[number]) {
  if (equipped.value[item.slot] === item.id) return '卸下';
  if (!item.starter && !rewards.value?.get(item.id)?.owned) return '未取得';
  if (item.characterId && item.characterId !== props.characterId) return '角色不符';
  return '裝備';
}

async function load() {
  await run(async (request) => {
    const [state, selected] = await Promise.all([
      request('/api/gacha'),
      request('/api/profile/scene-cosmetics'),
    ]);
    rewards.value = new Map(
      readGachaState(state)
        .items.filter((item) => item.kind === 'cosmetics')
        .map((item) => [item.id, item]),
    );
    equipped.value = readSceneCosmetics(selected);
  });
}
async function equip(slot: CosmeticSlot, item: string) {
  const id = equipped.value[slot] === item ? null : item;
  await run(
    async (request) => {
      equipped.value = readSceneCosmetics(
        await request('/api/profile/scene-cosmetics', { slot, id }),
      );
    },
    id ? '已裝備外觀' : '已卸下外觀',
  );
}
onMounted(load);
</script>

<template>
  <ResourcePanel
    class="scene-cosmetic-collection"
    :loading="pending && !rewards"
    :error="failed && !rewards ? message : ''"
    @retry="load"
  >
    <template #heading>
      <div class="scene-cosmetic-heading">
        <UiHeading :level="2">角色外觀</UiHeading>
        <UiLink href="/gacha" label="前往抽卡機" />
      </div>
    </template>
    <template v-if="rewards">
      <UiTabs
        :items="tabs"
        :model-value="selectedSlot"
        label="外觀類型"
        id-prefix="cosmetic-tab"
        panel-prefix="cosmetic-panel"
        @update:model-value="chooseSlot"
      />
      <StatusSlot :message="message" :error="failed" />
      <div
        :id="'cosmetic-panel-' + selectedSlot"
        role="tabpanel"
        :aria-labelledby="'cosmetic-tab-' + selectedSlot"
      >
        <div class="scene-cosmetic-grid" role="group" aria-label="角色外觀預覽">
          <EffectVariantGroup
            v-for="{ original, versions } in groups"
            :key="original.id"
            :original="original"
            :versions="versions"
            :preferred="preferred"
            :allowed="allowed"
            :version-label="(version) => versionName(version, original)"
            @preview="previewing = undefined"
          >
            <template #default="{ effect }">
              <UiChoiceCard
                :label="
                  displayName(effect) +
                  (supportsPlayback(effect) && allowed(effect.id)
                    ? '・試播演出'
                    : '・' + actionLabel(effect))
                "
                :selected="equipped[selectedSlot] === effect.id"
                :locked-preview="!allowed(effect.id)"
                :disabled="
                  !allowed(effect.id) ||
                  (supportsPlayback(effect) ? previewing === effect.id : !canEquip(effect))
                "
                :readable-disabled="!supportsPlayback(effect)"
                @click="
                  supportsPlayback(effect)
                    ? (previewing = effect.id)
                    : equip(selectedSlot, effect.id)
                "
              >
                <SceneCosmeticPreview
                  :id="effect.id"
                  :image="image"
                  :concealed="concealed(effect)"
                  :play="previewing === effect.id"
                  @finished="finishPreview(effect.id)"
                />
                <template #label>
                  <strong class="ui-choice-label">{{
                    displayName(original).split('・')[0]
                  }}</strong>
                </template>
                <template #selection>
                  <span class="ui-choice-state">{{ description(effect) }}</span>
                </template>
              </UiChoiceCard>
            </template>
            <template #actions="{ effect }">
              <UiButton
                :label="actionLabel(effect)"
                :disabled="!canEquip(effect)"
                @click="equip(selectedSlot, effect.id)"
              />
            </template>
          </EffectVariantGroup>
        </div>
      </div>
    </template>
  </ResourcePanel>
</template>

<style scoped>
.scene-cosmetic-collection {
  block-size: auto;
  grid-template-rows: repeat(5, auto);
  align-content: start;
  padding: var(--stitch-space-24);
  gap: var(--stitch-space-16);
}
.scene-cosmetic-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--stitch-space-16);
}
.scene-cosmetic-collection :deep(.resource-panel-filters:empty),
.scene-cosmetic-collection :deep(.resource-panel-summary:empty) {
  display: none;
}
.scene-cosmetic-collection :deep(.resource-panel-content) {
  overflow: visible;
  scrollbar-gutter: auto;
}
.scene-cosmetic-collection :deep(.resource-panel-actions:empty) {
  display: none;
}
.scene-cosmetic-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
  align-items: stretch;
  gap: var(--stitch-space-20);
}
.scene-cosmetic-grid :deep(.ui-choice-label) {
  font-size: var(--stitch-text-body);
}
.scene-cosmetic-grid :deep(.cosmetic-preview) {
  margin-inline: auto;
}
</style>
