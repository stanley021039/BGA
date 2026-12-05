const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const catalog = require('../../public/shared/boss-passives.json');
const moduleBox = { exports: {} };
vm.runInNewContext(
  ts.transpileModule(
    fs.readFileSync(path.join(__dirname, '../src/contracts/boss-passives.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText,
  {
    module: moduleBox,
    exports: moduleBox.exports,
    require: (name) =>
      name.endsWith('.json')
        ? { default: catalog }
        : {
            record: (v) => {
              if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('record');
              return v;
            },
            array: (v) => {
              if (!Array.isArray(v)) throw Error('array');
              return v;
            },
          },
  },
);
const { readBossPassive } = moduleBox.exports;
test('passive contracts support old snapshots and canonicalize labels instead of trusting server text', () => {
  assert.equal(readBossPassive(undefined, 'gyo', 100), undefined);
  const value = readBossPassive(
    { active: true, name: 'injected', description: 'untrusted', head: 2 },
    'ghidorah-turtle',
    100,
  );
  assert.equal(value.name, '三首蓄雷');
  assert.equal(value.head, 2);
  assert.throws(() => readBossPassive({ active: 1 }, 'gyo', 100));
  for (const head of ['1', 3, -1, NaN])
    assert.throws(() => readBossPassive({ active: true, head }, 'ghidorah-turtle', 100));
  for (const charges of [0, 1, 2, 3])
    assert.equal(
      readBossPassive({ active: false, charges }, 'ghidorah-turtle', 100).charges,
      charges,
    );
  for (const charges of [-1, 4, 1.5, '1', NaN])
    assert.throws(() => readBossPassive({ active: false, charges }, 'ghidorah-turtle', 100));
  assert.throws(() => readBossPassive({ active: false, charges: 1 }, 'gyo', 100));
});
test('pollution fields are finite, short lived, bounded and accepted only for Gyo', () => {
  const field = { x: 50, y: 70, until: 1900 };
  assert.equal(readBossPassive({ active: true, zones: [field] }, 'gyo', 100).zones.length, 1);
  for (const zones of [
    [field, field, field],
    [{ ...field, x: Infinity }],
    [{ ...field, until: 100 }],
    [{ ...field, until: 1901 }],
  ])
    assert.throws(() => readBossPassive({ active: true, zones }, 'gyo', 100));
  assert.throws(() => readBossPassive({ active: true, zones: [field] }, 'cthulhu', 100));
  assert.throws(() => readBossPassive({ active: true, zones: [field] }, 'gyo', NaN));
});
