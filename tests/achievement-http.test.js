const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { randomUUID, scryptSync } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { openDatabase } = require('../src/db');
const { createApp } = require('../src/app');

async function fixture(
  t,
  purpose = 'production',
  { uppercaseIds = false, retiredRewards = false } = {},
) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bga-achievement-http-'));
  const config = {
    port: 0,
    host: '127.0.0.1',
    communityDir: path.join(root, 'community'),
    dbFile: path.join(root, 'app.sqlite'),
    externalSideEffectsEnabled: false,
    achievementPurpose: purpose,
  };
  const users = Array.from({ length: 3 }, (_, i) => ({
      id: uppercaseIds ? randomUUID().toUpperCase() : randomUUID(),
      username: 'badge_player_' + i,
    })),
    password = 'synthetic-badge-password',
    salt = Buffer.alloc(16, 29);
  const hash =
      'scrypt:' + salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex'),
    db = openDatabase(config.dbFile);
  for (const [i, user] of users.entries())
    db.prepare(
      'INSERT INTO users(id,username,display_name,password_hash,role,created_at) VALUES(?,?,?,?,?,?)',
    ).run(
      user.id,
      user.username,
      '玩家' + i,
      hash,
      i === 0 ? 'admin' : 'member',
      new Date().toISOString(),
    );
  if (retiredRewards) {
    const at = new Date().toISOString();
    const [user, legacy] = users;
    db.prepare('UPDATE users SET appearance=? WHERE id=?').run(
      JSON.stringify({
        achievementRewardCodes: { frames: at, entrances: at, pings: at },
      }),
      user.id,
    );
    db.prepare('UPDATE users SET appearance=? WHERE id=?').run(
      JSON.stringify({
        achievementRewardCodeAt: at,
      }),
      legacy.id,
    );
    const add = db.prepare('INSERT INTO gacha_ownership VALUES(?,?,?,?,?)');
    for (const kind of ['frames', 'media', 'entrances', 'sounds']) {
      const item = require('../src/gacha/catalog').catalog.find((entry) => entry.kind === kind);
      add.run(user.id, kind, item.id, 'legacy', at);
    }
    add.run(user.id, 'openings', 'soul-world', 'legacy', at);
    add.run(legacy.id, 'sounds', 'ping-voice-amazing', 'draw', at);
  }
  db.close();
  let app = createApp(config),
    base = 'http://127.0.0.1:' + (await app.listen()).port;
  t.after(async () => {
    await app.close();
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });
  async function api(seat, route, data) {
    const response = await fetch(base + '/api/' + route, {
      method: data === undefined ? 'GET' : 'POST',
      headers: {
        ...(users[seat].cookie ? { Cookie: users[seat].cookie } : {}),
        ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    });
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    const cookie = response.headers.get('set-cookie');
    if (cookie) users[seat].cookie = cookie.split(';')[0];
    return body;
  }
  for (let seat = 0; seat < 3; seat++)
    await api(seat, 'auth/login', { username: users[seat].username, password });
  return {
    users,
    api,
    raw(seat, route, data) {
      return fetch(base + '/api/' + route, {
        method: 'POST',
        headers: { Cookie: users[seat].cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    },
    async ask(code, data) {
      let views = await Promise.all(users.map((_, i) => api(i, 'state?code=' + code))),
        seat = views.findIndex((v) => v.me === v.presenterId);
      for (let i = 0; seat < 0 && i < 4; i++) {
        await api(0, 'action', { code, action: 'pass' });
        views = await Promise.all(users.map((_, i) => api(i, 'state?code=' + code)));
        seat = views.findIndex((v) => v.me === v.presenterId);
      }
      assert.ok(seat >= 0);
      return api(seat, 'action', { code, action: 'ask', ...data });
    },
    async foldHuman(code) {
      const views = await Promise.all([0, 1].map((i) => api(i, 'state?code=' + code)));
      let seat = views.findIndex((v) => v.me === v.players[v.turn].id);
      if (seat !== 0) await api(seat, 'action', { code, action: 'call' });
      return api(0, 'action', { code, action: 'fold' });
    },
    async room(type) {
      const { code } = await api(0, 'create', { type });
      for (let seat = 1; seat < 3; seat++) await api(seat, 'join', { code });
      await api(0, 'start', { code });
      return code;
    },
    read(run) {
      const db = new DatabaseSync(config.dbFile, { readOnly: true });
      try {
        return run(db);
      } finally {
        db.close();
      }
    },
    async restart() {
      await app.close();
      app = createApp(config);
      base = 'http://127.0.0.1:' + (await app.listen()).port;
    },
  };
}
const unlocked = (body) =>
  body.achievements.filter((item) => item.unlockedAt).map((item) => item.id);
test('global achievement reset is unavailable and cannot clear earned data', async (t) => {
  const f = await fixture(t),
    code = await f.room('majority');
  await f.ask(code, { type: 'two', prompt: '保留測試', options: ['一起', '另一種'] });
  for (let seat = 0; seat < 3; seat++)
    await f.api(seat, 'action', { code, action: 'answer', answer: 0 });
  const before = unlocked(await f.api(0, 'achievements'));
  assert.ok(before.length);
  assert.equal(
    (await f.raw(0, 'admin/achievements/reset', { confirmation: 'RESET ALL ACHIEVEMENTS' })).status,
    404,
  );
  assert.deepEqual(unlocked(await f.api(0, 'achievements')), before);
});

test('app factory rejects an explicit invalid purpose and releases its data locks', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bga-achievement-purpose-')),
    config = {
      port: 0,
      host: '127.0.0.1',
      communityDir: path.join(root, 'community'),
      dbFile: path.join(root, 'app.sqlite'),
      externalSideEffectsEnabled: false,
    };
  try {
    for (const achievementPurpose of [false, 0, '', null, 'staging'])
      assert.throws(
        () => createApp({ ...config, achievementPurpose }),
        /Invalid achievement purpose/,
      );
    const app = createApp({ ...config, achievementPurpose: 'test' });
    await app.close();
  } finally {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('HTTP draw awards only a normally completed round and preserves its frozen receipt after restart', async (t) => {
  const f = await fixture(t),
    code = await f.room('draw'),
    views = await Promise.all(f.users.map((_, i) => f.api(i, 'state?code=' + code)));
  const artist = views.findIndex((view) => view.me === view.presenterId),
    state = views[artist];
  await f.api(artist, 'action', { code, action: 'choose', questionId: state.candidates[0].id });
  const drawing = await f.api(artist, 'state?code=' + code);
  const stroke = {
    code,
    round: drawing.round,
    canvasEpoch: drawing.canvasEpoch,
    batchId: randomUUID(),
    strokeId: randomUUID(),
    tool: 'brush',
    color: '#123456',
    size: 5,
    points: [
      [4, 5],
      [9, 10],
    ],
  };
  await f.api(artist, 'draw/stroke', stroke);
  await f.api(artist, 'draw/stroke', stroke);
  assert.deepEqual(unlocked(await f.api(artist, 'achievements')), []);
  for (let seat = 0; seat < 3; seat++)
    if (seat !== artist)
      await f.api(seat, 'action', { code, action: 'guess', answer: drawing.question.title });
  const collection = await f.api(artist, 'achievements');
  assert.equal(collection.achievements.length, 88);
  assert.ok(unlocked(collection).includes('draw-soul-artist'));
  assert.ok(unlocked(collection).includes('draw-first-round'));
  assert.equal(JSON.stringify(collection).includes('user_id'), false);
  const receipt = f.read((db) => db.prepare('SELECT * FROM processed_unit_events').get());
  assert.equal(receipt.status, 'rules_completed');
  assert.equal(receipt.unit_number, 1);
  assert.equal(receipt.facts_json.includes(drawing.question.title), false);
  assert.equal(JSON.parse(receipt.facts_json).participants.length, 3);
  const awardsBefore = f.read((db) =>
    db.prepare('SELECT * FROM user_achievements ORDER BY user_id,achievement_id').all(),
  );
  for (let seat = 0; seat < 3; seat++) await f.api(seat, 'leave', { code });
  await f.restart();
  assert.deepEqual(await f.api(artist, 'achievements'), collection);
  assert.deepEqual(
    f.read((db) =>
      db.prepare('SELECT * FROM user_achievements ORDER BY user_id,achievement_id').all(),
    ),
    awardsBefore,
  );
  assert.equal(
    f.read((db) => db.prepare('SELECT COUNT(*) n FROM processed_unit_events').get().n),
    1,
  );
});

test('HTTP removing the artist interrupts the draw unit without phantom achievements', async (t) => {
  const f = await fixture(t),
    code = await f.room('draw'),
    views = await Promise.all(f.users.map((_, i) => f.api(i, 'state?code=' + code))),
    artist = views.findIndex((view) => view.me === view.presenterId);
  await f.api(artist, 'action', {
    code,
    action: 'choose',
    questionId: views[artist].candidates[0].id,
  });
  await f.api(artist, 'leave', { code });
  for (let seat = 0; seat < 3; seat++)
    assert.deepEqual(unlocked(await f.api(seat, 'achievements')), []);
  const events = f.read((db) => db.prepare('SELECT status FROM processed_unit_events').all());
  assert.equal(events.length, 1);
  assert.equal(events[0].status, 'interrupted');
});

test('HTTP official majority answers count across game types but do not infer progress from old badges', async (t) => {
  const f = await fixture(t),
    code = await f.room('majority');
  await f.ask(code, { type: 'two', prompt: '測試是否同頻', options: ['一起', '另一種'] });
  for (let seat = 0; seat < 3; seat++)
    await f.api(seat, 'action', { code, action: 'answer', answer: 0 });
  const collection = await f.api(0, 'achievements');
  assert.ok(unlocked(collection).includes('majority-one-channel'));
  assert.equal(unlocked(collection).includes('all-two-tables'), false);
  assert.equal(
    f.read((db) => db.prepare('SELECT COUNT(*) n FROM achievement_progress').get().n),
    3,
  );
  for (let seat = 0; seat < 3; seat++) await f.api(seat, 'leave', { code });
  const poker = await f.api(0, 'create', { type: 'poker' });
  await f.api(1, 'join', { code: poker.code });
  await f.api(0, 'start', { code: poker.code });
  await f.foldHuman(poker.code);
  assert.ok(unlocked(await f.api(0, 'achievements')).includes('all-two-tables'));
});

for (const purpose of ['test', 'tutorial'])
  test(`HTTP ${purpose} poker units persist receipts without issuing production badges or progress`, async (t) => {
    const f = await fixture(t, purpose),
      { code } = await f.api(0, 'create', { type: 'poker' });
    await f.api(1, 'join', { code });
    await f.api(0, 'start', { code });
    await f.foldHuman(code);
    assert.deepEqual(unlocked(await f.api(0, 'achievements')), []);
    assert.equal(
      f.read((db) => db.prepare('SELECT COUNT(*) n FROM achievement_progress').get().n),
      0,
    );
    const receipt = f.read((db) => db.prepare('SELECT purpose FROM processed_unit_events').get());
    assert.equal(receipt.purpose, purpose);
  });
test('HTTP imported uppercase account UUIDs retain their exact database identity when earning achievements', async (t) => {
  const f = await fixture(t, 'production', { uppercaseIds: true }),
    code = await f.room('majority');
  await f.ask(code, { type: 'two', prompt: '舊帳號相容驗證', options: ['一起', '另一種'] });
  for (let seat = 0; seat < 3; seat++)
    await f.api(seat, 'action', { code, action: 'answer', answer: 0 });
  for (let seat = 0; seat < 3; seat++)
    assert.ok(unlocked(await f.api(seat, 'achievements')).includes('majority-one-channel'));
  const users = f
    .read((db) =>
      db.prepare('SELECT DISTINCT user_id FROM achievement_progress ORDER BY user_id').all(),
    )
    .map((row) => row.user_id);
  assert.deepEqual(users, f.users.map((user) => user.id).sort());
  const facts = f.read((db) =>
    JSON.parse(db.prepare('SELECT facts_json FROM processed_unit_events').get().facts_json),
  );
  assert.deepEqual(facts.participants.map((p) => p.user_id).sort(), users);
  assert.equal(
    f.read((db) => require('../src/achievements/store').validateAchievementUnitsDatabase(db)),
    true,
  );
});

test('HTTP three humans and one AI normally complete majority and award each human', async (t) => {
  const f = await fixture(t),
    { code } = await f.api(0, 'create', { type: 'majority' });
  for (let seat = 1; seat < 3; seat++) await f.api(seat, 'join', { code });
  await f.api(0, 'bot', { code });
  await f.api(0, 'start', { code });
  await f.ask(code, { type: 'two', prompt: '混合真人與AI', options: ['一起', '另一種'] });
  for (let seat = 0; seat < 3; seat++)
    await f.api(seat, 'action', { code, action: 'answer', answer: 0 });
  let state;
  for (let i = 0; i < 50; i++) {
    state = await f.api(0, 'state?code=' + code);
    if (['review', 'reveal', 'finished'].includes(state.phase)) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.ok(
    ['review', 'reveal', 'finished'].includes(state.phase),
    'AI must submit its actual answer',
  );
  if (state.phase === 'review') state = await f.api(0, 'action', { code, action: 'score' });
  assert.ok(['reveal', 'finished'].includes(state.phase));
  for (let seat = 0; seat < 3; seat++) {
    const badges = unlocked(await f.api(seat, 'achievements'));
    assert.ok(badges.includes('majority-first-vote'));
    assert.ok(badges.includes('all-first-table'));
  }
  assert.equal(
    f.read((db) => db.prepare('SELECT COUNT(*) n FROM achievement_progress').get().n),
    3,
  );
});

test('HTTP mixed human/AI blank answers officially merged into one group award all-same only to humans', async (t) => {
  const f = await fixture(t),
    { code } = await f.api(0, 'create', { type: 'majority' });
  for (let seat = 1; seat < 3; seat++) await f.api(seat, 'join', { code });
  await f.api(0, 'bot', { code });
  await f.api(0, 'start', { code });
  await f.ask(code, { type: 'blank', prompt: '全員同組的測試' });
  for (let seat = 0; seat < 3; seat++)
    await f.api(seat, 'action', { code, action: 'answer', answer: '合成答案' + seat });
  let state;
  for (let i = 0; i < 50; i++) {
    state = await f.api(0, 'state?code=' + code);
    if (state.phase === 'review') break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.equal(state.phase, 'review');
  const target = state.groups[0].id;
  for (const group of state.groups.slice(1))
    state = await f.api(0, 'action', { code, action: 'merge', from: group.id, to: target });
  assert.equal(state.groups.length, 1);
  assert.equal(state.groups[0].count, 4);
  state = await f.api(0, 'action', { code, action: 'score' });
  assert.equal(state.phase, 'reveal');
  for (let seat = 0; seat < 3; seat++)
    assert.ok(unlocked(await f.api(seat, 'achievements')).includes('majority-one-channel'));
  const facts = f.read((db) =>
    JSON.parse(
      db
        .prepare('SELECT facts_json FROM processed_unit_events ORDER BY completed_at DESC LIMIT 1')
        .get().facts_json,
    ),
  );
  assert.equal(facts.status, 'rules_completed');
  assert.equal(facts.metrics.participantCount, 3);
  assert.equal(facts.metrics.allSame, true);
  assert.equal(facts.participants.length, 3);
});

test('retired codes reject new claims and revoke only code and achievement access', async (t) => {
  const f = await fixture(t, 'production', { retiredRewards: true });
  for (const seat of [0, 2]) {
    const response = await f.raw(seat, 'achievements/redeem', { code: '我愛士憲' });
    assert.equal(response.status, 400);
    const greeting = await f.api(seat, 'achievements/redeem', { code: '我愛少華' });
    assert.deepEqual(greeting.redemption, { label: '我愛少華', barrage: 'shaohua' });
  }
  const title = await f.api(0, 'achievements/redeem', { code: '我愛其學' });
  const [item] = title.redemption.rewards[0].items;
  assert.equal(item.id, 'title-citizen');
  assert.equal(item.label, '其學的子民');
  assert.equal(title.redemption.rewards[1].items[0].id, 'name-citizen');
  assert.equal(title.redemption.alreadyRedeemed, false);
  const repeat = await f.api(0, 'achievements/redeem', { code: '我愛其學' });
  assert.equal(repeat.redemption.alreadyRedeemed, true);
  await f.restart();
  for (const seat of [0, 1, 2]) {
    const state = await f.api(seat, 'achievements');
    assert.ok(state.rewards.every((r) => !r.claimedAt && !r.mediaClaimedAt));
    assert.equal(state.bonusRewards.entrances.length, 0);
    assert.deepEqual(state.bonusRewards.openings, ['home-family']);
    assert.deepEqual(state.bonusRewards.sounds, seat === 1 ? ['ping-voice-amazing'] : []);
  }
  const profile = await f.api(2, 'profile/settings');
  await f.api(2, 'profile/settings', {
    ...profile,
    appearance: {
      ...profile.appearance,
      achievementRewardCodeAt: new Date().toISOString(),
      achievementRewardCodes: { other: new Date().toISOString() },
    },
  });
  assert.deepEqual((await f.api(2, 'achievements')).bonusRewards.backgrounds, [
    'default',
    'castle',
  ]);
  assert.equal(
    (await f.raw(0, 'admin/achievements/reset', { confirmation: 'RESET ALL ACHIEVEMENTS' })).status,
    404,
  );
  const other = await f.api(2, 'achievements/redeem', { code: '我愛作者我愛作者' });
  assert.deepEqual(other.bonusRewards.backgrounds, ['default', 'castle']);
  assert.equal(other.redemption.draws, 300);
  assert.deepEqual(unlocked(other), []);
  const pack = await f.api(2, 'achievements/redeem', { code: '新手大禮包' });
  assert.equal(pack.redemption.label, '新手大禮包');
});

test('dream wings code grants both color pairs once without moving the wallet', async (t) => {
  const f = await fixture(t, 'production');
  const ids = ['night-wings', 'night-wings-alt', 'light-matrix-wings', 'light-matrix-wings-alt'];
  const wallet = await f.api(0, 'gacha');
  assert.equal(
    (await f.raw(0, 'profile/scene-cosmetics', { slot: 'outfit', id: ids[0] })).status,
    403,
  );
  const claim = await f.api(0, 'achievements/redeem', { code: ' 夢的翅膀 ' });
  assert.equal(claim.redemption.alreadyRedeemed, false);
  assert.equal(claim.redemption.coins, 0);
  assert.equal(claim.redemption.fragments, 0);
  assert.deepEqual(
    claim.redemption.rewards.flatMap(({ items }) => items.map(({ id }) => id)),
    ids,
  );
  assert.ok(claim.redemption.rewards.every((reward) => reward.label === '時裝'));
  assert.deepEqual((await f.api(0, 'gacha')).wallet, wallet.wallet);
  for (const id of ids) {
    assert.deepEqual(await f.api(0, 'profile/scene-cosmetics', { slot: 'outfit', id }), {
      outfit: id,
    });
  }
  await f.restart();
  const repeat = await f.api(0, 'achievements/redeem', { code: '夢的翅膀' });
  assert.equal(repeat.redemption.alreadyRedeemed, true);
  assert.deepEqual(repeat.redemption.rewards, []);
  assert.equal(
    (await f.raw(1, 'profile/scene-cosmetics', { slot: 'outfit', id: ids[0] })).status,
    403,
  );
});
