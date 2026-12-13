'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { WebSocket } = require('ws');
const { appFixture } = require('./helpers/app-fixture.cjs');
const { createAuth } = require('../src/auth');
const { openDatabase } = require('../src/db');
const { setExpressionSound } = require('../src/profiles/sounds');

function openWs(url, cookie, origin) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, {
      headers: {
        Origin: origin,
        ...(cookie ? { Cookie: cookie } : {}),
      },
    });
    const queue = [];
    const waiters = [];
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString('utf8'));
      if (waiters.length) waiters.shift()(msg);
      else queue.push(msg);
    });
    const nextMessage = (predicate = () => true, timeoutMs = 4000) =>
      new Promise((res, rej) => {
        const idx = queue.findIndex(predicate);
        if (idx !== -1) return res(queue.splice(idx, 1)[0]);
        const timer = setTimeout(() => rej(new Error('WS message timeout')), timeoutMs);
        const onMsg = (msg) => {
          if (predicate(msg)) {
            clearTimeout(timer);
            res(msg);
          } else {
            queue.push(msg);
            waiters.push(onMsg);
          }
        };
        waiters.push(onMsg);
      });
    ws.once('open', () => resolve({ ws, nextMessage }));
    ws.once('error', reject);
    ws.once('unexpected-response', (_req, res) => reject(new Error('HTTP ' + res.statusCode)));
  });
}

test('pings WebSocket broadcasts pings and custom ping voice to all room members and rejects invalid origin/auth', async (t) => {
  const f = await appFixture(t, {
    seed: (db) => createAuth(db).bootstrap('ws_host', 'synthetic-password'),
  });
  const call = async (cookie, route, body) => {
    const res = await fetch(f.base + '/api/' + route, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json();
    assert.equal(res.status, 200, route + ' ' + JSON.stringify(data));
    return { data, cookie: res.headers.get('set-cookie')?.split(';')[0] || cookie };
  };
  const host = await call(null, 'auth/login', {
    username: 'ws_host',
    password: 'synthetic-password',
  });
  const invite = (await call(host.cookie, 'admin/invites', {})).data.code;
  const peer = await call(null, 'auth/register', {
    username: 'ws_peer',
    password: 'synthetic-password',
    confirmPassword: 'synthetic-password',
    invite,
  });

  // Upload private custom character sound for host and assign to ping
  const db = openDatabase(f.config.dbFile);
  let soundUrl;
  try {
    const hostRow = db.prepare('SELECT id FROM users WHERE username=?').get('ws_host');
    const charId = randomUUID();
    db.prepare(
      'INSERT INTO player_characters(id,owner_id,name,shared,created_at) VALUES(?,?,?,0,?)',
    ).run(charId, hostRow.id, 'WsVoice', new Date().toISOString());
    for (const expr of ['neutral', 'happy'])
      db.prepare(
        'INSERT INTO character_images(character_id,expression,mime,bytes) VALUES(?,?,?,?)',
      ).run(charId, expr, 'image/png', Buffer.from('synthetic'));
    const wav = Buffer.alloc(44 + 480);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(24000, 24);
    wav.writeUInt32LE(48000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(480, 40);
    soundUrl = setExpressionSound(db, hostRow.id, charId, 'happy', {
      base64: wav.toString('base64'),
    }).url;
  } finally {
    db.close();
  }
  const curPref = (await call(host.cookie, 'profile/settings')).data;
  await call(host.cookie, 'profile/settings', {
    ...curPref,
    pings: { ...(curPref.pings || {}), ping: { sound: { url: soundUrl } } },
  });

  const { code } = (await call(host.cookie, 'create', { type: 'poker' })).data;
  await call(peer.cookie, 'join', { code });
  const wsBase = f.base.replace(/^http:/, 'ws:');

  // Reject unauthenticated and cross-origin WS upgrades
  await assert.rejects(openWs(`${wsBase}/api/pings/ws?code=${code}`, null, f.base), /HTTP 401/);
  await assert.rejects(
    openWs(`${wsBase}/api/pings/ws?code=${code}`, host.cookie, 'https://evil.example'),
    /HTTP 403/,
  );

  // Connect both host and peer over /api/pings/ws
  const hWs = await openWs(`${wsBase}/api/pings/ws?code=${code}`, host.cookie, f.base);
  const pWs = await openWs(`${wsBase}/api/pings/ws?code=${code}`, peer.cookie, f.base);
  t.after(() => {
    hWs.ws.close();
    pWs.ws.close();
  });

  const hReady = await hWs.nextMessage((m) => m.t === 'ready');
  const pReady = await pWs.nextMessage((m) => m.t === 'ready');
  assert.equal(hReady.roomInstanceId, pReady.roomInstanceId);

  const state = (await call(host.cookie, 'state?code=' + code)).data;
  hWs.ws.send(
    JSON.stringify({
      t: 'ping',
      reqId: 1,
      data: {
        type: 'ping',
        requestId: randomUUID(),
        roomInstanceId: hReady.roomInstanceId,
        scene: hReady.scene,
        target: { kind: 'element', key: 'player:' + state.me, x: 0.5, y: 0.5 },
      },
    }),
  );

  const ack = await hWs.nextMessage((m) => m.t === 'ack' && m.reqId === 1);
  assert.equal(ack.ok, true);
  assert.ok(ack.data.event.sound?.url?.startsWith(soundUrl));

  const peerPing = await pWs.nextMessage((m) => m.t === 'ping');
  assert.equal(peerPing.event.id, ack.data.event.id);
  assert.ok(peerPing.event.sound?.url?.startsWith(soundUrl));

  // Peer can fetch host private custom sound URL
  const audioRes = await fetch(f.base + peerPing.event.sound.url, {
    headers: { Cookie: peer.cookie },
  });
  assert.equal(audioRes.status, 200);
});

test('room WebSocket handles state pushes, social barrage, room-space move, and real-time draw strokes', async (t) => {
  const f = await appFixture(t, {
    seed: (db) => createAuth(db).bootstrap('roomws_host', 'synthetic-password'),
  });
  const call = async (cookie, route, body) => {
    const res = await fetch(f.base + '/api/' + route, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json();
    assert.equal(res.status, 200, route + ' ' + JSON.stringify(data));
    return { data, cookie: res.headers.get('set-cookie')?.split(';')[0] || cookie };
  };
  const host = await call(null, 'auth/login', {
    username: 'roomws_host',
    password: 'synthetic-password',
  });
  const invite = (await call(host.cookie, 'admin/invites', {})).data.code;
  const peer = await call(null, 'auth/register', {
    username: 'roomws_peer',
    password: 'synthetic-password',
    confirmPassword: 'synthetic-password',
    invite,
  });

  const { code } = (await call(host.cookie, 'create', { type: 'draw', playMode: 'classic' })).data;
  await call(peer.cookie, 'join', { code });
  const wsBase = f.base.replace(/^http:/, 'ws:');

  const hWs = await openWs(`${wsBase}/api/room/ws?code=${code}`, host.cookie, f.base);
  const pWs = await openWs(`${wsBase}/api/room/ws?code=${code}`, peer.cookie, f.base);
  t.after(() => {
    hWs.ws.close();
    pWs.ws.close();
  });

  const hInit = await hWs.nextMessage((m) => m.t === 'state');
  await pWs.nextMessage((m) => m.t === 'state');
  assert.equal(hInit.data.code, code);

  // 1. Send social barrage over Room WS
  hWs.ws.send(
    JSON.stringify({
      t: 'req',
      reqId: 10,
      route: 'social',
      data: { code, kind: 'barrage', message: 'WS 極速彈幕測試！' },
    }),
  );
  const barrageAck = await hWs.nextMessage((m) => m.t === 'ack' && m.reqId === 10);
  assert.equal(barrageAck.ok, true);
  const peerState = await pWs.nextMessage(
    (m) => m.t === 'state' && JSON.stringify(m.data.barrages || []).includes('WS 極速彈幕測試！'),
  );
  assert.ok(peerState);

  // 2. Send room-space move over Room WS
  hWs.ws.send(
    JSON.stringify({
      t: 'req',
      reqId: 11,
      route: 'room-space',
      data: { code, x: 0.42, y: 0.58 },
    }),
  );
  const moveAck = await hWs.nextMessage((m) => m.t === 'ack' && m.reqId === 11);
  assert.equal(moveAck.ok, true);

  // 3. Start draw game, choose word over WS action, send draw/stroke over WS, verify peer gets draw push!
  await call(host.cookie, 'start', { code });
  let drawerWs = hWs,
    guesserWs = pWs,
    drawerCookie = host.cookie;
  for (const [c, w, other] of [
    [host.cookie, hWs, pWs],
    [peer.cookie, pWs, hWs],
  ]) {
    const s = (await call(c, 'state?code=' + code)).data;
    if (s.candidates?.length) {
      drawerWs = w;
      guesserWs = other;
      drawerCookie = c;
      drawerWs.ws.send(
        JSON.stringify({
          t: 'req',
          reqId: 12,
          route: 'action',
          data: { code, action: 'choose', questionId: s.candidates[0].id },
        }),
      );
      const chooseAck = await drawerWs.nextMessage((m) => m.t === 'ack' && m.reqId === 12);
      assert.equal(chooseAck.ok, true);
      break;
    }
  }
  const drawState = (await call(drawerCookie, 'state?code=' + code)).data;
  drawerWs.ws.send(
    JSON.stringify({
      t: 'req',
      reqId: 13,
      route: 'draw/stroke',
      data: {
        code,
        canvasEpoch: drawState.canvasEpoch,
        round: drawState.round,
        batchId: randomUUID(),
        strokeId: randomUUID(),
        seq: 0,
        final: true,
        tool: 'brush',
        color: '#111111',
        size: 4,
        points: [
          [10, 10],
          [40, 40],
        ],
      },
    }),
  );
  const strokeAck = await drawerWs.nextMessage((m) => m.t === 'ack' && m.reqId === 13);
  assert.equal(strokeAck.ok, true, JSON.stringify(strokeAck));
  const peerDrawPush = await guesserWs.nextMessage((m) => m.t === 'draw' && m.kind === 'stroke');
  assert.equal(peerDrawPush.data.version, strokeAck.data.version);
});
