<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { cosmetic } from '../contracts/scene-cosmetics';
import { motionAllowed, watchMotionCancellation } from '../services/motion-lifetime.js';

const props = defineProps<{
  id: string;
  scene?: boolean;
  moving?: boolean;
  play?: boolean;
  facing?: string;
  detailed?: boolean;
  reward?: boolean;
}>();
const emit = defineEmits<{ finished: [] }>();
const artwork = import.meta.glob<string>('../assets/scene-mounts/sprites/*.webp', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});
const sceneArtwork = import.meta.glob<string>('../assets/scene-mounts/sprites/scene/*.webp', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});
// Mounts and character art have different native directions.
const artworkFacingRight = new Set([2, 5, 14, 15, 16, 17, 19, 22, 23, 32, 33, 35, 42, 45, 46, 48]);
const item = computed(() => cosmetic(props.id));
const rewardArtwork = import.meta.glob<string>('../assets/scene-mounts/sprites/rewards/*.webp', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});
function rewardImage(size: 152 | 304) {
  return (
    props.reward &&
    rewardArtwork['../assets/scene-mounts/sprites/rewards/' + props.id + '-' + size + '.webp']
  );
}
const detailedImage = computed(
  () =>
    rewardImage(304) || sceneArtwork['../assets/scene-mounts/sprites/scene/' + props.id + '.webp'],
);
const useDetailedImage = computed(() => (props.scene || props.detailed) && detailedImage.value);
const image = computed(
  () =>
    useDetailedImage.value ||
    rewardImage(152) ||
    artwork['../assets/scene-mounts/sprites/' + props.id + '.webp'],
);
const mountNumber = computed(() => Number(props.id.slice(6, 8)));
const nativeFacing = computed(() => (artworkFacingRight.has(mountNumber.value) ? 'right' : 'left'));
const mirrored = computed(() => props.scene && props.facing && props.facing !== nativeFacing.value);
const riderMirrored = computed(() => props.scene && props.facing && nativeFacing.value === 'left');
const largeVehicles = new Set([3, 7, 12, 13, 26, 27, 28, 36, 37, 39, 46, 48]);
const largeAnimals = new Set([1, 4, 6, 16, 18, 25, 45, 47]);
const scale = computed(() => {
  if (mountNumber.value === 23) return 'titan';
  if (largeVehicles.has(mountNumber.value)) return 'vehicle';
  if (largeAnimals.has(mountNumber.value) || item.value?.form === 'heavy') return 'large';
  return 'regular';
});
// Feet positions on the 152 × 100 transparent sprite frames, in catalog ID order.
const seats = [
  [77, 56],
  [69, 38],
  [102, 44],
  [85, 47],
  [68, 44],
  [66, 56],
  [80, 52],
  [104, 48],
  [99, 42],
  [99, 32],
  [87, 36],
  [94, 47],
  [104, 42],
  [107, 63],
  [63, 34],
  [84, 55],
  [65, 49],
  [82, 40],
  [114, 56],
  [91, 54],
  [68, 28],
  [108, 55],
  [99, 46],
  [99, 53],
  [88, 50],
  [108, 47],
  [101, 45],
  [99, 43],
  [96, 47],
  [102, 49],
  [105, 29],
  [78, 48],
  [64, 43],
  [114, 40],
  [69, 37],
  [110, 48],
  [77, 50],
  [109, 53],
  [94, 50],
  [76, 61],
  [75, 57],
  [81, 62],
  [99, 56],
  [106, 58],
  [83, 49],
  [73, 43],
  [84, 47],
  [115, 43],
] as const;
const alternateSeats: Partial<Record<string, readonly [number, number]>> = {
  'mount-14-alt': [100, 62],
  'mount-16-alt': [84, 55],
  'mount-31-alt': [100, 27],
  'mount-44-alt': [71, 52],
};
const headSeats: Partial<Record<number, readonly [number, number]>> = {
  8: [75, 10],
  30: [76, 10],
  32: [80, 13],
  34: [66, 13],
  3: [76, 20],
  19: [72, 12],
  22: [79, 19],
  23: [75, 14],
  24: [77, 12],
  26: [75, 14],
  27: [73, 17],
  36: [81, 12],
  38: [77, 14],
  43: [69, 12],
  48: [74, 11],
};
const headSeat = computed(() => headSeats[mountNumber.value]);
const seat = computed(() => {
  const index = mountNumber.value - 1;
  return headSeat.value ?? alternateSeats[props.id] ?? seats[index] ?? [76, 57];
});
const saddle = computed(() => {
  const [x, y] = seat.value;
  return { '--mount-seat-x': (x / 152) * 100 + '%', '--mount-seat-y': y + '%' };
});
const running = ref(false);
let stop: (() => void) | undefined;

function cancel() {
  stop?.();
  stop = undefined;
  running.value = false;
}
function finish() {
  cancel();
  if (props.play) emit('finished');
}
watch(
  () => [props.id, props.moving, props.play] as const,
  () => {
    cancel();
    if (!props.play && !props.moving) return;
    if (!motionAllowed()) {
      finish();
      return;
    }
    running.value = true;
    const release = watchMotionCancellation(finish);
    if (running.value) stop = release;
    else release();
  },
  { immediate: true },
);
onBeforeUnmount(cancel);
</script>

<template>
  <div
    class="mount-art"
    :class="{ 'mount-art--scene': scene, 'mount-art--preview': !scene }"
    :style="$slots.default ? saddle : undefined"
    :data-facing="scene ? facing : undefined"
    :data-mirrored="mirrored || undefined"
    :data-form="item?.form"
    :data-scale="scale"
    :data-head-seat="(!!headSeat && !!$slots.default) || undefined"
    :data-raised-seat="(!headSeat && !!$slots.default && seat[1] <= 38) || undefined"
    :data-moving="running ? (scene ? 'scene' : 'preview') : undefined"
    :data-mount-id="id"
    aria-hidden="true"
    @animationend.self="finish"
  >
    <img
      v-if="image"
      class="mount-image"
      :src="image"
      :srcset="!useDetailedImage && detailedImage ? detailedImage + ' 2x' : undefined"
      :width="useDetailedImage ? 304 : 152"
      :height="useDetailedImage ? 200 : 100"
      :loading="scene ? undefined : 'lazy'"
      decoding="async"
      alt=""
    />
    <div v-if="$slots.default" class="mount-rider" :data-mirrored="riderMirrored || undefined"
      ><slot
    /></div>
  </div>
</template>

<style scoped>
.mount-art {
  display: grid;
  place-items: center;
  inline-size: 100%;
  block-size: 100%;
  pointer-events: none;
}
.mount-art > .mount-image {
  display: block;
  max-inline-size: 100%;
  max-block-size: 100%;
  inline-size: 100%;
  block-size: 100%;
  object-fit: contain;
}
.mount-art--preview,
.mount-art--scene {
  position: relative;
  block-size: auto;
  aspect-ratio: 152 / 100;
}
.mount-art--scene {
  inline-size: clamp(124px, 16vmin, 174px);
}
.mount-art--scene[data-mount-id='mount-22'],
.mount-art--scene[data-mount-id='mount-22-alt'] {
  inline-size: calc(1.3 * clamp(124px, 16vmin, 174px));
}
.mount-art--scene[data-scale='large'] {
  inline-size: clamp(164px, 24vmin, 264px);
}
.mount-art--scene[data-scale='vehicle'] {
  inline-size: clamp(178px, 27vmin, 292px);
}
.mount-art--scene[data-scale='titan'] {
  inline-size: clamp(192px, 31vmin, 320px);
}
.mount-art[data-mount-id='mount-26'] > .mount-image,
.mount-art[data-mount-id='mount-26-alt'] > .mount-image {
  scale: 1.22 1;
}
.mount-art--scene[data-mirrored] {
  scale: -1 1;
}
.mount-art--scene > img.mount-image {
  animation: none;
  filter: none;
  transform: none;
}
.mount-rider {
  position: absolute;
  inset-block-start: var(--mount-seat-y);
  inset-inline-start: var(--mount-seat-x);
  transform: translate(-50%, -94%);
}
.mount-rider :deep(img) {
  display: block;
  max-inline-size: none;
}
.mount-rider[data-mirrored] :deep(img) {
  scale: -1 1;
}
.mount-art[data-moving='scene'] {
  animation: mount-stride 360ms ease-in-out infinite alternate;
}
.mount-art[data-moving='preview'] {
  animation: mount-stride 360ms ease-in-out 2 alternate;
}
.mount-art[data-form='heavy'][data-moving] {
  animation-duration: 480ms;
}
.mount-art[data-form='wheel'][data-moving] {
  animation-duration: 210ms;
}
@keyframes mount-stride {
  to {
    transform: translateY(-8%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .mount-art[data-moving] {
    animation: none;
  }
}
</style>
