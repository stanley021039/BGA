<script setup lang="ts">
import { computed } from 'vue';
import { useAthleteStore } from '../../stores/second-wind';
import { readAthleteSnapshot } from '../../contracts/second-wind';
import GameRoomPage from '../../components/GameRoomPage.vue';
import AthleteWaiting from './AthleteWaiting.vue';
import AthleteScene from './AthleteScene.vue';
import UiPanel from '../../components/UiPanel.vue';

import AthleteSettings from './AthleteSettings.vue';
const athlete = useAthleteStore();
const roster = computed(
  () =>
    ({ base: '36 名初代角色', mixed: '72 名混合角色', 'second-wind': '36 名 Second Wind 角色' })[
      athlete.state?.options?.racerSet || 'second-wind'
    ],
);
const labels: Record<string, string> = {
  'draft-rolloff': '選秀先手擲骰',
  drafting: '蛇形選秀',
  'race-rolloff': '首場先手擲骰',
  choosing: '秘密選角',
  racing: '能力競速',
  'race-result': '本場結算',
  finished: '總結算',
};
const phase = computed(() =>
  athlete.state?.interrupted ? '本局已中止' : labels[athlete.game?.phase || ''] || '等待開桌',
);
</script>
<template>
  <GameRoomPage
    type="second-wind"
    title="運動員 Second Wind"
    :description="`3–6 人 · ${roster} · 四場能力競速`"
    :reader="readAthleteSnapshot"
    :phase="phase"
    :round="athlete.game?.race ? `第 ${athlete.game.race}／4 場` : ''"
    :max-players="6"
    :actor-id="athlete.game?.pending?.playerId || athlete.game?.turnId"
    :setup="athlete.setup"
    :status="
      (p) =>
        athlete.game?.pending?.playerId === p.id
          ? '能力選擇中'
          : athlete.game?.turnId === p.id
            ? '正在行動'
            : p.online
              ? '在線'
              : '暫時離線'
    "
    :can-start="(athlete.state?.players.length || 0) >= 3"
    start-label="開始選秀"
    setup-target="#athlete-restart-settings"
    @start="athlete.start()"
  >
    <AthleteWaiting v-if="athlete.state?.phase === 'waiting'" :roster="roster" />
    <AthleteScene v-else-if="athlete.game" />
    <UiPanel
      v-else-if="athlete.state"
      :title="athlete.state.interrupted ? '本局已中止' : '等待下一局'"
    >
      <p>{{
        athlete.state.interrupted
          ? '有人離席，本局已中止；房主可重新開局。'
          : '你未參與目前對局；等待房主開始下一局。'
      }}</p
      ><div id="athlete-restart-settings"></div>
    </UiPanel>
    <template #settings
      ><AthleteSettings /><p
        >3–6 人，13 張 Twist。四場測試獎分：3／1、4／2、5／3、7／4。</p
      ></template
    >
  </GameRoomPage>
</template>
