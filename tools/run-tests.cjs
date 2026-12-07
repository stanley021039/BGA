'use strict';
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const testsDir = path.join(root, 'tests');

const HEAVY_PATTERN =
  /app-fixture\.cjs|createApp\b|spawnSync|execFileSync|execSync|data-transfer|push-archive|market-images-transfer|openDatabase\(/;
const HEAVY_NAME_PATTERN =
  /-http\.test\.js$|^(second-wind-game|quacks-alchemy|quacks-large-table)\.test\.js$/;

function classifyTestFile(fileName) {
  if (HEAVY_NAME_PATTERN.test(fileName)) return 'integration';
  const content = fs.readFileSync(path.join(testsDir, fileName), 'utf8');
  return HEAVY_PATTERN.test(content) ? 'integration' : 'fast';
}

function listFiles(tier) {
  const all = fs
    .readdirSync(testsDir)
    .filter((name) => name.endsWith('.test.js'))
    .sort();
  if (tier === 'all') return all.map((name) => path.join('tests', name));
  return all
    .filter((name) => classifyTestFile(name) === tier)
    .map((name) => path.join('tests', name));
}

if (require.main === module) {
  const rawArgs = process.argv.slice(2);
  let tier = 'all';
  let listOnly = false;
  const passThrough = [];

  for (let i = 0; i < rawArgs.length; i++) {
    const arg = rawArgs[i];
    if (arg === '--list') {
      listOnly = true;
    } else if (arg.startsWith('--tier=')) {
      tier = arg.slice('--tier='.length);
    } else if (arg === '--tier' && i + 1 < rawArgs.length) {
      tier = rawArgs[++i];
    } else {
      passThrough.push(arg);
    }
  }

  if (!['all', 'fast', 'integration'].includes(tier)) {
    console.error(`Invalid --tier "${tier}". Expected: all | fast | integration`);
    process.exit(1);
  }

  const hasExplicitFiles = passThrough.some((arg) => !arg.startsWith('-'));
  const files = hasExplicitFiles ? [] : listFiles(tier);

  if (listOnly) {
    console.log(JSON.stringify({ tier, count: files.length, files }, null, 2));
    process.exit(0);
  }

  const cpus =
    typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
  const envConcurrency = Number(process.env.TEST_CONCURRENCY);
  const concurrency =
    Number.isInteger(envConcurrency) && envConcurrency >= 1
      ? envConcurrency
      : Math.max(2, Math.min(8, cpus + 1));

  const hasConcurrencyFlag = passThrough.some((arg) => arg.startsWith('--test-concurrency'));
  const args = [
    '--test',
    ...(hasConcurrencyFlag ? [] : [`--test-concurrency=${concurrency}`]),
    ...passThrough,
    ...files,
  ];

  const result = spawnSync(process.execPath, args, {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.signal) process.kill(process.pid, result.signal);
  process.exit(result.status ?? 1);
}

module.exports = { classifyTestFile, listFiles };
