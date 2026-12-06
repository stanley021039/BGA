<script setup lang="ts">
import RoomWaitingTemplate from '../../components/RoomWaitingTemplate.vue';
import type { QuacksSnapshot } from '../../contracts/quacks';

defineProps<{
  state: QuacksSnapshot;
  quickAction?: { href: string; label: string };
}>();
</script>

<template>
  <RoomWaitingTemplate
    type="quacks"
    title="郎中闖江湖"
    description="同時抽取藥材熬煮，留意大釜的爆炸風險，九輪後比總分。"
    :facts="[
      { label: '玩家', value: state.players.length + '／' + state.maxPlayers + ' 位' },
      { label: '回合數', value: (state.roundLimit || 9) + ' 輪' },
      { label: '大釜進度', value: state.options.hiddenProgress ? '結算時公開' : '即時公開' },
    ]"
    :quick-action="quickAction"
    flow
  />
</template>
