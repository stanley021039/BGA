<script setup lang="ts">
import { computed } from 'vue';

type Segment = { x: number; y: number; endX: number; endY: number };
const props = withDefaults(
  defineProps<{
    segments: Segment[];
    width: number;
    height: number;
    alternate: boolean;
    sizeScale?: number;
  }>(),
  { sizeScale: 1 },
);
const bands = computed(() =>
  (props.alternate
    ? ['fecdd3', 'fed7aa', 'fef3c7', 'bbf7d0', 'a5f3fc', '93c5fd', 'e9d5ff']
    : ['f43f5e', 'f97316', 'facc15', '34d399', '67e8f9', '3b82f6', 'a855f7']
  ).map((color) => 'var(--stitch-artwork-swatch-' + color + ')'),
);
const points = computed(() => {
  const segment = props.segments.at(-1);
  if (!segment) return [];
  const path = [...props.segments, { x: segment.endX, y: segment.endY }].map(({ x, y }) => [
    (x * props.width) / 100,
    (y * props.height) / 100,
  ]);
  const tail = [path[path.length - 1]];
  let remaining = 110 * props.sizeScale;
  for (let index = path.length - 2; index >= 0 && remaining > 0; index--) {
    const [x, y] = path[index];
    const [nx, ny] = path[index + 1];
    const distance = Math.hypot(x - nx, y - ny);
    const fraction = Math.min(1, remaining / (distance || 1));
    tail.unshift([nx + (x - nx) * fraction, ny + (y - ny) * fraction]);
    remaining -= distance;
  }
  return tail;
});
// Four segments bend at most three times; fixed nodes avoid DOM churn while walking.
const sparkles = computed(() => {
  const bends = points.value.slice(1, -1);
  return [0, 1, 2].map((index) => bends[index]);
});
function ribbonPath(offset: number) {
  const shifted = points.value.map(([x, y], index, path) => {
    const [ax, ay] = path[Math.max(0, index - 1)];
    const [bx, by] = path[Math.min(path.length - 1, index + 1)];
    const distance = Math.hypot(bx - ax, by - ay) || 1;
    const spread = props.sizeScale * offset * (0.5 + (0.5 * index) / (path.length - 1));
    return [x - ((by - ay) * spread) / distance, y + ((bx - ax) * spread) / distance];
  });
  if (shifted.length < 2) return '';
  if (shifted.length === 2) {
    const [[x, y], [nx, ny]] = shifted;
    const bend = 0.16;
    const bendX = (x + nx) / 2 - (ny - y) * bend;
    const bendY = (y + ny) / 2 + (nx - x) * bend;
    return 'M' + x + ',' + y + 'Q' + bendX + ',' + bendY + ' ' + nx + ',' + ny;
  }
  const curve = shifted.slice(1, -1).map(([x, y], index) => {
    const [nextX, nextY] = shifted[index + 2];
    return 'Q' + x + ',' + y + ' ' + (x + nextX) / 2 + ',' + (y + nextY) / 2;
  });
  return 'M' + shifted[0].join(',') + curve.join('') + 'L' + shifted.at(-1)?.join(',');
}
</script>
<template>
  <svg
    v-show="points.length > 1"
    class="walk-ribbon"
    :viewBox="'0 0 ' + width + ' ' + height"
    data-design="trail-rainbow"
    aria-hidden="true"
  >
    <path :d="ribbonPath(0)" class="walk-ribbon-shadow" :stroke-width="17 * sizeScale" />
    <path
      v-for="(color, index) in bands"
      :key="color"
      :d="ribbonPath((index - 3) * 2.05)"
      :stroke="color"
      :stroke-width="2.35 * sizeScale"
    />
    <path :d="ribbonPath(-3.06)" class="walk-ribbon-light" :stroke-width="0.8 * sizeScale" />
    <path
      v-for="(point, index) in sparkles"
      :key="index"
      :visibility="point ? undefined : 'hidden'"
      :transform="point && 'translate(' + point[0] + ' ' + point[1] + ') scale(' + sizeScale + ')'"
      d="M0-4 0.8-0.8 4 0 .8 .8 0 4-.8 .8-4 0-.8-.8Z"
      class="walk-ribbon-sparkle"
    />
  </svg>
</template>
<style scoped>
.walk-ribbon {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
path {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.walk-ribbon-shadow {
  stroke: var(--stitch-artwork-swatch-1e1b4b);
  opacity: 0.42;
}
.walk-ribbon-light {
  stroke: var(--stitch-artwork-swatch-f8fafc);
  opacity: 0.82;
}
.walk-ribbon-sparkle {
  fill: var(--stitch-artwork-swatch-f8fafc);
}
</style>
