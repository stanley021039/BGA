const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { createSSRApp, h } = require('vue'),
  { renderToString } = require('vue/server-renderer'),
  { parseHTML } = require('linkedom');
const load = require('./helpers/boss-passive-art.cjs'),
  Atmosphere = load('BossPassiveAtmosphere'),
  Scales = load('BossChargedScales');
const render = async (component, props) =>
  parseHTML(
    '<body><svg>' +
      (await renderToString(createSSRApp({ render: () => h(component, props) }))) +
      '</svg></body>',
  ).document;
test('natural secondary art is limited to steam, metal sparks and falling poison, without generic auras', async () => {
  for (const { boss } of require('../../public/shared/boss-passives.json')) {
    const doc = await render(Atmosphere, { boss }),
      air = doc.querySelector('[data-boss-passive-air]');
    assert.equal(!!air, ['colossal', 'steel-behemoth', 'gyo'].includes(boss));
    if (air) {
      assert.ok(air.querySelectorAll('path').length <= 4);
      assert.equal(air.querySelector('circle,ellipse,filter,animate,foreignObject'), null);
    }
  }
});
test('charged scales reuse the exact body texture with bounded feathered masks in all three phases', async () => {
  for (const phase of [1, 2, 3])
    for (const charges of [0, 1, 2, 3]) {
      const doc = await render(Scales, { src: '/body.webp', phase, charges, resonating: false });
      const layer = doc.querySelector('[data-boss-charged-scales]');
      assert.equal(!!layer, charges > 0);
      if (!layer) continue;
      assert.equal(layer.querySelectorAll('mask path').length, charges);
      assert.equal(layer.querySelectorAll('image').length, 1);
      assert.equal(layer.querySelector('image').getAttribute('href'), '/body.webp');
      assert.equal(layer.querySelector('circle,ellipse,filter,animate,[stroke]'), null);
      assert.ok(layer.querySelectorAll('*').length < 15);
      const image = layer.querySelector('image'),
        mask = layer.querySelector('mask');
      assert.equal(image.getAttribute('mask'), 'url(#' + mask.id + ')');
    }
  const doc = await render(Scales, { src: '/body.webp', phase: 3, charges: 0, resonating: true });
  assert.equal(doc.querySelectorAll('mask path').length, 3);
});
