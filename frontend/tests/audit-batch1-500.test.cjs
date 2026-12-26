'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const vue = require('vue');

const compile = (file) =>
  ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
const settle = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
  await vue.nextTick();
};

// Runs the real module on a manual clock: time only moves through run().
function clock(start = 1_000_000) {
  const timers = new Map();
  let now = start,
    next = 0;
  class FakeDate extends Date {
    static now() {
      return now;
    }
  }
  const add = (cb, ms, every) => {
    timers.set(++next, { cb, at: now + Math.max(0, ms || 0), every });
    return next;
  };
  return {
    now: () => now,
    globals: {
      Date: FakeDate,
      performance: { now: () => now },
      setTimeout: (cb, ms) => add(cb, ms),
      setInterval: (cb, ms) => add(cb, ms, ms),
      clearTimeout: (id) => timers.delete(id),
      clearInterval: (id) => timers.delete(id),
    },
    async run(ms) {
      const end = now + ms;
      for (let guard = 0; ; guard++) {
        assert.ok(guard < 5000, 'timers must not spin');
        await settle();
        const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [id, timer] = due;
        now = Math.max(now, timer.at);
        if (timer.every) timer.at = now + timer.every;
        else timers.delete(id);
        timer.cb();
      }
      now = end;
      await settle();
    },
  };
}
function page() {
  const listeners = new Map();
  return {
    hidden: false,
    documentElement: { dataset: {} },
    addEventListener: (name, cb) => listeners.set(name, cb),
    removeEventListener: (name) => listeners.delete(name),
    show(visible) {
      this.hidden = !visible;
      listeners.get('visibilitychange')?.();
    },
  };
}

function telephone({ storage = new Map(), kind = 'text', draft = null, time = clock() } = {}) {
  const document = page(),
    sent = [],
    scope = vue.effectScope();
  let reply = async () => {};
  const snapshot = (over = {}) => ({
    type: 'telephone',
    me: 'me',
    phase: kind === 'text' ? 'prompting' : 'passing',
    stepId: 'step-1',
    deadline: time.now() + 60_000,
    serverNow: time.now(),
    options: { sources: ['a'], drawingSeconds: 60, textSeconds: 60 },
    players: [],
    task: { kind, submitted: false, draft },
    ...over,
  });
  const room = vue.reactive({
    scope: 1,
    code: 'ABCDEF',
    seat: { code: 'ABCDEF' },
    terminal: null,
    connected: true,
    busy: false,
    snapshot: snapshot(),
    accept() {},
    async request(route, payload, options) {
      sent.push({ route, at: time.now(), payload: JSON.parse(JSON.stringify(payload)) });
      await reply(options);
      return {};
    },
  });
  const actions = vue.reactive({ pending: false, setTarget() {}, command: async () => true });
  const module = { exports: {} };
  vm.runInNewContext(compile('stores/telephone.ts'), {
    ...time.globals,
    module,
    exports: module.exports,
    document,
    sessionStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
    crypto,
    structuredClone: (value) => JSON.parse(JSON.stringify(value)),
    AbortController,
    DOMException,
    Error,
    require: (id) =>
      id === 'vue'
        ? vue
        : id === 'pinia'
          ? { defineStore: (_name, setup) => setup }
          : id.endsWith('/room')
            ? { useRoomStore: () => room }
            : id.endsWith('/party-actions')
              ? { usePartyActionsStore: () => actions }
              : id.endsWith('/http')
                ? { ApiError }
                : id.endsWith('/queued-save')
                  ? { useQueuedSave: () => ({ pending: vue.ref(false), reset() {} }) }
                  : id.endsWith('contracts/telephone')
                    ? { readTelephoneStrokes: (value) => value }
                    : id.endsWith('/room-continue')
                      ? {
                          useRoomContinue: () => ({
                            waitSeconds: vue.ref(0),
                            anyoneMayContinue: vue.ref(false),
                          }),
                        }
                      : { useDrawingPartySounds() {} },
  });
  const store = scope.run(() => module.exports.useTelephoneStore());
  return {
    store,
    room,
    actions,
    sent,
    storage,
    document,
    time,
    snapshot,
    respond: (next) => (reply = next),
    dispose: () => scope.stop(),
  };
}
const offline = async () => {
  throw new ApiError('連線中斷', 0);
};

for (const [name, kind, edit, field] of [
  ['出題', 'text', (s) => s.changeText('我的主題'), (p) => p.text === '我的主題'],
  [
    '畫圖',
    'drawing',
    (s) => s.changeStrokes([{ color: '#000000' }]),
    (p) => p.strokes.length === 1,
  ],
])
  test('傳情畫意' + name + '：同步失敗後不必再編輯也會自動補送', async () => {
    const h = telephone({ kind });
    h.respond(offline);
    edit(h.store);
    await h.time.run(1000);
    assert.equal(h.sent.length, 1);
    assert.match(h.store.notice.value, /自動重試/);
    h.respond(async () => {});
    await h.time.run(2000);
    assert.equal(h.sent.length, 2);
    // The same request ID lets the server recognise an attempt it already accepted.
    assert.equal(h.sent[1].payload.requestId, h.sent[0].payload.requestId);
    assert.ok(field(h.sent[1].payload));
    assert.equal(h.store.dirty.value, false);
    assert.equal(h.store.notice.value, '');
    await h.time.run(20_000);
    assert.equal(h.sent.length, 2, 'a synced draft stays quiet');
    h.dispose();
  });

test('傳情畫意：持續斷線時逐步放慢，截止後不再送出', async () => {
  const h = telephone();
  h.respond(offline);
  h.store.changeText('主題');
  await h.time.run(70_000);
  assert.ok(h.sent.length >= 7 && h.sent.length <= 14, String(h.sent.length));
  const gaps = h.sent.slice(1).map((item, i) => item.at - h.sent[i].at);
  assert.ok(gaps.every((gap) => gap >= 500));
  assert.ok(h.sent.at(-1).at <= 1_060_000);
  h.dispose();
});

test('傳情畫意：伺服器拒絕的草稿不重送，再編輯才送', async () => {
  const h = telephone();
  h.respond(async () => {
    throw new ApiError('內容不符規則', 400);
  });
  h.store.changeText('不行');
  await h.time.run(20_000);
  assert.equal(h.sent.length, 1);
  assert.equal(h.store.notice.value, '內容不符規則');
  h.respond(async () => {});
  h.store.changeText('可以');
  await h.time.run(1000);
  assert.equal(h.sent.length, 2);
  h.dispose();
});

test('傳情畫意：切到背景立即送出，回來後仍持續同步', async () => {
  const h = telephone();
  h.store.changeText('背景前');
  await h.time.run(300);
  assert.equal(h.sent.length, 0);
  h.document.show(false);
  await h.time.run(0);
  assert.equal(h.sent[0]?.payload.text, '背景前');
  assert.equal(h.store.editable.value, false);
  await h.time.run(2000);
  h.document.show(true);
  h.store.changeText('回來後');
  await h.time.run(1000);
  assert.equal(h.sent.at(-1).payload.text, '回來後');
  h.dispose();
});

test('傳情畫意：背景送出失敗，回到前景後補送', async () => {
  const h = telephone();
  h.respond(offline);
  h.store.changeText('內容');
  h.document.show(false);
  await h.time.run(500);
  h.respond(async () => {});
  h.document.show(true);
  await h.time.run(9000);
  assert.equal(h.store.dirty.value, false);
  h.dispose();
});

test('傳情畫意：重連後自動補送斷線期間的內容', async () => {
  const h = telephone();
  h.store.changeText('斷線前');
  h.room.connected = false;
  await h.time.run(3000);
  assert.equal(h.sent.length, 0);
  h.room.connected = true;
  await h.time.run(1000);
  assert.equal(h.sent[0].payload.text, '斷線前');
  h.dispose();
});

test('傳情畫意：送出失敗後恢復草稿同步', async () => {
  const h = telephone();
  h.actions.command = async () => false;
  h.store.changeText('要送出');
  assert.equal(await h.store.submit(), false);
  await h.time.run(1000);
  assert.equal(h.sent[0].payload.text, '要送出');
  h.dispose();
});

test('傳情畫意：輸入後立刻重新整理，內容恢復並自動同步', async () => {
  const storage = new Map(),
    before = telephone({ storage });
  before.store.changeText('剛打的字');
  await before.time.run(50);
  // The room store empties itself in this order while the page unloads.
  before.room.scope++;
  before.room.seat = null;
  before.dispose();
  assert.equal(before.sent.length, 0);
  assert.equal(storage.size, 1);

  const after = telephone({ storage });
  assert.equal(after.store.text.value, '剛打的字');
  await after.time.run(1000);
  assert.equal(after.sent[0].payload.text, '剛打的字');
  after.dispose();
});

test('傳情畫意：換頁、送出與離房都會清掉本地備份', async () => {
  for (const end of [
    (h) => (h.room.snapshot = h.snapshot({ stepId: 'step-2' })),
    (h) => (h.room.snapshot = h.snapshot({ task: { kind: 'text', submitted: true } })),
    (h) => (h.room.snapshot = h.snapshot({ phase: 'finished', stepId: null, task: null })),
    (h) => (h.room.terminal = 'closed'),
  ]) {
    const h = telephone();
    h.store.changeText('舊內容');
    await h.time.run(200);
    assert.equal(h.storage.size, 1);
    end(h);
    await h.time.run(5000);
    assert.equal(h.storage.size, 0);
    h.dispose();
    assert.equal(h.storage.size, 0);
  }
});

function feed({ enabled = true } = {}) {
  const time = clock(),
    document = page(),
    calls = [],
    scope = vue.effectScope(),
    on = vue.ref(enabled);
  const mounted = [],
    unmounted = [];
  const room = vue.reactive({
    seat: { code: 'ABCDEF' },
    scope: 1,
    terminal: null,
    busy: false,
    connected: true,
    snapshot: { version: 0 },
    confirm: () => true,
    lostConnection() {},
    accept(value) {
      room.snapshot = value;
      return true;
    },
    async request(route) {
      calls.push({ route, at: time.now() });
      return { version: calls.length };
    },
  });
  const module = { exports: {} };
  vm.runInNewContext(compile('composables/room-page.ts'), {
    ...time.globals,
    module,
    exports: module.exports,
    document,
    window: { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} },
    AbortController,
    DOMException,
    CustomEvent: class {},
    require: (id) =>
      id === 'vue'
        ? {
            ...vue,
            onMounted: (cb) => mounted.push(cb),
            onBeforeUnmount: (cb) => unmounted.push(cb),
          }
        : id.endsWith('stores/room')
          ? { useRoomStore: () => room }
          : {},
  });
  const api = scope.run(() =>
    // The page's condition is derived from the snapshot, which changes on every read.
    module.exports.useRoomFeed(2000, () => !!room.snapshot && on.value),
  );
  mounted.forEach((cb) => cb());
  return {
    api,
    room,
    on,
    calls,
    time,
    document,
    dispose() {
      unmounted.forEach((cb) => cb());
      scope.stop();
    },
  };
}
test('房間讀取：進入神諭回合才開始，穩定輪詢且離開後停止', async () => {
  const h = feed({ enabled: false });
  await h.time.run(10_000);
  assert.equal(h.calls.length, 0, 'the drawing surface owns reads outside an oracle round');
  h.on.value = true;
  await h.time.run(10_000);
  assert.ok(h.calls.length >= 5 && h.calls.length <= 7, String(h.calls.length));
  assert.ok(h.calls.every((call) => call.route === 'state'));
  assert.equal(h.room.snapshot.version, h.calls.length, 'other players’ moves reach the page');
  const before = h.calls.length;
  h.on.value = false;
  await h.time.run(10_000);
  assert.equal(h.calls.length, before);
  h.dispose();
});
test('房間讀取：背景只回報在線，回前景立即更新', async () => {
  const h = feed({ enabled: false });
  h.on.value = true;
  await h.time.run(1000);
  h.document.show(false);
  const before = h.calls.length;
  await h.time.run(61_000);
  assert.deepEqual(
    h.calls.slice(before).map((call) => call.route),
    ['room-presence', 'room-presence'],
  );
  h.document.show(true);
  await h.time.run(0);
  assert.equal(h.calls.at(-1).route, 'state');
  h.dispose();
});
test('你畫我猜頁面在神諭回合啟用房間讀取，連線狀態不再一律視為正常', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/pages/draw/DrawPage.vue'), 'utf8');
  assert.match(source, /useRoomFeed\(2000, \(\) => oracleRound\.value\)/);
  assert.match(source, /oracleRound\.value \? feed\.connected\.value : stream\.value/);
});
