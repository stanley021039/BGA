<script setup lang="ts">
import { computed } from 'vue';
import GameRoomPage from '../../components/GameRoomPage.vue';
import UiLink from '../../components/UiLink.vue';
import RaceWaiting from './RaceWaiting.vue';
import RaceCrewDice from './RaceCrewDice.vue';
import StatusSlot from '../../components/StatusSlot.vue';
import { useRaceStore } from '../../stores/race';
import { useRoomStore } from '../../stores/room';
import { readRaceSnapshot } from '../../contracts/race';
import type { RoomPlayer } from '../../contracts/room';
import RaceScene from './RaceScene.vue';
const race = useRaceStore(),
  room = useRoomStore(),
  s = computed(() => race.state);
const phases: Record<string, string> = {
  waiting: '等待開賽',
  assign: '分配',
  move: '移動',
  bonus: '加速',
  shoot: '射擊',
  airplace: '部署',
  airshoot: '空襲',
  effects: '事件處理',
  finished: '比賽結束',
};
function status(p: RoomPlayer) {
  const labels = [];
  if (p.id === s.value?.actor) labels.push('目前行動');
  if (p.out) labels.push('車隊出局');
  if (p.kicked) labels.push('電腦接手');
  else if (!p.online) labels.push('暫時離線');
  return labels.join(' · ') || '準備比賽';
}
const lessonHref = computed(
  () => `/race?learn=1&from=game${s.value ? '&room=' + encodeURIComponent(s.value.code) : ''}`,
);
</script>
<template>
  <GameRoomPage
    type="thunder"
    title="雷霆之路"
    description="2–4 支車隊 · 選骰競速與碰撞射擊"
    :reader="readRaceSnapshot"
    :poll-ms="700"
    :phase="phases[s?.phase || 'waiting']"
    :round="s?.round ? `第 ${s.round} 輪` : '準備開賽'"
    :max-players="4"
    :show-metrics="s?.phase !== 'waiting'"
    :setup-target="
      s?.phase === 'waiting'
        ? '#race-setup-slot'
        : s?.phase === 'finished'
          ? '#race-finished-setup-slot'
          : undefined
    "
    :status="status"
    :setup="race.setup"
    :can-start="
      (s?.players.filter((p) => !p.kicked).length || 0) >= 2 &&
      !race.settingsPending &&
      !race.settingsError
    "
    :start-label="s?.phase === 'finished' ? '再比一場' : undefined"
    @start="race.start()"
    ><RaceScene v-if="s && s.phase !== 'waiting'" :key="room.scope" :model="race" />
    <RaceWaiting v-else-if="s" :model="race" />
    <section v-else class="vue-game-panel"><h1>正在讀取雷霆之路…</h1></section>
    <template #player-metric="{ player }">
      <RaceCrewDice
        v-if="s?.players.find((crew) => crew.id === player.id)"
        :player="s.players.find((crew) => crew.id === player.id)!"
        :variant="s.players.findIndex((crew) => crew.id === player.id)"
      />
    </template>
    <template #settings
      ><label class="vue-race-mode"
        >賽道模式<select
          v-model="race.devilsRun"
          :disabled="!race.settingsEditable || room.busy"
          @change="race.queue()"
          ><option :value="false">主遊戲 · 自製賽道</option
          ><option :value="true">惡魔賽道 · 地形／危險試玩</option></select
        ></label
      ><StatusSlot
        :persistent="race.settingsPending || !!race.settingsError"
        :message="race.settingsError || (race.settingsPending ? '正在儲存…' : '')"
        :error="!!race.settingsError"
    /></template>
    <template #help><UiLink :href="lessonHref" label="練習完整操作" /></template>
  </GameRoomPage>
</template>
