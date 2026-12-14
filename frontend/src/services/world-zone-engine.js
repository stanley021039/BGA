// Lazy-loaded 6-Zone Pokemon Emerald x Stardew Valley Overworld Engine
// Loads ONE high-res 16:9 Style-C pixel WebP map per zone (~100-328KB), prefetches neighbors on idle,
// enforces per-zone collision boxes with smooth X/Y wall-sliding, and renders living RPG overlays
// (door magic circles, active room counters, directional road/ferry exit signs, ambient motes, minimap).

const imageCache = new Map();
const imageListeners = new Set();

export function preloadZoneImage(zone) {
  if (!zone?.id || !zone?.image || typeof Image === 'undefined') return null;
  const existing = imageCache.get(zone.id);
  if (existing) return existing;
  const entry = { img: new Image(), loaded: false, error: false };
  entry.img.decoding = 'async';
  entry.img.onload = () => {
    entry.loaded = true;
    for (const fn of imageListeners) fn(zone.id);
  };
  entry.img.onerror = () => {
    entry.error = true;
  };
  entry.img.src = zone.image;
  imageCache.set(zone.id, entry);
  return entry;
}

export function prefetchAdjacentZones(zoneId, spec) {
  const zone = getZoneById(zoneId, spec);
  if (!zone) return;
  const load = () => {
    for (const ex of zone.exits || []) {
      const next = getZoneById(ex.toZone, spec);
      if (next) preloadZoneImage(next);
    }
  };
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(load, { timeout: 1800 });
  } else if (typeof setTimeout === 'function') {
    setTimeout(load, 400);
  }
}

export function getZoneById(zoneId, spec) {
  const zones = spec?.zones || [];
  return (
    zones.find((z) => z.id === zoneId) ||
    zones.find((z) => z.id === spec?.defaultZone) ||
    zones[0] ||
    null
  );
}

export function findPortalAcrossZones(portalId, spec) {
  for (const zone of spec?.zones || []) {
    const portal = (zone.portals || []).find((p) => p.id === portalId);
    if (portal) return { zone, portal };
  }
  return null;
}

export function getAllZonePortals(spec) {
  const out = [];
  for (const zone of spec?.zones || []) {
    for (const portal of zone.portals || []) {
      out.push({ ...portal, zoneId: zone.id, zoneName: zone.shortName || zone.name });
    }
  }
  return out;
}

// =========================================================================
// PER-ZONE COLLISION ENGINE (Buildings, Fountains, Water/Canals, Cliffs)
// =========================================================================
const PLAYER_PAD_X = 1.15;
const PLAYER_PAD_Y = 1.65;

function inRect(x, y, r, padX = 0, padY = 0) {
  return x >= r.minX - padX && x <= r.maxX + padX && y >= r.minY - padY && y <= r.maxY + padY;
}

export function getZoneCollisionShapes(zone) {
  const shapes = [];
  for (const p of zone?.portals || []) {
    if (p.wall) {
      shapes.push({ kind: 'rect', id: 'wall-' + p.id, reason: 'building', ...p.wall });
    }
  }
  for (const ob of zone?.obstacles || []) {
    shapes.push({ reason: ob.kind === 'circle' ? 'fountain' : 'terrain', ...ob });
  }
  return shapes;
}

export function checkZonePointPercent(xPct, yPct, zone) {
  if (!zone) return { walkable: true, reason: 'none' };
  if (!Number.isFinite(xPct) || !Number.isFinite(yPct)) {
    return { walkable: false, reason: 'bounds' };
  }
  if (xPct < 2.2 || xPct > 97.8 || yPct < 3.5 || yPct > 96.5) {
    return { walkable: false, reason: 'bounds' };
  }

  // 1. Solid building footprints & fountains ALWAYS block
  for (const p of zone.portals || []) {
    if (p.wall && inRect(xPct, yPct, p.wall, PLAYER_PAD_X, PLAYER_PAD_Y)) {
      return { walkable: false, reason: 'building', id: p.id };
    }
  }
  for (const ob of zone.obstacles || []) {
    if (ob.kind === 'circle') {
      const dx = (xPct - ob.xPct) / (ob.rPct + PLAYER_PAD_X);
      const dy = (yPct - ob.yPct) / (ob.rPct * 1.45 + PLAYER_PAD_Y);
      if (dx * dx + dy * dy <= 1) {
        return { walkable: false, reason: 'fountain', id: ob.id };
      }
    }
  }

  // 2. Explicit walkable corridors (bridges, roads, plazas, door pads, exit gates) override water/cliffs!
  for (const wz of zone.walkableZones || []) {
    if (inRect(xPct, yPct, wz, 0, 0)) return { walkable: true, reason: 'corridor' };
  }
  for (const p of zone.portals || []) {
    if (Math.hypot(xPct - p.doorXPct, (yPct - p.doorYPct) * 0.72) <= 5.5) {
      return { walkable: true, reason: 'door' };
    }
  }
  for (const ex of zone.exits || []) {
    if (Math.hypot(xPct - ex.xPct, (yPct - ex.yPct) * 0.72) <= (ex.radius || 6.5) + 1.5) {
      return { walkable: true, reason: 'exit' };
    }
  }

  // 3. Water canals, ocean bays, cliffs block outside walkable corridors
  for (const ob of zone.obstacles || []) {
    if (ob.kind === 'rect' && inRect(xPct, yPct, ob, PLAYER_PAD_X * 0.6, PLAYER_PAD_Y * 0.6)) {
      return { walkable: false, reason: 'terrain', id: ob.id };
    }
  }

  return { walkable: true, reason: 'ground' };
}

export function isWalkableInZone(xPct, yPct, zone) {
  return checkZonePointPercent(xPct, yPct, zone).walkable;
}

export function findNearestWalkableInZone(xPct, yPct, zone) {
  if (isWalkableInZone(xPct, yPct, zone)) return { x: xPct, y: yPct, snapped: false };
  const dirs = 16;
  for (let r = 1.5; r <= 28; r += 1.5) {
    for (let i = 0; i < dirs; i++) {
      const a = Math.PI / 2 + (i * Math.PI * 2) / dirs;
      const cx = Math.max(3, Math.min(97, xPct + Math.cos(a) * r));
      const cy = Math.max(4, Math.min(96, yPct + Math.sin(a) * r * 1.15));
      if (isWalkableInZone(cx, cy, zone)) {
        return { x: Number(cx.toFixed(2)), y: Number(cy.toFixed(2)), snapped: true };
      }
    }
  }
  return {
    x: zone?.spawn?.xPct ?? 50,
    y: zone?.spawn?.yPct ?? 60,
    snapped: true,
  };
}

function rayMarchZone(fx, fy, tx, ty, zone, stepPct = 0.75) {
  const dx = tx - fx;
  const dy = ty - fy;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.08) return { x: fx, y: fy, hit: null, moved: false };
  const steps = Math.max(1, Math.ceil(dist / stepPct));
  let lx = fx;
  let ly = fy;
  let hit = null;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const cx = fx + dx * t;
    const cy = fy + dy * t;
    const chk = checkZonePointPercent(cx, cy, zone);
    if (!chk.walkable) {
      hit = chk;
      break;
    }
    lx = cx;
    ly = cy;
  }
  return { x: lx, y: ly, hit, moved: Math.hypot(lx - fx, ly - fy) >= 0.15 };
}

export function resolveZoneMove(fx, fy, tx, ty, zone) {
  let sx = fx;
  let sy = fy;
  if (!isWalkableInZone(sx, sy, zone)) {
    const safe = findNearestWalkableInZone(sx, sy, zone);
    sx = safe.x;
    sy = safe.y;
  }
  const direct = rayMarchZone(sx, sy, tx, ty, zone);
  let x = direct.x;
  let y = direct.y;
  const hit = direct.hit;

  // Smooth X/Y wall-sliding when approaching building edges or shorelines diagonally
  if (hit && Math.hypot(tx - x, ty - y) > 0.4) {
    const slideX = rayMarchZone(x, y, tx, y, zone);
    const slideY = rayMarchZone(x, y, x, ty, zone);
    const dX = Math.hypot(slideX.x - x, slideX.y - y);
    const dY = Math.hypot(slideY.x - x, slideY.y - y);
    if (dX >= dY && dX >= 0.25) {
      x = slideX.x;
      y = slideX.y;
    } else if (dY >= 0.25) {
      x = slideY.x;
      y = slideY.y;
    }
  }

  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    blocked: Math.hypot(x - sx, y - sy) < 0.15,
    collided: !!hit,
    reason: hit?.reason || null,
  };
}

export function resolveZoneStep(fx, fy, dx, dy, zone, stepPct = 4.6) {
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  return resolveZoneMove(fx, fy, fx + nx * stepPct, fy + ny * stepPct * 1.45, zone);
}

// =========================================================================
// PROXIMITY QUERIES (Doors & Road/Ferry Transition Gates)
// =========================================================================
export function findNearestZonePortal(xPct, yPct, zone) {
  let best = null;
  let bestDist = Infinity;
  for (const p of zone?.portals || []) {
    const d = Math.hypot(xPct - p.doorXPct, (yPct - p.doorYPct) * 0.65);
    const limit = p.radius || 9.5;
    if (d <= limit && d < bestDist) {
      best = p;
      bestDist = d;
    }
  }
  return best ? { item: best, dist: bestDist } : null;
}

export function findNearestZoneExit(xPct, yPct, zone) {
  let best = null;
  let bestDist = Infinity;
  for (const ex of zone?.exits || []) {
    const d = Math.hypot(xPct - ex.xPct, (yPct - ex.yPct) * 0.65);
    const limit = ex.radius || 6.5;
    if (d <= limit && d < bestDist) {
      best = ex;
      bestDist = d;
    }
  }
  return best ? { item: best, dist: bestDist } : null;
}

// =========================================================================
// LIVING PIXEL-ZONE CANVAS RENDERER (Lazy-Loaded WebP + Interactive Overlays)
// =========================================================================
function drawPill(ctx, cx, cy, text, opts = {}) {
  const {
    bg = 'rgba(20, 22, 32, 0.86)',
    border = '#facc15',
    ink = '#faf5e8',
    fontSize = 15,
  } = opts;
  ctx.save();
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "Noto Sans TC", sans-serif`;
  const tw = ctx.measureText(text).width;
  const pw = tw + 20;
  const ph = fontSize + 12;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, ph / 2);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

export function createZoneRenderer(spec) {
  const worldW = spec?.world?.width || 2304;
  const worldH = spec?.world?.height || 1296;
  const motes = Array.from({ length: 34 }, (_, i) => ({
    x: ((i * 197) % 100) / 100,
    y: ((i * 313) % 100) / 100,
    spd: 0.008 + (i % 5) * 0.003,
    phase: i * 0.9,
    r: 2 + (i % 3),
  }));

  function renderFrame(ctx, camera, state = {}) {
    const zone = getZoneById(state.zoneId, spec);
    if (!zone || !camera) return;
    const entry = preloadZoneImage(zone);
    const dpr = camera.dpr || 1;
    const vw = camera.viewportW || 1280;
    const vh = camera.viewportH || 720;
    const t = state.tSec || 0;
    const reduced = !!state.reducedMotion;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = zone.theme === 'cyberpunk' ? '#121222' : '#1b3b42';
    ctx.fillRect(0, 0, vw, vh);

    const scaleX = camera.scale || vw / worldW;
    const scaleY = scaleX;
    ctx.save();
    ctx.translate(-camera.camX * scaleX, -camera.camY * scaleY);
    ctx.scale(scaleX, scaleY);

    // 1. Crisp full-scene Style-C 32-bit pixel WebP zone map
    if (entry?.loaded && entry.img.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(entry.img, 0, 0, worldW, worldH);
    } else {
      const grad = ctx.createLinearGradient(0, 0, worldW, worldH);
      grad.addColorStop(0, '#2a4a3c');
      grad.addColorStop(1, '#1c333b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, worldW, worldH);
    }

    // 2. Subtle pulsing door mats, active room magic circles & crisp landmark nameplates
    const activeRooms = state.activeRoomsByType || {};
    for (const p of zone.portals || []) {
      const dx = (p.doorXPct / 100) * worldW;
      const dy = (p.doorYPct / 100) * worldH;
      const lx = (p.xPct / 100) * worldW;
      const ly = (p.yPct / 100) * worldH;
      const rooms = activeRooms[p.gameType] || 0;
      const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3.2 + lx * 0.01);

      // Soft welcoming entrance circle on the ground in front of door
      ctx.save();
      ctx.fillStyle = p.accent || '#facc15';
      ctx.globalAlpha = rooms > 0 ? 0.26 + pulse * 0.14 : 0.14 + pulse * 0.06;
      ctx.beginPath();
      ctx.ellipse(dx, dy, 34 + pulse * 4, 18 + pulse * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.accent || '#facc15';
      ctx.globalAlpha = rooms > 0 ? 0.85 : 0.52;
      ctx.lineWidth = rooms > 0 ? 3 : 2;
      ctx.stroke();
      ctx.restore();

      const tag = `${p.icon || '🏰'} ${p.label}${rooms > 0 ? ` · ${rooms}桌` : ''}`;
      drawPill(ctx, lx, ly + 28, tag, {
        bg: rooms > 0 ? 'rgba(18, 42, 34, 0.92)' : 'rgba(20, 22, 30, 0.86)',
        border: p.accent || '#facc15',
        ink: '#fdf8ec',
        fontSize: 15,
      });
    }

    // 3. Animated Road / Bridge / Ferry Exit Signs (Stardew / Pokemon style!)
    for (const ex of zone.exits || []) {
      const exX = (ex.xPct / 100) * worldW;
      const exY = (ex.yPct / 100) * worldH;
      const bob = reduced ? 0 : Math.sin(t * 4 + exX * 0.02) * 5;

      ctx.save();
      const isFerry = ex.kind === 'ferry';
      const glowCol = isFerry ? '#38bdf8' : '#fde047';
      ctx.fillStyle = glowCol;
      ctx.globalAlpha = 0.22 + (reduced ? 0.1 : Math.abs(Math.sin(t * 2.5)) * 0.16);
      ctx.beginPath();
      ctx.ellipse(exX, exY, 44, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = glowCol;
      ctx.globalAlpha = 0.82;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      const offY = ex.direction === 'N' ? 28 : ex.direction === 'S' ? -30 : -32;
      const offX = ex.direction === 'W' ? 58 : ex.direction === 'E' ? -58 : 0;
      drawPill(ctx, exX + offX, exY + offY + bob, `${ex.icon} ${ex.label}`, {
        bg: isFerry ? 'rgba(14, 44, 66, 0.92)' : 'rgba(34, 28, 20, 0.9)',
        border: glowCol,
        ink: '#fffbeb',
        fontSize: 14,
      });
    }

    // 4. Gentle themed ambient particles (fireflies / embers / neon motes)
    if (!reduced) {
      const col =
        zone.theme === 'cyberpunk'
          ? '#67e8f9'
          : zone.theme === 'desert'
            ? '#fed7aa'
            : zone.theme === 'ocean'
              ? '#99f6e4'
              : '#fef08a';
      ctx.save();
      for (const m of motes) {
        const mx = ((m.x + t * m.spd * 0.5) % 1) * worldW;
        const my = ((m.y + Math.sin(t * 1.4 + m.phase) * 0.015 + 1) % 1) * worldH;
        const alpha = 0.2 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.8 + m.phase));
        ctx.fillStyle = col;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Optional ?debugCollision=1 box visualization
    if (
      typeof location !== 'undefined' &&
      new URLSearchParams(location.search).get('debugCollision') === '1'
    ) {
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.95)';
      ctx.lineWidth = 3;
      for (const sh of getZoneCollisionShapes(zone)) {
        if (sh.kind === 'circle') {
          ctx.beginPath();
          ctx.ellipse(
            (sh.xPct / 100) * worldW,
            (sh.yPct / 100) * worldH,
            (sh.rPct / 100) * worldW,
            ((sh.rPct * 1.45) / 100) * worldH,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
          ctx.stroke();
        } else {
          const rx = (sh.minX / 100) * worldW;
          const ry = (sh.minY / 100) * worldH;
          const rw = ((sh.maxX - sh.minX) / 100) * worldW;
          const rh = ((sh.maxY - sh.minY) / 100) * worldH;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        }
      }
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }

  function renderMinimapFrame(ctx, w, h, camera, state = {}) {
    const zone = getZoneById(state.zoneId, spec);
    if (!zone) return;
    const entry = preloadZoneImage(zone);
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    if (entry?.loaded && entry.img.naturalWidth > 0) {
      ctx.drawImage(entry.img, 0, 0, w, h);
      ctx.fillStyle = 'rgba(10, 14, 22, 0.16)';
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = '#1f363d';
      ctx.fillRect(0, 0, w, h);
    }

    // Road/ferry exit markers (bright cyan/gold diamonds)
    for (const ex of zone.exits || []) {
      const exX = (ex.xPct / 100) * w;
      const exY = (ex.yPct / 100) * h;
      ctx.fillStyle = ex.kind === 'ferry' ? '#38bdf8' : '#fde047';
      ctx.beginPath();
      ctx.arc(exX, exY, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Portal markers
    for (const p of zone.portals || []) {
      const px = (p.doorXPct / 100) * w;
      const py = (p.doorYPct / 100) * h;
      ctx.fillStyle = p.accent || '#facc15';
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#14141c';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Self & peer visitors
    for (const v of state.visitors || []) {
      const vx = (v.x / 100) * w;
      const vy = (v.y / 100) * h;
      const isSelf = v.id === state.selfId;
      ctx.fillStyle = isSelf ? '#fde047' : '#ffffff';
      ctx.beginPath();
      ctx.arc(vx, vy, isSelf ? 4.5 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#14141c';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Camera viewport rect
    if (camera && camera.worldW > 0) {
      ctx.strokeStyle = 'rgba(255, 250, 232, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        (camera.camX / camera.worldW) * w,
        (camera.camY / camera.worldH) * h,
        (camera.visWorldW / camera.worldW) * w,
        (camera.visWorldH / camera.worldH) * h,
      );
    }
    ctx.restore();
  }

  return {
    renderFrame,
    renderMinimapFrame,
    preloadZone: (zoneId) => {
      const z = getZoneById(zoneId, spec);
      if (z) {
        preloadZoneImage(z);
        prefetchAdjacentZones(z.id, spec);
      }
    },
    destroy: () => {},
  };
}
