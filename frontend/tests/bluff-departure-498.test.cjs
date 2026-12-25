'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  { randomUUID } = require('node:crypto');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  ts = require('typescript'),
  vue = require('vue');
const { BluffRoom } = require('../../src/games/bluff'),
  { spectatorView } = require('../../src/rooms/spectator'),
  { leavePlayer } = require('../../src/rooms/lifecycle'),
  { returnToWaiting } = require('../../src/rooms/rematch');

const cache = new Map();
function load(file, stubs = {}) {
  if (cache.has(file)) return cache.get(file);
  const mod = { exports: {} };
  cache.set(file, mod.exports);
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    {
      module: mod,
      exports: mod.exports,
      document: { hidden: false, addEventListener() {}, removeEventListener() {} },
      require: (id) =>
        stubs[id] ||
        (id.startsWith('.') ? load(path.resolve(path.dirname(file), id + '.ts')) : require(id)),
    },
  );
  return mod.exports;
}
const source = (name) => path.resolve(__dirname, '../src', name);
const { readBluffSnapshot } = load(source('contracts/bluff.ts')),
  { readSpectatorSnapshot } = load(source('contracts/spectator.ts'));

const act = (r, id, action, extra = {}) =>
  r.act(id, action, { roundId: r.roundId, requestId: randomUUID(), ...extra });
const wire = (value) => JSON.parse(JSON.stringify(value));
const others = (r) => r.players.filter((p) => p.id !== r.thinkerId);
const steps = {
  choose: (r) => act(r, r.thinkerId, 'choose', { questionId: r.view(r.thinkerId).choices[0].id }),
  ready: (r) => r.players.forEach((p) => act(r, p.id, 'ready')),
  answer: (r) => others(r).forEach((p) => act(r, p.id, 'answer', { text: '說法' })),
  mark: (r) =>
    act(r, r.thinkerId, 'mark', {
      challenges: [others(r)[0].id],
      honestId: others(r)[0].id,
    }),
  decide: (r) => act(r, r.thinkerId, 'decide', { confirmed: true }),
  finish(r) {
    while (r.phase !== 'finished') {
      act(r, r.host, 'next');
      for (const step of ['choose', 'ready', 'answer', 'mark', 'decide']) steps[step](r);
    }
  },
};
const order = Object.keys(steps);
for (let reached = 0; reached <= order.length; reached++)
  test(`everyone can still read the room when a seat leaves after ${order[reached - 1] || 'start'}`, () => {
    for (const leaving of ['thinker', 'marked', 'unmarked', 'host']) {
      const r = new BluffRoom('ABC123', '離席');
      for (let i = 0; i < 4; i++) r.add('玩家' + i);
      r.start();
      for (const step of order.slice(0, reached)) steps[step](r);
      leavePlayer(
        r,
        { thinker: r.thinkerId, marked: others(r)[0].id, unmarked: others(r)[1].id, host: r.host }[
          leaving
        ],
      );
      assert.equal(r.phase, 'finished');
      for (const p of r.activePlayers())
        assert.equal(readBluffSnapshot(wire(r.view(p.id))).players.length, 3);
      assert.equal(readSpectatorSnapshot(wire(spectatorView(r))).players.length, 3);
      returnToWaiting(r, r.host);
      r.start();
      for (const p of r.activePlayers()) readBluffSnapshot(wire(r.view(p.id)));
    }
  });

test('an unaccepted spoken answer reports what the player has to do next', async () => {
  let deliver;
  const listening = vue.ref(false),
    room = vue.reactive({ connected: true }),
    state = vue.reactive({ roundId: 'r1', phase: 'discussion' }),
    submitted = [];
  const { useBluffSpeech } = load(source('pages/bluff/bluff-speech.ts'), {
    '../../stores/room': { useRoomStore: () => room },
    '../../composables/speech-captions': {
      useSpeechCaptions(send) {
        deliver = send;
        return {
          supported: true,
          listening,
          interim: vue.ref(''),
          error: vue.ref(''),
          start: () => (listening.value = true),
          stop: () => (listening.value = false),
        };
      },
    },
  });
  const scope = vue.effectScope(),
    talk = scope.run(() =>
      useBluffSpeech(
        () => state,
        async (text) => {
          submitted.push(text);
          return '請刪減後送出';
        },
      ),
    );
  talk.start();
  await vue.nextTick();
  deliver({ final: true, text: '說'.repeat(300) });
  talk.finish();
  await new Promise(setImmediate);
  assert.deepEqual(submitted, ['說'.repeat(300)]);
  assert.equal(talk.status.value, '請刪減後送出');
  assert.equal(talk.failed.value, true);
  state.roundId = 'r2';
  await vue.nextTick();
  assert.equal(talk.status.value, '');
  scope.stop();
});
