// Isotropic world camera and multi-resolution viewport projection for Lobby & Arena.
// Matches scene-path.js movement ratio (dx/12, dy/16 -> exact 4:3 isotropic space)
// using PokéSurvivor's baseScale = min(viewportW / VIEW_W, viewportH / MIN_VIEW_H).

export const STANDARD_WORLD = { width: 1280, height: 960 };
export const EXPANDED_WORLD = { width: 2560, height: 1920 };
export const EXPANDED_VIEW = { width: 1280, height: 720 };
export const CONTINENT_WORLD = { width: 9600, height: 6600 };
export const CONTINENT_VIEW = { width: 1440, height: 840 };
export const PORTRAIT_VIEW = { width: 760, height: 570 };

export const SCENE_FOV_MIN = 0.8;
export const SCENE_FOV_MAX = 1.3;
export const HUD_SCALE_MIN = 0.8;
export const HUD_SCALE_MAX = 1.4;

export function clampSceneFov(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.round(Math.min(SCENE_FOV_MAX, Math.max(SCENE_FOV_MIN, n)) * 20) / 20;
}

export function clampHudScale(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.round(Math.min(HUD_SCALE_MAX, Math.max(HUD_SCALE_MIN, n)) * 20) / 20;
}

function snapToPixelGrid(worldOffset, scale, dpr) {
  const factor = scale * dpr;
  if (!Number.isFinite(factor) || factor <= 0) return worldOffset;
  return Math.round(worldOffset * factor) / factor;
}

export function computeSceneCamera(input) {
  const viewportW = Math.max(1, Number(input.viewportW) || STANDARD_WORLD.width);
  const viewportH = Math.max(1, Number(input.viewportH) || STANDARD_WORLD.height);
  const dpr = Math.min(2, Math.max(1, Number(input.dpr) || 1));
  const fov = clampSceneFov(input.fov ?? 1);
  const isContinent = Boolean(input.continent) && !input.expanded;

  const customWorld =
    isContinent &&
    Number.isFinite(Number(input.worldW)) &&
    Number.isFinite(Number(input.worldH)) &&
    Number(input.worldW) > 0 &&
    Number(input.worldH) > 0;
  const worldW = input.expanded
    ? EXPANDED_WORLD.width
    : customWorld
      ? Number(input.worldW)
      : isContinent
        ? CONTINENT_WORLD.width
        : STANDARD_WORLD.width;
  const worldH = input.expanded
    ? EXPANDED_WORLD.height
    : customWorld
      ? Number(input.worldH)
      : isContinent
        ? CONTINENT_WORLD.height
        : STANDARD_WORLD.height;

  const isNarrowPortrait = !input.expanded && viewportW < 640 && viewportH > viewportW;
  const viewW = input.expanded
    ? EXPANDED_VIEW.width
    : isNarrowPortrait
      ? PORTRAIT_VIEW.width
      : isContinent
        ? CONTINENT_VIEW.width
        : STANDARD_WORLD.width;
  const minViewH = input.expanded
    ? EXPANDED_VIEW.height
    : isNarrowPortrait
      ? PORTRAIT_VIEW.height
      : isContinent
        ? CONTINENT_VIEW.height
        : STANDARD_WORLD.height;

  const rawScale = Math.min(viewportW / (viewW * fov), viewportH / (minViewH * fov));
  const scale = Math.max(0.1, rawScale);
  const visWorldW = viewportW / scale;
  const visWorldH = viewportH / scale;

  const rawFx = input.focusX === undefined || input.focusX === null ? 50 : Number(input.focusX);
  const rawFy = input.focusY === undefined || input.focusY === null ? 50 : Number(input.focusY);
  const focusPxX = (Math.max(0, Math.min(100, Number.isFinite(rawFx) ? rawFx : 50)) / 100) * worldW;
  const focusPxY = (Math.max(0, Math.min(100, Number.isFinite(rawFy) ? rawFy : 50)) / 100) * worldH;

  const clampToBounds = !isContinent || Boolean(input.clampBounds);
  const rawCamX = !clampToBounds
    ? focusPxX - visWorldW / 2
    : visWorldW >= worldW
      ? -(visWorldW - worldW) / 2
      : Math.max(0, Math.min(worldW - visWorldW, focusPxX - visWorldW / 2));
  const rawCamY = !clampToBounds
    ? focusPxY - visWorldH / 2
    : visWorldH >= worldH
      ? -(visWorldH - worldH) / 2
      : Math.max(0, Math.min(worldH - visWorldH, focusPxY - visWorldH / 2));

  const camX = snapToPixelGrid(rawCamX, scale, dpr);
  const camY = snapToPixelGrid(rawCamY, scale, dpr);
  const panning = visWorldW < worldW - 1 || visWorldH < worldH - 1;

  return {
    viewportW,
    viewportH,
    worldW,
    worldH,
    scale,
    dpr,
    visWorldW,
    visWorldH,
    camX,
    camY,
    panning,
    x: camX / worldW,
    y: camY / worldH,
  };
}

export function clientToWorldPercent(clientX, clientY, rect) {
  if (!rect.width || !rect.height) return null;
  if (
    clientX < rect.left ||
    clientX > rect.left + rect.width ||
    clientY < rect.top ||
    clientY > rect.top + rect.height
  )
    return null;
  return {
    x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
    y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
  };
}

export function worldTransformCss(camera) {
  return `scale(${camera.scale}) translate3d(${-camera.camX}px, ${-camera.camY}px, 0)`;
}
