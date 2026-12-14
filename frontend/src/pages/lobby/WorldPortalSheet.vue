<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { gamePath, isGameType, type GameType } from '../../contracts/room';
import type { PublicRoom } from '../../contracts/lobby';
import { gameCards, gameTitle, isDrawingGame } from './catalog';
import type { ContinentPortal } from '../../services/world-continent-renderer';
import type { ZonePortal } from '../../services/world-zone-engine';
import UiDialog from '../../components/UiDialog.vue';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiField from '../../components/UiField.vue';
import StatusSlot from '../../components/StatusSlot.vue';

const props = defineProps<{
  portal: ZonePortal | ContinentPortal | null;
  rooms: PublicRoom[];
  roomsLoading: boolean;
  entryPending: boolean;
  entryStatus: string;
  signedIn: boolean;
}>();

const emit = defineEmits<{
  (e: 'refresh'): void;
  (e: 'create-room', payload: { type: GameType; roomName: string }): void;
  (e: 'join-room', code: string): void;
  (e: 'closed'): void;
}>();

const dialog = ref<InstanceType<typeof UiDialog> | null>(null);
const roomName = ref('');

const card = computed(() => {
  const id = props.portal?.gameType;
  if (!id) return null;
  return gameCards.find((c) => c.id === id) || null;
});

const isRouteOnly = computed(() => props.portal?.kind === 'route' && !!props.portal.route);
const isDrawingPortal = computed(
  () => !!props.portal?.gameType && isDrawingGame(props.portal.gameType),
);

const matchingRooms = computed(() => {
  const gt = props.portal?.gameType;
  if (!gt || gt === 'market') return [];
  if (isDrawingGame(gt)) return props.rooms.filter((r) => isDrawingGame(r.type));
  return props.rooms.filter((r) => r.type === gt);
});

watch(
  () => props.portal,
  (next) => {
    if (next) {
      roomName.value = '';
      if (!isRouteOnly.value) emit('refresh');
      void dialog.value?.open();
    } else {
      dialog.value?.close();
    }
  },
);

function submitCreate() {
  const gt = props.portal?.gameType;
  if (!gt || !isGameType(gt)) return;
  const targetType: GameType = isDrawingGame(gt) ? 'draw' : gt;
  emit('create-room', { type: targetType, roomName: roomName.value });
}

function close() {
  dialog.value?.close();
}

defineExpose({ close });
</script>

<template>
  <UiDialog
    ref="dialog"
    teleport
    class="world-portal-dialog"
    :title="portal ? `${portal.icon || '🏰'} ${portal.label}` : '探索地標'"
    :dismissible="!entryPending"
    @closed="emit('closed')"
  >
    <div v-if="portal" class="world-portal-sheet" :style="{ '--portal-accent': portal.accent }">
      <header class="world-portal-banner">
        <div class="world-portal-banner-text">
          <p class="world-portal-sub">{{ portal.sub }} · {{ portal.seats }}</p>
          <p v-if="card?.description" class="world-portal-desc">{{ card.description }}</p>
        </div>
        <UiLink v-if="card?.guide" :href="card.guide" label="玩法教學" icon="book" />
      </header>

      <div v-if="isRouteOnly" class="world-portal-route-cta">
        <UiLink
          :href="portal.route!"
          :label="'前往' + portal.label"
          icon="next"
          variant="primary"
        />
      </div>

      <template v-else>
        <section class="world-portal-section" aria-label="進行中的房間">
          <div class="world-portal-section-head">
            <h3>進行中的房間（{{ matchingRooms.length }}）</h3>
            <UiButton
              icon="refresh"
              icon-only
              label="重新整理房間"
              :pending="roomsLoading"
              @click="emit('refresh')"
            />
          </div>
          <p v-if="!matchingRooms.length" class="world-portal-empty">
            {{ roomsLoading ? '更新房間列表中…' : '目前還沒有公開桌，直接開一桌當房主吧！' }}
          </p>
          <div v-else class="world-portal-room-list">
            <article v-for="room in matchingRooms" :key="room.code" class="world-portal-room">
              <div>
                <strong>{{ room.name || gameTitle(room.type) }}</strong>
                <span>房號 {{ room.code }} · {{ room.playerCount }}／{{ room.maxPlayers }} 人</span>
              </div>
              <div class="world-portal-room-actions">
                <UiButton
                  :icon="room.seated ? 'replay' : 'add'"
                  :label="(room.seated ? '返回 ' : '加入 ') + room.code"
                  :caption="room.seated ? '返回' : room.joinable ? '入座' : '已滿'"
                  :disabled="!room.joinable || entryPending"
                  @click="emit('join-room', room.code)"
                />
                <UiLink
                  v-if="!room.seated && !room.kicked"
                  :href="'/' + gamePath(room.type) + '/' + room.code + '?watch=1'"
                  label="觀戰"
                  icon="play"
                />
              </div>
            </article>
          </div>
        </section>

        <form class="world-portal-create" @submit.prevent="submitCreate">
          <h3>建立新房間</h3>
          <p v-if="isDrawingPortal" class="world-portal-hint">
            進入畫室後，房主可自由切換你畫我猜、塗鴉神諭、電波畫家、極簡畫家或傳情畫意。
          </p>
          <UiField
            v-model="roomName"
            label="房間名稱"
            maxlength="24"
            placeholder="好友局"
            :disabled="entryPending"
          />
          <StatusSlot
            :message="entryPending ? '正在建立房間…' : entryStatus"
            :error="!!entryStatus"
            :persistent="entryPending"
          />
          <div class="world-portal-create-actions">
            <UiButton
              variant="primary"
              icon="add"
              type="submit"
              :label="'建立' + portal.label + '房間'"
              caption="建立並進入房間"
              :pending="entryPending"
              :disabled="!signedIn"
            />
          </div>
        </form>
      </template>
    </div>
  </UiDialog>
</template>
