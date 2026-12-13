import AudioSettings from '../engines/audio-settings.js';
import PingModel from '../engines/ping-model.js';
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { defineStore } from 'pinia';
import { useInteractionSource } from '../services/interaction-source';
import { useSessionStore } from './session';
import { requestJson } from '../services/http';
import { readSettings } from '../contracts/profile';
import { readPingContext, readPingReceipt } from '../contracts/pings';
import type { PingEvent, PingTarget, PingType } from '../contracts/pings';
import { record } from '../services/validation';
import { ApiError } from '../services/http';
import { wsUrl } from '../services/room-ws';

export const usePingsStore = defineStore('room-pings', () => {
  const room = useInteractionSource(),
    session = useSessionStore(),
    model = PingModel;
  if (!model) throw Error('標記工具無法載入。');
  const context = computed(() => {
    try {
      return readPingContext(room.snapshot.value?.pingContext);
    } catch {
      return null;
    }
  });
  const identity = computed(() =>
    room.identity.value && context.value
      ? `${room.identity.value}:${context.value.roomInstanceId}`
      : '',
  );
  const connected = ref(false),
    enabled = ref(true),
    notice = ref(''),
    failed = ref(false),
    marks = shallowRef<PingEvent[]>([]),
    preferences = shallowRef(model.preferences());
  const seen = new Set<string>(),
    requests = new Set<AbortController>();
  let source: EventSource | null = null,
    socket: WebSocket | null = null,
    wsFailedAt = 0,
    wsSeq = 0,
    wsReconnect: ReturnType<typeof setTimeout> | null = null,
    generation = 0,
    preferenceGeneration = 0,
    offset = 0,
    disposed = false,
    expiry: ReturnType<typeof setTimeout> | null = null,
    noticeTimer: ReturnType<typeof setTimeout> | null = null;
  const wsPending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (reason: unknown) => void; cleanup: () => void }
  >();
  function feedback(value: string, error = false) {
    notice.value = value;
    failed.value = error;
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = value
      ? setTimeout(() => {
          notice.value = '';
          noticeTimer = null;
        }, 3500)
      : null;
  }
  function clear() {
    marks.value = [];
    if (expiry) clearTimeout(expiry);
    expiry = null;
  }
  function expire() {
    if (expiry) clearTimeout(expiry);
    const now = Date.now() - offset;
    marks.value = marks.value.filter((mark) => mark.expiresAt > now);
    if (marks.value.length)
      expiry = setTimeout(
        expire,
        Math.max(1, Math.min(...marks.value.map((mark) => mark.expiresAt)) - now),
      );
    else expiry = null;
  }
  function receive(value: unknown) {
    const receipt = readPingReceipt(value),
      event = receipt.event;
    if (
      !identity.value ||
      event.roomInstanceId !== context.value?.roomInstanceId ||
      seen.has(event.id)
    )
      return;
    seen.add(event.id);
    while (seen.size > 256) seen.delete(seen.values().next().value!);
    if (
      !enabled.value ||
      document.hidden ||
      event.expiresAt <= receipt.serverNow ||
      receipt.serverNow - event.at > 5000 ||
      receipt.serverNow < event.at - 1000
    )
      return;
    offset = Date.now() - receipt.serverNow;
    marks.value = [...marks.value, event].slice(-8);
    expire();
    feedback(event.name + '：' + model!.types[event.type].label);
    const sound = event.sound !== undefined ? event.sound : preferences.value[event.type].sound;
    if (sound && 'effect' in sound) AudioSettings?.playEffect?.(sound.effect);
    else if (sound) AudioSettings?.playExpression(sound);
  }
  function rejectWsPending(cause: Error) {
    for (const entry of wsPending.values()) {
      entry.cleanup();
      entry.reject(cause);
    }
    wsPending.clear();
  }
  function disconnect() {
    generation++;
    if (wsReconnect) clearTimeout(wsReconnect);
    wsReconnect = null;
    socket?.close(1000, 'Disconnect');
    socket = null;
    rejectWsPending(new DOMException('Ping disconnected', 'AbortError'));
    source?.close();
    source = null;
    connected.value = false;
    for (const controller of requests) controller.abort();
    requests.clear();
    clear();
  }
  function handleReady(raw: unknown, epoch: number, id: string) {
    if (epoch !== generation) return;
    try {
      const data = record(raw);
      if (data.roomInstanceId !== id) {
        disconnect();
        feedback('標記房間已更新，等待房間重新同步。', true);
        return;
      }
      if (typeof data.serverNow !== 'number' || !Number.isFinite(data.serverNow))
        throw Error('標記時間資料不正確。');
      offset = Date.now() - data.serverNow;
      connected.value = true;
    } catch {
      connected.value = false;
      feedback('標記連線資料暫時無法讀取。', true);
    }
  }
  function connectSse() {
    if (disposed || !identity.value || !context.value || source || socket || document.hidden)
      return;
    const epoch = generation,
      id = context.value.roomInstanceId,
      stream = new EventSource('/api/pings/events?code=' + encodeURIComponent(room.code.value));
    source = stream;
    stream.addEventListener('ready', (event) => {
      if (source !== stream) return;
      handleReady(JSON.parse((event as MessageEvent).data), epoch, id);
    });
    stream.addEventListener('ping', (event) => {
      if (source === stream && epoch === generation && connected.value)
        try {
          receive(JSON.parse((event as MessageEvent).data));
        } catch {
          feedback('這筆標記暫時無法顯示。', true);
        }
    });
    stream.onerror = () => {
      if (source === stream) {
        connected.value = false;
        clear();
      }
    };
  }
  function connect() {
    if (disposed || !identity.value || !context.value || source || socket || document.hidden)
      return;
    const canWs = typeof WebSocket === 'function' && Date.now() - wsFailedAt > 30000;
    if (!canWs) {
      connectSse();
      return;
    }
    const epoch = generation,
      id = context.value.roomInstanceId;
    let wasReady = false;
    const ws = new WebSocket(wsUrl('/api/pings/ws?code=' + encodeURIComponent(room.code.value)));
    socket = ws;
    ws.addEventListener('message', (event) => {
      if (socket !== ws || epoch !== generation || typeof event.data !== 'string') return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data) as Record<string, unknown>;
      } catch {
        return;
      }
      if (msg.t === 'ready') {
        wasReady = true;
        handleReady(msg, epoch, id);
      } else if (msg.t === 'ping' && connected.value) {
        try {
          receive(msg);
        } catch {
          feedback('這筆標記暫時無法顯示。', true);
        }
      } else if (msg.t === 'ack' && typeof msg.reqId === 'number') {
        const entry = wsPending.get(msg.reqId);
        if (!entry) return;
        wsPending.delete(msg.reqId);
        entry.cleanup();
        if (msg.ok === true) entry.resolve(msg.data);
        else
          entry.reject(
            new ApiError(
              typeof msg.error === 'string' ? msg.error : '標記傳送失敗。',
              typeof msg.status === 'number' ? msg.status : 400,
              typeof msg.code === 'string' ? msg.code : 'PING_FAILED',
            ),
          );
      }
    });
    const onEnd = () => {
      if (socket !== ws) return;
      socket = null;
      connected.value = false;
      rejectWsPending(new Error('標記即時連線中斷。'));
      clear();
      if (disposed || epoch !== generation || document.hidden || !identity.value) return;
      if (!wasReady) {
        wsFailedAt = Date.now();
        connectSse();
      } else if (!wsReconnect) {
        wsReconnect = setTimeout(() => {
          wsReconnect = null;
          connect();
        }, 1500);
      }
    };
    ws.addEventListener('close', onEnd);
    ws.addEventListener('error', onEnd);
  }
  function sendOverWs(payload: Record<string, unknown>, signal: AbortSignal): Promise<unknown> {
    const ws = socket;
    if (!ws || ws.readyState !== WebSocket.OPEN) return Promise.reject(new Error('WS_CLOSED'));
    const reqId = ++wsSeq;
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        if (!wsPending.delete(reqId)) return;
        cleanup();
        reject(
          signal.reason instanceof Error
            ? signal.reason
            : new DOMException('Aborted', 'AbortError'),
        );
      };
      const cleanup = () => signal.removeEventListener('abort', onAbort);
      signal.addEventListener('abort', onAbort, { once: true });
      wsPending.set(reqId, { resolve, reject, cleanup });
      try {
        ws.send(JSON.stringify({ t: 'ping', reqId, data: payload }));
      } catch {
        wsPending.delete(reqId);
        cleanup();
        reject(new Error('WS_CLOSED'));
      }
    });
  }
  async function send(type: PingType, target: PingTarget) {
    const current = context.value,
      epoch = generation,
      id = identity.value;
    if (!current || !id || disposed || document.hidden) return false;
    const controller = new AbortController();
    requests.add(controller);
    const timer = setTimeout(
      () => controller.abort(new DOMException('標記傳送結果尚未確認。', 'TimeoutError')),
      10000,
    );
    try {
      const payload = {
        type,
        target,
        requestId: crypto.randomUUID(),
        roomInstanceId: current.roomInstanceId,
        scene: current.scene,
      };
      const value =
        socket?.readyState === WebSocket.OPEN && connected.value
          ? await sendOverWs(payload, controller.signal)
          : await room.request('pings', payload, {
              signal: controller.signal,
              affectsConnection: false,
            });
      if (
        disposed ||
        epoch !== generation ||
        id !== identity.value ||
        current.scene !== context.value?.scene
      )
        return false;
      receive(value);
      return true;
    } catch (cause) {
      if (
        !disposed &&
        epoch === generation &&
        id === identity.value &&
        current.scene === context.value?.scene &&
        !(cause instanceof DOMException && cause.name === 'AbortError')
      )
        feedback(cause instanceof Error ? cause.message : '標記傳送失敗。', true);
      return false;
    } finally {
      clearTimeout(timer);
      requests.delete(controller);
    }
  }
  function setPreferences(value?: unknown) {
    preferences.value = model!.preferences(value);
  }
  async function loadPreferences() {
    const account = session.user?.id,
      revision = ++preferenceGeneration;
    setPreferences();
    if (!account) return;
    try {
      const value = readSettings(await requestJson('/api/profile/settings'));
      if (!disposed && revision === preferenceGeneration && account === session.user?.id)
        setPreferences(value.pings);
    } catch {
      if (!disposed && revision === preferenceGeneration && account === session.user?.id)
        feedback('個人標記外觀暫時無法載入，已使用預設設定。', true);
    }
  }
  watch(
    () => session.user?.id,
    () => {
      void loadPreferences();
    },
    { immediate: true },
  );
  const profileUpdated = () => {
    void loadPreferences();
  };
  window.addEventListener('profile-updated', profileUpdated);
  const bridge = {
    setPreferences,
    disconnect,
    stop() {
      disconnect();
      setPreferences();
    },
  };
  window.RoomPings = bridge;
  watch(
    identity,
    () => {
      disconnect();
      seen.clear();
      feedback('');
      if (identity.value) connect();
    },
    { immediate: true, flush: 'sync' },
  );
  watch(
    () => context.value?.scene,
    () => {
      for (const controller of requests) controller.abort();
      requests.clear();
    },
  );
  watch(enabled, (value) => {
    if (!value) clear();
  });
  function visibility() {
    if (document.hidden) disconnect();
    else connect();
  }
  document.addEventListener('visibilitychange', visibility);
  onScopeDispose(() => {
    disposed = true;
    preferenceGeneration++;
    window.removeEventListener('profile-updated', profileUpdated);
    disconnect();
    if (noticeTimer) clearTimeout(noticeTimer);
    document.removeEventListener('visibilitychange', visibility);
    if (window.RoomPings === bridge) delete window.RoomPings;
  });
  return {
    context,
    identity,
    surface: room.snapshot,
    connected,
    enabled,
    notice,
    failed,
    marks,
    preferences,
    types: model.types,
    model,
    send,
    feedback,
    clear,
    setPreferences,
  };
});
