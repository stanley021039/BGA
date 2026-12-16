<script setup lang="ts">
import { ref, watchEffect } from 'vue';
import type { BuiltinFrame } from '../contracts/social';
import BarrageFrames from '../engines/barrage-frames.js';
import { usePreferencesStore } from '../stores/preferences';

const props = defineProps<{ frame: BuiltinFrame; message: string }>();
const prefs = usePreferencesStore();
const host = ref<HTMLElement | null>(null);
watchEffect(
  () => {
    const node = host.value;
    if (!node) return;
    node.replaceChildren();
    if (prefs.barrage?.enabled === false || !BarrageFrames) {
      node.removeAttribute('data-frame-id');
      node.classList.remove('barrage-frame-ornate');
      node.textContent = props.message;
      return;
    }
    BarrageFrames.decorate(node, props.frame, '', props.message);
    for (const ornament of node.querySelectorAll<HTMLElement | SVGElement>('[style*="animation"]'))
      ornament.style.removeProperty('animation');
    node.querySelector('.barrage-frame-content > strong')?.remove();
  },
  { flush: 'post' },
);
</script>

<template>
  <div
    ref="host"
    class="chat-barrage-frame"
    :class="{ 'barrage-frame-preview': prefs.barrage?.enabled !== false }"
  />
</template>

<style scoped>
.chat-barrage-frame {
  position: relative;
  inline-size: fit-content;
  max-inline-size: 100%;
  min-inline-size: 0;
  white-space: pre-wrap;
}
body .chat-barrage-frame.barrage-frame-preview {
  box-sizing: border-box;
  inline-size: min(100%, 16rem);
  block-size: auto;
  min-block-size: 0;
  justify-self: start;
  padding: var(--stitch-space-8) var(--stitch-space-12);
  overflow: clip;
}
body .chat-barrage-frame.barrage-frame-preview.barrage-frame-ornate {
  padding: var(--stitch-space-12) var(--stitch-space-20);
}
.chat-barrage-frame.barrage-frame-ornate > :deep(.barrage-frame-decoration) {
  inset: var(--stitch-space-4) var(--stitch-space-8);
}
.chat-barrage-frame.barrage-frame-ornate > :deep(.barrage-frame-content) {
  min-block-size: 0;
}
.chat-barrage-frame > :deep(.barrage-frame-content) {
  white-space: pre-wrap;
}
</style>
