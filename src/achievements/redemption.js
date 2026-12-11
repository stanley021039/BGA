'use strict';
const { createHash } = require('node:crypto');
const { transaction } = require('../db');
const { HttpError } = require('../http/errors');
const codes = Object.freeze([
  { code: '我愛作者我愛作者', group: 'other', label: '其他獎勵（戰鬥加成）' },
]);
const validAt = (at) =>
  typeof at === 'string' && Number.isFinite(Date.parse(at)) && new Date(at).toISOString() === at;
function grants(db, userId) {
  try {
    const row = db.prepare('SELECT appearance FROM users WHERE id=? AND disabled=0').get(userId);
    if (!row) return {};
    const saved = JSON.parse(row.appearance || '{}'),
      result = {};
    for (const { group } of codes) {
      const at = saved.achievementRewardCodes?.[group];
      if (validAt(at)) result[group] = at;
      // Preserve rewards already redeemed before the four-code split; the old code is no longer accepted.
      else if (validAt(saved.achievementRewardCodeAt))
        result[group] = saved.achievementRewardCodeAt;
      else if (
        saved.rewardCodePacks?.authorRenewal?.version === 2 &&
        validAt(saved.rewardCodePacks.authorRenewal.redeemedAt)
      )
        result[group] = saved.rewardCodePacks.authorRenewal.redeemedAt;
    }
    return result;
  } catch {
    return {};
  }
}
function redeemedAt(db, userId, group) {
  return grants(db, userId)[group] || null;
}
const walletCodes = new Map([
  [
    '我愛其學',
    { coins: 1000, fragments: 50, cosmetics: ['title-citizen', 'name-citizen'], daily: true },
  ],
  ['vip777', { coins: 7700, fragments: 70, cosmetics: ['mount-02', 'mount-02-alt'] }],
  ['vip888', { coins: 8800, fragments: 80, cosmetics: ['title-demon-general'] }],
  ['vip999', { coins: 9900, fragments: 90, cosmetics: ['starlit-steps'] }],
  [
    '夢的翅膀',
    {
      coins: 0,
      fragments: 0,
      cosmeticLabel: '時裝',
      cosmetics: ['night-wings', 'night-wings-alt', 'light-matrix-wings', 'light-matrix-wings-alt'],
    },
  ],
]);
function redeemWalletCode(store, userId, code, clock) {
  const { GachaStore, taipeiDay } = require('../gacha/store');
  const reward = walletCodes.get(code);
  const { byKey } = require('../gacha/catalog');
  const now = clock();
  const at = new Date(now).toISOString();
  const period = reward.daily ? taipeiDay(now) : 'once';
  const eventId = `wallet-code-v1:${code}:${period}:${userId}`;
  const redemption = transaction(store.db, () => {
    if (!store.db.prepare('SELECT 1 FROM users WHERE id=? AND disabled=0').get(userId))
      throw new HttpError(403, 'REWARD_CODE_UNAVAILABLE', '目前帳號無法兌換');
    const previous = store.db
      .prepare(
        'SELECT coins_delta,fragments_delta FROM gacha_ledger WHERE event_id=? AND user_id=?',
      )
      .get(eventId, userId);
    if (!previous) {
      const gacha = new GachaStore(store.db, { clock: () => now });
      const fingerprint = createHash('sha256')
        .update(JSON.stringify([eventId, reward.coins, reward.fragments]))
        .digest('hex');
      gacha.ledger(eventId, userId, 'login', reward.coins, reward.fragments, fingerprint, at);
    }
    const grant = store.db.prepare(
      "INSERT OR IGNORE INTO gacha_ownership VALUES(?,'cosmetics',?,'legacy',?)",
    );
    const rewards = [];
    for (const id of reward.cosmetics || []) {
      const item = byKey.get('cosmetics:' + id);
      if (!grant.run(userId, id, at).changes) continue;
      rewards.push({
        key: 'cosmetics',
        label:
          reward.cosmeticLabel ??
          (code === 'vip777'
            ? '坐騎'
            : code === 'vip999'
              ? '走路軌跡'
              : id.startsWith('title-')
                ? '稱號'
                : '名字外觀'),
        requested: 1,
        items: [
          {
            id,
            key: item.key,
            label: item.label,
            rarity: item.rarity,
            rarityLabel: item.rarityLabel,
            fragments: 0,
            duplicate: false,
          },
        ],
      });
    }
    return {
      group: 'wallet-code',
      label: code,
      alreadyRedeemed: !!previous && !rewards.length,
      coins: previous && rewards.length ? 0 : (previous?.coins_delta ?? reward.coins),
      fragments: previous && rewards.length ? 0 : (previous?.fragments_delta ?? reward.fragments),
      rewards,
    };
  });
  return { ...store.list(userId), redemption };
}
function redeem(store, userId, code, { clock = Date.now } = {}) {
  if (typeof code === 'string' && code.length <= 80 && code.trim() === '我愛少華')
    return { ...store.list(userId), redemption: { label: '我愛少華', barrage: 'shaohua' } };
  if (typeof code === 'string' && code.length <= 80 && walletCodes.has(code.trim()))
    return redeemWalletCode(store, userId, code.trim(), clock);
  if (typeof code === 'string' && code.length <= 80 && code.trim() === '野獸前輩')
    return require('../profiles/boss-control').redeem(store, userId);
  if (
    typeof code === 'string' &&
    code.length <= 80 &&
    ['我愛作者我愛作者', '新手大禮包'].includes(code.trim())
  )
    return require('./code-packs').redeem(
      store,
      userId,
      code.trim() === '新手大禮包' ? 'starter' : 'authorRenewal',
    );
  throw new HttpError(400, 'INVALID_REWARD_CODE', '兌換碼不正確，請重新確認');
}
module.exports = { codes, grants, redeemedAt, redeem };
