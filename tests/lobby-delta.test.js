'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { diffLobbyView, applyLobbyDelta, isLobbyActive } = require('../src/rooms/lobby-delta');

function sampleView() {
  return {
    serverNow: 1000,
    selfId: 'u1',
    background: 'classic',
    visitors: [
      {
        id: 'u1',
        displayName: 'Alice',
        image: '/assets/characters/alice.webp?v=123',
        x: 20,
        y: 30,
        targetX: 20,
        targetY: 30,
        remainingMs: 0,
        health: 100,
        energy: 50,
        emote: { id: 'e1', image: '/emote.png', label: 'Hi', at: 900, until: 2000 },
      },
      {
        id: 'u2',
        displayName: 'Bob',
        image: '/assets/characters/bob.webp?v=456',
        x: 60,
        y: 70,
        targetX: 60,
        targetY: 70,
        remainingMs: 0,
        health: 100,
        energy: 80,
      },
    ],
    attacks: [],
    arena: {
      expanded: true,
      portalRadius: 2,
      covers: [
        { id: 'w1', x: 10, y: 10, width: 20, height: 2 },
        { id: 'w2', x: 40, y: 40, width: 15, height: 2 },
      ],
      bushes: [{ id: 'b1', x: 55, y: 8, width: 10, height: 7, shape: 'bushBank' }],
      portals: [{ id: 'north', pair: 'south', x: 50, y: 5 }],
      pickups: [{ id: 'p1', kind: 'health', x: 50, y: 50 }],
      match: { id: 'm1', phase: 'running', remainingMs: 45000 },
    },
    pingContext: { allowed: true },
  };
}

test('diffLobbyView returns null when only serverNow changes', () => {
  const prev = sampleView();
  const next = { ...sampleView(), serverNow: 2500 };
  assert.equal(diffLobbyView(prev, next), null);
});

test('diffLobbyView omits static visitor/arena fields and applyLobbyDelta reconstructs exact next view', () => {
  const prev = sampleView();
  const next = sampleView();
  next.serverNow = 1080;
  next.visitors[0].x = 22.5;
  next.visitors[0].targetX = 40;
  next.visitors[0].remainingMs = 1400;
  delete next.visitors[0].emote;
  next.attacks = [{ id: 'a1', fromId: 'u1', toId: 'u2', effect: 'beam', at: 1080 }];
  next.arena.pickups = [];

  const delta = diffLobbyView(prev, next);
  assert.ok(delta);
  // Static fields must NOT be transmitted on movement/combat delta
  assert.equal(delta.vp.u1.displayName, undefined);
  assert.equal(delta.vp.u1.image, undefined);
  assert.equal(delta.ap.covers, undefined);
  assert.equal(delta.ap.bushes, undefined);
  assert.equal(delta.ap.portals, undefined);
  assert.deepEqual(delta.vk.u1, ['emote']);
  assert.equal(delta.aa.length, 1);

  const deltaBytes = Buffer.byteLength(JSON.stringify(delta));
  const fullBytes = Buffer.byteLength(JSON.stringify(next));
  assert.ok(
    deltaBytes < fullBytes * 0.5,
    `Expected delta (${deltaBytes}B) < 50% of full (${fullBytes}B)`,
  );

  const reconstructed = applyLobbyDelta(prev, delta);
  assert.deepEqual(reconstructed, next);
});

test('diffLobbyView handles visitor join, leave, reorder, and attack expiry losslessly', () => {
  const prev = sampleView();
  prev.attacks = [
    { id: 'a1', fromId: 'u1', toId: 'u2', effect: 'beam', at: 900 },
    { id: 'a2', fromId: 'u2', toId: 'u1', effect: 'barrage', at: 950 },
  ];

  const next = sampleView();
  next.serverNow = 1500;
  next.visitors = [
    { id: 'u3', displayName: 'Cara', x: 50, y: 50, targetX: 50, targetY: 50, remainingMs: 0 },
    next.visitors[1],
  ];
  next.attacks = [
    { id: 'a2', fromId: 'u2', toId: 'u1', effect: 'barrage', at: 950 },
    { id: 'a3', fromId: 'u3', toId: 'u2', effect: 'beam', at: 1500 },
  ];
  delete next.arena;

  const delta = diffLobbyView(prev, next);
  assert.ok(delta);
  assert.deepEqual(delta.vr, ['u1']);
  assert.deepEqual(delta.ar, ['a1']);
  assert.deepEqual(
    delta.aa.map((a) => a.id),
    ['a3'],
  );
  assert.deepEqual(delta.fd, ['arena']);

  const reconstructed = applyLobbyDelta(prev, delta);
  assert.deepEqual(reconstructed, next);
});

test('isLobbyActive distinguishes active combat/movement from idle lobby', () => {
  const idle = sampleView();
  idle.arena.match.phase = 'idle';
  assert.equal(isLobbyActive(idle), false);

  const moving = sampleView();
  moving.arena.match.phase = 'idle';
  moving.visitors[0].remainingMs = 500;
  assert.equal(isLobbyActive(moving), true);
});
