<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import type { LobbyVisitor } from '../contracts/lobby';
import { sceneEdgeTarget, type SceneEdge } from '../engines/scene-path.js';
import { sceneInputBlocked } from '../services/scene-controls';
import UiButton from './UiButton.vue';

const props = defineProps<{
  visitor?: LobbyVisitor;
  enabled: boolean;
  serverNow: number;
  busy?: boolean;
  room?: boolean;
}>();
const emit = defineEmits<{ cross: [edge: SceneEdge] }>();
const arrows = [
  { edge: 'up', glyph: '↑', caption: '到下方', label: '從上方邊界穿越到下方' },
  { edge: 'down', glyph: '↓', caption: '到上方', label: '從下方邊界穿越到上方' },
  { edge: 'left', glyph: '←', caption: '到右方', label: '從左方邊界穿越到右方' },
  { edge: 'right', glyph: '→', caption: '到左方', label: '從右方邊界穿越到左方' },
] as const;
const nearby = computed(() => {
  const visitor = props.visitor;
  if (
    !props.enabled ||
    !visitor ||
    visitor.health === 0 ||
    visitor.equation ||
    visitor.bossParts?.length ||
    Math.max(visitor.immobileUntil || 0, visitor.heroFlightUntil || 0, visitor.bossCastUntil || 0) >
      props.serverNow ||
    visitor.targetX < 0 ||
    visitor.targetX > 100 ||
    visitor.targetY < 0 ||
    visitor.targetY > 100
  )
    return [];
  return arrows.filter(({ edge }) => sceneEdgeTarget(visitor, edge));
});
function cross(edge: SceneEdge) {
  if (!props.busy && !sceneInputBlocked()) emit('cross', edge);
}

function distance(edge: SceneEdge, visitor: LobbyVisitor) {
  switch (edge) {
    case 'up':
      return visitor.y;
    case 'down':
      return 100 - visitor.y;
    case 'left':
      return visitor.x;
    case 'right':
      return 100 - visitor.x;
  }
}
function shortcut(event: KeyboardEvent) {
  const visitor = props.visitor;
  if (
    event.key !== 'Alt' ||
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    props.busy ||
    !visitor ||
    sceneInputBlocked() ||
    (event.target instanceof Element &&
      event.target.closest('canvas,[data-drawing-surface],[role="textbox"]'))
  )
    return;
  const arrow = [...nearby.value].sort(
    (a, b) => distance(a.edge, visitor) - distance(b.edge, visitor),
  )[0];
  if (!arrow) return;
  event.preventDefault();
  cross(arrow.edge);
}
onMounted(() => document.addEventListener('keydown', shortcut));
onBeforeUnmount(() => document.removeEventListener('keydown', shortcut));
</script>

<template>
  <Teleport to="body">
    <div
      v-if="nearby.length"
      class="scene-edge-controls"
      :class="{ 'in-room': room }"
      role="group"
      aria-label="邊界穿越"
      @click.stop
    >
      <UiButton
        v-for="arrow in nearby"
        :key="arrow.edge"
        :label="arrow.label"
        aria-keyshortcuts="Alt"
        :caption="arrow.caption"
        :disabled="busy"
        @click="cross(arrow.edge)"
      >
        <template #icon
          ><span aria-hidden="true">{{ arrow.glyph }}</span></template
        >
      </UiButton>
    </div>
  </Teleport>
</template>

<style scoped>
.scene-edge-controls {
  display: none;
}
@media (hover: hover) and (pointer: fine) {
  .scene-edge-controls {
    position: fixed;
    z-index: 1900;
    inset-inline: 0;
    inset-block-end: max(var(--stitch-space-16), env(safe-area-inset-bottom));
    inline-size: fit-content;
    max-inline-size: calc(100dvw - var(--stitch-space-32));
    margin-inline: auto;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--stitch-space-8);
  }
  .scene-edge-controls.in-room {
    inset-block-end: max(var(--stitch-space-4), env(safe-area-inset-bottom));
  }
}
</style>
