import { ApiError } from './http';

export const WS_ROOM_ROUTES = new Set([
  'room-space',
  'social',
  'pings',
  'draw/stroke',
  'draw/command',
  'action',
  'telephone/draft',
  'bluff/caption',
]);

export function wsUrl(path: string): string {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}${path}`;
}

export class WsTransportUnavailable extends Error {
  constructor(message = '即時連線暫時不可用') {
    super(message);
    this.name = 'WsTransportUnavailable';
  }
}

export interface DrawStreamShim {
  readonly readyState: number;
  addEventListener: (type: string, listener: (event: MessageEvent<string> | Event) => void) => void;
  removeEventListener: (
    type: string,
    listener: (event: MessageEvent<string> | Event) => void,
  ) => void;
  close: () => void;
}

export interface RoomSocket {
  isOpen: () => boolean;
  sendRequest: (
    route: string,
    data: Record<string, unknown>,
    signal?: AbortSignal,
  ) => Promise<unknown>;
  createDrawStreamShim: () => DrawStreamShim;
  close: () => void;
}

export function createRoomSocket(
  code: string,
  handlers: {
    onOpen: () => void;
    onState: (data: unknown) => void;
    onHint: (kind: string) => void;
    onClose: (wasOpened: boolean) => void;
  },
): RoomSocket {
  const ws = new WebSocket(wsUrl('/api/room/ws?code=' + encodeURIComponent(code)));
  let opened = false,
    closed = false,
    seq = 0;
  const pending = new Map<
    number,
    {
      resolve: (value: unknown) => void;
      reject: (reason: unknown) => void;
      cleanup: () => void;
    }
  >();
  const drawListeners = new Set<(kind: string, data: unknown) => void>();
  const closeListeners = new Set<() => void>();

  function rejectAll(cause: Error) {
    for (const entry of pending.values()) {
      entry.cleanup();
      entry.reject(cause);
    }
    pending.clear();
  }

  ws.addEventListener('open', () => {
    if (closed) return;
    opened = true;
    handlers.onOpen();
  });

  ws.addEventListener('message', (event) => {
    if (closed || typeof event.data !== 'string') return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(event.data) as Record<string, unknown>;
    } catch {
      return;
    }
    const type = msg.t;
    if (type === 'state') {
      handlers.onState(msg.data);
    } else if (type === 'hint' && typeof msg.kind === 'string') {
      handlers.onHint(msg.kind);
    } else if (type === 'draw' && typeof msg.kind === 'string') {
      for (const listener of drawListeners) listener(msg.kind, msg.data);
    } else if (type === 'ack' && typeof msg.reqId === 'number') {
      const entry = pending.get(msg.reqId);
      if (!entry) return;
      pending.delete(msg.reqId);
      entry.cleanup();
      if (msg.ok === true) {
        entry.resolve(msg.data);
      } else {
        entry.reject(
          new ApiError(
            typeof msg.error === 'string' ? msg.error : '操作失敗',
            typeof msg.status === 'number' ? msg.status : 400,
            typeof msg.code === 'string' ? msg.code : 'REQUEST_FAILED',
          ),
        );
      }
    }
  });

  function handleEnd() {
    if (closed) return;
    closed = true;
    rejectAll(new WsTransportUnavailable());
    for (const listener of closeListeners) listener();
    closeListeners.clear();
    drawListeners.clear();
    handlers.onClose(opened);
  }

  ws.addEventListener('close', handleEnd);
  ws.addEventListener('error', handleEnd);

  function isOpen() {
    return !closed && ws.readyState === WebSocket.OPEN;
  }

  function sendRequest(
    route: string,
    data: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<unknown> {
    if (!isOpen()) return Promise.reject(new WsTransportUnavailable());
    if (signal?.aborted) {
      return Promise.reject(
        signal.reason instanceof Error
          ? signal.reason
          : new DOMException('Request aborted', 'AbortError'),
      );
    }
    const reqId = ++seq;
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        if (!pending.delete(reqId)) return;
        cleanup();
        reject(
          signal?.reason instanceof Error
            ? signal.reason
            : new DOMException('Request aborted', 'AbortError'),
        );
      };
      const timer = setTimeout(() => {
        if (!pending.delete(reqId)) return;
        cleanup();
        reject(new DOMException('送出結果尚未確認，請重試。', 'TimeoutError'));
      }, 10000);
      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      pending.set(reqId, { resolve, reject, cleanup });
      try {
        ws.send(JSON.stringify({ t: 'req', reqId, route, data }));
      } catch {
        pending.delete(reqId);
        cleanup();
        reject(new WsTransportUnavailable());
      }
    });
  }

  function createDrawStreamShim(): DrawStreamShim {
    const listeners = new Map<string, Set<(event: MessageEvent<string> | Event) => void>>();
    let shimClosed = false;
    const emit = (type: string, event: MessageEvent<string> | Event) => {
      if (shimClosed) return;
      for (const fn of listeners.get(type) || []) fn(event);
    };
    const onDraw = (kind: string, data: unknown) => {
      emit(kind, new MessageEvent(kind, { data: JSON.stringify(data) }));
    };
    const onWsClose = () => {
      if (shimClosed) return;
      shimClosed = true;
      emit('error', new Event('error'));
    };
    drawListeners.add(onDraw);
    closeListeners.add(onWsClose);
    queueMicrotask(() => {
      if (!shimClosed && isOpen()) emit('open', new Event('open'));
    });
    return {
      get readyState() {
        return shimClosed || closed ? 2 : isOpen() ? 1 : 0;
      },
      addEventListener(type, listener) {
        let set = listeners.get(type);
        if (!set) {
          set = new Set();
          listeners.set(type, set);
        }
        set.add(listener);
      },
      removeEventListener(type, listener) {
        listeners.get(type)?.delete(listener);
      },
      close() {
        if (shimClosed) return;
        shimClosed = true;
        drawListeners.delete(onDraw);
        closeListeners.delete(onWsClose);
        listeners.clear();
      },
    };
  }

  function close() {
    if (closed) return;
    closed = true;
    rejectAll(new WsTransportUnavailable());
    drawListeners.clear();
    closeListeners.clear();
    try {
      ws.close(1000, 'Closed');
    } catch {
      /* ignore */
    }
  }

  return { isOpen, sendRequest, createDrawStreamShim, close };
}
