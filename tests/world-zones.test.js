'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const specPath = path.join(root, 'public/shared/world-zones.json');
const roomContractPath = path.join(root, 'frontend/src/contracts/room.ts');
const engineUrl = pathToFileURL(path.join(root, 'frontend/src/services/world-zone-engine.js')).href;
const cameraUrl = pathToFileURL(path.join(root, 'frontend/src/services/scene-camera.js')).href;

const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));

function readRoomGameTypes() {
  const source = fs.readFileSync(roomContractPath, 'utf8');
  const match = source.match(/export const gameTypes = \[([\s\S]*?)\] as const;/);
  assert.ok(match, 'room.ts must declare gameTypes');
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

test('world-zones.json defines 6 connected 16:9 zones with WebP assets and 100% game coverage', () => {
  assert.equal(spec.zones.length, 6);
  assert.equal(spec.world.width, 2304);
  assert.equal(spec.world.height, 1296);

  const gameTypes = readRoomGameTypes();
  const portalGameTypes = new Set();
  const portalRoutes = new Set();
  const seenPortalIds = new Set();
  const zoneIds = new Set(spec.zones.map((z) => z.id));

  for (const z of spec.zones) {
    const imgFile = path.join(root, 'public', z.image.split('?')[0]);
    assert.ok(fs.existsSync(imgFile), `Missing zone WebP asset: ${z.image}`);
    const stat = fs.statSync(imgFile);
    assert.ok(
      stat.size > 100000 && stat.size < 1800000,
      `Zone WebP size out of budget: ${z.image}`,
    );
    assert.ok(z.exits.length >= 3, `Zone ${z.id} should connect to at least 3 exits`);
    for (const ex of z.exits) {
      assert.ok(
        zoneIds.has(ex.toZone),
        `Zone ${z.id} exit ${ex.id} points to unknown ${ex.toZone}`,
      );
    }
    for (const p of z.portals) {
      assert.ok(!seenPortalIds.has(p.id), `Duplicate portal id: ${p.id}`);
      seenPortalIds.add(p.id);
      if (p.gameType) portalGameTypes.add(p.gameType);
      if (p.route) portalRoutes.add(p.route);
    }
  }

  for (const gt of gameTypes) {
    assert.ok(portalGameTypes.has(gt), `Missing zone portal for gameType "${gt}"`);
  }
  for (const route of ['/market', '/arena', '/gacha', '/rules']) {
    assert.ok(portalRoutes.has(route), `Missing core facility route "${route}"`);
  }
});

test('world-zone-engine collision boxes block walls/fountain/water while keeping spawns, doors, and exits walkable & bounce-free', async () => {
  const eng = await import(engineUrl);

  for (const z of spec.zones) {
    const sp = eng.checkZonePointPercent(z.spawn.xPct, z.spawn.yPct, z);
    assert.equal(sp.walkable, true, `Zone ${z.id} spawn must be walkable (${sp.reason})`);

    for (const p of z.portals) {
      if (p.wall) {
        const cx = (p.wall.minX + p.wall.maxX) / 2;
        const cy = (p.wall.minY + p.wall.maxY) / 2;
        const hit = eng.checkZonePointPercent(cx, cy, z);
        assert.equal(hit.walkable, false, `Portal ${p.id} building center must block`);
        assert.equal(hit.reason, 'building');
      }
      const door = eng.checkZonePointPercent(p.doorXPct, p.doorYPct, z);
      assert.equal(door.walkable, true, `Portal ${p.id} door must be walkable`);
      const near = eng.findNearestZonePortal(p.doorXPct, p.doorYPct, z);
      assert.equal(near?.item?.id, p.id, `Portal ${p.id} door must trigger [E] prompt`);
    }

    for (const ex of z.exits) {
      const exChk = eng.checkZonePointPercent(ex.xPct, ex.yPct, z);
      assert.equal(exChk.walkable, true, `Exit ${ex.id} must be walkable`);
      const dest = eng.getZoneById(ex.toZone, spec);
      const arrChk = eng.checkZonePointPercent(ex.arriveXPct, ex.arriveYPct, dest);
      assert.equal(arrChk.walkable, true, `Exit ${ex.id} arrival in ${dest.id} must be walkable`);
      const bounce = eng.findNearestZoneExit(ex.arriveXPct, ex.arriveYPct, dest);
      assert.equal(bounce, null, `Exit ${ex.id} arrival must not bounce into reciprocal exit`);
    }
  }

  // Test central fountain blocking and smooth wall-sliding in plaza
  const plaza = eng.getZoneById('plaza', spec);
  assert.equal(eng.checkZonePointPercent(50, 51, plaza).reason, 'fountain');

  const codenames = plaza.portals.find((p) => p.id === 'codenames');
  const blockedMove = eng.resolveZoneMove(codenames.doorXPct, codenames.doorYPct, 22, 24, plaza);
  assert.equal(blockedMove.collided, true);
  assert.equal(eng.isWalkableInZone(blockedMove.x, blockedMove.y, plaza), true);

  const slideMove = eng.resolveZoneMove(codenames.doorXPct, codenames.doorYPct, 34, 24, plaza);
  assert.equal(slideMove.blocked, false);
  assert.ok(slideMove.x > codenames.doorXPct, 'Expected smooth X wall-slide along building edge');
  assert.equal(eng.isWalkableInZone(slideMove.x, slideMove.y, plaza), true);
});

test('computeSceneCamera supports 2304x1296 bounded zone mode cleanly', async () => {
  const { computeSceneCamera } = await import(cameraUrl);
  const cam = computeSceneCamera({
    viewportW: 1920,
    viewportH: 1080,
    expanded: false,
    continent: true,
    worldW: 2304,
    worldH: 1296,
    clampBounds: true,
    focusX: 5,
    focusY: 5,
    dpr: 1,
  });
  assert.equal(cam.worldW, 2304);
  assert.equal(cam.worldH, 1296);
  assert.ok(cam.camX >= 0, 'Bounded zone camera should clamp left edge at 0');
  assert.ok(cam.camY >= 0, 'Bounded zone camera should clamp top edge at 0');
});
