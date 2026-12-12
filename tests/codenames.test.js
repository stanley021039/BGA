const { randomUUID } = require('node:crypto');
('use strict');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { WORDS, WORD_GROUPS } = require('../src/games/codenames-catalog');
const { CodenamesRoom, TEAM_ROLES } = require('../src/games/codenames');
const codenamesAI = require('../src/ai/codenames');
const { appFixture } = require('./helpers/app-fixture.cjs');
const { createAuth } = require('../src/auth');

function seededRng(seed = 42) {
  let s = seed >>> 0;
  return (n) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s % n;
  };
}

function setupRoom(seed = 7) {
  const room = new CodenamesRoom('CN0001', '機密代號測試房', seededRng(seed));
  const p1 = room.add('紅隊長');
  const p2 = room.add('藍隊長');
  const p3 = room.add('紅隊員');
  const p4 = room.add('藍隊員');
  room.act(p1.id, 'role', { roundId: room.roundId, requestId: randomUUID(), spymaster: true });
  room.act(p2.id, 'role', { roundId: room.roundId, requestId: randomUUID(), spymaster: true });
  room.start();
  return { room, p1, p2, p3, p4 };
}

test('codenames word bank has at least 400 unique, clean Traditional Chinese words', () => {
  assert.ok(WORDS.length >= 400, `Expected >= 400 words, got ${WORDS.length}`);
  assert.equal(new Set(WORDS).size, WORDS.length, 'Word bank must not contain duplicates');
  assert.ok(WORD_GROUPS.length >= 10);
  for (const w of WORDS) {
    assert.ok(w.length >= 2 && w.length <= 8 && !/\s/.test(w), `Invalid word: ${w}`);
  }
});

test('codenames setup deals 25 unique cards with 9/8/7/1 key card and hides secret key from operatives', () => {
  const { room, p1, p2, p3, p4 } = setupRoom(11);
  assert.equal(room.phase, 'clue');
  assert.equal(room.board.length, 25);
  assert.equal(new Set(room.board.map((c) => c.word)).size, 25);

  const counts = { red: 0, blue: 0, bystander: 0, assassin: 0 };
  for (const card of room.board) counts[card.role]++;
  assert.equal(counts[TEAM_ROLES[room.startingTeam]], 9);
  assert.equal(counts[TEAM_ROLES[1 - room.startingTeam]], 8);
  assert.equal(counts.bystander, 7);
  assert.equal(counts.assassin, 1);

  const spyRed = room.view(p1.id);
  const spyBlue = room.view(p2.id);
  const opRed = room.view(p3.id);
  const opBlue = room.view(p4.id);
  assert.equal(spyRed.board.filter((c) => c.role !== null).length, 25);
  assert.equal(spyBlue.board.filter((c) => c.role !== null).length, 25);
  assert.equal(opRed.board.filter((c) => c.role !== null).length, 0);
  assert.equal(opBlue.board.filter((c) => c.role !== null).length, 0);
});

test('codenames enforces official clue rules, +1 bonus guess, pass rule, and bystander turn end', () => {
  const { room } = setupRoom(23);
  const t = room.turnTeam;
  const spy = room.spymasters[t];
  const op = room.teams[t].members.find((id) => id !== spy);
  const ownRole = TEAM_ROLES[t];

  // Illegal clues: empty, whitespace, exact or substring of unrevealed board word
  const sampleWord = room.board[0].word;
  assert.throws(
    () =>
      room.act(spy, 'clue', {
        roundId: room.roundId,
        requestId: randomUUID(),
        word: '',
        count: 2,
        turn: room.turn,
      }),
    /線索/,
  );
  assert.throws(
    () =>
      room.act(spy, 'clue', {
        roundId: room.roundId,
        requestId: randomUUID(),
        word: '星 際',
        count: 2,
        turn: room.turn,
      }),
    /空白/,
  );
  assert.throws(
    () =>
      room.act(spy, 'clue', {
        roundId: room.roundId,
        requestId: randomUUID(),
        word: sampleWord,
        count: 2,
        turn: room.turn,
      }),
    /未翻開/,
  );
  assert.throws(
    () =>
      room.act(spy, 'clue', {
        roundId: room.roundId,
        requestId: randomUUID(),
        word: sampleWord + '王',
        count: 2,
        turn: room.turn,
      }),
    /未翻開/,
  );
  assert.throws(
    () =>
      room.act(op, 'clue', {
        roundId: room.roundId,
        requestId: randomUUID(),
        word: '測試線索',
        count: 2,
        turn: room.turn,
      }),
    /隊長/,
  );

  // Valid clue with count 2 -> grants 2 + 1 = 3 guesses!
  room.act(spy, 'clue', {
    roundId: room.roundId,
    requestId: randomUUID(),
    word: '絕密行動',
    count: 2,
    turn: room.turn,
  });
  assert.equal(room.phase, 'guess');
  assert.equal(room.guessesRemaining, 3);

  // Official rule: cannot pass with 0 guesses made
  assert.throws(
    () => room.act(op, 'pass', { roundId: room.roundId, requestId: randomUUID(), turn: room.turn }),
    /至少須指認一張/,
  );
  // Spymaster cannot guess
  assert.throws(
    () =>
      room.act(spy, 'guess', {
        roundId: room.roundId,
        requestId: randomUUID(),
        index: 0,
        turn: room.turn,
      }),
    /隊長不能/,
  );

  // Operative marks then guesses 3 consecutive own agents -> auto-ends turn after +1 bonus!
  const ownCards = room.board.filter((c) => c.role === ownRole);
  room.act(op, 'mark', {
    roundId: room.roundId,
    requestId: randomUUID(),
    index: ownCards[0].index,
    turn: room.turn,
  });
  assert.equal(room.view(op).board[ownCards[0].index].marks.length, 1);

  room.act(op, 'guess', {
    roundId: room.roundId,
    requestId: randomUUID(),
    index: ownCards[0].index,
    turn: room.turn,
  });
  assert.equal(room.guessesRemaining, 2);
  assert.equal(room.turnTeam, t);

  room.act(op, 'guess', {
    roundId: room.roundId,
    requestId: randomUUID(),
    index: ownCards[1].index,
    turn: room.turn,
  });
  assert.equal(room.guessesRemaining, 1);
  assert.equal(room.turnTeam, t);

  room.act(op, 'guess', {
    roundId: room.roundId,
    requestId: randomUUID(),
    index: ownCards[2].index,
    turn: room.turn,
  });
  // Exhausted 2+1=3 guesses -> turn automatically passes to other team
  assert.equal(room.turnTeam, 1 - t);
  assert.equal(room.phase, 'clue');

  // Next team gives a '0' unlimited clue, guesses 1 own agent, then legally passes!
  const t2 = room.turnTeam;
  const spy2 = room.spymasters[t2];
  const op2 = room.teams[t2].members.find((id) => id !== spy2);
  const t2Own = room.board.find((c) => !c.revealed && c.role === TEAM_ROLES[t2]);
  room.act(spy2, 'clue', {
    roundId: room.roundId,
    requestId: randomUUID(),
    word: '無關詞',
    count: 0,
    turn: room.turn,
  });
  assert.equal(room.guessesRemaining, null);
  room.act(op2, 'guess', {
    roundId: room.roundId,
    requestId: randomUUID(),
    index: t2Own.index,
    turn: room.turn,
  });
  assert.equal(room.turnTeam, t2);
  room.act(op2, 'pass', { roundId: room.roundId, requestId: randomUUID(), turn: room.turn });
  assert.equal(room.turnTeam, 1 - t2);

  // Touching a bystander immediately ends the turn
  const t3 = room.turnTeam;
  const spy3 = room.spymasters[t3];
  const op3 = room.teams[t3].members.find((id) => id !== spy3);
  const bystander = room.board.find((c) => !c.revealed && c.role === 'bystander');
  room.act(spy3, 'clue', {
    roundId: room.roundId,
    requestId: randomUUID(),
    word: '追補',
    count: 'unlimited',
    turn: room.turn,
  });
  assert.equal(room.guessesRemaining, null);
  room.act(op3, 'guess', {
    roundId: room.roundId,
    requestId: randomUUID(),
    index: bystander.index,
    turn: room.turn,
  });
  assert.equal(room.turnTeam, 1 - t3);
  assert.equal(room.phase, 'clue');
});

test('codenames assassin triggers instant loss and reveals full key card', () => {
  const { room, p3 } = setupRoom(37);
  const t = room.turnTeam;
  const spy = room.spymasters[t];
  const op = room.teams[t].members.find((id) => id !== spy);
  const assassin = room.board.find((c) => c.role === 'assassin');

  room.act(spy, 'clue', {
    roundId: room.roundId,
    requestId: randomUUID(),
    word: '危險提示',
    count: 1,
    turn: room.turn,
  });
  room.act(op, 'guess', {
    roundId: room.roundId,
    requestId: randomUUID(),
    index: assassin.index,
    turn: room.turn,
  });

  assert.equal(room.phase, 'finished');
  assert.deepEqual(room.winner.teams, [1 - t]);
  assert.equal(room.winner.reasonCode, 'assassin');
  // Once finished, operatives see the entire 25-card key card
  assert.equal(room.view(p3.id).board.filter((c) => c.role !== null).length, 25);
});

test('codenames helping opponent flip their last agent awards opponent victory', () => {
  const { room } = setupRoom(51);
  const t = room.turnTeam;
  const opp = 1 - t;
  const oppCards = room.board.filter((c) => c.role === TEAM_ROLES[opp]);
  // Reveal all opponent agents except the last one
  for (let i = 0; i < oppCards.length - 1; i++) oppCards[i].revealed = true;
  const lastOpp = oppCards[oppCards.length - 1];

  const spy = room.spymasters[t];
  const op = room.teams[t].members.find((id) => id !== spy);
  room.act(spy, 'clue', {
    roundId: room.roundId,
    requestId: randomUUID(),
    word: '誤導測試',
    count: 1,
    turn: room.turn,
  });
  room.act(op, 'guess', {
    roundId: room.roundId,
    requestId: randomUUID(),
    index: lastOpp.index,
    turn: room.turn,
  });

  assert.equal(room.phase, 'finished');
  assert.deepEqual(room.winner.teams, [opp]);
  assert.equal(room.winner.reasonCode, 'opponent_agents');
});

test('codenames Test AI plays a complete valid game without errors', () => {
  const room = new CodenamesRoom('CNAI01', 'AI 測試', seededRng(99));
  const bots = [
    room.add('機器人1', true),
    room.add('機器人2', true),
    room.add('機器人3', true),
    room.add('機器人4', true),
  ];
  room.start();
  let steps = 0;
  while (room.phase !== 'finished' && steps < 120) {
    let acted = false;
    for (const bot of bots) {
      const move = codenamesAI.plan(room, bot);
      if (move) {
        move.run(room);
        acted = true;
        break;
      }
    }
    assert.ok(acted, 'AI must always find a legal move while match is active');
    steps++;
  }
  assert.equal(room.phase, 'finished', 'AI game should reach a clean winner');
  assert.ok(room.winner && room.winner.teams.length === 1);
});

test('codenames HTTP lifecycle and spectator key-card privacy work end-to-end', async (t) => {
  const { base } = await appFixture(t, {
    config: { codenamesEnabled: true },
    seed: (db) => createAuth(db).bootstrap('cnhost', 'cn-test-password'),
  });
  async function post(route, cookie, data) {
    const res = await fetch(base + '/api/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: JSON.stringify(data),
    });
    return {
      status: res.status,
      body: await res.json(),
      cookie: res.headers.get('set-cookie')?.split(';')[0],
    };
  }
  const host = await post('auth/login', null, { username: 'cnhost', password: 'cn-test-password' });
  const peers = [];
  for (const name of ['cnpeer1', 'cnpeer2', 'cnpeer3', 'cnwatch']) {
    const invite = await post('admin/invites', host.cookie, { days: 1 });
    const reg = await post('auth/register', null, {
      username: name,
      password: 'cn-test-password',
      confirmPassword: 'cn-test-password',
      invite: invite.body.code,
    });
    peers.push(reg);
  }

  const created = await post('create', host.cookie, { type: 'codenames', roomName: '特務局' });
  assert.equal(created.status, 200);
  const code = created.body.code;

  for (let i = 0; i < 3; i++) {
    const joined = await post('join', peers[i].cookie, { code });
    assert.equal(joined.status, 200);
  }
  const started = await post('start', host.cookie, { code });
  assert.equal(started.status, 200);

  // Spectator fetches /api/observe -> MUST NOT leak unrevealed roles!
  const obsRes = await fetch(base + '/api/watch?code=' + code, {
    headers: { Cookie: peers[3].cookie },
  });
  assert.equal(obsRes.status, 200);
  const obs = await obsRes.json();
  assert.equal(obs.type, 'codenames');
  assert.ok(obs.codenamesScene);
  assert.equal(obs.codenamesScene.board.length, 25);
  assert.equal(
    obs.codenamesScene.board.filter((c) => !c.revealed && c.role !== null).length,
    0,
    'Spectator must never see unrevealed key-card roles',
  );
});
