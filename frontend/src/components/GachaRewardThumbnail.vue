<script setup lang="ts">
import { computed } from 'vue';
import type { GachaKind } from '../contracts/gacha';
import effects from '../../../public/shared/attack-effects.json';
import { entranceEffects } from '../services/entrance-effects';
import { sizedImage } from '../services/image-size';
import LobbyBackgroundArt from './LobbyBackgroundArt.vue';
import SceneCosmeticArt from './SceneCosmeticArt.vue';
import UiHeading from './UiHeading.vue';
import UiIcon from './UiIcon.vue';
const props = defineProps<{
  kind: GachaKind;
  effect: string;
  compact?: boolean;
  frameless?: boolean;
  image?: string;
}>();
const label = computed(
  () =>
    (props.kind === 'attacks' ? effects : entranceEffects).find((item) => item.id === props.effect)
      ?.label || props.effect,
);
const fallback = {
  attacks: 'attack-up',
  entrances: 'emoji',
  backgrounds: 'landscape',
  frames: 'frame',
  media: 'video',
  sounds: 'sound',
  cosmetics: 'emoji',
};
</script>
<template>
  <div
    class="gacha-reward-thumbnail"
    :data-kind="kind"
    :class="{ 'is-compact': compact, 'is-frameless': frameless }"
    aria-hidden="true"
  >
    <LobbyBackgroundArt v-if="kind === 'backgrounds'" :id="effect" fit="contain" />
    <SceneCosmeticArt
      v-else-if="kind === 'cosmetics'"
      :id="effect"
      :detailed="!compact"
      reward
      :rider-image="image ? sizedImage(image, 128) : undefined"
    />
    <template v-else-if="kind === 'attacks' || kind === 'entrances'">
      <UiIcon :name="fallback[kind]" />
      <UiHeading
        :level="3"
        kind="card"
        :tone="kind === 'attacks' && !frameless ? 'artwork' : 'default'"
        >{{ label }}</UiHeading
      >
    </template>
    <UiIcon v-else :name="fallback[kind]" />
  </div>
</template>
<style scoped>
.gacha-reward-thumbnail {
  position: relative;
  display: grid;
  place-items: center;
  align-content: center;
  gap: var(--stitch-space-8);
  inline-size: min(100%, 192px);
  aspect-ratio: 16 / 9;
  border-radius: var(--stitch-radius-panel);
  overflow: hidden;
  background: var(--stitch-artwork-preview-bg);
}
.gacha-reward-thumbnail.is-frameless,
.gacha-reward-thumbnail[data-kind='entrances'] {
  border-radius: 0;
  background: transparent;
}
.gacha-reward-thumbnail.is-frameless {
  overflow: visible;
}
.gacha-reward-thumbnail[data-kind='attacks']:not(.is-frameless) {
  color: var(--stitch-artwork-preview-ink);
}
.gacha-reward-thumbnail.is-compact {
  inline-size: min(100%, 160px);
}
.gacha-reward-thumbnail :deep(.mount-art--preview) {
  position: absolute;
  inset: 0;
  inline-size: auto;
  max-inline-size: 100%;
  block-size: 100%;
  margin: auto;
}
.gacha-reward-thumbnail :deep(.ui-heading) {
  margin: 0;
}
</style>
