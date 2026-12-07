'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { WebSocket } = require('ws');
const { createAuth } = require('../src/auth');
const { applyLobbyDelta } = require('../src/rooms/lobby-delta');
const { appFixture } = require('./helpers/app-fixture.cjs');

async function setup(t) {
  const { base } = await appFixture(t, {
    seed: (db) => createAuth(db).bootstrap('ws_owner', 'test-password-123'),
  });
  const wsBase = base.replace(/^http/, 'ws');

  async function request(route, { method = 'GET', cookie, body } = {}) {
    const res = await fetch(base + route, {
      method,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
    });
    return {
      status: res.status,
      body: await res.json(),
      cookie: res.headers.get('set-cookie')?.split(';')[0],
    };
  }

  const owner = await request('/api/auth/login', {
    method: 'POST',
    body: { username: 'ws_owner', password: 'test-password-123' },
  });
  assert.equal(owner.status, 200);
  return { base, wsBase, request, owner };
}

function connectWs(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers });
    const queue = [];
    const waiters = [];
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString('utf8'));
      if (waiters.length) waiters.shift()(msg);
      else queue.push(msg);
    });
    ws.nextMessage = (timeoutMs = 3000) =>
      new Promise((res, rej) => {
        if (queue.length) return res(queue.shift());
        const timer = setTimeout(() => rej(new Error('WS message timeout')), timeoutMs);
        waiters.push((msg) => {
          clearTimeout(timer);
          res(msg);
        });
      });
    ws.once('open', () => resolve(ws));
    ws.once('unexpected-response', (_req, res) => {
      const err = new Error(`Unexpected status ${res.statusCode}`);
      err.statusCode = res.statusCode;
      reject(err);
    });
    ws.once('error', reject);
  });
}

test('WebSocket upgrade rejects cross-origin and unauthenticated requests', async (t) => {
  const { base, wsBase, owner } = await setup(t);

  await assert.rejects(
    () =>
      connectWs(wsBase + '/api/lobby/ws', { Origin: 'https://evil.example', Cookie: owner.cookie }),
    (err) => err.statusCode === 403,
  );

  await assert.rejects(
    () => connectWs(wsBase + '/api/lobby/ws', { Origin: base }),
    (err) => err.statusCode === 401,
  );
});

test('WebSocket delivers initial full snapshot, bidirectional move delta, ping/pong, and resync', async (t) => {
  const { base, wsBase, owner } = await setup(t);
  const ws = await connectWs(wsBase + '/api/lobby/ws?entrance=classic', {
    Origin: base,
    Cookie: owner.cookie,
  });
  t.after(() => ws.close());

  const first = await ws.nextMessage();
  assert.equal(first.t, 'full');
  assert.equal(first.seq, 1);
  assert.ok(first.v.selfId);
  assert.ok(Array.isArray(first.v.visitors));
  let state = first.v;
  let seq = first.seq;

  // Ping / pong clock sample
  ws.send(JSON.stringify({ t: 'ping', c: 12345 }));
  const pong = await ws.nextMessage();
  assert.equal(pong.t, 'pong');
  assert.equal(pong.c, 12345);
  assert.equal(typeof pong.s, 'number');

  // Bidirectional move triggers ack + delta
  ws.send(JSON.stringify({ t: 'move', id: 7, x: 75, y: 40 }));
  let acked = false;
  let gotDelta = false;
  for (let i = 0; i < 6 && (!acked || !gotDelta); i++) {
    const msg = await ws.nextMessage();
    if (msg.t === 'ack' && msg.id === 7) acked = true;
    if (msg.t === 'delta') {
      assert.equal(msg.base, seq);
      state = applyLobbyDelta(state, msg);
      seq = msg.seq;
      gotDelta = true;
    }
  }
  assert.equal(acked, true);
  assert.equal(gotDelta, true);
  const me = state.visitors.find((v) => v.id === state.selfId);
  assert.ok(me);
  assert.equal(me.targetX, 75);
  assert.equal(me.targetY, 40);

  // Explicit resync returns fresh full snapshot
  ws.send(JSON.stringify({ t: 'resync' }));
  let resynced = false;
  for (let i = 0; i < 5 && !resynced; i++) {
    const msg = await ws.nextMessage();
    if (msg.t === 'full') {
      assert.ok(msg.seq > seq);
      resynced = true;
    }
  }
  assert.equal(resynced, true);
});

test('WebSocket broadcasts peer movement across two connected clients in the same lobby', async (t) => {
  const { base, wsBase, request, owner } = await setup(t);
  const invite = await request('/api/admin/invites', {
    method: 'POST',
    cookie: owner.cookie,
    body: {},
  });
  const peer = await request('/api/auth/register', {
    method: 'POST',
    body: {
      username: 'ws_peer',
      password: 'test-password-123',
      confirmPassword: 'test-password-123',
      invite: invite.body.code,
    },
  });
  assert.equal(peer.status, 200);

  const ws1 = await connectWs(wsBase + '/api/lobby/ws', { Origin: base, Cookie: owner.cookie });
  const ws2 = await connectWs(wsBase + '/api/lobby/ws', { Origin: base, Cookie: peer.cookie });
  t.after(() => {
    ws1.close();
    ws2.close();
  });

  let state1 = (await ws1.nextMessage()).v;
  let state2 = (await ws2.nextMessage()).v;

  ws2.send(JSON.stringify({ t: 'move', id: 1, x: 82, y: 28 }));

  let seenOnClient1 = false;
  const deadline = Date.now() + 2000;
  while (!seenOnClient1 && Date.now() < deadline) {
    const msg = await ws1.nextMessage(1500);
    if (msg.t === 'full') state1 = msg.v;
    else if (msg.t === 'delta') state1 = applyLobbyDelta(state1, msg);
    const peerVis = state1.visitors.find((v) => v.id === state2.selfId);
    if (peerVis && peerVis.targetX === 82 && peerVis.targetY === 28) seenOnClient1 = true;
  }
  assert.equal(seenOnClient1, true);
});
