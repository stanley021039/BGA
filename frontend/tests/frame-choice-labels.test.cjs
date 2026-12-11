const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module');
const { parse, compileScript } = require('vue/compiler-sfc');
const { createSSRApp, h } = require('vue');
const { renderToString } = require('vue/server-renderer');
const ts = require('typescript');
const { parseHTML } = require('linkedom');
const { poolItems } = require('../../src/gacha/catalog');
const { BUILTIN_FRAME_OPTIONS: frames, isGachaOnlyFrame } = require('../../src/barrage/builtins');
const drawLocked = new Set(
  frames.filter((frame) => frame.achievementId || isGachaOnlyFrame(frame.id)).map(({ id }) => id),
);
async function render(kind, owned = false) {
  const file = path.resolve(__dirname, '../src/components/FrameChoices.vue');
  const script = compileScript(
    parse(fs.readFileSync(file, 'utf8'), { filename: file }).descriptor,
    { id: 'frame-labels', inlineTemplate: true, genDefaultAs: '__component' },
  );
  const mod = new Module(file, module);
  mod.paths = module.paths;
  mod.require = (name) =>
    name === '../stores/preferences'
      ? {
          usePreferencesStore: () => ({
            frames,
            barrage: { selected: 'default' },
            media: 'default',
            canUse: (id) => !drawLocked.has(id) || owned,
            setFrame() {},
          }),
        }
      : name === '../stores/gacha'
        ? { useGachaStore: () => ({ state: null }) }
        : name === '../contracts/gacha'
          ? { gachaRarities: ['common', 'rare', 'epic', 'legendary'] }
          : name === '../services/effect-variants'
            ? { gachaItemDetails: (item) => item.rarityLabel }
            : name === './FramePreview.vue'
              ? { default: { render: () => null } }
              : name === './UiChoiceCard.vue'
                ? {
                    default: {
                      props: ['label', 'disabled'],
                      setup:
                        (props, { slots }) =>
                        () =>
                          h('button', { disabled: props.disabled }, [
                            slots.label?.(),
                            slots.selection?.(),
                          ]),
                    },
                  }
                : require(name);
  mod._compile(
    ts.transpileModule(script.content, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText + '\nexports.default=__component;',
    file,
  );
  return parseHTML(
    '<html><body>' +
      (await renderToString(createSSRApp({ render: () => h(mod.exports.default, { kind }) }))) +
      '</body></html>',
  ).document;
}
test('every locked built-in frame and player style is a normal draw reward', () => {
  for (const pool of ['all', 'styles']) {
    const keys = new Set(poolItems(pool).map((item) => item.key));
    for (const kind of ['frames', 'media'])
      for (const id of drawLocked)
        assert.ok(keys.has(kind + ':' + id), pool + ':' + kind + ':' + id);
  }
});
for (const kind of ['barrage', 'media'])
  test(`${kind} shows the gacha hint for every locked style and preserves owned selection`, async () => {
    const locked = [...(await render(kind)).querySelectorAll('button')];
    assert.equal(locked.length, frames.length);
    assert.match(locked[0].textContent, /使用中/);
    for (const [index, card] of locked.entries()) {
      const requiresDraw = drawLocked.has(frames[index].id);
      assert.equal(card.hasAttribute('disabled'), requiresDraw);
      if (requiresDraw) assert.match(card.textContent, /抽卡或碎片兌換解鎖/);
    }
    const owned = [...(await render(kind, true)).querySelectorAll('button')];
    for (const card of owned.slice(1)) {
      assert.match(card.textContent, /套用外觀/);
      assert.equal(card.hasAttribute('disabled'), false);
    }
  });
