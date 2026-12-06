<script setup lang="ts">
import { computed } from 'vue';
import { useRoomStore } from '../../stores/room';
import { readRoomSnapshot } from '../../contracts/room';
import GameRoomPage from '../../components/GameRoomPage.vue';
import RoomWaitingTemplate from '../../components/RoomWaitingTemplate.vue';
import DrawingModePicker from '../../components/DrawingModePicker.vue';
import UiField from '../../components/UiField.vue';
import UiPanel from '../../components/UiPanel.vue';
import '../../styles/party-338.scss';

import VoicePartyScene from './VoicePartyScene.vue';
const type = location.pathname.startsWith('/brainwave') ? 'brainwave' : 'drama-bar';
const drawing = type === 'brainwave';
const title = drawing ? '電波畫家' : '戲精酒吧';
const description = drawing
  ? '每輪換一位領圖者。其他人聽口令在自己的畫板跟畫，搶答收集水晶。'
  : '每輪一人抽到秘密情境，只用語氣演出公開台詞。其他人從六個情境中選一個並鎖定。';
const waitingFacts = drawing
  ? [
      { label: '玩家人數', value: '3–8 人' },
      { label: '作畫與搶答', value: '60 秒內跟畫，可選 1–3 個不同答案' },
      { label: '勝負', value: '依答對順序拿水晶，水晶最多獲勝' },
    ]
  : [
      { label: '玩家人數', value: '3–8 人' },
      { label: '表演與猜題', value: '45 秒表演、20 秒選擇並鎖定' },
      { label: '勝負', value: '杯數最少獲勝，同分並列' },
    ];
const room = useRoomStore();
const state = computed(() => room.snapshot);
const phaseLabels: Record<string, string> = {
  waiting: '等待玩家',
  prepare: '領圖者選題',
  drawing: '領圖與搶答',
  performing: '聲音表演',
  guessing: '猜情境',
  reveal: '本輪揭曉',
  finished: '本局結束',
};
const phase = computed(() => phaseLabels[state.value?.phase || 'waiting']);
function status(player: { id: string }) {
  if (!state.value || state.value.phase === 'waiting') return '已入座';
  if (['reveal', 'finished'].includes(state.value.phase)) return '本輪已揭曉';
  return player.id === state.value.actorId
    ? drawing
      ? '領圖者'
      : '表演者'
    : drawing
      ? '收訊者'
      : '猜題者';
}
</script>

<template>
  <GameRoomPage
    :type="type"
    :title="title"
    :description="'3–8 人 · ' + description"
    :reader="readRoomSnapshot"
    :phase="phase"
    :round="state?.round ? `第 ${state.round}／${state.roundLimit} 回合` : ''"
    :actor-id="typeof state?.actorId === 'string' ? state.actorId : null"
    :status="status"
    :max-players="8"
    :score-label="drawing ? '顆水晶' : '杯'"
    :setup="!!state && ['waiting', 'finished'].includes(state.phase)"
    :can-start="(state?.players.length || 0) >= 3"
    :watchable="false"
    :poll-ms="850"
    @start="room.command('start', {})"
  >
    <template #settings>
      <p v-if="drawing && state?.phase === 'waiting'">
        領圖次數依開局人數自動安排。3 人各 4 次、4 人各 3 次、5–8 人各 2 次。
      </p>
      <UiField
        v-if="!drawing && state?.phase === 'waiting'"
        control="select"
        label="每人演出次數"
        prominent-label
        :model-value="String((state.options as { cycles?: number })?.cycles ?? 1)"
        :options="
          [1, 2, 3].map((count) => ({ value: String(count), label: String(count) + ' 次' }))
        "
        :disabled="!room.settingsManager || room.busy"
        @update:model-value="room.command('settings', { cycles: Number($event) })"
      />
    </template>

    <RoomWaitingTemplate
      v-if="state?.phase === 'waiting'"
      :type="type"
      flow
      :title="title"
      :description="description"
      :quick-action="
        room.gameManager ? { href: '#room-waiting-start-' + type, label: '前往開局' } : undefined
      "
      :facts="waitingFacts"
      ><template v-if="drawing" #mode-picker><DrawingModePicker /></template
    ></RoomWaitingTemplate>
    <UiPanel v-else-if="!state" :title="'正在讀取' + title + '房間…'" />
    <VoicePartyScene v-else :type="type" />
  </GameRoomPage>
</template>
