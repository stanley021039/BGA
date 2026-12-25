'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { DrawGuessRoom } = require('../src/games/draw-guess');
const { QuacksRoom } = require('../src/games/quacks');
const { MusicQuizRoom } = require('../src/games/musicquiz');
const { CocRoom } = require('../src/games/coc');
const { CocCampaignStore } = require('../src/coc/campaign-store');
const { CocLibrary } = require('../src/coc/library');
const { getScenario } = require('../src/coc/scenario-registry');
const { fingerprint } = require('../src/coc/util');
const { attachGachaMatch } = require('../src/gacha/match-tracker');
const {
  normalizeUnit,
  effectiveParticipants,
  participantAwards,
} = require('../src/achievements/units');
const { spectatorView } = require('../src/rooms/spectator');
const { advanceTimedPhase } = require('../src/rooms/scheduler');
const { openDatabase } = require('../src/db');

const send = (room, id, action, data = {}) => {
  const run = () =>
    room.act(id, action, {
      roundId: room.roundId || room.oracle?.roundId,
      requestId: randomUUID(),
      ...data,
    });
  return room.gachaMatch ? room.gachaMatch.humanAction(id, action, run) : run();
};

function oracle(count = 3) {
  const users = new Map(),
    units = [];
  const room = new DrawGuessRoom('ABCDEF', '神諭', () => 0);
  const identify = (ids) =>
    ids.map((id) => {
      if (!users.has(id)) users.set(id, randomUUID());
      return { user_id: users.get(id), seat_id: id };
    });
  room.achievementUnitStart = (context) => identify(context.participantSeatIds);
  room.achievementUnitCompleted = (unit) => units.push(unit);
  attachGachaMatch(room, (_room, ids) => identify(ids));
  const seats = Array.from({ length: count }, (_, i) => room.add('玩家' + i).id);
  room.configure(seats[0], { playMode: 'oracle' });
  room.start();
  return { room, seats, units, users };
}
const trace = { trace: [{ index: 0, from: 0, to: 50 }] };
function playRound({ room, seats }, { fail, idle = [] }) {
  for (const id of seats) {
    if (!idle.includes(id)) send(room, id, 'oracle-trace', trace);
    if (!idle.includes(id)) send(room, id, 'oracle-submit');
  }
  if (room.phase === 'oracle-drawing') {
    room.deadline = 0;
    room.auto();
  }
  while (room.phase === 'oracle-guessing') {
    const id = room.oracle.turnId(),
      term = room.oracle.terms.find(
        (t) => !!t.artist === fail && !room.oracle.eliminated.includes(t.id),
      );
    if (idle.includes(id)) {
      // An idle seat is played by the deadline, never by its own command.
      room.oracle.eliminate(room, id, term.id);
    } else send(room, id, 'oracle-eliminate', { termId: term.id });
  }
}

for (const count of [2, 3, 4, 8])
  test('塗鴉神諭觀戰資料在描線階段不含任何詞語（' + count + ' 人）', () => {
    const { room, seats } = oracle(count);
    const secret = room.oracle.terms.map((term) => term.word),
      watched = JSON.stringify(spectatorView(room));
    assert.deepEqual(
      secret.filter((word) => watched.includes(JSON.stringify(word))),
      [],
    );
    assert.deepEqual(room.oracle.view(room, null).words, []);
    // Players still see exactly their own words.
    for (const id of seats) assert.equal(room.view(id).oracle.words.length, count < 4 ? 2 : 1);
  });

test('塗鴉神諭挑戰失敗仍結算參與獎勵，但沒有勝者加成', () => {
  const table = oracle(3);
  playRound(table, { fail: true, idle: [table.seats[2]] });
  assert.equal(table.room.phase, 'finished');
  assert.deepEqual(table.room.winner.ids, []);
  const result = table.room.gachaMatch.finish();
  assert.ok(result);
  const row = (seat) => result.participants.find((p) => p.userId === table.users.get(seat));
  assert.deepEqual(
    table.seats.map((seat) => [row(seat).operated, row(seat).winner]),
    [
      [true, false],
      [true, false],
      [false, false],
    ],
  );
});

test('塗鴉神諭成功時全員有勝者加成，中止則沒有獎勵', () => {
  const won = oracle(2);
  for (let round = 1; round <= 4; round++) {
    playRound(won, { fail: false });
    if (round < 4) send(won.room, won.seats[0], 'oracle-next');
  }
  assert.ok(won.room.gachaMatch.finish().participants.every((p) => p.operated && p.winner));

  const left = oracle(3);
  playRound(left, { fail: false });
  send(left.room, left.seats[0], 'oracle-next');
  left.room.kick(left.seats[0], left.seats[2], true);
  assert.equal(left.room.phase, 'finished');
  assert.equal(left.room.gachaMatch.finish(), null);
});

test('塗鴉神諭每輪計入既有畫猜成就，沒操作者與中止的回合不計', () => {
  const table = oracle(3);
  playRound(table, { fail: false, idle: [table.seats[2]] });
  assert.equal(table.units.length, 1);
  const unit = normalizeUnit(table.units[0]);
  assert.equal(unit.status, 'rules_completed');
  assert.equal(unit.metrics.participantCount, 3);
  const credited = effectiveParticipants(unit);
  assert.deepEqual(credited.map((p) => p.seat_id).sort(), table.seats.slice(0, 2).sort());
  // Participation only: classic artist and guess achievements must not leak in.
  for (const p of credited)
    assert.deepEqual(participantAwards(unit, p), ['draw-first-round', 'all-first-table']);

  send(table.room, table.seats[0], 'oracle-next');
  send(table.room, table.seats[0], 'oracle-trace', trace);
  table.room.kick(table.seats[0], table.seats[2], true);
  assert.equal(table.units.length, 2);
  assert.equal(normalizeUnit(table.units[1]).status, 'interrupted');
  assert.deepEqual(effectiveParticipants(normalizeUnit(table.units[1])), []);
});

test('塗鴉神諭失敗的最後一輪也計入成就', () => {
  const table = oracle(2);
  playRound(table, { fail: true });
  assert.equal(table.room.phase, 'finished');
  assert.equal(effectiveParticipants(normalizeUnit(table.units[0])).length, 2);
});

function quacks() {
  const r = new QuacksRoom('ABCDEF', '試藥', () => 0),
    players = ['A', 'B', 'C'].map((name) => r.add(name));
  r.configure(players[0].id, { bookSet: 1, witches: true, hiddenProgress: true });
  r.start();
  send(r, r.roundStarterId, 'draw-fortune');
  let guard = 0;
  while (r.hasPending()) {
    assert.ok(++guard < 50);
    for (const p of r.players) {
      const q = p.pending[0];
      if (q) send(r, p.id, 'choice', { choiceId: q.id, optionId: q.options.at(-1).id });
    }
  }
  assert.equal(r.stage, 'drawing');
  return { r, players };
}
const bomb = (r) => ({ ...r.chip('white', 7) });
for (const intent of ['stop', 'draw'])
  test('郎中：其他人都選「' + intent + '」後，最後一人用六選自由配爆炸仍會繼續', () => {
    const { r, players } = quacks(),
      [a, b, last] = players;
    r.witches.gold = { ...r.witches.gold, id: 'six' };
    last.coins.gold = true;
    last.bag = [bomb(r), bomb(r)];
    const drawn = [a.draws, b.draws],
      step = r.step;
    for (const p of [a, b]) send(r, p.id, intent, { step });
    send(r, last.id, 'witch', { color: 'gold' });
    for (let i = 0; i < 2 && !last.exploded; i++) {
      const q = last.pending[0];
      send(r, last.id, 'choice', { choiceId: q.id, optionId: q.options[0].id });
    }
    assert.equal(last.exploded, true);
    if (intent === 'stop') {
      assert.equal(r.phase, 'settlement');
      assert.equal(r.stage, 'witches');
    } else {
      assert.equal(r.step, step + 1);
      assert.deepEqual([a.draws, b.draws], [drawn[0] + 1, drawn[1] + 1]);
      assert.deepEqual(r.intents, {});
    }
  });

test('郎中：必投的暫存藥材爆炸後，其他人的選擇立即結算', () => {
  const { r, players } = quacks(),
    [a, b, last] = players;
  const chip = { ...bomb(r), must: true };
  last.reserve = [chip];
  last.pot = [{ ...bomb(r), position: 7, fromPosition: 0 }];
  for (const p of [a, b]) send(r, p.id, 'stop', { step: r.step });
  assert.equal(r.phase, 'brewing');
  send(r, last.id, 'reserve', { chipId: chip.id });
  assert.equal(last.exploded, true);
  assert.equal(r.phase, 'settlement');
});

test('郎中：還有人沒決定時，爆炸不會提早結算其他人的選擇', () => {
  const { r, players } = quacks(),
    [a, b, c] = players;
  c.reserve = [{ ...bomb(r), must: true }];
  c.pot = [{ ...bomb(r), position: 7, fromPosition: 0 }];
  send(r, a.id, 'stop', { step: r.step });
  send(r, c.id, 'reserve', { chipId: c.reserve[0].id });
  assert.equal(r.phase, 'brewing');
  assert.equal(a.stopped, false);
  send(r, b.id, 'stop', { step: r.step });
  assert.equal(r.phase, 'settlement');
});

function music(count = 3) {
  let now = 1_000_000;
  const r = new MusicQuizRoom(
    'ABCDEF',
    '猜歌',
    (n) => (n === count ? 1 : 0),
    () => now,
  );
  const players = Array.from({ length: count }, (_, i) => r.add('p' + i));
  r.start();
  assert.equal(r.dj(), players[1]);
  return {
    r,
    players,
    pass(ms, online) {
      now += ms;
      for (const p of online) p.lastSeen = now;
    },
  };
}
test('猜歌：DJ 在準備階段離線 45 秒後自動開始，在線時不催促', () => {
  const { r, players, pass } = music(),
    [host, dj, other] = players;
  pass(600_000, players);
  assert.equal(r.auto(), false, 'an online DJ may take their time');
  // A background tab reports in every 30 seconds.
  pass(30_000, [host, other]);
  assert.equal(r.auto(), false);
  pass(15_000, [host, other]);
  assert.equal(r.auto(), true);
  assert.equal(r.phase, 'intro');
  assert.equal(dj.kicked, false);
  assert.ok(r.deadline > 0);
});
test('猜歌：早已離線的下一位 DJ 仍先給買歌與回來的時間', () => {
  const { r, players, pass } = music();
  pass(300_000, [players[0], players[2]]);
  r.nextRound();
  assert.equal(r.auto(), false);
  pass(45_000, [players[0], players[2]]);
  assert.equal(r.auto(), true);
});
test('猜歌：排程會處理離線 DJ，且不影響其他階段', () => {
  const transitions = { transact: (_room, _meta, run) => run() };
  const room = new MusicQuizRoom('ABCDEF', '猜歌', (n) => (n === 3 ? 1 : 0));
  const players = [0, 1, 2].map((i) => room.add('p' + i));
  assert.equal(advanceTimedPhase(room, transitions), false);
  room.start();
  assert.equal(advanceTimedPhase(room, transitions), false);
  players[1].lastSeen = room.pickedAt = Date.now() - 60_000;
  assert.equal(advanceTimedPhase(room, transitions), true);
  assert.equal(room.phase, 'intro');
  assert.equal(advanceTimedPhase(room, transitions), false);
});
test('猜歌：房主可以代 DJ 開始，其他玩家不行', () => {
  const { r, players } = music();
  assert.throws(() => send(r, players[2].id, 'listen'), { code: 'DJ_ONLY' });
  send(r, players[0].id, 'listen');
  assert.equal(r.phase, 'intro');
  assert.equal(r.dj(), players[1], 'the DJ keeps the round');
});

// A campaign on a private database, without AI calls.
function campaign(t, moduleId, count = 2) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'bga-coc-500-'));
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
  store.start(room);
  patch((state) => (state.pending = null));
  return { store, room, seats, act, patch, state: () => store.state(room) };
}
const soup = 'poisoned-soup-pulp-1';
// 期限已過：第一位已完成所有檢定，其餘仍待理智檢定。
function expired(t, count) {
  const table = campaign(t, soup, count);
  table.patch((state) => {
    state.minutes = 60;
    state.presentSeats = table.seats;
    getScenario(state).advance(table.store, state);
    state.flags.timeoutDone = [table.seats[0]];
    state.sanityQueue = state.sanityQueue.filter((c) => c.actor !== table.seats[0]);
  });
  assert.equal(table.state().sanityQueue.length, count - 1);
  return table;
}
for (const leaving of [false, true])
  test(
    '克蘇魯毒湯：期限後沒做完檢定的人' + (leaving ? '離席' : '被踢') + '，其他人可以結束',
    (t) => {
      const { room, seats, state } = expired(t, 2);
      room.kick(seats[0], seats[1], leaving);
      assert.equal(state().status, 'finished');
      assert.equal(state().result.ending, 'soup-timeout');
      // Leaving does not dodge the ending's own loss.
      const absent = state().result.rewards.find((r) => r.seat === seats[1]);
      assert.ok(absent.sanity < 0);
    },
  );
test('克蘇魯毒湯：仍有在場者沒完成時不會提早結束', (t) => {
  const { room, seats, state } = expired(t, 3);
  room.kick(seats[0], seats[1]);
  assert.equal(state().result, null);
  assert.equal(state().status, 'paused');
  assert.deepEqual(
    state().sanityQueue.map((c) => c.actor),
    [seats[2]],
  );
});
test('克蘇魯毒湯：最後一位離開時保留存檔，修正前已卡住的存檔恢復後會結束', (t) => {
  const alone = expired(t, 1);
  alone.room.kick(alone.room.host, alone.seats[0], true);
  assert.equal(alone.state().result, null);

  const stuck = expired(t, 2);
  // Simulates a kick handled before this fix: gone from the room, still awaited.
  stuck.room.player(stuck.seats[1]).kicked = true;
  stuck.patch((state) => {
    state.status = 'paused';
    state.sanityQueue = [];
  });
  stuck.act(stuck.seats[0], 'resume');
  assert.equal(stuck.state().status, 'finished');
});

function fight(t, count = 3) {
  const table = campaign(t, soup, count);
  table.patch((state) => {
    table.store.combat.start(table.room, state, { kind: 'soup-slime', actor: table.seats[0] });
    state.sanityQueue = [];
    table.store.combat.pump(table.room, state);
  });
  return table;
}
function prepareAll(table) {
  while (table.state().combat.waiting?.kind === 'prepare')
    table.act(table.state().combat.waiting.actor, 'combat', {
      command: 'prepare',
      weapon: 'unarmed',
    });
}
const pendingKinds = {
  準備: () => {},
  輪到自己: (table) => {
    prepareAll(table);
    table.patch((state) => {
      state.combat.index = state.combat.order.findIndex((t) => t.id === table.seats[1]);
      state.combat.waiting = { kind: 'turn', actor: table.seats[1] };
    });
  },
  防禦: (table) => {
    prepareAll(table);
    table.patch((state) => {
      const b = state.combat;
      b.index = b.order.findIndex((t) => !t.pc);
      b.attacks = [0];
      b.attackIndex = 0;
      b.waiting = { kind: 'defend', actor: table.seats[1], monster: b.monsters[0].id, limb: 0 };
    });
  },
  傷勢: (table) => {
    prepareAll(table);
    table.patch((state) => {
      state.combat.waiting = null;
      state.combat.injury = { id: randomUUID(), actor: table.seats[1], reason: '測試' };
    });
  },
};
for (const [name, arrange] of Object.entries(pendingKinds))
  test('克蘇魯：戰鬥中踢掉待決定（' + name + '）的人，冒險可以恢復', (t) => {
    const table = fight(t);
    if (name === '準備')
      table.patch((state) => {
        state.combat.waiting = { kind: 'prepare', actor: table.seats[1] };
      });
    arrange(table);
    table.room.kick(table.seats[0], table.seats[1]);
    assert.equal(table.state().status, 'paused');
    table.act(table.seats[0], 'resume');
    const { status, combat } = table.state();
    assert.equal(status, 'playing');
    assert.ok(combat.waiting);
    assert.notEqual(combat.waiting.actor, table.seats[1]);
    assert.ok(!combat.order.some((turn) => turn.id === table.seats[1]));
    prepareAll(table);
    assert.ok(table.seats.includes(table.state().combat.waiting.actor));
  });
test('克蘇魯：自行離席者的戰鬥決定仍保留，等本人回來', (t) => {
  const table = fight(t);
  const actor = table.state().combat.waiting.actor;
  table.room.kick(table.seats[0], actor, true);
  assert.ok(table.state().deferredCombat[actor]);
  assert.throws(() => table.act(table.room.host, 'resume'), { code: 'COC_OFFLINE' });
});
test('克蘇魯：修正前因踢人卡住的戰鬥存檔可以恢復', (t) => {
  const table = fight(t),
    kicked = table.seats[1];
  prepareAll(table);
  table.room.kick(table.seats[0], kicked);
  table.patch((state) => {
    const b = state.combat;
    b.order.unshift({ id: kicked, pc: true, dex: 200, skill: 1 });
    b.index++;
    state.deferredCombat = {
      [kicked]: { battleId: b.id, waiting: { kind: 'turn', actor: kicked }, injuries: [] },
    };
  });
  table.act(table.seats[0], 'resume');
  assert.equal(table.state().status, 'playing');
  assert.ok(!table.state().combat.order.some((turn) => turn.id === kicked));
});
