<script setup lang="ts">
import { computed } from 'vue';
import { useTelephoneStore } from '../../stores/telephone';
import { useRoomStore } from '../../stores/room';
import { readTelephoneSnapshot } from '../../contracts/telephone';
import type { RoomPlayer } from '../../contracts/room';
import GameRoomPage from '../../components/GameRoomPage.vue';
import UiButton from '../../components/UiButton.vue';
import UiCheckbox from '../../components/UiCheckbox.vue';
import UiField from '../../components/UiField.vue';
import StatusSlot from '../../components/StatusSlot.vue';
import TelephoneScene from './TelephoneScene.vue';
const telephone = useTelephoneStore(),
  room = useRoomStore(),
  state = computed(() => telephone.state);
const players = computed(() => state.value?.players.filter((player) => !player.kicked).length || 0),
  timeOptions = [60, 90, 120].map((seconds) => ({ value: seconds, label: `${seconds} 秒` })),
  sourceLabel = computed(
    () =>
      state.value?.sources
        .filter((source) => state.value?.options.sources.includes(source.id))
        .map((source) => source.label)
        .join('＋') || '正在讀取題庫',
  );
function setDrawingSeconds(value: string | number | null | undefined) {
  const seconds = Number(value);
  if ([60, 90, 120].includes(seconds)) {
    telephone.drawingSeconds = seconds as 60 | 90 | 120;
    telephone.queueSources();
  }
}
function setTextSeconds(value: string | number | null | undefined) {
  const seconds = Number(value);
  if ([60, 90, 120].includes(seconds)) {
    telephone.textSeconds = seconds as 60 | 90 | 120;
    telephone.queueSources();
  }
}
const pageCount = computed(
  () =>
    state.value?.roundLimit ||
    (players.value >= 3 ? (players.value % 2 ? players.value - 1 : players.value) : 0),
);
const phase = computed(() =>
  state.value?.phase === 'prompting'
    ? '先各自想一個主題'
    : state.value?.phase === 'passing'
      ? '畫圖與猜詞傳遞中'
      : state.value?.phase === 'finished'
        ? state.value.interrupted
          ? '有人離席，傳遞中止'
          : '全部故事揭曉'
        : '等待入座',
);
function status(player: RoomPlayer) {
  const label =
    state.value?.phase === 'prompting'
      ? player.ready
        ? '主題已送出'
        : '正在想主題'
      : state.value?.phase === 'passing'
        ? player.ready
          ? '已送出，等待傳頁'
          : '正在完成本頁'
        : state.value?.phase === 'finished'
          ? state.value.interrupted
            ? '傳遞中止 · 回看已送出頁面'
            : '本局結束 · 一起回看故事'
          : '等待開始';
  return player.online ? label : `${label} · 暫時離線`;
}
</script>
<template>
  <GameRoomPage
    type="telephone"
    title="傳情畫意"
    description="3–8 人 · 先各自出題，再畫圖與猜詞交替 · 不計個人分數"
    :reader="readTelephoneSnapshot"
    :phase="phase"
    :round="
      state?.phase === 'prompting'
        ? '出題階段'
        : state?.round
          ? `第 ${state.round}／${state.roundLimit} 頁`
          : ''
    "
    :max-players="8"
    :show-metrics="false"
    :status="status"
    :setup="telephone.setup"
    :can-start="
      (state?.players.length || 0) >= 3 && !telephone.settingsPending && !telephone.settingsError
    "
    :start-label="state?.phase === 'finished' ? '再傳一場' : '開始傳遞'"
    @start="telephone.start()"
  >
    <TelephoneScene v-if="state" :key="room.scope" /><section v-else class="vue-game-panel"
      ><h1>正在讀取傳情畫意房間…</h1></section
    >
    <template #settings
      ><details :open="state?.phase === 'waiting'" class="vue-telephone-settings"
        ><summary
          ><span>遊戲時間與備援題庫</span><strong>{{ sourceLabel }}</strong></summary
        ><div class="vue-telephone-timing-settings"
          ><UiField
            control="select"
            label="作畫時間"
            :model-value="telephone.drawingSeconds"
            :options="timeOptions"
            :disabled="!telephone.settingsEditable || room.busy"
            @update:model-value="setDrawingSeconds" /><UiField
            control="select"
            label="文字／猜題時間"
            :model-value="telephone.textSeconds"
            :options="timeOptions"
            :disabled="!telephone.settingsEditable || room.busy"
            @update:model-value="setTextSeconds" /></div
        ><fieldset
          :disabled="!telephone.settingsEditable || room.busy"
          aria-describedby="telephone-bank-note"
          ><legend>備援題庫</legend
          ><UiCheckbox
            v-for="source in state?.sources"
            :key="source.id"
            v-model="telephone.sources"
            variant="prominent"
            :value="source.id"
            :label="source.label"
            @update:model-value="telephone.queueSources()" /></fieldset
        ><p id="telephone-bank-note">主題留白時使用，至少選一種。</p
        ><StatusSlot
          :message="telephone.settingsPending ? '正在儲存遊戲設定…' : telephone.settingsError || ''"
          :error="!!telephone.settingsError" /><UiButton
          v-if="telephone.settingsError && telephone.settingsEditable"
          icon="refresh"
          label="重試儲存遊戲設定"
          :disabled="room.busy"
          @click="telephone.queueSources()" /></details
      ><dl class="vue-telephone-room-facts"
        ><div
          ><dt>傳遞頁數</dt
          ><dd>{{ pageCount ? pageCount + ' 頁（依本局入座人數）' : '3–8 人入座後確定' }}</dd></div
        ><div><dt>出題階段</dt><dd>依文字／猜題時間，全員送出可提早開始</dd></div>
        <div><dt>換頁機制</dt><dd>依作畫／文字時間倒數，到時自動傳頁</dd></div
        ><div><dt>揭曉方式</dt><dd>無計分，逐頁播放故事；每頁滿 30 秒後任何人都能翻頁</dd></div></dl
      ></template
    >
  </GameRoomPage>
</template>
