<script setup lang="ts">
import { ref, watch } from 'vue';
import rules from '../../../public/shared/scene-rules.json';
import type { SceneMine } from '../contracts/lobby';
import { usePreferencesStore } from '../stores/preferences';
import { watchMotionCancellation } from '../services/motion-lifetime.js';
import effects from '../../../public/shared/attack-effects.json';
const preferences = usePreferencesStore();
const palette = new Map(effects.map((effect) => [effect.id, effect.color]));
const props = defineProps<{ mines: SceneMine[] }>();
const spec = rules.utilitySkills.green_fur_mines;
const burstMotionStopped = ref(false);
watch(
  () => props.mines.some((mine) => mine.phase === 'burst'),
  (hasBurst, _, onCleanup) => {
    burstMotionStopped.value = false;
    if (hasBurst) {
      onCleanup(
        watchMotionCancellation(() => {
          burstMotionStopped.value = true;
        }),
      );
    }
  },
  { immediate: true },
);
</script>

<template>
  <div
    class="scene-mines"
    :class="{ 'is-still': preferences.motion?.enabled === false || preferences.motion?.reduced }"
    aria-hidden="true"
  >
    <div
      v-for="mine in mines"
      :key="mine.id + ':' + mine.phase"
      class="scene-mine"
      :data-phase="mine.phase"
      :data-copied-boss="mine.copiedBoss || undefined"
      :style="{
        left: mine.x + '%',
        top: mine.y + '%',
        width: (2 * spec.radius * Math.max(1, mine.aspectRatio)) / mine.aspectRatio + '%',
        height: 2 * spec.radius * Math.max(1, mine.aspectRatio) + '%',
        '--mine-tint': palette.get(mine.effect),
        '--mine-delay': -mine.elapsedMs + 'ms',
        '--mine-warning': spec.warningMs + 'ms',
        '--mine-burst': spec.burstMs + 'ms',
      }"
    >
      <span
        v-if="mine.phase === 'burst'"
        class="mine-shockwave"
        :class="{ 'mine-shockwave-still': burstMotionStopped }"
      />
      <span class="mine-fur" />
      <img
        v-if="mine.phase === 'burst'"
        class="mine-portrait"
        src="/assets/attacks/green-fur-pop.webp"
        alt=""
        decoding="async"
      />
    </div>
  </div>
</template>

<style scoped>
.scene-mines {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.scene-mine {
  --mine-shadow: color-mix(in srgb, var(--mine-tint) 28%, var(--stitch-artwork-preview-bg));
  --mine-flash: color-mix(in srgb, var(--mine-tint) 40%, white);
  position: absolute;
  translate: -50% -50%;
  display: grid;
  place-items: center;
  border-radius: 50%;
  pointer-events: none;
}
.mine-fur {
  inline-size: clamp(12px, 1.6vw, 24px);
  aspect-ratio: 1;
  border-radius: 42% 58% 49% 51% / 52% 41% 59% 48%;
  border: 1px dashed var(--mine-tint);
  background: radial-gradient(
    ellipse at 34% 25%,
    var(--mine-flash),
    var(--mine-tint) 30%,
    var(--mine-shadow) 70%
  );
  box-shadow: 0 3px 8px color-mix(in srgb, var(--mine-shadow) 70%, transparent);
}
.scene-mine[data-phase='warning'] {
  border: 1px solid var(--mine-tint);
  background: color-mix(in srgb, var(--mine-tint) 14%, transparent);
}
.scene-mine[data-phase='warning'] .mine-fur {
  animation: mine-swell var(--mine-warning) var(--mine-delay) ease-in both;
}
.scene-mine[data-copied-boss] {
  filter: grayscale(1);
}
.scene-mine[data-phase='burst'] {
  isolation: isolate;
}
.mine-shockwave {
  position: absolute;
  inset: 0;
  border: 4px solid var(--mine-tint);
  border-radius: 50%;
  background:
    radial-gradient(circle at 22% 61%, var(--mine-flash), transparent 8%),
    radial-gradient(circle at 35% 30%, var(--mine-tint), transparent 9%),
    radial-gradient(circle at 64% 25%, var(--mine-flash), transparent 8%),
    radial-gradient(circle at 77% 63%, var(--mine-tint), transparent 9%),
    radial-gradient(circle at 50% 77%, var(--mine-flash), transparent 8%);
  box-shadow:
    inset 0 0 12px var(--mine-tint),
    0 0 14px var(--mine-tint);
  animation: mine-flare var(--mine-burst) var(--mine-delay) ease-out both;
}
.scene-mine[data-phase='burst'] .mine-fur {
  visibility: hidden;
}
.mine-portrait {
  position: absolute;
  max-inline-size: min(7.25rem, 18vw);
  max-block-size: min(7rem, 20vh);
  inset-block-end: 35%;
  object-fit: contain;
  filter: drop-shadow(
    0 3px 4px color-mix(in srgb, var(--stitch-artwork-preview-bg) 60%, transparent)
  );
  animation: mine-reveal var(--mine-burst) var(--mine-delay) ease-out both;
}
@keyframes mine-swell {
  100% {
    transform: scale(1.7);
  }
}
@keyframes mine-flare {
  0% {
    opacity: 1;
    transform: scale(0.2);
  }
  28% {
    opacity: 0.9;
    transform: scale(0.92);
  }
  100% {
    opacity: 0;
    transform: scale(1);
  }
}
@keyframes mine-reveal {
  0% {
    transform: translateY(40%) scale(0.48);
  }
  38%,
  58% {
    transform: translateY(-14%) scale(1);
  }
  100% {
    transform: translateY(-38%) scale(0.9);
  }
}
.is-still .mine-shockwave,
.mine-shockwave-still,
.is-still .mine-fur,
.is-still .mine-portrait {
  animation: none;
}
@media (prefers-reduced-motion: reduce) {
  .mine-shockwave,
  .scene-mine .mine-fur,
  .mine-portrait {
    animation: none;
  }
}
</style>
