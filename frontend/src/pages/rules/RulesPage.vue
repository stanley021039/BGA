<script setup lang="ts">
import { computed, ref } from 'vue';
import GameRuleGuide from '../../components/GameRuleGuide.vue';
import UiField from '../../components/UiField.vue';
import UiHeading from '../../components/UiHeading.vue';
import UiLink from '../../components/UiLink.vue';
import UiPanel from '../../components/UiPanel.vue';
import { gameRules, type RuleGame } from '../../content/game-rules';
import { gamePath } from '../../contracts/room';

const games = (Object.entries(gameRules) as [RuleGame, (typeof gameRules)[RuleGame]][]).map(
  ([value, guide]) => ({ value, label: guide.title }),
);
function validGame(value: unknown): value is RuleGame {
  return typeof value === 'string' && Object.hasOwn(gameRules, value);
}
const requested = new URLSearchParams(location.search).get('game');
const game = ref<RuleGame>(validGame(requested) ? requested : 'poker');
const playPath = computed(() =>
  game.value === 'oracle'
    ? '/draw'
    : game.value === 'market'
      ? '/market'
      : '/' + gamePath(game.value),
);
function changeGame(value: unknown) {
  if (!validGame(value)) return;
  game.value = value;
  const url = new URL(location.href);
  url.searchParams.set('game', value);
  history.replaceState(history.state, '', url);
}
</script>

<template>
  <div class="game-rules-page">
    <UiHeading :level="1" kind="page">遊戲規則</UiHeading>
    <UiPanel as="div" density="compact" class="game-rules-toolbar">
      <UiField
        control="select"
        label="選擇遊戲"
        :model-value="game"
        :options="games"
        @update:model-value="changeGame"
      />
      <nav aria-label="遊戲規則導覽">
        <UiLink :href="playPath" :label="'前往' + gameRules[game].title" variant="primary" />
        <UiLink href="/" label="返回大廳" />
      </nav>
    </UiPanel>
    <UiHeading>{{ gameRules[game].title }}</UiHeading>
    <GameRuleGuide :game="game" :heading-level="3" />
  </div>
</template>

<style scoped>
.game-rules-page {
  display: grid;
  gap: var(--stitch-gap-section);
  max-inline-size: 58rem;
  margin-inline: auto;
  padding-block: var(--stitch-gap-section);
}
.game-rules-toolbar,
.game-rules-toolbar nav {
  display: flex;
  align-items: end;
  flex-wrap: wrap;
  gap: var(--stitch-gap-controls);
}
.game-rules-toolbar > :first-child {
  flex: 1 1 16rem;
  min-inline-size: 0;
}
</style>
