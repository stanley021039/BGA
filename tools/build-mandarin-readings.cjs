'use strict';

// Pass Unihan_Readings.txt from the Unicode archive described in the license
// beside the generated data.
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const input = process.argv[2];
if (!input) throw new Error('Usage: node tools/build-mandarin-readings.cjs Unihan_Readings.txt');

const groups = new Map();
for (const line of readFileSync(input, 'utf8').split(/\r?\n/)) {
  const [codePoint, property, value] = line.split('\t');
  if (!line.startsWith('U+') || property !== 'kMandarin') continue;
  const character = String.fromCodePoint(Number.parseInt(codePoint.slice(2), 16));
  for (const reading of value.split(' ')) {
    const sound = reading
      .normalize('NFD')
      .replace(/[\u0300\u0301\u0304\u030c]/g, '')
      .normalize('NFC');
    if (!groups.has(sound)) groups.set(sound, new Set());
    groups.get(sound).add(character);
  }
}
if (groups.size < 350) throw new Error('Missing kMandarin data');

const entries = Object.fromEntries(
  [...groups]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([sound, chars]) => [sound, [...chars].join('')]),
);
writeFileSync(
  path.resolve(__dirname, '../frontend/src/services/mandarin-readings.json'),
  JSON.stringify(entries, null, 2) + '\n',
);
