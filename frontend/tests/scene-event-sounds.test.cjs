const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const read = (file) =>
  fs
    .readFileSync(path.join(__dirname, '../src', file), 'utf8')
    .replace(/^import .*;\r?\n/gm, '')
    .replace(/export default .*;?/g, '')
    .replace(/export (function|const) /g, '$1 ');
function fixture() {
  let clock = 0,
    serial = 0;
  const listeners = new Map(),
    timers = new Map(),
    played = [],
    stopped = [];
  const target = (prefix) => ({
    hidden: false,
    addEventListener(type, fn) {
      listeners.set(prefix + type, [...(listeners.get(prefix + type) || []), fn]);
    },
    removeEventListener(type, fn) {
      listeners.set(
        prefix + type,
        (listeners.get(prefix + type) || []).filter((f) => f !== fn),
      );
    },
  });
  const document = target('d:'),
    window = target('w:');
  window.document = document;
  const AudioSettings = {
    playEffect(cue, options) {
      const clip = { cue, options };
      played.push(clip);
      return clip;
    },
    stopEffect(clip) {
      stopped.push(clip);
    },
  };
  const scope = {
    window,
    document,
    AudioSettings,
    performance: { now: () => clock },
    Date: { now: () => clock },
    abilities: require('../../public/shared/boss-abilities.json'),
    bossRules: require('../../public/shared/boss-rules.json'),
    setTimeout(fn, ms) {
      timers.set(++serial, { fn, at: clock + ms });
      return serial;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  };
  vm.runInNewContext(
    read('services/boss-transformation.js') +
      '\n' +
      read('services/boss-transformation-sounds.js') +
      '\n' +
      read('engines/game-sounds.js') +
      '\n' +
      read('services/scene-pickup-sounds.js') +
      '\nthis.transform=playBossTransformationSounds;this.pickups=createScenePickupSounds;',
    scope,
  );
  return {
    scope,
    played,
    stopped,
    timers,
    document,
    advance(ms, late = false) {
      const until = clock + ms;
      for (const [id, timer] of [...timers].sort((a, b) => a[1].at - b[1].at))
        if (timer.at <= until && timers.has(id)) {
          clock = late ? until : timer.at;
          timers.delete(id);
          timer.fn();
        }
      clock = until;
    },
    fire(key) {
      for (const fn of [...(listeners.get(key) || [])]) fn();
    },
    listenerCount: () => [...listeners.values()].reduce((n, f) => n + f.length, 0),
  };
}
test('shatter cue follows each real sphere reveal, stops charge and cleans the owner', () => {
  for (const [phase, remaining] of [
    [2, 1188],
    [3, 1404],
  ]) {
    const h = fixture(),
      stop = h.scope.transform('mutalith', phase, remaining),
      base = h.listenerCount();
    h.advance(remaining - 1);
    assert.equal(h.played.length, 1);
    h.advance(1);
    assert.equal(h.played.at(-1).cue, 'combat-shatter');
    assert.equal(h.stopped[0], h.played[0]);
    h.advance(900);
    assert.equal(h.timers.size, 0);
    assert.ok(h.listenerCount() < base);
    stop();
  }
});
test('recovered transforms wait only remaining time; cancelled, hidden and late bursts stay silent', () => {
  const h = fixture();
  h.scope.transform('mutalith', 2, 400);
  assert.equal(h.played.length, 0);
  h.advance(400);
  assert.equal(h.played[0].cue, 'combat-shatter');
  for (const reason of ['stop', 'hidden', 'pagehide', 'late']) {
    const f = fixture(),
      stop = f.scope.transform('mutalith', 2, 1188);
    if (reason === 'stop') stop();
    if (reason === 'hidden') {
      f.document.hidden = true;
      f.fire('d:visibilitychange');
    }
    if (reason === 'pagehide') f.fire('w:pagehide');
    f.advance(reason === 'late' ? 1400 : 1188, reason === 'late');
    assert.equal(f.played.filter((c) => c.cue === 'combat-shatter').length, 0);
    assert.equal(f.timers.size, 0);
  }
});
test('own fresh pickups play once, historical, other-player, reconnect and hidden events stay silent', () => {
  const h = fixture(),
    sound = h.scope.pickups();
  const snapshot = (at, id, who = 'self') => ({
    selfId: 'self',
    serverNow: at,
    visitors: [{ id: who, pickupEffects: { last: { id, at } } }],
  });
  sound.update(snapshot(100, 'old'), true);
  assert.equal(h.played.length, 0);
  h.advance(300);
  sound.update(snapshot(400, 'new'), true);
  sound.update(snapshot(400, 'new'), true);
  assert.equal(h.played.length, 1);
  h.advance(300);
  sound.update(snapshot(700, 'other', 'other'), true);
  assert.equal(h.played.length, 1);
  sound.update(snapshot(800, 'offline'), false);
  h.advance(300);
  sound.update(snapshot(1100, 'recovered'), true);
  assert.equal(h.played.length, 1);
  h.document.hidden = true;
  h.fire('d:visibilitychange');
  sound.update(snapshot(1200, 'hidden'), true);
  assert.equal(h.played.length, 1);
  sound.destroy();
  assert.ok(h.stopped.includes(h.played[0]));
});

test('sealed fusion stays quiet while the cards assemble and shatters on the delayed reveal', () => {
  const h = fixture();
  h.scope.transform('sealed-titan', 2, 1988);
  h.advance(799);
  assert.equal(h.played.length, 0);
  h.advance(1);
  assert.equal(h.played[0].cue, 'combat-block');
  h.advance(1187);
  assert.equal(h.played.length, 1);
  h.advance(1);
  assert.equal(h.played[1].cue, 'combat-shatter');
});
