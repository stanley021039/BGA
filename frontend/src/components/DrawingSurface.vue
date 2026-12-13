<script setup lang="ts">
import { drawingColors } from '../services/drawing-palette';
import StrokeCanvas from '../engines/stroke-canvas.js';
import DrawCanvasSession from '../engines/draw-canvas-session.js';
import DrawController from '../engines/draw-controller.js';

import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import type {
  DrawingController,
  DrawingRequest,
  DrawingSession,
  DrawingTool,
  DrawingView,
  DrawSnapshot,
} from '../contracts/drawing';
import type { RoomSeat } from '../contracts/room';
import { createDrawingInput } from '../services/drawing-input';
import DrawingToolbar from './DrawingToolbar.vue';
import ConfirmDialog from './ConfirmDialog.vue';
import { useRoomStore } from '../stores/room';
import StatusSlot from './StatusSlot.vue';
import '../styles/drawing-surface.scss';

const props = defineProps<{
  code: string;
  scope: number;
  seat: RoomSeat | null;
  snapshot: DrawSnapshot | null;
  busy: boolean;
  request: DrawingRequest;
}>();
const emit = defineEmits<{
  snapshot: [value: unknown];
  tick: [];
  disconnected: [cause: Error];
  stream: [connected: boolean];
  rendered: [];
}>();
const roomStore = useRoomStore();
const canvas = ref<HTMLCanvasElement | null>(null),
  view = shallowRef<DrawingView | null>(null);
const notice = ref(''),
  noticeFailed = ref(false),
  network = ref(''),
  streamLost = ref(false),
  ready = ref(false);
const tool = ref<DrawingTool>('brush'),
  filled = ref(false),
  color = ref<string>(drawingColors[0][0]),
  size = ref(6);
const confirmation = ref<InstanceType<typeof ConfirmDialog> | null>(null);
const artist = computed(
  () => props.snapshot?.phase === 'drawing' && props.snapshot.presenterId === props.snapshot.me,
);
const canDraw = computed(
  () =>
    ready.value &&
    artist.value &&
    !view.value?.commandBusy &&
    !view.value?.recovering &&
    !view.value?.error,
);
let session: DrawingSession | null = null,
  controller: DrawingController | null = null,
  input: ReturnType<typeof createDrawingInput> | null = null,
  mounted = false;
function refresh() {
  view.value = session?.view() || null;
}
function feedback(message: string, kind = 'info', options?: { onlyRecovering?: boolean }) {
  if (options?.onlyRecovering && notice.value !== '正在回復畫布，仍可猜題與查看玩家。') return;
  notice.value = message;
  noticeFailed.value = kind === 'error';
}
function stop() {
  ready.value = false;
  controller?.dispose();
  input?.dispose();
  session?.dispose();
  controller = null;
  input = null;
  session = null;
  view.value = null;
}
function start() {
  stop();
  if (!mounted || !canvas.value || !props.seat) return;
  if (!DrawCanvasSession || !DrawController || !StrokeCanvas) {
    feedback('畫布工具無法載入，請重新整理。', 'error');
    return;
  }
  const captured = props.scope;
  const current = () => mounted && captured === props.scope && !!props.seat;
  const request: DrawingRequest = (route, data, options) => props.request(route, data, options);
  session = DrawCanvasSession.create({
    canvas: canvas.value,
    request,
    syncCanvas: () => controller?.syncCanvas() || Promise.resolve(),
    cancelInput: (failed) => input?.cancel(failed),
    cancelNetwork: (options) => controller?.cancel(options),
    feedback,
    notify: (message) => feedback(message, 'error'),
    onBusy: refresh,
    onQuota: refresh,
    onRendered: () => {
      refresh();
      emit('rendered');
    },
  });
  const activeSession = session;
  input = createDrawingInput({
    canvas: canvas.value,
    session,
    style: () => ({ tool: tool.value, filled: filled.value, color: color.value, size: size.value }),
    epoch: () => props.snapshot?.canvasEpoch,
    strokeId: () => StrokeCanvas!.strokeId(),
    feedback: (message) => feedback(message),
  });
  controller = DrawController.create({
    // The controller compares room identity; use the page scope as well as its code.
    // The stream URL below always uses the real six-character room code.
    context: () => ({
      room: props.code + ':' + props.scope,
      session: props.seat,
      busy: props.busy,
      epoch: props.snapshot?.canvasEpoch,
      round: props.snapshot?.round,
      version: activeSession.view().version,
    }),
    request,
    receive: (value) => {
      if (current()) emit('snapshot', value);
    },
    applySnapshot: (value, reset) => {
      if (current()) {
        const applied = activeSession.applySnapshot(value, reset);
        refresh();
        return applied;
      }
      return false;
    },
    receiveStroke: (value) => {
      if (current()) {
        activeSession.receiveStroke(value);
        refresh();
      }
    },
    tick: () => {
      if (current()) emit('tick');
    },
    onSyncError: (cause) => {
      network.value = '畫布正在重新同步：' + cause.message;
    },
    onSyncSuccess: () => {
      network.value = '';
    },
    onPollError: (cause) => {
      if (current()) emit('disconnected', cause);
    },
    onStreamReady: () => {
      if (current()) {
        streamLost.value = false;
        emit('stream', true);
      }
    },
    onStreamError: () => {
      if (current()) {
        streamLost.value = true;
        emit('stream', false);
      }
    },
    cancelWork: () => {
      activeSession.suspend();
    },
    createStream: () => {
      const ws = roomStore.getTransport();
      if (ws?.isOpen() && roomStore.code === props.code)
        return ws.createDrawStreamShim() as unknown as EventSource;
      return new EventSource('/api/draw/events?code=' + encodeURIComponent(props.code));
    },
  });
  ready.value = true;
  notice.value = network.value = '';
  noticeFailed.value = streamLost.value = false;
  controller.start();
  if (props.snapshot) activeSession.transition(props.snapshot);
  controller.connectEvents();
  void controller.poll();
  refresh();
}
watch(() => (props.seat ? `${props.scope}:${props.code}` : ''), start, { flush: 'post' });
watch(
  () => props.snapshot,
  (next, previous) => {
    if (!next || !session) return;
    if (next.canvasEpoch !== previous?.canvasEpoch) {
      notice.value = '';
      noticeFailed.value = false;
    }
    session.transition(next);
    controller?.connectEvents();
    refresh();
  },
  { flush: 'sync' },
);
function visibility() {
  if (document.hidden) {
    input?.finish();
    session?.cancelPreview();
    session?.finishPlayback();
  } else emit('tick');
}
async function command(name: 'undo' | 'clear') {
  if (!canDraw.value || !session) return;
  const epoch = props.snapshot?.canvasEpoch,
    round = props.snapshot?.round,
    captured = props.scope,
    engine = session;
  if (
    name === 'clear' &&
    !(await confirmation.value?.ask('清空目前的筆跡，所有玩家會看到空白畫布。', '清空畫布'))
  )
    return;
  if (
    captured !== props.scope ||
    engine !== session ||
    epoch !== props.snapshot?.canvasEpoch ||
    round !== props.snapshot?.round ||
    !canDraw.value
  )
    return;
  await engine.command(name);
  refresh();
}
onMounted(() => {
  mounted = true;
  start();
  document.addEventListener('visibilitychange', visibility);
});
onBeforeUnmount(() => {
  mounted = false;
  document.removeEventListener('visibilitychange', visibility);
  stop();
});
defineExpose({
  command,
  sync: () => controller?.syncCanvas(),
  whenIdle: () => session?.whenIdle(),
  view: () => session?.view(),
});
</script>
<template>
  <section
    class="vue-drawing-surface vue-c04-surface"
    :class="{ 'is-artist': artist }"
    aria-label="畫布與繪畫工具"
  >
    <DrawingToolbar
      v-model:tool="tool"
      v-model:filled="filled"
      v-model:color="color"
      v-model:size="size"
      :editable="artist"
      :disabled="!canDraw"
      :fill-disabled="(view?.quota.usedFills || 0) >= 48"
      :undo-disabled="!(view?.strokeCount || view?.draftCount)"
      :clear-disabled="!(view?.strokeCount || view?.draftCount)"
      :epoch="scope + ':' + snapshot?.canvasEpoch"
      @undo="command('undo')"
      @clear="command('clear')"
    >
      <div class="vue-drawing-frame"
        ><canvas
          ref="canvas"
          id="drawCanvas"
          v-show="snapshot?.phase === 'drawing'"
          width="512"
          height="256"
          :tabindex="artist ? 0 : -1"
          :aria-hidden="snapshot?.phase !== 'drawing'"
          :aria-busy="view?.commandBusy || view?.recovering"
          aria-label="你畫我猜畫布；畫者可用滑鼠、觸控或方向鍵移動與空白鍵落筆"
          @pointerdown="input?.down($event)"
          @pointermove="input?.move($event)"
          @pointerup="input?.finish($event)"
          @pointercancel="input?.finish($event)"
          @lostpointercapture="input?.finish($event)"
          @keydown="input?.key($event)" /><div
          v-if="snapshot?.phase !== 'drawing'"
          class="vue-drawing-scene"
          ><slot /></div
      ></div>
    </DrawingToolbar>
    <StatusSlot
      :persistent="
        !!network ||
        streamLost ||
        !ready ||
        !!view?.recovering ||
        !!view?.error ||
        !!view?.commandBusy
      "
      :message="network || (streamLost ? '即時連線中斷，正在重試；房間狀態持續更新。' : notice)"
      :error="!!network || noticeFailed"
    />
  </section>
  <ConfirmDialog ref="confirmation" />
</template>
