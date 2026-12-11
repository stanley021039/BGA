<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { usePreferencesStore } from '../stores/preferences';
import { playAttackArtwork } from '../services/attack-artwork';
import { warmNewSkillAssets } from '../services/game-assets';
import { attackColor, previewAttackOptions } from '../services/attack-placement';
import { summonAssets } from '../services/summon-assets';
import { sizedImage } from '../services/image-size';
import SummonArtwork from './SummonArtwork.vue';
import rules from '../../../public/shared/scene-rules.json';
const props = defineProps<{
  effect: string;
  playKey: string | number;
  casterImage?: string;
}>();
const emit = defineEmits<{ complete: [] }>();
const prefs = usePreferencesStore(),
  surface = ref<HTMLCanvasElement | null>(null),
  stage = ref<HTMLElement | null>(null);
const still = computed(() => prefs.motion?.enabled === false || prefs.motion?.reduced === true);
const color = computed(() => attackColor(props.effect));
const previewSummon = ref(0);
const anchors = ref({ caster: { left: '30%', top: '50%' }, opponent: { left: '70%', top: '50%' } });
const caster = computed(() => props.casterImage && sizedImage(props.casterImage, 128));
const opponent = sizedImage('/assets/characters/community-asian-neutral.webp', 128);
function setAnchors({ from, to, width, height }: ReturnType<typeof previewAttackOptions>) {
  const position = (x: number, y: number) => ({
    left: (100 * x) / width + '%',
    top: (100 * y) / height + '%',
  });
  anchors.value = {
    caster: position(from.x, from.y),
    opponent: position(to.x === from.x ? to.x + 0.15 * width : to.x, to.y),
  };
}
let cleanup: (() => void) | null = null,
  revision = 0,
  mounted = false;
async function play() {
  previewSummon.value = 0;
  cleanup?.();
  cleanup = null;
  const epoch = ++revision;
  await nextTick();
  if (!mounted || epoch !== revision || !surface.value || !stage.value) return;
  const { width, height } = stage.value.getBoundingClientRect();
  if (!width || !height) return;
  const options = previewAttackOptions(props.effect, width, height);
  setAnchors(options);
  if (still.value || document.hidden) return;
  warmNewSkillAssets(props.effect, options.width, options.height, width);
  if (summonAssets(props.effect)) previewSummon.value = epoch;
  cleanup = playAttackArtwork(surface.value, {
    ...options,
    casterImage: caster.value,
    onComplete: () => {
      if (mounted && epoch === revision) emit('complete');
    },
  });
}
onMounted(() => {
  mounted = true;
  void play();
});
watch([() => props.effect, () => props.playKey, caster], play);
watch(still, (value) => {
  if (value) {
    revision++;
    cleanup?.();
    cleanup = null;
  }
});
onBeforeUnmount(() => {
  mounted = false;
  revision++;
  cleanup?.();
});
</script>
<template>
  <div
    ref="stage"
    class="attack-artwork"
    :class="{ 'is-still': still }"
    :data-effect="effect"
    aria-hidden="true"
  >
    <template v-if="caster">
      <img
        class="attack-preview-actor"
        data-preview-role="caster"
        :src="caster"
        :style="anchors.caster"
        width="40"
        height="56"
        decoding="async"
        alt=""
      />
      <img
        class="attack-preview-actor"
        data-preview-role="opponent"
        :src="opponent"
        :style="anchors.opponent"
        width="40"
        height="56"
        decoding="async"
        alt=""
      />
    </template>
    <SummonArtwork
      v-if="previewSummon && !still"
      :key="previewSummon"
      :effect="effect"
      :remaining-ms="rules.susanoo.durationMs"
      preview /><canvas ref="surface"></canvas
    ><span v-if="still" class="attack-static-hit" :style="{ borderColor: color }"></span
  ></div>
</template>
<style scoped>
.attack-artwork {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}
.attack-preview-actor {
  position: absolute;
  inline-size: min(16%, 40px);
  block-size: min(32%, 56px);
  object-fit: contain;
  transform: translate(-50%, -65%);
}
.attack-artwork canvas {
  position: relative;
  width: 100%;
  height: 100%;
  display: block;
}
.attack-artwork.is-still canvas {
  display: none;
}
.attack-static-hit {
  position: absolute;
  inset: 50% auto auto 50%;
  width: 44px;
  height: 44px;
  transform: translate(-50%, -50%);
  border: 3px solid;
  border-radius: 50%;
}
</style>
