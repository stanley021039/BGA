<script setup lang="ts">
import { computed } from 'vue';
import { useRoomStore } from '../../stores/room';
import { useCodenamesStore } from '../../stores/codenames';
import { readCodenamesSnapshot } from '../../contracts/codenames';
import GameRoomPage from '../../components/GameRoomPage.vue';
import RoomWaitingTemplate from '../../components/RoomWaitingTemplate.vue';
import CodenamesScene from './CodenamesScene.vue';
import type { RoomPlayer } from '../../contracts/room';

const room = useRoomStore(),
  game = useCodenamesStore(),
  s = computed(() => game.state);

const phase = computed(() =>
  s.value?.interrupted
    ? '本場中止'
    : {
        waiting: '等待分隊與選隊長',
        clue: `${s.value?.teams[s.value?.turnTeam || 0]?.name || '紅隊'}隊長出題`,
        guess: `${s.value?.teams[s.value?.turnTeam || 0]?.name || '紅隊'}隊員指認`,
        finished: '本場結束',
      }[s.value?.phase || 'waiting'] || '正在讀取',
);

function status(p: RoomPlayer) {
  const v = s.value;
  if (!v) return '正在讀取';
  const t = v.teams.findIndex((team) => team.members.includes(p.id));
  if (t < 0) return '等待分隊';
  return v.teams[t].name + (v.spymasters[t] === p.id ? ' · 隊長' : ' · 隊員');
}

const canStart = computed(
  () =>
    !!s.value &&
    s.value.teams.length === 2 &&
    s.value.teams.every(
      (t) => t.members.filter((id) => s.value?.players.some((p) => p.id === id)).length >= 2,
    ),
);
</script>

<template>
  <GameRoomPage
    type="codenames"
    title="機密代號"
    description="4–10 人 · 紅藍兩隊 5×5 特務推理 · 原版規則 400 詞庫"
    :reader="readCodenamesSnapshot"
    :phase="phase"
    :round="s?.turn ? `第 ${s.turn} 回合` : ''"
    :max-players="10"
    :status="status"
    :setup="!s || ['waiting', 'finished'].includes(s.phase)"
    :can-start="canStart"
    :show-metrics="false"
    @start="room.command('start', {})"
  >
    <RoomWaitingTemplate
      v-if="s?.phase === 'waiting'"
      type="codenames"
      flow
      title="機密代號"
      description="隊長用「一個單詞＋一個數字」串聯 5×5 桌面的己方特務，隊員聯想指認，千萬別碰殺手卡！"
      notice="開局後只有雙方隊長能看到 5×5 密鑰卡。房間文字全桌可見，建議用各隊語音討論。"
      :facts="[
        { label: '玩家人數', value: '4–10 人' },
        { label: '隊伍與角色', value: '紅隊、藍隊，各 1 名隊長與 1–4 名隊員' },
        { label: '開局條件', value: '兩隊皆至少 2 人（未選隊長將自動指派）' },
      ]"
      :quick-action="
        room.gameManager ? { href: '#room-waiting-start-codenames', label: '前往開局' } : undefined
      "
    >
      <template #settings><CodenamesScene :key="room.scope" /></template>
    </RoomWaitingTemplate>
    <CodenamesScene v-else-if="s" :key="room.scope" />
    <p v-else>正在讀取機密代號房間…</p>
  </GameRoomPage>
</template>
