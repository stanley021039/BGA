'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  { randomInt, randomUUID } = require('node:crypto');
const { BluffRoom } = require('../src/games/bluff'),
  { QUESTIONS } = require('../src/games/bluff-catalog'),
  PICTURES = require('../src/games/bluff-picture-catalog.json');
const { attachMatchAchievements } = require('../src/achievements/match-tracker'),
  { captureRoom, restoreRoom } = require('../src/rooms/persistence');

const act = (r, id, action, extra = {}) =>
  r.act(id, action, { roundId: r.roundId, requestId: randomUUID(), ...extra });
const others = (r) => r.players.filter((p) => p.id !== r.thinkerId);
function room(options, seats = 3) {
  const r = new BluffRoom('ABC123', '審視', randomInt, () => 1000);
  for (let i = 0; i < seats; i++) r.add('玩家' + i);
  if (options) r.configure(r.host, options);
  return r;
}
function choose(r, index = 0) {
  act(r, r.thinkerId, 'choose', { questionId: r.view(r.thinkerId).choices[index].id });
}
function answerAll(r) {
  for (const p of r.players) act(r, p.id, 'ready');
  for (const p of others(r)) act(r, p.id, 'answer', { text: '說法' });
}
function settle(r, how, correct) {
  const target = others(r).find((p) => (r.roles[p.id] === 'honest') === correct).id;
  if (how === 'guess') return act(r, r.thinkerId, 'guess', { targetId: target, confirmed: true });
  act(r, r.thinkerId, 'mark', { challenges: [], honestId: target });
  act(r, r.thinkerId, 'decide', { confirmed: true });
}

for (const how of ['decide', 'guess'])
  test(`a match settled with ${how} earns the bluff challenges`, () => {
    for (const correct of [true, false]) {
      const r = room();
      r.achievementUnitStart = ({ participantSeatIds }) =>
        participantSeatIds.map((id) => ({ seat_id: id, user_id: randomUUID() }));
      attachMatchAchievements(r);
      r.start();
      const expected = new Map(r.players.map((p) => [p.id, new Set()]));
      for (;;) {
        choose(r);
        answerAll(r);
        const thinker = r.thinkerId;
        settle(r, how, correct);
        if (correct) expected.get(thinker).add('bluff-lie-detector');
        else
          expected
            .get(others(r).find((p) => p.name === r.results.at(-1).selectedName).id)
            .add('bluff-convincing');
        if (r.phase === 'finished') break;
        act(r, r.host, 'next');
      }
      r.matchAchievements.finish();
      for (const p of r.matchAchievements.completed.participants)
        assert.deepEqual(new Set(p.challenges), expected.get(p.seat_id));
    }
  });

for (const [mode, bank] of [
  ['text', QUESTIONS],
  ['picture', PICTURES],
]) {
  test(`${mode} choices are drawn across the catalog and passed-over ones do not return next`, () => {
    const counts = new Map(),
      matches = 300;
    for (let i = 0; i < matches; i++) {
      const r = room({ mode }, 5);
      r.start();
      const first = r.view(r.thinkerId).choices.map((q) => q.id);
      first.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
      choose(r, randomInt(3));
      answerAll(r);
      settle(r, 'decide', true);
      act(r, r.host, 'next');
      const second = r.view(r.thinkerId).choices.map((q) => q.id);
      assert.ok(!second.some((id) => first.includes(id)));
    }
    // Catalog order used to put the same two questions in ~97% of matches.
    assert.ok(Math.max(...counts.values()) < matches / 4);
    assert.ok(counts.size > bank.length / 2);
  });

  test(`${mode} level 2 hints do not give the category away and stay fixed for the round`, () => {
    const questions = bank.filter((q) => q.level === 2),
      offered = new Map();
    for (let i = 0; i < 6; i++)
      for (const q of questions) {
        const r = room({ mode });
        r.start();
        r.sequence[0] = r.choices[0] = q;
        choose(r);
        const views = r.players.map((p) => r.view(p.id).prompt.hints);
        assert.equal(new Set(views[0]).size, 3);
        assert.ok(views[0].includes(q.category));
        for (const hints of [...views, r.observerView().prompt.hints, r.view(r.host).prompt.hints])
          assert.deepEqual(hints, views[0]);
        for (const hint of views[0])
          if (hint !== q.category) offered.set(hint, (offered.get(hint) || 0) + 1);
      }
    // Every level 2 category must also turn up as a decoy.
    for (const category of new Set(questions.map((q) => q.category)))
      assert.ok(offered.get(category), category);
  });
}

test('hint decoys survive a restart, and older saves still show three categories', () => {
  const r = room({ levels: [2] });
  r.start();
  choose(r);
  const hints = r.view(r.host).prompt.hints,
    saved = structuredClone(captureRoom(r));
  const { room: restored } = restoreRoom(
    saved,
    () => new BluffRoom('ABC123', '審視', randomInt, () => 1000),
  );
  assert.deepEqual(restored.view(restored.host).prompt.hints, hints);
  delete restored.hintDecoys;
  assert.equal(new Set(restored.view(restored.host).prompt.hints).size, 3);
});
