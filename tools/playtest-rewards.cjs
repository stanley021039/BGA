'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { catalog, poolItems } = require('../src/gacha/catalog');
const { openDatabase, transaction } = require('../src/db');
const { definitions } = require('../src/achievements/store');
const { rewards } = require('../src/achievements/rewards');
function unlockPlaytestRewards(dbFile, { allDrawable = false } = {}) {
  const work = fs.realpathSync(path.resolve(__dirname, '../work'));
  const file = fs.realpathSync(dbFile),
    relative = path.relative(work, file);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative))
    throw Error('僅允許獨立 work 試玩資料庫');
  const marker = JSON.parse(
    fs.readFileSync(path.join(path.dirname(file), '.bga-playtest.json'), 'utf8'),
  );
  if (marker.purpose !== 'isolated-playtest') throw Error('缺少獨立試玩資料標記');
  const db = openDatabase(file);
  try {
    const users = db.prepare('SELECT id FROM users WHERE disabled=0').all();
    // Preview all rewards without inserting fabricated gameplay achievements.
    const grant = db.prepare(
      "INSERT INTO gacha_ownership(user_id,kind,reward_id,source,acquired_at) VALUES(?,?,?,'draw',?) ON CONFLICT(user_id,kind,reward_id) DO UPDATE SET source='draw' WHERE gacha_ownership.source='legacy'",
    );
    const kinds = new Set(['frames', 'media', 'entrances', 'sounds', 'backgrounds']);
    const rewardsToGrant = allDrawable
      ? poolItems('all')
      : catalog.filter(
          (item) =>
            item.kind === 'attacks' ||
            item.kind === 'entrances' ||
            (kinds.has(item.kind) && !item.gachaExclusive),
        );
    const at = new Date().toISOString();
    // Preview achievement rewards without consuming either one-time code.
    transaction(db, () => {
      for (const user of users) {
        for (const item of rewardsToGrant) grant.run(user.id, item.kind, item.id, at);
        if (!allDrawable) grant.run(user.id, 'openings', 'soul-world', at);
      }
    });
    if (allDrawable) {
      const has = db.prepare(
        'SELECT 1 FROM gacha_ownership WHERE user_id=? AND kind=? AND reward_id=?',
      );
      if (users.some(({ id }) => rewardsToGrant.some((item) => !has.get(id, item.kind, item.id))))
        throw Error('試玩抽卡獎品未全部開放');
    }
    return {
      ...(allDrawable ? { drawableItems: rewardsToGrant.length } : {}),
      players: users.length,
      achievementDefinitions: definitions.length,
      frames: rewards.length,
      attacks: rewardsToGrant.filter((item) => item.kind === 'attacks').length,
      entrances: rewardsToGrant.filter((item) => item.kind === 'entrances').length,
    };
  } finally {
    db.close();
  }
}
module.exports = { unlockPlaytestRewards };
if (require.main === module) {
  try {
    const [, , dbFile, mode] = process.argv;
    if (mode && mode !== '--all-drawable') throw Error('未知的試玩獎品選項');
    console.log(
      JSON.stringify(unlockPlaytestRewards(dbFile, { allDrawable: mode === '--all-drawable' })),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
