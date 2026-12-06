const { legacyMarketSchema } = require('./helpers/market-legacy-schema.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { GiftRoom } = require('../src/games/gift');
const { createApp } = require('../src/app');
const { openDatabase, SCHEMA_VERSION } = require('../src/db/index');
const { createAuth } = require('../src/auth/index');
const { GiftStore } = require('../src/games/gift-store');
const { AchievementStore } = require('../src/achievements/store');
const { GIFTS, ADULT_CATEGORY } = require('../src/games/gift-catalog');
const { drawContent } = require('../src/games/content-draw');

function receiveAll(room) {
  assert.equal(room.phase, 'delivering');
  const before = room.players.map((player) => [player.giveScore, player.getScore]);
  while (room.phase === 'delivering') {
    const recipientId = room.delivery.order[room.delivery.index],
      other = room.activePlayers().find((player) => player.id !== recipientId).id;
    const view = room.view(other);
    assert.equal(view.result, null);
    assert.equal(view.winner, null);
    assert.ok(view.delivery.entries.every((entry) => entry.recipientId === recipientId));
    assert.deepEqual(
      room.players.map((player) => [player.giveScore, player.getScore]),
      before,
    );
    assert.throws(() => room.act(other, 'accept', { recipientId }), /收禮者/);
    assert.throws(() => room.act(recipientId, 'accept', { recipientId: 'stale' }), /重新整理/);
    assert.throws(() => room.act(room.host, 'next'), /階段/);
    room.act(recipientId, 'accept', { recipientId });
  }
}

test('0% custom content stays built-in even after the built-in draw cycle resets', () => {
  const builtin = Array.from({ length: 3 }, (_, index) => ({ id: 'built-in-' + index }));
  const custom = [{ id: 'custom-0' }];
  let usedIds = [];
  for (let round = 0; round < 3; round++) {
    const draw = drawContent({
      builtin,
      custom,
      count: 2,
      customPercent: 0,
      usedIds,
      rng: () => 0,
    });
    assert.equal(draw.items.length, 2);
    assert.ok(draw.items.every((item) => item.id.startsWith('built-in-')));
    assert.equal(new Set(draw.items.map((item) => item.id)).size, 2);
    usedIds = draw.usedIds;
  }
});

test('350 gifts keep all legacy IDs and have bundled PNG artwork', () => {
  assert.equal(GIFTS.length, 350);
  assert.deepEqual(
    Object.entries(
      GIFTS.reduce(
        (counts, gift) => ((counts[gift.category] = (counts[gift.category] || 0) + 1), counts),
        {},
      ),
    ),
    [
      ['日常', 75],
      ['體驗', 75],
      ['奇想', 75],
      ['冒險', 75],
      [ADULT_CATEGORY, 50],
    ],
  );
  assert.equal(new Set(GIFTS.map((gift) => gift.id)).size, 350);
  assert.equal(new Set(GIFTS.map((gift) => gift.title.normalize('NFKC'))).size, 350);
  assert.equal(GIFTS.find((gift) => gift.id === 'g1-01').title, '一年份早餐券');
  assert.equal(GIFTS.find((gift) => gift.id === 'g4-16').title, '與朋友完成一條長途步道');
  for (const gift of GIFTS) {
    assert.match(
      gift.image,
      /^\/assets\/gifts\/(?:kenney|noto)\/[a-zA-Z0-9_]+\.webp\?v=[\w-]{12}$/,
    );
    const file = path.join(__dirname, '..', 'public', gift.image.slice(1).split('?')[0]),
      bytes = fs.readFileSync(file);
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF', gift.id);
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP', gift.id);
    // The PNG source stays for URLs saved before the switch, and is never smaller.
    assert.ok(fs.statSync(file.replace(/\.webp$/, '.png')).size >= bytes.length / 2, gift.id);
  }
});

test('adult builtins and submissions are included by default, including legacy false settings', () => {
  const room = new GiftRoom('ADULT1', '成人分類', (n) => n - 1),
    host = room.add('甲'),
    guest = room.add('乙');
  room.add('丙');
  room.giftProvider = () => [
    { id: 'shared-adult', title: '朋友的成人禮物', category: ADULT_CATEGORY },
    { id: 'shared-safe', title: '朋友的日常禮物', category: '日常' },
  ];
  assert.equal(room.view(guest.id).includeAdult, true);
  assert.throws(() => room.configure(guest.id, { target: 8, includeAdult: true }), /房主/);
  for (const includeAdult of ['true', 1, null, []])
    assert.throws(() => room.configure(host.id, { target: 8, includeAdult }), /成人派對/);
  assert.equal(room.target, 15, 'invalid option must not partially save settings');
  room.configure(host.id, { target: 8, customPercent: 100 });
  room.start();
  assert.ok(room.gifts.some((gift) => gift.id === 'shared-adult'));
  assert.ok(room.gifts.some((gift) => gift.id === 'shared-safe'));
  assert.throws(() => room.configure(host.id, { target: 8, includeAdult: true }), /遊戲中/);
  room.phase = 'finished';
  room.configure(host.id, { target: 8, includeAdult: true, customPercent: 100 });
  assert.equal(room.view(guest.id).includeAdult, true);
  room.start();
  assert.ok(room.gifts.some((gift) => gift.id === 'shared-adult'));
  assert.ok(room.gifts.some((gift) => gift.id.startsWith('adult-')));
  room.phase = 'finished';
  room.configure(host.id, { target: 8, includeAdult: false });
  room.start();
  assert.equal(room.view(guest.id).includeAdult, true);
  assert.ok(room.gifts.some((gift) => gift.category === ADULT_CATEGORY));
});

test('custom gifts persist in SQLite and become eligible for the next draw', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bga-gift-catalog-'));
  const file = path.join(root, 'app.sqlite');
  try {
    let db = openDatabase(file),
      store = new GiftStore(db);
    const user = { id: 'test-user', display_name: '測試玩家' };
    db.prepare(
      'INSERT INTO users(id,username,display_name,password_hash,role,created_at) VALUES(?,?,?,?,?,?)',
    ).run(user.id, 'tester', user.display_name, 'unused', 'member', new Date().toISOString());
    const gift = store.add(user, { title: ' 一張雲端野餐地圖 ', category: '奇想' });
    assert.equal(gift.title, '一張雲端野餐地圖');
    assert.equal(gift.image, null);
    assert.throws(() => store.add(user, { title: '一張雲端野餐地圖', category: '奇想' }), /同名/);
    assert.throws(() => store.add(user, { title: '無效', category: '未知' }), /分類/);
    const adult = store.add(user, { title: '朋友自編的約會派對禮物', category: ADULT_CATEGORY });
    db.close();
    db = openDatabase(file);
    store = new GiftStore(db);
    assert.ok(store.list().some((item) => item.id === gift.id));
    assert.equal(store.list().find((item) => item.id === adult.id).category, ADULT_CATEGORY);
    const room = new GiftRoom('CAT123', '共編房', (n) => n - 1);
    room.giftProvider = () => store.list();
    for (const name of ['甲', '乙', '丙']) room.add(name);
    room.start();
    assert.ok(room.gifts.some((item) => item.id === gift.id));
    db.close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('gift host controls the custom share with unique cards and built-in fallback', () => {
  const room = new GiftRoom('MIX123', '混合題庫', () => 0);
  const host = room.add('房主'),
    guest = room.add('朋友'),
    third = room.add('另一位');
  const custom = Array.from({ length: 5 }, (_, index) => ({
    id: 'shared-gift-' + index,
    title: '投稿' + index,
    category: '日常',
  }));
  room.giftProvider = () => custom;
  assert.equal(room.view(host.id).customPercent, null);
  assert.throws(() => room.configure(guest.id, { target: 15, customPercent: 50 }), /房主/);
  for (const invalid of ['50', 10, -25, 125])
    assert.throws(() => room.configure(host.id, { target: 15, customPercent: invalid }), /比例/);
  room.configure(host.id, { target: 15, customPercent: 50 });
  assert.equal(room.view(third.id).customPercent, 50);
  room.start();
  assert.equal(room.gifts.filter((gift) => gift.id.startsWith('shared-')).length, 2);
  assert.equal(new Set(room.gifts.map((gift) => gift.id)).size, 4);
  assert.throws(() => room.configure(host.id, { target: 15, customPercent: 100 }), /遊戲中/);

  const few = new GiftRoom('FEW123', '少量投稿', () => 0);
  const owner = few.add('甲');
  few.add('乙');
  few.add('丙');
  few.giftProvider = () => custom.slice(0, 1);
  few.configure(owner.id, { target: 15, customPercent: 100 });
  few.start();
  assert.equal(few.gifts.filter((gift) => gift.id.startsWith('shared-')).length, 1);
  assert.equal(new Set(few.gifts.map((gift) => gift.id)).size, 4);
  few.newRound();
  assert.equal(few.gifts.filter((gift) => gift.id.startsWith('shared-')).length, 0);
  const none = new GiftRoom('NONE12', '只抽內建', () => 0),
    noneHost = none.add('甲');
  none.add('乙');
  none.add('丙');
  none.giftProvider = () => custom;
  none.configure(noneHost.id, { target: 15, customPercent: 0 });
  none.start();
  assert.equal(none.gifts.filter((gift) => gift.id.startsWith('shared-')).length, 0);
});

test('existing v5 data survives the achievement migration', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bga-gift-achievements-')),
    file = path.join(root, 'app.sqlite');
  try {
    let db = openDatabase(file);
    db.prepare(
      'INSERT INTO users(id,username,display_name,password_hash,role,created_at) VALUES(?,?,?,?,?,?)',
    ).run('existing-user', 'existing', '原有會員', 'unused', 'member', new Date().toISOString());
    legacyMarketSchema(db);
    db.exec(
      'DROP TABLE user_achievements; DROP TABLE user_artworks; DROP INDEX player_characters_shared; ALTER TABLE player_characters DROP COLUMN shared; PRAGMA user_version=5;',
    );
    db.close();
    db = openDatabase(file);
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, SCHEMA_VERSION);
    assert.equal(
      db.prepare('SELECT display_name FROM users WHERE id=?').get('existing-user').display_name,
      '原有會員',
    );
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM user_achievements').get().count, 0);
    db.close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('gift badge requires an active player to submit both choices and settle a round', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bga-gift-award-')),
    file = path.join(root, 'app.sqlite');
  try {
    const db = openDatabase(file),
      store = new AchievementStore(db),
      room = new GiftRoom('BADGE1', '徽章測試', () => 0);
    const seats = new Map();
    for (const name of ['甲', '乙', '丙', '丁']) {
      const userId = 'user-' + name;
      db.prepare(
        'INSERT INTO users(id,username,display_name,password_hash,role,created_at) VALUES(?,?,?,?,?,?)',
      ).run(userId, userId, name, 'unused', 'member', new Date().toISOString());
      seats.set(userId, room.add(name).id);
    }
    const [a, b, c, d] = [...seats.values()];
    room.kick(a, d);
    room.start();
    assert.deepEqual(store.awardGiftRound(room, seats), []);
    const [g0, g1, g2, g3] = room.gifts.map((gift) => gift.id);
    room.give(a, { [b]: g0, [c]: g1 });
    room.give(b, { [a]: g0, [c]: g2 });
    room.give(c, { [a]: g1, [b]: g2 });
    assert.deepEqual(store.awardGiftRound(room, seats), []);
    const ranking = { great: g0, good: g1, ok: g2, noWay: g3 };
    for (const id of [a, b, c]) room.wish(id, ranking);
    receiveAll(room);
    assert.equal(room.phase, 'reveal');
    assert.equal(store.awardGiftRound(room, seats).length, 3);
    assert.deepEqual(store.awardGiftRound(room, seats), []);
    assert.equal(store.list('user-丁').achievements[0].unlockedAt, null);
    for (const name of ['甲', '乙', '丙']) {
      assert.ok(store.list('user-' + name).achievements[0].unlockedAt);
      assert.ok(
        store.list('user-' + name).achievements.find((item) => item.id === 'all-first-table')
          .unlockedAt,
      );
    }
    db.close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('gift rounds keep choices secret, score both tracks, and finish only after a complete round', () => {
  const room = new GiftRoom('ABC123', '送禮達人', () => 0);
  const players = ['阿星', '小河', '雨點'].map((name) => room.add(name));

  room.configure(players[0].id, { target: 8 });
  room.start();
  assert.equal(room.gifts.length, 4);
  const runRound = () => {
    const [a, b, c] = players.map((player) => player.id),
      [g0, g1, g2, g3] = room.gifts.map((gift) => gift.id);
    room.act(a, 'wish', { ranking: { great: g0, good: g1, ok: g2, noWay: g3 } });
    assert.equal(room.phase, 'choosing');
    assert.equal(room.view(b).ownRanking, null);
    room.act(a, 'give', { assignments: { [b]: g0, [c]: g1 } });
    assert.equal(room.view(b).ownAssignments, null);
    assert.equal(room.view(b).result, null);
    assert.throws(() => room.act(b, 'give', { assignments: { [a]: g0, [c]: g0 } }), /不同/);
    room.act(b, 'give', { assignments: { [a]: g0, [c]: g2 } });
    room.act(c, 'give', { assignments: { [a]: g1, [b]: g2 } });
    assert.equal(room.phase, 'choosing');
    assert.equal(room.view(b).ownRanking, null);
    assert.equal(room.view(b).result, null);
    room.act(b, 'wish', { ranking: { great: g0, good: g2, ok: g1, noWay: g3 } });
    room.act(c, 'wish', { ranking: { great: g2, good: g1, ok: g0, noWay: g3 } });
    receiveAll(room);
  };
  runRound();
  assert.equal(room.phase, 'reveal');
  assert.deepEqual(
    room.players.map((player) => [player.giveScore, player.getScore]),
    [
      [5, 5],
      [6, 5],
      [4, 5],
    ],
  );
  assert.equal(room.view(players[0].id).result.entries.length, 6);
  assert.throws(() => room.act(players[1].id, 'next'), /房主/);
  const previousGifts = new Set(room.gifts.map((gift) => gift.id));
  room.act(players[0].id, 'next');
  assert.equal(room.round, 2);
  assert.equal(room.view(players[0].id).result, null);
  assert.ok(room.gifts.every((gift) => !previousGifts.has(gift.id)));
  runRound();
  assert.equal(room.phase, 'finished');
  // Scores pass the target instead of capping at it; highest combined total wins (#172).
  assert.deepEqual(
    room.players.map((player) => [player.giveScore, player.getScore]),
    [
      [10, 10],
      [12, 10],
      [8, 10],
    ],
  );
  assert.deepEqual(room.winner.ids, [players[1].id]);
  room.start();
  assert.equal(room.phase, 'choosing');
  assert.equal(room.round, 1);
});

test('gift scores keep a 0 floor, may pass the target, and ties on the combined total share the win', () => {
  const play = (setup) => {
    const room = new GiftRoom('UNC172', '送禮達人', () => 0),
      players = ['阿星', '小河', '雨點'].map((name) => room.add(name));
    room.configure(players[0].id, { target: 8 });
    room.start();
    setup(room.players);
    const [a, b, c] = players.map((player) => player.id),
      [g0, g1, g2, g3] = room.gifts.map((gift) => gift.id);
    room.act(a, 'give', { assignments: { [b]: g0, [c]: g1 } });
    room.act(b, 'give', { assignments: { [a]: g0, [c]: g2 } });
    room.act(c, 'give', { assignments: { [a]: g1, [b]: g2 } });
    room.act(a, 'wish', { ranking: { great: g0, good: g1, ok: g2, noWay: g3 } });
    room.act(b, 'wish', { ranking: { great: g0, good: g2, ok: g1, noWay: g3 } });
    room.act(c, 'wish', { ranking: { great: g2, good: g1, ok: g0, noWay: g3 } });
    receiveAll(room);
    return { room, players };
  };
  // One round adds [5,5],[6,5],[4,5]; seed scores so all three land on exactly 8／8.
  let { room, players } = play(([a, b, c]) => {
    a.giveScore = 3;
    a.getScore = 3;
    b.giveScore = 2;
    b.getScore = 3;
    c.giveScore = 4;
    c.getScore = 3;
  });
  assert.equal(room.phase, 'finished');
  assert.deepEqual(
    room.winner.ids,
    players.map((player) => player.id),
    'equal combined totals share the win',
  );
  // A huge give track does not win while the receive track is still short of the target.
  ({ room, players } = play(([a, b, c]) => {
    a.giveScore = 3;
    a.getScore = 3;
    b.giveScore = 20;
    b.getScore = 2;
    c.giveScore = 0;
    c.getScore = 0;
  }));
  assert.deepEqual(
    room.players.map((player) => [player.giveScore, player.getScore]),
    [
      [8, 8],
      [26, 7],
      [4, 5],
    ],
  );
  assert.deepEqual(room.winner.ids, [players[0].id]);
  assert.ok(
    room.result.entries.some((entry) => entry.giveAfter === 26),
    'entry snapshots keep the uncapped score',
  );
  // Nobody qualifies: the round continues even with scores above the target on one track.
  ({ room } = play(([a]) => {
    a.giveScore = 30;
  }));
  assert.equal(room.phase, 'reveal');
  assert.equal(room.winner, null);
  // The 0 floor still applies.
  const floorRoom = new GiftRoom('FLR172', '送禮達人', () => 0),
    seated = ['甲', '乙', '丙'].map((name) => floorRoom.add(name));
  floorRoom.configure(seated[0].id, { target: 8 });
  floorRoom.start();
  const [x, y, z] = seated.map((player) => player.id),
    [h0, h1, h2, h3] = floorRoom.gifts.map((gift) => gift.id);
  floorRoom.act(x, 'give', { assignments: { [y]: h3, [z]: h3 === h0 ? h1 : h0 } });
  floorRoom.act(y, 'give', { assignments: { [x]: h3, [z]: h1 } });
  floorRoom.act(z, 'give', { assignments: { [x]: h2, [y]: h1 } });
  for (const id of [x, y, z])
    floorRoom.act(id, 'wish', { ranking: { great: h0, good: h1, ok: h2, noWay: h3 } });
  receiveAll(floorRoom);
  assert.ok(floorRoom.players.every((player) => player.giveScore >= 0 && player.getScore >= 0));
  assert.ok(floorRoom.result.entries.some((entry) => entry.points < 0));
});

test('invalid input cannot leak choices or alter a locked round; kicking a player cannot stall it', () => {
  const room = new GiftRoom('DEF456', '朋友局', () => 0);
  const [host, friend, other, leaving] = ['甲', '乙', '丙', '丁'].map((name) => room.add(name));
  room.start();
  const [g0, g1, g2, g3, g4] = room.gifts.map((gift) => gift.id);
  assert.throws(() => room.act(host.id, 'give', { assignments: { [friend.id]: g0 } }), /每位朋友/);
  room.act(host.id, 'give', { assignments: { [friend.id]: g0, [other.id]: g1, [leaving.id]: g2 } });
  assert.throws(
    () =>
      room.act(host.id, 'give', {
        assignments: { [friend.id]: g0, [other.id]: g1, [leaving.id]: g2 },
      }),
    /鎖定/,
  );
  const ranking = { great: g0, good: g1, ok: g2, noWay: g3 };
  room.act(friend.id, 'wish', { ranking });
  room.act(friend.id, 'give', { assignments: { [host.id]: g4, [other.id]: g2, [leaving.id]: g3 } });
  room.act(other.id, 'give', { assignments: { [host.id]: g1, [friend.id]: g3, [leaving.id]: g4 } });
  room.kick(host.id, leaving.id);
  assert.equal(room.phase, 'choosing');
  assert.throws(() => room.add('晚到'), /已開始/);
  assert.throws(
    () => room.act(host.id, 'wish', { ranking: { great: g0, good: g0, ok: g1, noWay: g2 } }),
    /四件不同/,
  );
  for (const player of [host, other]) room.act(player.id, 'wish', { ranking });
  receiveAll(room);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.result.entries.length, 6);
  assert.ok(
    room.result.entries.every(
      (entry) => entry.giverId !== leaving.id && entry.recipientId !== leaving.id,
    ),
  );
  assert.ok(room.result.entries.some((entry) => entry.points === -1));
  assert.ok(room.result.entries.some((entry) => entry.points === -4));
});

test('kicking the current recipient advances delivery without publishing scores early', () => {
  const room = new GiftRoom('KICK88', '收禮中踢人', () => 0),
    players = ['甲', '乙', '丙', '丁'].map((name) => room.add(name));
  room.start();
  const gifts = room.gifts.map((gift) => gift.id);
  for (const player of players) {
    room.give(
      player.id,
      Object.fromEntries(
        players.filter((other) => other !== player).map((other, index) => [other.id, gifts[index]]),
      ),
    );
    room.wish(player.id, { great: gifts[0], good: gifts[1], ok: gifts[2], noWay: gifts[3] });
  }
  room.act(players[0].id, 'accept', { recipientId: players[0].id });
  room.kick(players[0].id, players[1].id);
  assert.equal(room.view(players[0].id).delivery.recipientId, players[2].id);
  assert.equal(room.result, null);
  receiveAll(room);
  assert.equal(room.result.entries.length, 6);
  assert.ok(
    room.result.entries.every(
      (entry) => entry.giverId !== players[1].id && entry.recipientId !== players[1].id,
    ),
  );
});

test('eight players can rank before gifting and reveal all 56 gifts only after both choices', () => {
  const room = new GiftRoom('EIGHT8', '八人試玩', () => 0);
  const players = Array.from({ length: 8 }, (_, index) => room.add(`玩家${index + 1}`));
  room.start();
  assert.equal(room.phase, 'choosing');
  assert.equal(room.gifts.length, 9);
  const [g0, g1, g2, g3] = room.gifts.map((gift) => gift.id);
  for (const player of players) room.wish(player.id, { great: g0, good: g1, ok: g2, noWay: g3 });
  assert.equal(room.phase, 'choosing');
  assert.equal(room.view(players[0].id).result, null);
  for (const player of players) {
    const recipients = players.filter((other) => other.id !== player.id);
    const assignments = Object.fromEntries(
      recipients.map((recipient, index) => [recipient.id, room.gifts[index].id]),
    );
    room.give(player.id, assignments);
  }
  receiveAll(room);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.result.entries.length, 56);
});

test('authenticated players can create, join and reconnect to a gift room without seeing hidden choices', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bga-gift-'));
  const config = {
    port: 0,
    host: '127.0.0.1',
    communityDir: path.join(root, 'community'),
    dbFile: path.join(root, 'app.sqlite'),
  };
  const db = openDatabase(config.dbFile);
  await createAuth(db).bootstrap('giftadmin', 'test-password-123');
  db.close();
  const app = createApp(config);
  try {
    const { port } = await app.listen(),
      base = `http://127.0.0.1:${port}`;
    const post = async (route, cookie, data) => {
      const response = await fetch(base + '/api/' + route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: JSON.stringify(data),
      });
      return {
        status: response.status,
        body: await response.json(),
        cookie: response.headers.get('set-cookie')?.split(';')[0],
      };
    };
    const host = (
      await post('auth/login', null, { username: 'giftadmin', password: 'test-password-123' })
    ).cookie;
    const register = async (username) => {
      const invite = await post('admin/invites', host, { days: 1 });
      return (
        await post('auth/register', null, {
          username,
          displayName: username,
          password: 'test-password-123',
          confirmPassword: 'test-password-123',
          invite: invite.body.code,
        })
      ).cookie;
    };
    const friend = await register('giftfriend'),
      other = await register('giftother'),
      outsider = await register('giftoutside');
    const imageBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/rv0AAAAASUVORK5CYII=';
    const custom = await post('community/gifts', friend, {
      title: '朋友送的星光瓶',
      category: '奇想',
      image: { mime: 'image/png', base64: imageBase64 },
    });
    assert.equal(custom.status, 200);
    assert.equal(custom.body.author, 'giftfriend');
    const giftList = await (
      await fetch(base + '/api/community/gifts', { headers: { Cookie: host } })
    ).json();
    assert.ok(
      giftList.gifts.some((gift) => gift.id === custom.body.id && gift.image === custom.body.image),
    );
    assert.ok(giftList.categories.includes(ADULT_CATEGORY));
    assert.equal(giftList.gifts.filter((gift) => gift.category === ADULT_CATEGORY).length, 50);
    const adult = await post('community/gifts', friend, {
      title: '好友投稿的成人笑話禮盒',
      category: ADULT_CATEGORY,
    });
    assert.equal(adult.status, 200);
    const imageResponse = await fetch(base + custom.body.image, { headers: { Cookie: host } });
    assert.equal(imageResponse.status, 200);
    assert.equal(imageResponse.headers.get('content-type'), 'image/png');
    assert.equal(Buffer.from(await imageResponse.arrayBuffer()).toString('base64'), imageBase64);
    assert.equal(
      (
        await post('community/gifts', friend, {
          title: '壞圖',
          category: '奇想',
          image: { mime: 'image/png', base64: 'AA==' },
        })
      ).status,
      400,
    );
    assert.equal(
      (await post('community/gifts', friend, { title: '朋友送的星光瓶', category: '奇想' })).status,
      409,
    );
    const created = await post('create', host, {
      type: 'gift',
      roomName: '送禮測試',
      name: '不能覆蓋角色名稱',
    });
    assert.equal(created.status, 200);
    assert.equal(created.body.type, 'gift');
    const code = created.body.code;
    const unauthorized = await fetch(base + '/gift/' + code, { redirect: 'manual' });
    assert.equal(unauthorized.status, 302);
    assert.equal((await fetch(base + '/api/achievements')).status, 401);
    // API-only app: pages come from the Vue build (#233).
    assert.equal((await fetch(base + '/gift/' + code, { headers: { Cookie: host } })).status, 503);
    assert.equal((await fetch(base + '/achievements', { redirect: 'manual' })).status, 302);
    assert.equal((await fetch(base + '/achievements', { headers: { Cookie: host } })).status, 503);
    for (const name of ['open_001', 'confirmation_001']) {
      const sound = await fetch(base + '/assets/gift-sounds/' + name + '.wav');
      assert.equal(sound.status, 200);
      assert.equal(sound.headers.get('content-type'), 'audio/mpeg');
      assert.deepEqual(
        Buffer.from(await sound.arrayBuffer()),
        require('node:fs').readFileSync(
          require('node:path').join(__dirname, '../public/assets/gift-sounds', name + '.mp3'),
        ),
      );
    }
    for (const gift of [
      GIFTS.find((gift) => gift.image.includes('/kenney/')),
      GIFTS.find((gift) => gift.image.includes('/noto/')),
    ]) {
      const image = await fetch(base + gift.image, { headers: { Cookie: host } });
      assert.equal(image.status, 200);
      assert.match(image.headers.get('content-type'), /^image\/webp/);
      const legacy = await fetch(base + gift.image.split('?')[0].replace(/\.webp$/, '.png'), {
        headers: { Cookie: host },
      });
      assert.equal(legacy.status, 200);
      assert.match(legacy.headers.get('content-type'), /^image\/png/);
    }
    assert.equal((await post('join', friend, { code, name: '不能覆蓋角色名稱' })).status, 200);
    assert.equal((await post('join', other, { code })).status, 200);
    const getState = async (cookie = host) =>
      await (await fetch(base + '/api/state?code=' + code, { headers: { Cookie: cookie } })).json();
    const getAchievements = async (cookie) =>
      (await (await fetch(base + '/api/achievements', { headers: { Cookie: cookie } })).json())
        .achievements;
    assert.equal((await getAchievements(host))[0].unlockedAt, null);
    let state = await getState();
    assert.equal(state.phase, 'waiting');
    assert.equal(state.includeAdult, true);
    assert.deepEqual(
      state.players.map((player) => player.name),
      ['giftadmin', 'giftfriend', 'giftother'],
    );
    assert.equal((await post('settings', friend, { code, target: 8 })).status, 403);
    assert.equal(
      (await post('settings', friend, { code, target: 8, includeAdult: true })).status,
      403,
    );
    assert.equal(
      (await post('settings', host, { code, target: 8, includeAdult: 'true' })).status,
      400,
    );
    assert.equal(
      (await post('settings', host, { code, target: 8, includeAdult: true })).body.includeAdult,
      true,
    );
    const configured = await post('settings', host, {
      code,
      target: 8,
      customPercent: 75,
      includeAdult: false,
    });
    assert.equal(configured.status, 200);
    assert.equal(configured.body.customPercent, 75);
    assert.equal(configured.body.includeAdult, true);
    assert.equal((await post('start', friend, { code })).status, 403);
    assert.equal((await post('start', host, { code })).status, 200);
    state = await getState();
    assert.equal(state.gifts.length, 4);
    assert.equal(state.includeAdult, true);
    assert.equal(state.gifts.filter((gift) => gift.shared).length, 2);
    assert.ok(state.gifts.some((gift) => gift.shared && gift.category === ADULT_CATEGORY));
    const [a, b, c] = state.players.map((player) => player.id),
      [g0, g1, g2, g3] = state.gifts.map((gift) => gift.id);
    assert.equal((await post('join', outsider, { code })).status, 400);
    const visible = (
      await (await fetch(base + '/api/rooms', { headers: { Cookie: outsider } })).json()
    ).rooms.find((room) => room.code === code);
    assert.equal(visible.joinable, false);
    assert.equal(
      (await post('action', host, { code, action: 'give', assignments: { [b]: g0, [c]: g1 } }))
        .status,
      200,
    );
    state = await getState(friend);
    assert.equal(state.ownAssignments, null);
    assert.equal(state.result, null);
    assert.deepEqual(state.submittedIds, []);
    assert.deepEqual(state.gaveIds, [a]);
    assert.deepEqual(state.wishedIds, []);
    assert.equal((await post('reconnect', friend, { code })).body.reconnected, true);
    assert.equal(
      (
        await post('action', friend, {
          code,
          action: 'wish',
          ranking: { great: g0, good: g2, ok: g1, noWay: g3 },
        })
      ).status,
      200,
    );
    state = await getState();
    assert.equal(state.phase, 'choosing');
    assert.deepEqual(state.wishedIds, [b]);
    assert.equal(state.ownRanking, null);
    await post('action', friend, { code, action: 'give', assignments: { [a]: g0, [c]: g2 } });
    await post('action', other, { code, action: 'give', assignments: { [a]: g1, [b]: g2 } });
    state = await getState();
    assert.equal(state.phase, 'choosing');
    assert.deepEqual(state.gaveIds, [a, b, c]);
    assert.equal(state.result, null);
    const rank = (great, good, ok, noWay) => ({ great, good, ok, noWay });
    await post('action', host, { code, action: 'wish', ranking: rank(g0, g1, g2, g3) });
    assert.equal((await getState(other)).ownRanking, null);
    await post('action', other, { code, action: 'wish', ranking: rank(g2, g1, g0, g3) });
    state = await getState();
    assert.equal(state.phase, 'delivering');
    assert.equal(state.result, null);
    while (state.phase === 'delivering') {
      const recipientId = state.delivery.recipientId,
        cookie = recipientId === a ? host : recipientId === b ? friend : other;
      const wrong = recipientId === a ? friend : host;
      assert.equal(
        (await post('action', wrong, { code, action: 'accept', recipientId })).status,
        400,
      );
      assert.equal(
        (await post('action', cookie, { code, action: 'accept', recipientId })).status,
        200,
      );
      state = await getState();
    }
    assert.equal(state.phase, 'reveal');
    assert.equal(state.result.entries.length, 6);
    const unlockedAt = (await getAchievements(host))[0].unlockedAt;
    assert.ok(unlockedAt);
    assert.equal((await getAchievements(friend))[0].unlockedAt, unlockedAt);
    assert.equal((await getAchievements(other))[0].unlockedAt, unlockedAt);
    assert.equal((await getAchievements(outsider))[0].unlockedAt, null);
    assert.equal((await post('action', friend, { code, action: 'next' })).status, 400);
    assert.equal((await post('action', host, { code, action: 'next' })).status, 200);
    state = await getState();
    assert.equal(state.phase, 'choosing');
    assert.equal(state.round, 2);
    const [h0, h1, h2, h3] = state.gifts.map((gift) => gift.id);
    assert.ok(state.gifts.every((gift) => ![g0, g1, g2, g3].includes(gift.id)));
    assert.equal(
      (await post('action', host, { code, action: 'give', assignments: { [b]: h0, [c]: h1 } }))
        .status,
      200,
    );
    assert.equal(
      (await post('action', friend, { code, action: 'give', assignments: { [a]: h0, [c]: h2 } }))
        .status,
      200,
    );
    assert.equal(
      (await post('action', other, { code, action: 'give', assignments: { [a]: h1, [b]: h2 } }))
        .status,
      200,
    );
    assert.equal(
      (await post('action', host, { code, action: 'wish', ranking: rank(h0, h1, h2, h3) })).status,
      200,
    );
    assert.equal(
      (await post('action', friend, { code, action: 'wish', ranking: rank(h0, h2, h1, h3) }))
        .status,
      200,
    );
    assert.equal(
      (await post('action', other, { code, action: 'wish', ranking: rank(h2, h1, h0, h3) })).status,
      200,
    );
    state = await getState();
    assert.equal(state.phase, 'delivering');
    assert.equal(state.result, null);
    while (state.phase === 'delivering') {
      const recipientId = state.delivery.recipientId,
        cookie = recipientId === a ? host : recipientId === b ? friend : other;
      const wrong = recipientId === a ? friend : host;
      assert.equal(
        (await post('action', wrong, { code, action: 'accept', recipientId })).status,
        400,
      );
      assert.equal(
        (await post('action', cookie, { code, action: 'accept', recipientId })).status,
        200,
      );
      state = await getState();
    }
    assert.equal(state.phase, 'finished');
    assert.equal(state.result.entries.length, 6);
    assert.deepEqual(
      state.winner.ids,
      [b],
      'highest combined total wins once everyone passes the target (#172)',
    );
    assert.ok(
      state.players.some((player) => player.giveScore > state.target),
      'view keeps scores above the target',
    );
    assert.equal((await getAchievements(host))[0].unlockedAt, unlockedAt);
  } finally {
    await app.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('gift frontend contract and rules no longer cap scores at the target (#172)', () => {
  const contract = fs.readFileSync(
    path.join(__dirname, '../frontend/src/contracts/gift.ts'),
    'utf8',
  );
  assert.doesNotMatch(
    contract,
    /giveScore\s*>\s*target|getScore\s*>\s*target/,
    'player scores above target must parse',
  );
  assert.doesNotMatch(contract, /as number\)\s*>\s*30/, 'entry snapshots above 30 must parse');
  assert.match(contract, /p\.giveScore < 0 \|\| p\.getScore < 0/, '0 floor still enforced');
  const page = fs.readFileSync(
      path.join(__dirname, '../frontend/src/pages/gift/GiftPage.vue'),
      'utf8',
    ),
    scene = fs.readFileSync(
      path.join(__dirname, '../frontend/src/pages/gift/GiftScene.vue'),
      'utf8',
    ),
    rules = fs
      .readFileSync(path.join(__dirname, '../frontend/src/content/game-rules.ts'), 'utf8')
      .match(/^  gift: \{([\s\S]*?)^  \},/m)?.[1],
    room = fs.readFileSync(
      path.join(__dirname, '../frontend/src/components/GameRoomPage.vue'),
      'utf8',
    );
  assert.match(page, /<GameRoomPage\s+type="gift"/);
  assert.match(room, /<GameRuleGuide\s+:game="type"/);
  assert.ok(rules, 'shared guide has a gift entry');
  for (const [name, source] of [
    ['GiftPage', page],
    ['GiftScene', scene],
    ['Gift rules', rules],
  ]) {
    assert.doesNotMatch(
      source,
      /最高目標分數|不超過目標|分數保持 0–/,
      name + ' still describes the old cap',
    );
  }
  assert.match(scene, /加總最高/, 'GiftScene explains the combined-total tiebreak');
  assert.match(rules, /加總最高/, 'shared gift rules explain the combined-total tiebreak');
});
