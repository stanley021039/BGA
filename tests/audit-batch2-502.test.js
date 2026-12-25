'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { MajorityRoom } = require('../src/games/majority');
const { DecryptoRoom } = require('../src/games/decrypto');
const { Room } = require('../src/games/poker');
const { CeoRoom } = require('../src/games/ceo-room');
const { SecondWindRoom } = require('../src/games/second-wind/room');
const { QuacksRoom } = require('../src/games/quacks');
const { MinimalRoom } = require('../src/games/minimal');
const { DramaBarRoom } = require('../src/games/voice-party');
const { CocRoom } = require('../src/games/coc');
const { CocCampaignStore } = require('../src/coc/campaign-store');
const { DEFAULT } = require('../src/coc/scenario-registry');
const { WITCHES } = require('../src/games/quacks-catalog');
const { attachGachaMatch } = require('../src/gacha/match-tracker');
const { rejoinPlayer } = require('../src/rooms/membership');
const { listRooms } = require('../src/rooms/listing');
const { spectatorView } = require('../src/rooms/spectator');
const { advanceTimedPhase } = require('../src/rooms/scheduler');

const ids = (_room, seats) => seats.map((id) => ({ user_id: 'u-' + id, seat_id: id }));
const act = (room, id, action, data = {}) =>
  room.act(id, action, { roundId: room.roundId, requestId: randomUUID(), ...data });

// ---- 同頻俱樂部 ----
function majority(count, options) {
  const room = new MajorityRoom('ABCDEF', '同頻', () => 0);
  const seats = Array.from({ length: count }, (_, i) => room.add('玩家' + i).id);
  attachGachaMatch(room, ids);
  if (options) room.configure(room.host, options);
  room.start();
  return { room, seats };
}
test('同頻：結束後原參賽者都離開，晚到的人仍能打開房間', () => {
  const { room, seats } = majority(3);
  room.phase = 'finished';
  room.winner = { ids: [seats[0]], score: 0 };
  const late = room.add('晚到').id;
  assert.equal(room.player(late).waitingForNextRound, true);
  room.host = late;
  for (const seat of seats) room.kick(late, seat, true);
  assert.deepEqual(room.view(late).winner, { ids: [], score: 0 });
});
test('同頻：一般結束後有人離開，仍由留下的最高分領先', () => {
  const { room, seats } = majority(3);
  room.phase = 'finished';
  seats.forEach((id, i) => (room.player(id).score = i));
  room.winner = { ids: [seats[2]], score: 2 };
  room.kick(seats[0], seats[2], true);
  assert.deepEqual(room.winner, { ids: [seats[1]], score: 1 });
});
test('同頻：殘酷模式中止後再有人離開，不會冒出贏家或獎勵', () => {
  const { room, seats } = majority(4, { mode: 'cruel', cruelRules: 'teams' });
  for (const id of seats) room.gachaMatch.humanAction(id, 'answer', () => {});
  room.player(seats[1]).score = 5;
  room.kick(seats[0], seats[3], true);
  const stopped = structuredClone(room.winner);
  assert.equal(stopped.reason, '隊員離席，本局中止');
  room.kick(seats[0], seats[2], true);
  assert.deepEqual(room.winner, stopped);
  assert.equal(room.gachaMatch.finish(), null);
});
test('同頻：殘酷模式分出勝負後有人離開，不改判其他隊伍', () => {
  const { room, seats } = majority(4, { mode: 'cruel', cruelRules: 'teams' });
  room.phase = 'finished';
  const [won] = room.cruelTeams;
  room.winner = { ids: [...won.members], score: 3, teamIds: [won.id] };
  // The host may set up a different mode before anyone leaves.
  room.configure(room.host, { mode: 'majority', rounds: 3 });
  const leaver = won.members.find((id) => id !== seats[0]);
  room.kick(seats[0], leaver, true);
  assert.deepEqual(room.winner, {
    ids: won.members.filter((id) => id !== leaver),
    score: 3,
    teamIds: [won.id],
  });
});

// ---- 截碼戰 ----
for (const teams of [[0], [1], [0, 1]])
  test('截碼戰：正常結束照發獎勵，勝隊 ' + teams.join('、') + ' 有加成', () => {
    const room = new DecryptoRoom('ABCDEF', '截碼', () => 0);
    for (let i = 0; i < 4; i++) room.add('玩家' + i);
    attachGachaMatch(room, ids);
    room.start();
    for (const p of room.players) room.gachaMatch.humanAction(p.id, 'decode', () => {});
    room.end(teams, '淨分');
    const result = room.gachaMatch.finish();
    assert.ok(result);
    for (const p of result.participants) {
      assert.equal(p.operated, true);
      assert.equal(p.winner, teams.includes(room.teamOf(p.userId.slice(2))));
    }
  });

// ---- 德州撲克 ----
test('撲克：沒人跟的多押籌碼退回，不算贏家也不拿勝者加成', () => {
  const room = new Room('ABCDEF', '撲克');
  const a = room.add('大籌碼'),
    b = room.add('小籌碼');
  attachGachaMatch(room, ids);
  room.start();
  for (const p of [a, b]) room.gachaMatch.humanAction(p.id, 'call', () => {});
  Object.assign(a, { total: 2000, stack: 0, folded: false, cards: [0, 14] });
  Object.assign(b, { total: 500, stack: 0, folded: false, cards: [12, 25] });
  room.board = [38, 51, 3, 18, 33];
  room.settle();
  assert.equal(a.stack, 1500);
  assert.equal(b.stack, 1000);
  assert.deepEqual(
    room.results.map((r) => [r.playerId, r.amount]),
    [[b.id, 1000]],
  );
  assert.ok(room.log.some((line) => line.includes('大籌碼 取回未跟注的 1500')));
  assert.deepEqual(
    room.gachaMatch
      .finish()
      .participants.filter((p) => p.winner)
      .map((p) => p.userId),
    ['u-' + b.id],
  );
});

// ---- 離席者的名字 ----
for (const [name, Type] of [
  ['執行長', CeoRoom],
  ['運動員', SecondWindRoom],
])
  test(name + '：打完後離席的人，結算與觀戰仍有名字', () => {
    const room = new Type('ABCDEF', name, () => 0);
    const seats = ['甲', '乙', '丙'].map((n) => room.add(n).id);
    room.start();
    room.phase = 'finished';
    room.kick(seats[0], seats[2], true);
    const view = room.view(seats[0]);
    assert.ok(!view.players.some((p) => p.id === seats[2]));
    assert.equal(view.game.names.find((p) => p.id === seats[2]).name, '丙');
    const watched = JSON.stringify(spectatorView(room));
    assert.ok(watched.includes('"name":"丙"'));
    assert.ok(!watched.includes(seats[2]));
  });

// ---- 郎中 ----
function quacks() {
  const room = new QuacksRoom('ABCDEF', '郎中', () => 0);
  const seats = [room.add('甲'), room.add('乙')];
  room.configure(seats[0].id, { bookSet: 1, witches: true });
  room.start();
  return { room, seats };
}
test('郎中：暫存階段爆炸救援後可以繼續抽，之後仍能再處理暫存', () => {
  const { room, seats } = quacks();
  const [a, b] = seats;
  act(room, room.roundStarterId, 'draw-fortune');
  for (const p of seats) p.pending = [];
  room.phase = 'brewing';
  room.stage = 'reserves';
  room.witches.gold = WITCHES.gold.find((w) => w.id === 'rescue');
  const bomb = { ...room.chip('white', 3), position: 7, fromPosition: 4 };
  a.pot.push(bomb);
  Object.assign(a, { exploded: true, stopped: true, reserveDone: true, potion: true });
  Object.assign(b, { stopped: true, reserveDone: true });
  const step = room.step;
  act(room, a.id, 'witch', { color: 'gold' });
  assert.equal(room.stage, 'drawing');
  assert.equal(room.step, step + 1);
  assert.equal(a.stopped, false);
  assert.equal(b.stopped, true);
  assert.equal(a.reserveDone, false);
  const draws = a.draws;
  act(room, a.id, 'draw', { step: room.step });
  assert.equal(a.draws, draws + 1);
});
test('郎中：再玩一局與換輪都不帶走上次的女巫效果和預算', () => {
  const { room, seats } = quacks();
  const stale = () =>
    Object.assign(seats[0], {
      goldAll: true,
      extraBudget: 12,
      extraBought: [{ color: 'blue', value: 1, price: 4 }],
    });
  const clean = () => {
    const p = room.player(seats[0].id);
    assert.deepEqual([p.goldAll, p.extraBudget, p.extraBought], [false, 0, []]);
  };
  stale();
  room.nextRound();
  clean();
  stale();
  room.phase = 'finished';
  room.start();
  clean();
});

// ---- 極簡畫家 ----
function minimal(count = 4) {
  const room = new MinimalRoom('ABCDEF', '極簡', () => 0);
  for (let i = 0; i < count; i++) room.add('畫家' + i);
  room.start();
  return { room, artists: room.artists().map((p) => p.id) };
}
const line = { kind: 'line', x1: 0, y1: 0, x2: 50, y2: 50 };
const elapse = (room) => {
  room.deadline = Date.now() - 1;
  assert.equal(advanceTimedPhase(room, { transact: (_room, _meta, run) => run() }), true);
};
test('極簡畫家：房主可結束等待，十秒後收圖並保留已同步圖形', () => {
  const { room, artists } = minimal();
  act(room, artists[0], 'draft', { shapes: [line] });
  assert.throws(() => act(room, artists[1], 'hurry'), { code: 'HOST_ONLY' });
  act(room, room.host, 'hurry');
  assert.ok(room.deadline > Date.now() + 8000);
  assert.throws(() => act(room, room.host, 'hurry'), { code: 'INVALID_PHASE' });
  elapse(room);
  assert.equal(room.phase, 'guessing');
  assert.deepEqual(room.order, [artists[0]]);
  assert.equal(room.deadline, null);
});
test('極簡畫家：猜題者不作答時可倒數揭曉，作答就取消倒數', () => {
  const { room, artists } = minimal();
  for (const id of artists) act(room, id, 'submit', { shapes: [line] });
  assert.equal(room.phase, 'guessing');
  act(room, room.host, 'hurry');
  act(room, room.guesserId, 'guess', { text: '一定猜錯的答案' });
  assert.equal(room.deadline, null);
  assert.equal(room.phase, 'guessing');
  act(room, room.host, 'hurry');
  elapse(room);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.results.at(-1).attempts.length, 1);
  assert.equal(room.deadline, null);
});
test('極簡畫家：按下結束等待不算有效操作', () => {
  const { room } = minimal();
  attachGachaMatch(room, ids);
  room.phase = 'waiting';
  room.start();
  room.gachaMatch.humanAction(room.host, 'hurry', () => act(room, room.host, 'hurry'));
  assert.equal(room.gachaMatch.snapshot().operated.size, 0);
});

// ---- 大廳與房間上限 ----
test('大廳房間列表標示能否觀戰，與實際觀戰支援一致', () => {
  const rooms = new Map();
  const types = { minimal: true, quacks: true, 'drama-bar': false, brainwave: false, coc: false };
  for (const type of Object.keys(types))
    rooms.set(type, {
      code: type,
      type,
      phase: 'waiting',
      players: [],
      max: 5,
      updated: 0,
      activePlayers: () => [],
    });
  const listed = listRooms(rooms, new Map(), new Map(), 'user');
  assert.deepEqual(Object.fromEntries(listed.map((r) => [r.type, r.watchable])), types);
  assert.throws(() => spectatorView(new DramaBarRoom('ABCDEF', '戲精')), {
    code: 'WATCH_UNAVAILABLE',
  });
});
test('克蘇魯：等待室滿四人後，離席者不能擠進第五個座位', () => {
  const room = new CocRoom('ABCDEF', '克蘇魯');
  const seats = Array.from({ length: 4 }, (_, i) => room.add('調查者' + i).id);
  room.player(seats[3]).kicked = true;
  room.add('補位');
  assert.throws(() => rejoinPlayer(room, seats[3], '調查者'), /已滿/);
  room.player(seats[2]).kicked = true;
  assert.ok(rejoinPlayer(room, seats[3], '調查者'));
  const unknown = { type: 'future-game', phase: 'waiting', players: [{ id: 'x', kicked: true }] };
  assert.throws(() => rejoinPlayer(unknown, 'x', '玩家'), /已滿/);
});

// ---- 克蘇魯結局 ----
function ending() {
  const store = Object.create(CocCampaignStore.prototype);
  store.rng = () => 0;
  store.hero = (s, seat) => s.heroes[seat];
  store.log = () => {};
  store.advance = (s) => {
    s.result = { ending: 'escaped' };
    s.status = 'finished';
    s.check = null;
  };
  return store;
}
const scholar = () => ({
  attributes: { INT: 60, POW: 100 },
  condition: 'healthy',
  knowsChant: true,
  mp: 20,
});
test('克蘇魯：研讀或引導儀式途中到達結局，不留下擋住成長的檢定', () => {
  for (const effect of ['learnChant', 'learnBook', 'ritual']) {
    const state = {
      module: DEFAULT.META.id,
      status: 'playing',
      minutes: 23 * 60,
      flags: { awakeAt: 22 * 60 },
      heroes: { a: scholar() },
      check: null,
    };
    const store = ending();
    store.effect({ activePlayers: () => [{ id: 'a' }] }, state, 'a', { effect }, true, []);
    assert.equal(state.status, 'finished');
    assert.equal(state.check, null, effect);
  }
});
