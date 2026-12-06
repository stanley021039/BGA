<script setup lang="ts">
import { computed } from 'vue';
import type { GameType } from '../contracts/room';
import { waitingCover } from '../pages/lobby/covers';

const props = defineProps<{ type: GameType; sizes?: string }>();
const cover = computed(() => waitingCover(props.type));
</script>

<template>
  <img
    :src="cover.src"
    :srcset="cover.srcset"
    :sizes="sizes || '(max-width: 420px) 64px, (max-width: 760px) 80px, 280px'"
    alt=""
    decoding="async"
  />
</template>
