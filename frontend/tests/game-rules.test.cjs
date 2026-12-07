const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function readModule(file) {
  const source = readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: () => ({}) });
  return exports;
}

test('rules cover every room game plus Oracle and Market with complete, balanced sections', () => {
  const { gameTypes } = readModule('contracts/room.ts');
  const { gameRules } = readModule('content/game-rules.ts');
  assert.deepEqual(Object.keys(gameRules).sort(), [...gameTypes, 'market', 'oracle'].sort());
  const titles = new Set();
  for (const [id, rule] of Object.entries(gameRules)) {
    assert.ok(rule.title && rule.seats && rule.goal && rule.result && rule.steps.length, id);
    assert.ok(!titles.has(rule.title), id);
    titles.add(rule.title);
    for (const line of [rule.goal, ...rule.steps, rule.result, ...(rule.notes || [])]) {
      const fragments = line.split('**');
      assert.equal(fragments.length % 2, 1, id);
      assert.ok(
        fragments.every((part, index) => index % 2 === 0 || part.trim()),
        id,
      );
    }
  }
});
