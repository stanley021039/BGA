const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const code = ts.transpileModule(
  readFileSync(path.join(__dirname, '../src/services/effect-variants.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const helpers = {};
const attacks = require('../../public/shared/attack-effects.json');
const { starters, variants } = require('../../public/shared/entrance-palette.json');
const cosmetics = require('../../public/shared/scene-cosmetics.json');
const { catalog } = require('../../src/gacha/catalog');
const rarities = ['common', 'rare', 'epic', 'legendary'];
const entrances = [
  ...starters,
  ...require('../../public/shared/entrance-requirements.json'),
  ...variants,
];

new Function('exports', 'require', code)(helpers, (id) => {
  if (id === 'vue') return { shallowRef: () => ({ value: undefined }) };
  if (id === '../contracts/gacha') return { gachaRarities: rarities };
  if (id === '../stores/attack-loadout') return { attackEffects: attacks };
  if (id === '../contracts/scene-cosmetics')
    return {
      cosmetic(key) {
        const item = cosmetics.find((entry) => entry.id === key);
        return item?.variantOf
          ? { ...cosmetics.find((entry) => entry.id === item.variantOf), ...item }
          : item;
      },
      cosmeticSlots: { mount: '坐騎' },
    };
  assert.equal(id, './entrance-effects');
  return { entranceEffects: entrances };
});

test('Mandarin sound search finds homophone typos in effect names without matching unrelated words', () => {
  const pronunciation = ts.transpileModule(
    readFileSync(path.join(__dirname, '../src/services/effect-pronunciation.ts'), 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    },
  ).outputText;
  const { includesPronunciation } = (() => {
    const exports = {};
    new Function('exports', 'require', pronunciation)(exports, (id) => {
      assert.equal(id, './mandarin-readings.json');
      return require('../src/services/mandarin-readings.json');
    });
    return exports;
  })();
  assert.ok(includesPronunciation('萬象演算', '萬相演算'));
  assert.ok(includesPronunciation('時空裂縫', '食空'));
  assert.ok(includesPronunciation('斯派修姆光線', '修母光線'));
  assert.ok(includesPronunciation('素戔鳴尊・須佐能乎', '需左能呼'));
  assert.equal(includesPronunciation('萬象演算', '外送抵達'), false);
});

test('reward descriptions keep version, rarity and details in order without exchange cost', () => {
  const find = (id) => catalog.find((item) => item.id === id);
  assert.equal(helpers.gachaItemDetails(find('mount-04'), false), '原版 · 傳說 · 移速 +20%');
  assert.equal(helpers.gachaItemDetails(find('mount-04-alt')), '異色 · 傳說 · 坐騎 · 移速 +20%');
  assert.equal(helpers.gachaItemDetails(find('susanoo_blue'), false), '原版 · 傳說');
  assert.equal(
    helpers.effectVersionLabel(
      attacks.find((item) => item.id === 'susanoo_orange'),
      attacks.find((item) => item.id === 'susanoo'),
    ),
    '原版',
  );
  for (const original of [
    ...attacks.filter((item) => !item.variantOf),
    ...entrances.filter((item) => !item.variantOf),
    ...cosmetics.filter((item) => !item.variantOf && !item.concealUntilOwned),
  ]) {
    assert.equal(helpers.effectVersionLabel(original, original), '原版', original.id);
  }
  const original = { id: 'one', label: '風暴' };
  assert.equal(
    helpers.effectVersionLabel({ id: 'two', label: '風暴（藍）' }, original),
    '異色 · 藍',
  );
  const fire = helpers.entranceEffectGroups.find(
    (group) => group.original.label === '金色魔杖火花',
  );
  assert.deepEqual(
    fire.versions.map((version) => helpers.loadoutVersionLabel(version, fire.original)),
    ['原版', '星紋流光異色'],
  );
  assert.equal(helpers.loadoutVersionLabel({ id: 'two', label: '風暴（藍）' }, original), '藍異色');
});
test('all effect versions appear once beside their original, including the older crescent pair', () => {
  const { attackEffectGroups: attackGroups, entranceEffectGroups: entranceGroups } = helpers;
  assert.equal(attackGroups.length, 55);
  assert.equal(entranceGroups.length, 40);
  for (const [groups, effects] of [
    [attackGroups, attacks],
    [entranceGroups, entrances],
  ]) {
    const ids = groups.flatMap((group) => group.versions.map((version) => version.id));
    assert.equal(ids.length, effects.length);
    assert.deepEqual(new Set(ids), new Set(effects.map((effect) => effect.id)));
    for (const { original, versions } of groups) {
      assert.equal(versions[0], original);
      assert.equal(
        versions.length,
        original.id === 'susanoo' ? 4 : original.id === 'susanoo_blue' ? 1 : 2,
      );
      for (const version of versions.slice(1))
        assert.equal(version.variantOf ?? 'blade_aura', original.id);
    }
  }
  const crescent = attackGroups.find((group) => group.original.id === 'blade_aura');
  assert.equal(crescent.original.label, '半月劍氣');
  assert.equal(crescent.original.color, '#00d0ff');
  assert.equal(crescent.versions[1].id, 'blade_aura_crimson');
  const cosmeticGroups = helpers.groupGachaEffects(
    cosmetics
      .filter(
        (item) => !item.starter && !item.id.startsWith('title-') && item.id !== 'name-citizen',
      )
      .map(({ id }) => ({ id, kind: 'cosmetics', key: 'cosmetics:' + id }))
      .reverse(),
  );
  assert.equal(cosmeticGroups.length, 16 + 48 + 9 + 2);
  for (const id of ['night-wings', 'light-matrix-wings']) {
    const outfit = cosmeticGroups.find((group) => group.key === 'cosmetics:' + id);
    assert.deepEqual(
      outfit.versions.map((item) => item.id),
      [id, id + '-alt'],
    );
  }
  const trailGroups = cosmeticGroups.filter((group) => group.key.startsWith('cosmetics:trail-'));
  assert.equal(trailGroups.length, 9);
  for (const { versions } of trailGroups) {
    assert.equal(versions[1].id, versions[0].id + '-alt');
  }
  const baseTombstones = cosmetics.filter((item) => item.slot === 'tombstone' && !item.starter);
  assert.equal(baseTombstones.length, 10);
  assert.deepEqual(
    Object.fromEntries(
      ['common', 'rare', 'epic', 'legendary'].map((rarity) => [
        rarity,
        baseTombstones.filter((item) => item.rarity === rarity).length,
      ]),
    ),
    { common: 3, rare: 2, epic: 3, legendary: 2 },
  );
  for (const group of cosmeticGroups) {
    assert.equal(group.versions.length, 2);
    assert.equal(group.versions[0].key, group.key);
  }
});

test('attack and entrance groups sort by the reward catalog with stable, intact variants', () => {
  for (const [kind, groups] of [
    ['attacks', helpers.attackEffectGroups],
    ['entrances', helpers.entranceEffectGroups],
  ]) {
    const result = helpers.sortEffectGroups(groups, catalog, kind);
    const rank = (group) => {
      const item = catalog.find((item) => item.kind === kind && item.id === group.original.id);
      return rarities.indexOf(item?.rarity ?? 'common');
    };
    assert.equal(rank(result[0]), 3);
    assert.ok(
      result.every((group, index) => index === 0 || rank(result[index - 1]) >= rank(group)),
    );
    for (const rarity of rarities.keys())
      assert.deepEqual(
        result.filter((group) => rank(group) === rarity),
        groups.filter((group) => rank(group) === rarity),
      );
  }
});

test('loadout selections put their variant on a separate line in compact form', () => {
  const original = { id: 'wind', label: '暴風' };
  const version = { id: 'wind-alt', label: '暴風（碎金流光異色）' };
  const groups = [{ original, versions: [original, version] }];
  assert.equal(
    helpers.loadoutSelectionLabel(groups, version.id, '未裝備'),
    '暴風\n（碎金流光異色）',
  );
  assert.equal(helpers.loadoutSelectionLabel(groups, original.id, '未裝備'), '暴風');
  assert.equal(helpers.loadoutSelectionLabel(groups, 'absent', '未裝備'), '未裝備');
  const mount = { id: 'mount-25', label: '森林獸・松葉苔綠' };
  const alternate = { id: 'mount-25-alt', label: '森林獸・墨綠青玉琥珀角' };
  assert.equal(
    helpers.loadoutSelectionLabel(
      [{ original: mount, versions: [mount, alternate] }],
      alternate.id,
      '未裝備',
      true,
    ),
    '森林獸\n（碧玉琥珀異色）',
  );
});
