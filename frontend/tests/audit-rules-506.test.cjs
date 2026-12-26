'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vue = require('vue');

const root = path.join(__dirname, '../src');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
function load(file, requires = {}) {
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  new Function('module', 'exports', 'require', outputText)(module, module.exports, (id) =>
    id === 'vue'
      ? vue
      : id.startsWith('.')
        ? requires[id] || load(path.join(path.dirname(file), id) + '.ts', requires)
        : assert.fail('unexpected import ' + id),
  );
  return module.exports;
}

test('揭曉倒數依伺服器時間計算，到時才開放，換輪重新計時', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 1_000_000 });
  // This device runs 5 seconds ahead of the server.
  const room = vue.reactive({ clockOffset: 5000 }),
    nextAt = vue.ref(null),
    scope = vue.effectScope();
  t.after(() => scope.stop());
  const state = scope.run(() =>
    load('composables/room-continue.ts').useRoomContinue(room, () => nextAt.value),
  );
  assert.equal(state.anyoneMayContinue.value, false);
  nextAt.value = 995_000 + 30_000;
  await vue.nextTick();
  assert.equal(state.waitSeconds.value, 30);
  t.mock.timers.tick(29_500);
  assert.equal(state.waitSeconds.value, 1);
  assert.equal(state.anyoneMayContinue.value, false);
  t.mock.timers.tick(500);
  assert.equal(state.anyoneMayContinue.value, true);
  nextAt.value += 40_000;
  await vue.nextTick();
  assert.equal(state.waitSeconds.value, 40);
  assert.equal(state.anyoneMayContinue.value, false);
});

test('極簡畫家：0 分且沒有勝者的結果可以讀取，有分數卻沒有勝者仍拒絕', () => {
  const { readMinimalSnapshot } = load('contracts/minimal.ts');
  const { MinimalRoom } = require('../../src/games/minimal');
  const room = new MinimalRoom('ABCDEF', '極簡', () => 0);
  for (let i = 0; i < 3; i++) room.add('玩家' + i);
  room.start();
  room.round = room.roundLimit;
  room.closeRound();
  const view = JSON.parse(JSON.stringify({ ...room.view(room.host), serverNow: 1 }));
  assert.deepEqual(readMinimalSnapshot(view).winner, { score: 0, names: [] });
  view.winner = { score: 3, names: [] };
  assert.throws(() => readMinimalSnapshot(view));
});
