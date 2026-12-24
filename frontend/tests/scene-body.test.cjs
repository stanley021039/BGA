const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { parseHTML } = require('linkedom');

const names = ['document', 'window', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'Event'];
const saved = {};
let vue, useSceneBody;
before(() => {
  const dom = parseHTML('<html><body></body></html>');
  for (const name of names) {
    saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value: name === 'window' ? dom : dom[name],
    });
  }
  vue = require('vue');
  const file = path.resolve(__dirname, '../src/composables/scene-body.ts');
  const module = { exports: {} };
  new Function(
    'module',
    'exports',
    'require',
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
  )(module, module.exports, require);
  useSceneBody = module.exports.useSceneBody;
});
after(() => {
  for (const name of names)
    if (saved[name]) Object.defineProperty(globalThis, name, saved[name]);
    else delete globalThis[name];
});
function mount(read) {
  const app = vue.createApp({
    setup() {
      useSceneBody(read);
      return () => null;
    },
  });
  app.mount(document.createElement('div'));
  return () => app.unmount();
}

test('the body follows the mounted scene and its current background', async () => {
  const background = vue.ref('castle');
  const unmount = mount(() => ({ sceneMounted: '', sceneBackground: background.value }));
  assert.deepEqual({ ...document.body.dataset }, { sceneMounted: '', sceneBackground: 'castle' });
  background.value = 'sakura';
  await vue.nextTick();
  assert.equal(document.body.dataset.sceneBackground, 'sakura');
  unmount();
  assert.deepEqual({ ...document.body.dataset }, {});
});

test('replacing one scene owner with another keeps the shared mark', () => {
  const first = mount(() => ({ sceneMounted: '', roomBackground: '' }));
  const second = mount(() => ({ roomBackground: '' }));
  first();
  assert.deepEqual({ ...document.body.dataset }, { roomBackground: '' });
  second();
  assert.deepEqual({ ...document.body.dataset }, {});
});

test('styles on every scene page do not watch the scene through :has()', () => {
  const styles = path.resolve(__dirname, '../src/styles');
  for (const file of ['scene-view.scss', 'site-header.scss']) {
    const source = fs.readFileSync(path.join(styles, file), 'utf8').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(
      source,
      /:has\(\s*>?\s*\.(?:lobby-backdrop|vue-site-shell|vue-room-background|vue-site-header-c03)/,
      file,
    );
  }
});
