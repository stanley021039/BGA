const { HttpError } = require('../http/errors');
const { appearance, ownedIds } = require('../gacha/ownership');
const { defaults, canonicalCharacterId } = require('./appearance');
const cosmetics = require('../../public/shared/scene-cosmetics.json');

const entries = new Map(cosmetics.map((item) => [item.id, item]));
const byId = new Map(
  cosmetics.map((item) => [item.id, { ...entries.get(item.variantOf), ...item }]),
);
const slots = new Set([...byId.values()].map((item) => item.slot));
const character = (saved) => canonicalCharacterId(saved.characterId) || defaults.characterId;

function equippedCosmetics(saved, scene = false) {
  return Object.fromEntries(
    Object.entries(saved.sceneCosmetics || {}).filter(([slot, id]) => {
      const item = byId.get(id);
      return (
        item?.slot === slot &&
        (!scene || !item.characterId || item.characterId === character(saved))
      );
    }),
  );
}

function setCosmetic(db, userId, input) {
  const { slot, id } = input || {};
  const item = byId.get(id);
  if (!slots.has(slot) || (id !== null && item?.slot !== slot))
    throw new HttpError(400, 'INVALID_SCENE_COSMETIC', '這個外觀不適用於選擇的欄位');
  const saved = appearance(db, userId);
  if (item && !item.starter && !ownedIds(db, userId, 'cosmetics', saved).includes(id))
    throw new HttpError(403, 'SCENE_COSMETIC_LOCKED', '請先取得此外觀');
  if (item?.characterId && item.characterId !== character(saved))
    throw new HttpError(400, 'SCENE_COSMETIC_CHARACTER', '請先換成此外觀適用的角色');
  const equipped = equippedCosmetics(saved);
  if (id === null) delete equipped[slot];
  else equipped[slot] = id;
  db.prepare('UPDATE users SET appearance=? WHERE id=?').run(
    JSON.stringify({ ...defaults, ...saved, sceneCosmetics: equipped }),
    userId,
  );
  return equipped;
}

module.exports = {
  setCosmetic,
  mountSpeed: (id) => 1 + (byId.get(id)?.speedPercent || 0) / 100,
  readCosmetics: (db, userId) => equippedCosmetics(appearance(db, userId)),
  sceneCosmetics: (db, userId) => equippedCosmetics(appearance(db, userId), true),
};
