'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const specPath = path.join(root, 'public/shared/world-continent.json');
const roomContractPath = path.join(root, 'frontend/src/contracts/room.ts');
const rendererUrl = pathToFileURL(
  path.join(root, 'frontend/src/services/world-continent-renderer.js'),
).href;
const cameraUrl = pathToFileURL(path.join(root, 'frontend/src/services/scene-camera.js')).href;

const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));

function readRoomGameTypes() {
  const source = fs.readFileSync(roomContractPath, 'utf8');
  const match = source.match(/export const gameTypes = \[([\s\S]*?)\] as const;/);
  assert.ok(match, 'room.ts must declare gameTypes');
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

test('world-continent.json defines all 6 OASIS themes and 9600x6600 Hoenn dimensions', () => {
  assert.equal(spec.world.width, 9600);
  assert.equal(spec.world.height, 6600);
  assert.equal(spec.world.chunkSize, 512);

  const themeIds = new Set(spec.themes.map((t) => t.id));
  for (const required of ['grassland', 'desert', 'space', 'city', 'cyberpunk', 'ocean']) {
    assert.ok(themeIds.has(required), `Missing OASIS theme: ${required}`);
  }
  assert.ok(spec.mainland.length >= 25, 'Mainland should have rich irregular coastline');
  assert.ok(spec.islands.length >= 5, 'Should include multiple Hoenn-style separate islands');
});

test('world-continent.json covers 100% of room gameTypes plus market, /arena, /gacha, and /rules', () => {
  const gameTypes = readRoomGameTypes();
  const portalGameTypes = new Set(spec.portals.map((p) => p.gameType).filter(Boolean));
  const portalRoutes = new Set(spec.portals.map((p) => p.route).filter(Boolean));
  const biomeIds = new Set(spec.biomes.map((b) => b.id));
  const seenIds = new Set();

  for (const gt of gameTypes) {
    assert.ok(portalGameTypes.has(gt), `Missing portal for gameType "${gt}"`);
  }
  assert.ok(portalGameTypes.has('market') || portalRoutes.has('/market'), 'Missing market portal');
  for (const route of ['/arena', '/gacha', '/rules']) {
    assert.ok(portalRoutes.has(route), `Missing core facility route "${route}"`);
  }

  for (const p of spec.portals) {
    assert.ok(!seenIds.has(p.id), `Duplicate portal id: ${p.id}`);
    seenIds.add(p.id);
    assert.ok(biomeIds.has(p.biome), `Portal ${p.id} references unknown biome ${p.biome}`);
    assert.ok(p.x > 0 && p.x < spec.world.width, `Portal ${p.id} x out of bounds`);
    assert.ok(p.y > 0 && p.y < spec.world.height, `Portal ${p.id} y out of bounds`);
    assert.ok(Math.abs(p.xPct - (p.x / spec.world.width) * 100) < 0.1, `Portal ${p.id} xPct drift`);
    assert.ok(
      Math.abs(p.yPct - (p.y / spec.world.height) * 100) < 0.1,
      `Portal ${p.id} yPct drift`,
    );
  }
});

test('world-continent.json spaces all 22 portals cleanly to avoid screen clutter', () => {
  for (let i = 0; i < spec.portals.length; i++) {
    for (let j = i + 1; j < spec.portals.length; j++) {
      const a = spec.portals[i];
      const b = spec.portals[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(
        dist >= 1000,
        `Portals ${a.id} and ${b.id} are too close (${Math.round(dist)}px < 1000px minimum comfortable distance)`,
      );
    }
  }
});

test('world-continent.json interactive devices, Emerald secrets, and expansion slots are valid', () => {
  assert.ok(spec.devices.length >= 6);
  const devIds = new Set(spec.devices.map((d) => d.id));
  for (const d of spec.devices) {
    if (d.type === 'warp') {
      assert.ok(devIds.has(d.pair), `Warp device ${d.id} has invalid pair ${d.pair}`);
    }
  }
  assert.equal(spec.secrets.length, 6, 'Should include all 6 Pokémon Emerald Easter-egg spots');
  for (const s of spec.secrets) {
    assert.ok(s.lore && s.lore.length > 10, `Secret ${s.id} should include lore`);
  }
  assert.ok(spec.expansions.length >= 4, 'Should reserve expansion islands for future games');
  assert.ok(spec.expansions.every((e) => e.locked === true));
});

test('world-continent.json enforces strictly orthogonal roads/bridges, open spawn plaza, and genre macro-zones', () => {
  assert.ok(spec.plaza, 'Should define an open Central Spawn Plaza');
  const spawnX = (spec.world.spawn.xPct / 100) * spec.world.width;
  const spawnY = (spec.world.spawn.yPct / 100) * spec.world.height;
  assert.ok(
    Math.hypot(spec.plaza.x - spawnX, spec.plaza.y - spawnY) < 20,
    'Central Spawn Plaza should be centered on world spawn',
  );
  for (const p of spec.portals) {
    assert.ok(
      Math.hypot(p.x - spec.plaza.x, p.y - spec.plaza.y) >= 600,
      `Portal ${p.id} should not block the open spawn plaza center`,
    );
  }

  for (const [idx, road] of spec.roads.entries()) {
    assert.ok(
      Array.isArray(road.points) && road.points.length >= 2,
      `Road #${idx} needs orthogonal points`,
    );
    for (let i = 0; i < road.points.length - 1; i++) {
      const [x1, y1] = road.points[i];
      const [x2, y2] = road.points[i + 1];
      assert.ok(
        x1 === x2 || y1 === y2,
        `Road #${idx} segment ${i} must be strictly horizontal or vertical (${x1},${y1} -> ${x2},${y2})`,
      );
    }
  }

  for (const [idx, bridge] of spec.bridges.entries()) {
    assert.ok(
      bridge.from[0] === bridge.to[0] || bridge.from[1] === bridge.to[1],
      `Bridge #${idx} must be strictly horizontal or vertical`,
    );
  }

  const byId = new Map(spec.portals.map((p) => [p.id, p]));
  assert.ok(
    Math.hypot(byId.get('trpg').x - byId.get('coc').x, byId.get('trpg').y - byId.get('coc').y) <=
      1800,
    'TRPG games (trpg & coc) should be grouped in the same macro-zone',
  );
  assert.ok(
    Math.hypot(
      byId.get('draw').x - byId.get('minimal').x,
      byId.get('draw').y - byId.get('minimal').y,
    ) <= 1500 &&
      Math.hypot(
        byId.get('draw').x - byId.get('telephone').x,
        byId.get('draw').y - byId.get('telephone').y,
      ) <= 1500,
    'Drawing games (draw, minimal, telephone) should be grouped in the same macro-zone',
  );
});

test('world-continent-renderer proximity queries and LRU chunk cache eviction work cleanly', async () => {
  const mod = await import(rendererUrl);

  const gacha = spec.portals.find((p) => p.id === 'gacha');
  const hitPortal = mod.findNearestPortal(gacha.xPct, gacha.yPct, spec);
  assert.equal(hitPortal?.item.id, 'gacha');

  const mirage = spec.secrets.find((s) => s.id === 'egg-mirage');
  const hitSecret = mod.findNearestSecret(mirage.xPct, mirage.yPct, spec);
  assert.equal(hitSecret?.item.id, 'egg-mirage');

  const firework = spec.devices.find((d) => d.id === 'dev-firework');
  const hitDevice = mod.findNearestDevice(firework.xPct, firework.yPct, spec);
  assert.equal(hitDevice?.item.id, 'dev-firework');

  const spacePortal = spec.portals.find((p) => p.id === 'brainwave');
  const spaceBiome = mod.findBiomeAt(spacePortal.xPct, spacePortal.yPct, spec);
  assert.equal(spaceBiome?.theme, 'space');

  const grass = spec.tallGrass[0];
  const grassPct = mod.worldToPercent(grass.x, grass.y, spec);
  assert.ok(mod.isInTallGrass(grassPct.x, grassPct.y, spec));

  // Verify LRU eviction zeroes evicted canvas dimensions
  const cache = mod.createChunkCache(4);
  const canvases = [];
  for (let i = 0; i < 6; i++) {
    const fake = { width: 512, height: 512 };
    canvases.push(fake);
    cache.set(`c:${i}`, fake);
  }
  assert.equal(cache.size, 4);
  assert.equal(canvases[0].width, 0);
  assert.equal(canvases[1].height, 0);
  assert.equal(canvases[5].width, 512);
  cache.clear();
  assert.equal(cache.size, 0);
  assert.equal(canvases[5].width, 0);
});

test('computeSceneCamera supports 9600x6600 continent mode across desktop, 4K, and mobile', async () => {
  const { computeSceneCamera, CONTINENT_WORLD } = await import(cameraUrl);
  for (const [vw, vh] of [
    [1920, 1080],
    [3840, 2160],
    [390, 844],
  ]) {
    const cam = computeSceneCamera({
      viewportW: vw,
      viewportH: vh,
      expanded: false,
      continent: true,
      focusX: 36.67,
      focusY: 49.17,
      dpr: 2,
    });
    assert.equal(cam.worldW, CONTINENT_WORLD.width);
    assert.equal(cam.worldH, CONTINENT_WORLD.height);
    assert.equal(cam.panning, true);
    const expectedCenterX = (36.67 / 100) * cam.worldW - cam.visWorldW / 2;
    const expectedCenterY = (49.17 / 100) * cam.worldH - cam.visWorldH / 2;
    assert.ok(Math.abs(cam.camX - expectedCenterX) <= 2, 'Character X must stay centered');
    assert.ok(Math.abs(cam.camY - expectedCenterY) <= 2, 'Character Y must stay centered');
  }
});

test('continent collision boxes block ocean, river, fountain, and buildings while keeping bridges, plaza, and portal entries walkable', async () => {
  const spec = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'public', 'shared', 'world-continent.json'), 'utf8'),
  );
  const colUrl = pathToFileURL(
    path.join(__dirname, '..', 'frontend', 'src', 'services', 'world-continent-collision.js'),
  ).href;
  const renUrl = pathToFileURL(
    path.join(__dirname, '..', 'frontend', 'src', 'services', 'world-continent-renderer.js'),
  ).href;
  const col = await import(colUrl);
  const ren = await import(renUrl);

  const fountainHit = col.checkContinentPointWorld(spec.plaza.x, spec.plaza.y, spec);
  assert.equal(fountainHit.walkable, false);
  assert.equal(fountainHit.reason, 'fountain');
  assert.equal(col.isWalkableWorld(spec.plaza.x, spec.plaza.y + 132, spec), true);

  for (const p of spec.portals) {
    const wall = col.checkContinentPointWorld(p.x, p.y - 12, spec);
    assert.equal(wall.walkable, false, `portal ${p.id} building center must block`);
    assert.equal(wall.reason, 'building');
    const entryY = p.y + 100;
    assert.equal(
      col.isWalkableWorld(p.x, entryY, spec),
      true,
      `portal ${p.id} front entry must be walkable`,
    );
    const pct = ren.worldToPercent(p.x, entryY, spec);
    const near = ren.findNearestPortal(pct.x, pct.y, spec);
    assert.equal(near?.item?.id, p.id, `portal ${p.id} front entry must trigger [E] prompt`);
  }

  for (const br of spec.bridges) {
    const mx = (br.from[0] + br.to[0]) / 2;
    const my = (br.from[1] + br.to[1]) / 2;
    assert.equal(col.isWalkableWorld(br.from[0], br.from[1], spec), true);
    assert.equal(col.isWalkableWorld(mx, my, spec), true);
    assert.equal(col.isWalkableWorld(br.to[0], br.to[1], spec), true);
  }
  assert.equal(col.checkContinentPointWorld(400, 3000, spec).reason, 'ocean');
  assert.equal(col.checkContinentPointWorld(5490, 1320, spec).reason, 'river');

  const codenames = spec.portals.find((p) => p.id === 'codenames');
  const startPct = ren.worldToPercent(codenames.x, codenames.y + 115, spec);
  const roofPct = ren.worldToPercent(codenames.x, codenames.y - 10, spec);
  const stopRes = col.resolveContinentMove(startPct.x, startPct.y, roofPct.x, roofPct.y, spec);
  assert.equal(stopRes.collided, true);
  assert.equal(col.isWalkablePercent(stopRes.x, stopRes.y, spec), true);

  const diagPct = ren.worldToPercent(codenames.x + 140, codenames.y - 10, spec);
  const slideRes = col.resolveContinentMove(startPct.x, startPct.y, diagPct.x, diagPct.y, spec);
  assert.equal(slideRes.blocked, false);
  assert.ok(slideRes.x > startPct.x, 'expected smooth X wall-slide along building edge');
  assert.equal(col.isWalkablePercent(slideRes.x, slideRes.y, spec), true);

  const snapped = col.findNearestWalkablePercent(4, 50, spec);
  assert.equal(col.isWalkablePercent(snapped.x, snapped.y, spec), true);
});
