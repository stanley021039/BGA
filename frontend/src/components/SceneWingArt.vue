<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import MotionPolicy from '../engines/motion-policy.js';

const props = defineProps<{
  id: string;
  scene?: boolean;
  animate?: boolean;
  moving?: boolean;
  facing?: string;
}>();
const tech = computed(() => props.id.startsWith('light-matrix'));
const palette = computed(() => {
  const alternate = props.id.endsWith('-alt');
  if (tech.value)
    return alternate
      ? [
          'var(--stitch-artwork-swatch-2f211c)',
          'var(--stitch-artwork-swatch-805136)',
          'var(--stitch-artwork-swatch-f0a83e)',
          'var(--stitch-artwork-swatch-ffe5a3)',
        ]
      : [
          'var(--stitch-artwork-swatch-152630)',
          'var(--stitch-artwork-swatch-385a72)',
          'var(--stitch-artwork-swatch-43d5f0)',
          'var(--stitch-artwork-swatch-dcfcff)',
        ];
  return alternate
    ? [
        'var(--stitch-artwork-swatch-536378)',
        'var(--stitch-artwork-swatch-bcc9d8)',
        'var(--stitch-artwork-swatch-e5ecf5)',
        'var(--stitch-artwork-swatch-f8fcff)',
      ]
    : [
        'var(--stitch-artwork-swatch-101723)',
        'var(--stitch-artwork-swatch-2b3648)',
        'var(--stitch-artwork-swatch-556982)',
        'var(--stitch-artwork-swatch-a7b7cb)',
      ];
});
const flightTips = [
  [8, 9, 1],
  [12, 25, 1.08],
  [16, 41, 1.14],
  [22, 57, 1.15],
  [31, 71, 1.03],
  [43, 83, 0.93],
  [58, 91, 0.86],
  [72, 94, 0.75],
];
const covertTips = [
  [25, 25, 0.92],
  [32, 38, 0.94],
  [40, 51, 0.96],
  [50, 61, 0.89],
  [62, 70, 0.78],
];
const downTips = [
  [54, 49, 0.82],
  [65, 57, 0.77],
  [76, 65, 0.69],
  [85, 73, 0.61],
];
function featherPose([x, y, width]: number[], rootX: number, rootY: number) {
  const dx = rootX - x,
    dy = rootY - y;
  const direction = (Math.atan2(dy, dx) * 180) / Math.PI;
  const length = Math.hypot(dx, dy) / 100;
  return `translate(${x} ${y}) rotate(${direction}) scale(${length} ${width})`;
}
const featherLayers = [
  {
    poses: flightTips.map((tip) => featherPose(tip, 107, 72)),
    fill: 'var(--wing-dark)',
    detail: 0.68,
  },
  {
    poses: covertTips.map((tip) => featherPose(tip, 108, 70)),
    fill: 'var(--wing-mid)',
    detail: 0.56,
  },
  {
    poses: downTips.map((tip) => featherPose(tip, 107, 69)),
    fill: 'var(--wing-light)',
    detail: 0.39,
  },
];

const motionAvailable = ref(false);
let unsubscribe: (() => void) | undefined;
const syncMotion = () => {
  motionAvailable.value = MotionPolicy?.allowsMotion() === true;
};
onMounted(() => {
  if (!props.scene) return;
  unsubscribe = MotionPolicy?.subscribe(syncMotion);
});
onBeforeUnmount(() => {
  unsubscribe?.();
});
</script>

<template>
  <svg
    class="scene-wing-art"
    :data-wing="id"
    :data-facing="facing"
    :data-motion="animate && motionAvailable ? (moving ? 'walk' : 'idle') : undefined"
    viewBox="0 0 220 116"
    aria-hidden="true"
    :style="{
      '--wing-dark': palette[0],
      '--wing-mid': palette[1],
      '--wing-light': palette[2],
      '--wing-edge': palette[3],
    }"
  >
    <g
      v-for="side in [1, -1]"
      :key="side"
      :data-side="side"
      :transform="side === 1 ? '' : 'translate(220) scale(-1 1)'"
    >
      <g class="scene-wing-half" stroke-linejoin="round">
        <g v-if="tech">
          <path
            fill="var(--wing-dark)"
            stroke="var(--wing-light)"
            stroke-width="1.7"
            d="M104 74 85 62 58 38 14 11 37 13 82 44 100 62Z M103 79 78 73 48 60 8 39 32 40 72 54 94 69Z M103 83 78 89 48 83 22 70 44 69 76 73 95 76Z"
          />
          <path
            fill="var(--wing-mid)"
            d="M98 66 78 47 30 17 48 22 85 47 98 60Z M93 70 66 57 27 43 44 46 77 56 94 67Z M97 79 74 86 40 76 58 75 81 77Z"
          />
          <path
            fill="none"
            stroke="var(--wing-edge)"
            stroke-width="1.2"
            d="M20 14 58 37 80 53M13 42 48 56 69 66M28 72 50 79 73 83M83 55l10 7m-15 6 11 5"
          />
          <path
            fill="var(--wing-mid)"
            stroke="var(--wing-edge)"
            stroke-width="1.2"
            d="M88 72 100 70 109 76 106 86 93 88 85 84Z M83 84 98 83 104 91 101 101 78 103 72 99 75 89Z"
          />
          <path
            fill="var(--wing-dark)"
            stroke="var(--wing-light)"
            stroke-width="1.4"
            d="M77 88 92 87 96 92 94 98 77 100 70 96 72 91Z"
          />
          <path
            fill="none"
            stroke="var(--wing-edge)"
            stroke-width="1.35"
            d="m78 91 1 5m4-5 1 4m4-5 1 4M94 77l6-2 5 3"
          />
          <path
            fill="var(--wing-light)"
            stroke="var(--wing-edge)"
            stroke-width="1.2"
            d="m72 90 3 2-2 5-4-1 1-5Z"
          />
          <path fill="var(--wing-edge)" d="m61 41 3 1-2 2Zm-8 18 3 1-2 2Zm10 21 3 1-2 2Z" />
        </g>
        <g v-else>
          <g v-for="layer in featherLayers" :key="layer.fill">
            <g v-for="pose in layer.poses" :key="pose" :transform="pose">
              <path
                :fill="layer.fill"
                stroke="var(--wing-light)"
                stroke-width=".8"
                d="M0 0C18-4 46-8 70-7Q91-7 100 0 94 7 77 8 53 9 34 5L32 4 31 6 20 4 18 3 17 4Z"
              />
              <path
                fill="var(--wing-mid)"
                opacity=".64"
                d="M5 0Q44-5 71-4 91-4 99 0 87 1 72 1 42-1 5 0Z"
              />
              <path
                fill="none"
                stroke="var(--wing-edge)"
                stroke-width=".85"
                :opacity="layer.detail"
                d="M9 0Q49-2 96 0M27 0l9-3m-5 4 8 3m7-5 10-5m-5 6 11 5m3-6 11-5m-4 7 10 5m1-6 8-3"
              />
            </g>
          </g>
        </g>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.scene-wing-art {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  pointer-events: none;
  overflow: visible;
}
.scene-wing-art[data-facing='left'] [data-side='1'],
.scene-wing-art[data-facing='right'] [data-side='-1'] {
  opacity: 0.78;
}
.scene-wing-half {
  transform-origin: 106px 72px;
}
.scene-wing-art[data-motion='idle'] .scene-wing-art[data-facing='left'] [data-side='1'],
.scene-wing-art[data-facing='right'] [data-side='-1'] {
  opacity: 0.78;
}
.scene-wing-half {
  --wing-tilt: 2deg;
  animation: wing-breathe 2.8s ease-in-out infinite alternate;
}
.scene-wing-art[data-motion='walk'] .scene-wing-art[data-facing='left'] [data-side='1'],
.scene-wing-art[data-facing='right'] [data-side='-1'] {
  opacity: 0.78;
}
.scene-wing-half {
  --wing-tilt: 7deg;
  animation: wing-breathe 640ms ease-in-out infinite alternate;
}
@keyframes wing-breathe {
  from {
    transform: rotate(calc(var(--wing-tilt) * -0.4));
  }
  to {
    transform: rotate(var(--wing-tilt));
  }
}
@media (prefers-reduced-motion: reduce) {
  .scene-wing-art[data-motion] .scene-wing-art[data-facing='left'] [data-side='1'],
  .scene-wing-art[data-facing='right'] [data-side='-1'] {
    opacity: 0.78;
  }
  .scene-wing-half {
    animation: none;
  }
}
</style>
