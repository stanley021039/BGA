<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { bossTombstoneId, cosmetic, tombstoneDuration } from '../contracts/scene-cosmetics';
import { motionAllowed, watchMotionCancellation } from '../services/motion-lifetime.js';

const props = defineProps<{ id: string; play?: boolean }>();
const emit = defineEmits<{ finished: [] }>();
const item = computed(() => cosmetic(props.id));
const designs = {
  [bossTombstoneId]: [['1e293b', '1c1917', 'd6b384', 'c084fc']],
  'round-memorial': [
    ['64748b', '475569', '94a3b8', 'e2e8f0'],
    ['b48a5a', '926239', 'd6b384', 'fef3c7'],
  ],
  'vine-memorial': [
    ['94a3b8', '64748b', '15803d', '86efac'],
    ['a8a29e', '78716c', '991b1b', 'fb923c'],
  ],
  'pixel-memorial': [
    ['0ea5e9', '0369a1', '7dd3fc', 'e0f2fe'],
    ['f59e0b', 'b45309', 'fcd34d', 'fef3c7'],
  ],
  'crystal-memorial': [
    ['0ea5e9', '0369a1', '38bdf8', '7dd3fc'],
    ['9333ea', '6b21a8', 'c084fc', 'e9d5ff'],
  ],
  'hero-tower': [
    ['312e81', '1e1b4b', 'facc15', 'fef3c7'],
    ['475569', '1e293b', 'bae6fd', 'f8fafc'],
  ],
  'lantern-memorial': [
    ['d97706', '78350f', 'f59e0b', 'fef3c7'],
    ['94a3b8', '475569', 'e2e8f0', 'f8fafc'],
  ],
  'eclipse-memorial': [
    ['4338ca', '1e1b4b', '312e81', 'e0e7ff'],
    ['c2410c', '451a03', '7c2d12', 'fed7aa'],
  ],
  'golden-pyramid': [
    ['b48a5a', '926239', 'f59e0b', 'fef3c7'],
    ['0f766e', '134e4a', '14b8a6', 'ccfbf1'],
  ],
  'firmament-memorial': [
    ['0ea5e9', '0369a1', '7dd3fc', 'e0f2fe'],
    ['9333ea', '6d28d9', 'f0abfc', 'fae8ff'],
  ],
  'throne-memorial': [
    ['d97706', '78350f', 'f59e0b', 'facc15'],
    ['1c1917', '1e293b', '2563eb', '7dd3fc'],
  ],
} as const;
type Tombstone = keyof typeof designs;
const design = computed(() => (item.value?.art || item.value?.variantOf || props.id) as Tombstone);
const palette = computed(() => designs[design.value]?.[item.value?.variantOf ? 1 : 0]);
const viewBox = computed(() => {
  if (design.value === bossTombstoneId) return '18 5 204 300';
  if (design.value === 'firmament-memorial') return '8 0 224 338';
  if (design.value === 'throne-memorial') return '2 4 276 334';
  if (design.value === 'hero-tower') return '45 7 211 274';
  if (design.value === 'golden-pyramid') return '27 13 267 251';
  return '18 24 184 207';
});
const paint = computed(() => {
  if (!palette.value) return {};
  const [body, shade, accent, light] = palette.value.map(
    (hex) => `var(--stitch-artwork-swatch-${hex})`,
  );
  return {
    '--tomb-body': body,
    '--tomb-shade': shade,
    '--tomb-accent': accent,
    '--tomb-light': light,
    '--formation': tombstoneDuration(props.id) + 'ms',
    '--throne-upholstery': item.value?.variantOf
      ? 'var(--stitch-artwork-swatch-1d4ed8)'
      : 'var(--stitch-artwork-swatch-991b1b)',
  };
});

const playing = ref(false);
let stopWatching: (() => void) | undefined;
function end() {
  stopWatching?.();
  stopWatching = undefined;
  playing.value = false;
  emit('finished');
}
watch(
  () => props.play,
  (play) => {
    if (!play) {
      if (playing.value) end();
      return;
    }
    if (!motionAllowed()) {
      end();
      return;
    }
    playing.value = true;
    stopWatching = watchMotionCancellation(end);
  },
  { immediate: true },
);
watch(
  () => props.id,
  () => {
    if (playing.value) end();
  },
);
onBeforeUnmount(() => stopWatching?.());
</script>

<template>
  <svg
    v-if="palette"
    class="scene-tombstone-art"
    :data-design="design"
    :data-rarity="design === bossTombstoneId ? 'epic' : item?.rarity"
    :data-playing="playing || undefined"
    :viewBox="viewBox"
    :style="paint"
    aria-hidden="true"
    @animationend.self="end"
  >
    <template v-if="design === bossTombstoneId">
      <ellipse class="ground" cx="120" cy="281" rx="96" ry="18" />
      <path class="obsidian-crack" d="m29 291 34-9 17 4 25-11 13 1 19-14 9 7 29-2 8 11 27 4" />
      <g class="obsidian-base">
        <path class="shade" d="m35 269 29-17h113l29 17v12l-28 11H64l-29-11z" />
        <path d="m47 256 24-14h99l24 14v13l-23 9H69l-22-9z" />
        <path class="shade" d="m61 243 22-13h75l22 13v12l-21 9H82l-21-9z" />
        <path class="detail" d="m37 270 28 11h112l29-11m-159-13 24 10h99l24-10" />
        <path class="detail" d="m34 276-12 6 9 5 17-5m143 1 15 8 13-6-12-6" />
      </g>
      <g class="obsidian-monolith">
        <path class="shade" d="m71 241 8-74 12-21 5-97 25-34 26 34 6 97 12 21 8 74-25 13H94z" />
        <path d="m96 49 25-34v224l-27 15-9-16 7-87z" />
        <path
          class="inset"
          d="m121 40 16 20 6 75-10 18 8 21 4 57-24 12-24-12 4-57 8-21-10-18 6-75z"
        />
        <path d="m71 240 8-73 13-17-5 76 8 26zm102 0-8-73-13-17 5 76-9 26z" />
        <path class="detail" d="M99 70 88 201l-8 30m66-161 9 131 8 30M85 246l-9-10m82 10 9-10" />
        <path class="obsidian-seam" d="M121 18v48l-4 21 5 28-3 34 5 27-4 24 1 62 11 14-8 13 10 8" />
        <path class="obsidian-glow" d="M121 18v48l-4 21 5 28-3 34 5 27-4 24 1 62 11 14-8 13 10 8" />
      </g>
    </template>
    <template v-else-if="design === 'firmament-memorial'">
      <ellipse class="ground" cx="120" cy="306" rx="92" ry="18" />
      <g class="star-chart">
        <ellipse class="engraving" cx="120" cy="304" rx="94" ry="18" />
        <ellipse class="engraving chart-ticks" cx="120" cy="304" rx="77" ry="13" />
        <path class="engraving" d="m62 300 25 9 33-17 33 17 25-9m-58-14v34" />
      </g>
      <g class="foundation">
        <ellipse class="shade" cx="120" cy="296" rx="78" ry="14" />
        <ellipse class="accent" cx="120" cy="292" rx="64" ry="9" />
        <path class="engraving" d="M61 292H179M83 288l37 10 37-10" />
      </g>
      <path class="beam beam-left" d="M90 293 101 99l10-35 7 229Z" />
      <path class="beam beam-right" d="m122 293 8-229 10 35 11 194Z" />
      <path
        class="star-dust dust-left light"
        d="m62 240 5 7-5 7-5-7Zm19-87 4 6-4 6-4-6Zm-38 42 3 5-3 5-3-5Z"
      />
      <path
        class="star-dust dust-right light"
        d="m177 234 5 7-5 7-5-7Zm-20-99 4 6-4 6-4-6Zm35 43 3 5-3 5-3-5Z"
      />
      <g class="monument">
        <path d="m94 292 10-218 16-40 16 40 10 218Z" />
        <path class="facet" d="m120 34-16 40 16 218Z" />
        <path class="shade" d="m92 292-16-46 22 10Zm56 0 16-46-22 10Z" />
      </g>
      <g class="crest">
        <ellipse class="engraving" cx="120" cy="64" rx="44" ry="12" />
        <path class="light" d="m120 8 7 18 18 7-18 7-7 18-7-18-18-7 18-7Z" />
      </g>
      <path
        class="engraving star-wake"
        d="M65 85q55-48 110 0M48 106q72-36 144 0"
        pathLength="100"
      />
    </template>
    <template v-else-if="design === 'throne-memorial'">
      <ellipse class="ground" cx="140" cy="308" rx="124" ry="18" />
      <g class="throne-seal">
        <ellipse class="engraving" cx="140" cy="308" rx="122" ry="18" />
        <path class="engraving" d="m140 290 82 18-82 18-82-18Zm-37 18h74" />
      </g>
      <g class="foundation">
        <rect x="26" y="276" width="228" height="26" rx="4" />
        <rect class="shade" x="44" y="256" width="192" height="22" rx="4" />
        <path class="engraving" d="M49 288h49m84 0h49" />
      </g>
      <g class="backrest">
        <path d="M68 256V96l36-24h72l36 24v160Z" />
        <rect class="inset throne-upholstery" x="86" y="92" width="108" height="114" rx="6" />
        <path class="engraving" d="m140 116 16 22-16 22-16-22Z" />
      </g>
      <g class="seat">
        <rect class="throne-upholstery" x="80" y="198" width="120" height="36" rx="4" />
      </g>
      <g class="armrest armrest-left">
        <rect class="shade" x="42" y="174" width="38" height="82" />
        <rect class="accent" x="40" y="162" width="42" height="14" rx="4" />
      </g>
      <g class="armrest armrest-right">
        <rect class="shade" x="200" y="174" width="38" height="82" />
        <rect class="accent" x="198" y="162" width="42" height="14" rx="4" />
      </g>
      <g class="crest">
        <path class="light" d="m104 72 10-38 14 20 12-28 12 28 14-20 10 38Z" />
        <path class="engraving" d="M116 65h48" />
      </g>
      <g class="plaque">
        <rect class="accent" x="114" y="226" width="52" height="66" rx="6" />
        <rect class="light" x="122" y="236" width="36" height="44" rx="3" />
        <path class="detail" d="M130 250h20m-17 10h14m-10 10h6" />
      </g>
      <path
        class="engraving throne-glow"
        d="M140 68H104L68 96v70L50 183v59l25 35 49 15m16-224h36l36 28v70l18 17v59l-25 35-49 15"
        pathLength="100"
      />
      <ellipse class="engraving throne-dust" cx="140" cy="306" rx="116" ry="14" />
    </template>
    <template v-else-if="design === 'hero-tower'">
      <ellipse class="ground" cx="150" cy="250" rx="85" ry="17" />
      <circle class="moon-halo engraving" cx="190" cy="67" r="44" />
      <circle class="hero-moon light" cx="190" cy="67" r="41" />
      <path
        class="hero-inlay"
        :data-letter="item?.variantOf ? 'E' : 'D'"
        fill-rule="evenodd"
        :d="
          item?.variantOf
            ? 'M180 44h33v8h-23v11h18v8h-18v11h23v8h-33Z'
            : 'M180 44h13c16 0 25 10 25 23s-9 23-25 23h-13Zm10 9v28h3c10 0 15-6 15-14s-5-14-15-14Z'
        "
      />
      <g class="hero-step">
        <path class="shade" d="M86 230h126l15 12-15 8H86l-14-8Z" />
        <path class="engraving" d="M101 240h90" />
      </g>
      <g class="hero-body">
        <path class="shade" d="M92 229v-92l12-19 13 19v92Zm90 0v-92l12-19 13 19v92Z" />
        <path d="M111 231V121l11-20h53l14 20v110Z" />
        <path class="shade" d="M172 104l17 17v110h-17Z" />
        <path class="engraving" d="M111 170h76m-75 6h75m-72 45h70" />
        <path class="inset" d="M134 229v-20a15 15 0 1 1 30 0v20Z" />
      </g>
      <g class="hero-roof">
        <path class="shade" d="M107 122l29-32h29l27 32Z" />
        <path d="M129 96l21-55 21 55Z" />
        <path class="accent" d="M131 96h38l-5 8h-28Z" />
        <path class="shade" d="M95 140l9-33 10 33Zm90 0 9-33 10 33Z" />
      </g>
      <g class="hero-clock">
        <circle class="light" cx="149" cy="147" r="17" />
        <path class="detail" d="M149 136v11l8 5m-18-5h2m16 0h2m-10 10v2" />
      </g>
      <path
        class="hero-windows light"
        d="M121 198v-10a4 4 0 0 1 8 0v10Zm48 0v-10a4 4 0 0 1 8 0v10Zm-31-78v-6h9v6Zm15 0v-6h9v6Z"
      />
      <path class="engraving hero-tail" d="M170 33a45 45 0 0 1 60 45" pathLength="100" />
    </template>
    <template v-else-if="design === 'golden-pyramid'">
      <ellipse class="ground" cx="160" cy="236" rx="112" ry="17" />
      <path
        class="engraving pyramid-sand"
        d="M35 225q46-16 83 0t83 0 81 0m-231 12q26-12 51-3"
        pathLength="100"
      />
      <g class="pyramid-base">
        <path class="shade" d="M56 210h208l11 20-15 9H60l-15-9Z" />
        <path class="accent" d="m63 209 31-59h132l31 59Z" />
        <path class="shade" d="m169 150 35 0 46 59h-55Z" />
        <path class="engraving" d="M82 177h151m-162 16h175" />
      </g>
      <g class="pyramid-middle">
        <path d="m94 150 34-64h64l34 64Z" />
        <path class="shade" d="M165 86h27l34 64h-57Z" />
        <path class="engraving" d="M110 123h100m-109 13h117" />
      </g>
      <g class="pyramid-cap">
        <path class="light" d="m128 86 32-63 32 63Z" />
        <path class="accent" d="m160 23 32 63h-33Z" />
      </g>
      <path
        class="engraving pyramid-flow"
        d="M160 25l-31 59h-8l-29 62h-9l-26 57m103-178 31 59h8l29 62h9l26 57"
        pathLength="100"
      />
      <g class="pyramid-door">
        <path class="shade" d="M135 231v-35a25 25 0 0 1 50 0v35Z" />
        <path class="light" d="M148 230v-32a12 12 0 0 1 24 0v32Z" />
        <path class="detail" d="M151 209h18m-17 9h16" />
      </g>
    </template>
    <template v-else>
      <ellipse class="ground" cx="110" cy="212" rx="76" ry="16" />
      <g v-if="design === 'round-memorial'">
        <g class="monument">
          <rect class="shade" x="48" y="182" width="124" height="24" rx="4" />
          <rect x="56" y="172" width="108" height="14" rx="3" />
          <path d="M62 172V96a48 48 0 0 1 96 0v76Z" />
          <path class="accent" d="M72 172V98a38 38 0 0 1 76 0v74Z" />
          <rect x="84" y="114" width="52" height="44" rx="4" />
          <path class="light" d="m110 80 10 12-10 12-10-12Z" />
          <path class="engraving" d="M92 127h36m-31 10h26m-21 10h16" />
        </g>
        <ellipse class="dust" cx="110" cy="207" rx="79" ry="13" />
      </g>
      <g v-else-if="design === 'vine-memorial'">
        <g class="leaves leaves-back">
          <path class="accent" d="M68 130C32 122 24 94 46 84s28 18 28 40Z" />
          <path class="accent" d="M152 122c36-10 44-40 22-50s-28 22-28 44Z" />
        </g>
        <g class="monument">
          <rect class="shade" x="56" y="180" width="108" height="22" rx="4" />
          <path d="m70 180 6-118 34-16 34 16 6 118Z" />
          <path class="facet" d="m80 174 4-106 26-12v118Z" />
        </g>
        <g class="leaves leaves-front">
          <path class="engraving" d="M68 168q38-24 76-48-44-26-70-44" />
          <path
            class="accent"
            d="M68 166c-28-4-34-24-16-30 12-4 20 14 20 26Zm78-18c28-4 36-22 18-28-14-4-20 14-20 26Z"
          />
          <path class="light" d="M98 62c-12-24 14-38 26-18 6 10-10 22-26 18Z" />
        </g>
      </g>
      <g v-else-if="design === 'pixel-memorial'">
        <rect class="shade" x="46" y="184" width="128" height="20" />
        <g class="monument">
          <path d="M62 184V84h16V64h16V48h32v16h16v20h16v100Z" />
          <path class="facet" d="M78 84h16v84H78Zm16-20h16v20H94Z" />
        </g>
        <g class="pixels">
          <rect class="light" x="86" y="102" width="14" height="14" />
          <rect class="light" x="104" y="122" width="14" height="14" />
          <rect class="light" x="120" y="102" width="14" height="14" />
        </g>
      </g>
      <g v-else-if="design === 'crystal-memorial'">
        <path class="crystal crystal-left shade" d="m74 196-32-66 20-18 26 74Z" />
        <path class="crystal crystal-right shade" d="m146 196 32-72-22-18-24 82Z" />
        <g class="monument">
          <path d="m78 200-6-106 38-62 38 62-6 106Z" />
          <path class="light" d="m110 32-38 62 38 32Z" />
          <path class="accent" d="m110 32 38 62-38 32Z" />
          <path class="shade" d="m78 200-6-106 38 32v74Z" />
        </g>
        <path class="crystal crystal-left accent" d="m56 204-10-46 20-14 16 60Z" />
        <path class="crystal crystal-right light" d="m142 204 14-52 18 10-12 42Z" />
      </g>
      <g v-else-if="design === 'lantern-memorial'">
        <g class="monument">
          <path d="M74 196V86l36-44 36 44v110Z" />
          <path class="accent" d="M84 188V90l26-34 26 34v98Z" />
          <path class="light" d="m110 82 7 20 20 7-20 7-7 20-7-20-20-7 20-7Z" />
          <rect class="shade" x="64" y="186" width="92" height="18" rx="3" />
        </g>
        <g v-for="x in [0, 134]" :key="x" :transform="'translate(' + x + ' 0)'">
          <path class="shade" d="M38 138h10v62H38Zm-10-24h30l-15-14Z" />
          <path class="light lamp" d="M30 138h26l-6-24H36Z" />
        </g>
      </g>
      <g v-else-if="design === 'eclipse-memorial'">
        <circle class="engraving corona" cx="110" cy="78" r="44" />
        <path class="engraving eclipse-arc arc-left" d="M109 34a44 44 0 0 0-42 44" />
        <path class="engraving eclipse-arc arc-right" d="M112 122a44 44 0 0 0 41-44" />
        <circle class="shade eclipse-disc" cx="110" cy="78" r="36" />
        <g class="monument">
          <path d="M56 188Q52 120 82 90l6 98Zm108 0q4-68-26-98l-6 98Z" />
          <rect class="accent" x="86" y="128" width="48" height="60" />
          <rect class="shade" x="46" y="186" width="128" height="20" rx="4" />
        </g>
        <path class="light crescent" d="M108 50a26 26 0 1 0 24 44 20 20 0 1 1-24-44Z" />
      </g>
    </template>
  </svg>
</template>

<style scoped>
.scene-tombstone-art {
  display: block;
  inline-size: 100%;
  max-inline-size: 100%;
  block-size: 100%;
  margin-inline: auto;
  fill: var(--tomb-body);
  stroke: var(--stitch-artwork-preview-bg);
  stroke-linejoin: round;
  stroke-width: 3.5;
  pointer-events: none;
  --land: cubic-bezier(0.17, 0.79, 0.29, 1);
}
.shade {
  fill: var(--tomb-shade);
}
.accent {
  fill: var(--tomb-accent);
}
.light {
  fill: var(--tomb-light);
}
.facet {
  fill: var(--tomb-accent);
  stroke: none;
  opacity: 0.74;
}
.inset {
  fill: var(--stitch-artwork-preview-bg);
  stroke: var(--tomb-accent);
}
.throne-upholstery {
  fill: var(--throne-upholstery);
  stroke: var(--tomb-accent);
}
.ground {
  fill: var(--tomb-shade);
  opacity: 0.34;
  stroke-width: 2;
}
.engraving {
  fill: none;
  stroke: var(--tomb-light);
  stroke-width: 3;
  stroke-linecap: round;
}
.detail {
  fill: none;
  stroke: var(--tomb-shade);
  stroke-width: 3;
  stroke-linecap: round;
}
.dust,
.beam,
.star-chart,
.star-dust,
.star-wake,
.throne-seal,
.throne-glow,
.throne-dust,
.moon-halo,
.hero-tail,
.pyramid-sand,
.pyramid-flow,
.eclipse-arc,
.corona {
  opacity: 0;
  transform-box: fill-box;
  transform-origin: center;
}
.chart-ticks {
  stroke-dasharray: 5 8;
}
.hero-inlay {
  fill: var(--tomb-accent);
  stroke-width: 3;
}
.arc-left,
.armrest-left,
.dust-left {
  --side-drift: -25px;
}
.arc-right,
.armrest-right,
.dust-right {
  --side-drift: 25px;
}
.moon-halo,
.corona {
  stroke-width: 4;
}
.dust {
  fill: none;
  stroke: var(--tomb-light);
  stroke-width: 5;
}
.beam {
  fill: var(--tomb-light);
  stroke: none;
}
.obsidian-crack,
.obsidian-seam,
.obsidian-glow {
  fill: none;
  stroke: var(--tomb-light);
  stroke-linecap: round;
}
.obsidian-crack,
.obsidian-glow {
  opacity: 0;
}
.obsidian-seam {
  opacity: 0.7;
  stroke-width: 1.8;
}
.obsidian-glow {
  stroke-width: 5;
}
@media (prefers-reduced-motion: no-preference) {
  [data-playing] {
    animation: tombstone-timeline var(--formation) linear;
  }
  [data-playing] .monument {
    animation: rise 430ms var(--land) both;
  }
  [data-playing] .obsidian-crack {
    animation: obsidian-flash 650ms ease-out both;
  }
  [data-playing] .obsidian-base {
    animation: rise 450ms 200ms var(--land) both;
  }
  [data-playing] .obsidian-monolith {
    animation: rise 400ms 650ms var(--land) both;
  }
  [data-playing] .obsidian-glow {
    animation: obsidian-flash 600ms 700ms ease-out both;
  }
  [data-playing][data-design='round-memorial'] .monument {
    animation-name: drop;
  }
  [data-playing][data-design='pixel-memorial'] .monument {
    animation: assemble 390ms steps(4) both;
  }
  [data-playing] .dust {
    animation: dust 280ms 260ms ease-out both;
  }
  [data-playing] .leaves,
  [data-playing] .crystal,
  [data-playing] .foundation,
  [data-playing] .seat,
  [data-playing] .backrest {
    transform-box: fill-box;
    transform-origin: bottom center;
  }
  [data-playing] .leaves {
    animation: unfurl 340ms 170ms var(--land) both;
  }
  [data-playing] .leaves-front {
    animation-delay: 200ms;
  }
  [data-playing] .pixels rect {
    animation: assemble 230ms 200ms steps(3) both;
  }
  [data-playing] .pixels rect:nth-child(2) {
    animation-delay: 260ms;
  }
  [data-playing] .pixels rect:nth-child(3) {
    animation-delay: 320ms;
  }
  [data-playing] .crystal {
    animation: sprout 420ms 200ms var(--land) both;
  }
  [data-playing] .crystal-right {
    animation-delay: 330ms;
  }
  [data-playing] .lamp {
    animation: kindle 240ms 280ms ease-out both;
  }
  [data-playing] g:nth-last-child(1) .lamp {
    animation-delay: 490ms;
  }
  [data-playing] .eclipse-arc {
    animation: converge 640ms 40ms ease-out both;
  }
  [data-playing] .eclipse-disc {
    animation: lunar-disc 470ms 290ms var(--land) both;
  }
  [data-playing] .crescent {
    animation: crescent 440ms 430ms var(--land) both;
  }
  [data-playing] .corona {
    animation: expand-glow 635ms 655ms ease-out both;
  }
  [data-playing] .hero-step {
    animation: rise 310ms var(--land) both;
  }
  [data-playing] .hero-moon {
    animation: lunar-disc 460ms 60ms var(--land) both;
  }
  [data-playing] .moon-halo {
    animation: expand-glow 535ms 140ms ease-out both;
  }
  [data-playing] .hero-body {
    animation: rise 440ms 220ms var(--land) both;
  }
  [data-playing] .hero-roof {
    animation: rise 380ms 400ms var(--land) both;
  }
  [data-playing] .hero-clock {
    animation: kindle 290ms 600ms ease-out both;
  }
  [data-playing] .hero-windows {
    animation: kindle 300ms 730ms ease-out both;
  }
  [data-playing] .hero-inlay {
    animation: drop 360ms 840ms var(--land) both;
  }
  [data-playing] .hero-tail {
    animation: trace-glow 350ms 930ms ease-out both;
  }
  [data-playing] .pyramid-sand {
    animation: trace-glow 620ms ease-out both;
  }
  [data-playing] .pyramid-base {
    animation: rise 410ms 55ms var(--land) both;
  }
  [data-playing] .pyramid-middle {
    animation: rise 440ms 280ms var(--land) both;
  }
  [data-playing] .pyramid-cap {
    animation: drop 350ms 580ms var(--land) both;
  }
  [data-playing] .pyramid-flow {
    animation: trace-glow 490ms 800ms ease-out both;
  }
  [data-playing] .pyramid-door {
    animation: kindle 360ms 900ms ease-out both;
  }
  [data-playing] .foundation {
    animation: sprout 430ms 95ms var(--land) both;
  }
  [data-playing] .star-chart,
  [data-playing] .throne-seal {
    animation: expand-glow 735ms ease-out both;
  }
  [data-playing] .star-dust {
    animation: converge 930ms 170ms ease-out both;
  }
  [data-playing] .beam {
    animation: beam 930ms 350ms ease-out both;
  }
  [data-playing] .beam-right {
    animation-delay: 420ms;
  }
  [data-playing][data-design='firmament-memorial'] .monument {
    animation: rise 700ms 530ms var(--land) both;
  }
  [data-playing] .star-wake {
    animation: trace-glow 650ms 1080ms ease-out both;
  }
  [data-playing] .seat {
    animation: rise 400ms 215ms var(--land) both;
  }
  [data-playing] .backrest {
    animation: rise 470ms 415ms var(--land) both;
  }
  [data-playing] .armrest {
    animation: lock-armrest 400ms 610ms var(--land) both;
  }
  [data-playing] .crest {
    animation: drop 485ms 860ms var(--land) both;
  }
  [data-playing] .plaque {
    animation: kindle 495ms 1220ms ease-out both;
  }
  [data-playing] .throne-glow {
    animation: trace-glow 610ms 1140ms ease-out both;
  }
  [data-playing] .throne-dust {
    animation: expand-glow 675ms 855ms ease-out both;
  }
}
@keyframes tombstone-timeline {
  from {
    --timeline: 0;
  }
  to {
    --timeline: 1;
  }
}
@keyframes obsidian-flash {
  0%,
  100% {
    opacity: 0;
  }
  40% {
    opacity: 1;
  }
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(26px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes drop {
  from {
    opacity: 0;
    transform: translateY(-28px);
  }
  72% {
    opacity: 1;
    transform: translateY(2px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes dust {
  0% {
    opacity: 0;
    transform: scale(0.62);
  }
  38% {
    opacity: 0.8;
  }
  100% {
    opacity: 0;
    transform: scale(1.12);
  }
}
.eclipse-disc,
.hero-moon {
  transform-box: fill-box;
  transform-origin: center;
}
@keyframes unfurl {
  from {
    opacity: 0;
    transform: scale(0.62, 0.72);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes assemble {
  from {
    opacity: 0;
    transform: translate(20px, 16px);
  }
  to {
    opacity: 1;
    transform: translate(0, 0);
  }
}
@keyframes sprout {
  from {
    opacity: 0;
    transform: scale(0.85, 0.24);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes trace-glow {
  from {
    stroke-dasharray: 0 100;
    opacity: 0;
  }
  62% {
    stroke-dasharray: 100 0;
    opacity: 0.9;
  }
  to {
    stroke-dasharray: 100 0;
    opacity: 0;
  }
}
@keyframes kindle {
  from {
    opacity: 0.2;
  }
  to {
    opacity: 1;
  }
}
@keyframes lunar-disc {
  from {
    opacity: 0;
    transform: scale(0.57);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes crescent {
  from {
    opacity: 0;
    transform: translate(-22px, -23px);
  }
  to {
    opacity: 1;
    transform: translate(0, 0);
  }
}
@keyframes converge {
  from {
    opacity: 0;
    transform: translate(var(--side-drift), 18px);
  }
  62% {
    opacity: 0.85;
  }
  to {
    opacity: 0;
    transform: translate(0, 0);
  }
}
@keyframes expand-glow {
  from {
    opacity: 0;
    transform: scale(0.54);
  }
  46% {
    opacity: 0.8;
  }
  to {
    opacity: 0;
    transform: scale(1.06);
  }
}
@keyframes lock-armrest {
  from {
    opacity: 0;
    transform: translate(var(--side-drift), 16px);
  }
  to {
    opacity: 1;
    transform: translate(0, 0);
  }
}
@keyframes beam {
  0% {
    opacity: 0;
    transform: scaleX(0.25);
  }
  35% {
    opacity: 0.62;
    transform: scaleX(1.16);
  }
  100% {
    opacity: 0;
    transform: scaleX(0.15);
  }
}
</style>
