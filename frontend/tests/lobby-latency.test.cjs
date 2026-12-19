const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const ts = require('typescript'),
  vue = require('vue'),
  pinia = require('pinia');
const { withEngineImports } = require('../../tests/helpers/browser-modules.cjs');
const { createLobby } = require('../../src/rooms/lobby');
const { sceneStateDelta } = require('../../src/rooms/scene-state-delta');
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
function fixture(t) {
  const session = vue.reactive({ user: null }),
    pending = [],
    streams = [],
    timers = new Map();
  const listeners = new Map();
  const document = {
    hidden: false,
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    removeEventListener(name) {
      listeners.delete(name);
    },
    emit(name) {
      listeners.get(name)?.();
    },
  };
  let timerId = 0,
    now = 0;
  class Source {
    static CLOSED = 2;
    callbacks = {};
    readyState = 1;
    constructor() {
      streams.push(this);
    }
    addEventListener(name, fn) {
      this.callbacks[name] = fn;
    }
    emit(name, value) {
      this.callbacks[name]?.({ data: JSON.stringify(value) });
    }
    close() {
      this.readyState = Source.CLOSED;
    }
  }
  const mocks = {
    vue,
    pinia,
    './session': { useSessionStore: () => session },
    './lobby-background': { useLobbyBackgroundStore: () => ({ receive() {} }) },
    '../services/action-sounds': { playActionFeedback() {}, rememberRoomEntryFeedback() {} },
    '../services/preload': { preloadAllowed: () => false, warm() {}, whenIdle() {} },
    '../services/entrance-effects': {
      entranceEffect: { value: 'classic' },
      isEntranceEffect: (id) => id === 'classic',
    },
    '../services/scene-scope': { sceneApiPath: (value) => value },
    '../services/http': {
      ApiError: class extends Error {},
      requestJson(url, options) {
        return new Promise((resolve, reject) => {
          const request = { url, ...options, resolve, reject };
          pending.push(request);
          options.signal.addEventListener('abort', () => reject(options.signal.reason), {
            once: true,
          });
        });
      },
    },
  };
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    vm.runInNewContext(
      code,
      withEngineImports({
        module,
        exports: module.exports,
        require: (id) =>
          Object.hasOwn(mocks, id)
            ? mocks[id]
            : id.endsWith('.json')
              ? { default: require(path.resolve(path.dirname(file), id)) }
              : load(path.resolve(path.dirname(file), /\.(ts|js)$/.test(id) ? id : id + '.ts')),
        document,
        window: { addEventListener() {}, removeEventListener() {} },
        location: { replace() {} },
        EventSource: Source,
        AbortController,
        DOMException,
        Error,
        performance: { now: () => now },
        Date,
        console,
        crypto: require('node:crypto').webcrypto,
        setTimeout: (fn, delay) => {
          const id = ++timerId;
          timers.set(id, { fn, delay });
          return id;
        },
        clearTimeout: (id) => timers.delete(id),
      }),
      { filename: file },
    );
    return module.exports;
  }
  const instance = pinia.createPinia();
  pinia.setActivePinia(instance);
  const store = load(path.resolve(__dirname, '../src/stores/lobby.ts')).useLobbyStore();
  const lobby = createLobby(() => 1000),
    raw = { ...lobby.view({ id: 'self', display_name: 'Self' }), serverNow: 1000 };
  t.after(() => instance._e.stop());
  const frame = (serverNow, name = 'Self') => ({
    ...raw,
    serverNow,
    visitors: raw.visitors.map((v) => ({ ...v, name })),
  });
  async function start() {
    load(path.resolve(__dirname, '../src/contracts/lobby.ts')).readLobbySnapshot(frame(1000));
    session.user = { id: 'self' };
    pending.find((r) => r.url.startsWith('/api/lobby?')).resolve(frame(1000));
    pending.find((r) => r.url === '/api/rooms').resolve({ rooms: [] });
    await flush();
    assert.equal(store.connected, true, store.presenceStatus);
    assert.ok(streams[0], store.presenceStatus);
    streams[0].emit('open');
  }
  return {
    store,
    pending,
    streams,
    frame,
    start,
    document,
    timers,
    session,
    apiError: (status) =>
      Object.assign(new mocks['../services/http'].ApiError('refused'), { status }),
    advance: (ms) => (now += ms),
  };
}
test('live player and boss snapshots continue during a delayed move; old HTTP cannot rewind them', async (t) => {
  const f = fixture(t);
  await f.start();
  f.store.move({ x: 70, y: 70 });
  await flush();
  f.streams[0].emit('state', f.frame(1600, 'Latest'));
  assert.equal(f.store.snapshot.serverNow, 1600);
  assert.equal(f.store.snapshot.visitors[0].name, 'Latest');
  f.pending.find((r) => r.url === '/api/lobby/move').resolve(f.frame(1100, 'Old'));
  await flush();
  assert.equal(f.store.snapshot.serverNow, 1600);
});

test('delta frames keep a stream-only baseline when HTTP advances and reconnect on a bad tag', async (t) => {
  const f = fixture(t);
  await f.start();
  const source = f.streams[0];
  const first = { ...f.frame(1100, 'Stream'), stateTag: 'a' };
  const second = { ...f.frame(1200, 'Second'), stateTag: 'b' };
  const third = { ...f.frame(1600, 'Third'), stateTag: 'c' };
  source.emit('state', first);
  f.store.move({ x: 70, y: 70 });
  await flush();
  f.pending.find((r) => r.url === '/api/lobby/move').resolve(f.frame(1500, 'HTTP'));
  await flush();
  source.emit('state-delta', sceneStateDelta(first, second));
  assert.equal(f.store.snapshot.visitors[0].name, 'HTTP');
  source.emit('state-delta', sceneStateDelta(second, third));
  assert.equal(f.store.snapshot.visitors[0].name, 'Third');
  source.emit('state-delta', { ...sceneStateDelta(second, third), baseTag: 'bad' });
  assert.equal(source.readyState, 2);
  assert.equal(f.store.snapshot.visitors[0].name, 'Third');
});

test('open headers and heartbeats cannot delay fallback before a validated state arrives', async (t) => {
  const f = fixture(t);
  await f.start();
  const source = f.streams[0];
  source.emit('heartbeat', {});
  source.emit('state', { invalid: true });
  assert.ok([...f.timers.values()].some((timer) => timer.delay === 500));
  assert.equal(
    [...f.timers.values()].some((timer) => timer.delay === 3500),
    false,
  );
  const [id, timer] = [...f.timers].find(([, timer]) => timer.delay === 500);
  f.timers.delete(id);
  timer.fn();
  await flush();
  assert.equal(f.pending.filter((request) => request.url.startsWith('/api/lobby?')).length, 2);
});

test('a silent live transport resumes fallback without disconnecting or clearing the scene', async (t) => {
  const f = fixture(t);
  await f.start();
  const source = f.streams[0];
  source.emit('state', f.frame(1600, 'New appearance'));
  source.emit('heartbeat', {});
  const [id, timer] = [...f.timers].find(([, timer]) => timer.delay === 3500);
  f.timers.delete(id);
  f.advance(3500);
  timer.fn();
  assert.equal(f.store.connected, true);
  assert.equal(f.store.snapshot.visitors[0].name, 'New appearance');
  const [pollId, poll] = [...f.timers].find(([, timer]) => timer.delay === 0);
  f.timers.delete(pollId);
  poll.fn();
  await flush();
  f.pending
    .filter((request) => request.url.startsWith('/api/lobby?'))
    .at(-1)
    .resolve(f.frame(5200));
  await flush();
  assert.ok([...f.timers.values()].some((timer) => timer.delay === 500));
  source.emit('heartbeat', {});
  assert.equal(
    [...f.timers.values()].some((timer) => timer.delay === 500),
    false,
  );
  assert.ok([...f.timers.values()].some((timer) => timer.delay === 3500));
});

test('healthy idle heartbeats keep one watchdog and preserve the scheduled safety read', async (t) => {
  const f = fixture(t);
  await f.start();
  f.streams[0].emit('state', f.frame(1600));
  const safetyTimers = [...f.timers].filter(([, timer]) => timer.delay === 10000).map(([id]) => id);
  for (let i = 0; i < 12; i++) f.streams[0].emit('heartbeat', {});
  assert.deepEqual(
    [...f.timers].filter(([, timer]) => timer.delay === 10000).map(([id]) => id),
    safetyTimers,
  );
  assert.equal([...f.timers.values()].filter((timer) => timer.delay === 3500).length, 1);
  assert.equal(f.pending.filter((request) => request.url.startsWith('/api/lobby?')).length, 1);
  f.session.user = null;
  await flush();
  assert.equal(f.streams[0].readyState, 2);
  assert.equal(f.timers.size, 0);
  f.streams[0].emit('heartbeat', {});
  assert.equal(f.timers.size, 0);
});

test('a server without observable heartbeat keeps the existing safety polling contract', async (t) => {
  const f = fixture(t);
  await f.start();
  f.streams[0].emit('state', f.frame(1600));
  assert.equal(
    [...f.timers.values()].some((timer) => timer.delay === 3500),
    false,
  );
  assert.equal(
    [...f.timers.values()].some((timer) => timer.delay === 500),
    false,
  );
  f.streams[0].emit('error');
  assert.ok([...f.timers.values()].some((timer) => timer.delay === 500));
});

test('hiding the page cancels the watchdog and old transport cannot restore the scene', async (t) => {
  const f = fixture(t);
  await f.start();
  const source = f.streams[0];
  source.emit('state', f.frame(1600));
  source.emit('heartbeat', {});
  f.document.hidden = true;
  f.document.emit('visibilitychange');
  assert.equal(source.readyState, 2);
  assert.equal(f.timers.size, 0);
  source.emit('heartbeat', {});
  source.emit('state', f.frame(2200));
  assert.equal(f.store.connected, false);
  assert.equal(f.store.snapshot.serverNow, 1600);
  assert.equal(f.timers.size, 0);
  f.document.hidden = false;
  f.document.emit('visibilitychange');
  await flush();
  assert.equal(f.pending.filter((request) => request.url.startsWith('/api/lobby?')).length, 2);
});
test('movement cancels only a pending safety read and dispatches without waiting for its timeout', async (t) => {
  const f = fixture(t);
  await f.start();
  const read = f.store.sync();
  await flush();
  const polling = f.pending.filter((r) => r.url.startsWith('/api/lobby?')).at(-1);
  f.store.move({ x: 70, y: 70 });
  await flush();
  assert.equal(polling.signal.aborted, true);
  const move = f.pending.find((r) => r.url === '/api/lobby/move');
  assert.ok(move, 'move must reach transport before the read replies');
  assert.equal(f.store.connected, true);
  move.resolve(f.frame(1200));
  await read;
  await flush();
});

test('teleport preempts a safety read while preserving its authoritative result', async (t) => {
  const f = fixture(t);
  await f.start();
  const read = f.store.sync();
  await flush();
  const polling = f.pending.filter((r) => r.url.startsWith('/api/lobby?')).at(-1);
  const teleport = f.store.teleport();
  await flush();
  assert.equal(polling.signal.aborted, true);
  const command = f.pending.find((r) => r.url === '/api/lobby/teleport');
  assert.ok(command);
  command.resolve(f.frame(1200));
  assert.equal(await teleport, true);
  await read;
  assert.equal(f.store.snapshot.serverNow, 1200);
});
test('a late failed HTTP read cannot disconnect a scene refreshed by a valid live snapshot', async (t) => {
  const f = fixture(t);
  await f.start();
  const read = f.store.sync();
  await flush();
  f.streams[0].emit('state', f.frame(1600));
  f.pending
    .filter((r) => r.url.startsWith('/api/lobby?'))
    .at(-1)
    .reject(Error('slow response failed'));
  await read;
  await flush();
  assert.equal(f.store.connected, true);
  assert.equal(f.store.snapshot.serverNow, 1600);
});
test('rapid movement keeps one mutation in flight and coalesces queued targets to the latest', async (t) => {
  const f = fixture(t);
  await f.start();
  f.store.move({ x: 30, y: 30 });
  f.store.move({ x: 40, y: 40 });
  f.store.move({ x: 80, y: 80 });
  await flush();
  assert.equal(f.pending.filter((r) => r.url === '/api/lobby/move').length, 1);
  f.pending.find((r) => r.url === '/api/lobby/move').resolve(f.frame(1200));
  await flush();
  const moves = f.pending.filter((r) => r.url === '/api/lobby/move');
  assert.equal(moves.length, 2);
  assert.equal(moves[1].body.x, 80);
  moves[1].resolve(f.frame(1400));
  await flush();
});
test('without a newer live snapshot a failed read still reports disconnection', async (t) => {
  const f = fixture(t);
  await f.start();
  const read = f.store.sync();
  await flush();
  f.pending
    .filter((r) => r.url.startsWith('/api/lobby?'))
    .at(-1)
    .reject(Error('offline'));
  await read;
  assert.equal(f.store.connected, false);
});

test('a refused movement keeps the scene connected even before the next stream frame', async (t) => {
  for (const status of [409, 0, 401, 500]) {
    const f = fixture(t);
    await f.start();
    f.store.step(1, 0);
    await flush();
    f.pending.find((r) => r.url === '/api/lobby/move').reject(f.apiError(status));
    await flush();
    assert.equal(f.store.connected, status === 409, `HTTP ${status}`);
    if (status === 409) assert.ok(f.store.snapshot, 'the authoritative snapshot remains available');
  }
});
test('an old or malformed frame cannot conceal an actual connection failure', async (t) => {
  for (const bad of ['old', 'malformed', 'expired']) {
    const f = fixture(t);
    await f.start();
    const read = f.store.sync();
    await flush();
    f.streams[0].emit('state', bad === 'malformed' ? {} : f.frame(bad === 'old' ? 999 : 1600));
    if (bad === 'expired') f.advance(2000);
    f.pending
      .filter((r) => r.url.startsWith('/api/lobby?'))
      .at(-1)
      .reject(Error('offline'));
    await read;
    assert.equal(f.store.connected, false, bad);
  }
});
test('logout closes the old stream and prevents pending replies or queued movement from restoring it', async (t) => {
  const f = fixture(t);
  await f.start();
  f.store.move({ x: 30, y: 30 });
  f.store.move({ x: 80, y: 80 });
  await flush();
  f.session.user = null;
  f.streams[0].emit('state', f.frame(1600));
  f.pending.find((r) => r.url === '/api/lobby/move').resolve(f.frame(1700));
  await flush();
  assert.equal(f.store.snapshot, null);
  assert.equal(f.store.connected, false);
  assert.equal(f.pending.filter((r) => r.url === '/api/lobby/move').length, 1);
  assert.equal(f.streams[0].readyState, 2);
});
