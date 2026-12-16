<script setup lang="ts">
import { ref, shallowRef, watchEffect } from 'vue';
import BarrageFrames from '../engines/barrage-frames.js';
import { usePreferencesStore } from '../stores/preferences';
import { readMediaFrameSurface } from '../services/media-frame';

const props = withDefaults(defineProps<{ variant?: 'player' | 'choices' }>(), {
  variant: 'player',
});
const prefs = usePreferencesStore();
const art = ref<HTMLElement | null>(null);
const style = shallowRef<Record<string, string>>({});
watchEffect(
  () => {
    const host = art.value;
    const selected = prefs.media;
    if (!host || selected === 'default' || !BarrageFrames) {
      style.value = {};
      return;
    }
    host.replaceChildren();
    BarrageFrames.decorate(host, { kind: 'builtin', version: 1, id: selected }, '', '');
    for (const ornament of host.querySelectorAll<HTMLElement | SVGElement>('[style*="animation"]'))
      ornament.style.removeProperty('animation');
    style.value = readMediaFrameSurface(host);
  },
  { flush: 'post' },
);
</script>

<template>
  <div
    class="media-frame-surface"
    :data-media-frame="prefs.media"
    :data-surface="props.variant"
    :style="style"
  >
    <div
      v-if="prefs.media !== 'default'"
      ref="art"
      class="media-frame-sampler barrage-frame-preview"
      aria-hidden="true"
    />
    <slot />
  </div>
</template>

<style scoped>
.media-frame-surface {
  position: relative;
  min-inline-size: 0;
  max-inline-size: 100%;
}
.media-frame-surface[data-surface='player']:not([data-media-frame='default']) {
  padding: var(--stitch-space-8);
  border: var(--stitch-border-width) solid var(--vue-media-line, var(--stitch-line));
  border-radius: var(--stitch-radius-control);
  background: var(--vue-media-image, none) var(--vue-media-background, var(--stitch-surface));
  color: var(--vue-media-text, var(--stitch-ink));
}
body
  .media-frame-surface[data-surface='choices']:not([data-media-frame='default'])
  > :deep(
    :is(
      [data-media-choice],
      button.ui-choice-card[data-choice-state]:is(:not(:disabled), [data-readable-disabled='true'])
    )
  ) {
  background: var(--vue-media-image, none) var(--vue-media-background, var(--stitch-choice-bg));
  color: var(--vue-media-text, var(--stitch-ink));
  box-shadow: inset 0 0 0 var(--stitch-border-width) var(--vue-media-line, var(--stitch-line));
}
body .media-frame-sampler.barrage-frame-preview {
  position: absolute;
  inset: 0;
  inline-size: auto;
  max-inline-size: none;
  block-size: auto;
  min-inline-size: 0;
  min-block-size: 0;
  overflow: hidden;
  visibility: hidden;
  pointer-events: none;
}
.media-frame-surface :deep(audio) {
  max-inline-size: 100%;
  accent-color: var(--vue-media-line, auto);
}
.media-frame-surface:not([data-media-frame='default']) :deep(audio::-webkit-media-controls-panel) {
  background-color: var(--vue-media-background, var(--stitch-surface));
}
</style>
