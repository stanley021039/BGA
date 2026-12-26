const { withEngineImports } = require('../../tests/helpers/browser-modules.cjs');
('use strict');
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const vue = require('../node_modules/vue'),
  ts = require('../node_modules/typescript'),
  { parse, compileScript } = require('../node_modules/vue/compiler-sfc');
test('voice-party selection survives a same-round snapshot and locks only after confirmation', async () => {
  const room = vue.reactive({
    busy: false,
    snapshot: {
      code: 'ABCDEF',
      roundId: 'first',
      me: 'guesser',
      actorId: 'performer',
      phase: 'guessing',
      myGuesses: [],
      submissions: 0,
      players: [],
    },
    command: async (route, payload) => {
      calls.push([route, payload.action, payload.option, payload.roundId]);
      if (!accept) return false;
      room.snapshot = { ...room.snapshot, myGuesses: [payload.option] };
      return true;
    },
  });
  const calls = [];
  let accept = false;
  const file = path.resolve(__dirname, '../src/pages/voice-party/VoicePartyScene.vue');
  const script = compileScript(parse(fs.readFileSync(file, 'utf8')).descriptor, {
    id: 'voice-party-selection',
  }).content;
  const module = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(script, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    withEngineImports({
      module,
      exports: module.exports,
      crypto: { randomUUID: () => 'synthetic-request' },
      require: (id) =>
        id === 'vue'
          ? vue
          : id.includes('stores/room')
            ? { useRoomStore: () => room }
            : id.endsWith('action-sounds')
              ? { playActionFeedback() {} }
              : id.endsWith('brainwave-sounds')
                ? { useBrainwaveSounds() {} }
                : id.endsWith('room-continue')
                  ? {
                      useRoomContinue: () => ({
                        waitSeconds: vue.ref(0),
                        anyoneMayContinue: vue.ref(false),
                      }),
                    }
                  : {},
    }),
  );
  const scope = vue.effectScope();
  try {
    const scene = scope.run(() =>
      module.exports.default.setup({ type: 'drama-bar' }, { expose() {} }),
    );
    scene.selected.value = 0;
    room.snapshot = { ...room.snapshot, submissions: 1 };
    await vue.nextTick();
    assert.equal(scene.selected.value, 0);
    await scene.guess();
    assert.equal(scene.selected.value, 0, 'a failed lock preserves the selected option');
    accept = true;
    await scene.guess();
    assert.deepEqual(calls, [
      ['action', 'guess', 0, 'first'],
      ['action', 'guess', 0, 'first'],
    ]);
    assert.equal(scene.selected.value, null);
    assert.equal(scene.canGuess.value, false);
    scene.selected.value = 2;
    room.snapshot = { ...room.snapshot, roundId: 'second', myGuesses: [] };
    await vue.nextTick();
    assert.equal(scene.selected.value, null);
    assert.equal(scene.canGuess.value, true);
  } finally {
    scope.stop();
  }
});
test('mode cards share the actual queued settings and preserve host/busy guards', () => {
  const game = vue.reactive({
      editable: true,
      uncertain: false,
      settings: { mode: 'majority' },
      queue: () => calls.push(game.settings.mode),
    }),
    room = vue.reactive({ busy: false }),
    calls = [];
  const file = path.resolve(__dirname, '../src/pages/majority/MajoritySetup.vue');
  const script = compileScript(parse(fs.readFileSync(file, 'utf8')).descriptor, {
      id: 'setup-design',
    }).content,
    module = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(script, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    withEngineImports({
      module,
      exports: module.exports,
      require: (id) =>
        id === 'vue'
          ? vue
          : id.includes('stores/room')
            ? { useRoomStore: () => room }
            : id.includes('stores/majority')
              ? { useMajorityStore: () => game }
              : {},
    }),
  );
  const component = module.exports.default.setup({}, { expose() {} });
  component.selectMode('music');
  component.selectMode('music');
  assert.deepEqual(calls, ['music']);
  game.editable = false;
  component.selectMode('cruel');
  assert.equal(game.settings.mode, 'music');
  game.editable = true;
  room.busy = true;
  component.selectMode('scenario');
  assert.equal(game.settings.mode, 'music');
  room.busy = false;
  component.selectMode('scenario');
  assert.deepEqual(calls, ['music', 'scenario']);
});
test('settings templates do not emit stray angle brackets into the visible page', () => {
  for (const name of ['musicquiz/MusicQuizScene', 'majority/MajoritySetup', 'quacks/QuacksFlask']) {
    const parsed = parse(
      fs.readFileSync(path.resolve(__dirname, '../src/pages', name + '.vue'), 'utf8'),
    );
    assert.deepEqual(parsed.errors, []);
    function walk(node) {
      if (node.type === 2) assert.notEqual(node.content.trim(), '>', name);
      for (const child of node.children || []) walk(child);
    }
    walk(parsed.descriptor.template.ast);
  }
});
