<script setup lang="ts">
import UiBadge from './UiBadge.vue';

defineProps<{
  appearance?: string;
  tone?: 'primary' | 'info' | 'success' | 'neutral';
}>();
</script>

<template>
  <UiBadge
    class="scene-nameplate"
    :tone="tone"
    :data-royal="appearance === 'name-citizen' || undefined"
    compact
    ><slot
  /></UiBadge>
</template>

<style scoped>
:root body .scene-nameplate.ui-stitch-badge {
  inline-size: max-content;
  max-inline-size: min(calc(var(--stitch-space-48) * 4), 55vw);
  letter-spacing: 0.025em;
  line-break: strict;
  text-align: center;
}
:root body .scene-nameplate.ui-stitch-badge[data-royal] {
  --name-gold: var(--stitch-artwork-swatch-fbbf24);
  color: var(--stitch-artwork-swatch-fef3c7);
  border-color: var(--name-gold);
  background: linear-gradient(
    115deg,
    var(--stitch-artwork-swatch-09090b),
    var(--stitch-artwork-swatch-334155) 50%,
    var(--stitch-artwork-swatch-09090b)
  );
  box-shadow: inset 0 0 0 1px var(--stitch-artwork-swatch-926239);
  font-weight: 800;
}
.scene-nameplate[data-royal]::before,
.scene-nameplate[data-royal]::after {
  content: '';
  flex: 0 0 var(--stitch-space-4);
  block-size: var(--stitch-space-4);
  background: var(--name-gold);
  transform: rotate(45deg);
}
</style>
