<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { motionAllowed, watchMotionCancellation } from '../services/motion-lifetime.js';

const props = defineProps<{
  design: string;
  alternate: boolean;
  play?: boolean;
  scene?: boolean;
}>();
const emit = defineEmits<{ finished: [] }>();
const swatch = (color: string) => 'var(--stitch-artwork-swatch-' + color + ')';
const colors: Record<string, [string[], string[]]> = {
  'trail-cherry-blossom': [
    ['f472b6', 'fecdd3', '9f1239'],
    ['a855f7', 'fae8ff', '581c87'],
  ],
  'trail-destruction-lightning': [
    ['f43f5e', 'f472b6', '991b1b'],
    ['f97316', 'fef3c7', 'b45309'],
  ],
  'trail-frost': [
    ['7dd3fc', 'e0f2fe', '0369a1'],
    ['6ee7b7', 'ccfbf1', '0f766e'],
  ],
  'trail-glowing-runes': [
    ['fbbf24', 'fef3c7', '78350f'],
    ['38bdf8', 'a5f3fc', '0369a1'],
  ],
  'trail-galaxy': [
    ['60a5fa', 'e0e7ff', '7e22ce'],
    ['fbbf24', 'fef3c7', 'b45309'],
  ],
  'trail-sword-formation': [
    ['67e8f9', 'f8fafc', '475569'],
    ['ef4444', 'fcd34d', '7f1d1d'],
  ],
  'trail-black-hole': [
    ['dc2626', 'f87171', '450a0a'],
    ['a855f7', 'f8fafc', '581c87'],
  ],
  'trail-dragon-spine': [
    ['f59e0b', 'fef3c7', '991b1b'],
    ['38bdf8', 'bae6fd', '312e81'],
  ],
};
const paint = computed(() => {
  const [main, light, dark] = colors[props.design]?.[props.alternate ? 1 : 0] || [];
  return {
    '--trail-main': swatch(main),
    '--trail-light': swatch(light),
    '--trail-dark': swatch(dark),
  };
});
const ribbonColors = computed(() =>
  (props.alternate
    ? ['fecdd3', 'fed7aa', 'fef3c7', 'bbf7d0', 'a5f3fc', '93c5fd', 'e9d5ff']
    : ['f43f5e', 'f97316', 'facc15', '34d399', '67e8f9', '3b82f6', 'a855f7']
  ).map(swatch),
);
const lightning =
  'M78 50 66 40 59 42 51 32 39 28 31 13 18 10 M78 50 89 37 96 35 103 21 115 19 124 9 143 4 M78 50 99 53 111 45 118 48 132 38 154 37 M78 50 88 61 84 68 96 73 102 92 119 96 M78 50 59 59 49 56 39 69 25 74 8 88 M51 32 49 20 38 17 M103 21 104 10 113 4 M111 45 112 33 120 29 M96 73 112 76 127 86 M39 69 26 66 14 71';
const sparks = [
  [27, 57, 2],
  [40, 48, 2.5],
  [49, 69, 2],
  [70, 31, 3],
  [78, 59, 2],
  [95, 24, 3],
  [110, 49, 2],
  [127, 31, 3],
  [142, 26, 2],
];
const star = 'M0-5 1-1 5 0 1 1 0 5-1 1-5 0-1-1Z';
const petals = [
  [33, 59, -36, 0.84],
  [57, 49, 43, 1.06],
  [80, 61, -19, 1],
  [101, 32, 26, 1.13],
  [122, 48, 58, 0.82],
  [137, 28, -18, 0.59],
];
const ice =
  'M80 53 72 46 69 36 55 30 48 20 M72 46 55 45 43 51 M80 53 104 51 112 37 133 31 M104 51 119 57 134 51 M80 53 79 69 67 80 51 83 M79 69 89 81 108 84 M80 53 54 60 42 68 23 67 M54 60 52 71 38 82 M80 53 85 40 92 30 93 18 M85 40 97 39 107 26';
const sword = 'M0-23 5-15 3 10 8 10 8 13 2 13 2 22-2 22-2 13-8 13-8 10-3 10-5-15Z';
const ribbon = 'M13 76 C31 96 77 72 91 56 C112 34 61 34 68 21 C73 9 117 9 147 22';
const playing = ref(false);
let release: (() => void) | undefined;
function finish() {
  release?.();
  release = undefined;
  playing.value = false;
  if (props.play) emit('finished');
}
watch(
  () => props.play,
  (play) => {
    release?.();
    release = undefined;
    playing.value = Boolean(play && motionAllowed());
    if (playing.value) release = watchMotionCancellation(finish);
    else if (play) emit('finished');
  },
  { immediate: true },
);
onBeforeUnmount(() => release?.());
</script>

<template>
  <svg
    class="walk-trail-art"
    :data-design="design"
    :data-playing="playing || undefined"
    :data-scene="scene || undefined"
    :style="paint"
    viewBox="0 0 160 100"
    aria-hidden="true"
    @animationend.self="finish"
  >
    <g v-if="design === 'trail-cherry-blossom'" class="trail-forms">
      <g
        v-for="[x, y, angle, size] in petals"
        :key="x"
        :transform="'translate(' + x + ' ' + y + ') rotate(' + angle + ') scale(' + size + ')'"
      >
        <path
          class="trail-outline"
          d="M-3 13C-10 6-13-3-9-10 1-16 5-17 10-13l-3 5 6-1C13 1 6 10-3 13Z"
        />
        <path class="trail-highlight" d="M-3 11c-4-6-6-12-5-19l4 7 13-6c-2 8-6 14-12 18Z" />
        <path class="trail-vein" d="M0 10 1-3m0 8 5-4M1 3-4-1" />
      </g>
    </g>
    <g v-else-if="design === 'trail-destruction-lightning'" fill="none" stroke-linejoin="round">
      <path :d="lightning" stroke="var(--trail-dark)" stroke-width="15" opacity=".5" />
      <path :d="lightning" stroke="var(--trail-main)" stroke-width="9" />
      <path :d="lightning" stroke="var(--trail-light)" stroke-width="5" />
      <path :d="lightning" stroke="var(--stitch-artwork-swatch-09090b)" stroke-width="3" />
      <circle cx="78" cy="50" r="4" fill="var(--trail-light)" />
    </g>
    <g v-else-if="design === 'trail-frost'" class="trail-forms">
      <ellipse cx="79" cy="54" rx="65" ry="20" class="trail-halo" />
      <path d="m22 68 31-11 14-18 23-18 33 16 15 22-23 26-26 4-35-7Z" class="trail-halo" />
      <path :d="ice" fill="none" stroke="var(--trail-dark)" stroke-width="7" />
      <path :d="ice" fill="none" stroke="var(--trail-main)" stroke-width="4.4" />
      <path :d="ice" fill="none" stroke="var(--trail-light)" stroke-width="1.5" />
      <path
        class="trail-highlight"
        d="m79 49 10 5-8 7-9-7Zm32-15 4-4 4 4-4 4ZM41 67l4-7 4 7-4 3Z"
      />
    </g>
    <g
      v-else-if="design === 'trail-rainbow'"
      fill="none"
      stroke-linecap="round"
      transform="translate(11 8) scale(.86)"
    >
      <path
        :d="ribbon"
        stroke="var(--stitch-artwork-swatch-1e1b4b)"
        stroke-width="40"
        opacity=".48"
      />
      <path
        v-for="(color, i) in ribbonColors"
        :key="color"
        :d="ribbon"
        :stroke="color"
        stroke-width="5.1"
        :transform="'translate(0 ' + (i * 4.65 - 14) + ')'"
      />
      <path
        :d="ribbon"
        stroke="var(--stitch-artwork-swatch-f8fafc)"
        stroke-width="1.5"
        opacity=".8"
        transform="translate(0 -5)"
      />
      <path
        v-for="[x, y] in [
          [42, 76],
          [90, 60],
          [104, 43],
          [82, 22],
          [134, 25],
        ]"
        :key="x"
        :d="star"
        :transform="'translate(' + x + ' ' + y + ')'"
        fill="var(--stitch-artwork-swatch-f8fafc)"
      />
    </g>
    <g v-else-if="design === 'trail-glowing-runes'" class="trail-forms">
      <ellipse cx="80" cy="54" rx="66" ry="31" class="trail-halo" />
      <ellipse cx="80" cy="54" rx="66" ry="30" class="trail-ring" />
      <ellipse cx="80" cy="54" rx="53" ry="23" class="trail-ring" stroke-dasharray="2 5" />
      <path
        class="trail-ring"
        d="M14 54h17m98 0h17M80 23v10m0 42v10M43 54l8-10 8 10-8 10-8-10m8 10v9m21-25 8-8 8 8-8 8-8-8m8 8v13m18-20h16l-8 7 8 7h-16"
      />
      <path class="trail-highlight" d="M80 45l4 4-4 4-4-4Z" />
    </g>
    <g v-else-if="design === 'trail-galaxy'" class="trail-forms trail-galaxy">
      <path class="trail-halo" d="M10 82Q55 74 142 19q-38-8-71 19Z" />
      <path
        fill="var(--trail-main)"
        opacity=".63"
        d="M17 76C66 70 100 22 147 17 112 29 87 75 17 76Z"
      />
      <path
        fill="var(--trail-light)"
        opacity=".84"
        d="M25 73C78 57 105 27 148 20 102 37 78 69 25 73Z"
      />
      <circle
        v-for="[x, y, r] in sparks"
        :key="x"
        :cx="x"
        :cy="y"
        :r="r"
        fill="var(--trail-light)"
      />
      <path
        v-for="[x, y] in [
          [60, 54],
          [100, 32],
          [139, 20],
        ]"
        :key="x"
        :d="star"
        :transform="'translate(' + x + ' ' + y + ')'"
        fill="var(--trail-light)"
      />
    </g>
    <g v-else-if="design === 'trail-sword-formation'" class="trail-forms">
      <ellipse cx="80" cy="53" rx="69" ry="31" class="trail-halo" />
      <ellipse cx="80" cy="53" rx="66" ry="30" class="trail-ring" />
      <ellipse cx="80" cy="53" rx="57" ry="25" class="trail-ring" stroke-dasharray="4 3" />
      <path class="trail-ring" d="M45 31 59 69 117 57ZM25 53h14m82 0h14m-55-23v12m0 22v12" />
      <g
        v-for="[x, y, angle] in [
          [80, 28, 180],
          [47, 67, 64],
          [113, 67, -64],
        ]"
        :key="x"
        :transform="'translate(' + x + ' ' + y + ') rotate(' + angle + ') scale(.86)'"
      >
        <path :d="sword" class="trail-outline" />
        <path d="M-1-19 0 7 3-14Z" class="trail-highlight" />
      </g>
    </g>
    <g v-else-if="design === 'trail-black-hole'" class="trail-forms trail-black-hole">
      <ellipse cx="80" cy="53" rx="54" ry="22" fill="var(--trail-dark)" opacity=".76" />
      <ellipse
        cx="80"
        cy="53"
        rx="51"
        ry="18"
        fill="var(--stitch-artwork-swatch-09090b)"
        stroke="var(--trail-main)"
        stroke-width="6"
      />
      <path
        d="M31 52a49 17 0 0 1 96-4m-2 9a47 16 0 0 1-83 7"
        fill="none"
        stroke="var(--trail-light)"
        stroke-width="1.8"
      />
      <path
        class="trail-highlight"
        d="m23 34 10 6-5 1Zm110 24 11-3-8 6Zm-25-24 3-10 2 7Zm-61 35-4 10-2-6Z"
      />
    </g>
    <g v-else-if="design === 'trail-dragon-spine'" class="trail-forms">
      <path
        fill="var(--trail-dark)"
        opacity=".64"
        d="M11 77q21-5 46-20t79-27l9 15q-29 22-67 25T11 77Z"
      />
      <g
        v-for="[x, y, s] in [
          [122, 39, 1.05],
          [101, 46, 0.92],
          [82, 53, 0.8],
          [64, 59, 0.66],
          [48, 64, 0.52],
          [34, 68, 0.38],
        ]"
        :key="x"
        :transform="'translate(' + x + ' ' + y + ') scale(' + s + ')'"
      >
        <path class="trail-outline" d="M-19 5-5-12 10-20 20-9 13 7-6 17Z" />
        <path d="m-14 4 24-24 7 10-8 5-4 10-22 4Z" fill="var(--trail-dark)" />
        <path class="trail-highlight" d="m-15 5 25-25 4 7L4-2Z" />
      </g>
      <path d="m9 77 18-11-6 9Z" class="trail-highlight" />
    </g>
  </svg>
</template>

<style scoped>
.walk-trail-art {
  display: block;
  width: 100%;
  height: 100%;
}
.trail-outline {
  fill: var(--trail-main);
  stroke: var(--trail-dark);
  stroke-width: 2.5;
}
.trail-highlight {
  fill: var(--trail-light);
}
.trail-vein {
  fill: none;
  stroke: var(--trail-dark);
  stroke-width: 1;
}
.trail-halo {
  fill: var(--trail-dark);
  opacity: 0.48;
}
.trail-ring {
  fill: none;
  stroke: var(--trail-main);
  stroke-width: 2.6;
}
.trail-forms {
  transform-origin: center;
}
.walk-trail-art[data-playing] {
  animation: trail-preview 720ms ease-out both;
}
.walk-trail-art[data-scene] .trail-black-hole,
.walk-trail-art[data-playing] .trail-black-hole {
  animation: trail-inward 420ms ease-in both;
}
.walk-trail-art[data-scene] .trail-galaxy,
.walk-trail-art[data-playing] .trail-galaxy {
  animation: trail-outward 420ms ease-out both;
}
@keyframes trail-preview {
  0% {
    opacity: 0.24;
  }
  34%,
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0.72;
  }
}
@keyframes trail-inward {
  from {
    transform: scale(1);
  }
  to {
    transform: scale(0.24);
  }
}
@keyframes trail-outward {
  from {
    transform: scale(0.72);
  }
  to {
    transform: scale(1.22);
  }
}
</style>
