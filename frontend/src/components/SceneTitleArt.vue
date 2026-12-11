<script setup lang="ts">
import { computed, useId } from 'vue';
import { cosmetic } from '../contracts/scene-cosmetics';
const props = defineProps<{ id: string; scene?: boolean }>();
const style = computed(() => cosmetic(props.id));
const themes: Record<string, readonly string[]> = {
  'royal-gold': ['fef3c7', 'fbbf24', '78350f', '09090b'],
  imperial: ['fef3c7', 'd6b384', '78350f', '09090b'],
  infernal: ['fecdd3', 'ef4444', '7f1d1d', '450a0a'],
  ink: ['f8fafc', '94a3b8', '475569', '0c0a09'],
  pearl: ['fae8ff', 'f0abfc', '9f1239', '4a044e'],
  banner: ['fed7aa', 'f97316', 'b45309', '451a03'],
  sky: ['e0f2fe', '7dd3fc', '0369a1', '1e3a8a'],
  grove: ['ccfbf1', '6ee7b7', '0f766e', '134e4a'],
  moon: ['e9d5ff', 'c4b5fd', '6d28d9', '312e81'],
  solar: ['fef3c7', 'fbbf24', 'b45309', '7c2d12'],
};
const icons: Record<string, string> = {
  citizen: 'm100 4 5 5 7-3-2 8-10 5-10-5-2-8 7 3Z M96 20h8m-10 3h12',
  'demon-general': 'M94 19q12-2 16-16l-7 4-8 8Z M86 23l19-17m-13 15-4-3',
  raider: 'M89 21l4-11 5 5 7-10 4 15Z',
  kao: 'M90 9h20v13H90Zm3 4h14m-14 5h10',
  night: 'M91 16c0-13 18-13 18 0v4l-5 3h-8l-5-3Zm4 0h2m6 0h2',
  ceramic: 'M91 15l-3-5 7 2h10l7-2-3 5v7H91Zm5 4v1m8-1v1',
  conspirator: 'M94 22V6l15 3-4 4 4 3-15 1',
  bluebird: 'M89 12q10 5 18-6l4 5-10 10-13 1 6-4Z',
  grass: 'M100 23V10m0 8q-9 0-10-8 7 1 10 8Zm0-3q8-1 10-9-7 1-10 9Z',
  azure: 'M89 19q5-10 10-1 4 7 12-4m-18 5 0 3m12-3v4',
  sealer: 'M91 8h18v14H91Zm3 3 12 8m-12 0 12-8',
  bull: 'M89 23l6-8 4 3 10-10m-7 0h7v7',
  onii: 'M93 7h14v14H93Zm3 3h8m-8 4h8m-8 4h5',
  avocado: 'M100 6q8 6 8 12c0 8-16 8-16 0q0-6 8-12Zm0 8a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
  sun: 'M100 5v3m0 14v3m-10-10h3m14 0h3m-17-7 2 2m10 10 2 2m-14 0 2-2m10-10 2-2M100 10a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z',
  moon: 'M104 7c-9 2-10 11-3 14q-11 2-11-6 0-9 14-8Zm4 3v6m-3-3h6',
  adult: 'M92 17l4 4 12-11m-13-2h10',
  ugly: 'M92 10l5 3m6 0 5-3m-12 10q4-5 8 0',
  otaku: 'M89 13h9v8h-9Zm13 0h9v8h-9Zm-4 3h4',
  baton: 'M92 22l11-15 4 3-11 15Zm12-16 4-2 3 3-2 4',
  cat: 'M90 20V8l7 5h6l7-5v12l-10 4Zm6-3h1m6 0h1',
};
const accents: Record<string, string> = {
  citizen: 'fef3c7',
  'demon-general': '6ee7b7',
  raider: 'f97316',
  kao: 'd6b384',
  night: 'c4b5fd',
  ceramic: '7dd3fc',
  conspirator: 'fbbf24',
  bluebird: 'fef3c7',
  grass: 'fbbf24',
  azure: 'c4b5fd',
  sealer: '7dd3fc',
  bull: '6ee7b7',
  onii: 'fbbf24',
  avocado: 'fef3c7',
  sun: 'ef4444',
  moon: '7dd3fc',
  adult: 'fbbf24',
  ugly: 'f97316',
  otaku: 'c4b5fd',
  baton: '7dd3fc',
  cat: 'fecdd3',
};
// Separate the background and trim even when titles share a colour family.
const titleTones: Record<string, readonly [string, string, string]> = {
  'demon-general': ['d6b384', '15803d', '14532d'],
  raider: ['ef4444', '991b1b', '450a0a'],
  kao: ['d6b384', '926239', '292524'],
  night: ['94a3b8', '334155', '060e20'],
  ceramic: ['bae6fd', '0284c7', '1e293b'],
  conspirator: ['f59e0b', 'b45309', '292524'],
  bluebird: ['38bdf8', '0369a1', '060e20'],
  grass: ['86efac', '16a34a', '14532d'],
  azure: ['60a5fa', '1d4ed8', '1e3a8a'],
  sealer: ['c0c1ff', '4338ca', '1e1b4b'],
  bull: ['fbbf24', '926239', '134e4a'],
  onii: ['f472b6', '9f1239', '881337'],
  avocado: ['bbf7d0', '059669', '292524'],
  sun: ['facc15', 'ea580c', '7c2d12'],
  moon: ['a5f3fc', '2563eb', '312e81'],
  adult: ['fcd34d', 'd97706', '451a03'],
  ugly: ['a8a29e', '78716c', '1c1917'],
  otaku: ['c084fc', '9333ea', '3b0764'],
  baton: ['67e8f9', '06b6d4', '134e4a'],
  cat: ['f0abfc', 'c026d3', '4a044e'],
};
const badgeGradient = useId();
const fieldGradient = useId();
const ornaments = [
  'M27 29l4 4-4 4-4-4Zm9 9 2 2-2 2-2-2Z',
  'M23 37q3-10 13-11-4 9-13 11Zm3 2 10-8',
  'M24 34h10m-5-5v10m-8 3h5',
  'M22 37l7-6 6 6-6 3Z',
];
const design = computed(() => props.id.replace(/^title-/, ''));
const palette = computed(() => {
  const [ink, defaultLine, defaultShadow, defaultBase] =
    themes[style.value?.art || 'ink'] || themes.ink;
  const [line, shadow, base] = titleTones[design.value] ?? [
    defaultLine,
    defaultShadow,
    defaultBase,
  ];
  const color = (suffix: string) => 'var(--stitch-artwork-swatch-' + suffix + ')';
  return {
    '--badge-ink': color(ink),
    '--badge-line': color(line),
    '--badge-shadow': color(shadow),
    '--badge-base': color(base),
    '--badge-accent': color(accents[design.value] || line),
    '--badge-outline-paint': 'url(#' + badgeGradient + ')',
    '--badge-fill-paint': 'url(#' + fieldGradient + ')',
  };
});
const ornament = computed(
  () => ornaments[Object.keys(icons).indexOf(design.value) % ornaments.length] ?? ornaments[0],
);
const demonGeneral = computed(() => props.id === 'title-demon-general');
const royal = computed(() => props.id === 'title-citizen');
const frame = computed(() =>
  royal.value
    ? 'M43 22 61 12h19l20-10 20 10h19l18 10 11 9-11 13-18 7H61l-18-7-11-13Z'
    : 'M17 20q16-4 26-10h37l20-8 20 8h37q12 7 26 10l12 8-12 18-13 5H30l-13-5L5 28Z',
);
</script>
<template>
  <span
    v-if="style"
    class="scene-title-art"
    :class="{ 'is-in-scene': scene, 'is-royal': royal }"
    :style="palette"
  >
    <svg viewBox="0 0 200 56" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient :id="badgeGradient">
          <stop class="badge-stop-accent" />
          <stop offset=".55" class="badge-stop-line" />
          <stop offset="1" class="badge-stop-ink" />
        </linearGradient>
        <linearGradient :id="fieldGradient" x2="0" y2="1">
          <stop class="badge-stop-shadow" />
          <stop offset=".75" class="badge-stop-base" />
        </linearGradient>
      </defs>
      <template v-if="royal">
        <g
          v-for="(transform, side) in ['', 'translate(200 0) scale(-1 1)']"
          :key="side"
          class="badge-wing"
          :transform="transform"
        >
          <path
            class="wing-outline"
            d="M47 40C27 39 13 26 3 4c9 7 18 11 28 14 7 2 12 7 17 14l7 3-8 5Z"
          />
          <path
            class="wing-feathers"
            d="M8 11c15 12 24 7 37 24M13 20q10 6 19 7m-12 1q10 5 17 4m-9 4 12 1M33 21q8 6 11 12"
          />
          <path class="wing-highlight" d="M9 10q13 9 24 11m-21-5q7 6 16 7" />
        </g>
      </template>
      <path class="badge-field" :d="frame" />
      <path class="badge-border" :d="frame" />
      <path
        class="badge-detail"
        :d="
          royal
            ? 'M41 32 62 47h76l21-15M47 25 63 16h17m40 0h17l16 9'
            : 'M12 29 31 45h138l19-16M22 23l29-8h29m40 0h29l29 8M47 47h106'
        "
      />
      <g v-if="demonGeneral" class="badge-engraving">
        <g
          v-for="(transform, side) in ['', 'translate(200 0) scale(-1 1)']"
          :key="side"
          :transform="transform"
        >
          <path class="badge-plate" d="M12 27 34 23l12-10 12 3-13 10-9 14-13 1Z" />
          <path class="badge-detail" d="M18 28l12 3 17-12m-25 16 8 2 9-10m-6 12 7-6" />
          <path class="badge-jewels" d="m38 25 4 3-4 3-4-3Z" />
          <path class="badge-detail" d="m53 13 7 2 6-7 7 5 8-5m-35 37 12-5 7 4 11-2" />
        </g>
        <path class="badge-plate" d="m86 17 3-10 7 3 4-7 4 7 7-3 3 10-14 8Z" />
        <path class="badge-jewels" d="m100 8 3 7-3 3-3-3Z" />
      </g>
      <path v-if="!demonGeneral" class="badge-emblem" :d="icons[design] || 'M100 7l8 8-8 8-8-8Z'" />
      <g v-if="!royal && !demonGeneral" class="badge-ornament">
        <path :d="ornament" />
        <path :d="ornament" transform="translate(200 0) scale(-1 1)" />
      </g>
      <path v-if="royal" class="badge-jewels" d="M50 27l4 4-4 4-4-4Zm100 0 4 4-4 4-4-4Z" />
    </svg>
    <strong>{{ style.label }}</strong>
  </span>
</template>
<style scoped>
.scene-title-art {
  position: relative;
  isolation: isolate;
  display: inline-grid;
  inline-size: min(100%, 190px);
  min-block-size: 52px;
  place-items: end center;
  padding-block-end: var(--stitch-space-8);
  color: var(--badge-ink);
  font-family: var(--stitch-font-family);
  font-size: var(--stitch-text-hint);
  letter-spacing: 0.045em;
  text-align: center;
}
.scene-title-art strong {
  font-weight: 800;
  line-height: 1.2;
  text-shadow: 0 1px var(--badge-base);
}
.scene-title-art svg {
  position: absolute;
  inset: 0;
  z-index: -1;
  inline-size: 100%;
  block-size: 100%;
}
.badge-field {
  fill: var(--badge-fill-paint);
  stroke: var(--badge-shadow);
  stroke-width: 5;
}
.badge-border {
  fill: none;
  stroke: var(--badge-outline-paint);
  stroke-width: 2;
}
.badge-stop-accent {
  stop-color: var(--badge-accent);
}
.badge-stop-line {
  stop-color: var(--badge-line);
}
.badge-stop-ink {
  stop-color: var(--badge-ink);
}
.badge-stop-shadow {
  stop-color: var(--badge-shadow);
}
.badge-stop-base {
  stop-color: var(--badge-base);
}
.badge-plate {
  fill: var(--badge-shadow);
  stroke: var(--badge-outline-paint);
  stroke-width: 1.2;
}
.badge-ornament {
  fill: none;
  stroke: var(--badge-accent);
  stroke-width: 1.4;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.badge-detail,
.badge-emblem,
.badge-jewels {
  fill: none;
  stroke: var(--badge-ink);
  stroke-linecap: round;
  stroke-linejoin: round;
}
.badge-detail {
  stroke-width: 0.9;
  opacity: 0.66;
}
.badge-emblem {
  stroke-width: 1.6;
}
.badge-jewels {
  stroke: var(--badge-line);
  stroke-width: 1.2;
}
.wing-outline {
  fill: var(--badge-shadow);
  stroke: var(--badge-line);
  stroke-width: 1.5;
  stroke-linejoin: round;
}
.wing-feathers,
.wing-highlight {
  fill: none;
  stroke-linecap: round;
}
.wing-feathers {
  stroke: var(--badge-line);
  stroke-width: 1.15;
}
.wing-highlight {
  stroke: var(--badge-ink);
  stroke-width: 0.8;
}
.scene-title-art.is-royal.is-in-scene {
  inline-size: clamp(118px, 16vw, 132px);
  max-inline-size: none;
  margin-block-end: var(--stitch-space-4);
}
.scene-title-art.is-royal.is-in-scene strong {
  position: absolute;
  inset-block-start: 65%;
  inset-inline-start: 50%;
  transform: translate(-50%, -50%);
  font-size: calc(var(--stitch-text-hint) * 0.76);
  line-height: 1;
  white-space: nowrap;
}
.scene-title-art.is-in-scene {
  inline-size: max-content;
  min-inline-size: 94px;
  max-inline-size: 118px;
  min-block-size: 0;
  block-size: var(--scene-title-height, 28px);
  padding-inline: var(--stitch-space-16);
  padding-block-end: var(--stitch-space-4);
  margin-block-start: var(--scene-title-separation, 2px);
  font-size: calc(var(--stitch-text-hint) * 0.9);
  pointer-events: none;
}
</style>
