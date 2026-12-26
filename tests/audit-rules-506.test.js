'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { MinimalRoom } = require('../src/games/minimal');
const { BrainwaveRoom, DramaBarRoom } = require('../src/games/voice-party');
const { DrawGuessRoom } = require('../src/games/draw-guess');
const { TelephoneRoom } = require('../src/games/telephone');
const { completeTelephoneTopics } = require('./helpers/telephone.cjs');
const { CocRoom } = require('../src/games/coc');
const { CocCampaignStore } = require('../src/coc/campaign-store');
const { CocLibrary } = require('../src/coc/library');
const { MarketStore, validateMarketDatabase } = require('../src/market/store');
const {
  MarketAutomationStore,
  validateMarketAutomationDatabase,
} = require('../src/market/automation-store');
const { attachMatchAchievements } = require('../src/achievements/match-tracker');
const { attachGachaMatch } = require('../src/gacha/match-tracker');
const { openDatabase } = require('../src/db');

const act = (room, id, action, data = {}) =>
  room.act(id, action, { roundId: room.roundId, requestId: randomUUID(), ...data });
const seated = (room, count) => Array.from({ length: count }, (_, i) => room.add('玩家' + i).id);
const wrongTerm = (oracle) =>
  oracle.terms.find((term) => !term.artist && !oracle.eliminated.includes(term.id)).id;
const tooEarly = (error) => error.code === 'HOST_ONLY' && /30 秒/.test(error.message);

// ---- 揭曉滿 30 秒，任何在座玩家都能繼續 ----
const continues = {
  極簡畫家: {
    room: (clock) => new MinimalRoom('ABCDEF', '極簡', () => 0, clock),
    seats: 3,
    reveal: (room) => room.closeRound(),
    next: (room, id) => act(room, id, 'next'),
    at: (room, id) => room.view(id).nextAt,
  },
  電波畫家: {
    room: (clock) => new BrainwaveRoom('ABCDEF', '電波', () => 0, clock),
    seats: 4,
    reveal: (room) => room.record({ question: room.question }),
    next: (room, id) => act(room, id, 'next'),
    at: (room, id) => room.view(id).nextAt,
  },
  戲精酒吧: {
    room: (clock) => new DramaBarRoom('ABCDEF', '戲精', () => 0, clock),
    seats: 4,
    reveal: (room) => room.record({ question: room.question }),
    next: (room, id) => act(room, id, 'next'),
    at: (room, id) => room.view(id).nextAt,
  },
};
for (const [name, game] of Object.entries(continues))
  test(name + '：揭曉滿 30 秒後任何人都能開始下一輪，下一次揭曉重新計時', () => {
    let now = 1000;
    const room = game.room(() => now),
      seats = seated(room, game.seats);
    room.start();
    assert.equal(game.at(room, seats[1]) ?? null, null);
    for (const round of [1, 2]) {
      now += 5000;
      game.reveal(room);
      assert.equal(room.phase, 'reveal');
      assert.equal(game.at(room, seats[1]), now + 30000);
      now += 29999;
      assert.throws(() => game.next(room, seats[1]), tooEarly);
      assert.equal(room.round, round);
      now += 1;
      assert.throws(() => game.next(room, 'nobody'));
      game.next(room, seats[1]);
      assert.equal(room.round, round + 1);
      assert.notEqual(room.phase, 'reveal');
    }
    game.reveal(room);
    game.next(room, room.host);
    assert.equal(room.round, 4 > room.roundLimit ? room.round : 4);
  });
test('塗鴉神諭：揭曉滿 30 秒後任何人都能開始下一輪', () => {
  let now = 1000;
  const room = new DrawGuessRoom(
      'ABCDEF',
      '神諭',
      () => 0,
      () => now,
    ),
    seats = seated(room, 3);
  room.configure(seats[0], { playMode: 'oracle' });
  room.start();
  room.phase = 'oracle-guessing';
  const oracle = room.oracle,
    next = (id) =>
      room.act(id, 'oracle-next', { roundId: oracle.roundId, requestId: randomUUID() });
  while (room.phase === 'oracle-guessing')
    oracle.eliminate(room, oracle.turnId(), wrongTerm(oracle));
  assert.equal(room.phase, 'oracle-reveal');
  assert.equal(room.view(seats[1]).oracle.nextAt, now + 30000);
  now += 29999;
  assert.throws(() => next(seats[1]), tooEarly);
  now += 1;
  next(seats[1]);
  assert.notEqual(room.phase, 'oracle-reveal');
});
test('傳情畫意：每一頁各自滿 30 秒後，任何人都能播放下一頁', () => {
  let now = 1000;
  const room = new TelephoneRoom(
      'ABCDEF',
      '傳情',
      () => 0,
      () => now,
    ),
    seats = seated(room, 3);
  room.start();
  completeTelephoneTopics(room);
  while (room.phase === 'passing') {
    now = room.deadline;
    room.auto();
  }
  const reveal = (id) =>
    room.act(id, 'reveal', {
      stepId: room.stepId,
      requestId: randomUUID(),
      expectedIndex: room.revealIndex,
    });
  for (const index of [0, 1]) {
    assert.equal(room.view(seats[1]).nextAt, now + 30000);
    now += 29999;
    assert.throws(() => reveal(seats[1]), tooEarly);
    now += 1;
    reveal(seats[1]);
    assert.equal(room.revealIndex, index);
  }
  assert.throws(() => reveal(seats[2]), tooEarly);
  reveal(seats[0]);
  assert.equal(room.revealIndex, 2);
});

// ---- 極簡畫家：全員 0 分 ----
test('極簡畫家：全員 0 分沒有勝者，完成獎勵與對局紀錄照常', () => {
  for (const scored of [false, true]) {
    const room = new MinimalRoom('ABCDEF', '極簡', () => 0),
      seats = seated(room, 3),
      freeze = (_room, ids) => ids.map((id) => ({ user_id: id, seat_id: id }));
    attachGachaMatch(room, freeze);
    room.achievementUnitStart = ({ participantSeatIds }) => freeze(room, participantSeatIds);
    attachMatchAchievements(room);
    room.start();
    for (const id of seats) room.gachaMatch.humanAction(id, 'draft', () => {});
    while (room.round < room.roundLimit) {
      room.closeRound();
      room.nextRound();
    }
    if (scored) room.players[1].score = 2;
    room.closeRound();
    assert.equal(room.phase, 'finished');
    assert.deepEqual(room.view(seats[0]).winner, {
      score: scored ? 2 : 0,
      names: scored ? ['玩家1'] : [],
    });
    const reward = room.gachaMatch.finish();
    assert.ok(reward, '打完的對局要有完成獎勵');
    assert.deepEqual(
      reward.participants.map((p) => p.winner),
      [false, scored, false],
    );
    room.matchAchievements.finish();
    assert.ok(room.matchAchievements.completed, '對局成就仍要成立');
  }
});
test('極簡畫家：中途有人離席仍不發完成獎勵', () => {
  const room = new MinimalRoom('ABCDEF', '極簡', () => 0),
    seats = seated(room, 4);
  attachGachaMatch(room, (_room, ids) => ids.map((id) => ({ user_id: id, seat_id: id })));
  room.start();
  room.kick(seats[0], seats[3], true);
  assert.equal(room.gachaMatch.finish(), null);
});

// ---- 股市冥燈 ----
const day = '2026-10-07',
  opened = Date.parse('2026-10-06T07:00:00Z'),
  closed = Date.parse('2026-10-07T06:00:00Z'),
  source = 'https://openapi.twse.com.tw/v1/exchangeReport/MI_INDEX';
function market(t) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'bga-market-506-')),
    db = openDatabase(path.join(dir, 'app.sqlite'));
  t.after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  let now = opened;
  const clock = () => now,
    [admin, member] = ['admin', 'member'].map((role) => {
      const user = { id: randomUUID(), role };
      db.prepare(
        "INSERT INTO users(id,username,display_name,password_hash,role,created_at) VALUES(?,?,?,'x',?,'2026-10-01')",
      ).run(user.id, 'market_' + role, role, role);
      return user;
    }),
    rounds = new MarketStore(db, clock),
    store = new MarketAutomationStore(db, rounds, { clock, enabled: true });
  store.saveCalendar({
    year: 2026,
    coverageStart: '2026-01-01',
    coverageEnd: '2026-12-31',
    closedDates: [],
    openDates: [],
    sourceUrl: 'https://openapi.twse.com.tw/v1/holidaySchedule/holidaySchedule',
    sourceHash: 'a'.repeat(64),
    fetchedAt: new Date(opened).toISOString(),
  });
  store.plan();
  const round = () => db.prepare('SELECT * FROM market_rounds WHERE target_date=?').get(day);
  return {
    db,
    admin,
    member,
    store,
    rounds,
    round,
    setTime: (value) => (now = value),
    calendar: (isOpen) =>
      store.override(admin, {
        requestId: randomUUID(),
        targetDate: day,
        isOpen,
        reason: '依公告修正',
        sourceUrl: 'https://www.twse.com.tw/zh/',
        confirmed: true,
      }),
    vote: () =>
      rounds.vote(member, {
        requestId: randomUUID(),
        roundId: round().id,
        forecastTick: 20,
        expectedRevision: 0,
      }),
    close: (percent) => {
      const changeCents = Math.round(percent * 10000),
        fetchedAt = new Date(now).toISOString();
      return store.recordClose({
        targetDate: day,
        closeCents: 1000000 + changeCents,
        changeCents,
        returnPct: percent.toFixed(2),
        sourceUrl: source,
        fetchedAt,
        evidence: [
          { url: source, sha256: 'b'.repeat(64), fetchedAt },
          {
            url: 'https://openapi.twse.com.tw/v1/exchangeReport/FMTQIK',
            sha256: 'c'.repeat(64),
            fetchedAt,
          },
        ],
      });
    },
    reviews: () => store.view(true).automation.reviews,
    acknowledge: (item, user = admin, requestId = randomUUID()) =>
      store.acknowledge(user, {
        requestId,
        targetDate: item.targetDate,
        revision: item.revision,
        officialReturnPct: item.officialReturnPct,
        confirmed: true,
      }),
    valid() {
      validateMarketDatabase(db);
      validateMarketAutomationDatabase(db);
    },
  };
}
test('股市：誤標休市的日期在截止前改回開市會重新開放，原有預測保留', (t) => {
  const f = market(t);
  f.vote();
  f.calendar(false);
  assert.ok(f.round().void_at);
  f.calendar(true);
  assert.equal(f.round().void_at, null);
  assert.equal(f.round().void_reason, null);
  f.store.plan();
  assert.equal(f.round().void_at, null);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM market_forecasts').get().n, 1);
  f.valid();
  f.setTime(closed);
  f.close(2);
  assert.equal(f.round().result_revision, 1);
  assert.ok(f.rounds.stats(f.member.id).score > 0);
});
test('股市：超過預測截止時間不能重新開放', (t) => {
  const f = market(t);
  f.calendar(false);
  f.setTime(Date.parse(f.round().cutoff_at));
  assert.throws(
    () => f.calendar(true),
    (error) => error.code === 'ROUND_ALREADY_VOID' && /截止/.test(error.message),
  );
  assert.ok(f.round().void_at);
});
test('股市：官方更正確認處理後不再列出，同一份資料也不會再標回', (t) => {
  const f = market(t);
  f.vote();
  f.setTime(closed);
  f.close(2);
  const score = f.rounds.stats(f.member.id).score;
  f.close(-2);
  const [item] = f.reviews();
  assert.deepEqual(item, {
    targetDate: day,
    revision: 1,
    returnPct: 2,
    officialReturnPct: -2,
    closed: false,
  });
  assert.equal(f.store.view().automation.reviews, undefined);
  assert.throws(
    () => f.acknowledge(item, f.member),
    (error) => error.status === 403,
  );
  assert.throws(
    () => f.acknowledge({ ...item, officialReturnPct: -1 }),
    (error) => error.code === 'STALE_REVIEW',
  );
  const id = randomUUID();
  f.setTime(closed + 1000);
  f.acknowledge(item, f.admin, id);
  f.acknowledge(item, f.admin, id);
  assert.deepEqual(f.reviews(), []);
  assert.equal(f.rounds.stats(f.member.id).score, score);
  assert.equal(f.round().result_revision, 1);
  f.close(-2);
  assert.deepEqual(f.reviews(), []);
  assert.equal(f.store.view().marketHistory.rows.find((r) => r.targetDate === day).returnPct, -2);
  f.valid();
  assert.throws(
    () => f.acknowledge(item),
    (error) => error.code === 'NOTHING_TO_REVIEW',
  );
  f.setTime(closed + 2000);
  f.calendar(true);
  f.close(-2);
  assert.deepEqual(f.reviews(), []);
  assert.equal(
    f.store.view().marketHistory.rows.find((row) => row.targetDate === day).returnPct,
    -2,
  );
  f.close(-3);
  assert.equal(f.reviews()[0].officialReturnPct, -3);
  f.valid();
});
test('股市：結算後才改列休市，確認處理後不再列出；再改日曆會重新列出', (t) => {
  const f = market(t);
  f.setTime(closed);
  f.close(2);
  f.calendar(false);
  assert.equal(f.reviews()[0].closed, true);
  f.setTime(closed + 1000);
  f.acknowledge(f.reviews()[0]);
  assert.deepEqual(f.reviews(), []);
  assert.deepEqual(f.store.view().automation.reviewDates, []);
  f.valid();
  f.setTime(closed + 2000);
  f.calendar(false);
  assert.equal(f.reviews().length, 1);
});

// ---- 克蘇魯 ----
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
  return { store, room, seats, act, patch, state: () => store.state(room) };
}
function investigating(t, status, roll) {
  const f = campaign(t, null, 3);
  f.store.start(f.room);
  f.patch((state) => {
    state.pending = null;
    state.check = {
      id: randomUUID(),
      actor: f.seats[1],
      action: {
        id: 'search',
        label: '搜尋書房',
        minutes: 30,
        effect: 'findBook',
        check: { skill: 'spot', difficulty: 'regular' },
      },
      status,
      pushed: false,
      ...(roll ? { roll } : {}),
    };
  });
  return f;
}
const success = { roll: 10, target: 50, level: 3, bonus: 0 },
  failure = { roll: 90, target: 50, level: 0, bonus: 0 };
test('克蘇魯：擲完骰才離席，檢定照骰值結算；被移出也一樣', (t) => {
  for (const leaving of [true, false])
    for (const roll of [success, failure]) {
      const { room, seats, state } = investigating(t, 'rolled', roll),
        before = state().minutes;
      room.kick(leaving ? seats[1] : seats[0], seats[1], leaving);
      const after = state();
      assert.equal(after.check, null);
      assert.equal(after.minutes, before + 30);
      assert.equal(!!after.flags.findBook, roll === success);
      assert.equal(after.status, 'paused');
      assert.ok(after.pending, '結果要有後續敘事');
      assert.equal(room.player(seats[1]), undefined);
      assert.ok(!after.presentSeats.includes(seats[1]));
      assert.ok(!after.journal.some((e) => /未完成檢定已取消/.test(e.text)));
    }
});
test('克蘇魯：還沒擲骰就離席，檢定仍然取消', (t) => {
  const { room, seats, state } = investigating(t, 'awaitingRoll'),
    before = state().minutes;
  room.kick(seats[0], seats[1], true);
  assert.equal(state().check, null);
  assert.equal(state().minutes, before);
  assert.ok(!state().flags.findBook);
  assert.ok(state().journal.some((e) => /未完成檢定已取消/.test(e.text)));
});
test('克蘇魯：對抗平手需要重擲時，離席後仍取消', (t) => {
  const f = investigating(t, 'rolled', success);
  f.patch((state) => {
    state.check.action.opposition = { roll: 12, target: 50, level: 3, bonus: 0 };
  });
  f.room.kick(f.seats[0], f.seats[1], true);
  assert.equal(f.state().check, null);
  assert.ok(!f.state().flags.findBook);
});
