<script setup lang="ts">
import AudioSettings from '../engines/audio-settings.js';
import RoomMediaPlayer from '../engines/media-player.js';
import BarrageFrames from '../engines/barrage-frames.js';

import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { useMediaStore } from '../stores/media';
import { usePreferencesStore } from '../stores/preferences';
import { useSessionStore } from '../stores/session';
import { createMediaHistory, recentVideoUrl } from '../services/media-history';
import { mediaConsent } from '../services/media-consent';
import type { RecentVideo } from '../services/media-history';
import { useMediaWindow } from '../composables/media-window';
import { useDocumentPip } from '../composables/document-pip';
import { formatMediaTime, mediaCurrentKey, mediaPlaybackKey } from '../contracts/media';
import type { MediaOrderIntent, MediaPlayer, MediaPlayerView } from '../contracts/media';
import UiButton from './UiButton.vue';
import UiDialog from './UiDialog.vue';
import StatusSlot from './StatusSlot.vue';
import FramePicker from './FramePicker.vue';
import { mediaFrameBackground, mediaFrameText } from '../services/media-frame';
import OverflowText from './OverflowText.vue';
import UiTabs from './UiTabs.vue';
import UiIcon from './UiIcon.vue';
import '../styles/room-media.scss';
import '../styles/media-pip.scss';
// `stage` (#277) mounts the video screen into a page element instead of the
// window; the window then keeps only requests and playback controls.
const props = withDefaults(defineProps<{ connected?: boolean; stage?: string }>(), {
  connected: true,
  stage: '',
});
const media = useMediaStore(),
  prefs = usePreferencesStore(),
  id = useId();
const opener = ref<HTMLElement | null>(null),
  surface = ref<HTMLElement | null>(null),
  dialog = ref<HTMLDialogElement | null>(null),
  audioHost = ref<HTMLElement | null>(null),
  videoHost = ref<HTMLElement | null>(null),
  frameArt = ref<HTMLElement | null>(null),
  queueArea = ref<HTMLElement | null>(null);
const consent = ref<InstanceType<typeof UiDialog> | null>(null),
  picker = ref<InstanceType<typeof FramePicker> | null>(null);
const opened = ref(false),
  mode = ref<'full' | 'compact' | 'bar'>('full'),
  playbackStatus = ref(''),
  track = ref(''),
  url = ref(''),
  sharedClock = ref(0),
  publishing = ref(false),
  targetId = ref('');
const activeTab = ref('player');
const session = useSessionStore(),
  history = createMediaHistory({
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  }),
  recentVideos = ref<RecentVideo[]>([]),
  recentOpen = ref(false),
  recentArea = ref<HTMLElement | null>(null),
  urlInput = ref<HTMLInputElement | null>(null);
function chooseRecent(entry: RecentVideo) {
  url.value = recentVideoUrl(entry.videoId);
  urlInput.value?.focus();
  recentOpen.value = false;
}
function recentKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && recentOpen.value) {
    event.preventDefault();
    event.stopPropagation();
    urlInput.value?.focus();
    recentOpen.value = false;
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    recentOpen.value = true;
    void nextTick(() => {
      const buttons = [
        ...(recentArea.value?.querySelectorAll<HTMLButtonElement>('.vue-media-recent button') ||
          []),
      ];
      if (!buttons.length) return;
      // The surface may live in the PiP document, whose focus is separate.
      const owner = recentArea.value?.ownerDocument || document,
        index = buttons.indexOf(owner.activeElement as HTMLButtonElement);
      const down = event.key === 'ArrowDown';
      const target =
        index < 0
          ? down
            ? 0
            : buttons.length - 1
          : (index + (down ? 1 : -1) + buttons.length) % buttons.length;
      buttons[target]?.focus();
    });
  }
}
function recentBlur(event: FocusEvent) {
  if (!recentArea.value?.contains(event.relatedTarget as Node | null)) recentOpen.value = false;
}
const view = ref<MediaPlayerView>({
  videoWanted: false,
  ready: false,
  nativeVideo: false,
  videoFallback: false,
  loading: false,
  publishReason: '目前沒有可同步的媒體。',
});
watch(
  () => [
    session.user?.id,
    media.snapshot?.roomInstanceId,
    media.snapshot?.playbackSessionId,
    media.snapshot?.current?.id,
    media.snapshot?.current?.title,
    media.snapshot?.playback?.state,
    media.receipt,
    view.value.videoTitle,
  ],
  (value, previous) => {
    recentVideos.value = history.selectAccount(session.user?.id || '');
    if (previous && value[0] !== previous[0]) {
      recentOpen.value = false;
      return;
    }
    const current = media.snapshot?.current;
    if (
      media.enabled &&
      media.snapshot?.playback?.state === 'playing' &&
      current?.type === 'video' &&
      current.videoId
    )
      recentVideos.value = history.record(
        `${media.snapshot.roomInstanceId}:${media.snapshot.playbackSessionId}:${current.id}`,
        {
          videoId: current.videoId,
          title:
            view.value.videoTitleId === current.videoId && view.value.videoTitle
              ? view.value.videoTitle
              : current.title,
        },
      );
  },
  { immediate: true },
);
const geometry = useMediaWindow(dialog, opened, mode),
  frameSurface = ref<Record<string, string>>({});
const pip = useDocumentPip(
  surface,
  () => {
    geometry.cancel();
    cancelQueue();
    mode.value = 'full';
    activeTab.value = 'player';
    player?.relocate?.();
    updatePresentation();
    syncFrame();
  },
  () => {
    mode.value = 'full';
    player?.relocate?.();
    if (!disposed) {
      void show(false);
      void maybeJoinVideo();
    }
  },
  escape,
);
const style = computed(() => ({
  ...(pip.active.value ? {} : geometry.style.value),
  ...frameSurface.value,
}));
const item = computed(() => media.snapshot?.current),
  videoActive = computed(
    () => !!item.value && item.value.type === 'video' && view.value.videoWanted,
  );
const playing = computed(() => media.snapshot?.playback.state === 'playing');
const tabs = computed(() => [
  { id: 'player', label: '播放中' },
  { id: 'request', label: '點播' },
]);
const syncLabel = computed(() =>
  !props.connected || !media.connected
    ? '連線恢復中'
    : media.loading || publishing.value
      ? '同步中…'
      : view.value.nativeVideo
        ? '原生播放（本機）'
        : !item.value
          ? '尚未播放'
          : playing.value
            ? '全桌播放中'
            : '全桌暫停',
);
const feedback = computed(() =>
  media.loading
    ? '正在同步媒體…'
    : activeTab.value === 'request' && media.libraryLoading
      ? '正在讀取曲庫…'
      : activeTab.value === 'request' && media.libraryError
        ? media.libraryError
        : media.failed
          ? media.message
          : '',
);
const musicEnabled = computed(() => prefs.audio?.music.enabled === true),
  volume = computed(() => Math.round((prefs.audio?.music.volume || 0) * 100));
const consentKey = computed(() =>
  media.snapshot ? `${media.snapshot.roomInstanceId}:${media.snapshot.myPlayerId}` : '',
);
const consentStore = mediaConsent(),
  videoConsent = ref(consentStore.get());
let player: MediaPlayer | null = null,
  mounted = false,
  disposed = false,
  wantsVideo = false,
  prompt = '',
  lastConsent = '',
  lastItem = '',
  timer: ReturnType<typeof setInterval> | null = null,
  observer: MutationObserver | null = null,
  modeObserver: MutationObserver | null = null;
// Persist media window open state per room code across in-room game switches so
// switching games keeps playing media open instead of closing it on navigation.
const mediaPersistPrefix = 'bga.media.open.v1:';
const roomCode = computed(() => media.context.split(':')[1] || '');
function persistKey(code = roomCode.value) {
  return code ? mediaPersistPrefix + code : '';
}
function saveMediaSession(isOpen: boolean) {
  const key = persistKey();
  if (!key) return;
  try {
    if (!isOpen) sessionStorage.removeItem(key);
    else
      sessionStorage.setItem(
        key,
        JSON.stringify({
          opened: true,
          mode: mode.value,
          wantsVideo,
          at: Date.now(),
        }),
      );
  } catch {
    /* Private browsing must not break media playback. */
  }
}
function readMediaSession(): { mode: 'full' | 'compact' | 'bar'; wantsVideo: boolean } | null {
  const key = persistKey();
  if (!key) return null;
  try {
    const raw = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (!raw?.opened || Date.now() - Number(raw.at || 0) > 2 * 60 * 60 * 1000) return null;
    const savedMode = ['full', 'compact', 'bar'].includes(raw.mode) ? raw.mode : 'compact';
    return { mode: savedMode, wantsVideo: raw.wantsVideo === true };
  } catch {
    return null;
  }
}

// Only consecutive, connected snapshots can start a new automatic opening,
// EXCEPT when restoring a media window that was already open before a game switch.
let previousMedia: { revision: number; empty: boolean } | null = null,
  pendingOpen = '',
  restoredForCode = '';
function observePlayback() {
  const state = media.snapshot;
  if (!state) return;
  const empty = !state.current && !state.queue?.length;
  const isInitial = previousMedia === null;
  if (previousMedia?.revision === state.revision) return;
  const first = previousMedia?.empty && state.current && state.playback.state === 'playing';
  previousMedia = { revision: state.revision, empty };
  if (pendingOpen !== mediaCurrentKey(state)) pendingOpen = '';
  if (
    isInitial &&
    !opened.value &&
    !props.stage &&
    state.current &&
    roomCode.value &&
    restoredForCode !== roomCode.value
  ) {
    const saved = readMediaSession();
    if (saved) {
      restoredForCode = roomCode.value;
      mode.value = saved.mode;
      wantsVideo = saved.wantsVideo;
      void show(false).then(() => {
        if (opened.value && !disposed && props.connected && media.connected) player?.align();
      });
      return;
    }
  }
  if (first && !opened.value && !props.stage) pendingOpen = mediaCurrentKey(state);
  void maybeAutoOpen();
}
async function maybeAutoOpen() {
  if (
    !pendingOpen ||
    disposed ||
    !mounted ||
    !props.connected ||
    !media.connected ||
    document.hidden ||
    document.querySelector('dialog:modal, [role="dialog"][aria-modal="true"]') ||
    document.body.classList.contains('scene-ui-hidden') ||
    document.body.classList.contains('vue-game-focus') ||
    document.body.classList.contains('vue-draw-focus')
  )
    return;
  if (pendingOpen !== mediaCurrentKey(media.snapshot) || !playing.value) {
    pendingOpen = '';
    return;
  }
  pendingOpen = '';
  if (opened.value) return;
  const focused = document.activeElement as HTMLElement | null;
  mode.value = 'compact';
  activeTab.value = 'player';
  wantsVideo = videoConsent.value === true;
  await show(false);
  // show() is non-modal but native dialog focus must not interrupt typing/drawing.
  if (
    focused?.isConnected &&
    !document.querySelector('dialog:modal, [role="dialog"][aria-modal="true"]')
  ) {
    const bodyFocus = focused === document.body && !focused.hasAttribute('tabindex');
    if (bodyFocus) focused.setAttribute('tabindex', '-1');
    focused.focus({ preventScroll: true });
    if (bodyFocus) focused.removeAttribute('tabindex');
  }
  if (opened.value && !disposed && props.connected && media.connected) player?.align();
}
let queuePointer: {
  id: number;
  node: HTMLElement;
  intent: MediaOrderIntent;
  x: number;
  y: number;
  target: string;
  moved: boolean;
} | null = null;
function cancelQueue() {
  const active = queuePointer;
  queuePointer = null;
  targetId.value = '';
  if (active)
    try {
      active.node.releasePointerCapture(active.id);
    } catch {
      /* Capture may already be lost. */
    }
}
function closed() {
  if (dialog.value?.open || !opened.value) return;
  opened.value = false;
  if (!disposed) saveMediaSession(false);
  pendingOpen = '';
  recentOpen.value = false;
  geometry.cancel();
  cancelQueue();
  media.cancelSnapshot();
  updatePresentation();
  if (timer) clearInterval(timer);
  timer = null;
  opener.value?.querySelector<HTMLButtonElement>('button')?.focus();
}
function close() {
  if (pip.active.value) {
    pip.close();
    return;
  }
  if (dialog.value?.open) dialog.value.close();
  closed();
}
async function show(load = true) {
  if (!media.enabled || disposed) return;
  const fresh = !opened.value;
  opened.value = true;
  saveMediaSession(true);
  geometry.layout();
  await nextTick();
  if (disposed || !opened.value) return;
  if (!dialog.value?.open) dialog.value?.show();
  updatePresentation();
  syncFrame();
  if (!timer)
    timer = setInterval(() => {
      sharedClock.value = media.position();
    }, 500);
  sharedClock.value = media.position();
  void maybeJoinVideo();
  if (fresh && load) void media.library();
}
async function open() {
  if (pip.active.value) {
    pip.native.value?.focus();
    return;
  }
  mode.value = 'full';
  wantsVideo = videoConsent.value === true;
  await show();
  const context = media.context;
  await media.load(true);
  if (context !== media.context || !opened.value) return;
  syncPlayback();
  dialog.value?.focus({ preventScroll: true });
}
async function minimize(value: 'compact' | 'bar' | 'full') {
  geometry.cancel();
  cancelQueue();
  mode.value = value;
  if (value === 'compact') activeTab.value = 'player';
  await show(false);
  saveMediaSession(true);
  updatePresentation();
}
function updatePresentation() {
  if (props.stage) player?.setWindow(true, false, true);
  else player?.setWindow(opened.value, mode.value === 'bar' || activeTab.value !== 'player', true);
}
function setTab(value: string) {
  if (!['player', 'request'].includes(value)) return;
  cancelQueue();
  activeTab.value = value;
  updatePresentation();
}
async function maybeJoinVideo() {
  const key = mediaCurrentKey(media.snapshot);
  await nextTick();
  if (
    !disposed &&
    mounted &&
    props.connected &&
    media.connected &&
    (opened.value || !!props.stage) &&
    (!document.hidden || pip.active.value) &&
    key === mediaCurrentKey(media.snapshot) &&
    media.snapshot?.current?.type === 'video' &&
    wantsVideo &&
    videoConsent.value === true &&
    !view.value.videoWanted
  )
    player?.joinVideo();
}
function syncPlayback() {
  const state = media.snapshot;
  if (!mounted || !state || !player || !props.connected || !media.connected) return;
  observePlayback();
  if (lastConsent !== consentKey.value) {
    lastConsent = consentKey.value;
    wantsVideo = videoConsent.value === true;
  }
  const key = mediaCurrentKey(state),
    changed = key !== lastItem;
  lastItem = key;
  updatePresentation();
  player.setMarker(media.marker);
  player.update(state, media.marker, media.serverNow());
  sharedClock.value = media.position();
  if (changed) void maybeJoinVideo();
  void maybeConsent();
}
async function maybeConsent() {
  if (
    !mounted ||
    !props.connected ||
    !media.connected ||
    !consentKey.value ||
    media.snapshot?.current?.type !== 'video' ||
    (!opened.value && !props.stage) ||
    videoConsent.value !== undefined ||
    document.hidden ||
    prompt ||
    document.querySelector('dialog:modal')
  )
    return;
  prompt = consentKey.value;
  await consent.value?.open(opener.value || undefined);
}
async function chooseVideo(accept: boolean) {
  const key = prompt || consentKey.value;
  if (!key || key !== consentKey.value) return;
  consentStore.set(accept);
  videoConsent.value = accept;
  prompt = '';
  consent.value?.close();
  wantsVideo = accept;
  if (accept && item.value?.type === 'video') {
    if (props.stage) await maybeJoinVideo();
    else await show();
  } else if (!accept) player?.exitVideo('');
}
function consentClosed() {
  if (prompt && prompt === consentKey.value) void chooseVideo(false);
  prompt = '';
}
function exitVideo() {
  wantsVideo = false;
  player?.exitVideo();
}
function sound() {
  AudioSettings?.set('music', { enabled: !musicEnabled.value }, { gesture: true });
}
function setVolume(event: Event) {
  AudioSettings?.set(
    'music',
    { volume: Number((event.target as HTMLInputElement).value) / 100 },
    { gesture: true },
  );
}
async function enqueueMusic() {
  if (track.value) await media.command('enqueue', { type: 'music', trackId: track.value });
}
async function enqueueVideo() {
  const value = url.value.trim(),
    context = media.context;
  if (
    value &&
    (await media.command('enqueue', { type: 'video', url: value })) &&
    context === media.context &&
    value === url.value.trim()
  )
    url.value = '';
}
async function publish() {
  if (!player || !media.canControl || media.busy || publishing.value || !opened.value) return;
  const context = media.context,
    revision = media.snapshot?.revision,
    playback = mediaPlaybackKey(media.snapshot);
  publishing.value = true;
  try {
    const positionSec = await player.readPosition();
    if (
      positionSec !== null &&
      context === media.context &&
      revision === media.snapshot?.revision &&
      playback === mediaPlaybackKey(media.snapshot) &&
      media.canControl &&
      opened.value &&
      !(dialog.value?.ownerDocument || document).hidden
    )
      await media.command('seek', { positionSec });
  } finally {
    publishing.value = false;
  }
}
function queueStart(event: PointerEvent, itemId: string) {
  if (
    event.button !== 0 ||
    event.isPrimary === false ||
    queuePointer ||
    !opened.value ||
    mode.value !== 'full'
  )
    return;
  const intent = media.orderIntent(itemId);
  if (!intent || media.busy) return;
  event.preventDefault();
  const node = event.currentTarget as HTMLElement;
  queuePointer = {
    id: event.pointerId,
    node,
    intent,
    x: event.clientX,
    y: event.clientY,
    target: itemId,
    moved: false,
  };
  node.setPointerCapture(event.pointerId);
}
function queueMove(event: PointerEvent) {
  const active = queuePointer;
  if (!active || active.id !== event.pointerId) return;
  if (!media.validOrder(active.intent)) {
    cancelQueue();
    return;
  }
  if (!active.moved && Math.hypot(event.clientX - active.x, event.clientY - active.y) < 6) return;
  active.moved = true;
  const scroller = queueArea.value,
    box = scroller?.getBoundingClientRect();
  if (scroller && box) {
    if (event.clientY < box.top + 40) scroller.scrollTop -= 24;
    else if (event.clientY > box.bottom - 40) scroller.scrollTop += 24;
  }
  const row = document
    .elementFromPoint(event.clientX, event.clientY)
    ?.closest<HTMLElement>('[data-media-item]');
  if (row && queueArea.value?.contains(row))
    active.target = targetId.value = row.dataset.mediaItem || '';
}
async function queueEnd(event: PointerEvent) {
  const active = queuePointer;
  if (!active || event.pointerId !== active.id) return;
  cancelQueue();
  if (active.moved) await media.reorder(active.intent, active.target);
}
function queueCancel(event: PointerEvent) {
  if (queuePointer?.id === event.pointerId) cancelQueue();
}
async function queueKey(event: KeyboardEvent, itemId: string) {
  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  const intent = media.orderIntent(itemId);
  if (!intent) return;
  const index = intent.orderIds.indexOf(itemId),
    target = intent.orderIds[index + (event.key === 'ArrowUp' ? -1 : 1)];
  if (target) await media.reorder(intent, target);
  if (
    intent.scope === media.orderIntent(itemId)?.scope &&
    intent.roomInstanceId === media.snapshot?.roomInstanceId &&
    opened.value
  ) {
    await nextTick();
    queueArea.value
      ?.querySelector<HTMLElement>(`[data-media-item="${CSS.escape(itemId)}"] button`)
      ?.focus();
  }
}
function syncFrame() {
  const host = frameArt.value;
  if (!mounted || !host) return;
  host.replaceChildren();
  const selected = prefs.media;
  frameSurface.value = {};
  if (selected === 'default') return;
  BarrageFrames?.decorate(host, { kind: 'builtin', version: 1, id: selected }, '', '');
  host.querySelector('.barrage-frame-content')?.remove();
  void nextTick().then(() => {
    if (disposed || !opened.value || prefs.media !== selected) return;
    const computedStyle = (host.ownerDocument?.defaultView || window).getComputedStyle.bind(
      host.ownerDocument?.defaultView || window,
    );
    const view = computedStyle(host),
      opaque = (value: string) => {
        if (!value || value === 'transparent') return '';
        const rgb = value.match(/^rgba?\(([^)]+)\)$/);
        if (!rgb) return value;
        const channels = rgb[1]
          .split(/[,\s/]+/)
          .filter(Boolean)
          .map(Number);
        return channels.length > 3 && channels[3] === 0
          ? ''
          : `rgb(${channels.slice(0, 3).join(', ')})`;
      };
    const ink = view.getPropertyValue('--barrage-frame-text').trim() || view.color;
    let background = opaque(view.getPropertyValue('--barrage-frame-background').trim()),
      line = view.getPropertyValue('--barrage-frame-line').trim(),
      image = 'none',
      area = 0;
    if (host.classList.contains('barrage-frame-ornate'))
      for (const node of host.querySelectorAll<HTMLElement>('.barrage-frame-art div')) {
        const style = computedStyle(node),
          box = node.getBoundingClientRect(),
          size = box.width * box.height,
          fill = opaque(style.backgroundColor);
        if (
          size <= area ||
          parseFloat(style.borderTopWidth) <= 0 ||
          (!fill && style.backgroundImage === 'none')
        )
          continue;
        area = size;
        background = fill;
        image = style.backgroundImage;
        line = opaque(style.borderTopColor) || line;
      }
    background ||= mediaFrameBackground(ink);
    frameSurface.value = {
      '--vue-media-background': background,
      '--vue-media-text': mediaFrameText(background, image),
      '--vue-media-line': line || ink,
      '--vue-media-image': image,
    };
  });
}
function visibility() {
  if (document.hidden) {
    geometry.cancel();
    cancelQueue();
  } else {
    void maybeAutoOpen();
    void maybeJoinVideo();
    void maybeConsent();
  }
}
function escape(event: KeyboardEvent) {
  // With PiP open, Escape in the game page (e.g. leaving focus mode) is not ours.
  const owner = dialog.value?.ownerDocument || document,
    target = event.target as Node | null,
    origin = target ? target.ownerDocument || target : owner;
  if (
    event.key !== 'Escape' ||
    !opened.value ||
    origin !== owner ||
    owner.querySelector('dialog:modal')
  )
    return;
  event.preventDefault();
  close();
}
watch(() => media.receipt, syncPlayback, { flush: 'sync' });
// Automatic and PiP openings skip the library fetch; fill it on first request view.
watch(activeTab, (tab) => {
  if (tab === 'request' && !media.tracks.length && !media.libraryLoading) void media.library();
});
watch(
  () => media.marker,
  (value) => player?.setMarker(value),
);
watch(
  () => media.context,
  () => {
    pip.close();
    previousMedia = null;
    pendingOpen = '';
    prompt = '';
    consent.value?.close();
    close();
    player?.disconnect();
    lastConsent = lastItem = '';
    wantsVideo = false;
    activeTab.value = 'player';
    playbackStatus.value = track.value = url.value = '';
    void nextTick(() => {
      if (media.enabled && !disposed) void media.load();
    });
  },
);
watch(
  () => [media.snapshot?.revision, media.canManageQueue, media.busy],
  () => {
    if (queuePointer && !media.validOrder(queuePointer.intent)) cancelQueue();
  },
);
watch(() => prefs.media, syncFrame);
watch(
  () => [props.connected, media.connected],
  () => {
    if (!props.connected || !media.connected) {
      pip.close();
      previousMedia = null;
      pendingOpen = '';
      close();
      player?.disconnect();
      lastItem = '';
    } else syncPlayback();
  },
);
onMounted(() => {
  mounted = true;
  if (audioHost.value && videoHost.value && RoomMediaPlayer)
    player = RoomMediaPlayer.create({
      audioHost: audioHost.value,
      videoHost: videoHost.value,
      onStatus: (value) => {
        playbackStatus.value = value;
      },
      onChange: (value) => {
        view.value = value;
      },
      onReport: media.report,
    });
  else playbackStatus.value = '播放器尚未載入，請重新整理後再試。';
  syncPlayback();
  document.addEventListener('visibilitychange', visibility);
  document.addEventListener('keydown', escape);
  // Another modal (invite, confirm, help) only covers the player. Closing the
  // player here destroyed a playing YouTube video (issue #165).
  observer = new MutationObserver(() => {
    void maybeAutoOpen();
    void maybeConsent();
  });
  observer.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['open', 'aria-modal'],
  });
  modeObserver = new MutationObserver(() => void maybeAutoOpen());
  modeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
});
onBeforeUnmount(() => {
  disposed = true;
  mounted = false;
  pip.dispose();
  observer?.disconnect();
  modeObserver?.disconnect();
  geometry.cancel();
  cancelQueue();
  if (timer) clearInterval(timer);
  player?.dispose();
  document.removeEventListener('visibilitychange', visibility);
  document.removeEventListener('keydown', escape);
  dialog.value?.close();
});
</script>

<template>
  <span ref="opener" tabindex="-1"
    ><UiButton
      v-if="media.enabled"
      icon="video"
      variant="secondary"
      class="vue-social-tool-trigger"
      caption="媒體"
      label="開啟媒體播放器"
      aria-haspopup="dialog"
      :aria-expanded="opened"
      :aria-controls="id"
      @click="open"
  /></span>
  <Teleport to="body"
    ><div
      ref="surface"
      class="vue-room-media-scope vue-page vue-stitch-scope"
      :class="{ 'vue-media-pip': pip.active.value }"
      data-ui-owner="vue"
    >
      <dialog
        :id="id"
        ref="dialog"
        tabindex="-1"
        class="vue-room-media"
        :class="['vue-room-media-' + mode, { 'vue-room-media-themed': prefs.media !== 'default' }]"
        :style="style"
        :aria-labelledby="id + '-title'"
        @close="closed"
      >
        <div ref="frameArt" class="vue-media-frame-art barrage-frame-preview" aria-hidden="true" />
        <header
          class="vue-media-header"
          tabindex="0"
          :aria-describedby="id + '-move'"
          aria-label="移動媒體視窗"
          @pointerdown="!pip.active.value && geometry.start($event)"
          @pointermove="geometry.move"
          @pointerup="geometry.end"
          @pointercancel="geometry.cancelled"
          @lostpointercapture="geometry.cancelled"
          @keydown="!pip.active.value && geometry.keyboard($event)"
        >
          <h2 :id="id + '-title'" class="vue-media-window-title"
            ><UiIcon class="ui-icon" :name="item?.type === 'video' ? 'video' : 'sound'" />{{
              pip.active.value ? '子母畫面' : '點播視窗'
            }}</h2
          >
          <div class="vue-media-window-tools">
            <UiButton
              variant="ghost"
              v-if="pip.available && !stage"
              v-show="mode !== 'bar'"
              :icon="pip.active.value ? 'contract' : 'pictureInPicture'"
              icon-only
              :label="pip.active.value ? '返回頁內播放器' : '子母畫面：開啟獨立小視窗'"
              :pending="pip.busy.value"
              :disabled="!item || pip.busy.value || !media.connected"
              @click="pip.active.value ? pip.close() : pip.open()"
            />
            <UiButton
              variant="ghost"
              v-show="mode !== 'bar'"
              icon="frame"
              icon-only
              label="選擇自己的播放器外觀"
              @click="picker?.open($event.currentTarget as HTMLElement)"
            />
            <UiButton
              variant="ghost"
              v-show="mode !== 'bar' && !pip.active.value"
              icon="minimize"
              icon-only
              label="最小化為橫條，繼續播放聲音"
              @click="minimize('bar')"
            />
            <UiButton
              variant="ghost"
              v-show="mode !== 'compact' && mode !== 'bar' && !pip.active.value"
              icon="video"
              icon-only
              label="縮小視窗，保留播放器畫面"
              @click="minimize('compact')"
            />
            <UiButton
              variant="ghost"
              v-show="mode !== 'full' && !pip.active.value"
              icon="expand"
              icon-only
              label="展開媒體視窗"
              @click="minimize('full')"
            />
            <UiButton
              variant="ghost"
              data-media-close
              icon="close"
              icon-only
              :label="
                pip.active.value ? '關閉子母畫面，回到頁內繼續播放' : '關閉媒體視窗，繼續播放'
              "
              @click="close"
            />
          </div>
        </header>
        <span :id="id + '-move'" class="ui-sr-only">拖曳頂端移動，方向鍵微調，Home 重設位置。</span>
        <div class="vue-media-content" :class="{ 'has-video': item?.type === 'video' }">
          <UiTabs
            class="vue-media-tabs"
            :items="tabs"
            :model-value="activeTab"
            label="媒體播放與點播"
            :id-prefix="id + '-tab'"
            :panel-prefix="id + '-panel'"
            @update:model-value="setTab"
          />
          <div class="vue-media-panels">
            <section
              v-show="activeTab === 'player'"
              :id="id + '-panel-player'"
              class="vue-media-primary"
              role="tabpanel"
              :aria-labelledby="id + '-tab-player'"
            >
              <Teleport :to="stage || 'body'" :disabled="!stage" defer>
                <div
                  v-show="item?.type === 'video'"
                  class="vue-media-screen"
                  :class="{ 'vue-media-stage-screen': stage }"
                >
                  <div v-show="videoActive" ref="videoHost" class="vue-media-video" />
                  <div v-if="item?.type === 'video' && !videoActive" class="vue-media-consent"
                    ><UiIcon class="ui-icon" name="video" /><p>接受後載入影片。</p
                    ><UiButton
                      variant="primary"
                      icon="play"
                      :label="videoConsent ? '重新加入觀看' : '接受並觀看影片'"
                      @click="chooseVideo(true)"
                  /></div>
                </div>
              </Teleport>
              <div class="vue-media-current" :class="{ 'is-music': item?.type === 'music' }"
                ><span v-if="item?.type !== 'video'" class="vue-media-track-icon" aria-hidden="true"
                  ><UiIcon class="ui-icon" name="sound" /></span
                ><div
                  ><h3><OverflowText :text="item?.title || '尚未播放'" /></h3
                  ><p>{{
                    item
                      ? (item.type === 'video' ? 'YouTube 影片' : '歌曲') +
                        ' · ' +
                        item.requestedByName +
                        ' 點播'
                      : '從共用曲庫或 YouTube 加入播放清單'
                  }}</p></div
                ><span class="vue-media-sync-badge">{{ syncLabel }}</span></div
              >
              <div class="vue-media-inline-status">
                <StatusSlot
                  :persistent="
                    media.loading ||
                    media.failed ||
                    (activeTab === 'request' && (media.libraryLoading || !!media.libraryError))
                  "
                  :message="feedback"
                  :error="media.failed"
                />
                <StatusSlot :message="playbackStatus" :persistent="!!playbackStatus" />
                <StatusSlot :message="pip.message.value" :persistent="!!pip.message.value" />
              </div>
              <div v-show="item?.type === 'music'" ref="audioHost" class="vue-media-audio" />
              <div class="vue-media-controls-body">
                <div class="vue-media-sync"
                  ><p class="vue-media-clock"
                    ><span>全桌進度</span
                    ><output
                      >{{ formatMediaTime(sharedClock) }} /
                      {{
                        item?.durationSec ? formatMediaTime(item.durationSec) : '時長待確認'
                      }}</output
                    ></p
                  ><progress
                    class="vue-media-progress"
                    aria-label="全桌播放進度"
                    :max="item?.durationSec || 1"
                    :value="item?.durationSec ? Math.min(sharedClock, item.durationSec) : 0"
                /></div>
                <div class="vue-media-controls" role="group" aria-label="播放控制與個人音量">
                  <UiButton
                    :variant="playing ? 'secondary' : 'primary'"
                    :icon="playing ? 'pause' : 'play'"
                    icon-only
                    :label="playing ? '全桌暫停' : '全桌播放'"
                    :disabled="
                      !media.canControl || media.busy || (!item && !media.snapshot?.queue.length)
                    "
                    @click="media.command(playing ? 'pause' : 'play')"
                  />
                  <UiButton
                    variant="ghost"
                    icon="replay"
                    icon-only
                    label="全桌回到開頭，保留播放或暫停狀態"
                    :disabled="!media.canControl || media.busy || !item"
                    @click="media.command('seek', { positionSec: 0 })"
                  />
                  <UiButton
                    variant="ghost"
                    icon="next"
                    icon-only
                    label="切換全桌下一筆"
                    :disabled="
                      !media.canControl || media.busy || (!item && !media.snapshot?.queue.length)
                    "
                    @click="media.command('skip')"
                  />
                  <UiButton
                    variant="ghost"
                    icon="stop"
                    icon-only
                    label="停止全桌播放"
                    :disabled="!media.canControl || media.busy || !item"
                    @click="media.command('stop')"
                  />
                  <UiButton
                    variant="ghost"
                    icon="refresh"
                    icon-only
                    label="讓自己的播放器返回全桌進度"
                    :disabled="!item || (item.type === 'video' && !videoActive)"
                    @click="player?.align()"
                  />
                  <UiButton
                    variant="success"
                    icon="share"
                    icon-only
                    label="將自己的播放進度同步至全桌"
                    :disabled="
                      !media.canControl || media.busy || publishing || !!view.publishReason
                    "
                    :aria-describedby="id + '-publish'"
                    :pending="publishing"
                    @click="publish"
                  />
                  <UiButton
                    v-if="videoActive"
                    variant="ghost"
                    icon="close"
                    icon-only
                    label="退出自己的影片"
                    @click="exitVideo"
                  />
                  <UiButton
                    v-if="playbackStatus && item"
                    variant="ghost"
                    icon="play"
                    icon-only
                    label="恢復自己的播放／啟用聲音"
                    @click="player?.resume()"
                  />
                  <UiButton
                    v-if="videoActive && view.videoFallback && !view.nativeVideo"
                    variant="ghost"
                    icon="refresh"
                    icon-only
                    label="重新載入自己的 YouTube 播放器"
                    @click="player?.joinVideo()"
                  />
                  <UiButton
                    v-if="videoActive && view.videoFallback && !view.nativeVideo"
                    variant="ghost"
                    icon="video"
                    icon-only
                    label="使用原生影片播放器"
                    @click="player?.useNativeVideo()"
                  />
                  <p :id="id + '-publish'" class="ui-sr-only">{{
                    view.publishReason ||
                    (media.canControl
                      ? '可將自己的原生播放進度同步至全桌。'
                      : '全桌播放由房主或管理者控制。')
                  }}</p>
                  <div class="vue-media-volume" role="group" aria-label="個人媒體音量"
                    ><UiButton
                      variant="ghost"
                      :icon="musicEnabled ? 'sound' : 'muted'"
                      icon-only
                      :label="musicEnabled ? '靜音自己的媒體聲音' : '開啟自己的媒體聲音'"
                      :aria-pressed="musicEnabled"
                      @click="sound"
                    /><span class="ui-sr-only">個人媒體音量</span
                    ><input
                      aria-label="個人媒體音量"
                      type="range"
                      min="0"
                      max="100"
                      :value="volume"
                      @input="setVolume"
                    /><output>{{ volume }}%</output></div
                  >
                </div>
              </div>
            </section>
            <section
              v-show="activeTab === 'request'"
              :id="id + '-panel-request'"
              class="vue-media-request"
              role="tabpanel"
              :aria-labelledby="id + '-tab-request'"
            >
              <form class="vue-media-entry" @submit.prevent="enqueueMusic"
                ><div class="vue-media-entry-heading">
                  <label :for="id + '-track'">共用音樂庫</label>
                  <span aria-hidden="true">·</span>
                  <a
                    class="vue-media-library-link"
                    href="/collection?section=music"
                    target="_blank"
                    rel="noopener"
                    >上傳新歌曲<span aria-hidden="true">↗</span></a
                  > </div
                ><div
                  ><select :id="id + '-track'" v-model="track" :disabled="media.busy"
                    ><option value="">選擇歌曲</option
                    ><option v-for="song in media.tracks" :key="song.id" :value="song.id"
                      >{{ song.title }} · {{ song.author }}</option
                    ></select
                  ><UiButton
                    variant="primary"
                    type="submit"
                    icon="add"
                    icon-only
                    label="加入歌曲至播放清單"
                    :disabled="!track || !media.snapshot || media.busy" /><UiButton
                    variant="ghost"
                    icon="refresh"
                    icon-only
                    label="更新共用音樂庫"
                    :pending="media.libraryLoading"
                    @click="media.library" /></div
              ></form>
              <form
                ref="recentArea"
                class="vue-media-entry"
                @submit.prevent="enqueueVideo"
                @focusout="recentBlur"
                @keydown="recentKey"
                ><label :for="id + '-url'">YouTube 網址</label
                ><div
                  ><div class="vue-media-url-field"
                    ><input
                      :id="id + '-url'"
                      ref="urlInput"
                      v-model="url"
                      type="url"
                      autocomplete="off"
                      role="combobox"
                      :aria-expanded="recentOpen"
                      :aria-controls="id + '-recent'"
                      @focus="recentOpen = true"
                      @click="recentOpen = true"
                      required
                      placeholder="貼上 YouTube 影片網址"
                      :disabled="media.busy"
                    />
                    <section
                      v-if="recentOpen"
                      :id="id + '-recent'"
                      class="vue-media-recent"
                      aria-label="最近播放影片"
                      @mousedown.prevent
                    >
                      <ul v-if="recentVideos.length">
                        <li v-for="entry in recentVideos" :key="entry.videoId">
                          <button
                            type="button"
                            :disabled="media.busy"
                            @click="chooseRecent(entry)"
                            >{{ entry.title }}</button
                          >
                        </li>
                      </ul>
                      <p v-else>尚無最近播放紀錄</p>
                    </section> </div
                  ><UiButton
                    variant="primary"
                    type="submit"
                    icon="add"
                    icon-only
                    label="加入影片至播放清單"
                    :disabled="!url.trim() || !media.snapshot || media.busy"
                /></div>
              </form>
              <StatusSlot
                :persistent="
                  media.loading ||
                  media.failed ||
                  (activeTab === 'request' && (media.libraryLoading || !!media.libraryError))
                "
                :message="feedback"
                :error="media.failed || !!media.libraryError"
              />
              <section class="vue-media-playlist" aria-label="播放清單">
                <h3>播放清單（{{ media.snapshot?.queue.length || 0 }}）</h3>
                <ol ref="queueArea" class="vue-media-queue" aria-label="待播媒體，可捲動查看"
                  ><li
                    v-for="(entry, index) in media.snapshot?.queue || []"
                    :key="entry.id"
                    :data-media-item="entry.id"
                    :class="{ 'is-drop-target': targetId === entry.id }"
                    ><UiButton
                      variant="ghost"
                      icon="dragHandle"
                      icon-only
                      :label="'排序：' + entry.title + '；上下鍵移動'"
                      class="vue-media-queue-handle"
                      :disabled="!media.canManageQueue || media.busy"
                      @pointerdown="queueStart($event, entry.id)"
                      @pointermove="queueMove"
                      @pointerup="queueEnd"
                      @pointercancel="queueCancel"
                      @lostpointercapture="queueCancel"
                      @keydown="queueKey($event, entry.id)" /><div
                      ><strong
                        ><span class="vue-media-queue-number">{{ index + 1 }}.</span>
                        <OverflowText :text="entry.title" /></strong
                      ><span
                        ><OverflowText
                          :text="
                            (entry.type === 'video' ? '影片' : '歌曲') +
                            ' · ' +
                            entry.requestedByName
                          " /></span></div
                    ><UiButton
                      variant="ghost"
                      icon="remove"
                      icon-only
                      :label="'移除待播：' + entry.title"
                      :disabled="!media.canManageQueue || media.busy"
                      @click="media.command('remove', { itemId: entry.id })" /></li
                  ><li v-if="!media.snapshot?.queue.length" class="vue-media-queue-empty"
                    ><UiIcon class="ui-icon" name="cards" /><p>播放清單目前是空的。</p></li
                  ></ol
                >
              </section>
            </section>
          </div>
        </div>
        <div
          v-for="[edge, label] in geometry.edges"
          v-show="mode === 'full' && !pip.active.value"
          :key="edge"
          :class="['vue-media-edge', 'vue-media-edge-' + edge]"
          tabindex="0"
          role="separator"
          :aria-label="'調整媒體視窗' + label"
          :aria-orientation="
            edge.length === 1 ? (['n', 's'].includes(edge) ? 'horizontal' : 'vertical') : undefined
          "
          :aria-valuetext="
            Math.round(geometry.box.value.width) +
            ' × ' +
            Math.round(geometry.box.value.height) +
            ' 像素'
          "
          @pointerdown="geometry.start($event, edge)"
          @pointermove="geometry.move"
          @pointerup="geometry.end"
          @pointercancel="geometry.cancelled"
          @lostpointercapture="geometry.cancelled"
          @keydown="geometry.keyboard($event, edge)"
        />
        <FramePicker ref="picker" kind="media" />
      </dialog>
      <UiDialog
        ref="consent"
        class="vue-media-consent-dialog"
        title="接受載入房間影片嗎？"
        compact
        @closed="consentClosed"
        ><p
          >接受後，房間點播的 YouTube
          影片會在你的媒體視窗顯示。瀏覽器仍可能需要你按播放器才能開始播放。</p
        ><p
          >這個分頁進其他房間沿用本次選擇，重新整理後會再詢問。略過就不載入 Google
          播放器；之後可從「媒體」重新接受。</p
        ><p
          ><a href="https://policies.google.com/privacy" target="_blank" rel="noopener"
            >Google 隱私權政策</a
          ></p
        ><div class="vue-media-consent-actions"
          ><UiButton
            variant="primary"
            label="同意播放（載入影片）"
            @click="chooseVideo(true)" /><UiButton
            label="略過（本機不載入）"
            @click="chooseVideo(false)" /></div
      ></UiDialog> </div
  ></Teleport>
</template>
