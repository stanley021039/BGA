'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { appFixture } = require('./helpers/app-fixture.cjs');
const { createAuth } = require('../src/auth');
const { createLobby } = require('../src/rooms/lobby');

test('defensive artwork targets its caster even in an otherwise empty lobby', () => {
  let time = 1000;
  const lobby = createLobby(
      () => time,
      undefined,
      () => 0.9,
    ),
    user = { id: 'shield-user', display_name: 'Caster' };
  lobby.view(user);
  for (const effect of ['shield', 'sphere', 'crystal_reflection']) {
    const event = lobby.attack(user, {
      requestId: 'self-' + effect.replaceAll('_', '-') + '-test',
      aspectRatio: 1.5,
      effect,
      slot: 'q',
    }).attacks[0];
    assert.equal(event.toId, user.id);
    assert.equal(event.fromX, event.toX);
    assert.equal(event.fromY, event.toY);
    time += 2000;
  }
});

test('both crescent variants are separate selectable persistent artwork IDs', () => {
  const effects = require('../public/shared/attack-effects.json');
  assert.equal(
    effects.filter((effect) => !('paletteHue' in effect) && !effect.rewardOf).length,
    63,
  );
  const madara = effects.find((effect) => effect.id === 'susanoo_blue');
  assert.equal(madara.behaviorOf, 'susanoo');
  assert.equal(madara.rewardOf, undefined);
  assert.equal(new Set(effects.map((e) => e.id)).size, effects.length);
  assert.ok(!effects.some((e) => e.id === 'flame_kick'));
  const original = effects.find((e) => e.id === 'blade_aura');
  assert.equal(original.label, '半月劍氣');
  assert.equal(original.color, '#00d0ff');
  assert.equal(
    effects.find((e) => e.id === 'blade_aura_crimson').label,
    '半月劍氣（緋夜月痕異色）',
  );
});

test('Q and E have independent cooldowns, stable event artwork and deduplicated retries', () => {
  let time = 1000;
  const lobby = createLobby(() => time),
    a = { id: 'a', display_name: 'A' },
    b = { id: 'b', display_name: 'B' };
  lobby.view(a);
  lobby.view(b);
  lobby.move(a, { x: 50, y: 50 });
  lobby.move(b, { x: 55, y: 50 });
  time += 6000;
  lobby.view(a);
  lobby.view(b);
  const q = { slot: 'q', effect: 'blade_aura', aspectRatio: 1.5, requestId: 'request-qe-q' },
    e = { slot: 'e', effect: 'frost_spikes', aspectRatio: 1.5, requestId: 'request-qe-e' };
  const first = lobby.attack(a, q).attacks[0];
  assert.equal(first.slot, 'q');
  assert.equal(first.effect, 'blade_aura');
  assert.equal(first.toId, 'b');
  const both = lobby.attack(a, e).attacks;
  assert.equal(both.length, 2);
  assert.equal(both[1].effect, 'frost_spikes');
  assert.equal(lobby.attack(a, q).attacks.length, 2);
  assert.throws(
    () => lobby.attack(a, { ...q, effect: 'beam' }),
    (x) => x.code === 'REQUEST_CONFLICT',
  );
  for (const slot of ['q', 'e'])
    assert.throws(
      () => lobby.attack(a, { ...q, slot, requestId: 'request-cooldown-' + slot }),
      (x) => x.code === 'ATTACK_COOLDOWN',
    );
  for (const input of [
    { ...q, slot: 'f' },
    { ...q, effect: 'unknown' },
  ])
    assert.throws(
      () => lobby.attack(a, input),
      (x) => x.code === 'INVALID_ATTACK',
    );
  time += 2000;
  assert.equal(
    lobby.attack(a, { ...q, requestId: 'request-after-cooldown' }).attacks[0].effect,
    'blade_aura',
  );
});

test('account attack choices persist, preserve appearance changes, and determine HTTP event artwork', async (t) => {
  const { base, config } = await appFixture(t, {
    seed: (db) => createAuth(db).bootstrap('qe_owner', 'test-password-123'),
  });
  async function request(path, { method = 'GET', body, cookie } = {}) {
    const r = await fetch(base + path, {
      method,
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
    });
    return {
      status: r.status,
      body: await r.json(),
      cookie: r.headers.get('set-cookie')?.split(';')[0],
    };
  }
  assert.equal((await request('/api/profile/attacks')).status, 401);
  const owner = await request('/api/auth/login', {
    method: 'POST',
    body: { username: 'qe_owner', password: 'test-password-123' },
  });
  const get = (path) => request(path, { cookie: owner.cookie }),
    post = (path, body) => request(path, { method: 'POST', body, cookie: owner.cookie });
  assert.deepEqual((await get('/api/profile/attacks')).body, {
    q: 'barrage',
    w: '',
    e: 'beam',
    r: '',
  });
  assert.equal((await post('/api/profile/attacks', { q: 'shield', e: 'beam' })).status, 403);
  const initial = await get('/api/achievements');
  assert.deepEqual(initial.body.bonusRewards.attacks, ['barrage', 'beam']);
  const redeemed = await post('/api/achievements/redeem', { code: '我愛作者我愛作者' });
  assert.equal(redeemed.status, 200);
  const gifted = redeemed.body.redemption.rewards.find((row) => row.key === 'attacks').items[0].id;
  assert.ok(redeemed.body.bonusRewards.attacks.includes(gifted));
  const locked = require('../public/shared/attack-effects.json').find(
    (effect) =>
      (effect.area || effect.ultimate) && !redeemed.body.bonusRewards.attacks.includes(effect.id),
  ).id;
  assert.equal(
    (await post('/api/profile/attacks', { q: 'barrage', e: 'beam', r: locked })).status,
    403,
  );
  const database = require('../src/db').openDatabase(config.dbFile);
  try {
    const userId = database.prepare("SELECT id FROM users WHERE username='qe_owner'").get().id;
    for (const id of ['bijuu_beam', 'blade_aura_crimson', 'blade_aura', 'chain_lightning'])
      database
        .prepare("INSERT OR IGNORE INTO gacha_ownership VALUES(?,?,?,'draw',?)")
        .run(userId, 'attacks', id, new Date().toISOString());
    const { setAttackSettings } = require('../src/profiles/settings');
    for (const body of [
      { q: 'unknown', e: 'beam' },
      { q: 'beam' },
      { q: 'beam', e: 'chains', other: true },
      [],
    ])
      assert.throws(() => setAttackSettings(database, userId, body), {
        code: 'INVALID_ATTACK_LOADOUT',
      });
  } finally {
    database.close();
  }
  assert.equal(
    (await post('/api/profile/attacks', { q: 'barrage', e: 'beam', r: 'bijuu_beam' })).status,
    200,
  );
  assert.deepEqual(
    redeemed.body.achievements.map((a) => a.unlockedAt),
    initial.body.achievements.map((a) => a.unlockedAt),
  );

  assert.equal(
    (await post('/api/profile/attacks', { q: 'blade_aura_crimson', e: 'blade_aura' })).body.code,
    'DUPLICATE_ATTACK_LOADOUT',
  );
  assert.equal(
    (await post('/api/profile/attacks', { q: 'barrage', w: 'shield', e: 'beam' })).status,
    403,
  );
  assert.equal(
    (await post('/api/profile/attacks', { q: 'blade_aura', w: 'beam', e: 'chain_lightning' }))
      .status,
    200,
  );
  assert.equal(
    (await post('/api/profile/attacks', { q: 'blade_aura', e: 'chain_lightning' })).status,
    200,
  );
  const before = await get('/api/profile/settings');
  assert.equal((await post('/api/profile/settings', before.body)).status, 200);
  assert.deepEqual((await get('/api/profile/attacks')).body, {
    q: 'blade_aura',
    w: 'beam',
    e: 'chain_lightning',
    r: 'bijuu_beam',
  });
  const invite = await post('/api/admin/invites', {}),
    peer = await request('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'qe_peer',
        password: 'test-password-123',
        confirmPassword: 'test-password-123',
        invite: invite.body.code,
      },
    });
  assert.equal(peer.status, 200);
  assert.deepEqual((await request('/api/profile/attacks', { cookie: peer.cookie })).body, {
    q: 'barrage',
    w: '',
    e: 'beam',
    r: '',
  });
  await get('/api/lobby');
  await request('/api/lobby', { cookie: peer.cookie });
  await post('/api/lobby/move', { x: 50, y: 50 });
  await request('/api/lobby/move', { method: 'POST', cookie: peer.cookie, body: { x: 52, y: 50 } });
  await new Promise((resolve) => setTimeout(resolve, 5500));
  const q = await post('/api/lobby/attack', {
    slot: 'q',
    requestId: 'request-http-q',
    aspectRatio: 1,
  });
  assert.equal(q.status, 200);
  assert.equal(q.body.attacks[0].effect, 'blade_aura');
  const e = await post('/api/lobby/attack', {
    slot: 'e',
    requestId: 'request-http-e',
    aspectRatio: 1,
  });
  assert.equal(e.status, 200);
  assert.equal(e.body.attacks[1].effect, 'chain_lightning');
  const w = await post('/api/lobby/attack', {
    slot: 'w',
    requestId: 'request-http-w',
    aspectRatio: 1,
  });
  assert.equal(w.status, 200);
  assert.equal(w.body.attacks.find((event) => event.slot === 'w')?.effect, 'beam');
  const empty = await request('/api/lobby/attack', {
    method: 'POST',
    cookie: peer.cookie,
    body: { slot: 'w', requestId: 'request-http-empty-w', aspectRatio: 1 },
  });
  assert.equal(empty.body.code, 'NO_ATTACK_LOADOUT');
  assert.equal(
    (
      await post('/api/lobby/attack', {
        slot: 'q',
        requestId: 'request-forged',
        aspectRatio: 1,
        effect: 'explosion',
      })
    ).status,
    400,
  );
});

test('legacy attack rewards are locked and stale loadouts fall back to the two defaults', async (t) => {
  const { base } = await appFixture(t, {
    seed: async (db) => {
      await createAuth(db).bootstrap('attack_earned', 'test-password-123');
      const user = db.prepare('SELECT id FROM users WHERE username=?').get('attack_earned');
      db.prepare(
        'INSERT INTO user_achievements(user_id,achievement_id,source_key,unlocked_at) VALUES(?,?,?,?)',
      ).run(user.id, 'gift-first-gift', 'test:gift', new Date().toISOString());
      for (const id of ['shield', 'gate_of_babylon'])
        db.prepare('INSERT INTO gacha_ownership VALUES(?,?,?,?,?)').run(
          user.id,
          'attacks',
          id,
          'legacy',
          new Date().toISOString(),
        );
      db.prepare('UPDATE users SET appearance=? WHERE id=?').run(
        JSON.stringify({ attackLoadout: { q: 'shield', e: 'flame_vortex', r: 'gate_of_babylon' } }),
        user.id,
      );
    },
  });
  const login = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'attack_earned', password: 'test-password-123' }),
    }),
    cookie = login.headers.get('set-cookie').split(';')[0];
  const data = await fetch(base + '/api/achievements', { headers: { Cookie: cookie } }).then((r) =>
    r.json(),
  );
  assert.deepEqual(data.bonusRewards.attacks, ['barrage', 'beam']);
  assert.deepEqual(
    await fetch(base + '/api/profile/attacks', { headers: { Cookie: cookie } }).then((r) =>
      r.json(),
    ),
    { q: 'barrage', w: '', e: 'beam', r: '' },
  );
  const equip = await fetch(base + '/api/profile/attacks', {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: 'shield', e: 'beam', r: 'gate_of_babylon' }),
  });
  assert.equal(equip.status, 403);
  assert.equal((await equip.json()).code, 'ATTACK_REWARD_LOCKED');
  const effects = require('../public/shared/attack-effects.json'),
    { definitions } = require('../src/achievements/catalog');
  for (const e of effects.slice(2).filter((e) => !e.gachaOnly)) {
    const a = definitions.find((x) => x.id === e.achievementId);
    assert.ok(a);
    assert.ok(!['trpg', 'market'].includes(a.game));
  }
});
