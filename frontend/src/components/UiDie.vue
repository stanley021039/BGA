<script setup lang="ts">
defineProps<{
  value: number;
  large?: boolean;
  kind?: 'initiative' | 'main' | 'reroll' | 'ability';
}>();
const dots: Record<number, number[][]> = {
  1: [[12, 12]],
  2: [
    [6, 6],
    [18, 18],
  ],
  3: [
    [6, 6],
    [12, 12],
    [18, 18],
  ],
  4: [
    [6, 6],
    [18, 6],
    [6, 18],
    [18, 18],
  ],
  5: [
    [6, 6],
    [18, 6],
    [12, 12],
    [6, 18],
    [18, 18],
  ],
  6: [
    [6, 5],
    [18, 5],
    [6, 12],
    [18, 12],
    [6, 19],
    [18, 19],
  ],
};
</script>
<template>
  <svg
    class="ui-die"
    :data-large="large || undefined"
    :data-kind="kind"
    viewBox="0 0 24 24"
    role="img"
    :aria-label="value + ' 點'"
  >
    <rect x="1" y="1" width="22" height="22" rx="5" />
    <path d="M3 17v1a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-1" />
    <circle
      v-for="(point, i) in dots[value] || []"
      :key="i"
      :cx="point[0]"
      :cy="point[1]"
      r="1.8"
    />
  </svg>
</template>
<style scoped>
.ui-die {
  inline-size: var(--stitch-space-32);
  block-size: var(--stitch-space-32);
  flex: none;
}
.ui-die[data-large] {
  inline-size: var(--stitch-space-48);
  block-size: var(--stitch-space-48);
}
.ui-die rect {
  fill: var(--athlete-player-color, var(--die-face, var(--stitch-primary)));
  stroke: var(--die-edge, var(--stitch-frame));
  stroke-width: 2;
}
.ui-die path {
  fill: none;
  stroke: var(--die-edge, var(--stitch-frame));
  opacity: 0.5;
}
.ui-die circle {
  fill: var(--athlete-player-pip, var(--die-pip, var(--stitch-on-primary)));
}
.ui-die[data-kind='main'] {
  --die-face: var(--stitch-surface);
  --die-pip: var(--stitch-ink);
}
.ui-die[data-kind='ability'] {
  --die-face: var(--stitch-surface);
  --die-edge: var(--stitch-link);
  --die-pip: var(--stitch-link);
}
.ui-die[data-kind='reroll'] {
  --die-face: var(--stitch-surface);
  --die-edge: var(--stitch-danger-ink);
  --die-pip: var(--stitch-danger-ink);
}
</style>
