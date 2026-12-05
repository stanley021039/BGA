<script setup lang="ts">
import { computed } from 'vue';
import type { LobbyVisitor } from '../contracts/lobby';
const props = defineProps<{ visitors: LobbyVisitor[]; connected: boolean }>();
const zones = computed(() =>
  props.connected
    ? props.visitors
        .slice(0, 80)
        .flatMap((v) =>
          (v.bossPassive?.zones || []).map((zone, i) => ({ ...zone, id: v.id + '-' + i })),
        )
    : [],
);
</script>
<template>
  <div class="boss-passive-fields" aria-label="Boss污染足跡">
    <div
      v-for="zone in zones"
      :key="zone.id"
      class="boss-pollution-zone"
      :style="{ left: zone.x + '%', top: zone.y + '%' }"
      title="污染：回能量降低10%"
    />
  </div>
</template>
<style scoped>
.boss-passive-fields {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.boss-pollution-zone {
  position: absolute;
  inline-size: 6%;
  block-size: 9.6%;
  transform: translate(-50%, -50%);
  border: var(--stitch-border);
  border-radius: var(--stitch-radius-pill);
  background: var(--stitch-primary);
  opacity: 0.2;
}
</style>
