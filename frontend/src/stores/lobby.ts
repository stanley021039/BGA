import BarrageFrames from '../engines/barrage-frames.js';
import { playActionFeedback, rememberRoomEntryFeedback } from '../services/action-sounds';
import { preloadAllowed, warm, whenIdle } from '../services/preload';
import { sizedImage } from '../services/image-size';
import { computed, markRaw, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { defineStore } from 'pinia';
import { createSceneSnapshotClock } from '../services/scene-reconciliation.js';
import { useSessionStore } from './session';
import { ApiError, requestJson } from '../services/http';
import {
  readLobbySnapshot,
  readLobbyExpressions,
  readPublicRooms,
  type LobbySnapshot,
  type LobbyExpression,
  type PublicRoom,
} from '../contracts/lobby';
import {
  gamePath,
  gameTypes,
  readSeat,
  sessionKey,
  type GameType,
  type RoomSeat,
} from '../contracts/room';
import type { InteractionSource } from '../services/interaction-source';
import type { BarrageEvent } from '../contracts/social';
import { entranceEffect } from '../services/entrance-effects';
import { sceneApiPath } from '../services/scene-scope';
import { applySceneDelta } from '../services/scene-state-delta';
import type { SceneEdge } from '../engines/scene-path.js';
type AttackSlot = 'q' | 'w' | 'e' | 'r';
type Movement = { x: number; y: number } | { dx: number; dy: number } | { edge: SceneEdge };
import { useLobbyBackgroundStore } from './lobby-background';
// Lobby changes arrive over a server-sent stream (#322); polling slows to a
// safety check while it is live and takes over whenever it is not.
const STREAM_POLL_MS = 10000,
  STREAM_RETRY_MS = 5000,
  STREAM_FRESH_MS = 1500,
  STREAM_STALL_MS = 3500;

export const useLobbyStore = defineStore('lobby', () => {
  const session = useSessionStore();
  const attackJobs = new Set<AttackSlot>();
  const snapshot = shallowRef<LobbySnapshot | null>(null),
    rooms = shallowRef<PublicRoom[]>([]),
    expressions = shallowRef<LobbyExpression[]>([]);
  const connected = ref(false),
    snapshotAgeMs = ref(0),
    speeches = shallowRef<Record<string, BarrageEvent>>({}),
    presenceStatus = ref('正在進入大廳…'),
    roomsStatus = ref('正在載入房間…'),
    expressionStatus = ref(''),
    entryStatus = ref(''),
    attackStatus = ref(''),
    attackPending = ref(false);
  const roomsLoading = ref(false),
    expressionsLoading = ref(false),
    expressionsReady = ref(false),
    entryPending = ref(false),
    emotePending = ref(false),
    teleportPending = ref(false),
    positionReset = ref(0),
    roomRevision = ref(0);
  const destination = shallowRef<{ x: number; y: number } | null>(null);
  let generation = 0,
    expressionRevision = 0,
    disposed = false,
    presenceJob: Promise<void> | null = null,
    roomsJob: Promise<boolean> | null = null,
    expressionsJob: Promise<void> | null = null;
  let presenceTimer: ReturnType<typeof setTimeout> | null = null,
    roomsTimer: ReturnType<typeof setTimeout> | null = null,
    queued: Movement | null = null,
    backoff = 500;
  let stream: EventSource | null = null,
    streamLive = false,
    streamTried = 0;
  let streamWatchdog: ReturnType<typeof setTimeout> | null = null;
  let presenceRead: AbortController | null = null,
    snapshotRevision = 0,
    receivedAt = 0;
  const controllers = new Set<AbortController>();
  const snapshotClock = createSceneSnapshotClock();
  const monotonic = () => (typeof performance === 'object' ? performance.now() : Date.now());
  const identity = computed(() => session.user?.id || '');
  function showSpeech(event: BarrageEvent): false | (() => void) {
    const id = event.playerId;
    if (
      !connected.value ||
      !id ||
      event.kind !== 'barrage' ||
      !snapshot.value?.visitors.some((v) => v.id === id) ||
      speeches.value[id]?.id === event.id
    )
      return false;
    speeches.value = { ...speeches.value, [id]: event };
    return () => {
      if (speeches.value[id]?.id !== event.id) return;
      const next = { ...speeches.value };
      delete next[id];
      speeches.value = next;
    };
  }
  const current = (epoch: number, account: string) =>
    !disposed && epoch === generation && !!account && account === identity.value;
  function invalidateIdentity(message: string) {
    reset();
    presenceStatus.value = message;
    if (!disposed) location.replace('/login?next=%2F');
  }
  async function request(
    path: string,
    body?: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<unknown> {
    if (!identity.value || disposed) throw new DOMException('大廳已停止。', 'AbortError');
    const epoch = generation,
      account = identity.value,
      controller = new AbortController();
    controllers.add(controller);
    const abort = () => controller.abort(signal?.reason);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(
      () =>
        controller.abort(
          new DOMException(
            body ? '操作結果尚未確認，請先查看目前狀態。' : '大廳連線逾時，請重試。',
            'TimeoutError',
          ),
        ),
      10000,
    );
    try {
      const started = monotonic();
      const scopedPath = sceneApiPath(path);
      const value = await requestJson(scopedPath, {
        method: body ? 'POST' : 'GET',
        body,
        signal: controller.signal,
      });
      controller.signal.throwIfAborted();
      if (!current(epoch, account)) throw new DOMException('大廳身分已變更。', 'AbortError');
      if (value && typeof value === 'object' && 'serverNow' in value && 'visitors' in value)
        snapshotClock.sample(Number(value.serverNow), started, monotonic());
      return value;
    } catch (cause) {
      if (current(epoch, account) && cause instanceof ApiError && cause.status === 401)
        invalidateIdentity('登入已失效，請重新登入。');
      throw cause;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      controllers.delete(controller);
    }
  }
  function consume(value: unknown) {
    const next = readLobbySnapshot(value);
    if (next.selfId !== identity.value) {
      invalidateIdentity('登入身分已變更，請重新登入。');
      return;
    }
    if (snapshot.value && next.serverNow < snapshot.value.serverNow) return;
    snapshotRevision++;
    receivedAt = monotonic();
    snapshotAgeMs.value = snapshotClock.age(next.serverNow, monotonic());
    const first = !snapshot.value;
    snapshot.value = next;
    useLobbyBackgroundStore().receive(next.background);
    // The expression menu opens instantly once the lobby has settled.
    if (first) whenIdle(() => void warmExpressions());
    const present = new Set(next.visitors.map((visitor) => visitor.id));
    speeches.value = Object.fromEntries(
      Object.entries(speeches.value).filter(([id]) => present.has(id)),
    );
    connected.value = true;
    presenceStatus.value = '';
    const own = next.visitors.find((visitor) => visitor.id === next.selfId);
    if (
      destination.value &&
      own &&
      Math.hypot(own.x - destination.value.x, own.y - destination.value.y) < 1
    )
      destination.value = null;
  }
  async function teleport() {
    if (!connected.value || teleportPending.value || disposed) return false;
    teleportPending.value = true;
    queued = null;
    destination.value = null;
    if (presenceTimer) clearTimeout(presenceTimer);
    const startedAt = Date.now();
    const epoch = generation,
      account = identity.value;
    try {
      presenceRead?.abort();
      await presenceJob;
      if (!current(epoch, account)) return false;
      consume(await request('/api/lobby/teleport', { entrance: entranceEffect.value }));
      if (current(epoch, account) && !document.hidden && Date.now() - startedAt <= 750)
        playActionFeedback('teleport');
      return current(epoch, account);
    } catch (error) {
      if (
        current(epoch, account) &&
        !(error instanceof ApiError && error.code === 'INSUFFICIENT_SCENE_ENERGY')
      )
        presenceStatus.value = error instanceof Error ? error.message : '暫時無法隨機移動';
    } finally {
      teleportPending.value = false;
      if (current(epoch, account)) schedulePresence(200);
    }
    return false;
  }
  function closeStream() {
    if (streamWatchdog) clearTimeout(streamWatchdog);
    streamWatchdog = null;
    stream?.close();
    stream = null;
    streamLive = false;
  }
  function openStream() {
    if (stream || disposed || !identity.value || document.hidden) return;
    if (typeof EventSource !== 'function' || Date.now() - streamTried < STREAM_RETRY_MS) return;
    streamTried = Date.now();
    const epoch = generation,
      account = identity.value,
      source = new EventSource(
        sceneApiPath(
          '/api/lobby/events?delta=1&entrance=' + encodeURIComponent(entranceEffect.value),
        ),
      );
    stream = source;
    let hasState = false,
      heartbeatCapable = false,
      streamBase: unknown = null;
    function received(state: boolean) {
      if (stream !== source || !current(epoch, account)) return;
      if (state) hasState = true;
      else heartbeatCapable = true;
      if (!hasState) return;
      const wasLive = streamLive;
      streamLive = true;
      // Old servers have no observable heartbeat. Keep their normal polling
      // contract; only a heartbeat-capable stream gets the stall watchdog.
      if (heartbeatCapable) {
        if (streamWatchdog) clearTimeout(streamWatchdog);
        streamWatchdog = setTimeout(() => {
          streamWatchdog = null;
          if (stream !== source || !current(epoch, account) || document.hidden) return;
          streamLive = false;
          if (!presenceJob) schedulePresence(0);
        }, STREAM_STALL_MS);
      }
      if (!wasLive && !presenceJob && !queued) schedulePresence(STREAM_POLL_MS);
    }
    source.addEventListener('open', () => {
      if (stream !== source) return;
      if (streamWatchdog) clearTimeout(streamWatchdog);
      streamWatchdog = null;
      hasState = heartbeatCapable = streamLive = false;
      streamBase = null;
      // Headers alone do not prove delivery through a proxy. Keep the fast
      // fallback until an actual, validated state frame has reached this tab.
      if (!presenceJob && !queued) schedulePresence(backoff);
    });
    source.addEventListener('error', () => {
      if (stream !== source) return;
      if (streamWatchdog) clearTimeout(streamWatchdog);
      streamWatchdog = null;
      streamLive = false;
      // A refused stream (signed out, too many tabs) stays closed and polling carries on.
      if (source.readyState === EventSource.CLOSED) stream = null;
      if (!presenceJob) schedulePresence(backoff);
    });
    source.addEventListener('state', (event) => {
      // HTTP and SSE are independent transports. A slow HTTP reply must not
      // freeze live players, hits or boss intent; consume rejects older views.
      if (stream !== source || !current(epoch, account)) return;
      try {
        const frame = JSON.parse((event as MessageEvent<string>).data);
        consume(frame);
        streamBase = frame;
        received(true);
      } catch {
        streamBase = null;
        /* A malformed frame is skipped; the next push or poll replaces it. */
      }
    });
    source.addEventListener('state-delta', (event) => {
      if (stream !== source || !current(epoch, account)) return;
      try {
        const frame = applySceneDelta(streamBase, JSON.parse((event as MessageEvent<string>).data));
        consume(frame);
        streamBase = frame;
        received(true);
      } catch {
        // Reconnect for a fresh complete view; never apply a patch to HTTP state.
        closeStream();
        if (!presenceJob) schedulePresence(0);
      }
    });
    source.addEventListener('heartbeat', () => received(false));
  }
  function clearTimers() {
    if (presenceTimer) clearTimeout(presenceTimer);
    if (roomsTimer) clearTimeout(roomsTimer);
    presenceTimer = roomsTimer = null;
  }
  function schedulePresence(delay: number) {
    if (presenceTimer) clearTimeout(presenceTimer);
    presenceTimer = null;
    if (identity.value && !disposed && !document.hidden)
      presenceTimer = setTimeout(() => {
        presenceTimer = null;
        void sync();
      }, delay);
  }
  async function sync(target?: Movement) {
    if (disposed || !identity.value || document.hidden) return;
    if (target) {
      queued = target;
      destination.value = 'x' in target ? target : null;
      // Only preempt a replaceable safety GET, never an in-flight movement POST.
      presenceRead?.abort();
    }
    if (presenceJob || emotePending.value || teleportPending.value) return presenceJob;
    if (presenceTimer) clearTimeout(presenceTimer);
    presenceTimer = null;
    const epoch = generation,
      account = identity.value,
      next = queued;
    queued = null;
    const read = next ? null : new AbortController(),
      receivedBefore = snapshotRevision;
    presenceRead = read;
    const job = (async () => {
      try {
        consume(
          await request(
            next ? '/api/lobby/move' : '/api/lobby?entrance=' + entranceEffect.value,
            next || undefined,
            read?.signal,
          ),
        );
        if (current(epoch, account)) backoff = 500;
      } catch (cause) {
        if (
          current(epoch, account) &&
          !(cause instanceof DOMException && cause.name === 'AbortError')
        ) {
          // A failed redundant HTTP request does not invalidate a fresh live
          // scene. Without a recent accepted frame, retain the offline fallback.
          const live =
            streamLive &&
            snapshotRevision > receivedBefore &&
            monotonic() - receivedAt <= STREAM_FRESH_MS;
          // A gameplay refusal is an authoritative response, not a lost
          // connection. Keep active effects alive while the next snapshot
          // refreshes the movement lock (including an in-flight race).
          const movementRefused = next && cause instanceof ApiError && cause.status === 409;
          if (!live && !movementRefused) {
            connected.value = false;
            queued = null;
            destination.value = null;
          }
          presenceStatus.value = cause instanceof Error ? cause.message : '大廳暫時無法連線。';
          backoff = Math.min(10000, backoff * 2);
        }
      }
    })();
    presenceJob = job;
    await job;
    if (presenceJob === job) {
      presenceJob = null;
      if (presenceRead === read) presenceRead = null;
      if (current(epoch, account)) {
        if (queued && connected.value) void sync();
        else {
          if (connected.value) openStream();
          schedulePresence(
            !connected.value
              ? backoff
              : streamLive
                ? STREAM_POLL_MS
                : snapshot.value?.attacks.some((event) => event.hits?.some((hit) => hit.pending))
                  ? 200
                  : backoff,
          );
        }
      }
    }
  }
  function move(target: { x: number; y: number }) {
    if (!connected.value) return;
    const expanded = snapshot.value?.arena?.expanded;
    void sync({
      x: Math.max(expanded ? 1 : 6, Math.min(expanded ? 99 : 94, target.x)),
      y: Math.max(expanded ? 1 : 12, Math.min(expanded ? 99 : 97, target.y)),
    });
  }
  function step(dx: number, dy: number) {
    if (connected.value) void sync({ dx, dy });
  }
  function crossEdge(edge: SceneEdge) {
    if (connected.value) void sync({ edge });
  }
  async function attack(slot: AttackSlot = 'q', aim?: { x: number; y: number }) {
    if (!connected.value || attackJobs.has(slot) || disposed || document.hidden) return false;
    attackJobs.add(slot);
    attackPending.value = true;
    attackStatus.value = '';
    const epoch = generation,
      account = identity.value;
    try {
      const result = await request('/api/lobby/attack', {
        requestId: crypto.randomUUID(),
        slot,
        builtinFrameId: BarrageFrames?.get().selected || 'default',
        ...(aim ? { aim } : {}),
        aspectRatio: Math.max(0.2, Math.min(5, innerWidth / innerHeight)),
      });
      if (current(epoch, account)) {
        consume(result);
        if (slot === 'r' && current(epoch, account) && !document.hidden)
          playActionFeedback('ultimate-cast');
        return true;
      }
    } catch (error) {
      if (current(epoch, account))
        attackStatus.value = error instanceof Error ? error.message : '暫時無法發射特效';
    } finally {
      if (current(epoch, account)) {
        attackJobs.delete(slot);
        attackPending.value = attackJobs.size > 0;
      }
    }
    return false;
  }
  const arenaPending = ref(false),
    arenaStatus = ref('');
  async function arenaCommand(body: Record<string, unknown>) {
    if (arenaPending.value || !connected.value) return;
    const epoch = generation,
      account = identity.value;
    arenaPending.value = true;
    arenaStatus.value = '';
    try {
      const path = ['create', 'join', 'leaveRoom'].includes(String(body.action))
        ? '/api/lobby/arena-room'
        : '/api/lobby/arena';
      const result = await request(path, body.action === 'leaveRoom' ? { action: 'leave' } : body);
      if (current(epoch, account)) {
        consume(result);
        if (body.action === 'join' || body.action === 'create') playActionFeedback();
      }
    } catch (error) {
      if (current(epoch, account))
        arenaStatus.value = error instanceof Error ? error.message : '對戰操作失敗';
    } finally {
      if (current(epoch, account)) arenaPending.value = false;
    }
  }
  async function warmExpressions() {
    if (!preloadAllowed()) return;
    await loadExpressions();
    warm(expressions.value.map((item) => sizedImage(item.image, 128)));
  }
  async function loadExpressions(force = false) {
    if (expressionsJob) return expressionsJob;
    if (!identity.value || (expressionsReady.value && !force)) return;
    const epoch = generation,
      revision = expressionRevision,
      account = identity.value;
    expressionsLoading.value = true;
    expressionStatus.value = '';
    const job = (async () => {
      try {
        const data = readLobbyExpressions(await request('/api/lobby/emotes'));
        if (current(epoch, account) && revision === expressionRevision) {
          expressions.value = data;
          expressionsReady.value = true;
        }
      } catch (cause) {
        if (
          current(epoch, account) &&
          revision === expressionRevision &&
          !(cause instanceof DOMException && cause.name === 'AbortError')
        )
          expressionStatus.value = cause instanceof Error ? cause.message : '無法載入表情。';
      }
    })();
    expressionsJob = job;
    await job;
    if (expressionsJob === job) {
      expressionsJob = null;
      expressionsLoading.value = false;
    }
  }
  async function emote(expression: string): Promise<boolean> {
    if (
      emotePending.value ||
      !connected.value ||
      !expressions.value.some((item) => item.expression === expression)
    )
      return false;
    emotePending.value = true;
    expressionStatus.value = '';
    const epoch = generation,
      account = identity.value;
    try {
      if (presenceJob) await presenceJob;
      if (!current(epoch, account) || document.hidden) return false;
      consume(await request('/api/lobby/emote', { expression }));
      return current(epoch, account);
    } catch (cause) {
      if (
        current(epoch, account) &&
        !(cause instanceof DOMException && cause.name === 'AbortError')
      )
        expressionStatus.value = cause instanceof Error ? cause.message : '無法使用表情。';
      return false;
    } finally {
      if (current(epoch, account)) {
        emotePending.value = false;
        if (queued) void sync();
        else schedulePresence(500);
      }
    }
  }
  function pruneSeatHints(data: PublicRoom[]) {
    for (const type of gameTypes)
      try {
        const key = sessionKey(type),
          saved = JSON.parse(localStorage.getItem(key) || 'null');
        if (
          saved?.code &&
          !data.some(
            (room) =>
              room.type === type && room.code === String(saved.code).toUpperCase() && room.seated,
          )
        ) {
          localStorage.removeItem(key + ':' + saved.code);
          localStorage.removeItem(key);
        }
      } catch {
        /* Hints never authorize a seat; unavailable storage cannot block entry. */
      }
  }
  function scheduleRooms() {
    if (roomsTimer) clearTimeout(roomsTimer);
    roomsTimer = null;
    if (identity.value && !disposed && !document.hidden)
      roomsTimer = setTimeout(() => {
        roomsTimer = null;
        void refreshRooms();
      }, 10000);
  }
  async function refreshRooms(): Promise<boolean> {
    if (roomsJob) return roomsJob;
    if (!identity.value || disposed || document.hidden) return false;
    const epoch = generation,
      account = identity.value;
    roomsLoading.value = true;
    const job = (async () => {
      try {
        const data = readPublicRooms(await request('/api/rooms'));
        if (!current(epoch, account)) return false;
        rooms.value = data;
        roomRevision.value++;
        roomsStatus.value = '';
        pruneSeatHints(data);
        return true;
      } catch (cause) {
        if (
          current(epoch, account) &&
          !(cause instanceof DOMException && cause.name === 'AbortError')
        )
          roomsStatus.value = cause instanceof Error ? cause.message : '無法取得房間列表。';
        return false;
      }
    })();
    roomsJob = job;
    const ok = await job;
    if (roomsJob === job) {
      roomsJob = null;
      roomsLoading.value = false;
      if (current(epoch, account)) scheduleRooms();
    }
    return ok;
  }
  function remember(seat: RoomSeat) {
    try {
      localStorage.setItem(sessionKey(seat.type), JSON.stringify(seat));
      localStorage.setItem(sessionKey(seat.type) + ':' + seat.code, JSON.stringify(seat));
    } catch {
      /* Cookie authentication remains authoritative. */
    }
  }
  async function enter(
    options: { code: string } | { type: GameType; roomName: string },
  ): Promise<boolean> {
    if (entryPending.value || !identity.value) return false;
    if ('code' in options && !/^[a-f0-9]{6}$/i.test(options.code.trim())) {
      entryStatus.value = '請輸入正確的 6 碼房間代碼。';
      return false;
    }
    entryPending.value = true;
    entryStatus.value = '';
    const epoch = generation,
      account = identity.value;
    const payload =
      'code' in options
        ? { code: options.code.trim().toUpperCase() }
        : {
            type: options.type,
            roomName: options.roomName.trim().slice(0, 24),
            ...(options.type === 'draw'
              ? { drawingLobby: true, seconds: 60, ending: { mode: 'rounds', value: 8 } }
              : {}),
          };
    try {
      const seat = readSeat(
        await request('/api/' + ('code' in options ? 'join' : 'create'), payload),
      );
      if (!current(epoch, account)) return false;
      remember(seat);
      rememberRoomEntryFeedback(seat);
      location.assign('/' + gamePath(seat.type) + '/' + seat.code);
      return true;
    } catch (cause) {
      if (
        current(epoch, account) &&
        !(cause instanceof DOMException && cause.name === 'AbortError')
      ) {
        entryStatus.value = cause instanceof Error ? cause.message : '無法入座，請重試。';
        void refreshRooms();
      }
      return false;
    } finally {
      if (current(epoch, account)) entryPending.value = false;
    }
  }
  async function resume(room: PublicRoom) {
    if (entryPending.value) return;
    entryPending.value = true;
    const epoch = generation,
      account = identity.value;
    try {
      const ok = await refreshRooms();
      if (!current(epoch, account)) return;
      if (
        ok &&
        rooms.value.some(
          (item) => item.code === room.code && item.type === room.type && item.seated,
        )
      )
        location.assign('/' + gamePath(room.type) + '/' + room.code);
      else
        entryStatus.value = ok
          ? '房間已結束或你已離開，請重新開桌或加入房間。'
          : '無法確認房間，請稍後重試。';
    } finally {
      if (current(epoch, account)) entryPending.value = false;
    }
  }
  function reset() {
    arenaPending.value = false;
    arenaStatus.value = '';
    speeches.value = {};
    generation++;
    expressionRevision++;
    clearTimers();
    closeStream();
    for (const controller of controllers) controller.abort();
    controllers.clear();
    presenceJob = null;
    presenceRead = null;
    snapshotRevision = 0;
    receivedAt = 0;
    roomsJob = null;
    expressionsJob = null;
    snapshot.value = null;
    snapshotClock.reset();
    snapshotAgeMs.value = 0;
    rooms.value = [];
    expressions.value = [];
    connected.value = false;
    destination.value = null;
    queued = null;
    backoff = 500;
    roomsLoading.value =
      expressionsLoading.value =
      expressionsReady.value =
      entryPending.value =
      emotePending.value =
        false;
    entryStatus.value = expressionStatus.value = attackStatus.value = '';
    attackJobs.clear();
    attackPending.value = false;
    presenceStatus.value = '正在進入大廳…';
    roomsStatus.value = '正在載入房間…';
    positionReset.value++;
  }
  function visibility() {
    if (document.hidden) {
      clearTimers();
      closeStream();
      queued = null;
      destination.value = null;
      connected.value = false;
      if (entryPending.value) entryStatus.value = '操作結果尚未確認，回到前景後請先查看目前房間。';
      for (const controller of controllers) controller.abort();
    } else {
      positionReset.value++;
      void sync();
      void refreshRooms();
    }
  }
  function refreshProfile() {
    expressionRevision++;
    expressionsJob = null;
    expressionsLoading.value = false;
    expressionsReady.value = false;
    expressions.value = [];
    expressionStatus.value = '';
    void sync();
  }
  watch(
    identity,
    () => {
      reset();
      if (identity.value) {
        void sync();
        void refreshRooms();
      }
    },
    { immediate: true, flush: 'sync' },
  );
  watch(entranceEffect, () => void sync());
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('online', visibility);
  window.addEventListener('profile-updated', refreshProfile);
  onScopeDispose(() => {
    disposed = true;
    reset();
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('online', visibility);
    window.removeEventListener('profile-updated', refreshProfile);
  });
  const interaction: InteractionSource = {
    snapshot: computed(() =>
      connected.value && snapshot.value
        ? {
            type: 'lobby',
            players: snapshot.value.visitors,
            pingContext: snapshot.value.pingContext,
          }
        : null,
    ),
    identity: computed(() => (identity.value ? identity.value + ':lobby' : '')),
    code: computed(() => '__LOBBY__'),
    request: (action, body, options) => {
      const query = body ? '' : '?' + new URLSearchParams(options?.query || {});
      return request(
        '/api/' + action + query,
        body ? { ...body, ...(action === 'pings' ? { code: '__LOBBY__' } : {}) } : undefined,
        options?.signal,
      );
    },
  };
  return {
    arenaCommand,
    arenaPending,
    arenaStatus,
    snapshot,
    snapshotAgeMs,
    speeches,
    showSpeech,
    rooms,
    expressions,
    connected,
    presenceStatus,
    roomsStatus,
    expressionStatus,
    entryStatus,
    roomsLoading,
    expressionsLoading,
    expressionsReady,
    entryPending,
    emotePending,
    teleportPending,
    positionReset,
    roomRevision,
    destination,
    interaction: markRaw(interaction),
    move,
    step,
    crossEdge,
    attack,
    attackPending,
    attackStatus,
    teleport,
    sync,
    refreshRooms,
    loadExpressions,
    emote,
    enter,
    resume,
  };
});
