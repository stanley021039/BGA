const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { appFixture } = require('./helpers/app-fixture.cjs'),
  { createAuth } = require('../src/auth');
test('selected arena invitations use consent and scoped private portraits survive settlement without leaking to other rooms', async (t) => {
  const { base } = await appFixture(t, {
    seed: (db) => createAuth(db).bootstrap('arena_artist', 'test-password-123'),
  });
  const request = async (route, cookie, data) => {
    const r = await fetch(base + '/api/' + route, {
      method: data ? 'POST' : 'GET',
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    return {
      status: r.status,
      body: await r.json(),
      cookie: r.headers.get('set-cookie')?.split(';')[0],
    };
  };
  const owner = (
    await request('auth/login', null, { username: 'arena_artist', password: 'test-password-123' })
  ).cookie;
  const member = async (name) => {
    const invite = (await request('admin/invites', owner, { days: 1 })).body.code;
    return request('auth/register', null, {
      username: name,
      password: 'test-password-123',
      confirmPassword: 'test-password-123',
      invite,
    });
  };
  const guest = await member('arena_custom'),
    outsider = await member('arena_outsider');
  const created = await request('lobby/arena-room?arena=1', owner, {
    action: 'create',
    roomName: '指定玩家',
  });
  assert.equal(created.status, 200);
  const roomId = created.body.arenaRoom.currentId;
  const otherRoom = await request('lobby/arena-room?arena=1', outsider.cookie, {
      action: 'create',
    }),
    otherId = otherRoom.body.arenaRoom.currentId;
  await request('room-invitations', guest.cookie);
  const candidates = await request('room-invitations/online?kind=arena&code=' + roomId, owner);
  assert.equal(candidates.status, 200);
  assert.ok(candidates.body.users.some((u) => u.id === guest.body.id));
  assert.equal(
    (
      await request('room-invitations', guest.cookie, {
        kind: 'arena',
        code: roomId,
        targetId: outsider.body.id,
      })
    ).status,
    403,
  );
  const send = async () => {
    const r = await request('room-invitations', owner, {
      kind: 'arena',
      code: roomId,
      targetId: guest.body.id,
    });
    assert.equal(r.status, 200);
    return r.body;
  };
  const first = await send();
  assert.equal(first.type, 'arena');
  assert.equal(
    (await request('room-invitations/respond', outsider.cookie, { id: first.id, action: 'accept' }))
      .status,
    404,
  );
  assert.equal(
    (await request('room-invitations/respond', guest.cookie, { id: first.id, action: 'decline' }))
      .status,
    200,
  );
  const invitation = await send(),
    accepted = await request('room-invitations/respond', guest.cookie, {
      id: invitation.id,
      action: 'accept',
    });
  assert.deepEqual(accepted.body, { type: 'arena', roomId });
  assert.equal((await request('lobby?arena=1', guest.cookie)).body.arenaRoom.currentId, roomId);
  assert.equal((await request('lobby?arena=1', outsider.cookie)).body.arenaRoom.currentId, otherId);
  const png = fs.readFileSync(
    path.join(__dirname, 'fixtures/retired-characters/traveler-neutral.png'),
  );
  const art = await request('profile/characters', guest.cookie, {
    name: '測試私有角色',
    mime: 'image/png',
    base64: png.toString('base64'),
  });
  assert.equal(art.status, 200);
  assert.equal(
    (
      await request('profile/appearance', guest.cookie, {
        version: 5,
        characterId: art.body.id,
        expression: 'neutral',
      })
    ).status,
    200,
  );
  const avatar = '/characters/' + guest.body.id + '?size=256';
  const image = async (cookie) => fetch(base + avatar, { headers: { Cookie: cookie } });
  assert.equal((await image(owner)).status, 200, 'same arena sees the selected private portrait');
  assert.equal(
    (await image(outsider.cookie)).status,
    404,
    'another arena has no private-image grant',
  );
  for (const [cookie, team] of [
    [owner, 'red'],
    [guest.cookie, 'blue'],
  ]) {
    assert.equal(
      (await request('lobby/arena?arena=1', cookie, { action: 'team', team })).status,
      200,
    );
    assert.equal(
      (await request('lobby/arena?arena=1', cookie, { action: 'ready', ready: true })).status,
      200,
    );
  }
  const start = await request('lobby/arena?arena=1', owner, {
    action: 'start',
    mode: 'pk',
    matchId: null,
    durationSeconds: 60,
    mapId: 1,
  });
  assert.equal(start.status, 200);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.mock.timers.tick(65000);
  const settled = await request('lobby?arena=1', owner);
  assert.equal(settled.body.arena.match.phase, 'finished');
  assert.equal(
    (await request('lobby/arena-room?arena=1', guest.cookie, { action: 'leave' })).status,
    200,
  );
  assert.equal(
    (await image(owner)).status,
    200,
    'settlement retains the departed participant portrait',
  );
  assert.equal((await image(outsider.cookie)).status, 404);
  assert.equal((await request('lobby/arena-room?arena=1', owner, { action: 'leave' })).status, 200);
  assert.equal((await image(owner)).status, 404, 'leaving the viewing room revokes the grant');
  assert.equal(
    (await request('lobby?arena=1', owner)).body.arenaRoom.currentId,
    null,
    'asset fetch never joins a room',
  );
});
