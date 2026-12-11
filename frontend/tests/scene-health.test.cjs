const { withEngineImports } = require('../../tests/helpers/browser-modules.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { window } = require('linkedom').parseHTML('<html><body></body></html>');
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement', 'Event'])
  global[key] = key === 'window' ? window : window[key];
const vue = require('vue'),
  ts = require('typescript'),
  { parse, compileScript } = require('vue/compiler-sfc');
test('thin living HP bars track health without visible numbers; death and respawn update the tombstone', async () => {
  const file = path.resolve(__dirname, '../src/components/SceneHealth.vue');
  const source = compileScript(
    parse(fs.readFileSync(file, 'utf8'), { filename: file }).descriptor,
    { id: 'scene-health', inlineTemplate: true },
  ).content;
  const mod = { exports: {} },
    timers = new Map(),
    timeouts = new Map();
  let clock = 0;
  vm.runInNewContext(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    withEngineImports({
      module: mod,
      exports: mod.exports,
      require: (id) =>
        id === 'vue'
          ? vue
          : id === './SceneEnergy.vue'
            ? {
                default: vue.defineComponent({
                  props: ['visitor'],
                  setup: (props) => () =>
                    vue.h('div', {
                      class: 'scene-energy',
                      role: 'progressbar',
                      'aria-label': '多人招式能量',
                      'aria-valuenow': props.visitor.energy,
                    }),
                }),
              }
            : id === '../contracts/scene-cosmetics'
              ? {
                  bossTombstoneId: 'boss-obsidian-memorial',
                  tombstoneDuration: (id) => (id === 'boss-obsidian-memorial' ? 1300 : 0),
                }
              : id === './SceneTombstoneArt.vue'
                ? {
                    default: vue.defineComponent({
                      props: ['id', 'play'],
                      setup: (props) => () =>
                        vue.h('div', { 'data-design': props.id, 'data-playing': props.play }),
                    }),
                  }
                : { default: '/tombstone.svg' },
      performance: { now: () => clock },
      setInterval: (fn) => {
        timers.set(1, fn);
        return 1;
      },
      clearInterval: (id) => timers.delete(id),
      setTimeout: (fn, ms) => {
        timeouts.set(1, { fn, ms });
        return 1;
      },
      clearTimeout: (id) => timeouts.delete(id),
    }),
  );
  const visitor = vue.reactive({
    name: '測試玩家',
    health: 12000,
    maxHealth: 12000,
    respawnAt: 0,
    respawnRemainingMs: 0,
  });
  const host = document.createElement('div');
  document.body.append(host);
  const state = vue.reactive({ visitor, self: false, connected: true });
  const app = vue.createApp({ render: () => vue.h(mod.exports.default, state) });
  app.mount(host);
  try {
    assert.equal(host.querySelector('[role=progressbar]').getAttribute('aria-valuenow'), '12000');
    visitor.health = 6000;
    await vue.nextTick();
    assert.equal(host.querySelector('[role=progressbar]').getAttribute('aria-valuenow'), '6000');
    assert.equal(host.querySelector('.scene-health-bar > div').style.width, '50%');
    assert.equal(host.textContent, '');
    assert.equal(timers.size, 0);
    Object.assign(visitor, { health: 0, respawnAt: 3000, respawnRemainingMs: 3000 });
    await vue.nextTick();
    assert.equal(host.querySelector('[role=progressbar]'), null);
    assert.equal(host.querySelector('.scene-tombstone-caption strong').textContent, '測試玩家死了');
    assert.equal(host.querySelector('.scene-tombstone-caption strong span'), null);
    assert.match(host.textContent, /3 秒後重生/);
    assert.equal(host.textContent.match(/測試玩家/g).length, 1);
    assert.equal(host.textContent.match(/3 秒後重生/g).length, 1);
    assert.equal(
      host.querySelector('.scene-tombstone').firstElementChild.className,
      'scene-tombstone-caption',
    );
    assert.equal(host.querySelector('.scene-respawn-seconds'), null);
    clock = 2000;
    timers.get(1)();
    await vue.nextTick();
    assert.match(host.textContent, /1 秒後重生/);
    Object.assign(visitor, { health: 11000, maxHealth: 11000, respawnAt: 0 });
    await vue.nextTick();
    assert.equal(host.textContent, '');
    assert.equal(timers.size, 0);
    assert.equal(host.querySelector('.scene-energy'), null, 'peers do not show energy');
    state.self = true;
    visitor.energy = 40;
    await vue.nextTick();
    const energy = host.querySelector('.scene-energy');
    assert.equal(energy.getAttribute('aria-valuenow'), '40');
    assert.equal(energy.previousElementSibling.className, 'scene-health-row');
    visitor.shieldHealth = 5500;
    await vue.nextTick();
    const health = host.querySelector('.scene-health-bar');
    const shield = host.querySelector('.scene-shield-bar');
    assert.equal(health.nextElementSibling, shield);
    assert.equal(shield.style.width, '50%');
    assert.equal(host.textContent, '');
    state.self = false;
    await vue.nextTick();
    assert.equal(host.querySelector('.scene-energy'), null);
    state.self = true;
    visitor.health = 0;
    await vue.nextTick();
    assert.equal(host.querySelector('.scene-energy'), null, 'no energy under a tombstone');
    Object.assign(visitor, {
      bossId: 'colossal',
      respawnAt: 0,
      respawnRemainingMs: 0,
      bossTombstoneRemainingMs: 3000,
    });
    await vue.nextTick();
    assert.equal(host.textContent, visitor.name + '已長眠');
    assert.equal(
      host.querySelector('[data-design="boss-obsidian-memorial"]').dataset.playing,
      'false',
      'joining during a death displays the terminal pose',
    );
    assert.doesNotMatch(host.textContent, /秒後重生/);
    assert.equal(timers.size, 0, 'defeated bosses do not keep a respawn countdown timer');
    assert.equal(timeouts.get(1).ms, 3000);
    visitor.bossTombstoneRemainingMs = 400;
    await vue.nextTick();
    assert.equal(
      timeouts.get(1).ms,
      400,
      'a later snapshot cannot extend the original death deadline',
    );
    timeouts.get(1).fn();
    await vue.nextTick();
    assert.equal(host.querySelector('.scene-tombstone'), null);
    assert.equal(
      host.querySelector('.scene-health-bar'),
      null,
      'expired bosses must not show an empty living HP bar',
    );
    visitor.bossTombstoneRemainingMs = 0;
    await vue.nextTick();
    assert.equal(timeouts.size, 0);
    assert.equal(
      host.querySelector('.scene-tombstone'),
      null,
      'an already expired death stays hidden on reconnect',
    );
    visitor.health = 11000;
    await vue.nextTick();
    assert.equal(host.querySelector('.scene-health-bar'), null, 'Boss HP stays in the shared HUD');
    assert.ok(
      host.querySelector('.scene-energy'),
      'manual revival restores the controlled Boss energy display',
    );
    Object.assign(visitor, { health: 0, bossTombstoneRemainingMs: 3000 });
    await vue.nextTick();
    assert.ok(host.querySelector('.scene-tombstone'), 'a new death has its own tombstone');
    assert.equal(
      host.querySelector('[data-design="boss-obsidian-memorial"]').dataset.playing,
      'true',
      'a newly defeated Boss plays the shared formation',
    );
  } finally {
    app.unmount();
    host.remove();
  }
  assert.equal(timers.size, 0);
  assert.equal(timeouts.size, 0, 'unmount clears the bounded hide timer');
});
