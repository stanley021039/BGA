'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createStateStream, stateTag } = require('../src/rooms/state-stream');
const { sceneStateDelta } = require('../src/rooms/scene-state-delta');

const tick = () => new Promise((resolve) => setImmediate(resolve));
function connection() {
  const req = new EventEmitter(),
    res = {
      chunks: [],
      ended: false,
      headers: {},
      setHeader(key, value) {
        this.headers[key] = value;
      },
      flushHeaders() {},
      write(text) {
        this.chunks.push(text);
        return true;
      },
      end() {
        this.ended = true;
      },
    };
  const events = (kind) =>
    res.chunks
      .filter((chunk) => chunk.startsWith('event: ' + kind + '\n'))
      .map((chunk) => JSON.parse(chunk.split('\ndata: ')[1]));
  return { req, res, events };
}
function setup(options = {}) {
  const room = { code: 'ABC123', phase: 'waiting', seen: 0 };
  const stream = createStateStream({
    project: (r, playerId) => ({
      code: r.code,
      phase: r.phase,
      me: playerId,
      serverNow: Date.now(),
    }),
    sweepMs: 60000,
    heartbeatMs: 60000,
    ...options,
  });
  return { room, stream };
}

test('a subscriber receives its own view at once, tagged without the server clock', () => {
  const { room, stream } = setup(),
    a = connection();
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  const [first] = a.events('state');
  assert.equal(first.me, 'p1');
  assert.equal(a.res.headers['Content-Type'], 'text/event-stream; charset=utf-8');
  assert.equal(first.stateTag, stateTag({ ...first, stateTag: undefined, serverNow: 1 }));
  stream.close();
});

test('scene deltas are negotiated per connection and detach mutable rows', async () => {
  const visitor = { id: 'p1', x: 1, appearance: 'x'.repeat(500), emote: 'hi' };
  const other = { id: 'p2', x: 2, appearance: 'y'.repeat(500) };
  let visitors = [visitor, other];
  const { room, stream } = setup({
    project: () => ({ visitors, attacks: [], serverNow: 100 }),
    diffView: sceneStateDelta,
  });
  const a = connection(),
    b = connection();
  stream.subscribe(room, { ...a, user: { id: 'u1' }, context: { delta: true } });
  stream.subscribe(room, { ...b, user: { id: 'u2' } });
  const [first] = a.events('state');
  visitor.x = 4;
  delete visitor.emote;
  visitors = [visitor];
  stream.notify(room);
  await tick();
  const [patch] = a.events('state-delta');
  assert.equal(patch.baseTag, first.stateTag);
  assert.deepEqual(patch.lists.visitors, {
    rows: [{ id: 'p1', set: { x: 4 }, unset: ['emote'] }],
    order: ['p1'],
  });
  assert.equal(b.events('state').length, 2);
  assert.equal(b.events('state-delta').length, 0);
  assert.equal(b.events('state')[1].visitors[0].x, 4);
  a.req.emit('close');
  const c = connection();
  stream.subscribe(room, { ...c, user: { id: 'u1' }, context: { delta: true } });
  assert.equal(c.events('state')[0].visitors.length, 1);
  stream.close();
});

test('observable heartbeats prove delivery without projecting state and stop with the last subscriber', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let builds = 0;
  const { room, stream } = setup({
      heartbeatMs: 1000,
      heartbeatEvents: true,
      project: () => {
        builds++;
        return { phase: 'waiting' };
      },
    }),
    a = connection();
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  assert.deepEqual(a.events('heartbeat'), [{}]);
  assert.ok(
    a.res.chunks.findIndex((chunk) => chunk.startsWith('event: heartbeat')) <
      a.res.chunks.findIndex((chunk) => chunk.startsWith('event: state')),
    'capability arrives before the state so a stall just after that state is detectable',
  );
  t.mock.timers.tick(3000);
  assert.deepEqual(a.events('heartbeat'), [{}, {}, {}, {}]);
  assert.equal(a.events('state').length, 1);
  assert.equal(builds, 1, 'idle health signals must not rebuild the scene');
  a.req.emit('close');
  t.mock.timers.tick(10000);
  assert.equal(a.events('heartbeat').length, 4);
  stream.close();
});

test('other streams retain comment heartbeats by default', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { room, stream } = setup({ heartbeatMs: 1000 }),
    a = connection();
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  t.mock.timers.tick(1000);
  assert.equal(a.events('heartbeat').length, 0);
  assert.ok(a.res.chunks.includes(': heartbeat\n\n'));
  stream.close();
});

test('notify pushes only views that changed, and every seat at the table gets it', async () => {
  const { room, stream } = setup(),
    a = connection(),
    b = connection();
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  stream.subscribe(room, { ...b, user: { id: 'u2' }, playerId: 'p2' });
  stream.notify(room);
  await tick();
  assert.equal(a.events('state').length, 1, 'only the clock moved, so nothing is resent');
  room.phase = 'playing';
  stream.notify(room);
  stream.notify(room);
  await tick();
  assert.deepEqual(
    [a, b].map((c) => c.events('state').at(-1).phase),
    ['playing', 'playing'],
  );
  assert.equal(a.events('state').length, 2, 'notifications in one turn are coalesced');
  stream.close();
});

test('a seat that is no longer valid is closed instead of receiving the view', async () => {
  let allowed = true;
  const { room, stream } = setup({ valid: () => allowed }),
    a = connection();
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  allowed = false;
  room.phase = 'playing';
  stream.notify(room);
  await tick();
  assert.equal(a.res.ended, true);
  assert.equal(a.events('state').length, 1);
  assert.equal(stream.watched(room.code), false);
  stream.close();
});

test('the sweep keeps open seats present and re-checks views; hints reach the right people', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const alive = [],
    { room, stream } = setup({ sweepMs: 20, onAlive: (entry) => alive.push(entry.userId) }),
    a = connection(),
    b = connection();
  t.after(() => stream.close());
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  stream.subscribe(room, { ...b, user: { id: 'u2' }, playerId: 'p2' });
  room.phase = 'expired';
  t.mock.timers.tick(19);
  assert.equal(alive.length, 0, 'the sweep does not run before its interval');
  t.mock.timers.tick(1);
  // Sweeps queue delivery in the check phase; a wall-clock sleep can resolve
  // in the timers phase before that delivery when the test process is busy.
  await tick();
  assert.ok(alive.includes('u1') && alive.includes('u2'));
  assert.deepEqual(
    [a, b].map((client) => client.events('state').at(-1).phase),
    ['expired', 'expired'],
    'unannounced changes still arrive for both seats',
  );
  stream.hint(room.code, 'chat');
  stream.hintUser('u2', 'invitations');
  assert.equal(a.events('chat').length, 1);
  assert.equal(b.events('chat').length, 1);
  assert.equal(a.events('invitations').length, 0);
  assert.equal(b.events('invitations').length, 1);
  stream.close();
  assert.equal(a.res.ended && b.res.ended, true);
});

test('connection limits refuse extra streams per user and per room', () => {
  const { room, stream } = setup({ userLimit: 1, roomLimit: 2 });
  assert.ok(stream.subscribe(room, { ...connection(), user: { id: 'u1' }, playerId: 'p1' }));
  assert.equal(
    stream.subscribe(room, { ...connection(), user: { id: 'u1' }, playerId: 'p1' }),
    null,
  );
  assert.ok(stream.subscribe(room, { ...connection(), user: { id: 'u2' }, playerId: 'p2' }));
  assert.equal(
    stream.subscribe(room, { ...connection(), user: { id: 'u3' }, playerId: 'p3' }),
    null,
  );
  stream.close();
});

test('a closed browser connection leaves the room unwatched', () => {
  const { room, stream } = setup(),
    a = connection();
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  assert.equal(stream.watched(room.code), true);
  a.req.emit('close');
  assert.equal(stream.watched(room.code), false);
  stream.close();
});

test('game changes rebind existing seats and a late old-room notification cannot hide the new state', async () => {
  let current;
  const { room, stream } = setup({
    project: (r, playerId) => ({ type: r.type, me: playerId }),
    valid: (entry) => entry.room === current,
  });
  current = room;
  const a = connection(),
    b = connection();
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  stream.subscribe(room, { ...b, user: { id: 'u2' }, playerId: 'p2' });
  current = { code: room.code, type: 'draw' };
  stream.notify(room);
  stream.rebind(room, current);
  stream.notify(room);
  await tick();
  for (const c of [a, b]) {
    assert.equal(c.events('state').at(-1).type, 'draw');
    assert.equal(c.res.ended, false);
  }
  assert.equal(a.events('state').at(-1).me, 'p1');
  assert.equal(b.events('state').at(-1).me, 'p2');
  stream.close();
});

test('a minimum gap holds back rapid changes until the gap has passed', async () => {
  const { room, stream } = setup({ minGapMs: 40 }),
    a = connection();
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  assert.equal(a.events('state').length, 1);
  room.phase = 'playing';
  stream.notify(room);
  await tick();
  assert.equal(a.events('state').length, 1, 'held back inside the gap');
  await new Promise((resolve) => setTimeout(resolve, 50));
  stream.notify(room);
  await tick();
  const states = a.events('state');
  assert.equal(states.length, 2);
  assert.equal(states[1].phase, 'playing');
  stream.close();
});

test('the fast sweep only updates rooms with a short effect and leaves the presence sweep alone', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const alive = [];
  const { room, stream } = setup({
    shouldFastSweep: (candidate) => candidate === room,
    onAlive: (entry) => alive.push(entry),
  });
  t.after(() => stream.close());
  const quiet = { code: 'QUIET1', phase: 'waiting' };
  const a = connection();
  const b = connection();
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  stream.subscribe(quiet, { ...b, user: { id: 'u2' }, playerId: 'p2' });
  room.phase = quiet.phase = 'changed';
  t.mock.timers.tick(250);
  assert.equal(a.events('state').at(-1).phase, 'changed');
  assert.equal(b.events('state').at(-1).phase, 'waiting');
  assert.deepEqual(alive, []);
});

test('a full write buffer keeps a healthy stream open and resumes with only the newest view', async () => {
  const { room, stream } = setup();
  const a = connection();
  a.res = Object.assign(new EventEmitter(), a.res, {
    writableLength: 24000,
    write(text) {
      this.chunks.push(text);
      return !text.startsWith('event: state');
    },
  });
  stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
  assert.equal(a.res.ended, false);
  for (const phase of ['drawing', 'voting', 'results']) {
    room.phase = phase;
    stream.notify(room);
    await tick();
  }
  const phases = () => a.events('state').map((view) => view.phase);
  assert.deepEqual(phases(), ['waiting'], 'views do not pile up behind an unread one');
  a.res.emit('drain');
  assert.deepEqual(phases(), ['waiting', 'results']);
  assert.equal(a.res.ended, false);
  assert.equal(a.res.listenerCount('drain'), 1);
  stream.close();
});

for (const [name, options, blocked] of [
  ['stops reading', { stallMs: 0 }, 24000],
  ['exceeds the backlog limit', { backlogBytes: 1000 }, 24000],
])
  test(`a client that ${name} is closed`, () => {
    const { room, stream } = setup(options);
    const a = connection();
    a.res = Object.assign(new EventEmitter(), a.res, {
      writableLength: blocked,
      write: () => false,
    });
    stream.subscribe(room, { ...a, user: { id: 'u1' }, playerId: 'p1' });
    assert.equal(a.res.ended, true);
    assert.equal(stream.watched(room.code), false);
    stream.close();
  });

test('a large view over real HTTP is delivered without dropping the connection', async (t) => {
  const http = require('node:http');
  const { room, stream } = setup({
    sweepMs: 20,
    project: (r) => ({ phase: r.phase, filler: 'x'.repeat(100000) }),
  });
  const server = http.createServer((req, res) =>
    stream.subscribe(room, { req, res, user: { id: 'u1' }, playerId: 'p1' }),
  );
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    stream.close();
    server.closeAllConnections();
    server.close();
  });
  const response = await new Promise((resolve) =>
    http.get({ host: '127.0.0.1', port: server.address().port }, resolve),
  );
  let text = '';
  let ended = false;
  response.on('data', (chunk) => (text += chunk));
  response.on('end', () => (ended = true));
  for (let i = 1; i <= 3; i++) {
    room.phase = 'phase-' + i;
    const deadline = Date.now() + 3000;
    while (!text.includes(`"phase":"phase-${i}"`) && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.match(text, new RegExp(`"phase":"phase-${i}"`));
  }
  assert.equal(ended, false);
});
