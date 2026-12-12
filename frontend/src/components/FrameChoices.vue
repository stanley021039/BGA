<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { gachaRarities } from '../contracts/gacha';
import { gachaItemDetails } from '../services/effect-variants';
import { useGachaStore } from '../stores/gacha';
import { usePreferencesStore } from '../stores/preferences';
import FramePreview from './FramePreview.vue';
import UiChoiceCard from './UiChoiceCard.vue';
const props = withDefaults(
  defineProps<{ kind?: 'barrage' | 'media'; query?: string; group?: string }>(),
  { kind: 'barrage', query: '', group: '' },
);
const emit = defineEmits<{ select: [id: string] }>();
const prefs = usePreferencesStore();
const gacha = useGachaStore();
onMounted(() => {
  if (!gacha.state && !gacha.loading) void gacha.load();
});
const rewards = computed(
  () =>
    new Map(
      (gacha.state?.items ?? [])
        .filter((item) => item.kind === (props.kind === 'media' ? 'media' : 'frames'))
        .map((item) => [item.id, item]),
    ),
);
function rank(id: string) {
  const reward = rewards.value.get(id);
  return reward ? gachaRarities.indexOf(reward.rarity) : -1;
}
const selected = computed(() =>
  props.kind === 'barrage' ? prefs.barrage?.selected || 'default' : prefs.media,
);
const options = computed(() =>
  prefs.frames
    .filter(
      (item) =>
        (!props.group || props.group === 'all' || (item.group || '經典內建') === props.group) &&
        item.label.includes(props.query.trim()),
    )
    .sort((a, b) => rank(b.id) - rank(a.id)),
);
function select(id: string) {
  prefs.setFrame(props.kind, id);
  emit('select', id);
}
</script>
<template>
  <div
    class="barrage-frame-grid vue-stitch-frame-grid"
    role="group"
    :aria-label="kind === 'barrage' ? '可用彈幕框' : '播放器外觀'"
  >
    <UiChoiceCard
      v-for="option in options"
      :key="option.id"
      class="barrage-frame-choice"
      :label="option.label"
      :aria-label="option.label + (kind === 'barrage' ? '彈幕框' : '播放器風格')"
      :selected="selected === option.id"
      :disabled="!prefs.canUse(option.id, kind)"
      @click="select(option.id)"
      ><span class="vue-frame-preview-slot" aria-hidden="true"
        ><FramePreview
          :kind="kind"
          :frame="option.id"
          :name="option.label"
          message="這一桌好好玩！" /></span
      ><template #label
        ><span class="frame-choice-description">
          <span class="barrage-frame-label ui-choice-label">{{ option.label }}</span>
          <span v-if="rewards.has(option.id)">{{
            gachaItemDetails(rewards.get(option.id)!, false)
          }}</span>
        </span></template
      ><template #selection
        ><span class="barrage-frame-selection ui-choice-state">{{
          !prefs.canUse(option.id, kind)
            ? '抽卡或碎片兌換解鎖'
            : selected === option.id
              ? '✓ 使用中'
              : '套用外觀'
        }}</span></template
      ></UiChoiceCard
    >
    <p v-if="!options.length" class="barrage-frame-empty" role="status">沒有符合的外觀。</p>
  </div>
</template>

<style scoped>
:root body .vue-stitch-frame-grid > .barrage-frame-choice {
  block-size: auto;
  min-block-size: 0;
  grid-template-rows: auto 1fr auto;
  gap: var(--stitch-space-8);
  align-content: stretch;
}
.frame-choice-description {
  display: grid;
  align-content: start;
  gap: var(--stitch-space-4);
  min-inline-size: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>
