'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseHTML } = require('linkedom');
const { window } = parseHTML('<html><body></body></html>');
for (const key of ['document', 'Element', 'HTMLElement', 'SVGElement', 'Event', 'Node'])
  global[key] = window[key];
global.window = window;
const ts = require('typescript');
const vue = require('vue');
const { parse, compileScript } = require('vue/compiler-sfc');

const root = path.join(__dirname, '../src');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const compile = (source, requires = {}, globals = {}) => {
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  new Function('module', 'exports', 'require', ...Object.keys(globals), outputText)(
    module,
    module.exports,
    (id) => requires[id] || (id === 'vue' ? vue : assert.fail('unexpected import ' + id)),
    ...Object.values(globals),
  );
  return module.exports;
};

// ---- 共用畫板 ----
global.DOMPoint = class {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }
  matrixTransform() {
    return this;
  }
};
function canvas(onShape) {
  const { default: PartyArtwork } = compile(
    compileScript(parse(read('components/PartyArtwork.vue')).descriptor, {
      id: 'party-artwork',
      inlineTemplate: true,
    }).content,
  );
  const props = vue.reactive({ label: '畫板', shapes: [], kind: 'line', editable: true });
  props.saving = false;
  const host = document.createElement('div');
  const app = vue.createApp({
    render: () => vue.h(PartyArtwork, { ...props, onShape: (value) => onShape(value, props) }),
  });
  app.mount(host);
  const svg = host.querySelector('svg');
  svg.setPointerCapture = () => {};
  for (const g of host.querySelectorAll('g'))
    g.getScreenCTM = () => ({
      inverse() {
        return this;
      },
    });
  const fire = (type, x, y) =>
    svg.dispatchEvent(
      Object.assign(new window.Event(type, { bubbles: true }), {
        pointerId: 1,
        button: 0,
        clientX: x,
        clientY: y,
      }),
    );
  return {
    props,
    svg,
    drag(x) {
      fire('pointerdown', x, 100);
      fire('pointermove', x + 100, 200);
      fire('pointerup', x + 100, 200);
    },
    drawn: () => (host.innerHTML.match(/ d="M/g) || []).length,
    unmount: () => app.unmount(),
  };
}
const tick = async () => {
  for (let i = 0; i < 4; i++) await vue.nextTick();
};
test('畫板：前一筆還在送出時連續拖曳，後面的圖形依序補送', async () => {
  const sent = [];
  const board = canvas((shape, props) => {
    sent.push(Math.round(shape.x1 * 1000));
    props.saving = true;
  });
  for (const x of [100, 300, 500]) board.drag(x);
  await tick();
  assert.deepEqual(sent, [100]);
  assert.equal(board.drawn(), 3, 'waiting shapes stay visible');
  for (const expected of [
    [100, 300],
    [100, 300, 500],
    [100, 300, 500],
  ]) {
    board.props.saving = false;
    await tick();
    assert.deepEqual(sent, expected);
  }
  assert.equal(board.drawn(), 0);
  board.unmount();
});
test('畫板：作畫時按下滑鼠不會選取頁面文字，停止編輯後恢復', async () => {
  const board = canvas(() => {});
  const press = () => {
    const event = new window.Event('mousedown', { bubbles: true, cancelable: true });
    board.svg.dispatchEvent(event);
    return event.defaultPrevented;
  };
  assert.equal(press(), true);
  board.props.editable = false;
  await tick();
  assert.equal(press(), false);
  board.unmount();
});
test('畫板：送出被拒絕不會卡住，停止編輯就清掉等待中的圖形', async () => {
  const sent = [];
  const board = canvas((shape) => sent.push(Math.round(shape.x1 * 1000)));
  board.drag(100);
  board.drag(300);
  await tick();
  assert.deepEqual(sent, [100, 300]);
  assert.equal(board.drawn(), 0);
  board.props.saving = true;
  await tick();
  board.drag(500);
  board.props.editable = false;
  await tick();
  board.props.saving = false;
  await tick();
  assert.deepEqual(sent, [100, 300]);
  assert.equal(board.drawn(), 0);
  board.unmount();
});

// ---- 電波畫家提示音 ----
const soundOwner = { default: null };
const party = compile(read('composables/drawing-party-sounds.ts'), {
  '../engines/game-sounds.js': soundOwner,
});
test('電波畫家：輪到自己領圖時提醒本人一次', () => {
  const { drawingPartyCue } = party;
  const before = { type: 'brainwave', phase: 'reveal', roundId: 'r1', actorId: 'a', me: 'b' };
  const mine = { ...before, phase: 'prepare', roundId: 'r2', actorId: 'b' };
  assert.deepEqual(drawingPartyCue(mine, before), { cue: 'turn', key: 'brainwave:lead:r2' });
  assert.equal(drawingPartyCue({ ...mine, me: 'a' }, before), undefined);
  assert.equal(drawingPartyCue(mine, mine), undefined);
  assert.equal(drawingPartyCue({ ...mine, interrupted: true }, before), undefined);
});
test('電波畫家：每輪作畫截止前 5 秒提醒一次，離開或隱藏時不響', async () => {
  let now = 1_000_000,
    timers = [];
  const played = [];
  const doc = { hidden: false };
  const { useBrainwaveSounds } = compile(
    read('composables/brainwave-sounds.ts'),
    {
      '../engines/audio-settings.js': {
        __esModule: true,
        default: { playEffect: (cue) => played.push(cue) },
      },
      './drawing-party-sounds': { useDrawingPartySounds() {} },
    },
    {
      document: doc,
      Date: { now: () => now },
      setTimeout: (run, ms) => {
        const timer = { run, at: now + ms };
        timers.push(timer);
        return timer;
      },
      clearTimeout: (timer) => (timers = timers.filter((t) => t !== timer)),
    },
  );
  const advance = (ms) => {
    now += ms;
    for (const timer of timers.filter((t) => t.at <= now)) {
      timers = timers.filter((t) => t !== timer);
      timer.run();
    }
  };
  const drawing = (roundId) => ({
    type: 'brainwave',
    phase: 'drawing',
    roundId,
    deadline: now + 60000,
  });
  const room = vue.reactive({ snapshot: drawing('r1'), connected: true, clockOffset: 0 });
  const scope = vue.effectScope();
  scope.run(() => useBrainwaveSounds(room));
  advance(54000);
  room.snapshot = { ...room.snapshot };
  await tick();
  assert.equal(timers.length, 1);
  advance(1000);
  assert.deepEqual(played, ['countdown-warning']);
  room.snapshot = { ...room.snapshot };
  await tick();
  advance(3000);
  assert.equal(played.length, 1);
  room.snapshot = drawing('r2');
  await tick();
  doc.hidden = true;
  advance(55000);
  assert.equal(played.length, 1);
  doc.hidden = false;
  room.snapshot = { ...drawing('r3'), deadline: now + 3000 };
  await tick();
  assert.equal(timers.length, 0);
  room.snapshot = drawing('r4');
  await tick();
  scope.stop();
  assert.equal(timers.length, 0);
});

// ---- 霧港跑團 ----
test('霧港：領隊已準備或在揭曉階段離線，房主仍可移除並交棒', () => {
  const body = read('stores/trpg.ts').match(/function mayRemoveLeader[\s\S]*?\n  }\n/)[0];
  const allowed = (phase, player = {}, host = true) =>
    compile(
      body + '\nexports.run = mayRemoveLeader;',
      {},
      {
        room: { host },
        state: {
          value: {
            phase,
            leaderId: 'l',
            me: 'h',
            players: [{ id: 'l', offline: true, ready: false, bot: false, ...player }, { id: 'h' }],
          },
        },
      },
    ).run('l');
  assert.equal(allowed('planning'), true);
  assert.equal(allowed('planning', { ready: true }), true);
  assert.equal(allowed('reveal'), true);
  assert.equal(allowed('reveal', { offline: false }), false);
  assert.equal(allowed('finished'), false);
  assert.equal(allowed('reveal', {}, false), false);
});

// ---- 畫面條件與版面 ----
test('克蘇魯結束後不顯示幸運恢復；股市錯誤與未確認操作持續顯示', () => {
  const table = read('pages/coc/CocTable.vue');
  const guard = table
    .slice(0, table.indexOf("'花費全部 '"))
    .match(/v-if="[^"]*"/g)
    .at(-2);
  assert.match(guard, /state\.phase !== 'finished'/);
  assert.match(
    read('pages/market/MarketPage.vue'),
    /:persistent="market\.failed \|\| market\.loading \|\| market\.busy \|\| !!market\.attempt"/,
  );
});
test('極簡獎勵面板只占內容高度；觀戰重新連接按鈕有自己的欄寬', () => {
  assert.match(
    read('styles/minimal.scss'),
    /&:has\(> \.match-stone-reward\) \{\s*grid-template-rows: auto /,
  );
  assert.match(
    read('styles/spectator.scss'),
    /\.vue-room-observer > \.vue-room-status-row:has\(> \.vue-button\) \{\s*grid-template-columns: [^;]* auto;/,
  );
});
for (const file of ['pages/voice-party/VoicePartyScene.vue', 'pages/draw/DrawOracle.vue'])
  test(file + ' 找不到玩家時改用結果保留的名字', () => {
    assert.match(read(file), /names\?\.find\([^)]*\)[^;]*'玩家';/s);
  });
