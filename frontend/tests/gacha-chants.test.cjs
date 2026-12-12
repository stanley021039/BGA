const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { catalog } = require('../../src/gacha/catalog');
const attacks = require('../../public/shared/attack-effects.json');
const cosmetics = require('../../public/shared/scene-cosmetics.json');
const variants = require('../../public/shared/entrance-palette.json').variants;
const source = fs.readFileSync(
  path.join(__dirname, '../src/components/GachaSpotlight.vue'),
  'utf8',
);
const script = source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1];
const code = ts.transpileModule(script, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function chant(item, playback) {
  const definition = attacks.find((effect) => effect.id === item.id);
  return new Function(
    'exports',
    'require',
    'defineProps',
    'defineEmits',
    'setTimeout',
    'document',
    code + '\nreturn chant.value;',
  )(
    {},
    (name) => {
      if (name === 'vue')
        return {
          computed: (get) => ({
            get value() {
              return get();
            },
          }),
          ref: (value) => ({ value }),
          nextTick: (fn) => Promise.resolve().then(fn),
          onMounted(fn) {
            if (playback) playback.mount = fn;
          },
          onBeforeUnmount() {},
        };
      if (name === '../services/entrance-effects')
        return {
          isEntranceEffect: () => item.kind === 'entrances',
          entranceVariant: (id) => variants.find((effect) => effect.id === id),
        };
      if (name.endsWith('attack-effects.json')) return { default: attacks };
      if (name.endsWith('motion-lifetime.js'))
        return { motionAllowed: () => true, watchMotionCancellation: () => () => {} };
      if (name.endsWith('audio-settings.js'))
        return {
          default: {
            playEffect(cue, options) {
              playback?.events.push(cue);
              if (playback?.audio) {
                playback.finishAudio = () => options.onStop(playback.audio);
                return playback.audio;
              }
            },
          },
        };
      if (name === '../contracts/scene-cosmetics')
        return {
          cosmetic(id) {
            const item = cosmetics.find((entry) => entry.id === id);
            if (item) return { ...cosmetics.find((base) => base.id === item.variantOf), ...item };
          },
        };
      if (
        name.endsWith('.vue') ||
        name.endsWith('motion-lifetime.js') ||
        name.endsWith('audio-settings.js')
      )
        return {};
      throw Error(name);
    },
    () => ({
      item,
      attackId: item.kind === 'attacks' ? definition?.variantOf || item.id : undefined,
      ...playback?.props,
    }),
    () => (event) => playback?.events.push(event),
    (fn, delay) => playback?.schedule?.(fn, delay) ?? 1,
    { activeElement: {} },
  );
}
const mountRewards = new Set(
  cosmetics
    .filter((item) => item.slot === 'mount' || item.variantOf?.startsWith('mount-'))
    .map((item) => 'cosmetics:' + item.id),
);
test('every legendary actually starts one chant cue after releasing flip audio, including both giga drill versions', () => {
  for (const item of catalog.filter((item) => item.rarity === 'legendary')) {
    const playback = { events: [] };
    chant(item, playback);
    playback.mount();
    assert.equal(playback.events[0], 'silence', item.key);
    assert.match(playback.events[1], /^gacha-chant-/, item.key);
    assert.equal(playback.events.length, 2, item.key);
  }
});
test('preview and late spectator joins never restart a chant recording', () => {
  const item = catalog.find((item) => item.id === 'giga_drill');
  for (const props of [{ preview: true }, { spectator: true, elapsedMs: 900 }]) {
    const playback = { events: [], props };
    chant(item, playback);
    playback.mount();
    assert.equal(playback.events.length, 0);
  }
});
test('every legendary reward resolves two chant lines, including alternate entrance inheritance', () => {
  for (const item of catalog.filter((item) => item.rarity === 'legendary')) {
    const lines = chant(item);
    assert.equal(lines?.length, 2, item.key);
    assert.ok(
      lines.every((line) => typeof line === 'string' && line.trim()),
      item.key,
    );
    const variant = item.kind === 'entrances' && variants.find((effect) => effect.id === item.id);
    if (variant)
      assert.deepEqual(
        lines,
        chant(catalog.find((base) => base.key === 'entrances:' + variant.variantOf)),
        item.key,
      );
  }
});
test('coffin dance uses the user-approved chant without substituting the draft', () => {
  assert.deepEqual(chant(catalog.find((item) => item.key === 'entrances:arrival-coffin-dance')), [
    '黑人抬轎，鼓點開路。',
    '今夜不送別，只迎我登場',
  ]);
});

test('independent Madara uses the two lines confirmed by the user', () => {
  assert.deepEqual(chant(catalog.find((item) => item.key === 'attacks:susanoo_blue')), [
    '蒼藍之焰，鑄成完全體武神。',
    '野獸在此刀下倒下，我才是木葉最強！',
  ]);
});

test('legendary mount pairs share a unique chant per model and other mounts have no chant', () => {
  const mounts = catalog.filter(
    (item) => item.rarity === 'legendary' && mountRewards.has(item.key),
  );
  assert.equal(mounts.length, 22);
  for (const mount of mounts.filter((item) => item.id.endsWith('-alt'))) {
    assert.deepEqual(
      chant(mount),
      chant(mounts.find((base) => base.id === mount.id.slice(0, -4))),
      mount.key,
    );
  }
  assert.equal(new Set(mounts.map((item) => chant(item).join('\n'))).size, 11);
  assert.deepEqual(chant(mounts.find((item) => item.id === 'mount-48')), [
    '石鋼裂開，紅眼在塵中亮起。',
    '這不是怪獸，是神!',
  ]);
  for (const item of catalog.filter(
    (item) => mountRewards.has(item.key) && item.rarity !== 'legendary',
  ))
    assert.equal(chant(item), undefined, item.key);
});

test('legendary showcase waits for a late chant to finish before closing', () => {
  const item = catalog.find((entry) => entry.id === 'giga_drill');
  const timers = new Map();
  const playback = {
    events: [],
    audio: {},
    schedule: (callback, delay) => timers.set(delay, callback),
  };
  chant(item, playback);
  playback.mount();
  const close = timers.get(Math.max(...timers.keys()));
  assert.equal(typeof close, 'function');
  close();
  assert.ok(!playback.events.includes('close'));
  playback.finishAudio();
  assert.equal(playback.events.filter((event) => event === 'close').length, 1);
});
