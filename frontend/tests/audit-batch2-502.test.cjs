'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { CeoRoom } = require('../../src/games/ceo-room');
const { SecondWindRoom } = require('../../src/games/second-wind/room');

const root = path.join(__dirname, '../src');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const cache = new Map();
// Loads the real contract modules, following their relative imports.
function load(file) {
  const target = path.resolve(root, file);
  if (cache.has(target)) return cache.get(target).exports;
  const module = { exports: {} };
  cache.set(target, module);
  const { outputText } = ts.transpileModule(fs.readFileSync(target, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const native = Module.createRequire(target);
  const resolve = (id) => {
    const next = path.resolve(path.dirname(target), id);
    return id.startsWith('.') && fs.existsSync(next + '.ts') ? load(next + '.ts') : native(id);
  };
  new Function('module', 'exports', 'require', outputText)(module, module.exports, resolve);
  return module.exports;
}

test('踢人與離席確認寫出每款遊戲的實際後果', () => {
  const { kickEffect, leaveEffect } = load('contracts/room.ts');
  const at = (type, phase = 'playing') => ({ type, phase });
  for (const type of ['ceo', 'second-wind', 'brainwave', 'drama-bar', 'quacks']) {
    assert.match(kickEffect(at(type)), /中止本場/, type);
    assert.match(leaveEffect(at(type)), /中止本場/, type);
    assert.doesNotMatch(kickEffect(at(type, 'finished')), /中止|電腦/, type);
  }
  assert.match(kickEffect(at('coc')), /暫停.*不能再回到這份存檔/);
  assert.match(leaveEffect(at('coc')), /暫停冒險/);
  for (const type of ['poker', 'thunder']) assert.match(kickEffect(at(type)), /電腦接手/);
  assert.doesNotMatch(kickEffect(at('lounge')), /電腦接手/);
});

for (const [type, Type, file, reader] of [
  ['ceo', CeoRoom, 'contracts/ceo.ts', 'readCeoSnapshot'],
  ['second-wind', SecondWindRoom, 'contracts/second-wind.ts', 'readAthleteSnapshot'],
])
  test(type + ' 契約接受開局名單，畫面在離席後改用名單', () => {
    const room = new Type('ABCDEF', '測試', () => 0);
    const seats = ['甲', '乙', '丙'].map((name) => room.add(name).id);
    room.start();
    const view = {
      ...JSON.parse(JSON.stringify(room.view(seats[0]))),
      serverNow: 1000,
    };
    assert.deepEqual(
      load(file)
        [reader](view)
        .game.names.map((p) => p.name),
      ['甲', '乙', '丙'],
    );
    view.game.names[0].name = '';
    assert.throws(() => load(file)[reader](view));
    const scene = read(
      type === 'ceo' ? 'pages/ceo/CeoScene.vue' : 'pages/second-wind/AthleteScene.vue',
    );
    assert.match(scene, /names\?\.find\([^)]*\)[^;]*'已離席玩家'/s);
  });

test('大廳只為可觀戰的房間顯示觀戰連結', () => {
  const page = read('pages/lobby/LobbyPage.vue');
  const links = page.match(/v-if="([^"]*)"\s*:href="[^"]*\?watch=1'"/g);
  assert.equal(links.length, 2);
  for (const link of links) assert.match(link, /room\.watchable/);
});

test('股市頁使用的色彩變數都有定義', () => {
  const styles = path.join(root, 'styles');
  const files = [
    ...fs.readdirSync(styles).map((name) => path.join(styles, name)),
    path.join(__dirname, '../../public/shared/playful-theme.css'),
  ].filter((file) => /\.s?css$/.test(file));
  const defined = new Set(
    files.flatMap((file) =>
      [...fs.readFileSync(file, 'utf8').matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]),
    ),
  );
  const used = [...read('styles/market.scss').matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]);
  assert.ok(used.length > 20);
  assert.deepEqual(
    [...new Set(used)].filter((name) => !defined.has(name)),
    [],
  );
});

test('極簡畫家：只有房主在等別人時能結束等待', () => {
  const scene = read('pages/minimal/MinimalScene.vue');
  assert.match(scene, /v-if="canHurry"[\s\S]*?actions\.command\('hurry'\)/);
  assert.match(scene, /canHurry = computed\([\s\S]*?room\.host &&[\s\S]*?deadline === null/);
});
