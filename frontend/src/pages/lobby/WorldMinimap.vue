<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';

interface MinimapVisitor {
  id: string;
  x: number;
  y: number;
}

const props = defineProps<{
  visitors: MinimapVisitor[];
  selfId?: string;
  renderMinimap: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: {
      visitors: MinimapVisitor[];
      selfId?: string;
      discoveredSecrets: Set<string>;
      activeRoomsByType: Record<string, number>;
    },
  ) => void;
  discoveredSecrets: Set<string>;
  activeRoomsByType: Record<string, number>;
}>();

const emit = defineEmits<{
  (e: 'navigate', pos: { x: number; y: number }): void;
}>();

const canvas = ref<HTMLCanvasElement | null>(null);
let raf = 0;

function draw() {
  raf = requestAnimationFrame(draw);
  const el = canvas.value;
  if (!el || document.hidden) return;
  const ctx = el.getContext('2d');
  if (!ctx) return;
  props.renderMinimap(ctx, el.width, el.height, {
    visitors: props.visitors,
    selfId: props.selfId,
    discoveredSecrets: props.discoveredSecrets,
    activeRoomsByType: props.activeRoomsByType,
  });
}

function onPointerDown(event: PointerEvent) {
  const el = canvas.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = Math.max(2, Math.min(98, ((event.clientX - rect.left) / rect.width) * 100));
  const y = Math.max(2, Math.min(98, ((event.clientY - rect.top) / rect.height) * 100));
  emit('navigate', { x, y });
}

onMounted(() => {
  raf = requestAnimationFrame(draw);
});
onBeforeUnmount(() => {
  if (raf) cancelAnimationFrame(raf);
});
</script>

<template>
  <div class="world-minimap-frame" role="region" aria-label="RPG 大陸小地圖（點擊可瞬移）">
    <canvas
      ref="canvas"
      width="180"
      height="120"
      class="world-minimap-canvas"
      title="點擊小地圖任意處立即前往"
      @pointerdown.stop="onPointerDown"
    ></canvas>
  </div>
</template>
