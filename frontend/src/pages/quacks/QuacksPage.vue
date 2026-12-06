<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import QuacksRoster from './QuacksRoster.vue';
import { useQuacksStore } from '../../stores/quacks';
import { readQuacksSnapshot } from '../../contracts/quacks';
import type { RoomPlayer } from '../../contracts/room';
import GameRoomPage from '../../components/GameRoomPage.vue';
import UiButton from '../../components/UiButton.vue';
import UiCheckbox from '../../components/UiCheckbox.vue';
import StatusSlot from '../../components/StatusSlot.vue';
import QuacksScene from './QuacksScene.vue';
import QuacksRoundProgress from './QuacksRoundProgress.vue';
const scene = ref<InstanceType<typeof QuacksScene> | null>(null),
  booksReady = ref(false);
const game = useQuacksStore(),
  state = computed(() => game.state),
  stageNames: Record<string, string> = {
    drawing: '同步抽藥',
    reserves: '暫存藥材決定',
    prepare: '必要效果',
    witches: '結算前女巫',
    essence: '調製特效藥',
    bonus: '獎勵骰',
    effects: '藥材效果選擇',
    'effects-confirm': '確認藥材效果',
    rewards: '領取格位獎勵',
    shopping: '購物與補瓶',
  };
const phase = computed(() =>
  state.value?.interrupted
    ? '本場已中止'
    : state.value?.phase === 'brewing' || state.value?.phase === 'settlement'
      ? stageNames[state.value.stage || ''] || '處理效果'
      : {
          waiting: '等待開局',
          patients: '選擇病患',
          fortune: '親自抽占卜牌',
          'round-intro': '準備下一回合',
          between: '本輪完成',
          finished: '九回合完成',
        }[state.value?.phase as 'waiting'] || '正在讀取',
);
watch([() => state.value?.code, () => state.value?.phase], () => {
  if (state.value?.phase === 'waiting') booksReady.value = false;
});
function prepareOrStart() {
  if (state.value?.phase === 'waiting' && !booksReady.value) {
    scene.value?.open('books');
  } else void game.start();
}
function status(player: RoomPlayer) {
  const p = state.value?.recipes.find((p) => p.id === player.id);
  return p
    ? (p.exploded
        ? '爆炸 · '
        : p.stopped
          ? '已停止 · '
          : p.chosen
            ? '等待同步揭曉 · '
            : p.ready
              ? '本階段完成 · '
              : '') +
        (p.hidden
          ? '進度未公開'
          : '第 ' +
            (p.position ?? 0) +
            ' 格 · 白色 ' +
            (p.white ?? 0) +
            '／' +
            (p.threshold ?? 7)) +
        ' · 藥袋 ' +
        p.bagCount +
        ' · 水滴 ' +
        p.droplet +
        ' · 鼠尾 ' +
        p.rat
    : '等待讀取';
}
</script>
<template>
  <GameRoomPage
    type="quacks"
    title="郎中闖江湖"
    description="2–8 人 · 九回合同步煮藥 · 基本版、草藥女巫與煉金術士"
    :reader="readQuacksSnapshot"
    :poll-ms="1200"
    :phase="phase"
    :round="
      state?.phase === 'patients' ? '開局準備' : state?.round ? `第 ${state.round}／9 回合` : ''
    "
    :max-players="8"
    :status="state?.phase === 'waiting' ? () => '' : status"
    :show-metrics="state?.phase !== 'waiting'"
    :setup="game.setup"
    :can-start="
      (state?.phase !== 'waiting' || booksReady) &&
      (state?.players.length || 0) >= 2 &&
      !game.settingsPending &&
      !game.settingsError
    "
    :start-label="state?.phase === 'finished' ? '再玩一局' : '開始煮藥'"
    @start="prepareOrStart"
    ><template #round-progress
      ><QuacksRoundProgress v-if="state && state.phase !== 'waiting'" :state="state"
    /></template>
    <template v-if="state && state.phase !== 'waiting' && state.phase !== 'finished'" #roster
      ><QuacksRoster
    /></template>
    <template #player-metric="{ player }"
      ><strong>{{ player.score }}</strong
      ><span>分數</span
      ><span>寶石 {{ state?.recipes.find((p) => p.id === player.id)?.rubies || 0 }}</span></template
    ><QuacksScene
      v-if="state"
      ref="scene"
      :books-ready="booksReady"
      @books-opened="booksReady = true" /><section v-else class="vue-game-panel"
      ><h1>正在讀取郎中房間…</h1></section
    ><template #waiting-before-start
      ><UiButton
        variant="secondary"
        icon="book"
        id="quacks-waiting-books"
        label="搭配本局藥材書"
        @click="scene?.open('books')"
    /></template>
    <template #settings
      ><details class="vue-quacks-settings" open
        ><summary
          >{{ state?.options.witches ? '草藥女巫' : '基本版'
          }}{{ state?.options.alchemists ? '＋煉金術士' : '' }} ·
          {{ state?.options.hiddenProgress ? '隱藏進度' : '公開進度' }}</summary
        ><fieldset :disabled="!game.editableSettings"
          ><legend>模式選擇</legend
          ><UiCheckbox
            v-model="game.draft.witches"
            label="草藥女巫"
            variant="prominent"
            @change="game.queueSettings()" /><UiCheckbox
            v-model="game.draft.alchemists"
            label="煉金術士"
            variant="prominent"
            @change="game.queueSettings()" /><UiCheckbox
            v-model="game.draft.hiddenProgress"
            label="隱藏他人大釜進度"
            variant="prominent"
            @change="game.queueSettings()" /></fieldset
        ><p>各色書面可在舞台「藥典」選擇；全桌採用最後一次選擇。開始後鎖定。</p
        ><StatusSlot
          :persistent="game.settingsPending || !!game.settingsError"
          :message="game.settingsPending ? '正在儲存設定…' : game.settingsError || ''"
          :error="!!game.settingsError" /><UiButton
          v-if="game.settingsError && game.editableSettings"
          icon="refresh"
          label="重試儲存設定"
          @click="game.queueSettings()" /></details></template
  ></GameRoomPage>
</template>
