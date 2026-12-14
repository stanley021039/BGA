<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import MotionPolicy from '../../engines/motion-policy.js';
import type { SceneCameraState } from '../../services/scene-camera';
import {
  createZoneRenderer,
  type WorldZonesSpec,
  type ZoneRenderer,
} from '../../services/world-zone-engine';

const props = defineProps<{
  spec: WorldZonesSpec;
  zoneId: string;
  readCamera: () => SceneCameraState;
  activeRoomsByType: Record<string, number>;
}>();

const canvas = ref<HTMLCanvasElement | null>(null);
let renderer: ZoneRenderer | null = null;
let raf = 0;

function drawLoop(ts: number) {
  raf = requestAnimationFrame(drawLoop);
  const el = canvas.value;
  if (!el || !renderer || document.hidden) return;
  const camera = props.readCamera();
  const cw = Math.max(1, Math.round(camera.viewportW * camera.dpr));
  const ch = Math.max(1, Math.round(camera.viewportH * camera.dpr));
  if (el.width !== cw || el.height !== ch) {
    el.width = cw;
    el.height = ch;
  }
  const ctx = el.getContext('2d');
  if (!ctx) return;
  renderer.renderFrame(ctx, camera, {
    zoneId: props.zoneId,
    tSec: ts * 0.001,
    activeRoomsByType: props.activeRoomsByType,
    reducedMotion: MotionPolicy ? !MotionPolicy.allowsMotion() : false,
  });
}

watch(
  () => props.zoneId,
  (nextId) => {
    renderer?.preloadZone(nextId);
  },
);

onMounted(() => {
  renderer = createZoneRenderer(props.spec);
  renderer.preloadZone(props.zoneId);
  raf = requestAnimationFrame(drawLoop);
});

onBeforeUnmount(() => {
  if (raf) cancelAnimationFrame(raf);
  renderer?.destroy();
  renderer = null;
});

defineExpose({
  renderMinimapFrame: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camera: SceneCameraState,
    state?: {
      visitors?: { id: string; x: number; y: number }[];
      selfId?: string;
      activeRoomsByType?: Record<string, number>;
    },
  ) =>
    renderer?.renderMinimapFrame(ctx, w, h, camera, {
      ...state,
      zoneId: props.zoneId,
    }),
});
</script>

<template>
  <canvas ref="canvas" class="world-continent-canvas" aria-hidden="true"></canvas>
</template>
