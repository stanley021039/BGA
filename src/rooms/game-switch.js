'use strict';
const { HttpError } = require('../http/errors');

// Canonical metadata for built-in games. Any new game added to roomClasses is
// automatically enumerated via listRoomGames() without editing this file.
const GAME_META = Object.freeze({
  poker: { name: '德州撲克', min: 2, max: 8 },
  thunder: { name: '雷霆之路', min: 2, max: 4 },
  majority: { name: '同頻俱樂部', min: 3, max: 12 },
  gift: { name: '送禮達人', min: 3, max: 8 },
  draw: { name: '你畫我猜', min: 2, max: 8 },
  trpg: { name: '霧港跑團', min: 1, max: 8 },
  coc: { name: '克蘇魯的呼喚', min: 1, max: 4, humansOnly: true },
  telephone: { name: '傳情畫意', min: 3, max: 8 },
  musicquiz: { name: '猜歌挑戰', min: 1, max: 8 },
  minimal: { name: '極簡畫家', min: 3, max: 8 },
  brainwave: { name: '電波畫家', min: 3, max: 8 },
  'drama-bar': { name: '戲精酒吧', min: 3, max: 8 },
  bluff: { name: '瞎掰王', min: 3, max: 9 },
  decrypto: { name: '截碼戰', min: 4, max: 8 },
  codenames: { name: '機密代號', min: 4, max: 10 },
  quacks: { name: '郎中闖江湖', min: 2, max: 8 },
  ceo: { name: '王牌執行長', min: 3, max: 6 },
  'second-wind': { name: '運動員 Second Wind', min: 3, max: 6 },
  lounge: { name: '場外休憩區', min: 1, max: 10 },
});

function resolveGameMeta(type, RoomClass) {
  const known = GAME_META[type];
  const staticMeta = RoomClass?.gameMeta;
  const humansOnly = Boolean(
    staticMeta?.humansOnly ?? known?.humansOnly ?? RoomClass?.humansOnly ?? false,
  );
  return Object.freeze({
    type,
    name: staticMeta?.name || known?.name || RoomClass?.displayName || type,
    min: Number.isInteger(staticMeta?.min)
      ? staticMeta.min
      : (known?.min ?? (Number.isInteger(RoomClass?.minPlayers) ? RoomClass.minPlayers : 1)),
    max: Number.isInteger(staticMeta?.max)
      ? staticMeta.max
      : (known?.max ?? (Number.isInteger(RoomClass?.maxPlayers) ? RoomClass.maxPlayers : 8)),
    ...(humansOnly ? { humansOnly: true } : {}),
  });
}

function listRoomGames(classes, allowed = () => true) {
  if (!classes || typeof classes !== 'object') return roomGames;
  return Object.keys(classes)
    .filter((type) => allowed(type))
    .map((type) => resolveGameMeta(type, classes[type]));
}

const roomGames = Object.freeze(Object.keys(GAME_META).map((type) => resolveGameMeta(type)));

// A fresh instance keeps constructor-owned closures attached to the correct
// game. Only room membership crosses the boundary; game data uses new defaults.
function switchGame(room, actor, target, classes, drawMode) {
  if (actor !== room.host) throw new HttpError(403, 'HOST_ONLY', '只有房主可以更換遊戲');
  if (room.phase !== 'waiting')
    throw new HttpError(409, 'ROOM_NOT_WAITING', '請先返回等待室再更換遊戲');
  if (!classes || !Object.hasOwn(classes, target))
    throw new HttpError(400, 'INVALID_GAME', '請選擇支援的遊戲');
  const game = resolveGameMeta(target, classes[target]);
  if (drawMode !== undefined && (target !== 'draw' || !['classic', 'oracle'].includes(drawMode)))
    throw new HttpError(400, 'INVALID_DRAW_MODE', '請選擇支援的畫畫玩法');
  const current = room.type || 'poker';
  if (
    current === target &&
    (drawMode === undefined || drawMode === (room.options?.playMode || 'classic'))
  )
    return room;
  const players = room.players.filter(
    (player) => !player.kicked && (!game.humansOnly || !player.bot),
  );
  if (players.length > game.max)
    throw new HttpError(
      409,
      'GAME_PLAYER_LIMIT',
      `${game.name}最多 ${game.max} 人，目前有 ${players.length} 人，請先調整人數`,
    );
  const next = new classes[target](room.code, room.name, room.rng, room.now);
  if (drawMode !== undefined)
    next.options = { ...(current === 'draw' ? room.options : next.options), playMode: drawMode };
  for (const player of players) {
    const fresh = next.add(player.name, player.bot);
    for (const key of ['id', 'secret', 'name', 'avatar', 'bot', 'lastSeen', 'musicCardFrame'])
      if (Object.hasOwn(player, key)) fresh[key] = player[key];
  }
  next.host = room.host;
  if (next.type === 'decrypto' || next.type === 'codenames')
    next.players.forEach((p) => next.assignTeam(p));
  if (room.managerIds)
    Object.defineProperty(next, 'managerIds', {
      value: new Set(room.managerIds),
      configurable: true,
    });
  next.gameRevision = (room.gameRevision || 0) + 1;
  next.version = Math.max(next.version || 0, (room.version || 0) + 1);
  return next;
}

function assertGameContext(room, data, required = false) {
  if (
    ((required || data.gameType !== undefined) && data.gameType !== (room.type || 'poker')) ||
    ((required || data.gameRevision !== undefined) &&
      data.gameRevision !== (room.gameRevision || 0))
  )
    throw new HttpError(409, 'ROOM_GAME_CHANGED', '房間遊戲已更新，請等待同步或重新連線後再操作');
}

module.exports = { roomGames, listRoomGames, resolveGameMeta, switchGame, assertGameContext };
