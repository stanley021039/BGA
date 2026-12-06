<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoomStore } from '../../stores/room';
import { readMusicQuizSnapshot, type MusicQuizSnapshot } from '../../contracts/musicquiz';
import type { RoomPlayer } from '../../contracts/room';
import GameRoomPage from '../../components/GameRoomPage.vue';
import MusicKingTokens from '../../components/MusicKingTokens.vue';
import MusicQuizScene from './MusicQuizScene.vue';
const dirty = ref(false),
  room = useRoomStore(),
  s = computed(() => room.snapshot as MusicQuizSnapshot | null),
  setup = computed(() => !!s.value && ['waiting', 'finished'].includes(s.value.phase)),
  phase = computed(
    () =>
      ({
        waiting: '等待開桌',
        pick: 'DJ準備',
        intro: '前奏6選1',
        timeline: '年代排序',
        challenge: '歌王插歌',
        reveal: '本輪揭曉',
        finished: '本場結果',
      })[s.value?.phase || 'waiting'],
  );
function status(p: RoomPlayer) {
  return (
    (p.id === s.value?.djId ? '本輪DJ · ' : '') +
    (Array.isArray(p.timeline) ? p.timeline.length : 0) +
    '張 · 前奏' +
    (p.bonus || 0) +
    '分'
  );
}
</script>
<template>
  <GameRoomPage
    type="musicquiz"
    score-label="張"
    title="猜歌挑戰"
    description="8秒前奏6選1 · 歌曲年代排序 · 歌王插歌"
    :reader="readMusicQuizSnapshot"
    :phase="phase"
    :round="s?.round ? '第 ' + s.round + ' 首' : ''"
    :max-players="8"
    :status="status"
    :setup="setup"
    :can-start="!dirty && !!s && s.availableCount >= s.players.length + 2"
    @start="room.command('start', {})"
    ><MusicQuizScene v-if="s" :key="room.scope" @dirty="dirty = $event" /><template
      #player-metric="{ player }"
      ><MusicKingTokens :count="Number(player.tokens || 0)" /></template
    ><template #settings
      ><p v-if="s?.phase !== 'waiting'"
        >在中央選擇題庫並儲存設定。大家共用題庫，音量各自調整。</p
      ></template
    ></GameRoomPage
  >
</template>
