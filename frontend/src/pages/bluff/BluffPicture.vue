<script setup lang="ts">
import type { BluffPicture } from '../../contracts/bluff';
defineProps<{ image: BluffPicture; small?: boolean; description?: string }>();
</script>
<template>
  <picture class="vue-bluff-picture" :class="{ 'is-small': small }">
    <source v-if="small" media="(min-width: 1450px)" :srcset="image.medium" />
    <source v-if="!small" media="(max-width: 360px)" :srcset="image.small" />
    <source v-if="!small" media="(max-width: 760px)" :srcset="image.medium" />
    <img
      :src="small ? image.small : image.large"
      :alt="description || '圖片題目'"
      decoding="async"
    />
  </picture>
</template>
<style scoped>
.vue-bluff-picture {
  display: block;
  inline-size: min(100%, 384px);
  aspect-ratio: 3 / 2;
  margin-inline: auto;
  flex: none;
}
.vue-bluff-picture.is-small {
  inline-size: min(100%, 180px);
  aspect-ratio: 4 / 3;
}
.vue-bluff-picture img {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  object-fit: contain;
}
@media (min-width: 1450px) {
  .vue-bluff-picture.is-small {
    inline-size: min(100%, 240px);
  }
}
@media (max-width: 760px) {
  .vue-bluff-picture:not(.is-small) {
    inline-size: min(100%, 240px);
    aspect-ratio: 4 / 3;
  }
}
</style>
