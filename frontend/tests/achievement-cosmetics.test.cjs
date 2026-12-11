const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { compileStyle, parse } = require('vue/compiler-sfc');

test('the achievements page keeps its badges and moves redemption beside login rewards', () => {
  const file = path.resolve(__dirname, '../src/pages/achievements/AchievementsPage.vue');
  const { descriptor } = parse(fs.readFileSync(file, 'utf8'), { filename: file });
  const template = descriptor.template.content;
  assert.match(template, /<UiLink\b[^>]*\bhref="\/gacha"/);
  assert.match(template, /<AchievementCard\b/);
  assert.doesNotMatch(template, /<AchievementRedeem\b|<AchievementRewards\b|專屬成就外觀獎勵/);
  const header = fs.readFileSync(
    path.resolve(__dirname, '../src/components/SiteHeader.vue'),
    'utf8',
  );
  assert.match(header, /<LoginRewards\b[^>]*\/>\s*<AchievementRedeem\b/);
});

test('nameplate styling stays on the badge and cannot resize the page', () => {
  const filename = path.resolve(__dirname, '../src/components/SceneNameplate.vue');
  const { descriptor } = parse(fs.readFileSync(filename, 'utf8'), { filename });
  const { code, errors } = compileStyle({
    filename,
    id: 'data-v-scene-nameplate',
    source: descriptor.styles[0].content,
    scoped: true,
  });
  assert.deepEqual(errors, []);
  assert.match(code, /\.scene-nameplate\.ui-stitch-badge\[data-v-scene-nameplate\]/);
  assert.doesNotMatch(code, /:root body\s*\{/);
});
