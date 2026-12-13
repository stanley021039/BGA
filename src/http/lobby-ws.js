'use strict';
const { WebSocketServer, WebSocket } = require('ws');
const { HttpError } = require('./errors');
const { diffLobbyView, isLobbyActive } = require('../rooms/lobby-delta');

// Bidirectional WebSocket hub for lobby / arena / training real-time sync.
// Features:
//  - Strict Origin + existing session Cookie authentication on HTTP upgrade
//  - Scoped channels (lobby:main, arena:<roomId>, training:<userId>)
//  - Lossless static/dynamic delta sync with full-snapshot resync on demand
//  - Dynamic tick pacing (80ms active / 300ms idle) + trailing coalesce
//  - Per-connection backpressure pacing via ws.bufferedAmount (graceful degrade)

const MAX_PAYLOAD_BYTES = 8192;
const HEARTBEAT_MS = 15000;
const SWEEP_MS = 250;
const ACTIVE_GAP_MS = 80;
const IDLE_GAP_MS = 300;
const AUTH_RECHECK_MS = 5000;
const BP_TIER1_BYTES = 16 * 1024;
const BP_TIER2_BYTES = 64 * 1024;
const BP_TIER3_BYTES = 256 * 1024;
const BP_STALL_CLOSE_MS = 10000;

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

function createLobbyWs({
  publicUrl = '',
  authenticate,
  resolveScope,
  project,
  handleAction,
  rateLimitUpgrade = () => {},
  roomLimit = 500,
  userLimit = 3,
  activeGapMs = ACTIVE_GAP_MS,
  idleGapMs = IDLE_GAP_MS,
  sweepMs = SWEEP_MS,
  heartbeatMs = HEARTBEAT_MS,
} = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES });
  const entries = new Set();
  const pendingScopes = new Set();
  let flushScheduled = false;
  let closed = false;
  let sweepTimer = null;
  let heartbeatTimer = null;

  function backpressureGapMs(entry, now) {
    const ba = entry.ws.bufferedAmount || 0;
    if (ba > BP_TIER3_BYTES) {
      if (!entry.stalledSince) entry.stalledSince = now;
      else if (now - entry.stalledSince >= BP_STALL_CLOSE_MS) {
        entry.close(1013, 'Backpressure stall');
        return Infinity;
      }
      return 800;
    }
    entry.stalledSince = 0;
    if (ba > BP_TIER2_BYTES) return 400;
    if (ba > BP_TIER1_BYTES) return 200;
    return 0;
  }

  function effectiveGapMs(entry, now) {
    const base = entry.active ? activeGapMs : idleGapMs;
    return Math.max(base, backpressureGapMs(entry, now));
  }

  function sendJson(entry, payload) {
    if (entry.closed || entry.ws.readyState !== WebSocket.OPEN) return false;
    try {
      entry.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      entry.close(1011, 'Send failed');
      return false;
    }
  }

  function clearTrailing(entry) {
    if (entry.trailingTimer) {
      clearTimeout(entry.trailingTimer);
      entry.trailingTimer = null;
    }
  }

  function scheduleTrailing(entry, delayMs) {
    if (entry.closed || entry.trailingTimer) return;
    entry.trailingTimer = setTimeout(
      () => {
        entry.trailingTimer = null;
        if (!entry.closed) deliver(entry, true);
      },
      Math.max(1, delayMs),
    );
    entry.trailingTimer.unref?.();
  }

  function deliver(entry, forceNow = false) {
    if (entry.closed || entry.ws.readyState !== WebSocket.OPEN) return;
    const now = Date.now();
    if (!entry.user || !entry.authAt || now - entry.authAt >= AUTH_RECHECK_MS) {
      const user = authenticate(entry.req);
      if (!user) {
        entry.close(4401, 'Unauthorized');
        return;
      }
      entry.user = user;
      entry.authAt = now;
    }
    const gap = effectiveGapMs(entry, now);
    if (!Number.isFinite(gap)) return;
    const elapsed = now - entry.sentAt;
    if (!forceNow && entry.sentAt > 0 && elapsed < gap) {
      scheduleTrailing(entry, gap - elapsed);
      return;
    }
    clearTrailing(entry);

    let view;
    try {
      view = project(entry);
    } catch {
      entry.close(1011, 'Projection failed');
      return;
    }
    if (!view) return;
    entry.active = isLobbyActive(view);

    if (!entry.lastView) {
      entry.seq += 1;
      if (sendJson(entry, { t: 'full', seq: entry.seq, v: view })) {
        entry.lastView = view;
        entry.sentAt = now;
      }
      return;
    }

    const delta = diffLobbyView(entry.lastView, view);
    if (!delta) return;
    const base = entry.seq;
    entry.seq += 1;
    if (sendJson(entry, { t: 'delta', seq: entry.seq, base, ...delta })) {
      entry.lastView = view;
      entry.sentAt = now;
    }
  }

  function flush() {
    flushScheduled = false;
    const scopes = [...pendingScopes];
    pendingScopes.clear();
    const notifyAll = scopes.includes('*');
    for (const entry of [...entries]) {
      if (entry.closed) continue;
      if (notifyAll) {
        deliver(entry);
      } else {
        const currentScope = resolveScope ? resolveScope(entry) : entry.scope;
        entry.scope = currentScope;
        if (scopes.includes(currentScope)) deliver(entry);
      }
    }
  }

  function notify(scope = '*') {
    if (closed || !entries.size) return;
    pendingScopes.add(scope || '*');
    if (!flushScheduled) {
      flushScheduled = true;
      setImmediate(flush);
    }
  }

  function startTimers() {
    if (!sweepTimer) {
      sweepTimer = setInterval(() => {
        for (const entry of [...entries]) {
          if (!entry.closed) deliver(entry);
        }
      }, sweepMs);
      sweepTimer.unref?.();
    }
    if (!heartbeatTimer) {
      heartbeatTimer = setInterval(() => {
        for (const entry of [...entries]) {
          if (entry.closed) continue;
          if (!entry.alive) {
            entry.close(4408, 'Heartbeat timeout', true);
            continue;
          }
          entry.alive = false;
          try {
            entry.ws.ping();
          } catch {
            entry.close(1011, 'Ping failed', true);
          }
        }
      }, heartbeatMs);
      heartbeatTimer.unref?.();
    }
  }

  function stopTimers() {
    if (sweepTimer) {
      clearInterval(sweepTimer);
      sweepTimer = null;
    }
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function onMessage(entry, raw) {
    if (entry.closed) return;
    entry.alive = true;
    let msg;
    try {
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      msg = JSON.parse(text);
    } catch {
      sendJson(entry, { t: 'err', code: 'INVALID_JSON', message: '指令格式無效' });
      return;
    }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
      sendJson(entry, { t: 'err', code: 'INVALID_MESSAGE', message: '指令格式無效' });
      return;
    }

    const type = msg.t;
    const id = msg.id;

    if (type === 'ping') {
      sendJson(entry, { t: 'pong', c: msg.c, s: Date.now() });
      return;
    }
    if (type === 'resync') {
      entry.lastView = null;
      deliver(entry, true);
      return;
    }

    const user = authenticate(entry.req);
    if (!user) {
      entry.close(4401, 'Unauthorized');
      return;
    }
    entry.user = user;

    if (!['move', 'step', 'attack', 'teleport'].includes(type)) {
      sendJson(entry, { t: 'err', id, code: 'UNKNOWN_ACTION', message: '不支援的即時指令' });
      return;
    }

    try {
      handleAction(entry, msg);
      const scope = resolveScope ? resolveScope(entry) : '*';
      entry.scope = scope;
      if (id !== undefined) sendJson(entry, { t: 'ack', id });
      // Deliver updated state immediately to sender and notify peers in same scope
      deliver(entry, true);
      notify(scope);
    } catch (error) {
      if (error instanceof HttpError) {
        sendJson(entry, {
          t: 'err',
          id,
          status: error.status,
          code: error.code,
          message: error.message,
        });
      } else {
        sendJson(entry, {
          t: 'err',
          id,
          status: 500,
          code: 'INTERNAL_ERROR',
          message: '操作失敗，請稍後再試',
        });
      }
    }
  }

  function handleUpgrade(req, socket, head) {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return rejectUpgrade(socket, 400, 'Bad Request');
    }
    if (url.pathname !== '/api/lobby/ws') return false;
    if (closed) return rejectUpgrade(socket, 503, 'Service Unavailable');

    if (!allowedOrigin(req, publicUrl)) return rejectUpgrade(socket, 403, 'Forbidden');

    const user = authenticate(req);
    if (!user) return rejectUpgrade(socket, 401, 'Unauthorized');

    try {
      rateLimitUpgrade(user);
    } catch {
      return rejectUpgrade(socket, 429, 'Too Many Requests');
    }

    if (entries.size >= roomLimit) return rejectUpgrade(socket, 429, 'Too Many Requests');
    let userCount = 0;
    for (const e of entries) if (e.userId === user.id) userCount++;
    if (userCount >= userLimit) return rejectUpgrade(socket, 429, 'Too Many Requests');

    const context = {
      entrance: url.searchParams.get('entrance') || 'classic',
      arena: url.searchParams.has('arena'),
      training: url.searchParams.has('training'),
    };

    wss.handleUpgrade(req, socket, head, (ws) => {
      const entry = {
        req,
        ws,
        user,
        userId: user.id,
        context,
        scope: 'lobby:main',
        seq: 0,
        lastView: null,
        sentAt: 0,
        active: false,
        alive: true,
        stalledSince: 0,
        trailingTimer: null,
        closed: false,
        close(code = 1000, reason = '', terminate = false) {
          if (entry.closed) return;
          entry.closed = true;
          clearTrailing(entry);
          entries.delete(entry);
          if (!entries.size) stopTimers();
          try {
            if (terminate) ws.terminate();
            else if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)
              ws.close(code, reason);
          } catch {
            /* already closed */
          }
        },
      };
      entry.scope = resolveScope ? resolveScope(entry) : 'lobby:main';
      entries.add(entry);
      startTimers();

      ws.on('pong', () => {
        entry.alive = true;
      });
      ws.on('message', (raw) => onMessage(entry, raw));
      ws.on('close', () => entry.close(1000, '', false));
      ws.on('error', () => entry.close(1011, '', true));

      // Send initial full snapshot immediately and notify peers of arrival
      deliver(entry, true);
      notify(entry.scope);
    });
    return true;
  }

  function close() {
    closed = true;
    stopTimers();
    pendingScopes.clear();
    for (const entry of [...entries]) entry.close(1001, 'Server shutting down', true);
    return new Promise((resolve) => wss.close(() => resolve()));
  }

  return {
    handleUpgrade,
    notify,
    close,
    connectionCount: () => entries.size,
  };
}

module.exports = { createLobbyWs, allowedOrigin };
