const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const mod = { exports: {} };
const pixels = new Uint8ClampedArray(128 * 128 * 4);
for (let y = 10; y < 120; y++) for (let x = 60; x < 120; x++) pixels[(y * 128 + x) * 4 + 3] = 255;
let scans = 0,
  observed = 0,
  disconnected = 0;
vm.runInNewContext(
  ts.transpileModule(
    fs.readFileSync(
      require('node:path').join(__dirname, '../src/services/scene-portrait.ts'),
      'utf8',
    ),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText,
  {
    exports: mod.exports,
    module: mod,
    URL,
    require: () => ({ default: require('../src/assets/character-framing.json') }),
    location: { href: 'http://localhost/', origin: 'http://localhost' },
    document: {
      createElement: () => ({
        getContext: () => ({
          drawImage() {},
          getImageData() {
            scans++;
            return { data: pixels };
          },
        }),
      }),
    },
    ResizeObserver: class {
      observe() {
        observed++;
      }
      disconnect() {
        disconnected++;
      }
    },
  },
);
const { portraitCenter, alignScenePortrait, scenePortrait } = mod.exports;
function image(url = '/characters/test?v=one&size=128') {
  return {
    currentSrc: 'http://localhost' + url,
    naturalWidth: 128,
    naturalHeight: 128,
    clientWidth: 48,
    clientHeight: 48,
    style: {},
    addEventListener(type, fn) {
      this.listener = fn;
    },
    removeEventListener(type, fn) {
      assert.equal(fn, this.listener);
      this.listener = null;
    },
  };
}
test('account portrait transparent padding is centred at both facing directions and reuses bounded pixel reads', () => {
  const img = image();
  const center = portraitCenter(img);
  assert.equal(center, 90 / 128);
  for (const width of [35, 48, 72])
    for (const left of [false, true]) {
      img.clientWidth = img.clientHeight = width;
      alignScenePortrait(img, left);
      const visible = (left ? 1 - center : center) * width + parseFloat(img.style.translate);
      assert.ok(Math.abs(visible - width / 2) < 0.001);
    }
  assert.equal(scans, 1);
});
test('portrait directive refreshes on image load/resize/facing and removes observers/listeners', () => {
  const img = image('/assets/characters/community-gumayusi-neutral.webp?size=128');
  scenePortrait.mounted(img, { value: false });
  assert.equal(observed, 1);
  const normal = parseFloat(img.style.translate);
  scenePortrait.updated(img, { value: true });
  assert.equal(parseFloat(img.style.translate), -normal);
  img.clientWidth = img.clientHeight = 35;
  img.listener();
  assert.notEqual(parseFloat(img.style.translate), -normal);
  scenePortrait.unmounted(img);
  assert.equal(disconnected, 1);
  assert.equal(img.listener, null);
});
test('unloaded and remote portraits remain unshifted without canvas access', () => {
  const img = image();
  img.naturalWidth = 0;
  assert.doesNotThrow(() => alignScenePortrait(img, false));
  const remote = image();
  remote.currentSrc = 'https://example.com/avatar.png';
  assert.equal(portraitCenter(remote), 0.5);
});
