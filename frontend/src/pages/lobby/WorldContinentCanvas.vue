<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import MotionPolicy from '../../engines/motion-policy.js';
import type { SceneCameraState } from '../../services/scene-camera';
import {
  createContinentRenderer,
  type ContinentRenderer,
  type ContinentSpec,
} from '../../services/world-continent-renderer';

const props = defineProps<{
  spec: ContinentSpec;
  readCamera: () => SceneCameraState;
  lampsOn: boolean;
  discoveredSecrets: Set<string>;
  activeRoomsByType: Record<string, number>;
}>();

const canvas = ref<HTMLCanvasElement | null>(null);
let renderer: ContinentRenderer | null = null;
let raf = 0;
let lastTs = 0;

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
  const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
  lastTs = ts;
  renderer.renderFrame(ctx, camera, {
    tSec: ts * 0.001,
    dt,
    lampsOn: props.lampsOn,
    discoveredSecrets: props.discoveredSecrets,
    activeRoomsByType: props.activeRoomsByType,
    reducedMotion: MotionPolicy ? !MotionPolicy.allowsMotion() : false,
  });
}

onMounted(() => {
  renderer = createContinentRenderer(props.spec);
  raf = requestAnimationFrame(drawLoop);
});

onBeforeUnmount(() => {
  if (raf) cancelAnimationFrame(raf);
  renderer?.destroy();
  renderer = null;
});

defineExpose({
  getMinimapCanvas: (w = 360, h = 240) => renderer?.getMinimapCanvas(w, h) ?? null,
  renderMinimapFrame: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camera: SceneCameraState,
    state?: {
      visitors?: { id: string; x: number; y: number }[];
      selfId?: string;
      discoveredSecrets?: Set<string>;
      activeRoomsByType?: Record<string, number>;
    },
  ) => renderer?.renderMinimapFrame(ctx, w, h, camera, state),
  setStitchTile: (biomeId: string, img: HTMLImageElement | null) =>
    renderer?.setStitchTile(biomeId, img),
  spawnFireworks: (x: number, y: number) => renderer?.spawnFireworks(x, y),
  spawnBeatWave: (x: number, y: number) => renderer?.spawnBeatWave(x, y),
  spawnGrassRustle: (x: number, y: number) => renderer?.spawnGrassRustle(x, y),
  spawnWarpBurst: (x: number, y: number, col?: string) => renderer?.spawnWarpBurst(x, y, col),
});
</script>

<template>
  <canvas ref="canvas" class="world-continent-canvas" aria-hidden="true"></canvas>
</template>
