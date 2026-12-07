'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function loadCamera() {
  return import(
    pathToFileURL(path.join(__dirname, '../frontend/src/services/scene-camera.js')).href
  );
}

test('computeSceneCamera preserves isotropic scale across desktop, 4K, ultrawide, and mobile viewports', async () => {
  const { computeSceneCamera, STANDARD_WORLD, EXPANDED_WORLD } = await loadCamera();

  const cases = [
    { name: '1280x720 laptop', viewportW: 1280, viewportH: 720, expanded: true, dpr: 1 },
    { name: '3840x2160 4K', viewportW: 3840, viewportH: 2160, expanded: true, dpr: 2 },
    { name: '2560x1080 ultrawide', viewportW: 2560, viewportH: 1080, expanded: true, dpr: 1 },
    { name: '390x844 mobile portrait', viewportW: 390, viewportH: 844, expanded: false, dpr: 3 },
    { name: '844x390 mobile landscape', viewportW: 844, viewportH: 390, expanded: true, dpr: 3 },
  ];

  for (const c of cases) {
    const cam = computeSceneCamera({ ...c, focusX: 50, focusY: 50 });
    assert.ok(cam.scale > 0, c.name);
    // DPR must always be capped at <= 2 to protect 3x/4x mobile GPUs
    assert.ok(cam.dpr <= 2 && cam.dpr >= 1, `${c.name}: dpr=${cam.dpr}`);
    // World dimensions stay strictly 4:3 matching scene-path.js isotropic movement
    const expectedWorld = c.expanded ? EXPANDED_WORLD : STANDARD_WORLD;
    assert.equal(cam.worldW, expectedWorld.width, c.name);
    assert.equal(cam.worldH, expectedWorld.height, c.name);
    // Visible world area maps cleanly back to viewport
    assert.ok(Math.abs(cam.visWorldW * cam.scale - c.viewportW) < 0.01, c.name);
    assert.ok(Math.abs(cam.visWorldH * cam.scale - c.viewportH) < 0.01, c.name);
  }
});

test('expanded arena guarantees minimum 1280x720 world view and clamps camera within bounds', async () => {
  const { computeSceneCamera } = await loadCamera();

  const ultrawide = computeSceneCamera({
    viewportW: 2560,
    viewportH: 1080,
    expanded: true,
    focusX: 0,
    focusY: 0,
  });
  assert.ok(ultrawide.visWorldW >= 1279.9);
  assert.ok(ultrawide.visWorldH >= 719.9);
  assert.equal(ultrawide.camX, 0);
  assert.equal(ultrawide.camY, 0);
  assert.equal(ultrawide.panning, true);

  const bottomRight = computeSceneCamera({
    viewportW: 1280,
    viewportH: 720,
    expanded: true,
    focusX: 100,
    focusY: 100,
  });
  assert.ok(bottomRight.camX <= bottomRight.worldW - bottomRight.visWorldW + 1);
  assert.ok(bottomRight.camY <= bottomRight.worldH - bottomRight.visWorldH + 1);
});

test('narrow portrait mobile enables smooth self-follow panning in standard lobby', async () => {
  const { computeSceneCamera } = await loadCamera();
  const leftEdge = computeSceneCamera({
    viewportW: 390,
    viewportH: 844,
    expanded: false,
    focusX: 10,
    focusY: 50,
  });
  const rightEdge = computeSceneCamera({
    viewportW: 390,
    viewportH: 844,
    expanded: false,
    focusX: 90,
    focusY: 50,
  });
  assert.equal(leftEdge.panning, true);
  assert.ok(rightEdge.camX > leftEdge.camX);
});

test('clientToWorldPercent maps scaled/translated clicks back to exact 0..100 coordinates', async () => {
  const { computeSceneCamera, clientToWorldPercent } = await loadCamera();
  const cam = computeSceneCamera({
    viewportW: 1280,
    viewportH: 720,
    expanded: true,
    focusX: 60,
    focusY: 40,
  });
  const rect = {
    left: -cam.camX * cam.scale,
    top: -cam.camY * cam.scale,
    width: cam.worldW * cam.scale,
    height: cam.worldH * cam.scale,
  };
  // Click on the exact screen projection of world (60%, 40%)
  const screenX = (0.6 * cam.worldW - cam.camX) * cam.scale;
  const screenY = (0.4 * cam.worldH - cam.camY) * cam.scale;
  const result = clientToWorldPercent(screenX, screenY, rect);
  assert.ok(result);
  assert.ok(Math.abs(result.x - 60) < 0.001);
  assert.ok(Math.abs(result.y - 40) < 0.001);
});

test('FOV and HUD scale clamping enforces safe bounds', async () => {
  const { clampSceneFov, clampHudScale } = await loadCamera();
  assert.equal(clampSceneFov(0.1), 0.8);
  assert.equal(clampSceneFov(5), 1.3);
  assert.equal(clampSceneFov(NaN), 1);
  assert.equal(clampHudScale(0.2), 0.8);
  assert.equal(clampHudScale(3), 1.4);
  assert.equal(clampHudScale('bad'), 1);
});
