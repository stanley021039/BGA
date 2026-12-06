'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module');
const { parse, compileScript } = require('vue/compiler-sfc');
const { createSSRApp, h } = require('vue');
const { renderToString } = require('vue/server-renderer');
const ts = require('typescript');

// Issue #207: the shared components are the only way pages draw controls, so
// their rendered contract (Stitch look, labels, ARIA wiring) is pinned here.
const components = path.resolve(__dirname, '../src/components');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const { descriptor } = parse(fs.readFileSync(file, 'utf8'), { filename: file });
  const script = compileScript(descriptor, {
    id: path.basename(file),
    inlineTemplate: true,
    genDefaultAs: '__component',
  });
  const code =
    ts.transpileModule(script.content, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText + '\nexports.default = __component;';
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  mod.require = (request) => {
    // SSR checks markup and behaviour; component styles are side-effect imports.
    if (/\.(?:css|scss)$/.test(request)) return {};
    if (request.includes('/engines/')) return { default: undefined };
    // The lobby cover registry imports Vite-managed bitmap assets.
    if (request === '../pages/lobby/covers')
      return { waitingCover: (type) => ({ src: '/test-cover/' + type + '.webp' }) };
    return request.endsWith('.vue')
      ? load(path.resolve(path.dirname(file), request))
      : require(request);
  };
  mod._compile(code, file);
  cache.set(file, mod.exports);
  return mod.exports;
}
const render = (name, props, slots) =>
  renderToString(
    createSSRApp({ render: () => h(load(path.join(components, name)).default, props, slots) }),
  );

test('UiButton always renders the Stitch look with a role variant', async () => {
  const html = await render('UiButton.vue', { label: '儲存' });
  assert.match(html, /class="ui-button vue-button ui-stitch-button"/);
  assert.match(html, /data-stitch-variant="secondary"/);
  const primary = await render('UiButton.vue', {
    label: '開始',
    variant: 'primary',
    pending: true,
  });
  assert.match(primary, /data-stitch-variant="primary"/);
  assert.match(primary, /disabled/);
  assert.match(primary, /aria-busy="true"/);
  const source = fs.readFileSync(path.join(components, 'UiButton.vue'), 'utf8');
  assert.doesNotMatch(source, /\b(?:stitch|legacy)\?:/, 'no second look can be selected');
});

test('UiLink is drawn as a Stitch button', async () => {
  const html = await render('UiLink.vue', { href: '/collection', label: '收藏庫' });
  assert.match(html, /ui-stitch-button/);
  assert.match(html, /data-stitch-variant="secondary"/);
});

test('waiting shortcuts precede the artwork and do not add an action for read-only viewers', async () => {
  const props = { type: 'poker', title: '牌桌', description: '等待入座', facts: [] };
  const html = await render('RoomWaitingTemplate.vue', {
    ...props,
    quickAction: { href: '#room-waiting-start-poker', label: '前往開局' },
  });
  assert.match(html, /href="#room-waiting-start-poker"/);
  assert.ok(html.indexOf('前往開局') < html.indexOf('vue-waiting-hero'));
  const viewer = await render('RoomWaitingTemplate.vue', props);
  assert.doesNotMatch(viewer, /href="#room-waiting-start/);
  assert.match(viewer, /<img[^>]*src="\/test-cover\/poker\.webp"[^>]*\salt(?:="")?(?=[\s>])/);
});

test('Quacks uses the shared waiting layout and exposes the books or start shortcut', async () => {
  const state = { players: [{}], maxPlayers: 8, roundLimit: 0, options: { hiddenProgress: true } };
  const component = '../pages/quacks/QuacksRoomWaiting.vue';
  for (const quickAction of [
    { href: '#quacks-waiting-books', label: '前往藥材書' },
    { href: '#room-waiting-start-quacks', label: '前往開局' },
  ]) {
    const html = await render(component, { state, quickAction });
    assert.match(html, /vue-room-waiting-template is-flow/);
    assert.match(html, /src="\/test-cover\/quacks\.webp"/);
    assert.match(html, /id="room-waiting-settings-quacks"/);
    assert.match(html, /結算時公開/);
    assert.match(html, /9 輪/);
    assert.ok(html.indexOf(quickAction.label) < html.indexOf('vue-waiting-hero'));
    assert.ok(html.includes('href="' + quickAction.href + '"'));
  }
  const viewer = await render(component, { state });
  assert.doesNotMatch(viewer, /href="#(?:quacks-waiting-books|room-waiting-start)/);
});

test('UiField labels its control and wires hint, error and caller attributes', async () => {
  const html = await render('UiField.vue', {
    id: 'nickname',
    label: '顯示暱稱',
    class: 'page-slot',
    maxlength: '32',
    'aria-describedby': 'outside',
    hint: '1–16 字',
    modelValue: '小雨',
  });
  const fieldLabel = html.match(/^<label\b[^>]*>/)?.[0];
  assert.ok(fieldLabel, 'field renders its native label');
  assert.match(fieldLabel, /class="ui-field page-slot"/);
  assert.match(fieldLabel, /\sfor="nickname"/);
  assert.match(html, /<input[^>]*id="nickname"/);
  assert.match(html, /<input[^>]*maxlength="32"/);
  assert.match(html, /<input[^>]*aria-describedby="outside nickname-message"/);
  assert.match(html, /<input[^>]*value="小雨"/);
  assert.match(html, /<span id="nickname-message" class="ui-field-message">1–16 字<\/span>/);
  assert.doesNotMatch(html, /<input[^>]*page-slot/, 'class stays on the label');

  const select = await render('UiField.vue', {
    label: '來源',
    control: 'select',
    error: '請選擇',
    modelValue: 'b',
    options: [
      { value: 'a', label: '甲' },
      { value: 'b', label: '乙' },
    ],
  });
  assert.match(select, /<select[^>]*class="ui-field-control"/);
  assert.match(select, /aria-invalid="true"/);
  assert.match(select, /<option value="a">甲<\/option><option value="b">乙<\/option>/);
  assert.match(select, /role="alert"/);
});

test('wrapping select keeps a single labelled native control and exposes the complete selected name visually', async () => {
  const selectedLabel = '龍鱗・反發・成雙之流星（完整異色名稱）';
  const html = await render('UiField.vue', {
    id: 'long-skill',
    label: '大招',
    control: 'select',
    selectedLabel,
    modelValue: 'b',
    disabled: true,
    options: [
      { value: 'a', label: '普通招式' },
      { value: 'b', label: selectedLabel },
    ],
  });
  const { document } = require('linkedom').parseHTML(html);
  const select = document.querySelector('select');
  assert.equal(document.querySelectorAll('select').length, 1);
  assert.equal(document.querySelector('label').getAttribute('for'), select.id);
  assert.equal(select.id, 'long-skill');
  assert.equal(select.hasAttribute('disabled'), true);
  assert.equal(select.querySelectorAll('option').length, 2);
  assert.equal(document.querySelector('.ui-field-select-label').textContent, selectedLabel);
  assert.equal(
    document.querySelector('.ui-field-select-display').getAttribute('aria-hidden'),
    'true',
  );
});

test('dialog can keep navigation outside the scrolling content without changing its named heading', async () => {
  const html = await render(
    'UiDialog.vue',
    { title: '管理' },
    { 'before-content': () => h('nav', { 'aria-label': '固定分頁' }, '機器人與Boss') },
  );
  assert.ok(html.indexOf('</header>') < html.indexOf('固定分頁'));
  assert.match(html, /aria-labelledby=/);
  assert.match(html, />管理<\/h2>/);
});

test('UiPanel names its region by its title and renders the action slot', async () => {
  const html = await render(
    'UiPanel.vue',
    {
      title: '房間標記',
      description: '挑選五個常用標記',
      note: '必填',
      tone: 'raised',
      density: 'compact',
    },
    { actions: () => h('button', '恢復預設'), default: () => h('p', '內容') },
  );
  const labelled = html.match(/aria-labelledby="([^"]+)"/)?.[1];
  assert.ok(labelled, 'panel is labelled');
  const heading = html.match(/<h2\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/);
  assert.ok(heading, 'panel renders a level-two heading');
  assert.equal(heading[1], labelled, 'panel references its actual heading');
  assert.equal(
    heading[2].replace(/<!--[\s\S]*?-->|<[^>]+>/g, '').trim(),
    '房間標記',
    'heading keeps the visible title through nested markup',
  );
  assert.match(heading[0], /class="[^"]*\bui-heading\b[^"]*"/);
  assert.match(heading[0], /data-kind="section"/);
  assert.match(html, /data-tone="raised"/);
  assert.match(html, /data-density="compact"/);
  assert.match(html, /class="ui-panel-description">挑選五個常用標記/);
  assert.match(html, /class="ui-panel-note">必填/);
  // SSR wraps slot content in <!--[-->…<!--]--> fragment markers.
  assert.match(
    html,
    /<button>恢復預設<\/button>(?:<!--\]-->)?<\/header>(?:<!--\[-->)?<p>內容<\/p>/,
  );
  const plain = await render('UiPanel.vue', {}, { default: () => 'x' });
  assert.doesNotMatch(plain, /aria-labelledby|<header/);
});

test('UiPanel supports ordered title additions without changing its accessible heading', async () => {
  const html = await render(
    'UiPanel.vue',
    { title: '曲折賽道' },
    {
      'title-before': () => h('span', '規則入口'),
      'title-after': () => h('span', '甲 → 乙'),
      actions: () => h('span', '操作'),
      default: () => h('p', '棋盤'),
    },
  );
  const labelled = html.match(/aria-labelledby="([^"]+)"/)?.[1];
  assert.ok(labelled);
  assert.match(html, new RegExp('<h2[^>]*id="' + labelled + '"'));
  assert.ok(html.indexOf('規則入口') < html.indexOf('曲折賽道'));
  assert.ok(html.indexOf('曲折賽道') < html.indexOf('甲 → 乙'));
  assert.ok(html.indexOf('甲 → 乙') < html.indexOf('操作'));
  assert.ok(html.indexOf('操作') < html.indexOf('棋盤'));
});

test('UiPanel displays a labelled game prompt as the title beside its actions', async () => {
  const html = await render(
    'UiPanel.vue',
    { title: '足球場、拉鍊', titleLabel: '你的秘密題目' },
    { actions: () => h('button', '完成作畫') },
  );
  const labelled = html.match(/aria-labelledby="([^"]+)"/)?.[1];
  assert.ok(labelled);
  assert.match(html, new RegExp('<h2[^>]*data-kind="prompt"[^>]*id="' + labelled + '"'));
  assert.match(html, /class="ui-heading-label">你的秘密題目/);
  assert.match(html.replace(/<!--.*?-->/g, ''), /class="ui-heading-text">足球場、拉鍊/);
  assert.match(html, /<button>完成作畫<\/button>/);
});

test('UiCheckbox and UiFilePick keep a visible label around the native control', async () => {
  const box = await render('UiCheckbox.vue', { label: '常用', modelValue: true, disabled: true });
  const label = box.match(/<label\b([^>]*)>([\s\S]*?)<\/label>/);
  assert.ok(label, 'checkbox keeps its visible label around the native input');
  assert.match(label[1], /class="[^"]*\bui-checkbox\b[^"]*"/);
  const checkbox = label[2].match(/<input\b[^>]*>/)?.[0];
  assert.ok(checkbox, 'label contains a native control');
  assert.match(checkbox, /\btype="checkbox"/);
  assert.match(checkbox, /\schecked(?:\s|\/?>)/, 'native checkbox is checked');
  assert.match(checkbox, /\sdisabled(?:\s|\/?>)/, 'native checkbox is disabled');
  assert.match(label[2], /<span class="ui-checkbox-label">常用<\/span>/);
  const unset = await render('UiCheckbox.vue', {
    label: '常用',
    modelValue: null,
    disabled: false,
  });
  const unsetInput = unset.match(/<input\b[^>]*>/)?.[0];
  assert.ok(unsetInput, 'unset model still renders a native checkbox');
  assert.doesNotMatch(unsetInput, /\schecked(?:\s|\/?>)/, 'unset model is unchecked');
  assert.doesNotMatch(unsetInput, /\sdisabled(?:\s|\/?>)/, 'false does not disable the input');
  const file = await render('UiFilePick.vue', {
    label: '上傳頭像',
    accept: 'image/png',
    current: 'a.png',
  });
  assert.match(file, /<label class="ui-file-pick"><span class="file-pick-label">上傳頭像/);
  assert.match(file, /type="file"/);
  assert.match(file, /a\.png/);
});

test('UiCheckbox supports array selection and rich labels without changing the label hierarchy', async () => {
  const html = await render(
    'UiCheckbox.vue',
    { label: '華語', value: 'zh', modelValue: ['zh'] },
    {
      default: () => [h('strong', '華語'), h('span', '20 首')],
    },
  );
  assert.match(html, /<input[^>]*value="zh"[^>]*checked|<input[^>]*checked[^>]*value="zh"/);
  assert.match(html, /<strong>華語<\/strong>/);
  assert.doesNotMatch(html, /ui-checkbox-label/);
  const unchecked = await render('UiCheckbox.vue', {
    label: '日語',
    value: 'jp',
    modelValue: ['zh'],
  });
  assert.doesNotMatch(unchecked.match(/<input\b[^>]*>/)[0], /\schecked(?:\s|\/?>)/);
});
