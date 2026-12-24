<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import SceneCosmeticArt from './SceneCosmeticArt.vue';
import SceneWalkRibbon from './SceneWalkRibbon.vue';

// Walking emits a step about every 100ms for every actor. Adding and removing
// nodes at that rate makes the browser re-evaluate the page's :has() rules, so
// each actor owns a fixed set of slots and only moves and replays them (#495).
type Point = { id: number; x: number; y: number; endX: number; endY: number; angle: number };
const SLOTS = 4;
const props = defineProps<{
  id: string;
  points: Point[];
  width: number;
  height: number;
  sizeScale: number;
  ribbon: boolean;
  oriented: boolean;
  alternate: boolean;
  large: boolean;
}>();
const emit = defineEmits<{ finished: [id: number] }>();
const nodes = shallowRef<HTMLElement[]>([]);
const placed = ref<(Point | undefined)[]>(Array.from({ length: SLOTS }));
const fades: (Animation | undefined)[] = [];
const artMotion: (Animation[] | undefined)[] = [];

// The artwork's own CSS animation starts with the slot; later steps rewind it.
function motionOf(slot: number) {
  return (artMotion[slot] ??=
    nodes.value[slot]?.getAnimations?.({ subtree: true }).filter((item) => item !== fades[slot]) ??
    []);
}
function stop() {
  for (let slot = 0; slot < SLOTS; slot++)
    for (const animation of [fades[slot], ...motionOf(slot)]) animation?.cancel();
}
function replay(slot: number) {
  const node = nodes.value[slot];
  if (!node?.animate) return;
  const fade = fades[slot];
  if (!fade) {
    const created = node.animate([{ opacity: 0.8 }, { opacity: 0 }], {
      duration: 440,
      easing: 'ease-out',
    });
    created.onfinish = () => {
      const point = placed.value[slot];
      if (point) emit('finished', point.id);
    };
    fades[slot] = created;
    return;
  }
  for (const animation of [fade, ...motionOf(slot)]) {
    animation.currentTime = 0;
    animation.play();
  }
}
function sync() {
  if (!props.points.length) {
    stop();
    return;
  }
  for (const point of props.points) {
    // Consecutive ids and at most four live points keep every slot unique.
    const slot = point.id % SLOTS;
    if (placed.value[slot]?.id === point.id) continue;
    placed.value[slot] = point;
    replay(slot);
  }
}
watch(() => props.points, sync, { flush: 'post' });
onMounted(sync);
onBeforeUnmount(stop);
</script>

<template>
  <div class="scene-walk-trails" aria-hidden="true">
    <SceneWalkRibbon
      v-if="ribbon"
      :segments="points"
      :width="width"
      :height="height"
      :size-scale="sizeScale"
      :alternate="alternate"
    />
    <span
      v-for="(point, slot) in placed"
      :key="slot"
      ref="nodes"
      :class="
        ribbon ? 'walk-ribbon-segment' : ['scene-walk-trail', { 'scene-walk-trail-new': large }]
      "
      :style="
        ribbon || !point
          ? undefined
          : {
              left: point.x + '%',
              top: point.y + '%',
              zIndex: point.id,
              '--trail-scale': sizeScale,
              '--trail-heading': oriented ? point.angle + 0.41 + 'rad' : '0rad',
            }
      "
    >
      <SceneCosmeticArt v-if="!ribbon" :id="id" scene />
    </span>
  </div>
</template>

<style scoped>
.scene-walk-trails {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}
.scene-walk-trail {
  position: absolute;
  inline-size: calc(46px * var(--trail-scale, 1));
  block-size: calc(29px * var(--trail-scale, 1));
  transform: translate(-50%, -26%);
  opacity: 0;
}
.scene-walk-trail-new {
  inline-size: calc(clamp(45px, 8vmin, 64px) * var(--trail-scale, 1));
  block-size: calc(clamp(29px, 5vmin, 40px) * var(--trail-scale, 1));
  transform: translate(-50%, -26%) rotate(var(--trail-heading));
}
.walk-ribbon-segment {
  position: absolute;
  inline-size: 0;
  block-size: 0;
}
</style>
