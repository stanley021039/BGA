<script setup lang="ts">
import { computed } from 'vue';
import type { QuacksSnapshot } from '../../contracts/quacks';
import QuacksRoomWaiting from './QuacksRoomWaiting.vue';
import UiPanel from '../../components/UiPanel.vue';
import QuacksPot from './QuacksPot.vue';
import QuacksFortuneCard from './QuacksFortuneCard.vue';
import QuacksScoreboard from './QuacksScoreboard.vue';

const props = defineProps<{ state: QuacksSnapshot; following: string }>();
const recipe = computed(
  () => props.state.recipes.find((pot) => pot.id === props.following) ?? props.state.recipes[0],
);
</script>

<template>
  <QuacksRoomWaiting v-if="state.phase === 'waiting'" :state="state" />
  <template v-else>
    <QuacksFortuneCard
      v-if="state.phase === 'fortune'"
      :fortune="state.fortune"
      :flipped="!!state.fortune"
      :can-draw="false"
      :caption="state.fortune ? '本輪占卜已公開' : '等待玩家抽取占卜牌'"
    />
    <UiPanel v-else-if="recipe" :title="recipe.potName">
      <QuacksPot :state="state" :recipe="recipe" />
    </UiPanel>
    <QuacksScoreboard :observer="state" />
  </template>
</template>
