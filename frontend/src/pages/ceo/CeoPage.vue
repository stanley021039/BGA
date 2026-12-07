<script setup lang="ts">
import { computed } from 'vue';
import { useCeoStore } from '../../stores/ceo';
import { readCeoSnapshot } from '../../contracts/ceo';
import GameRoomPage from '../../components/GameRoomPage.vue';
import CeoWaiting from './CeoWaiting.vue';
import CeoScene from './CeoScene.vue';
const ceo = useCeoStore();
const phase = computed(() =>
  ceo.state?.phase === 'finished'
    ? ceo.state.interrupted
      ? '本局已中止'
      : '本局結束'
    : ceo.state?.phase === 'playing'
      ? '集團經營'
      : '等待開桌',
);
</script>
<template>
  <GameRoomPage
    type="ceo"
    title="王牌執行長"
    description="3–6 人 · 收購公司、持股與股利 · 本站替代牌庫試玩版"
    :reader="readCeoSnapshot"
    :phase="phase"
    :round="ceo.game ? `第 ${ceo.game.round} 輪` : ''"
    :max-players="6"
    :actor-id="ceo.game?.turnId"
    :show-metrics="false"
    :status="(p) => (p.id === ceo.game?.turnId ? '正在行動' : p.online ? '在線' : '暫時離線')"
    setup-target="#ceo-restart-settings"
    :setup="ceo.setup"
    :can-start="(ceo.state?.players.filter((p) => !p.kicked).length || 0) >= 3"
    :start-label="ceo.state?.phase === 'finished' ? '再玩一局' : '開始經營'"
    @start="ceo.start()"
  >
    <CeoWaiting v-if="ceo.state?.phase === 'waiting'" />
    <CeoScene v-else-if="ceo.state" />
    <p v-else>正在讀取執行長房間…</p>
    <template #settings><p>本局使用本站替代牌庫。</p></template>
  </GameRoomPage>
</template>
