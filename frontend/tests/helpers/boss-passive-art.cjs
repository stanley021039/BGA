const fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module');
const { parse, compileScript } = require('vue/compiler-sfc'),
  ts = require('typescript');
module.exports = function load(name) {
  const file = path.resolve(__dirname, '../../src/components', name + '.vue');
  const script = compileScript(
    parse(fs.readFileSync(file, 'utf8'), { filename: file }).descriptor,
    { id: name, inlineTemplate: true, genDefaultAs: '__component' },
  );
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  mod.require = (id) =>
    id.endsWith('.json')
      ? { default: require('../../../public/shared/boss-abilities.json') }
      : id.endsWith('boss-mouths.js')
        ? require('../../src/services/boss-mouths.js')
        : require(id);
  mod._compile(
    ts.transpileModule(script.content, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText + '\nexports.default=__component;',
    file,
  );
  return mod.exports.default;
};
