const { games: watchable } = require('./spectator');
const limits = {
  thunder: 4,
  poker: 8,
  majority: 12,
  gift: 8,
  draw: 8,
  trpg: 8,
  coc: 4,
  telephone: 8,
  musicquiz: 8,
  minimal: 8,
  bluff: 9,
  decrypto: 8,
  quacks: 8,
  ceo: 6,
  'second-wind': 6,
  lounge: 10,
  brainwave: 8,
  'drama-bar': 8,
};

function listRooms(rooms, seats, kickedUsers, userId) {
  return [...rooms.values()]
    .map((room) => {
      const type = room.type || 'poker';
      const playerCount = [
        'majority',
        'gift',
        'draw',
        'trpg',
        'coc',
        'telephone',
        'musicquiz',
        'minimal',
        'bluff',
        'decrypto',
        'quacks',
        'ceo',
        'second-wind',
        'lounge',
        'brainwave',
        'drama-bar',
      ].includes(type)
        ? room.activePlayers().length
        : room.players.length;
      const seatId = seats.get(room.code)?.get(userId);
      const seated = !!room.players.find(
        (player) => player.id === seatId && !player.bot && !player.kicked,
      );
      const kicked = !!kickedUsers.get(room.code)?.has(userId);
      const joinable =
        !kicked &&
        (seated ||
          (playerCount < (type === 'quacks' ? room.max : limits[type]) &&
            (type === 'poker' ||
              (type === 'draw' && !room.phase.startsWith('oracle-')) ||
              room.phase === 'waiting' ||
              ([
                'gift',
                'trpg',
                'telephone',
                'musicquiz',
                'minimal',
                'bluff',
                'decrypto',
                'quacks',
                'ceo',
                'second-wind',
                'brainwave',
                'drama-bar',
              ].includes(type) &&
                room.phase === 'finished'))));
      return {
        code: room.code,
        name: room.name,
        type,
        ...(type === 'draw' && ['oracle', 'unselected'].includes(room.options?.playMode)
          ? { playMode: room.options.playMode }
          : {}),
        phase: room.phase,
        playerCount,
        maxPlayers: type === 'quacks' ? room.max : limits[type],
        seated,
        kicked,
        joinable,
        watchable: Object.hasOwn(watchable, type),
        updated: room.updated,
      };
    })
    .sort((a, b) => b.updated - a.updated || a.code.localeCompare(b.code));
}

module.exports = { listRooms };
