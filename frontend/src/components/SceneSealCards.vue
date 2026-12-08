<script setup lang="ts">
import type { LobbyVisitor } from '../contracts/lobby';
import parts from '../../../public/shared/boss-seal-parts.json';
import abilities from '../../../public/shared/boss-abilities.json';
import { bossTransformPlan } from '../services/boss-transformation.js';
import { motionAllowed } from '../services/motion-lifetime.js';
import rules from '../../../public/shared/boss-rules.json';

defineProps<{ visitors: LobbyVisitor[] }>();
const art: Record<string, string> = {
  head: '/assets/characters/boss-sealed-titan-head-mouth-128.webp',
  'left-arm': '/assets/characters/boss-sealed-titan-left-arm-128.webp',
  'right-arm': '/assets/characters/boss-sealed-titan-right-arm-128.webp',
  'left-leg': '/assets/characters/boss-sealed-titan-left-leg-128.webp',
  'right-leg': '/assets/characters/boss-sealed-titan-right-leg-128.webp',
};
const names = new Map(parts.map(({ id, name }) => [id, name]));
const assemblyMs = rules.transformation.sealAssemblyMs;
const partBySpell = new Map(
  abilities.filter((ability) => ability.part).map((ability) => [ability.id, ability.part]),
);
function chargingPart(boss: LobbyVisitor) {
  const effect = boss.bossIntent?.effect;
  if (effect === 'boss_sealed_titan_r')
    return boss.bossParts?.find((part) => part.health > 1)?.part;
  return effect ? partBySpell.get(effect) : undefined;
}
const formation: Record<string, readonly [number, number]> = {
  head: [0, -2.55],
  'left-arm': [-1.26, -1.75],
  'right-arm': [1.26, -1.75],
  'left-leg': [-0.57, -0.7],
  'right-leg': [0.57, -0.7],
};
function mergeCard(node: Element, boss: LobbyVisitor) {
  if (!(node instanceof HTMLElement) || boss.bossPhase !== 2) return;
  const plan = bossTransformPlan('sealed-titan', 2, boss.bossPhaseLockMs || 0);
  const slot = formation[node.dataset.sealPart || ''];
  if (!plan || !slot) return;
  const at = assemblyMs - plan.delay + plan.elapsed;
  const position = (base: number, offset: number) =>
    'calc(' + base + '% + ' + offset + ' * var(--seal-width))';
  node.style.setProperty('--seal-set-x', position(boss.x, slot[0]));
  node.style.setProperty('--seal-set-y', position(boss.y, slot[1]));
  node.style.setProperty('--seal-arc-x', position(boss.x, -slot[0] * 0.4));
  node.style.setProperty('--seal-arc-y', position(boss.y, -1.65 + slot[0] * 0.4));
  node.style.setProperty('--seal-center-x', boss.x + '%');
  node.style.setProperty('--seal-center-y', position(boss.y, -1.75));
  node.style.setProperty('--seal-assembly-delay', -at + 'ms');
  node.classList.add('is-sealed');
  const health = node.querySelector('progress');
  if (health) health.value = 1;
  const caption = node.querySelector('.scene-seal-card-caption');
  if (caption) caption.textContent = '鎖血';
}
</script>

<template>
  <TransitionGroup
    v-for="boss in visitors"
    :key="boss.id"
    name="seal-merge"
    :css="boss.bossPhase === 2 && !!boss.bossPhaseLockMs && motionAllowed()"
    @before-leave="mergeCard($event, boss)"
  >
    <div
      v-for="(part, index) in boss.bossParts || []"
      :key="part.id + ':' + part.lifeId"
      class="scene-seal-card"
      :class="{
        'is-sealed': part.health === 1,
        'is-blinking': part.blinkId % 2 === 1,
        'is-blinking-again': part.blinkId > 0 && part.blinkId % 2 === 0,
        'is-casting': part.health > 1 && chargingPart(boss) === part.part,
      }"
      :style="{
        left: part.x + '%',
        top: part.y + '%',
        '--seal-land-delay': (part.blinkId ? 0 : index * 38) + 'ms',
      }"
      :data-seal-part="part.part"
    >
      <div class="scene-seal-card-body">
        <span class="scene-seal-card-title">{{ names.get(part.part) }}</span>
        <div class="scene-seal-card-art">
          <img :src="art[part.part]" alt="" draggable="false" />
        </div>
        <span class="scene-seal-card-caption">{{ part.health === 1 ? '鎖血' : '封印未解' }}</span>
      </div>
      <progress
        :value="part.health"
        :max="part.maxHealth"
        :aria-label="names.get(part.part) + '生命'"
      />
    </div>
  </TransitionGroup>
</template>

<style scoped>
.scene-seal-card {
  position: absolute;
  transform: translate(-50%, -50%);
  --seal-width: clamp(58px, min(10vw, 15dvh), 96px);
  inline-size: var(--seal-width);
  pointer-events: none;
  animation: seal-card-land 450ms ease-out var(--seal-land-delay, 0ms) both;
}
@keyframes seal-card-land {
  from {
    opacity: 0;
    transform: translate(-50%, calc(-50% - 28px));
  }
}
.scene-seal-card:is(.is-blinking, .is-blinking-again) {
  animation: seal-card-blink 280ms ease-out both;
}
.scene-seal-card.is-blinking-again {
  animation-name: seal-card-blink-again;
}
@keyframes seal-card-blink {
  from {
    opacity: 0.25;
    filter: brightness(1.8);
  }
}
@keyframes seal-card-blink-again {
  from {
    opacity: 0.25;
    filter: brightness(1.8);
  }
}
.scene-seal-card.is-casting .scene-seal-card-body {
  filter: brightness(1.32);
}
@media (prefers-reduced-motion: reduce) {
  .scene-seal-card,
  .scene-seal-card:is(.is-blinking, .is-blinking-again) {
    animation: none;
  }
}

.scene-seal-card.seal-merge-leave-active {
  z-index: 2;
  /* 560ms to assemble, hold through 800ms, then spiral inward. */
  animation: seal-card-merge 1160ms linear var(--seal-assembly-delay, 0ms) both;
}
.scene-seal-card.seal-merge-leave-active :is(.scene-seal-card-body, .scene-seal-card-art) {
  animation: seal-card-unframe 1160ms linear var(--seal-assembly-delay, 0ms) both;
}
.scene-seal-card.seal-merge-leave-active img {
  opacity: 1;
}
@keyframes seal-card-merge {
  0% {
    opacity: 1;
    animation-timing-function: cubic-bezier(0.2, 0.8, 0.28, 1);
  }
  48.276%,
  68.966% {
    left: var(--seal-set-x);
    top: var(--seal-set-y);
    opacity: 1;
    transform: translate(-50%, -50%) scale(0.85);
  }
  68.967% {
    animation-timing-function: cubic-bezier(0.5, 0.02, 0.8, 0.7);
  }
  86% {
    left: var(--seal-arc-x);
    top: var(--seal-arc-y);
    opacity: 0.8;
    transform: translate(-50%, -50%) rotate(66deg) scale(0.69);
  }
  100% {
    left: var(--seal-center-x);
    top: var(--seal-center-y);
    opacity: 0;
    transform: translate(-50%, -50%) rotate(145deg) scale(0.15);
  }
}
@keyframes seal-card-unframe {
  0%,
  48.276% {
    opacity: 1;
  }
  68.966%,
  100% {
    opacity: 1;
    background: transparent;
    border-color: transparent;
  }
}
.scene-seal-card.seal-merge-leave-active
  :is(.scene-seal-card-title, .scene-seal-card-caption, progress) {
  animation: seal-label-fade 1160ms linear var(--seal-assembly-delay, 0ms) both;
}
@keyframes seal-label-fade {
  0%,
  48.276% {
    opacity: 1;
  }
  68.966%,
  100% {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .scene-seal-card.seal-merge-leave-active,
  .scene-seal-card.seal-merge-leave-active
    :is(.scene-seal-card-body, .scene-seal-card-title, .scene-seal-card-caption, progress) {
    animation: none;
  }
}
.scene-seal-card-body {
  --seal-metal: color-mix(in srgb, var(--stitch-primary) 74%, var(--stitch-ink));
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  aspect-ratio: 5 / 7;
  padding: var(--stitch-space-4);
  gap: 2px;
  color: var(--stitch-ink);
  background: linear-gradient(
    138deg,
    var(--seal-metal),
    var(--stitch-surface) 42%,
    var(--stitch-surface) 57%,
    var(--seal-metal)
  );
  border: 1px solid var(--seal-metal);
  border-radius: var(--stitch-radius-8);
}
.scene-seal-card-art {
  min-height: 0;
  padding: 2px;
  background: radial-gradient(
    ellipse at 50% 35%,
    color-mix(in srgb, var(--stitch-primary) 20%, var(--stitch-surface)),
    var(--stitch-surface) 72%
  );
  border: 1px solid var(--seal-metal);
  clip-path: polygon(8% 0, 92% 0, 100% 8%, 100% 92%, 92% 100%, 8% 100%, 0 92%, 0 8%);
}
.scene-seal-card img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.scene-seal-card-title,
.scene-seal-card-caption {
  color: var(--stitch-ink);
  background: var(--stitch-surface);
  border: 1px solid var(--seal-metal);
  font-weight: 700;
  font-size: clamp(9px, 1vw, 12px);
  line-height: 1.2;
  padding-block: 1px;
  text-align: center;
}
.scene-seal-card-caption {
  color: var(--stitch-ink);
  font-size: clamp(8px, 0.85vw, 10px);
}
.scene-seal-card.is-sealed .scene-seal-card-caption {
  color: var(--stitch-ink);
}
.scene-seal-card.is-sealed img {
  opacity: 0.45;
}
.scene-seal-card progress {
  display: block;
  width: 100%;
  height: 5px;
  margin-block-start: var(--stitch-space-4);
  accent-color: var(--stitch-danger-ink);
}
</style>
