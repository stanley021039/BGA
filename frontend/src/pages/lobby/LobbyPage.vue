<script setup lang="ts">
import MotionPolicy from '../../engines/motion-policy.js';

import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useLobbyStore } from '../../stores/lobby';
import { useSessionStore } from '../../stores/session';
import { gamePath, isGameType, type GameType } from '../../contracts/room';
import type { PublicRoom } from '../../contracts/lobby';
import { lobbyCards as gameCards, gameTitle, isDrawingGame, loungeCard } from './catalog';
import GameCarousel from './GameCarousel.vue';
import LobbyBackdrop from './LobbyBackdrop.vue';
import LobbyBackgroundPicker from '../../components/LobbyBackgroundPicker.vue';
import SceneKda from '../../components/SceneKda.vue';
import RoomPings from '../../components/RoomPings.vue';
import UiButton from '../../components/UiButton.vue';
import SceneNpcControls from '../../components/SceneNpcControls.vue';
import UiLink from '../../components/UiLink.vue';
import { warmGamePage } from '../../services/page-preload';
import { preloadAllowed, whenIdle } from '../../services/preload';
import UiDialog from '../../components/UiDialog.vue';
import UiField from '../../components/UiField.vue';
import UiPanel from '../../components/UiPanel.vue';
import StatusSlot from '../../components/StatusSlot.vue';
import '../../styles/lobby-create.scss';
import '../../styles/world-continent.scss';
import { usePreferencesStore } from '../../stores/preferences';
import WorldMinimap from './WorldMinimap.vue';
import WorldPortalSheet from './WorldPortalSheet.vue';
import rawContinentSpec from '../../../../public/shared/world-continent.json';
import {
  findBiomeAt,
  findNearestDevice,
  findNearestPortal,
  findNearestSecret,
  isInTallGrass,
  worldToScreen,
  type ContinentDevice,
  type ContinentPortal,
  type ContinentSecret,
  type ContinentSpec,
} from '../../services/world-continent-renderer';
const continentSpec = rawContinentSpec as unknown as ContinentSpec;
const lobby = useLobbyStore(),
  session = useSessionStore(),
  prefs = usePreferencesStore();
const continentMode = computed(() => prefs.lobbyMode === 'continent');
watch(
  continentMode,
  (active) => {
    document.body.classList.toggle('is-continent-mode', active);
  },
  { immediate: true },
);
const continentLampsOn = ref(true);
const hudTopPx = ref(116);
let headerObserver: ResizeObserver | null = null;
function syncHeaderClearance() {
  if (typeof document === 'undefined') return;
  const header = document.querySelector<HTMLElement>('[data-site-header]');
  if (!header) {
    hudTopPx.value = 116;
    return;
  }
  const rect = header.getBoundingClientRect();
  hudTopPx.value = Math.max(88, Math.ceil(rect.bottom) + 12);
}
const loadDiscoveredSecrets = (): Set<string> => {
  try {
    const raw = localStorage.getItem('ah-continent-secrets');
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
};
const discoveredSecrets = ref<Set<string>>(loadDiscoveredSecrets());
const playerPos = ref({ x: continentSpec.world.spawn.xPct, y: continentSpec.world.spawn.yPct });
const activePortal = ref<ContinentPortal | null>(null);
const activeSecret = ref<ContinentSecret | null>(null);
const worldToast = ref('');
let worldToastTimer: ReturnType<typeof setTimeout> | null = null;
let lastWarpAt = 0;
let lastBeatAt = 0;
let lastGrassAt = 0;
const GRASS_GAGS = [
  '❗ 野生的「302 摸魚鴿子」跳出來看了一眼又飛走了！',
  '❗ 草叢裡滾出一顆「永遠擲出 1 點的詛咒骰子」！',
  '❗ 野生的「蛇紋熊（撿到一塊籌碼）」竄過去了！',
  '❗ 你在豐緣草叢撿到一片發亮的樹葉，除了可愛毫無用處！',
];
function showWorldToast(message: string, ms = 2800) {
  worldToast.value = message;
  if (worldToastTimer) clearTimeout(worldToastTimer);
  worldToastTimer = setTimeout(() => {
    worldToast.value = '';
  }, ms);
}
const activeRoomsByType = computed(() => {
  const counts: Record<string, number> = {};
  for (const room of lobby.rooms) {
    counts[room.type] = (counts[room.type] || 0) + 1;
  }
  return counts;
});
const currentBiome = computed(() =>
  findBiomeAt(playerPos.value.x, playerPos.value.y, continentSpec),
);
const currentThemeLabel = computed(() => {
  const themeId = currentBiome.value?.theme || 'ocean';
  return continentSpec.themes.find((t) => t.id === themeId)?.label || '豐緣群島海';
});
const cameraTick = ref(0);
const nearbyTarget = computed<
  | { kind: 'portal'; item: ContinentPortal }
  | { kind: 'device'; item: ContinentDevice }
  | { kind: 'secret'; item: ContinentSecret }
  | null
>(() => {
  if (!continentMode.value) return null;
  const dev = findNearestDevice(playerPos.value.x, playerPos.value.y, continentSpec, 28);
  if (dev) return { kind: 'device', item: dev.item };
  const secret = findNearestSecret(playerPos.value.x, playerPos.value.y, continentSpec, 34);
  if (secret) return { kind: 'secret', item: secret.item };
  const portal = findNearestPortal(playerPos.value.x, playerPos.value.y, continentSpec, 42);
  if (portal) return { kind: 'portal', item: portal.item };
  return null;
});
function recordSecret(secret: ContinentSecret) {
  if (!discoveredSecrets.value.has(secret.id)) {
    const next = new Set(discoveredSecrets.value);
    next.add(secret.id);
    discoveredSecrets.value = next;
    try {
      localStorage.setItem('ah-continent-secrets', JSON.stringify([...next]));
    } catch {
      /* ignore */
    }
  }
  activeSecret.value = secret;
}
function triggerDevice(dev: ContinentDevice) {
  if (dev.type === 'firework') {
    backdrop.value?.spawnFireworks(dev.x, dev.y);
    showWorldToast('🎆 302 廣場施放了慶祝煙火！');
  } else if (dev.type === 'lever') {
    continentLampsOn.value = !continentLampsOn.value;
    showWorldToast(
      continentLampsOn.value ? '🏮 橋燈與街燈暖金點亮！' : '🌑 已切換為星夜微光模式！',
    );
  } else if (dev.type === 'beat') {
    backdrop.value?.spawnBeatWave(dev.x, dev.y);
    showWorldToast('🎵 賽博黑膠音浪全開！');
  } else if (dev.type === 'warp' && dev.pair) {
    const dest = continentSpec.devices.find((d) => d.id === dev.pair);
    if (!dest) return;
    lastWarpAt = performance.now();
    backdrop.value?.spawnWarpBurst(dev.x, dev.y, dev.accent);
    backdrop.value?.walkToPercent(dest.xPct, Math.min(96, dest.yPct + 1.5));
    backdrop.value?.spawnWarpBurst(dest.x, dest.y, dest.accent);
    showWorldToast('🌀 跨海星門傳送 → ' + dest.label + '！');
  } else if (dev.type === 'boost') {
    backdrop.value?.spawnWarpBurst(dev.x, dev.y, dev.accent);
    showWorldToast('⚡ 踏上加速板！衝刺前進！', 1800);
  }
}
function onContinentPlayerMove(pos: { x: number; y: number }) {
  playerPos.value = pos;
  cameraTick.value++;
  const now = performance.now();
  const dev = findNearestDevice(pos.x, pos.y, continentSpec, 0);
  if (dev) {
    if (dev.item.type === 'warp' && now - lastWarpAt > 2600) triggerDevice(dev.item);
    else if (dev.item.type === 'beat' && now - lastBeatAt > 2600) {
      lastBeatAt = now;
      triggerDevice(dev.item);
    } else if (dev.item.type === 'boost' && now - lastBeatAt > 2200) {
      lastBeatAt = now;
      triggerDevice(dev.item);
    }
  }
  const grass = isInTallGrass(pos.x, pos.y, continentSpec);
  if (grass && now - lastGrassAt > 1800) {
    lastGrassAt = now;
    backdrop.value?.spawnGrassRustle(
      (pos.x / 100) * continentSpec.world.width,
      (pos.y / 100) * continentSpec.world.height,
    );
    if (Math.random() < 0.35) {
      showWorldToast(GRASS_GAGS[Math.floor(Math.random() * GRASS_GAGS.length)], 3000);
    }
  }
}
const nearbyPromptStyle = computed(() => {
  void cameraTick.value;
  const target = nearbyTarget.value;
  const cam = backdrop.value?.readCamera();
  if (!target || !cam) return null;
  const item = target.item;
  const anchorY =
    target.kind === 'portal'
      ? item.y - Math.max(118, (item.radius || 96) * 1.2) - 18
      : item.y - (item.radius || 90) * 0.78 - 28;
  const pt = worldToScreen(item.x, anchorY, cam);
  const left = Math.max(88, Math.min(cam.viewportW - 88, pt.x));
  const top = Math.max(hudTopPx.value + 44, Math.min(cam.viewportH - 86, pt.y));
  return { left: left + 'px', top: top + 'px' };
});

function interactNearby() {
  const target = nearbyTarget.value;
  if (!target) return;
  if (target.kind === 'secret') {
    recordSecret(target.item);
  } else if (target.kind === 'device') {
    triggerDevice(target.item);
  } else {
    activeSecret.value = null;
    activePortal.value = target.item;
  }
}
const flyTarget = ref('');
watch(flyTarget, (id) => {
  if (!id) return;
  flyTarget.value = '';
  const portal = continentSpec.portals.find((p) => p.id === id);
  if (portal) {
    activeSecret.value = null;
    backdrop.value?.walkToPercent(portal.xPct, Math.min(96, portal.yPct + 1.8));
    activePortal.value = portal;
    return;
  }
  const dev = continentSpec.devices.find((d) => d.id === id);
  if (dev) {
    activeSecret.value = null;
    backdrop.value?.walkToPercent(dev.xPct, Math.min(96, dev.yPct + 1.5));
    triggerDevice(dev);
    return;
  }
  const secret = continentSpec.secrets.find((item) => item.id === id);
  if (secret) {
    backdrop.value?.walkToPercent(secret.xPct, Math.min(96, secret.yPct + 1.5));
    recordSecret(secret);
  }
});
function handlePortalCreate(payload: { type: GameType; roomName: string }) {
  void lobby.enter({ type: payload.type, roomName: payload.roomName });
}
function handlePortalJoin(code: string) {
  void lobby.enter({ code });
}
const self = computed(() => lobby.snapshot?.visitors.find((v) => v.id === lobby.snapshot?.selfId));
const sceneDockOpen = ref(false);
const pickupTime = ref(0);
const pageVisible = ref(!document.hidden);
let pickupReceivedAt = 0;
function syncPageVisibility() {
  pageVisible.value = !document.hidden;
}
watch(
  [() => lobby.snapshot, () => lobby.connected, pageVisible],
  ([snapshot, connected, visible], [previousSnapshot], cleanup) => {
    if (snapshot !== previousSnapshot) pickupReceivedAt = performance.now();
    const effects = self.value?.pickupEffects;
    if (!snapshot || !connected || !self.value?.health || !effects || !visible) return;
    const deadline = Math.max(
      effects.speedUntil,
      effects.shieldUntil,
      effects.attackUntil ?? 0,
      effects.last?.until ?? 0,
    );
    const receivedAt = pickupReceivedAt;
    const serverTime = snapshot.serverNow + lobby.snapshotAgeMs;
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      const now = serverTime + performance.now() - receivedAt;
      pickupTime.value = now;
      if (now < deadline) timer = setTimeout(update, Math.min(250, deadline - now));
    }
    update();
    cleanup(() => clearTimeout(timer));
  },
  { immediate: true },
);
const entryNoticeKey = ref(0);
const npcMinimized = ref(true);
watch(
  () => lobby.entryPending,
  (pending, previous) => {
    if (previous && !pending) entryNoticeKey.value++;
  },
  { flush: 'sync' },
);
const params = new URLSearchParams(location.search),
  requested = params.get('game') || 'thunder';
const selected = ref(
    isDrawingGame(requested)
      ? 'draw'
      : gameCards.some((card) => card.id === requested)
        ? requested
        : 'thunder',
  ),
  chosen = computed(() => gameCards.find((card) => card.id === selected.value)!);
const backdrop = ref<InstanceType<typeof LobbyBackdrop> | null>(null);
const create = ref<InstanceType<typeof UiDialog> | null>(null),
  join = ref<InstanceType<typeof UiDialog> | null>(null),
  lounge = ref<InstanceType<typeof UiDialog> | null>(null),
  codeForm = ref<HTMLFormElement | null>(null),
  roomName = ref(''),
  code = ref(params.get('room') || ''),
  // ?join=1 opens the join dialog with the room code focused.
  joinRequested = params.get('join') === '1',
  seconds = ref(60),
  rounds = ref(8),
  opened = ref(false);
const scene = ref<HTMLElement | null>(null),
  entrance: Animation[] = [];
let disposed = false,
  entrancePlayed = false;
const feedback = computed(() =>
  lobby.entryPending
    ? '正在確認房間座位…'
    : lobby.entryStatus ||
      (params.has('closedRoom') ? '房間已結束或你已離開，請重新開桌或加入房間。' : ''),
);
const drawingCreate = computed(() => selected.value === 'draw');
const pairCreate = computed(() => ['majority', 'draw'].includes(selected.value));
const roomCreate = computed(() => ['quacks', 'thunder', 'bluff'].includes(selected.value));
const lounges = computed(() => lobby.rooms.filter((room) => room.type === 'lounge'));
function roomGameTitle(room: PublicRoom) {
  if (room.playMode === 'oracle') return '塗鴉神諭';
  if (room.playMode === 'unselected') return '畫畫天堂 · 尚未選玩法';
  return gameTitle(room.type);
}
function open() {
  if (selected.value === 'market') return;
  if (selected.value === 'lounge') return openLounge();
  lobby.entryStatus = '';
  opened.value = true;
  void create.value?.open();
}
async function openJoin(focusCode = false) {
  void lobby.refreshRooms();
  await join.value?.open();
  if (focusCode) focusCodeAfterIntro();
}
// 場外休憩區 (#277): open a new lounge or pick one already running.
function openLounge() {
  lobby.entryStatus = '';
  void lobby.refreshRooms();
  void lounge.value?.open();
}
// The entrance intro may start just after the dialog opens and restores its own
// saved focus when it ends, so focus the code now and again once it finishes.
function focusCode() {
  codeForm.value?.querySelector<HTMLInputElement>('#lobbyCode')?.focus();
}
function focusCodeAfterIntro() {
  const root = document.documentElement,
    focus = () => requestAnimationFrame(focusCode);
  focus();
  let introSeen = root.classList.contains('entry-intro-active');
  const observer = new MutationObserver(() => {
    if (root.classList.contains('entry-intro-active')) introSeen = true;
    else if (introSeen) {
      observer.disconnect();
      focus();
    }
  });
  observer.observe(root, { attributes: true, attributeFilter: ['class'] });
  setTimeout(() => observer.disconnect(), 10000);
}
async function submit() {
  if (isGameType(selected.value))
    await lobby.enter({
      type: selected.value as GameType,
      roomName: roomName.value,
    });
}
async function entranceOnce() {
  if (entrancePlayed || !lobby.snapshot || !scene.value) return;
  entrancePlayed = true;
  await nextTick();
  if (disposed || !MotionPolicy?.allowsMotion()) return;
  [...scene.value.querySelectorAll('.library-heading,.game-tile.selected .tile-image')]
    .filter((node) => {
      const box = node.getBoundingClientRect();
      return box.bottom > 0 && box.top < innerHeight;
    })
    .forEach((node, i) => {
      const animation = MotionPolicy?.animate(
        node,
        [
          { opacity: 0.72, transform: 'translateY(10px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 420, delay: Math.min(i * 55, 165), easing: 'cubic-bezier(.22,.7,.25,1)' },
      );
      if (animation) entrance.push(animation);
    });
}
watch(() => lobby.snapshot, entranceOnce);
onMounted(() => {
  if (preloadAllowed())
    whenIdle(() => {
      if (!document.hidden) warmGamePage('gacha');
    });
  document.addEventListener('visibilitychange', syncPageVisibility);
  window.addEventListener('resize', syncHeaderClearance);
  syncHeaderClearance();
  const headerEl = document.querySelector<HTMLElement>('[data-site-header]');
  if (headerEl && typeof ResizeObserver !== 'undefined') {
    headerObserver = new ResizeObserver(syncHeaderClearance);
    headerObserver.observe(headerEl);
  }
  // Invite links, ?join=1 and a closed-room redirect all land on the join dialog.
  if (joinRequested || params.has('room') || params.has('closedRoom')) void openJoin(joinRequested);
  void entranceOnce();
});
onBeforeUnmount(() => {
  document.body.classList.remove('is-continent-mode');
  document.removeEventListener('visibilitychange', syncPageVisibility);
  window.removeEventListener('resize', syncHeaderClearance);
  headerObserver?.disconnect();
  headerObserver = null;
  disposed = true;
  if (worldToastTimer) clearTimeout(worldToastTimer);
  for (const animation of entrance) animation.cancel();
});
</script>
<template>
  <div ref="scene" class="vue-lobby" :class="{ 'is-continent-mode': continentMode }">
    <div class="vue-lobby-stats">
      <SceneKda
        :value="self?.kda"
        :self="self"
        :connected="lobby.connected"
        :pickup-time="pickupTime"
      />
    </div>
    <div class="vue-lobby-floor" aria-hidden="true"></div>
    <div v-if="!continentMode" class="library-heading"
      ><div><h1>今晚，玩哪一桌？</h1><p>選個遊戲，開好房間，等朋友入座。</p></div></div
    >
    <GameCarousel
      v-if="!continentMode"
      v-model="selected"
      :room-count="lobby.rooms.length"
      @create="open"
      @join="openJoin()"
    />
    <aside
      v-if="!continentMode"
      class="vue-lobby-scene-dock"
      :class="{ 'is-open': sceneDockOpen }"
      aria-label="大廳場景互動"
    >
      <UiButton
        variant="ghost"
        icon="chat"
        class="vue-lobby-scene-dock-trigger"
        label="大廳互動"
        :aria-expanded="sceneDockOpen"
        @click="sceneDockOpen = !sceneDockOpen"
      />
      <div class="vue-lobby-scene-dock-tray">
        <UiButton
          variant="ghost"
          icon="chat"
          caption="對話"
          label="對話"
          aria-haspopup="dialog"
          :disabled="!lobby.connected"
          @click="backdrop?.openChat()"
        />
        <LobbyBackgroundPicker compact variant="ghost" />
        <SceneNpcControls variant="ghost" />
        <UiButton
          variant="ghost"
          caption="🗺️ RPG 大陸"
          label="切換為 RPG 大陸大廳"
          @click="prefs.setLobbyMode('continent')"
        />
      </div>
    </aside>
    <LobbyBackdrop
      ref="backdrop"
      :continent-mode="continentMode"
      :continent-lamps-on="continentLampsOn"
      :discovered-secrets="discoveredSecrets"
      :active-rooms-by-type="activeRoomsByType"
      :has-nearby-target="!!nearbyTarget"
      @player-position="onContinentPlayerMove"
      @interact="interactNearby"
    />
    <WorldPortalSheet
      :portal="activePortal"
      :rooms="lobby.rooms"
      :rooms-loading="lobby.roomsLoading"
      :entry-pending="lobby.entryPending"
      :entry-status="lobby.entryStatus"
      :signed-in="!!session.user"
      @refresh="lobby.refreshRooms()"
      @create-room="handlePortalCreate"
      @join-room="handlePortalJoin"
      @closed="activePortal = null"
    /><StatusSlot :message="lobby.attackStatus" :error="!!lobby.attackStatus" />
    <UiDialog ref="join" teleport class="vue-lobby-join-dialog" title="正在進行的遊戲"
      ><div class="vue-lobby-join"
        ><section class="vue-lobby-room-browser" data-ping-anchor="room-list" aria-label="目前房間"
          ><header
            ><p>看看現在有哪些房間，再選擇要加入的遊戲。</p
            ><div class="vue-lobby-room-tools"
              ><span>{{ lobby.rooms.length }} 間房間</span
              ><UiButton
                icon="refresh"
                icon-only
                label="重新整理房間列表"
                :pending="lobby.roomsLoading"
                @click="lobby.refreshRooms()" /></div></header
          ><StatusSlot
            :message="lobby.roomsLoading ? '正在更新房間列表…' : lobby.roomsStatus"
            :error="!!lobby.roomsStatus && !lobby.roomsLoading" />
          <StatusSlot
            :message="feedback"
            :error="!!lobby.entryStatus"
            :notice-key="entryNoticeKey"
            :persistent="lobby.entryPending" />
          <div
            class="vue-lobby-room-list"
            :aria-busy="lobby.roomsLoading"
            tabindex="0"
            aria-label="目前房間"
            ><p v-if="!lobby.rooms.length && !lobby.roomsLoading && !lobby.roomsStatus">
              還沒有房間。選一款遊戲開桌吧！ </p
            ><article v-for="room in lobby.rooms" :key="room.code" class="vue-lobby-room"
              ><div
                ><span>{{ roomGameTitle(room) }}</span
                ><h3>{{ room.name }}</h3
                ><p>房號 {{ room.code }} · {{ room.playerCount }}／{{ room.maxPlayers }} 席</p></div
              ><div class="vue-lobby-room-actions"
                ><span>{{
                  room.seated
                    ? '已入座'
                    : room.kicked
                      ? '無法加入'
                      : room.phase === 'waiting'
                        ? '等待玩家'
                        : ['showdown', 'finished'].includes(room.phase)
                          ? '本局結束'
                          : '遊戲進行中'
                }}</span
                ><UiButton
                  :icon="room.seated ? 'replay' : 'add'"
                  :label="
                    (room.seated
                      ? '返回房間 '
                      : room.joinable
                        ? '加入房間 '
                        : room.kicked
                          ? '無法加入 '
                          : room.playerCount >= room.maxPlayers
                            ? '人數已滿 '
                            : '已開始 ') + room.code
                  "
                  :caption="
                    room.seated
                      ? '返回房間'
                      : room.joinable
                        ? '加入房間'
                        : room.kicked
                          ? '無法加入'
                          : room.playerCount >= room.maxPlayers
                            ? '人數已滿'
                            : '已開始'
                  "
                  :disabled="
                    lobby.entryPending || (room.seated ? lobby.roomsLoading : !room.joinable)
                  "
                  @click="
                    room.seated ? lobby.resume(room) : lobby.enter({ code: room.code })
                  " /><UiLink
                  v-if="!room.seated && !room.kicked"
                  :href="'/' + gamePath(room.type) + '/' + room.code + '?watch=1'"
                  label="觀戰"
                  icon="play" /></div></article></div></section
        ><section class="vue-lobby-code"
          ><h2>朋友已經開桌？</h2
          ><form ref="codeForm" @submit.prevent="lobby.enter({ code })"
            ><div class="vue-lobby-code-entry"
              ><UiField
                id="lobbyCode"
                label="輸入 6 碼房間代碼"
                v-model="code"
                maxlength="6"
                autocomplete="off"
                autocapitalize="characters"
                spellcheck="false"
                pattern="[a-fA-F0-9]{6}"
                required
                :disabled="lobby.entryPending"
                aria-describedby="lobbyCodeHelp" /><p id="lobbyCodeHelp"
                >英文字母 A–F 與數字 0–9。</p
              ><UiButton
                icon="add"
                type="submit"
                icon-only
                caption="加入"
                label="加入房間"
                :pending="lobby.entryPending"
                :disabled="!session.user" /><UiButton
                icon="refresh"
                icon-only
                caption="重填"
                label="重新輸入"
                :disabled="lobby.entryPending"
                @click="
                  code = '';
                  lobby.entryStatus = '';
                  focusCode();
                " /></div></form></section></div
    ></UiDialog>
    <UiDialog ref="lounge" teleport class="vue-lobby-lounge-dialog" :title="loungeCard.title"
      ><div class="vue-lobby-lounge"
        ><p>{{ loungeCard.description }}</p
        ><UiButton
          variant="primary"
          icon="add"
          label="開新房間"
          :pending="lobby.entryPending"
          :disabled="!session.user"
          @click="lobby.enter({ type: 'lounge', roomName: '' })" /><StatusSlot
          :message="feedback"
          :error="!!lobby.entryStatus"
          :notice-key="entryNoticeKey"
          :persistent="lobby.entryPending" /><section
          class="vue-lobby-room-browser"
          aria-label="目前的場外房間"
          ><header
            ><h3>場外房間</h3
            ><div class="vue-lobby-room-tools"
              ><span>{{ lounges.length }} 間房間</span
              ><UiButton
                icon="refresh"
                icon-only
                label="重新整理場外房間"
                :pending="lobby.roomsLoading"
                @click="lobby.refreshRooms()" /></div></header
          ><div
            class="vue-lobby-room-list"
            :aria-busy="lobby.roomsLoading"
            tabindex="0"
            aria-label="目前的場外房間"
            ><p v-if="!lounges.length">{{
              lobby.roomsLoading ? '更新中…' : lobby.roomsStatus || '還沒有場外房間。'
            }}</p
            ><article v-for="room in lounges" :key="room.code" class="vue-lobby-room"
              ><div
                ><h3>{{ room.name }}</h3
                ><p>房號 {{ room.code }} · {{ room.playerCount }}／{{ room.maxPlayers }} 人</p></div
              ><div class="vue-lobby-room-actions"
                ><span>{{ room.seated ? '已入座' : room.kicked ? '無法加入' : '開放中' }}</span
                ><UiButton
                  :icon="room.seated ? 'replay' : 'add'"
                  :label="
                    (room.seated
                      ? '返回房間 '
                      : room.joinable
                        ? '加入房間 '
                        : room.kicked
                          ? '無法加入 '
                          : '人數已滿 ') + room.code
                  "
                  :caption="
                    room.seated
                      ? '返回房間'
                      : room.joinable
                        ? '加入房間'
                        : room.kicked
                          ? '無法加入'
                          : '人數已滿'
                  "
                  :disabled="!room.joinable || lobby.entryPending"
                  @click="lobby.enter({ code: room.code })" /><UiLink
                  v-if="!room.seated && !room.kicked"
                  :href="'/' + gamePath(room.type) + '/' + room.code + '?watch=1'"
                  label="觀戰"
                  icon="play" /></div></article></div></section></div
    ></UiDialog>
    <UiDialog
      ref="create"
      teleport
      :compact="drawingCreate || pairCreate"
      :class="{
        'vue-lobby-create-d06': drawingCreate || pairCreate,
        'vue-lobby-create-room': roomCreate,
        'vue-lobby-create-pair': pairCreate,
      }"
      :title="'開一桌' + chosen.title"
      :dismissible="!lobby.entryPending"
      @closing="opened = false"
      @closed="opened = false"
      ><p v-if="!drawingCreate && !pairCreate">使用帳號暱稱入座，遊戲條件可在房間內調整。</p
      ><form class="vue-lobby-create" @submit.prevent="submit"
        ><UiField
          label="挑選遊戲"
          control="select"
          v-model="selected"
          :disabled="lobby.entryPending"
          ><option
            v-for="card in gameCards.filter((card) => !['market', 'lounge'].includes(card.id))"
            :key="card.id"
            :value="card.id"
            >{{ card.title }}</option
          ></UiField
        ><UiField
          label="房間名稱"
          v-model="roomName"
          maxlength="24"
          placeholder="好友局"
          :disabled="lobby.entryPending" />
        <div class="vue-lobby-create-options"
          ><p>{{
            drawingCreate
              ? '先邀朋友進同一間畫室，再由房主挑選玩法及調整設定。'
              : '進入房間後，由房主調整本桌設定。'
          }}</p></div
        ><StatusSlot
          :message="feedback"
          :error="!!lobby.entryStatus"
          :notice-key="entryNoticeKey"
          :persistent="lobby.entryPending" /><UiButton
          :variant="drawingCreate || roomCreate || pairCreate ? 'primary' : 'secondary'"
          :icon="pairCreate ? undefined : drawingCreate ? 'next' : 'add'"
          type="submit"
          :label="'建立' + chosen.title + '房間'"
          :caption="drawingCreate || pairCreate ? '建立並進入房間' : undefined"
          :pending="lobby.entryPending"
          :disabled="!session.user" /></form
    ></UiDialog>
    <RoomPings />
  </div>
  <Teleport to="body">
    <div
      v-if="continentMode"
      class="world-hud-layer"
      :style="{ '--world-hud-top': hudTopPx + 'px' }"
      aria-label="RPG 大陸導覽介面"
    >
      <div class="world-hud-top-left">
        <div class="world-rpg-win world-region-banner">
          <span class="world-region-title">📍 {{ currentBiome?.label || '豐緣群島海' }}</span>
          <span class="world-region-meta">
            {{ currentThemeLabel }} · 👥 {{ lobby.snapshot?.visitors.length || 0 }} 人冒險中
          </span>
        </div>
        <div class="world-hud-actions">
          <UiButton
            icon="users"
            :caption="lobby.rooms.length + ' 間房間'"
            label="查看目前進行中的房間"
            @click="openJoin()"
          />
          <UiButton
            icon="chat"
            caption="對話"
            label="對話"
            :disabled="!lobby.connected"
            @click="backdrop?.openChat()"
          />
          <UiButton
            caption="📋 經典列表"
            label="切換回經典卡牌列表"
            @click="prefs.setLobbyMode('classic')"
          />
        </div>
        <div v-if="worldToast" class="world-rpg-win world-hud-toast" role="status">
          {{ worldToast }}
        </div>
      </div>

      <div class="world-hud-minimap-dock">
        <div class="world-minimap-bar">
          <span class="world-egg-pill">
            ✨ 彩蛋 {{ discoveredSecrets.size }}/{{ continentSpec.secrets.length }}
          </span>
        </div>
        <WorldMinimap
          v-if="backdrop"
          :visitors="lobby.snapshot?.visitors || []"
          :self-id="lobby.snapshot?.selfId"
          :render-minimap="(ctx, w, h, st) => backdrop!.renderMinimapFrame(ctx, w, h, st)"
          :discovered-secrets="discoveredSecrets"
          :active-rooms-by-type="activeRoomsByType"
          @navigate="(pos) => backdrop?.walkToPercent(pos.x, pos.y)"
        />
        <UiField
          v-model="flyTarget"
          class="world-fly-field"
          label="飛空傳送"
          label-hidden
          control="select"
        >
          <option value="">🕊️ 飛空傳送 ({{ continentSpec.portals.length }}館)…</option>
          <optgroup label="🎮 全部遊戲與設施">
            <option v-for="p in continentSpec.portals" :key="p.id" :value="p.id">
              {{ p.icon || '🏰' }} {{ p.label }}
            </option>
          </optgroup>
          <optgroup label="⚙️ 互動地圖裝置">
            <option v-for="d in continentSpec.devices" :key="d.id" :value="d.id">
              {{ d.icon || '⚙️' }} {{ d.label }}
            </option>
          </optgroup>
          <optgroup label="✨ 綠寶石彩蛋秘境">
            <option v-for="sec in continentSpec.secrets" :key="sec.id" :value="sec.id">
              ✦ {{ sec.label }}
            </option>
          </optgroup>
        </UiField>
      </div>

      <div
        v-if="nearbyTarget && !activeSecret && !activePortal && nearbyPromptStyle"
        class="world-landmark-prompt"
        :style="nearbyPromptStyle"
      >
        <UiButton
          variant="primary"
          :caption="
            'E ' +
            (nearbyTarget.kind === 'secret'
              ? '調查'
              : nearbyTarget.kind === 'device'
                ? '啟動'
                : '進入')
          "
          :label="
            '按 E ' +
            (nearbyTarget.kind === 'secret'
              ? '調查彩蛋 '
              : nearbyTarget.kind === 'device'
                ? '啟動裝置 '
                : '進入 ') +
            nearbyTarget.item.label
          "
          @click="interactNearby"
        />
        <span class="world-landmark-pointer" aria-hidden="true">▼</span>
      </div>

      <div
        v-if="activeSecret"
        class="world-rpg-win world-secret-dialog"
        role="dialog"
        aria-label="彩蛋秘境故事"
      >
        <div>
          <div class="world-secret-head">
            <span>✦ {{ activeSecret.label }}</span>
            <span class="world-secret-homage">{{ activeSecret.homage }}</span>
          </div>
          <p class="world-secret-lore">{{ activeSecret.lore }}</p>
        </div>
        <UiButton caption="關閉 ▼" label="關閉彩蛋對話" @click="activeSecret = null" />
      </div>
    </div>
    <aside class="lobby-scene-stats" aria-label="場景戰鬥資訊">
      <SceneKda
        :value="self?.kda"
        :self="self"
        :connected="lobby.connected"
        :pickup-time="pickupTime"
      />
    </aside>
    <aside class="lobby-scene-npc" :class="{ 'is-open': !npcMinimized }" aria-label="場景夥伴管理">
      <UiPanel density="hud" tone="translucent">
        <div class="lobby-scene-npc-tools">
          <div class="lobby-scene-npc-tray"
            ><SceneNpcControls background-frame variant="ghost"
          /></div>
          <UiButton
            variant="ghost"
            :icon="npcMinimized ? 'users' : 'minimize'"
            icon-only
            :label="npcMinimized ? '展開個人化與陪練' : '最小化個人化與陪練'"
            :aria-expanded="!npcMinimized"
            @click="npcMinimized = !npcMinimized"
          />
        </div>
      </UiPanel>
    </aside>
  </Teleport>
</template>
