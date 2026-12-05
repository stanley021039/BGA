<script setup lang="ts">
import { computed, useId } from 'vue';
import { ghidorahMouthsFor } from '../services/boss-mouths.js';
const props = defineProps<{ src: string; phase: number; charges: number; resonating: boolean }>();
const key = 'boss-scales-' + useId().replace(/[^a-z0-9-]/gi, '');
const necks = computed(() =>
  ghidorahMouthsFor(props.phase).filter((_, i) => i < (props.resonating ? 3 : props.charges)),
);
function neck(m: { x: number; y: number }) {
  const endX = 128 + (m.x - 128) * 0.35,
    endY = Math.min(150, m.y + 55);
  return `M${m.x - 5} ${m.y + 7}Q${m.x - 8} ${m.y + 28} ${endX - 6} ${endY}L${endX + 6} ${endY}Q${m.x + 8} ${m.y + 28} ${m.x + 5} ${m.y + 7}Z`;
}
</script>
<template>
  <g v-if="necks.length" data-boss-charged-scales>
    <defs>
      <linearGradient :id="key + '-fade'" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="white" stop-opacity="0" /><stop
          offset=".3"
          stop-color="white"
          stop-opacity=".8"
        />
        <stop offset=".7" stop-color="white" stop-opacity=".5" /><stop
          offset="1"
          stop-color="white"
          stop-opacity="0"
        />
      </linearGradient>
      <mask :id="key" maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
        <path v-for="m in necks" :key="m.x" :d="neck(m)" :fill="'url(#' + key + '-fade)'" />
      </mask>
    </defs>
    <image
      :href="src"
      width="256"
      height="256"
      :mask="'url(#' + key + ')'"
      :opacity="resonating ? 0.25 : 0.16"
      style="mix-blend-mode: screen"
    />
  </g>
</template>
