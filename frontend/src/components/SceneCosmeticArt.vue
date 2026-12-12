<script setup lang="ts">
import { computed } from 'vue';
import { cosmetic } from '../contracts/scene-cosmetics';
import basicTombstone from '../assets/scene-tombstone.svg?no-inline';
import SceneTombstoneArt from './SceneTombstoneArt.vue';
import SceneWalkTrailArt from './SceneWalkTrailArt.vue';
import SceneTitleArt from './SceneTitleArt.vue';
import SceneMountArt from './SceneMountArt.vue';
import SceneWingArt from './SceneWingArt.vue';
import SceneNameplate from './SceneNameplate.vue';

const props = defineProps<{
  id: string;
  name?: string;
  play?: boolean;
  scene?: boolean;
  riderImage?: string;
  detailed?: boolean;
  reward?: boolean;
}>();
const emit = defineEmits<{ finished: [] }>();
const item = computed(() => cosmetic(props.id));
const design = computed(() => item.value?.variantOf || props.id);
</script>

<template>
  <img
    v-if="item?.starter"
    class="basic-tombstone"
    :src="basicTombstone"
    width="80"
    height="90"
    alt=""
  />
  <SceneTombstoneArt
    v-else-if="item?.slot === 'tombstone'"
    :id="id"
    :play="play"
    @finished="emit('finished')"
  />
  <SceneMountArt
    v-else-if="item?.slot === 'mount'"
    :id="id"
    :play="play"
    :detailed="detailed"
    :reward="reward"
    @finished="emit('finished')"
  >
    <template v-if="riderImage" #default>
      <img
        class="mount-preview-rider-image"
        :src="riderImage"
        width="56"
        height="56"
        loading="lazy"
        decoding="async"
        alt=""
      />
    </template>
  </SceneMountArt>
  <SceneTitleArt v-else-if="item?.slot === 'title'" :id="id" />
  <SceneNameplate v-else-if="item?.slot === 'name'" :appearance="id">
    {{ name || '玩家暱稱' }}
  </SceneNameplate>
  <SceneWalkTrailArt
    v-else-if="item?.slot === 'trail' && design.startsWith('trail-')"
    :design="design"
    :alternate="!!item.variantOf"
    :play="play"
    :scene="scene"
    @finished="emit('finished')"
  />
  <SceneWingArt v-else-if="item?.art === 'back-wings'" :id="id" />
  <svg
    v-else-if="item"
    class="scene-cosmetic-art"
    :data-slot="item.slot"
    :data-design="design"
    :data-alt="!!item.variantOf"
    viewBox="0 0 160 100"
    aria-hidden="true"
  >
    <g v-if="design === 'feather-wings' || design === 'scarab-wings'">
      <g
        v-for="side in [1, -1]"
        :key="side"
        :transform="side === 1 ? '' : 'translate(160) scale(-1 1)'"
      >
        <template v-if="design === 'feather-wings'">
          <path d="M55 68C37 70 16 54 6 18c11 10 26 12 35 23 8 10 9 20 14 27Z" />
          <path d="M56 70C32 77 13 71 4 57c11 3 18 2 27 0l9 5 16 8Z" />
          <path d="M56 70c-10 13-26 18-39 14l16-12Z" />
          <path class="detail" d="M51 66C37 59 23 46 13 28M44 71c-13 2-25 0-32-6" />
        </template>
        <template v-else>
          <path d="M58 66C38 30 23 19 8 20 10 49 25 77 56 81l-8-13Z" />
          <path class="detail" d="M53 74C39 55 23 37 11 24m40 46L20 59m24 1L13 43m24 7-5-19" />
          <path d="M54 82C28 87 13 79 6 72l16-5Z" />
        </template>
      </g>
    </g>
    <g v-else-if="design === 'golden-halo'">
      <ellipse cx="80" cy="39" rx="44" ry="15" />
      <ellipse class="detail" cx="80" cy="39" rx="40" ry="11" />
      <path d="M80 13l5 10-5 9-5-9Z M29 38l4 5-4 5-4-5Z M131 38l4 5-4 5-4-5Z" />
    </g>
    <g v-else-if="item.slot === 'trail'">
      <path
        d="m120 9 5 16 16 5-16 5-5 16-5-16-16-5 16-5ZM77 31l5 15 15 5-15 5-5 15-5-15-15-5 15-5ZM36 58l3 10 10 3-10 3-3 10-3-10-10-3 10-3Z"
      />
      <circle cx="22" cy="87" r="3" />
      <circle cx="96" cy="77" r="4" />
      <circle cx="140" cy="58" r="3.5" />
      <path class="trail-stardust" d="M5 84c24 1 36-13 56-13m6-8c20-1 29-10 41-14m5-3 28-14" />
      <path class="trail-glint" d="M120 21v18m-9-9h18M77 44v14m-7-7h14M36 66v10m-5-5h10" />
      <path class="trail-motes" d="M18 57h4m19 34h4m15-49h4m23 39h4m12-18h4m28-17h4m5-29h4" />
      <path
        class="trail-glint trail-ember"
        d="M6 82q21 0 29-13M23 94q34-8 51-36M63 86q32-13 49-39m-8 16 10-6m16 17 14-9"
      />
    </g>
    <g v-else>
      <text x="80" y="56" text-anchor="middle">
        {{ name || '玩家暱稱' }}
      </text>
    </g>
  </svg>
</template>

<style scoped>
.mount-preview-rider-image {
  display: block;
  object-fit: contain;
}
.basic-tombstone {
  display: block;
  block-size: 100%;
  max-inline-size: 100%;
  margin-inline: auto;
  object-fit: contain;
}
.scene-cosmetic-art {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  --cosmetic-color: var(--stitch-artwork-swatch-7dd3fc);
  fill: var(--cosmetic-color);
  stroke: var(--stitch-artwork-preview-bg);
  stroke-width: 2px;
  stroke-linejoin: round;
}
.scene-cosmetic-art[data-design='golden-halo'] {
  --cosmetic-color: var(--stitch-artwork-swatch-f59e0b);
}
.scene-cosmetic-art[data-design='scarab-wings'] {
  --cosmetic-color: var(--stitch-artwork-swatch-10b981);
}
.scene-cosmetic-art[data-alt='true'] {
  --cosmetic-color: var(--stitch-artwork-swatch-c084fc);
}
.scene-cosmetic-art[data-alt='true'][data-design='scarab-wings'],
.scene-cosmetic-art[data-alt='true'][data-slot='name'] {
  --cosmetic-color: var(--stitch-artwork-swatch-f59e0b);
}
.scene-cosmetic-art[data-alt='true'][data-slot='trail'] {
  --cosmetic-color: var(--stitch-artwork-swatch-ea580c);
}
.scene-cosmetic-art[data-alt='true'][data-design='golden-halo'] {
  --cosmetic-color: var(--stitch-artwork-swatch-e0f2fe);
}
.trail-glint {
  fill: none;
  stroke: var(--stitch-artwork-swatch-e0f2fe);
  stroke-width: 4px;
  stroke-linecap: round;
}
.trail-stardust,
.trail-motes {
  fill: none;
  stroke: var(--stitch-artwork-swatch-bae6fd);
  stroke-width: 3px;
  stroke-linecap: round;
}
.trail-stardust {
  stroke-dasharray: 1 5;
  opacity: 0.7;
}
.trail-ember {
  display: none;
}
.scene-cosmetic-art[data-alt='true'][data-slot='trail'] .trail-stardust,
.scene-cosmetic-art[data-alt='true'][data-slot='trail'] .trail-motes {
  stroke: var(--stitch-artwork-swatch-fbbf24);
}
.scene-cosmetic-art[data-alt='true'][data-slot='trail'] .trail-glint {
  stroke: var(--stitch-primary);
}
.scene-cosmetic-art[data-alt='true'][data-slot='trail'] .trail-ember {
  display: initial;
  stroke: var(--stitch-artwork-swatch-f97316);
  stroke-width: 5px;
  opacity: 0.9;
}
.detail {
  fill: none;
  stroke: var(--stitch-artwork-preview-bg);
}
text {
  fill: var(--stitch-artwork-preview-bg);
  stroke: none;
  font-size: var(--stitch-text-14);
  font-weight: 700;
}
.name-sample {
  fill: var(--stitch-ink);
  stroke: var(--cosmetic-color);
  stroke-width: 3px;
  paint-order: stroke fill;
}
</style>
