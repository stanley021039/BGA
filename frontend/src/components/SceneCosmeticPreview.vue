<script setup lang="ts">
import { computed } from 'vue';
import { cosmetic } from '../contracts/scene-cosmetics';
import { sizedImage } from '../services/image-size';
import SceneCosmeticArt from './SceneCosmeticArt.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{
  id: string;
  image?: string;
  name?: string;
  play?: boolean;
  concealed?: boolean;
  frameless?: boolean;
}>();
const emit = defineEmits<{ finished: [] }>();
const item = computed(() => cosmetic(props.id));
const portrait = computed(() => {
  if (item.value?.characterId === 'builtin:community-scarab')
    return '/assets/characters/community-scarab-neutral.webp';
  return props.image ? sizedImage(props.image, 128) : '';
});
</script>

<template>
  <div
    v-if="item"
    class="cosmetic-preview"
    :class="{ 'is-frameless': frameless }"
    :data-slot="item.slot"
    :aria-label="concealed ? '未知' : item.label"
  >
    <UiIcon v-if="concealed" name="help" />
    <SceneCosmeticArt
      v-else
      :id="id"
      :name="name"
      :play="play"
      :detailed="frameless"
      :rider-image="item.slot === 'mount' ? portrait : undefined"
      @finished="emit('finished')"
    />
    <img
      v-if="item.slot === 'outfit' && portrait"
      :src="portrait"
      width="64"
      height="64"
      loading="lazy"
      alt=""
    />
  </div>
</template>

<style scoped>
.cosmetic-preview {
  position: relative;
  inline-size: min(100%, 192px);
  aspect-ratio: 8 / 5;
  background: var(--stitch-artwork-preview-bg);
  border-radius: var(--stitch-radius-panel);
}
.cosmetic-preview.is-frameless {
  background: transparent;
  border-radius: 0;
}
.cosmetic-preview[data-slot='title'],
.cosmetic-preview[data-slot='name'] {
  display: grid;
  place-items: center;
}
.cosmetic-preview[data-slot='outfit'] :deep(.scene-wing-art) {
  position: absolute;
  inset-block-start: var(--stitch-space-8);
}
.cosmetic-preview[data-slot='outfit'] img {
  position: absolute;
  inset-inline-start: 50%;
  inset-block-end: 0;
  transform: translateX(-50%);
  object-fit: contain;
}
.cosmetic-preview[data-slot='tombstone'],
.cosmetic-preview[data-slot='mount'] {
  display: grid;
  place-items: center;
  flex: none;
  container-type: inline-size;
}
.cosmetic-preview[data-slot='mount'] {
  aspect-ratio: 4 / 3;
}
.cosmetic-preview[data-slot='mount'] :deep(.mount-art--preview) {
  position: absolute;
  inset-block-start: 50%;
  inset-inline-start: 50%;
  inline-size: 94%;
  translate: -50% -50%;
}
.cosmetic-preview[data-slot='mount'] :deep(.mount-art[data-head-seat]),
.cosmetic-preview[data-slot='mount'] :deep(.mount-art[data-raised-seat]) {
  inset-block-start: auto;
  inset-block-end: var(--stitch-space-4);
  translate: -50% 0;
}
.cosmetic-preview[data-slot='mount'] :deep(.mount-art[data-head-seat]) {
  inline-size: 66%;
}
.cosmetic-preview[data-slot='mount'] :deep(.mount-art[data-raised-seat]) {
  inline-size: 82%;
}
.cosmetic-preview[data-slot='mount'] :deep(.mount-preview-rider-image) {
  inline-size: min(56px, 29cqi);
  block-size: auto;
}
.cosmetic-preview[data-slot='tombstone'] :deep(svg) {
  position: absolute;
  inset: 0;
}
.cosmetic-preview :deep(svg[data-design='golden-halo']) {
  transform: translateY(-12%);
}
</style>
