const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  ts = require('typescript');
const attacks = require('../../public/shared/attack-effects.json');
const palette = require('../../public/shared/entrance-palette.json');
const entrances = [
  ...palette.starters,
  ...require('../../public/shared/entrance-requirements.json'),
  ...palette.variants,
];
const modules = new Map();
function load(file) {
  if (modules.has(file)) return modules.get(file);
  const module = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    {
      module,
      exports: module.exports,
      localStorage: { getItem: () => null },
      require(id) {
        if (id.endsWith('/attack-loadout')) return load('stores/attack-loadout.ts');
        if (id.endsWith('/entrance-effects')) return { entranceEffects: entrances };
        if (id.endsWith('attack-effects.json')) return { default: attacks };
        if (id === 'vue' || id === 'pinia') return require(id);
        return {};
      },
    },
  );
  modules.set(file, module.exports);
  return module.exports;
}
const random = load('services/random-effects.ts');
test('random selection respects owned variants and never equips an ultimate in Q/E', () => {
  const owned = new Set(['barrage', 'beam', 'explosion']);
  for (let i = 0; i < 80; i++) {
    const result = random.randomAttacks({ q: 'barrage', e: 'beam', r: '' }, (id) => owned.has(id));
    assert.equal(result.q, 'beam');
    assert.equal(result.e, 'barrage');
    assert.equal(result.r, 'explosion');
  }
  const empty = random.randomAttacks({ q: 'barrage', e: 'beam', r: 'explosion' }, (id) =>
    ['barrage', 'beam'].includes(id),
  );
  assert.equal(empty.r, '');
  const all = random.randomAttacks({ q: 'barrage', e: 'beam', r: '' });
  const fits = load('stores/attack-loadout.ts').fitsAttackSlot;
  assert.ok(fits('q', all.q) && fits('e', all.e) && fits('r', all.r));
  assert.notEqual(all.q, all.e);
});
test('random entrance is from its permitted pool, avoids the current choice and handles one candidate', () => {
  const owned = entrances.slice(0, 2).map((e) => e.id);
  assert.equal(
    random.randomEntrance(owned[0], (id) => owned.includes(id)),
    owned[1],
  );
  assert.equal(random.randomEffect(['one', 'one'], 'one'), 'one');
  assert.equal(random.randomEffect([], ''), '');
  assert.equal(
    random.randomEffect(['a', 'b'], 'a', () => 0),
    'b',
  );
});

test('locked slots reserve their move family before randomizing the other keys', () => {
  const family = load('stores/attack-loadout.ts').attackFamily;
  const palette = ['barrage', 'beam', 'explosion', 'blade_aura', 'blade_aura_crimson'];
  for (let i = 0; i < 50; i++) {
    const result = random.randomAttacks(
      { q: 'barrage', w: 'blade_aura_crimson', e: 'beam', r: 'explosion' },
      (id) => palette.includes(id),
      ['w', 'r'],
    );
    assert.equal(result.w, 'blade_aura_crimson');
    assert.equal(result.r, 'explosion');
    assert.equal(new Set([result.q, result.w, result.e].map(family)).size, 3);
  }
  assert.equal(
    random.randomEntrance(entrances[0].id, () => true, true),
    entrances[0].id,
  );
  assert.equal(
    random.randomAttacks({ q: 'barrage', w: '', e: 'beam', r: '' }, undefined, ['w']).w,
    '',
  );
});

test('attack options keep starters first, sort original names by stroke order and group their variants', () => {
  const { attackEffectGroups, orderedAttackEffects } = load('services/effect-variants.ts');
  assert.deepEqual([...attackEffectGroups.slice(0, 2).map((group) => group.original.id)].sort(), [
    'barrage',
    'beam',
  ]);
  const collator = new Intl.Collator('zh-Hant-TW-u-co-stroke', { numeric: true });
  for (let i = 3; i < attackEffectGroups.length; i++)
    assert.ok(
      collator.compare(
        attackEffectGroups[i - 1].original.label,
        attackEffectGroups[i].original.label,
      ) <= 0,
    );
  for (const { original, versions } of attackEffectGroups) {
    const start = orderedAttackEffects.findIndex((effect) => effect.id === original.id);
    assert.deepEqual(
      [...orderedAttackEffects.slice(start, start + versions.length)],
      [...versions],
    );
  }
  assert.equal(new Set(orderedAttackEffects.map((effect) => effect.id)).size, attacks.length);
});
