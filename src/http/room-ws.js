'use strict';
const { WebSocketServer, WebSocket } = require('ws');
const { HttpError } = require('./errors');

// Bidirectional WebSocket hub for real-time player interactions:
//  - /api/pings/ws?code=<CODE|__LOBBY__>: instant Ping broadcast + send (incl. custom voice)
//  - /api/room/ws?code=<CODE>: unified room state push, draw stroke stream, and low-latency RPC
//    for room-space movement/skills, social (barrage/chat/emoji/expression), draw strokes/commands,
//    party drafts/captions, pings, and in-game actions.

const PING_MAX_PAYLOAD = 16 * 1024;
const ROOM_MAX_PAYLOAD = 256 * 1024;
const HEARTBEAT_MS = 15000;
const AUTH_RECHECK_MS = 5000;
const BP_CLOSE_BYTES = 512 * 1024;

function normalizeOrigin(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

function allowedOrigin(req, publicUrl) {
  const origin = normalizeOrigin(req.headers.origin);
  if (!origin) return false;
  const configured = normalizeOrigin(publicUrl);
  if (configured && origin === configured) return true;
  const host = req.headers.host;
  if (!host) return false;
  return origin === `http://${host}` || origin === `https://${host}`;
}

function rejectUpgrade(socket, status, message) {
  try {
    socket.write(`HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  } catch {
    /* ignore broken socket */
  }
  socket.destroy();
}

function errorPayload(error) {
  if (error instanceof HttpError) {
    return { status: error.status, code: error.code, error: error.message };
  }
  const status = Number.isInteger(error?.status) ? error.status : 400;
  const code = typeof error?.code === 'string' && error.code ? error.code : 'REQUEST_FAILED';
  const message = error instanceof Error ? error.message : '操作失敗';
  return { status, code, error: message };
}

function sendFrame(ws, obj) {
  if (ws.readyState !== WebSocket.OPEN) return false;
  if ((ws.bufferedAmount || 0) > BP_CLOSE_BYTES) return false;
  try {
    ws.send(JSON.stringify(obj));
    return true;
  } catch {
    return false;
  }
}

function createRoomWs({
  publicUrl = '',
  authenticate,
  rateLimitUpgrade = () => {},
  resolvePingTarget,
  subscribePing,
  pingContext,
  postPing,
  resolveRoomTarget,
  subscribeRoom,
  subscribeDraw,
  handleRoomRequest,
  heartbeatMs = HEARTBEAT_MS,
} = {}) {
  const pingWss = new WebSocketServer({ noServer: true, maxPayload: PING_MAX_PAYLOAD });
  const roomWss = new WebSocketServer({ noServer: true, maxPayload: ROOM_MAX_PAYLOAD });
  const entries = new Set();
  let closed = false;
  let heartbeatTimer = null;

  function ensureHeartbeat() {
    if (heartbeatTimer || closed) return;
    heartbeatTimer = setInterval(() => {
      for (const entry of [...entries]) {
        if (entry.closed || entry.ws.readyState !== WebSocket.OPEN) {
          entry.close(1001, 'Closed');
          continue;
        }
        if (!entry.alive) {
          entry.close(1001, 'Heartbeat timeout');
          continue;
        }
        if (!entry.verifyAuth()) {
          entry.close(1008, 'Session expired');
          continue;
        }
        entry.alive = false;
        try {
          entry.ws.ping();
        } catch {
          entry.close(1001, 'Ping failed');
        }
      }
    }, heartbeatMs);
    heartbeatTimer.unref?.();
  }

  function stopHeartbeatIfEmpty() {
    if (!entries.size && heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function attachCommon(ws, req, user, onCleanup) {
    let lastAuthAt = Date.now();
    const entry = {
      ws,
      req,
      user,
      alive: true,
      closed: false,
      verifyAuth() {
        const now = Date.now();
        if (now - lastAuthAt < AUTH_RECHECK_MS) return true;
        lastAuthAt = now;
        const fresh = authenticate(req);
        if (!fresh || fresh.id !== user.id) return false;
        entry.user = fresh;
        return true;
      },
      close(code = 1000, reason = '') {
        if (entry.closed) return;
        entry.closed = true;
        entries.delete(entry);
        stopHeartbeatIfEmpty();
        try {
          onCleanup();
        } catch {
          /* ignore */
        }
        try {
          if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
            ws.close(code, reason);
          }
        } catch {
          /* ignore */
        }
      },
    };
    entries.add(entry);
    ensureHeartbeat();
    ws.on('pong', () => {
      entry.alive = true;
    });
    ws.on('close', () => entry.close());
    ws.on('error', () => entry.close(1011, 'Socket error'));
    return entry;
  }

  function attachPingSocket(ws, req, user, target) {
    let unsubscribe = () => {};
    const entry = attachCommon(ws, req, user, () => unsubscribe());
    const client = {
      userId: user.id,
      send(kind, payload) {
        if (entry.closed) return;
        if (!sendFrame(ws, { t: kind, ...payload })) entry.close(1013, 'Backpressure');
      },
      close() {
        entry.close(1000, 'Room closed');
      },
    };
    try {
      unsubscribe = subscribePing(target.room, client);
    } catch (error) {
      sendFrame(ws, { t: 'error', ...errorPayload(error) });
      entry.close(1008, 'Stream limit');
      return;
    }
    sendFrame(ws, { t: 'ready', ...pingContext(target.room) });
    ws.on('message', (raw) => {
      entry.alive = true;
      if (entry.closed) return;
      if (!entry.verifyAuth()) return entry.close(1008, 'Unauthorized');
      let msg;
      try {
        msg = JSON.parse(typeof raw === 'string' ? raw : raw.toString('utf8'));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'ping') {
        const reqId = msg.reqId;
        try {
          const freshTarget = resolvePingTarget(req, entry.user, target.code);
          if (!freshTarget) throw new HttpError(404, 'ROOM_NOT_FOUND', '找不到房間或已離席');
          const result = postPing({
            user: entry.user,
            room: freshTarget.room,
            playerId: freshTarget.playerId,
            pingLobby: freshTarget.pingLobby,
            data: msg.data && typeof msg.data === 'object' ? msg.data : {},
          });
          if (reqId !== undefined) sendFrame(ws, { t: 'ack', reqId, ok: true, data: result });
        } catch (error) {
          if (reqId !== undefined)
            sendFrame(ws, { t: 'ack', reqId, ok: false, ...errorPayload(error) });
        }
      }
    });
  }

  function attachRoomSocket(ws, req, user, target) {
    let stateEntry = null;
    let unsubDraw = () => {};
    const entry = attachCommon(ws, req, user, () => {
      unsubDraw();
      stateEntry?.close();
    });

    const sendJson = (kind, payload) => {
      if (entry.closed) return false;
      if (kind === 'state') return sendFrame(ws, { t: 'state', data: payload });
      if (kind === 'hint') return sendFrame(ws, { t: 'hint', kind: payload.kind });
      if (kind === 'heartbeat') return sendFrame(ws, { t: 'hb' });
      return sendFrame(ws, { t: kind, data: payload });
    };

    stateEntry = subscribeRoom(target.room, {
      req,
      user,
      playerId: target.playerId,
      sendJson,
      closeSocket: () => entry.close(1000, 'Room stream closed'),
    });
    if (!stateEntry) {
      sendFrame(ws, {
        t: 'error',
        status: 429,
        code: 'STREAM_LIMIT',
        error: '房間連線太多，請關閉舊分頁',
      });
      entry.close(1008, 'Stream limit');
      return;
    }

    if (typeof subscribeDraw === 'function') {
      unsubDraw = subscribeDraw(target.code, {
        userId: user.id,
        sendDraw(kind, payload) {
          if (!entry.closed) sendFrame(ws, { t: 'draw', kind, data: payload });
        },
        close() {
          /* Draw stream end does not force-close room WS */
        },
      });
    }

    sendFrame(ws, { t: 'ready', code: target.code });

    ws.on('message', (raw) => {
      entry.alive = true;
      if (entry.closed) return;
      if (!entry.verifyAuth()) return entry.close(1008, 'Unauthorized');
      let msg;
      try {
        msg = JSON.parse(typeof raw === 'string' ? raw : raw.toString('utf8'));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'req') {
        const reqId = msg.reqId;
        const route = typeof msg.route === 'string' ? msg.route : '';
        const data = msg.data && typeof msg.data === 'object' ? msg.data : {};
        try {
          const result = handleRoomRequest({
            req,
            user: entry.user,
            code: target.code,
            route,
            data,
          });
          if (reqId !== undefined) sendFrame(ws, { t: 'ack', reqId, ok: true, data: result });
        } catch (error) {
          if (reqId !== undefined)
            sendFrame(ws, { t: 'ack', reqId, ok: false, ...errorPayload(error) });
        }
      }
    });
  }

  function handleUpgrade(req, socket, head) {
    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      return false;
    }
    const isPing = url.pathname === '/api/pings/ws';
    const isRoom = url.pathname === '/api/room/ws';
    if (!isPing && !isRoom) return false;
    if (closed) {
      rejectUpgrade(socket, 503, 'Service Unavailable');
      return true;
    }
    if (!allowedOrigin(req, publicUrl)) {
      rejectUpgrade(socket, 403, 'Forbidden');
      return true;
    }
    const user = authenticate(req);
    if (!user) {
      rejectUpgrade(socket, 401, 'Unauthorized');
      return true;
    }
    try {
      rateLimitUpgrade(user);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 429;
      rejectUpgrade(socket, status, 'Too Many Requests');
      return true;
    }
    const code = String(url.searchParams.get('code') || '').toUpperCase();
    if (!code) {
      rejectUpgrade(socket, 400, 'Bad Request');
      return true;
    }
    if (isPing) {
      let target;
      try {
        target = resolvePingTarget(req, user, code);
      } catch (error) {
        const status = error instanceof HttpError ? error.status : 403;
        rejectUpgrade(socket, status, 'Forbidden');
        return true;
      }
      if (!target) {
        rejectUpgrade(socket, 404, 'Not Found');
        return true;
      }
      pingWss.handleUpgrade(req, socket, head, (ws) => attachPingSocket(ws, req, user, target));
      return true;
    }
    let target;
    try {
      target = resolveRoomTarget(req, user, code);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 403;
      rejectUpgrade(socket, status, 'Forbidden');
      return true;
    }
    if (!target) {
      rejectUpgrade(socket, 404, 'Not Found');
      return true;
    }
    roomWss.handleUpgrade(req, socket, head, (ws) => attachRoomSocket(ws, req, user, target));
    return true;
  }

  function close() {
    closed = true;
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    for (const entry of [...entries]) entry.close(1001, 'Server shutting down');
    try {
      pingWss.close();
      roomWss.close();
    } catch {
      /* ignore */
    }
  }

  return { handleUpgrade, close };
}

module.exports = { createRoomWs };
