<script setup lang="ts">
import { computed } from 'vue';
import { usePokerStore } from '../../stores/poker';
import { useRoomStore } from '../../stores/room';
import { readPokerSnapshot } from '../../contracts/poker';
import type { RoomPlayer } from '../../contracts/room';
import GameRoomPage from '../../components/GameRoomPage.vue';
import UiButton from '../../components/UiButton.vue';
import PokerScene from './PokerScene.vue';
const poker = usePokerStore(),
  room = useRoomStore(),
  state = computed(() => poker.state);
const phases = {
  waiting: '等待開桌',
  preflop: '翻牌前',
  flop: '翻牌',
  turn: '轉牌',
  river: '河牌',
  showdown: '本手已結算',
};
function status(player: RoomPlayer) {
  const s = state.value,
    index = s?.players.findIndex((p) => p.id === player.id),
    labels: string[] = [];
  if (index === s?.button) labels.push('莊家 D');
  if (index === s?.turn && poker.active) labels.push('目前行動');
  if (player.kicked) labels.push('已離席，電腦接手');
  else if (!player.online) labels.push('暫時離線');
  if (s?.phase !== 'waiting' && player.folded)
    labels.push(
      Array.isArray(player.cards) && !player.cards.length
        ? s?.phase === 'showdown'
          ? '本手未入局'
          : '下一手入局'
        : '棄牌',
    );
  else if (s?.phase !== 'waiting' && player.stack === 0) labels.push('ALL IN');
  if (typeof player.bet === 'number' && player.bet)
    labels.push('本街 ' + player.bet.toLocaleString());
  if (player.action && !labels.includes(String(player.action))) labels.push(String(player.action));
  return labels.join(' · ') || '準備入座';
}
</script>
<template>
  <GameRoomPage
    type="poker"
    title="德州撲克"
    description="2–8 人 · 盲注 10／20 · 純娛樂虛擬籌碼"
    :reader="readPokerSnapshot"
    :poll-ms="900"
    :phase="phases[state?.phase || 'waiting']"
    :round="state?.hand ? `第 ${state.hand} 手` : '等待發牌'"
    :max-players="8"
    :status="status"
    :setup="poker.setup"
    :can-start="(state?.players.filter((p) => p.stack > 0).length || 0) >= 2"
    :start-label="state?.hand ? '發下一手' : undefined"
    @start="room.command('start', {})"
    ><PokerScene v-if="state" :key="room.scope" /><section v-else class="vue-game-panel"
      ><h1>正在讀取牌桌…</h1></section
    >
    <template #settings
      ><dl class="vue-poker-settings"
        ><div><dt>買入</dt><dd>2,000 虛擬籌碼</dd></div
        ><div><dt>盲注</dt><dd>10／20</dd></div
        ><div><dt>行動時間</dt><dd>45 秒</dd></div></dl
      ><UiButton
        v-if="poker.me?.stack === 0 && poker.setup"
        label="補充 2,000 籌碼"
        icon="add"
        :pending="poker.pending"
        :disabled="!poker.canRebuy"
        @click="poker.rebuy()"
      /><p class="vue-poker-casual">只玩虛擬籌碼，享受朋友牌局。</p></template
    >
  </GameRoomPage>
</template>
