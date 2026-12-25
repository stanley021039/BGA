const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { parse, compileScript } = require('vue/compiler-sfc');
const ts = require('typescript');
const { parseHTML } = require('linkedom');

const names = ['document', 'window', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'Event'];
const saved = {};
let vue, Trail, dom;
const animations = [];
function compile(name, stubs = {}) {
  const file = path.resolve(__dirname, '../src/components/' + name + '.vue');
  const script = compileScript(
    parse(fs.readFileSync(file, 'utf8'), { filename: file }).descriptor,
    { id: name, inlineTemplate: true, genDefaultAs: '__component' },
  );
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  mod.require = (id) => (id in stubs ? { default: stubs[id] } : require(id));
  mod._compile(
    ts.transpileModule(script.content, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText + '\nexports.default=__component;',
    file,
  );
  return mod.exports.default;
}
before(() => {
  dom = parseHTML('<html><body></body></html>');
  for (const name of names) {
    saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value: name === 'window' ? dom : dom[name],
    });
  }
  dom.HTMLElement.prototype.animate = function (frames, options) {
    const animation = {
      node: this,
      options,
      plays: 1,
      cancelled: 0,
      currentTime: 200,
      play() {
        this.plays++;
      },
      cancel() {
        this.cancelled++;
      },
    };
    animations.push(animation);
    return animation;
  };
  dom.HTMLElement.prototype.getAnimations = function () {
    return [animations.find((item) => item.node === this), (this.art ||= art())].filter(Boolean);
  };
  vue = require('vue');
  Trail = compile('SceneWalkTrail', {
    './SceneCosmeticArt.vue': { props: ['id'], render: () => vue.h('i') },
    './SceneWalkRibbon.vue': compile('SceneWalkRibbon'),
  });
});
after(() => {
  for (const name of names)
    if (saved[name]) Object.defineProperty(globalThis, name, saved[name]);
    else delete globalThis[name];
});
const art = () => ({
  currentTime: 420,
  plays: 0,
  cancelled: 0,
  play() {
    this.plays++;
  },
  cancel() {
    this.cancelled++;
  },
});
const step = (id) => ({ id, x: id, y: id * 2, endX: id + 1, endY: id * 2 + 2, angle: 0.1 });
function mount(t, ribbon = false) {
  animations.length = 0;
  const host = document.createElement('div');
  const points = vue.shallowRef([step(1)]);
  const finished = [];
  const app = vue.createApp({
    render: () =>
      vue.h(Trail, {
        id: 'trail-frost',
        points: points.value,
        width: 1000,
        height: 500,
        sizeScale: 1,
        ribbon,
        oriented: false,
        alternate: false,
        large: true,
        onFinished: (id) => finished.push(id),
      }),
  });
  app.mount(host);
  let live = true;
  const unmount = () => live && ((live = false), app.unmount());
  t.after(unmount);
  return { host, points, finished, unmount };
}
const structure = (host) => [...host.querySelectorAll('*')];

for (const ribbon of [false, true])
  test(`${ribbon ? 'ribbon' : 'stamped'} trails reuse the same nodes for every step`, async (t) => {
    const { host, points } = mount(t, ribbon);
    const nodes = structure(host);
    for (let id = 2; id <= 30; id++) {
      points.value = [...points.value.slice(-3), step(id)];
      await vue.nextTick();
      const now = structure(host);
      assert.equal(now.length, nodes.length);
      assert.ok(now.every((node, index) => node === nodes[index]));
    }
    points.value = [];
    await vue.nextTick();
    assert.ok(structure(host).every((node, index) => node === nodes[index]));
    assert.equal(animations.length, 4, 'one fade per slot, replayed instead of recreated');
  });

test('each live step owns its slot, newest on top, and restarts fade and artwork motion', async (t) => {
  const { host, points } = mount(t);
  for (let id = 2; id <= 6; id++) {
    points.value = [...points.value.slice(-3), step(id)];
    await vue.nextTick();
  }
  const slots = [...host.querySelectorAll('.scene-walk-trail')];
  assert.deepEqual(slots.map((node) => node.style.left).sort(), ['3%', '4%', '5%', '6%']);
  for (const node of slots) assert.equal(node.style.left, node.style.zIndex + '%');
  const reused = slots.find((node) => node.style.left === '6%');
  const fade = animations.find((item) => item.node === reused);
  assert.equal(fade.options.duration, 440);
  assert.equal(fade.plays, 2);
  assert.equal(fade.currentTime, 0);
  assert.equal(reused.art.currentTime, 0);
  assert.equal(reused.art.plays, 1);
});

test('a finished fade reports the step it shows; clearing and leaving cancel every fade', async (t) => {
  const { host, points, finished, unmount } = mount(t);
  points.value = [...points.value, step(2)];
  await vue.nextTick();
  animations[1].onfinish();
  assert.deepEqual(finished, [2]);
  points.value = [];
  await vue.nextTick();
  assert.deepEqual(
    animations.map((item) => item.cancelled),
    [1, 1],
  );
  assert.ok(
    [...host.querySelectorAll('.scene-walk-trail')].every((node) => node.art.cancelled === 1),
    'artwork motion must not keep running behind a hidden trail',
  );
  points.value = [step(5)];
  await vue.nextTick();
  assert.equal(animations[0].plays, 2, 'walking again replays the cancelled slot');
  unmount();
  assert.deepEqual(
    animations.map((item) => item.cancelled),
    [2, 2],
  );
});
