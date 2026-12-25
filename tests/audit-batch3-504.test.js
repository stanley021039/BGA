'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { MajorityRoom } = require('../src/games/majority');
const { DecryptoRoom } = require('../src/games/decrypto');
const { WORDS } = require('../src/games/decrypto-catalog');
const { ThunderRoom } = require('../src/games/thunder');
const { SecondWindGame } = require('../src/games/second-wind/game');
const { TrpgRoom } = require('../src/games/trpg');
const { Room } = require('../src/games/poker');
const { QuacksRoom } = require('../src/games/quacks');
const { FORTUNES } = require('../src/games/quacks-catalog');
const { MusicQuizRoom } = require('../src/games/musicquiz');
const { BrainwaveRoom, DramaBarRoom } = require('../src/games/voice-party');
const { DrawGuessRoom } = require('../src/games/draw-guess');
const { CocRoom } = require('../src/games/coc');
const { CocCampaignStore } = require('../src/coc/campaign-store');
const { CocLibrary } = require('../src/coc/library');
const { attachMatchAchievements } = require('../src/achievements/match-tracker');
const { openDatabase } = require('../src/db');
const decryptoAi = require('../src/ai/decrypto');

const act = (room, id, action, data = {}) =>
  room.act(id, action, { roundId: room.roundId, requestId: randomUUID(), ...data });
const seated = (room, count) => Array.from({ length: count }, (_, i) => room.add('玩家' + i).id);

// ---- 同頻俱樂部 ----
test('同頻：指定的下一位出題者先離開，改由仍在座的人出題', () => {
  const room = new MajorityRoom('ABCDEF', '同頻', () => 0);
  const seats = seated(room, 5);
  room.start();
  room.phase = 'result';
  room.presenterId = seats[1];
  room.kick(seats[0], seats[1], true);
  assert.equal(room.nextPresenterId, seats[2]);
  room.kick(seats[0], seats[2], true);
  room.newRound();
  assert.equal(room.presenterId, seats[3]);
});
test('同頻：一般模式只剩晚到者時，由他們接著開始下一題', () => {
  for (const phase of ['choosing', 'answering', 'review', 'result']) {
    const room = new MajorityRoom('ABCDEF', '同頻', () => 0);
    const seats = seated(room, 3);
    room.start();
    if (phase !== 'choosing') {
      room.question = { type: 'two', prompt: '選一個', options: ['甲', '乙'] };
      room.phase = phase;
    }
    const late = [room.add('晚到甲').id, room.add('晚到乙').id];
    room.host = late[0];
    for (const seat of seats) room.kick(late[0], seat, true);
    if (phase === 'result') room.newRound();
    assert.equal(room.phase, 'choosing', phase);
    assert.ok(late.includes(room.presenterId), phase);
    assert.deepEqual(room.participantIds, late);
    assert.ok(room.view(late[1]));
  }
});
test('同頻：淘汰賽只剩晚到者時中止收場，最後一位參賽者可以離開', () => {
  const room = new MajorityRoom('ABCDEF', '同頻', () => 0);
  const seats = seated(room, 3);
  room.configure(room.host, { mode: 'scenario', theme: 'work', bracketSize: 8 });
  room.start();
  assert.equal(room.phase, 'answering');
  const late = [room.add('晚到甲').id, room.add('晚到乙').id];
  room.host = late[0];
  for (const seat of seats) room.kick(late[0], seat, true);
  assert.equal(room.phase, 'finished');
  assert.deepEqual(room.winner.ids, []);
  assert.match(room.winner.reason, /離席/);
  assert.ok(room.view(late[1]));
});

// ---- 截碼戰 ----
test('截碼戰：電腦對任何詞卡組合都能送出合規線索', () => {
  const room = new DecryptoRoom('ABCDEF', '截碼', () => 0);
  seated(room, 4);
  room.start();
  const encryptor = room.player(room.encryptors[0]);
  const lock = () => {
    room.phase = 'clues';
    room.clues = [null, null];
    const plan = decryptoAi.plan(room, encryptor);
    plan.run(room);
    assert.equal(room.clues[0].length, 3);
  };
  room.keywords[0] = ['紅白機', '電視', '漫畫', '卡通'];
  room.codes[0] = [1, 3, 4];
  lock();
  // Every word next to every other word on the same team.
  for (let gap = 1; gap < WORDS.length; gap += 3) {
    for (let i = 0; i < WORDS.length; i += 4) {
      const at = (n) => WORDS[(i + n * gap) % WORDS.length];
      room.keywords[0] = [at(0), at(1), at(2), at(3)];
      if (new Set(room.keywords[0]).size === 4) lock();
    }
  }
});
test('截碼戰：電腦不會重用已公布的線索', () => {
  const room = new DecryptoRoom('ABCDEF', '截碼', () => 0);
  seated(room, 4);
  room.start();
  const encryptor = room.player(room.encryptors[0]);
  const first = decryptoAi.plan(room, encryptor).input.clues;
  const view = room.view.bind(room);
  room.view = (id) => {
    const value = view(id);
    value.history[1][0] = [first[0]];
    return value;
  };
  const second = decryptoAi.plan(room, encryptor).input.clues;
  assert.ok(!second.includes(first[0]));
  assert.equal(new Set(second).size, 3);
});

// ---- 雷霆之路 ----
test('雷霆之路：殘骸反覆出現也不超過畫面可接受的 16 台', () => {
  const room = new ThunderRoom('ABCDEF', '雷霆');
  for (let i = 0; i < 4; i++) room.add('車手' + i, true);
  room.start();
  const car = room.cars[0];
  for (let i = 0; i < 9; i++) {
    Object.assign(car, { x: 2, y: 2, dead: false });
    room.queue = [];
    room.phase = 'effects';
    const cell = room.terrain(2, 3);
    cell.kind = 'R';
    cell.hazard = { kind: 'wreck', face: false };
    room.moveEffect({ type: 'move', id: car.id, x: 2, y: 3 });
    assert.equal(room.cars.filter((c) => c.wreck && !c.dead).length, 1);
    assert.ok(room.cars.length <= 16);
    for (const wreck of room.cars.filter((c) => c.wreck)) room.eliminate(wreck, '測試');
  }
  assert.equal(room.cars.filter((c) => !c.wreck).length, 12);
});

// ---- 運動員 ----
function racing() {
  const players = ['a', 'b', 'c'];
  const game = new SecondWindGame({ playerIds: players, seed: 7 });
  for (let i = 0; !game.state; i++) {
    assert.ok(i < 100);
    const view = game.view('a');
    let id = view.turnId,
      action = { type: 'draft', racerId: view.market[0] };
    if (view.phase === 'choosing') {
      id = players.find((p) => !view.selectedIds.includes(p));
      action = { type: 'select', racerId: view.teams[id][0] };
    } else if (view.phase !== 'drafting') {
      id = players.find((p) => !Object.hasOwn(view.rolls, p));
      action = { type: 'roll' };
    }
    game.act(id, action, view.revision);
  }
  game.state.first = 'a';
  return { game, s: game.state };
}
test('運動員：上一場留下的交棒不會讓下一場先手被跳過', () => {
  const { game, s } = racing();
  Object.assign(s, { nextRacerId: 'old-racer', skipperNext: 'old', playerTurn: ['old-racer'] });
  game.beginRace();
  assert.deepEqual([s.nextRacerId, s.skipperNext, s.playerTurn], [null, null, []]);
});
test('運動員：Season Finale 重設時清掉決賽前的交棒', () => {
  const { game, s } = racing();
  game.beginRace();
  s.twistEffects = ['season-finale'];
  s.finished = s.racers.slice(0, 2).map((r) => r.id);
  s.skipperNext = s.racers[0].id;
  game.endRace('前兩名已抵達');
  assert.equal(s.finale, true);
  assert.equal(s.turnId, 'a');
  // The first finalist would otherwise act twice in a row.
  s.context = { actor: s.racers[0].id };
  game.nextPlayer(0);
  assert.equal(s.turnId, 'b');
});

// ---- 霧港跑團 ----
function adventure(plans) {
  const room = new TrpgRoom('ABCDEF', '霧港', (n) => n - 1);
  const seats = seated(room, 3);
  room.achievementUnitStart = ({ participantSeatIds }) =>
    participantSeatIds.map((id) => ({ user_id: randomUUID(), seat_id: id }));
  attachMatchAchievements(room);
  room.start();
  const send = (id, action, data = {}) =>
    room.act(id, action, { sceneId: room.sceneId, requestId: randomUUID(), ...data });
  for (let scene = 0; scene < 6; scene++) {
    for (const id of seats)
      for (const [stance, note] of plans(scene))
        send(id, 'plan', { approach: 'bold', stance, note });
    send(room.leaderId, 'resolve');
    if (scene < 5) send(room.leaderId, 'next');
  }
  assert.equal(room.phase, 'finished');
  room.matchAchievements.finish();
  return room.matchAchievements.completed.participants.map((p) =>
    p.challenges.includes('trpg-support-three'),
  );
}
const recover = ['recover', ''],
  helping = ['assist', '守住繩索不放'];
test('霧港：先整備再改成協助，以最後結算的協助計入三次協助', () => {
  assert.deepEqual(
    adventure((scene) => (scene % 2 ? [recover] : [recover, helping])),
    [true, true, true],
  );
});
test('霧港：先協助再改成整備，不計入三次協助', () => {
  assert.deepEqual(
    adventure((scene) => (scene % 2 ? [recover] : [helping, recover])),
    [false, false, false],
  );
});
test('霧港：文案沒有簡體字', () => {
  assert.doesNotMatch(
    fs.readFileSync(path.join(__dirname, '../src/games/trpg.js'), 'utf8'),
    /你们|们/,
  );
});

// ---- 德州撲克 ----
function headsUp(stacks) {
  const room = new Room('ABCDEF', '撲克', () => 0);
  const players = ['甲', '乙'].map((name) => room.add(name));
  players.forEach((p, i) => (p.stack = stacks[i]));
  room.start();
  return { room, players };
}
test('撲克：單挑大盲只剩 5，小盲不用再跟，直接攤牌', () => {
  for (const stacks of [
    [500, 5],
    [5, 500],
  ]) {
    const { room, players } = headsUp(stacks);
    const short = players[stacks.indexOf(5)];
    if (room.players[room.button] === short) continue;
    assert.equal(room.phase, 'showdown');
    assert.equal(room.board.length, 5);
    assert.equal(players[0].stack + players[1].stack, 505);
    assert.ok([0, 10].includes(short.stack));
  }
});
test('撲克：大盲仍有足夠籌碼時，小盲照常行動', () => {
  const { room } = headsUp([500, 500]);
  assert.equal(room.phase, 'preflop');
  assert.equal(room.turn, room.button);
});
test('撲克：對手全下超過自己的下注時，仍要決定是否跟注', () => {
  const { room } = headsUp([500, 60]);
  const actor = room.players[room.turn];
  room.act(actor.id, 'allin');
  assert.equal(room.phase, 'preflop');
  assert.notEqual(room.players[room.turn].id, actor.id);
});

// ---- 郎中 ----
function clinic(patient = 'ears') {
  const room = new QuacksRoom('ABCDEF', '郎中', () => 0);
  const seats = seated(room, 2).map((id) => room.player(id));
  room.configure(seats[0].id, { alchemists: true });
  room.start();
  for (const p of seats) p.alchemy.patientId = patient;
  return { room, p: seats[0] };
}
test('郎中：再玩一局選病患時，不帶上一局的爆炸與占卜牌', () => {
  const { room, p } = clinic();
  Object.assign(p, { exploded: true, stopped: true, explosionId: 'old' });
  room.fortune = FORTUNES[0];
  room.fortuneRevealId = 'old';
  room.phase = 'finished';
  room.start();
  assert.equal(room.phase, 'patients');
  assert.deepEqual([p.exploded, p.stopped, p.explosionId], [false, false, null]);
  assert.deepEqual([room.fortune, room.fortuneRevealId], [null, null]);
});
test('郎中：攪拌均勻免費放回第一片白色，不再詢問付特效藥；第二片照常詢問', () => {
  const { room, p } = clinic();
  room.round = 2;
  room.phase = 'brewing';
  room.stage = 'drawing';
  room.fortune = { id: 'stirred' };
  Object.assign(p, { pot: [], pending: [], stopped: false, exploded: false, firstWhite: false });
  p.alchemy.essence = 3;
  const white = room.chip('white', 1);
  room.place(p, white);
  assert.equal(p.pending.length, 0);
  assert.ok(p.bag.includes(white));
  assert.equal(p.alchemy.essence, 3);
  room.place(p, room.chip('white', 1));
  assert.equal(p.pending.length, 1);
});

// ---- 猜歌挑戰 ----
function quiz(count) {
  let now = Date.parse('2026-12-26T10:00:00Z');
  const room = new MusicQuizRoom(
    'ABCDEF',
    '猜歌',
    () => 0,
    () => now,
  );
  const seats = seated(room, count);
  room.start();
  return { room, seats, tick: (ms) => (now += ms) };
}
test('猜歌：買歌獲勝時，不公開當輪還沒播放的歌', () => {
  const { room, seats } = quiz(2);
  const dj = room.dj();
  dj.tokens = 3;
  room.settings.target = dj.timeline.length + 1;
  act(room, dj.id, 'buy');
  assert.equal(room.phase, 'finished');
  const hidden = room.current;
  for (const view of [...seats.map((id) => room.view(id)), room.observerView()]) {
    assert.equal(view.song, null);
    assert.equal(view.playback ?? null, null);
    assert.ok(!JSON.stringify(view.results).includes(hidden.title));
  }
});
test('猜歌：正常揭曉與達標結束仍公開歌曲', () => {
  const { room, seats } = quiz(1);
  act(room, seats[0], 'listen');
  act(room, seats[0], 'guess', { pass: true });
  room.settings.target = 1;
  act(room, seats[0], 'place', { slot: 0 });
  assert.equal(room.phase, 'finished');
  assert.ok(room.view(seats[0]).song);
  assert.ok(room.view(seats[0]).playback);
});
test('猜歌：單人排序逾時直接結算，多人仍開放插歌', () => {
  for (const [count, phase] of [
    [1, 'reveal'],
    [2, 'challenge'],
  ]) {
    const { room, seats, tick } = quiz(count);
    act(room, room.dj().id, 'listen');
    for (const id of seats) act(room, id, 'guess', { pass: true });
    assert.equal(room.phase, 'timeline');
    tick(10 * 60000);
    room.auto();
    assert.equal(room.phase, phase);
  }
});

// ---- 結果保留離席者名字 ----
for (const Type of [BrainwaveRoom, DramaBarRoom])
  test(Type.name + '：打完後離席的人，結果仍有名字', () => {
    const room = new Type('ABCDEF', '測試', () => 0);
    const seats = seated(room, 3);
    room.start();
    for (let i = 0; i < 200 && room.phase !== 'finished'; i++) {
      if (room.phase === 'reveal') act(room, room.host, 'next');
      else {
        room.deadline = Date.now() - 1;
        room.auto();
      }
    }
    assert.equal(room.phase, 'finished');
    room.kick(seats[0], seats[2], true);
    assert.deepEqual(
      room.view(seats[0]).latest.names.find((p) => p.id === seats[2]),
      { id: seats[2], name: '玩家2' },
    );
  });
test('塗鴉神諭：打完後離席的人，結果仍有名字', () => {
  const room = new DrawGuessRoom('ABCDEF', '神諭', () => 0);
  const seats = seated(room, 3);
  room.configure(seats[0], { playMode: 'oracle' });
  room.start();
  assert.deepEqual(
    room.view(seats[0]).oracle.names.map((p) => p.name),
    ['玩家0', '玩家1', '玩家2'],
  );
});

// ---- 克蘇魯 ----
// A campaign on a private database, without AI calls.
function campaign(t, moduleId, count = 2) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'bga-coc-504-'));
  const db = openDatabase(path.join(dir, 'app.sqlite'));
  t.after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  const room = new CocRoom('ABCDEF', '調查', () => 0),
    users = new Map();
  const store = new CocCampaignStore(
    db,
    new CocLibrary(db, {}),
    { cli: null, resolve: () => ({}) },
    { accounts: () => [...users], changed() {}, findRoom: () => room, enabled: true },
  );
  store.schedule = () => {};
  Object.assign(room, {
    cocStart: () => store.start(room),
    cocAct: (id, action, data) => store.act(room, id, action, data),
    cocLeave: (id, leaving) => store.leave(room, id, leaving),
  });
  const act = (seat, action, data = {}) =>
    store.act(room, seat, action, {
      requestId: randomUUID(),
      revision: store.row(room.campaignId).revision,
      ...data,
    });
  const patch = (change) => {
    const state = store.state(room);
    change(state);
    db.prepare('UPDATE coc_campaigns SET state_json=?,status=? WHERE id=?').run(
      JSON.stringify(state),
      state.status,
      room.campaignId,
    );
  };
  const seats = Array.from({ length: count }, (_, i) => {
    const seat = room.add('調查者' + i).id,
      user = randomUUID();
    db.prepare(
      "INSERT INTO users(id,username,display_name,password_hash,role,created_at) VALUES(?,?,?,'x','member','2026-12-25')",
    ).run(user, 'coc_' + i, '調查者' + i);
    users.set(user, seat);
    return seat;
  });
  store.sync(room);
  if (moduleId) act(seats[0], 'module', { moduleId });
  for (const seat of seats) {
    const user = store.user(room, seat);
    const sheet = store.library.create(user, {
      requestId: randomUUID(),
      pregen: true,
      occupation: 'investigator',
    });
    act(seat, 'character', { characterId: sheet.id });
  }
  return { store, room, seats, act, state: () => store.state(room) };
}
test('克蘇魯：等待室離席者的角色不參加冒險，也不領獎', (t) => {
  const { store, room, seats, act: send, state } = campaign(t, null, 3);
  room.kick(seats[0], seats[2], true);
  assert.ok(state().heroes[seats[2]]);
  store.start(room);
  assert.deepEqual(Object.keys(state().heroes).sort(), [seats[0], seats[1]].sort());
  assert.equal(state().status, 'playing');
  assert.throws(() => send(seats[0], 'pulpLuck', { kind: 'none' }));
});
