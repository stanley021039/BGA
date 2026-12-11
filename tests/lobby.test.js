const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLobby } = require('../src/rooms/lobby');

test('random teleport moves only the caller, stops walking and publishes a new entrance revision to peers', () => {
  let time = 1000;
  const lobby = createLobby(
    () => time,
    (id) => '/character/' + id,
    () => 0,
  );
  const alice = { id: 'alice', display_name: 'A' },
    bob = { id: 'bob', display_name: 'B' };
  lobby.view(alice);
  const before = lobby.view(bob).visitors.find((v) => v.id === 'bob');
  const first = lobby.teleport(alice, 'sparks').visitors.find((v) => v.id === 'alice');
  assert.equal(first.teleportId, 1);
  assert.equal(first.moving, false);
  assert.equal(first.remainingMs, 0);
  assert.equal(first.entrance, 'sparks');
  assert.ok(first.x >= 6 && first.x <= 74 && first.y >= 40 && first.y <= 93);
  time += 100;
  const observed = lobby.view(bob);
  assert.equal(observed.visitors.find((v) => v.id === 'alice').teleportId, 1);
  assert.equal(observed.visitors.find((v) => v.id === 'bob').x, before.x);
  assert.equal(first.energy, 0);
  assert.throws(() => lobby.teleport(alice, 'sparks'), { code: 'INSUFFICIENT_SCENE_ENERGY' });
  for (const x of [90, 10, 90]) {
    lobby.move(alice, { x, y: 50 });
    for (let i = 0; i < 6; i++) {
      time += 1000;
      lobby.view(alice);
    }
  }
  const charged = lobby.view(alice).visitors.find((v) => v.id === 'alice');
  const second = lobby.teleport(alice, 'sparks').visitors.find((v) => v.id === 'alice');
  assert.equal(second.teleportId, 2);
  assert.notEqual(second.x, charged.x);
  assert.equal(second.energy, charged.energy - 20);
});

test('click destinations advance at bounded speed and emotes expire for other visitors', () => {
  let time = 1000;
  const lobby = createLobby(() => time);
  const alice = { id: 'alice', display_name: '小明' },
    bob = { id: 'bob', display_name: '小美' };
  const first = lobby.view(alice).visitors[0];
  lobby.view(bob);
  const ordered = lobby.move(alice, { x: 100, y: 95 });
  assert.equal(ordered.visitors[0].x, first.x);
  assert.equal(ordered.visitors[0].moving, true);
  assert.equal(ordered.visitors[0].moveId, 1);
  assert.equal(ordered.visitors[0].targetX, 94);
  assert.ok(ordered.visitors[0].remainingMs > 500);
  time += 500;
  const moved = lobby.view(bob).visitors[0];
  assert.ok(moved.x > first.x && moved.x - first.x <= 6);
  assert.ok(moved.y > first.y && moved.y - first.y <= 8);
  assert.equal(moved.moveId, 1);
  assert.ok(moved.remainingMs < ordered.visitors[0].remainingMs);
  assert.equal(moved.image, '/characters/alice');
  assert.throws(
    () => lobby.move(alice, { x: '90', y: 50 }),
    (error) => error.code === 'INVALID_MOVEMENT',
  );
  assert.throws(
    () => lobby.move(alice, { x: 101, y: 50 }),
    (error) => error.code === 'INVALID_MOVEMENT',
  );
  assert.throws(
    () => lobby.move(alice, { x: NaN, y: 50 }),
    (error) => error.code === 'INVALID_MOVEMENT',
  );
  const expressed = lobby.emote(alice, {
    image: '/assets/characters/example-happy.gif',
    label: '開心',
  });
  assert.equal(expressed.visitors[0].emote.label, '開心');
  assert.equal(lobby.view(bob).visitors[0].emote.image, '/assets/characters/example-happy.gif');
  assert.throws(
    () => lobby.emote(alice, { image: '/another.png', label: '難過' }),
    (error) => error.code === 'EMOTE_RATE_LIMIT',
  );
  time += 5001;
  assert.equal(lobby.view(bob).visitors[0].emote, null);
  time += 11000;
  assert.deepEqual(
    lobby.view(bob).visitors.map((visitor) => visitor.id),
    ['bob'],
  );
  lobby.move(bob, { x: 100, y: 0 });
  time += 10000;
  const atEdge = lobby.view(bob).visitors[0];
  assert.ok(atEdge.x <= 94 && atEdge.y >= 12);
});

test('nickname refresh preserves movement and does not create a visitor or renew presence', () => {
  let time = 1000;
  const lobby = createLobby(() => time),
    alice = { id: 'alice', display_name: '舊名字' },
    bob = { id: 'bob', display_name: 'Bob' };
  const before = lobby
    .move(alice, { x: 85, y: 90 })
    .visitors.find((visitor) => visitor.id === alice.id);
  lobby.rename(alice.id, '新名字');
  lobby.rename('absent', '不能加入');
  const after = lobby.view(bob).visitors.find((visitor) => visitor.id === alice.id);
  assert.equal(after.name, '新名字');
  for (const key of [
    'id',
    'x',
    'y',
    'targetX',
    'targetY',
    'moveId',
    'remainingMs',
    'facing',
    'moving',
    'image',
  ])
    assert.deepEqual(after[key], before[key]);
  assert.deepEqual(
    lobby.view(bob).visitors.map((visitor) => visitor.id),
    ['alice', 'bob'],
  );
  time += 15001;
  assert.deepEqual(
    lobby.view(bob).visitors.map((visitor) => visitor.id),
    ['bob'],
  );
});

test('media audience checks neither enter the lobby nor refresh visitor presence', () => {
  let time = 1000;
  const lobby = createLobby(() => time);
  const alice = { id: 'alice', display_name: 'Alice' },
    bob = { id: 'bob', display_name: 'Bob' };
  lobby.view(alice);
  assert.equal(lobby.mediaAudience(bob.id), null);
  assert.deepEqual([...lobby.mediaAudience(alice.id).userIds], ['alice']);
  lobby.view(bob);
  lobby.emote(alice, { image: '/happy.png', label: 'Happy' });
  assert.equal(lobby.mediaAudience(bob.id).expressions[0].image, '/happy.png');
  time += 5001;
  assert.deepEqual(lobby.mediaAudience(bob.id).expressions, []);
  time += 9999;
  assert.ok(lobby.mediaAudience(bob.id));
  time++;
  assert.equal(lobby.mediaAudience(bob.id), null);
  assert.deepEqual(
    lobby.view(alice).visitors.map((visitor) => visitor.id),
    ['alice'],
  );
});

test('entrance effect is remembered per visitor and only allows known effects', () => {
  const lobby = createLobby(() => 1000),
    alice = { id: 'alice', display_name: 'Alice' },
    bob = { id: 'bob', display_name: 'Bob' };
  const entrance = () =>
    lobby.view(bob).visitors.find((visitor) => visitor.id === 'alice').entrance;
  lobby.view(alice);
  assert.equal(entrance(), 'classic');
  lobby.view(alice, { entrance: 'particles' });
  assert.equal(entrance(), 'particles');
  lobby.view(alice, { entrance: '<script>' });
  lobby.view(alice);
  assert.equal(entrance(), 'particles');
});

test('lobby background is shared and a global cooldown prevents alternating users bypassing it', () => {
  let now = 1000;
  const lobby = createLobby(() => now),
    a = { id: 'a', display_name: 'A' },
    b = { id: 'b', display_name: 'B' };
  lobby.changeBackground(a, { id: 'castle' });
  assert.equal(lobby.view(b).background.id, 'castle');
  assert.throws(
    () => lobby.changeBackground(b, { id: 'default' }),
    (error) => error.status === 429,
  );
  assert.throws(
    () => lobby.changeBackground(b, { id: 'unknown' }),
    (error) => error.status === 400,
  );
  const copy = lobby.view(b).background;
  copy.id = 'default';
  assert.equal(lobby.view(a).background.id, 'castle');
  now += 29999;
  assert.throws(
    () => lobby.changeBackground(b, { id: 'default' }),
    (error) => error.status === 429,
  );
  now += 1;
  lobby.changeBackground(b, { id: 'default' });
  assert.equal(lobby.view(a).background.id, 'default');
});

test('removed pool and afternoon garden backgrounds cannot be selected', () => {
  const lobby = createLobby(() => 1000),
    user = { id: 'a', display_name: 'A' };
  for (const id of ['pool', 'garden-day'])
    assert.throws(
      () => lobby.changeBackground(user, { id }),
      (error) => error.status === 400,
    );
});

test('a mounted visitor moves faster on the server and sends the same equipped variant to peers', () => {
  const player = { id: 'alice', display_name: 'Alice' };
  const observer = { id: 'bob', display_name: 'Bob' };
  function distance(mount) {
    let time = 1000;
    let equipped = mount;
    const lobby = createLobby(() => time, undefined, undefined, undefined, {
      cosmetics: (id) => (id === player.id && equipped ? { mount: equipped } : {}),
    });
    const initial = lobby.view(player).visitors[0];
    const destination = { x: initial.x + 18, y: initial.y };
    const move = lobby.move(player, destination).visitors[0];
    time += 500;
    const state = lobby.view(observer).visitors.find((visitor) => visitor.id === player.id);
    assert.equal(state.cosmetics?.mount, equipped);
    assert.equal(state.cosmeticWalk, true);
    equipped = undefined;
    assert.equal(
      lobby.view(observer).visitors.find((visitor) => visitor.id === player.id).cosmetics.mount,
      undefined,
    );
    return { walked: state.x - initial.x, remaining: move.remainingMs };
  }
  const walking = distance();
  const original = distance('mount-48');
  const alternate = distance('mount-48-alt');
  assert.ok(Math.abs(original.walked - walking.walked * 1.2) < 1e-8);
  assert.ok(original.remaining < walking.remaining);
  assert.deepEqual(alternate, original);
});
