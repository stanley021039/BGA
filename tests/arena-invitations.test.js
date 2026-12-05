const { test } = require('node:test'),
  assert = require('node:assert/strict');
const { createRoomInvitations } = require('../src/rooms/invitations'),
  { createArenaRooms } = require('../src/rooms/arena-rooms');
function fixture() {
  let time = 1000;
  const users = new Map(),
    valid = new Set();
  const user = (id) => {
    if (!users.has(id)) {
      users.set(id, { id, display_name: id, session_hash: id });
      valid.add(id);
    }
    return users.get(id);
  };
  const arena = createArenaRooms(
    () => ({ leaveArenaRoom() {}, hasActiveArenaPlayer: () => false }),
    () => ({}),
    () => time,
  );
  const api = createRoomInvitations({
    rooms: new Map(),
    seats: new Map(),
    kickedUsers: new Map(),
    readUser: (id) => users.get(id),
    validSession: (s) => valid.has(s),
    arena: () => arena.invitations,
    now: () => time,
  });
  for (const id of ['host', 'guest', 'other']) api.touch(user(id));
  arena.command(user('host'), { action: 'create', roomName: '指定競技場' });
  const code = arena.view('host').currentId;
  return { api, arena, user, valid, code, advance: (ms) => (time += ms) };
}
test('arena invitations select online nonmembers, deduplicate and preserve the recipient room until acceptance', () => {
  const f = fixture();
  f.arena.command(f.user('guest'), { action: 'create' });
  const previous = f.arena.view('guest').currentId;
  assert.deepEqual(
    f.api.candidates(f.user('host'), f.code, 'arena').users.map((u) => u.id),
    ['guest', 'other'],
  );
  const a = f.api.send(f.user('host'), { code: f.code, kind: 'arena', targetId: 'guest' });
  assert.equal(a.type, 'arena');
  assert.equal(a.code, f.code);
  assert.equal(f.arena.view('guest').currentId, previous);
  assert.equal(
    f.api.send(f.user('host'), { code: f.code, kind: 'arena', targetId: 'guest' }).id,
    a.id,
  );
  assert.equal(
    f.api.candidates(f.user('host'), f.code, 'arena').users.find((u) => u.id === 'guest').pending,
    true,
  );
  f.api.resolve(f.user('guest'), { id: a.id, action: 'accept' }, (room, kind) => {
    assert.equal(kind, 'arena');
    f.arena.command(f.user('guest'), { action: 'join', roomId: room.id });
    return { type: kind, roomId: room.id };
  });
  assert.equal(f.arena.view('guest').currentId, f.code);
  assert.equal(f.api.inbox(f.user('guest')).invitations.length, 0);
});
test('arena invitations reject spoofing and stale membership without exposing another invitation', () => {
  const f = fixture();
  assert.throws(
    () => f.api.send(f.user('other'), { code: f.code, kind: 'arena', targetId: 'guest' }),
    (e) => e.code === 'NOT_SEATED',
  );
  const a = f.api.send(f.user('host'), { code: f.code, kind: 'arena', targetId: 'guest' });
  assert.throws(
    () => f.api.resolve(f.user('other'), { id: a.id, action: 'accept' }, () => assert.fail()),
    (e) => e.code === 'INVITE_EXPIRED',
  );
  f.arena.command(f.user('host'), { action: 'leave' });
  assert.equal(f.api.inbox(f.user('guest')).invitations.length, 0);
  assert.throws(
    () => f.api.send(f.user('host'), { code: f.code, kind: 'arena', targetId: 'guest' }),
    (e) => e.code === 'ARENA_ROOM_GONE',
  );
});
test('arena capacity is rechecked on acceptance; declining and direct joining clean pending invitations', () => {
  const f = fixture(),
    a = f.api.send(f.user('host'), { code: f.code, kind: 'arena', targetId: 'guest' });
  for (let i = 0; i < 15; i++)
    f.arena.command(f.user('fill-' + i), { action: 'join', roomId: f.code });
  assert.equal(f.api.inbox(f.user('guest')).invitations[0].canJoin, false);
  assert.throws(
    () => f.api.resolve(f.user('guest'), { id: a.id, action: 'accept' }, () => assert.fail()),
    (e) => e.code === 'ROOM_UNAVAILABLE',
  );
  assert.equal(f.api.candidates(f.user('host'), f.code, 'arena').canInvite, false);
  f.api.resolve(f.user('guest'), { id: a.id, action: 'decline' }, () => assert.fail());
  f.arena.command(f.user('fill-0'), { action: 'leave' });
  f.api.send(f.user('host'), { code: f.code, kind: 'arena', targetId: 'guest' });
  f.arena.command(f.user('guest'), { action: 'join', roomId: f.code });
  assert.equal(f.api.inbox(f.user('guest')).invitations.length, 0);
});
test('arena invitations expire, exclude revoked sessions and do not change media membership on reads', () => {
  const f = fixture();
  f.valid.delete('other');
  assert.deepEqual(
    f.api.candidates(f.user('host'), f.code, 'arena').users.map((u) => u.id),
    ['guest'],
  );
  f.api.send(f.user('host'), { code: f.code, kind: 'arena', targetId: 'guest' });
  f.advance(300000);
  assert.equal(f.api.inbox(f.user('guest')).invitations.length, 0);
  assert.equal(f.arena.mediaAudience('other'), null);
  assert.equal(f.arena.view('other').currentId, null);
});
