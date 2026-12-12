const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('./helpers/browser-modules.cjs'),
  path = require('node:path'),
  { createHash } = require('node:crypto'),
  vm = require('node:vm');
const source = (file) => fs.readFileSync(path.join(__dirname, '../public/shared', file), 'utf8');
test('invitation notifications share effect preferences and the global cap while leaving the two game slots unchanged', () => {
  const ui = harness();
  assert.ok(ui.api.playEffect('turn'));
  assert.ok(ui.api.playEffect('dice-roll'));
  assert.equal(ui.api.playEffect('turn'), undefined, 'game cap remains two');
  const invitation = ui.api.playEffect('invitation');
  assert.ok(invitation);
  assert.equal(invitation.src, '/assets/game-sounds/turn.wav');
  assert.equal(invitation.volume, 0.25);
  assert.ok(ui.api.playEffect('invitation'));
  assert.equal(ui.api.playEffect('invitation'), undefined, 'global cap remains four');
  ui.api.set('effects', { enabled: false });
  assert.ok(invitation.paused);
  const created = ui.clips.length;
  assert.equal(ui.api.playEffect('invitation'), undefined);
  assert.equal(ui.clips.length, created, 'muted notifications never load audio');
});
test('chant audio tolerates a two-second load but still cancels after three seconds and releases its slot', () => {
  for (const cue of ['you-say-run', 'il-vento-doro', 'attack-on-titan', 'swordland', 'unicorn']) {
    const ui = harness({}, false, false, { play: () => new Promise(() => {}) });
    const clip = ui.api.playEffect('gacha-chant-' + cue);
    assert.ok(clip);
    ui.advance(2000);
    assert.equal(clip.paused, false);
    clip.onplaying();
    ui.advance(1500);
    assert.equal(clip.paused, false, 'the load deadline was replaced after playing');
    ui.api.stopEffect(clip);
    const stalled = ui.api.playEffect('gacha-chant-' + cue);
    ui.advance(3000);
    assert.equal(stalled.paused, true);
    assert.ok(ui.api.playEffect('gacha-chant-' + cue), 'a stalled recording releases its voice');
  }
});
function harness(saved = {}, blocked = false, storageBlocked = false, musicNetwork = {}) {
  const storage = new Map(Object.entries(saved)),
    listeners = new Map(),
    clips = [],
    nodes = new Map(),
    requests = [];
  const node = (id) => {
    if (!nodes.has(id))
      nodes.set(id, {
        hidden: false,
        value: '',
        children: [],
        dataset: {},
        textContent: '',
        innerHTML: '',
        attributes: {},
        classList: { toggle() {} },
        querySelector: node,
        append(...children) {
          this.children.push(...children);
        },
        replaceChildren(...children) {
          this.children = children;
        },
        setAttribute(k, v) {
          this.attributes[k] = v;
        },
        getAttribute(k) {
          return this.attributes[k];
        },
      });
    return nodes.get(id);
  };
  const document = {
    hidden: false,
    createElement: () => node('panel'),
    body: { dataset: {}, append() {} },
    querySelector: () => null,
    addEventListener(type, fn) {
      const key = 'document:' + type;
      listeners.set(key, [...(listeners.get(key) || []), fn]);
    },
  };
  const window = {
    addEventListener(type, fn) {
      listeners.set('window:' + type, [...(listeners.get('window:' + type) || []), fn]);
    },
  };
  class Audio {
    constructor(src) {
      this.src = src;
      this.volume = 1;
      this.paused = true;
      this.currentTime = 0;
      this.readyState = 1;
      this.plays = 0;
      this.pauses = 0;
      clips.push(this);
    }
    play() {
      this.plays++;
      if (blocked) return Promise.reject(Error('autoplay'));
      this.paused = false;
      return musicNetwork.play?.() || Promise.resolve();
    }
    pause() {
      this.pauses++;
      this.paused = true;
    }
    load() {}
    addEventListener() {}
    removeAttribute(key) {
      delete this[key];
    }
  }
  const timers = new Map();
  const deadlines = new Map();
  let elapsed = 0;
  let timerId = 0;
  const handoff = musicNetwork.handoff || new Map();
  const context = {
    sessionStorage: {
      getItem: (key) => handoff.get(key) ?? null,
      setItem: (key, value) => handoff.set(key, value),
      removeItem: (key) => handoff.delete(key),
    },
    window,
    document,
    Audio,
    localStorage: {
      getItem(k) {
        if (storageBlocked) throw Error('storage blocked');
        return storage.get(k) ?? null;
      },
      setItem(k, v) {
        if (storageBlocked) throw Error('storage blocked');
        storage.set(k, String(v));
      },
    },
    Date,
    setTimeout(fn, ms) {
      const id = ++timerId;
      timers.set(id, fn);
      deadlines.set(id, elapsed + (ms || 0));
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id);
      deadlines.delete(id);
    },
    setInterval() {},
    MutationObserver: class {
      observe() {}
    },
    Option: class {
      constructor(text, value) {
        this.text = text;
        this.value = value;
      }
    },
    fetch: async (url, options = {}) => {
      requests.push(url);
      if (musicNetwork.fetch) return musicNetwork.fetch(url, options);
      return {
        ok: true,
        json: async () =>
          url.includes('room-music')
            ? {
                version: 1,
                serverNow: Date.now(),
                playing: true,
                position: 0,
                loop: false,
                track: { id: 'sample', title: '測試', duration: 60 },
              }
            : { tracks: [] },
      };
    },
  };
  vm.runInNewContext(source('audio-settings.js'), context);
  return {
    api: window.AudioSettings,
    storage,
    clips,
    nodes,
    requests,
    document,
    window,
    advance(ms) {
      const until = elapsed + ms;
      for (;;) {
        const next = [...deadlines].filter(([, at]) => at <= until).sort((a, b) => a[1] - b[1])[0];
        if (!next) break;
        elapsed = next[1];
        const fn = timers.get(next[0]);
        timers.delete(next[0]);
        deadlines.delete(next[0]);
        fn?.();
      }
      elapsed = until;
    },
    loadMusic(room = { code: 'ABC123', host: false }) {
      vm.runInNewContext(source('table-music.js'), context);
      window.TableMusic.update(room);
    },
    fire(key, event = {}) {
      for (const fn of listeners.get(key) || []) fn(event);
    },
  };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));
test('pickup audio stays subtle under live volume changes and shatter follows global mute', () => {
  const ui = harness();
  ui.api.set('effects', { enabled: true, volume: 0.5 });
  const pickup = ui.api.playEffect('combat-pickup');
  assert.ok(pickup);
  assert.ok(pickup.src.endsWith('/gacha-glint.mp3'));
  assert.equal(pickup.volume, 0.11);
  ui.api.set('effects', { volume: 0.25 });
  assert.equal(pickup.volume, 0.055);
  const shatter = ui.api.playEffect('combat-shatter');
  assert.ok(shatter);
  assert.equal(shatter.volume, 0.25);
  ui.api.set('effects', { enabled: false });
  assert.ok(pickup.paused && shatter.paused);
  const count = ui.clips.length;
  assert.equal(ui.api.playEffect('combat-pickup'), undefined);
  assert.equal(ui.clips.length, count);
});
test('draw and decline recordings tolerate slow startup and keep their full playback window', () => {
  for (const [cue, duration] of [
    ['ingredient-draw', 1580],
    ['quacks-stop', 1811],
  ]) {
    const ui = harness(),
      clip = ui.api.playEffect(cue);
    assert.ok(clip);
    ui.advance(1500);
    assert.ok(clip.src, cue + ' must not be discarded before delayed decoding starts');
    clip.onplaying();
    ui.advance(duration - 50);
    assert.ok(clip.src, cue + ' keeps its duration after actual start');
    ui.advance(100);
    assert.equal(clip.src, undefined);
  }
});
const musicSnapshot = (trackId = 'sample', version = 1) => ({
  version,
  serverNow: Date.now(),
  playing: true,
  position: 0,
  loop: false,
  mode: 'none',
  track: { id: trackId, title: '朋友上傳的歌', duration: 60 },
});
const musicReply = (value) => ({ ok: true, json: async () => value });

test('preferences keep independent music/effect levels across navigation; one migration for old levels', () => {
  const first = harness({
    'ah-music-listen': 'on',
    'ah-music-volume': '0.61',
    'ah-gift-volume': '0.42',
  });
  assert.equal(first.api.get().music.enabled, true);
  assert.equal(first.api.get().music.volume, 0.61);
  assert.equal(first.api.get().effects.volume, 0.42);
  first.api.set('effects', { enabled: true, volume: 0.18 });
  first.api.set('music', { volume: 0.77 });
  const next = harness(Object.fromEntries(first.storage));
  assert.equal(next.api.get().music.volume, 0.77);
  assert.equal(next.api.get().effects.volume, 0.18);
  assert.equal(next.api.get().effects.enabled, true);
  next.api.get().effects.volume = 1;
  assert.equal(next.api.get().effects.volume, 0.18);
});
test('invalid settings never create an invalid audio volume; unavailable storage still works', () => {
  for (const raw of ['broken', '{"music":{"volume":-4},"effects":{"volume":"1","enabled":"on"}}']) {
    const ui = harness({ 'ah-audio-settings': raw });
    assert.equal(ui.api.get().music.volume, 0.3);
    assert.equal(ui.api.get().effects.volume, 0.25);
    assert.equal(ui.api.get().effects.enabled, true);
  }
  const ui = harness();
  for (const volume of [NaN, Infinity, -1, 2, '0.3']) ui.api.set('effects', { volume });
  assert.equal(ui.api.get().effects.volume, 0.25);
  const denied = harness({}, false, true);
  denied.api.set('effects', { enabled: true, volume: 0.8 });
  assert.equal(denied.api.playEffect('confirm').volume, 0.8);
});
test('all effect clips use the common volume, update live, and stop immediately when muted or at zero', () => {
  const ui = harness();
  ui.api.set('effects', { enabled: false });
  assert.equal(ui.api.playEffect('confirm'), undefined);
  ui.api.set('effects', { enabled: true, volume: 0.2 });
  const a = ui.api.playEffect('confirm'),
    b = ui.api.playEffect('reveal');
  assert.equal(a.volume, 0.2);
  assert.equal(b.volume, 0.2);
  ui.api.set('effects', { volume: 0.8 });
  assert.equal(a.volume, 0.8);
  assert.equal(b.volume, 0.8);
  ui.api.set('effects', { enabled: false });
  assert.equal(a.paused, true);
  assert.equal(b.paused, true);
  assert.equal(a.currentTime, 0);
  ui.api.set('effects', { enabled: true });
  assert.equal(a.plays, 1);
  const c = ui.api.playEffect('confirm');
  ui.api.set('effects', { volume: 0 });
  assert.equal(c.paused, true);
  assert.equal(ui.api.playEffect('confirm'), undefined);
});
test('hidden pages never play new effects and navigation clears in-flight effects', () => {
  const ui = harness();
  ui.api.set('effects', { enabled: true });
  const clip = ui.api.playEffect('confirm');
  ui.document.hidden = true;
  ui.fire('document:visibilitychange');
  assert.equal(clip.paused, true);
  assert.equal(ui.api.playEffect('reveal'), undefined);
  ui.document.hidden = false;
  const next = ui.api.playEffect('confirm');
  ui.fire('window:pagehide');
  assert.equal(next.paused, true);
});
test('storage changes propagate across open games without inventing a playback gesture', () => {
  const ui = harness();
  const events = [];
  const unsubscribe = ui.api.subscribe((settings, meta) => events.push({ settings, meta }));
  ui.storage.set(
    'ah-audio-settings',
    JSON.stringify({
      music: { enabled: true, volume: 0.4 },
      effects: { enabled: true, volume: 0.6 },
    }),
  );
  ui.fire('window:storage', { key: 'ah-audio-settings' });
  assert.equal(events.at(-1).settings.effects.volume, 0.6);
  assert.equal(events.at(-1).meta.gesture, false);
  unsubscribe();
  const count = events.length;
  ui.api.set('music', { volume: 0.7 });
  assert.equal(events.length, count);
});
test('music library previews share preferences and release their listeners when removed', () => {
  const ui = harness(),
    handlers = new Map(),
    audio = {
      volume: 1,
      muted: false,
      addEventListener(type, fn) {
        handlers.set(type, fn);
      },
      removeEventListener(type) {
        handlers.delete(type);
      },
    };
  const unbind = ui.api.bindPreview(audio);
  assert.equal(audio.volume, 0.3);
  assert.equal(audio.muted, true);
  handlers.get('play')();
  assert.equal(audio.muted, false);
  ui.api.set('music', { volume: 0.7 });
  assert.equal(audio.volume, 0.7);
  audio.volume = 0.4;
  handlers.get('volumechange')();
  assert.equal(ui.api.get().music.volume, 0.4);
  audio.muted = true;
  handlers.get('volumechange')();
  assert.equal(ui.api.get().music.enabled, false);
  unbind();
  ui.api.set('music', { volume: 0.8 });
  assert.equal(audio.volume, 0.4);
  assert.equal(handlers.size, 0);
});

test('effects default on, migrate legacy off once, and retain a subsequent explicit mute across navigation', () => {
  const first = harness();
  assert.equal(first.api.get().effects.enabled, true);
  assert.equal(first.api.get().music.enabled, false);
  const migrated = harness({
    'ah-audio-settings': JSON.stringify({
      version: 1,
      music: { enabled: false, volume: 0.61 },
      effects: { enabled: false, volume: 0.18 },
    }),
  });
  assert.equal(migrated.api.get().effects.enabled, true);
  assert.equal(migrated.api.get().effects.volume, 0.18);
  migrated.api.set('effects', { enabled: false });
  const next = harness(Object.fromEntries(migrated.storage));
  assert.equal(next.api.get().effects.enabled, false);
  assert.equal(next.api.get().effects.volume, 0.18);
  assert.equal(next.api.get().music.volume, 0.61);
});

test('majority settlement uses the uploaded settlement clip without changing generic reveal cues', () => {
  const ui = harness();
  const clip = ui.api.playEffect('majority-settlement');
  assert.equal(clip.src, '/assets/game-sounds/quacks-settlement-user.wav');
});

test('Quacks draw and stop use the newly supplied voice clips and keep mute preferences', () => {
  const ui = harness();
  assert.equal(
    ui.api.playEffect('ingredient-draw').src,
    '/assets/game-sounds/quacks-push-user.wav',
  );
  assert.equal(ui.api.playEffect('quacks-stop').src, '/assets/game-sounds/quacks-decline-user.wav');
  ui.api.set('effects', { enabled: false });
  assert.ok(!ui.api.playEffect('ingredient-draw'));
});

test('all five ping cues use playable WAV paths, shared volume and mute', async () => {
  const ui = harness();
  for (const type of ['ping', 'attention', 'question', 'help', 'look']) {
    const clip = ui.api.playEffect('ping-' + type);
    await tick();
    assert.equal(clip.src, '/assets/game-sounds/ping-' + type + '.wav');
    assert.equal(clip.volume, 0.25);
    assert.equal(clip.paused, false);
    assert.equal(clip.plays, 1);
    clip.onended();
  }
  assert.equal(ui.clips.length, 5);
  ui.api.set('effects', { enabled: false });
  assert.equal(ui.api.playEffect('ping-attention'), undefined);
  assert.equal(ui.clips.length, 5);
});

test('selectable voice pings play their MP3 files', async () => {
  const voices = require('../public/shared/ping-voices.json');
  for (const { id } of voices) {
    const ui = harness();
    const clip = ui.api.playEffect('ping-voice-' + id);
    await tick();
    assert.equal(clip.src, '/assets/game-sounds/ping-voice-' + id + '.mp3');
    assert.equal(clip.volume, 0.25);
    clip.onended();
  }
});
test('every published voice ping matches its user-provided source manifest', () => {
  const directory = path.join(__dirname, '../public/assets/game-sounds');
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'ping-voice-manifest.json')));
  const voices = require('../public/shared/ping-voices.json');
  assert.deepEqual(
    manifest.cues.map(({ id, label }) => ({ id, label })),
    voices.map(({ id, label }) => ({ id: 'ping-voice-' + id, label })),
  );
  for (const cue of manifest.cues) {
    const bytes = fs.readFileSync(path.join(directory, cue.file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), cue.sha256, cue.id);
    assert.ok(bytes.length > 1000, cue.id);
  }
});

test('result samples pause registered song playback, preserve position and resume only after the final interruption', async () => {
  const ui = harness({
      'ah-audio-settings': JSON.stringify({
        version: 2,
        music: { enabled: true, volume: 0.4 },
        effects: { enabled: true, volume: 0.5 },
      }),
    }),
    song = { paused: false, time: 12.75, plays: 0 };
  const unbind = ui.api.registerMusic({
    isPlaying: () => !song.paused,
    pause: () => {
      song.paused = true;
    },
    resume: () => {
      song.paused = false;
      song.plays++;
    },
  });
  const batch = ui.api.suspendMusic();
  const clip = ui.api.playEffect('correct');
  assert.equal(song.paused, true);
  assert.ok(clip.src.endsWith('/correct-user.mp3'));
  clip.onended();
  assert.equal(song.paused, true);
  const failure = ui.api.playEffect('incorrect');
  assert.ok(failure.src.endsWith('/incorrect-user.mp3'));
  failure.onended();
  assert.equal(song.paused, true);
  batch();
  assert.equal(song.paused, false);
  assert.equal(song.plays, 1);
  assert.equal(song.time, 12.75);
  unbind();
});
test('removed previews and disabled personal music are never restarted by a result cue', () => {
  const ui = harness({
    'ah-audio-settings': JSON.stringify({
      version: 2,
      music: { enabled: true, volume: 0.4 },
      effects: { enabled: true, volume: 0.5 },
    }),
  });
  let resumed = 0;
  const off = ui.api.registerMusic({
    isPlaying: () => true,
    pause() {},
    resume() {
      resumed++;
    },
  });
  const clip = ui.api.playEffect('incorrect');
  off();
  clip.onended();
  assert.equal(resumed, 0);
  ui.api.registerMusic({
    isPlaying: () => true,
    pause() {},
    resume() {
      resumed++;
    },
  });
  const next = ui.api.playEffect('correct');
  ui.api.set('music', { enabled: false });
  next.onended();
  assert.equal(resumed, 0);
});

test('a disabled result cue never interrupts music', () => {
  const ui = harness({
    'ah-audio-settings': JSON.stringify({
      version: 2,
      music: { enabled: true, volume: 0.4 },
      effects: { enabled: false, volume: 0.5 },
    }),
  });
  let pauses = 0,
    resumes = 0;
  ui.api.registerMusic({
    isPlaying: () => true,
    pause() {
      pauses++;
    },
    resume() {
      resumes++;
    },
  });
  assert.equal(ui.api.playEffect('incorrect'), undefined);
  assert.equal(pauses, 0);
  assert.equal(resumes, 0);
});

test('arena countdown plays separate short clips without seeking', () => {
  const ui = harness();
  const clip = ui.api.playEffect('arena-countdown');
  assert.equal(clip.src, '/assets/game-sounds/arena-countdown-tick.mp3');
  assert.equal(clip.currentTime, 0);
  ui.api.stopEffect(clip);
  const bell = ui.api.playEffect('arena-countdown-bell');
  assert.equal(bell.src, '/assets/game-sounds/arena-countdown-bell.mp3');
  assert.equal(bell.currentTime, 0);
});

test('boss warning follows effect volume and the global mute switch', () => {
  const ui = harness();
  ui.api.set('effects', { enabled: true, volume: 0.25 });
  const clip = ui.api.playEffect('boss-warning');
  assert.equal(clip.src, '/assets/game-sounds/boss-warning-megaman-x4.mp3');
  const recording = require('node:fs').readFileSync(
    path.join(__dirname, '../public/assets/game-sounds/boss-warning-megaman-x4.mp3'),
  );
  assert.equal(
    createHash('sha256').update(recording).digest('hex'),
    '767abc2dac81f92b45387070d51897b35fc4159f7c9ff8ae84a2cf643129ad11',
  );
  assert.equal(clip.volume, 0.25);
  ui.api.set('effects', { enabled: false });
  assert.equal(clip.paused, true);
  assert.equal(ui.api.playEffect('boss-warning'), undefined);
});

test('arena countdown retains a reserved slot when other effects fill playback', () => {
  const ui = harness();
  for (const cue of ['turn', 'dice-roll', 'invitation', 'invitation'])
    assert.ok(ui.api.playEffect(cue));
  assert.equal(ui.api.playEffect('turn'), undefined);
  assert.ok(ui.api.playEffect('arena-countdown'));
  assert.equal(ui.api.playEffect('arena-countdown'), undefined);
});

test('boss warning retains the important sound slot during dense combat and still respects mute', () => {
  const ui = harness();
  ui.document.body.className = 'scene-ui-hidden motion-reduced';
  for (const cue of ['turn', 'dice-roll', 'invitation', 'invitation'])
    assert.ok(ui.api.playEffect(cue));
  assert.equal(ui.api.playEffect('shot'), undefined);
  const warning = ui.api.playEffect('boss-warning');
  assert.ok(warning);
  assert.equal(ui.api.playEffect('boss-warning'), undefined, 'one important warning at a time');
  ui.api.set('effects', { enabled: false });
  assert.equal(warning.paused, true);
  assert.equal(ui.api.playEffect('boss-warning'), undefined);
});

test('cold boss warning loading is not cancelled at the ordinary one-second sound deadline', async () => {
  const ui = harness();
  const warning = ui.api.playEffect('boss-warning');
  ui.advance(1500);
  assert.equal(warning.paused, false);
  warning.onplaying();
  await tick();
  ui.advance(3000);
  assert.equal(warning.paused, false);
  ui.api.stopEffect(warning);
  assert.equal(warning.paused, true);
  assert.equal(ui.clips.length, 1);
});

test('boss stage break plays the supplied short clip with effect gain and rejects late playback', () => {
  const ui = harness();
  const shatter = ui.api.playEffect('boss-shatter');
  assert.equal(shatter.src, '/assets/game-sounds/boss-stage-shatter.mp3');
  assert.equal(shatter.volume, 0.25);
  ui.advance(179);
  assert.equal(shatter.paused, false);
  ui.advance(1);
  assert.equal(shatter.paused, true);
  const next = ui.api.playEffect('boss-shatter');
  next.onplaying();
  ui.api.set('effects', { volume: 0.5 });
  assert.equal(next.volume, 0.5);
  ui.api.set('effects', { enabled: false });
  assert.equal(next.paused, true);
  assert.equal(ui.api.playEffect('boss-shatter'), undefined);
});

test('combat cues reuse existing short assets, honour effect caps and discard late starts after 180ms', () => {
  for (const [cue, file] of [
    ['combat-hit', 'slam.wav'],
    ['combat-critical', 'slam.wav'],
    ['combat-heavy', 'quacks-explosion.wav'],
    ['combat-block', 'gacha-glint.mp3'],
  ]) {
    const ui = harness(),
      clip = ui.api.playEffect(cue);
    assert.ok(clip);
    assert.equal(clip.src, '/assets/game-sounds/' + file);
    ui.advance(179);
    assert.ok(clip.src);
    ui.advance(1);
    assert.equal(clip.src, undefined);
    const started = ui.api.playEffect(cue);
    started.onplaying();
    ui.advance(200);
    assert.ok(started.src);
    assert.ok(ui.api.playEffect('combat-hit'));
    assert.equal(ui.api.playEffect('combat-hit'), undefined);
    ui.api.set('effects', { enabled: false });
    assert.ok(started.paused);
    const before = ui.clips.length;
    assert.equal(ui.api.playEffect(cue), undefined);
    assert.equal(ui.clips.length, before);
  }
});

function installTeleportContext(ui, pending = false) {
  const contexts = [],
    nodes = [],
    gains = [],
    sources = [];
  let resume;
  const parameter = () => ({
    value: 0,
    events: [],
    setValueAtTime(value, at) {
      this.events.push({ value, at });
    },
    exponentialRampToValueAtTime(value, at) {
      this.events.push({ value, at });
    },
  });
  const node = (kind) => {
    const n = {
      kind,
      disconnected: false,
      started: [],
      stopped: [],
      gain: parameter(),
      frequency: parameter(),
      Q: parameter(),
      connect(target) {
        this.connectedTo = target;
      },
      disconnect() {
        this.disconnected = true;
      },
      start(at) {
        this.started.push(at);
      },
      stop(at) {
        this.stopped.push(at);
      },
    };
    nodes.push(n);
    if (kind === 'gain') gains.push(n);
    if (['noise', 'chirp'].includes(kind)) sources.push(n);
    return n;
  };
  ui.window.AudioContext = class {
    constructor() {
      this.sampleRate = 48000;
      this.currentTime = 0;
      this.destination = {};
      this.closed = false;
      this.buffers = 0;
      contexts.push(this);
    }
    createBuffer(_channels, length, rate) {
      this.buffers++;
      assert.ok(length <= rate * 0.76);
      const samples = new Float32Array(length);
      return { getChannelData: () => samples };
    }
    createBufferSource() {
      return node('noise');
    }
    createBiquadFilter() {
      return node('filter');
    }
    createOscillator() {
      return node('chirp');
    }
    createGain() {
      return node('gain');
    }
    resume() {
      return pending ? new Promise((done) => (resume = done)) : Promise.resolve();
    }
    suspend() {
      return Promise.resolve();
    }
    close() {
      this.closed = true;
      return Promise.resolve();
    }
  };
  return {
    contexts,
    nodes,
    output: () => gains.findLast((gain) => gain.connectedTo === contexts.at(-1).destination),
    sources,
    resume: () => resume?.(),
  };
}
test('teleport synthesis is soft, bounded, shares game caps and follows live volume/mute', async () => {
  const ui = harness(),
    synth = installTeleportContext(ui);
  const clip = ui.api.playEffect('teleport');
  assert.ok(clip);
  await tick();
  assert.equal(ui.clips.length, 0, 'no media request');
  assert.equal(synth.contexts.length, 1);
  assert.equal(synth.output().gain.value, 0.25 * 0.7);
  assert.equal(synth.sources[0].stopped[0], 0.42);
  assert.equal(synth.sources[1].stopped[0], 0.36);
  assert.equal(ui.api.playEffect('teleport'), undefined, 'one synth voice');
  assert.ok(ui.api.playEffect('shot'));
  assert.equal(ui.api.playEffect('shot'), undefined, 'existing two-game cap');
  ui.api.set('effects', { volume: 0.5 });
  assert.equal(synth.output().gain.value, 0.5 * 0.7);
  ui.api.set('effects', { enabled: false });
  assert.ok(synth.contexts[0].closed);
  assert.ok(synth.nodes.every((n) => n.disconnected));
  assert.equal(ui.api.playEffect('teleport'), undefined);
  assert.equal(synth.contexts.length, 1);
});
test('the ultimate cast cue is short, uses the boosted gain, and takes priority over teleport', async () => {
  const ui = harness(),
    synth = installTeleportContext(ui);
  assert.ok(ui.api.playEffect('teleport'));
  await tick();

  const cast = ui.api.playEffect('ultimate-cast');
  assert.ok(cast);
  await tick();
  assert.ok(synth.sources[0].disconnected);
  assert.equal(synth.contexts.length, 1);
  assert.equal(synth.output().gain.value, 0.25 * 0.765 * 2);
  const castSources = synth.sources.slice(2);
  assert.deepEqual(
    castSources.map((node) => node.stopped[0]),
    [0.76],
  );
  const buffer = castSources[0].buffer;
  const samples = buffer.getChannelData(0);
  assert.equal(samples.length, 36480);
  assert.ok(samples.every((sample) => Math.abs(sample * 1.53) < 1));
  const tail = samples.slice(28800, 33600);
  const tailRms = Math.sqrt(tail.reduce((energy, value) => energy + value ** 2, 0) / tail.length);
  assert.ok(tailRms > 0.015 && tailRms < 0.025, 'the horn sustains through the tail');
  assert.equal(Math.abs(samples.at(-1)), 0);
  assert.equal(ui.clips.length, 0, 'no media request');
  ui.advance(600);
  assert.equal(castSources[0].disconnected, false, 'the old timeout does not cut off the tail');
  assert.equal(ui.api.playEffect('ultimate-cast'), undefined);
  castSources[0].onended();
  assert.ok(ui.api.playEffect('ultimate-cast'));
  await tick();
  assert.equal(synth.sources.at(-1).buffer, buffer);
  ui.api.set('effects', { enabled: false });
  assert.ok(synth.sources.at(-1).disconnected);
  assert.equal(ui.api.playEffect('ultimate-cast'), undefined);
});

test('teleport reuses a single buffer, cancels late startup and cleans up on hidden/pagehide', async () => {
  const ui = harness(),
    synth = installTeleportContext(ui);
  ui.api.playEffect('teleport');
  await tick();
  synth.sources[0].onended();
  ui.api.playEffect('teleport');
  await tick();
  assert.equal(synth.contexts.length, 1);
  assert.equal(synth.contexts[0].buffers, 1);
  ui.document.hidden = true;
  ui.fire('document:visibilitychange');
  assert.ok(synth.contexts[0].closed);
  assert.ok(synth.nodes.every((n) => n.disconnected));
  const late = harness(),
    slow = installTeleportContext(late, true);
  late.api.playEffect('teleport');
  late.advance(180);
  slow.resume();
  await tick();
  assert.ok(slow.sources.every((n) => !n.started.length));
  late.fire('window:pagehide');
  assert.ok(slow.contexts[0].closed);
});
test('the ultimate cast remains audible when ordinary effects and the boss warning are playing', async () => {
  const ui = harness(),
    synth = installTeleportContext(ui);
  const shot = ui.api.playEffect('shot');
  const pickup = ui.api.playEffect('combat-pickup');
  const warning = ui.api.playEffect('boss-warning');
  assert.ok(shot && pickup && warning);
  assert.equal(ui.api.playEffect('teleport'), undefined);

  const cast = ui.api.playEffect('ultimate-cast');
  assert.ok(cast, 'the ultimate cue has a dedicated voice');
  await tick();
  assert.equal(synth.sources[0].stopped[0], 0.76);
  assert.equal(ui.api.playEffect('ultimate-cast'), undefined, 'only one ultimate cue at a time');
  assert.equal(ui.api.playEffect('shot'), undefined, 'the ordinary cap still holds');
  ui.api.set('effects', { enabled: false });
  assert.ok(synth.sources[0].disconnected);
});

test('gacha and combat cues finish across background tabs while ordinary cues stop', () => {
  const ui = harness();
  const gacha = ui.api.playEffect('gacha-chant-unicorn');
  const hit = ui.api.playEffect('combat-hit');
  const ordinary = ui.api.playEffect('invitation');
  assert.ok(gacha && hit && ordinary);
  gacha.onplaying();
  hit.onplaying();
  ui.document.hidden = true;
  ui.fire('document:visibilitychange');
  assert.equal(gacha.paused, false);
  assert.equal(hit.paused, false);
  assert.equal(ordinary.paused, true);
  assert.equal(ui.api.playEffect('combat-hit'), undefined);
  ui.api.set('effects', { enabled: false });
  assert.equal(gacha.paused, true);
  assert.equal(hit.paused, true);
});

test('site navigation resumes the unfinished card reveal once at its saved position', () => {
  const handoff = new Map();
  const outgoing = harness({}, false, false, { handoff });
  const clip = outgoing.api.playEffect('gacha-chant-unicorn');
  clip.onplaying();
  clip.duration = 6;
  clip.currentTime = 2;
  outgoing.fire('window:pagehide');
  assert.equal(clip.paused, true);

  const incoming = harness({}, false, false, { handoff });
  incoming.fire('window:pageshow');
  assert.equal(incoming.clips.length, 1);
  assert.ok(incoming.clips[0].currentTime >= 2);
  incoming.fire('window:pageshow');
  assert.equal(incoming.clips.length, 1);
});
