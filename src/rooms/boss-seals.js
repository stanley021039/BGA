const sealBoss = 'sealed-titan';
const formation = require('../../public/shared/boss-seal-parts.json');
const partAssets = formation.map(
  ({ id }) => '/assets/characters/boss-sealed-titan-' + id + '.webp',
);

partAssets.push('/assets/characters/boss-sealed-titan-head-mouth.webp');
partAssets.push(
  ...formation.map(
    ({ id }) =>
      '/assets/characters/boss-sealed-titan-' + (id === 'head' ? 'head-mouth' : id) + '-128.webp',
  ),
);

const regions = [
  [23, 47],
  [76, 47],
  [50, 57],
  [29, 69],
  [71, 69],
];

const blinkOffsets = [
  [5, -2.5],
  [-5, 2.5],
  [5, 2.5],
  [-5, -2.5],
];

function scatterSeals(actor, time, random, safePoint = (point) => point) {
  delete actor.sealParts;
  delete actor.sealPlacement;
  if (actor.bossId !== sealBoss) return;
  const positions = regions.map(([x, y]) =>
    safePoint({ x: x + (random() - 0.5) * 10, y: y + (random() - 0.5) * 6 }),
  );
  for (let i = positions.length - 1; i > 0; i--) {
    const selected = Math.min(i, Math.floor(random() * (i + 1)));
    [positions[i], positions[selected]] = [positions[selected], positions[i]];
  }
  actor.sealPlacement = {
    center: safePoint({ x: 50, y: 60 }),
    positions,
    at: time,
    lastBlinkAt: time,
  };
}

function isSealed(actor) {
  return actor.bossId === sealBoss && (actor.bossPhase || 1) === 1 && actor.health > 0;
}

function partsFor(actor) {
  if (!isSealed(actor)) return [];
  if (!actor.sealParts) {
    const { center, positions, at } = actor.sealPlacement;
    actor.x = actor.targetX = center.x;
    actor.y = actor.targetY = center.y;
    const capacity = actor.maxHealth - Math.ceil((actor.maxHealth * 2) / 3);
    actor.sealParts = formation.map(({ id: part, name }, index) => {
      const maxHealth =
        Math.floor((capacity * (index + 1)) / formation.length) -
        Math.floor((capacity * index) / formation.length);
      return {
        id: actor.id + ':seal:' + part,
        kind: 'seal-part',
        name,
        part,
        ...positions[index],
        anchor: positions[index],
        blinkId: 0,
        nextBlinkAt: at + 4200 + index * 750,
        health: maxHealth,
        maxHealth,
        lifeId: actor.lifeId,
        owner: actor,
        ownerId: actor.id,
      };
    });
  }
  return actor.sealParts;
}

function activePart(part) {
  return part.health > 1 && isSealed(part.owner) && part.owner.sealParts?.includes(part);
}

function advanceSeals(actor, time, clip = (_from, point) => point) {
  const placement = actor.sealPlacement;
  if (!placement || !isSealed(actor) || time < placement.lastBlinkAt + 650) return;
  for (const [index, part] of partsFor(actor).entries()) {
    if (!activePart(part) || time < Math.max(part.nextBlinkAt, part.holdUntil || 0)) continue;
    part.nextBlinkAt = time + 6200;
    for (let attempt = 0; attempt < blinkOffsets.length; attempt++) {
      const [dx, dy] = blinkOffsets[(part.blinkId + index + attempt) % blinkOffsets.length];
      const point = clip(part, {
        x: Math.max(16, Math.min(84, part.anchor.x + dx)),
        y: Math.max(44, Math.min(72, part.anchor.y + dy)),
      });
      if (Math.hypot(point.x - part.x, point.y - part.y) < 2.5) continue;
      part.x = point.x;
      part.y = point.y;
      part.blinkId++;
      placement.lastBlinkAt = time;
      return;
    }
  }
}

function strikePart(part, damage) {
  if (!activePart(part)) return 0;
  const applied = Math.min(part.health - 1, damage);
  part.health -= applied;
  const boss = part.owner;
  boss.health = boss.sealParts.every((entry) => entry.health === 1)
    ? Math.ceil((boss.maxHealth * 2) / 3)
    : boss.health - applied;
  return applied;
}

function viewParts(actor) {
  return partsFor(actor).map(({ id, part, x, y, health, maxHealth, lifeId, blinkId }) => ({
    id,
    part,
    x,
    y,
    health,
    maxHealth,
    lifeId,
    blinkId,
  }));
}

module.exports = {
  sealBoss,
  isSealed,
  partsFor,
  activePart,
  scatterSeals,
  advanceSeals,
  strikePart,
  viewParts,
  partAssets,
};
