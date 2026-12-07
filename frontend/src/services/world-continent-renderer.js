// 32-bit HD-2D OASIS x Hoenn RPG Continent renderer with 512x512 LRU chunk cache
// (inspired by PokéSurvivor chunk lifecycle: cap 48 chunks, zero width/height on eviction).

export const DEFAULT_CHUNK_SIZE = 512;
export const DEFAULT_MAX_CHUNKS = 48;

export function percentToWorld(xPct, yPct, spec) {
  const width = spec?.world?.width || 6400;
  const height = spec?.world?.height || 4400;
  const x = (Math.max(0, Math.min(100, Number(xPct) || 0)) / 100) * width;
  const y = (Math.max(0, Math.min(100, Number(yPct) || 0)) / 100) * height;
  return { x, y };
}

export function worldToScreen(x, y, camera) {
  if (!camera) return { x: 0, y: 0 };
  return {
    x: (x - camera.camX) * camera.scale,
    y: (y - camera.camY) * camera.scale,
  };
}

export function worldToPercent(x, y, spec) {
  const width = spec?.world?.width || 6400;
  const height = spec?.world?.height || 4400;
  return {
    x: Math.max(0, Math.min(100, (Number(x) / width) * 100)),
    y: Math.max(0, Math.min(100, (Number(y) / height) * 100)),
  };
}

export function findNearestSpot(xPct, yPct, items, spec, radiusPadding = 36) {
  if (!Array.isArray(items) || !items.length) return null;
  const pos = percentToWorld(xPct, yPct, spec);
  let best = null;
  let bestDist = Infinity;
  for (const item of items) {
    const dist = Math.hypot(pos.x - item.x, pos.y - item.y);
    const limit = (item.radius || 84) + radiusPadding;
    if (dist <= limit && dist < bestDist) {
      best = item;
      bestDist = dist;
    }
  }
  return best ? { item: best, dist: bestDist } : null;
}

export function findNearestPortal(xPct, yPct, spec, padding = 42) {
  return findNearestSpot(xPct, yPct, spec?.portals || [], spec, padding);
}

export function findNearestDevice(xPct, yPct, spec, padding = 28) {
  return findNearestSpot(xPct, yPct, spec?.devices || [], spec, padding);
}

export function findNearestSecret(xPct, yPct, spec, padding = 34) {
  return findNearestSpot(xPct, yPct, spec?.secrets || [], spec, padding);
}

export function findBiomeAt(xPct, yPct, spec) {
  const biomes = spec?.biomes || [];
  if (!biomes.length) return null;
  const pos = percentToWorld(xPct, yPct, spec);
  let best = null;
  let bestScore = Infinity;
  for (const biome of biomes) {
    const nx = (pos.x - biome.x) / Math.max(1, biome.rx || 300);
    const ny = (pos.y - biome.y) / Math.max(1, biome.ry || 220);
    const score = Math.hypot(nx, ny);
    if (score < bestScore) {
      bestScore = score;
      best = biome;
    }
  }
  return bestScore <= 1.45 ? best : null;
}

export function isInTallGrass(xPct, yPct, spec) {
  const patches = spec?.tallGrass || [];
  const pos = percentToWorld(xPct, yPct, spec);
  for (const patch of patches) {
    const nx = (pos.x - patch.x) / Math.max(1, patch.rx || 70);
    const ny = (pos.y - patch.y) / Math.max(1, patch.ry || 40);
    if (nx * nx + ny * ny <= 1) return patch;
  }
  return null;
}

export function createChunkCache(maxChunks = DEFAULT_MAX_CHUNKS) {
  const limit = Math.max(4, Math.floor(Number(maxChunks) || DEFAULT_MAX_CHUNKS));
  const map = new Map();
  return {
    get size() {
      return map.size;
    },
    get(key) {
      if (!map.has(key)) return null;
      const value = map.get(key);
      map.delete(key);
      map.set(key, value);
      return value;
    },
    set(key, canvas) {
      if (map.has(key)) map.delete(key);
      map.set(key, canvas);
      while (map.size > limit) {
        const oldestKey = map.keys().next().value;
        const evicted = map.get(oldestKey);
        map.delete(oldestKey);
        if (evicted && typeof evicted === 'object') {
          evicted.width = 0;
          evicted.height = 0;
        }
      }
      return canvas;
    },
    clear() {
      for (const canvas of map.values()) {
        if (canvas && typeof canvas === 'object') {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
      map.clear();
    },
  };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function polyCenter(pts) {
  let sx = 0;
  let sy = 0;
  for (const [x, y] of pts) {
    sx += x;
    sy += y;
  }
  return [sx / Math.max(1, pts.length), sy / Math.max(1, pts.length)];
}

function traceSmoothPoly(ctx, pts, cx, cy, scale = 1, offY = 0) {
  const mapped = pts.map(([x, y]) => [cx + (x - cx) * scale, cy + (y - cy) * scale + offY]);
  ctx.beginPath();
  for (let i = 0; i < mapped.length; i++) {
    const p0 = mapped[i];
    const p1 = mapped[(i + 1) % mapped.length];
    const mx = (p0[0] + p1[0]) / 2;
    const my = (p0[1] + p1[1]) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.quadraticCurveTo(p0[0], p0[1], mx, my);
  }
  ctx.closePath();
}

function traceMiniIsland(ctx, cx, cy, rx, ry, seed) {
  const rand = mulberry32(seed);
  const pts = [];
  for (let i = 0; i < 11; i++) {
    const ang = (i / 11) * Math.PI * 2;
    const jitter = 0.78 + rand() * 0.38;
    pts.push([cx + Math.cos(ang) * rx * jitter, cy + Math.sin(ang) * ry * jitter]);
  }
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % pts.length];
    const mx = (p0[0] + p1[0]) / 2;
    const my = (p0[1] + p1[1]) / 2;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.quadraticCurveTo(p0[0], p0[1], mx, my);
  }
  ctx.closePath();
}

const LAMP_POSTS = [
  [2880, 1920],
  [2860, 1480],
  [2440, 2060],
  [3300, 1940],
  [3010, 2680],
  [3760, 2220],
  [4180, 1800],
  [5020, 1680],
  [1040, 3660],
  [4840, 3260],
  [4260, 3360],
  [3140, 3040],
];

function drawTree(ctx, x, y, style = 'oak', sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  if (style === 'cactus') {
    ctx.fillStyle = 'rgba(20,12,8,0.32)';
    ctx.beginPath();
    ctx.ellipse(4, 4, 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d6a36';
    ctx.fillRect(-4, -22, 8, 24);
    ctx.fillStyle = '#4ea352';
    ctx.fillRect(-4, -22, 4, 22);
    ctx.fillStyle = '#2d6a36';
    ctx.fillRect(-12, -16, 8, 4);
    ctx.fillRect(-12, -24, 4, 10);
    ctx.fillRect(4, -18, 8, 4);
    ctx.fillRect(8, -28, 4, 12);
    ctx.restore();
    return;
  }
  ctx.fillStyle = 'rgba(8,18,20,0.34)';
  ctx.beginPath();
  ctx.ellipse(6, 6, 20, 10, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5c381f';
  ctx.fillRect(-5, -10, 10, 16);
  ctx.fillStyle = '#855330';
  ctx.fillRect(-5, -10, 4, 14);
  if (style === 'pine') {
    const tiers = [
      [-18, -10, 36, 16, '#133d2e', '#1e5c44'],
      [-14, -22, 28, 14, '#194f3a', '#2b7a58'],
      [-10, -32, 20, 12, '#23664a', '#48a878'],
    ];
    for (const [lx, ly, lw, lh, dark, hi] of tiers) {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(0, ly - lh * 0.7);
      ctx.lineTo(lx + lw, ly + lh * 0.5);
      ctx.lineTo(lx, ly + lh * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.moveTo(0, ly - lh * 0.7);
      ctx.lineTo(0, ly + lh * 0.45);
      ctx.lineTo(lx + 2, ly + lh * 0.45);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#18502c';
    ctx.beginPath();
    ctx.arc(-8, -18, 17, 0, Math.PI * 2);
    ctx.arc(10, -16, 16, 0, Math.PI * 2);
    ctx.arc(0, -26, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#297a3e';
    ctx.beginPath();
    ctx.arc(-8, -22, 14, 0, Math.PI * 2);
    ctx.arc(6, -20, 13, 0, Math.PI * 2);
    ctx.arc(-2, -30, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#52b55c';
    ctx.beginPath();
    ctx.arc(-6, -28, 10, 0, Math.PI * 2);
    ctx.arc(4, -26, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a3ec87';
    ctx.beginPath();
    ctx.arc(-8, -32, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMountain(ctx, x, y, sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = 'rgba(8,16,24,0.28)';
  ctx.beginPath();
  ctx.ellipse(10, 6, 48, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9c8364';
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(-48, 6);
  ctx.lineTo(4, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#574636';
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(48, 6);
  ctx.lineTo(4, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e6dac3';
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(-14, -30);
  ctx.lineTo(-2, -24);
  ctx.lineTo(8, -30);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c4b49a';
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(14, -30);
  ctx.lineTo(8, -30);
  ctx.lineTo(-2, -24);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBuilding(ctx, x, y, opts) {
  const {
    w = 60,
    h = 44,
    roof = '#b8422b',
    roofHi = '#e87654',
    wall = '#f5ecd7',
    trim = '#6b4528',
    glow = '#fde68a',
    awning = null,
  } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(8,14,24,0.42)';
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 8, -h / 2 + 12, w + 4, h, 6);
  ctx.fill();
  ctx.fillStyle = wall;
  ctx.fillRect(-w / 2, -4, w, h / 2 + 4);
  ctx.fillStyle = '#b3a384';
  ctx.fillRect(-w / 2, h / 2 - 8, w, 8);
  ctx.fillStyle = trim;
  ctx.fillRect(-w / 2, -4, 5, h / 2 + 4);
  ctx.fillRect(w / 2 - 5, -4, 5, h / 2 + 4);
  const rg = ctx.createLinearGradient(0, -h / 2 - 8, 0, 4);
  rg.addColorStop(0, roofHi);
  rg.addColorStop(1, roof);
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 6, 0);
  ctx.lineTo(-w / 2 + 6, -h / 2 - 8);
  ctx.lineTo(w / 2 - 6, -h / 2 - 8);
  ctx.lineTo(w / 2 + 6, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(15,10,8,0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#4a2915';
  ctx.beginPath();
  ctx.roundRect(-8, h / 2 - 18, 16, 18, [8, 8, 0, 0]);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.fillRect(-w / 2 + 8, 4, 10, 10);
  ctx.fillRect(w / 2 - 18, 4, 10, 10);
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2 + 8, 4, 10, 10);
  ctx.strokeRect(w / 2 - 18, 4, 10, 10);
  if (awning) {
    ctx.fillStyle = awning;
    ctx.fillRect(-w / 2 + 4, -2, w - 8, 6);
  }
  ctx.restore();
}

function drawBlendedRoad(ctx, road) {
  const { from, ctrl, to, cFrom, cMid, cTo, edgeFrom, edgeTo, dash, dashCol } = road;
  const width = 26;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.quadraticCurveTo(ctrl[0], ctrl[1], to[0], to[1]);
  const eg = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
  eg.addColorStop(0, edgeFrom);
  eg.addColorStop(1, edgeTo);
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = eg;
  ctx.lineWidth = width + 26;
  ctx.stroke();
  ctx.globalAlpha = 0.56;
  ctx.strokeStyle = eg;
  ctx.lineWidth = width + 10;
  ctx.stroke();
  const rg = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
  rg.addColorStop(0, cFrom);
  if (cMid) rg.addColorStop(0.5, cMid);
  rg.addColorStop(1, cTo);
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = rg;
  ctx.lineWidth = width;
  ctx.stroke();
  if (dash && dashCol) {
    const dg = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
    dg.addColorStop(0, 'rgba(242,202,107,0.2)');
    dg.addColorStop(0.35, dashCol);
    dg.addColorStop(1, dashCol);
    ctx.globalAlpha = 0.82;
    ctx.strokeStyle = dg;
    ctx.lineWidth = 4;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawBridge(ctx, bridge) {
  const [x1, y1] = bridge.from;
  const [x2, y2] = bridge.to;
  const style = bridge.style || 'wood';
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);
  ctx.fillStyle = 'rgba(5,14,26,0.42)';
  ctx.fillRect(0, -10, len, 38);
  const dg = ctx.createLinearGradient(0, -16, 0, 16);
  if (style === 'cycle') {
    dg.addColorStop(0, '#64748b');
    dg.addColorStop(1, '#334155');
  } else if (style === 'space') {
    dg.addColorStop(0, '#4c1d95');
    dg.addColorStop(1, '#1e1b4b');
  } else if (style === 'cyber') {
    dg.addColorStop(0, '#1e1b4b');
    dg.addColorStop(1, '#09090b');
  } else if (style === 'city') {
    dg.addColorStop(0, '#475569');
    dg.addColorStop(1, '#1e293b');
  } else if (style === 'stone') {
    dg.addColorStop(0, '#d8c9a8');
    dg.addColorStop(1, '#9c8b6d');
  } else {
    dg.addColorStop(0, '#b87a42');
    dg.addColorStop(1, '#7a4920');
  }
  ctx.fillStyle = dg;
  ctx.fillRect(0, -16, len, 32);
  ctx.strokeStyle =
    style === 'space'
      ? '#c084fc'
      : style === 'cyber'
        ? '#22d3ee'
        : style === 'city'
          ? '#94a3b8'
          : style === 'stone'
            ? '#6e5e46'
            : '#4a2b12';
  ctx.lineWidth = 2;
  for (let x = 12; x < len; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, -16);
    ctx.lineTo(x, 16);
    ctx.stroke();
  }
  ctx.strokeStyle =
    style === 'space'
      ? '#7dd3fc'
      : style === 'cyber'
        ? '#e879f9'
        : style === 'cycle' || style === 'city'
          ? '#facc15'
          : style === 'stone'
            ? '#f5ebd4'
            : '#e0a96d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(len, -16);
  ctx.moveTo(0, 16);
  ctx.lineTo(len, 16);
  ctx.stroke();
  ctx.restore();
}

function drawPortalLandmark(ctx, p) {
  const { x, y, bld } = p;
  if (bld === 'shrine') {
    ctx.fillStyle = '#d6be8e';
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 96, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9e8456';
    ctx.lineWidth = 4;
    ctx.stroke();
    drawBuilding(ctx, x, y - 4, {
      w: 72,
      h: 52,
      roof: '#b87614',
      roofHi: '#fde047',
      wall: '#fff8e1',
      glow: '#fef08a',
    });
  } else if (bld === 'tavern') {
    drawBuilding(ctx, x, y, {
      w: 64,
      h: 44,
      roof: '#9a3412',
      roofHi: '#fb923c',
      wall: '#f5ebd6',
    });
  } else if (bld === 'library') {
    drawBuilding(ctx, x, y, {
      w: 64,
      h: 44,
      roof: '#1d4ed8',
      roofHi: '#60a5fa',
      wall: '#eef2ff',
      glow: '#bae6fd',
    });
  } else if (bld === 'gift') {
    drawBuilding(ctx, x, y, {
      w: 60,
      h: 44,
      roof: '#be185d',
      roofHi: '#f472b6',
      wall: '#fff5f7',
      awning: '#ec4899',
    });
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x - 4, y - 28, 8, 28);
  } else if (bld === 'majority') {
    drawBuilding(ctx, x, y, {
      w: 68,
      h: 44,
      roof: '#b91c1c',
      roofHi: '#3b82f6',
      wall: '#fffbeb',
      awning: '#ef4444',
    });
  } else if (bld === 'bluff') {
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.ellipse(x + 48, y + 12, 30, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.stroke();
    drawBuilding(ctx, x, y, {
      w: 60,
      h: 40,
      roof: '#7c2d12',
      roofHi: '#f59e0b',
      wall: '#fef3c7',
      awning: '#d97706',
    });
  } else if (bld === 'arena') {
    ctx.fillStyle = '#8f734d';
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 136, 88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dec9a4';
    ctx.beginPath();
    ctx.ellipse(x, y, 132, 84, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#785028';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#e8cf9e';
    ctx.beginPath();
    ctx.ellipse(x, y, 92, 56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f7a38';
    ctx.beginPath();
    ctx.arc(x - 48, y - 10, 14, 0, Math.PI * 2);
    ctx.arc(x + 48, y + 10, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.ellipse(x, y, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x - 76, y, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 76, y, 10, 0, Math.PI * 2);
    ctx.stroke();
  } else if (bld === 'thunder') {
    ctx.strokeStyle = '#24201d';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.ellipse(x, y, 160, 76, -0.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.ellipse(x, y, 160, 76, -0.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    drawBuilding(ctx, x, y - 10, {
      w: 60,
      h: 40,
      roof: '#c2410c',
      roofHi: '#fb923c',
      wall: '#d6b48c',
    });
  } else if (bld === 'track') {
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.ellipse(x, y, 160, 80, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, 170, 88, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y, 150, 72, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    drawBuilding(ctx, x, y - 8, {
      w: 60,
      h: 40,
      roof: '#047857',
      roofHi: '#34d399',
      wall: '#f8fafc',
    });
  } else if (bld === 'draw') {
    drawBuilding(ctx, x, y, {
      w: 68,
      h: 48,
      roof: '#0284c7',
      roofHi: '#38bdf8',
      wall: '#ffffff',
    });
  } else if (bld === 'crystal') {
    ctx.strokeStyle = 'rgba(192,132,252,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 78, 28, -0.22, 0, Math.PI * 2);
    ctx.stroke();
    drawBuilding(ctx, x, y, {
      w: 56,
      h: 46,
      roof: '#581c87',
      roofHi: '#c084fc',
      wall: '#1e1b4b',
      trim: '#38bdf8',
      glow: '#e879f9',
    });
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(x, y - 48);
    ctx.lineTo(x + 14, y - 24);
    ctx.lineTo(x - 14, y - 24);
    ctx.closePath();
    ctx.fill();
  } else if (bld === 'minimal') {
    drawBuilding(ctx, x, y, {
      w: 52,
      h: 40,
      roof: '#dc2626',
      roofHi: '#f87171',
      wall: '#ffffff',
    });
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x - 32, y + 12, 12, 0, Math.PI * 2);
    ctx.stroke();
  } else if (bld === 'mail') {
    drawBuilding(ctx, x, y, {
      w: 52,
      h: 40,
      roof: '#ca8a04',
      roofHi: '#fde047',
      wall: '#fffbeb',
    });
  } else if (bld === 'quacks') {
    drawBuilding(ctx, x, y - 48, {
      w: 68,
      h: 44,
      roof: '#6d28d9',
      roofHi: '#a78bfa',
      wall: '#e8dfc5',
    });
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x, y + 20, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(x, y + 20, 26, 0, Math.PI * 2);
    ctx.fill();
    for (const [c, dx, dy] of [
      ['#f8fafc', -60, 12],
      ['#f97316', 60, 12],
      ['#3b82f6', -52, 52],
      ['#eab308', 52, 52],
    ]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f3edda';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else if (bld === 'radar') {
    ctx.fillStyle = '#090f24';
    ctx.beginPath();
    ctx.roundRect(x - 108, y - 68, 216, 136, 22);
    ctx.fill();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 4;
    ctx.stroke();
    drawBuilding(ctx, x, y, {
      w: 72,
      h: 48,
      roof: '#0f766e',
      roofHi: '#22d3ee',
      wall: '#1e293b',
      trim: '#22d3ee',
      glow: '#4ade80',
    });
  } else if (bld === 'bar') {
    drawBuilding(ctx, x, y, {
      w: 72,
      h: 48,
      roof: '#831843',
      roofHi: '#f43f5e',
      wall: '#1e102b',
      trim: '#e879f9',
      glow: '#fde047',
      awning: '#ec4899',
    });
  } else if (bld === 'vinyl') {
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(x, y, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(34,211,238,0.45)';
    ctx.lineWidth = 2.5;
    for (const r of [54, 40]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#e3c478';
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
  } else if (bld === 'poker') {
    drawBuilding(ctx, x, y, {
      w: 80,
      h: 52,
      roof: '#047857',
      roofHi: '#34d399',
      wall: '#ecfdf5',
      awning: '#eab308',
    });
  } else if (bld === 'ceo') {
    ctx.fillStyle = 'rgba(8,14,24,0.48)';
    ctx.fillRect(x - 28, y - 48, 68, 84);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x - 32, y - 60, 64, 84);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.strokeRect(x - 32, y - 60, 64, 84);
    ctx.fillStyle = '#fde047';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillRect(x - 22 + c * 18, y - 48 + r * 16, 10, 8);
      }
    }
  } else if (bld === 'market') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x - 56, y - 44, 112, 88);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4;
    ctx.strokeRect(x - 56, y - 44, 112, 88);
    for (const [dx, dy, ch, up] of [
      [-40, 0, 30, true],
      [-18, -16, 44, true],
      [4, -4, 26, false],
      [26, -26, 48, true],
    ]) {
      ctx.fillStyle = up ? '#ef4444' : '#22c55e';
      ctx.fillRect(x + dx, y + dy, 12, ch);
    }
  } else if (bld === 'lighthouse') {
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(x - 96, y - 16, 192, 48);
    ctx.strokeStyle = '#4a2f18';
    ctx.lineWidth = 3;
    for (let px = x - 96; px <= x + 96; px += 20) {
      ctx.beginPath();
      ctx.moveTo(px, y - 16);
      ctx.lineTo(px, y + 32);
      ctx.stroke();
    }
    drawBuilding(ctx, x - 52, y - 36, {
      w: 48,
      h: 36,
      roof: '#334155',
      roofHi: '#64748b',
      wall: '#cbd5e1',
    });
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x - 16, y - 96, 32, 96);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x - 16, y - 80, 32, 14);
    ctx.fillRect(x - 16, y - 48, 32, 14);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 20, y - 104, 40, 10);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x - 12, y - 120, 24, 16);
  } else if (bld === 'coc') {
    ctx.strokeStyle = 'rgba(45,212,191,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 60, 0, Math.PI * 2);
    ctx.stroke();
    for (const [dx, dy] of [
      [-44, -36],
      [44, -36],
      [-44, 28],
      [44, 28],
    ]) {
      ctx.fillStyle = '#0f3636';
      ctx.fillRect(x + dx - 6, y + dy - 16, 16, 32);
      ctx.fillStyle = '#5eead4';
      ctx.fillRect(x + dx - 8, y + dy - 20, 14, 26);
    }
    ctx.fillStyle = '#2dd4bf';
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintLandmassBase(ctx, pts, opts = {}) {
  const { crater = null, theme = 'grassland' } = opts;
  const [cx, cy] = polyCenter(pts);
  if (theme === 'space') {
    traceSmoothPoly(ctx, pts, cx, cy, 1.12, 0);
    ctx.fillStyle = 'rgba(168,85,247,0.22)';
    ctx.fill();
    traceSmoothPoly(ctx, pts, cx, cy, 1.04, 18);
    ctx.fillStyle = 'rgba(7,4,24,0.68)';
    ctx.fill();
    traceSmoothPoly(ctx, pts, cx, cy, 1.0, 0);
    ctx.fillStyle = '#140b2e';
    ctx.fill();
    ctx.strokeStyle = 'rgba(192,132,252,0.72)';
    ctx.lineWidth = 5;
    ctx.stroke();
    return;
  }
  const turfColor =
    theme === 'cyberpunk'
      ? '#130b29'
      : theme === 'city'
        ? '#1e293b'
        : crater
          ? '#2a635e'
          : '#4d8f52';
  const rimColor =
    theme === 'cyberpunk'
      ? '#22d3ee'
      : theme === 'city'
        ? '#94a3b8'
        : crater
          ? '#cbd5e1'
          : '#e5ce96';

  traceSmoothPoly(ctx, pts, cx, cy, 1.07, 0);
  ctx.fillStyle = theme === 'cyberpunk' ? 'rgba(232,121,249,0.22)' : 'rgba(72,202,228,0.28)';
  ctx.fill();
  traceSmoothPoly(ctx, pts, cx, cy, 1.03, 0);
  ctx.fillStyle = 'rgba(202,240,248,0.28)';
  ctx.fill();
  traceSmoothPoly(ctx, pts, cx, cy, 1.01, 26);
  ctx.fillStyle = 'rgba(6,18,32,0.48)';
  ctx.fill();
  traceSmoothPoly(ctx, pts, cx, cy, 1.005, 16);
  ctx.fillStyle = theme === 'cyberpunk' || theme === 'city' ? '#1e293b' : '#5e432e';
  ctx.fill();
  traceSmoothPoly(ctx, pts, cx, cy, 1.005, 8);
  ctx.fillStyle = theme === 'cyberpunk' || theme === 'city' ? '#334155' : '#856244';
  ctx.fill();
  traceSmoothPoly(ctx, pts, cx, cy, 1.004, 0);
  ctx.fillStyle = rimColor;
  ctx.fill();
  traceSmoothPoly(ctx, pts, cx, cy, 0.96, 0);
  ctx.fillStyle = turfColor;
  ctx.fill();

  if (crater) {
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(crater.x, crater.y, crater.rx + 32, crater.ry + 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#134e4a';
    ctx.beginPath();
    ctx.ellipse(crater.x, crater.y, crater.rx + 8, crater.ry + 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0d6e6e';
    ctx.beginPath();
    ctx.ellipse(crater.x, crater.y, crater.rx - 8, crater.ry - 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintSoftBiome(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.scale(1, b.ry / Math.max(1, b.rx));
  const g = ctx.createRadialGradient(0, 0, b.rx * 0.14, 0, 0, b.rx);
  g.addColorStop(0, b.inner);
  g.addColorStop(0.62, b.mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, b.rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFeatheredStitchTile(ctx, biome, img) {
  if (!biome || !img || typeof document === 'undefined') return;
  const rad = Math.max(biome.rx || 260, biome.ry || 200);
  const size = Math.min(768, Math.round(rad * 2));
  const scratch = document.createElement('canvas');
  scratch.width = size;
  scratch.height = size;
  const sc = scratch.getContext('2d');
  if (!sc) return;
  const aspect = img.width / Math.max(1, img.height);
  let dw = size;
  let dh = size;
  let dx = 0;
  let dy = 0;
  if (aspect > 1) {
    dw = size * aspect;
    dx = -(dw - size) / 2;
  } else {
    dh = size / aspect;
    dy = -(dh - size) / 2;
  }
  sc.drawImage(img, dx, dy, dw, dh);
  sc.globalCompositeOperation = 'destination-in';
  const mg = sc.createRadialGradient(size / 2, size / 2, size * 0.22, size / 2, size / 2, size / 2);
  mg.addColorStop(0, 'rgba(0,0,0,1)');
  mg.addColorStop(0.72, 'rgba(0,0,0,0.92)');
  mg.addColorStop(1, 'rgba(0,0,0,0)');
  sc.fillStyle = mg;
  sc.fillRect(0, 0, size, size);
  ctx.drawImage(scratch, biome.x - rad, biome.y - rad, rad * 2, rad * 2);
  scratch.width = 0;
  scratch.height = 0;
}

function renderStaticWorldLayer(ctx, spec, stitchImages) {
  const W = spec.world.width;
  const H = spec.world.height;
  const rand = mulberry32(3022026);

  const og = ctx.createLinearGradient(0, 0, W, H);
  og.addColorStop(0, '#1c6d91');
  og.addColorStop(0.55, '#14537a');
  og.addColorStop(1, '#092a47');
  ctx.fillStyle = og;
  ctx.fillRect(0, 0, W, H);

  // NW Outer Space Nebula Rift (OASIS Space Sector)
  const sg = ctx.createRadialGradient(980, 820, 80, 980, 820, 980);
  sg.addColorStop(0, 'rgba(13, 8, 42, 0.96)');
  sg.addColorStop(0.52, 'rgba(30, 16, 72, 0.88)');
  sg.addColorStop(0.82, 'rgba(76, 29, 149, 0.35)');
  sg.addColorStop(1, 'rgba(13, 8, 42, 0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, 2100, 1850);

  for (let i = 0; i < 150; i++) {
    const sx = rand() * 1850;
    const sy = rand() * 1600;
    if (Math.hypot(sx - 980, sy - 820) > 880) continue;
    ctx.fillStyle = i % 5 === 0 ? '#c084fc' : i % 3 === 0 ? '#7dd3fc' : '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.8 + rand() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(620, 620);
  ctx.fillStyle = '#a855f7';
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e879f9';
  ctx.beginPath();
  ctx.arc(-12, -12, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(253,224,71,0.75)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(0, 6, 94, 24, -0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  for (const [tx, ty, rx, ry] of [
    [4680, 2320, 210, 120],
    [5620, 2960, 240, 130],
    [4520, 3860, 195, 110],
    [3460, 4120, 230, 105],
  ]) {
    ctx.fillStyle = 'rgba(7,25,52,0.55)';
    ctx.beginPath();
    ctx.ellipse(tx, ty, rx, ry, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56,189,248,0.22)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  for (let i = 0; i < 360; i++) {
    const wx = rand() * W;
    const wy = rand() * H;
    if (Math.hypot(wx - 980, wy - 820) < 760) continue;
    ctx.strokeStyle = 'rgba(186,230,253,0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(wx, wy, 14 + rand() * 18, 0.25, 1.3);
    ctx.stroke();
  }

  for (const [ix, iy, rx, ry, sd] of [
    [1560, 3860, 64, 34, 11],
    [2560, 3780, 56, 32, 12],
    [4920, 1180, 60, 36, 13],
    [5940, 1040, 64, 36, 14],
    [4860, 4160, 68, 38, 15],
    [480, 2860, 54, 32, 16],
  ]) {
    traceMiniIsland(ctx, ix, iy, rx + 22, ry + 16, sd);
    ctx.fillStyle = 'rgba(72,202,228,0.28)';
    ctx.fill();
    traceMiniIsland(ctx, ix, iy + 10, rx, ry, sd);
    ctx.fillStyle = '#5c4430';
    ctx.fill();
    traceMiniIsland(ctx, ix, iy, rx, ry, sd);
    ctx.fillStyle = '#e3ca92';
    ctx.fill();
    traceMiniIsland(ctx, ix, iy - 2, rx * 0.72, ry * 0.72, sd);
    ctx.fillStyle = '#4c9452';
    ctx.fill();
  }

  paintLandmassBase(ctx, spec.mainland, { theme: 'grassland' });
  for (const isl of spec.islands || []) {
    paintLandmassBase(ctx, isl.pts, { crater: isl.crater || null, theme: isl.theme || 'ocean' });
  }

  const [mcx, mcy] = polyCenter(spec.mainland);
  ctx.save();
  traceSmoothPoly(ctx, spec.mainland, mcx, mcy, 0.962, 0);
  ctx.clip();

  for (const b of spec.biomes || []) {
    if (b.theme === 'ocean' || b.id === 'music' || b.id === 'space') continue;
    paintSoftBiome(ctx, b);
  }

  // Sketchbook graph-paper valley
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(1320, 2120, 740, 560, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(56,189,248,0.22)';
  ctx.lineWidth = 2;
  for (let x = 560; x <= 2080; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, 1540);
    ctx.lineTo(x, 2700);
    ctx.stroke();
  }
  for (let y = 1540; y <= 2700; y += 44) {
    ctx.beginPath();
    ctx.moveTo(560, y);
    ctx.lineTo(2080, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(244,63,94,0.34)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(920, 1540);
  ctx.lineTo(920, 2700);
  ctx.stroke();
  ctx.restore();

  // Desert sand dune contours
  ctx.strokeStyle = 'rgba(124,45,18,0.22)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 30; i++) {
    const dx = 1650 + rand() * 2350;
    const dy = 360 + rand() * 780;
    ctx.beginPath();
    ctx.arc(dx, dy, 42 + rand() * 54, 0.3, 1.8);
    ctx.stroke();
  }

  // Metropolis City Avenue Grid
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(3580, 2900, 680, 480, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(250,204,21,0.16)';
  ctx.lineWidth = 2;
  for (let x = 2900; x <= 4260; x += 56) {
    ctx.beginPath();
    ctx.moveTo(x, 2400);
    ctx.lineTo(x, 3400);
    ctx.stroke();
  }
  for (let y = 2400; y <= 3400; y += 56) {
    ctx.beginPath();
    ctx.moveTo(2900, y);
    ctx.lineTo(4260, y);
    ctx.stroke();
  }
  ctx.restore();

  // Cyberpunk Neon Circuit Grid (East Cliff)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(4540, 1820, 520, 360, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(34,211,238,0.26)';
  ctx.lineWidth = 2;
  for (let x = 4020; x <= 5060; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, 1460);
    ctx.lineTo(x, 2180);
    ctx.stroke();
  }
  for (let y = 1460; y <= 2180; y += 44) {
    ctx.beginPath();
    ctx.moveTo(4020, y);
    ctx.lineTo(5060, y);
    ctx.stroke();
  }
  ctx.restore();

  if (stitchImages && stitchImages.size) {
    for (const b of spec.biomes || []) {
      const img = stitchImages.get(b.id);
      if (img && !['trpg', 'coc', 'music', 'space'].includes(b.id)) {
        drawFeatheredStitchTile(ctx, b, img);
      }
    }
  }

  // Winding 119 Hoenn River
  ctx.fillStyle = '#1b648a';
  ctx.beginPath();
  ctx.ellipse(3660, 880, 62, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38a3cc';
  ctx.beginPath();
  ctx.ellipse(3660, 880, 44, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(3660, 900);
  ctx.bezierCurveTo(3440, 1520, 2940, 1660, 2580, 2920);
  ctx.strokeStyle = 'rgba(229,206,150,0.52)';
  ctx.lineWidth = 54;
  ctx.stroke();
  ctx.strokeStyle = '#1b648a';
  ctx.lineWidth = 38;
  ctx.stroke();
  ctx.strokeStyle = '#38a3cc';
  ctx.lineWidth = 24;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(218,247,255,0.5)';
  ctx.lineWidth = 5;
  ctx.setLineDash([18, 22]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  for (const road of spec.roads || []) {
    if (road.from[0] > 5100) continue;
    drawBlendedRoad(ctx, road);
  }

  for (const g of spec.tallGrass || []) {
    ctx.fillStyle = 'rgba(16,72,40,0.48)';
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, g.rx, g.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let k = 0; k < 24; k++) {
      const ang = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand());
      const gx = g.x + Math.cos(ang) * g.rx * 0.85 * rr;
      const gy = g.y + Math.sin(ang) * g.ry * 0.85 * rr;
      ctx.strokeStyle = k % 2 === 0 ? '#15803d' : '#4ade80';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(gx, gy + 6);
      ctx.lineTo(gx - 6, gy - 10);
      ctx.moveTo(gx, gy + 6);
      ctx.lineTo(gx + 6, gy - 10);
      ctx.stroke();
    }
  }

  // Northern Hoenn Volcanic Mountain Chain
  for (const [mx, my, sc] of [
    [3220, 560, 1.35],
    [3320, 490, 1.1],
    [4080, 580, 1.25],
    [4180, 660, 1.05],
    [3660, 820, 1.25],
    [2320, 540, 1.1],
    [2440, 500, 0.95],
  ]) {
    drawMountain(ctx, mx, my, sc);
  }

  // Spacious Mainland Flora (generous clearings around all landmarks!)
  const avoidSpots = [...(spec.portals || []), ...(spec.devices || []), ...(spec.secrets || [])];
  for (let i = 0; i < 320; i++) {
    const tx = 500 + rand() * 4400;
    const ty = 420 + rand() * 3100;
    let skip = false;
    for (const s of avoidSpots) {
      if (Math.hypot(tx - s.x, ty - s.y) < (s.radius || 96) + 150) {
        skip = true;
        break;
      }
    }
    if (skip) continue;
    if ((spec.tallGrass || []).some((g) => Math.hypot(tx - g.x, ty - g.y) < 110)) continue;
    if (tx > 3000 && ty > 2350) continue; // Keep Metropolis City clean
    if (tx > 4100 && ty > 1450 && ty < 2250) continue; // Keep Cyber Cliff clean
    if (tx < 1850 && ty > 1520 && ty < 2680) continue; // Keep Sketchbook Paper clean
    const sc = 0.9 + rand() * 0.35;
    if (tx > 1700 && tx < 3400 && ty < 1200) {
      if (rand() < 0.4) drawTree(ctx, tx, ty, 'cactus', sc);
    } else if (tx < 1800 && ty > 2700) {
      drawTree(ctx, tx, ty, 'pine', sc);
    } else {
      drawTree(ctx, tx, ty, rand() < 0.3 ? 'pine' : 'oak', sc);
    }
  }

  // Windmill tower
  ctx.fillStyle = 'rgba(6,14,22,0.38)';
  ctx.beginPath();
  ctx.ellipse(3140, 1848, 30, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e7dcc4';
  ctx.beginPath();
  ctx.moveTo(3118, 1844);
  ctx.lineTo(3126, 1780);
  ctx.lineTo(3154, 1780);
  ctx.lineTo(3162, 1844);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#785028';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#b8422b';
  ctx.beginPath();
  ctx.arc(3140, 1780, 18, Math.PI, 0);
  ctx.fill();

  // Secret Treehouse Base on 119 riverbank (3580, 1220)
  ctx.save();
  ctx.translate(3580, 1220);
  ctx.fillStyle = 'rgba(6,16,20,0.4)';
  ctx.beginPath();
  ctx.ellipse(6, 24, 48, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4226';
  ctx.fillRect(-20, -8, 40, 32);
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(0, 12, 10, Math.PI, 0);
  ctx.lineTo(10, 24);
  ctx.lineTo(-10, 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(-14, 26, 28, 8);
  ctx.fillStyle = '#15803d';
  for (const [cx, cy, r] of [
    [-28, -16, 28],
    [28, -16, 28],
    [0, -32, 34],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#4ade80';
  for (const [cx, cy, r] of [
    [-12, -34, 16],
    [14, -24, 14],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.restore();

  // Island Interiors
  for (const isl of spec.islands || []) {
    const [icx, icy] = polyCenter(isl.pts);
    ctx.save();
    traceSmoothPoly(ctx, isl.pts, icx, icy, 0.96, 0);
    ctx.clip();
    if (isl.theme === 'cyberpunk') {
      ctx.strokeStyle = 'rgba(232,121,249,0.26)';
      ctx.lineWidth = 2;
      for (let x = 5060; x <= 6160; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 1220);
        ctx.lineTo(x, 2720);
        ctx.stroke();
      }
      for (let y = 1220; y <= 2720; y += 48) {
        ctx.beginPath();
        ctx.moveTo(5060, y);
        ctx.lineTo(6160, y);
        ctx.stroke();
      }
      for (const road of spec.roads || []) {
        if (road.from[0] > 5100) drawBlendedRoad(ctx, road);
      }
      if (stitchImages?.has('music')) {
        drawFeatheredStitchTile(
          ctx,
          spec.biomes.find((b) => b.id === 'music'),
          stitchImages.get('music'),
        );
      }
    } else if (isl.theme === 'city') {
      ctx.strokeStyle = 'rgba(250,204,21,0.2)';
      ctx.lineWidth = 2;
      for (let x = 3500; x <= 4960; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 2600);
        ctx.lineTo(x, 4020);
        ctx.stroke();
      }
      for (let y = 2600; y <= 4020; y += 48) {
        ctx.beginPath();
        ctx.moveTo(3500, y);
        ctx.lineTo(4960, y);
        ctx.stroke();
      }
    } else if (isl.theme === 'space') {
      for (let i = 0; i < 64; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#e879f9' : '#7dd3fc';
        ctx.beginPath();
        ctx.arc(820 + rand() * 700, 620 + rand() * 580, 2 + rand() * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stitchImages?.has('space')) {
        drawFeatheredStitchTile(
          ctx,
          spec.biomes.find((b) => b.id === 'space'),
          stitchImages.get('space'),
        );
      }
    } else if (isl.id === 'isl-trpg' && stitchImages?.has('trpg')) {
      drawFeatheredStitchTile(
        ctx,
        spec.biomes.find((b) => b.id === 'trpg'),
        stitchImages.get('trpg'),
      );
    } else if (isl.id === 'isl-coc' && stitchImages?.has('coc')) {
      drawFeatheredStitchTile(
        ctx,
        spec.biomes.find((b) => b.id === 'coc'),
        stitchImages.get('coc'),
      );
    }
    ctx.restore();
  }

  for (const bridge of spec.bridges || []) drawBridge(ctx, bridge);

  for (const p of spec.portals || []) {
    if (!stitchImages?.has(p.biome)) drawPortalLandmark(ctx, p);
  }

  for (const [lx, ly] of LAMP_POSTS) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(lx - 3, ly - 20, 6, 24);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(lx - 6, ly - 24, 12, 6);
  }

  // Abandoned Ship (2060, 3940)
  ctx.save();
  ctx.translate(2060, 3940);
  ctx.rotate(-0.18);
  ctx.strokeStyle = 'rgba(202,240,248,0.45)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 6, 60, 26, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#5c3422';
  ctx.beginPath();
  ctx.moveTo(-52, -10);
  ctx.lineTo(40, -16);
  ctx.lineTo(56, 2);
  ctx.lineTo(36, 18);
  ctx.lineTo(-44, 14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#a86442';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-20, -12, 32, 16);
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(30, -32);
  ctx.stroke();
  ctx.restore();

  // Sealed Braille Chamber (3040, 4040)
  traceMiniIsland(ctx, 3040, 4040, 72, 44, 95);
  ctx.fillStyle = 'rgba(72,202,228,0.28)';
  ctx.fill();
  traceMiniIsland(ctx, 3040, 4040, 52, 32, 95);
  ctx.fillStyle = '#64748b';
  ctx.fill();
  ctx.save();
  ctx.translate(3040, 4040);
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(0, -6, 30, Math.PI, 0);
  ctx.lineTo(30, 20);
  ctx.lineTo(-30, 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.arc(0, 4, 16, Math.PI, 0);
  ctx.lineTo(16, 20);
  ctx.lineTo(-16, 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  for (const [bx, by] of [
    [-10, -18],
    [0, -18],
    [10, -18],
    [-10, -10],
    [0, -10],
    [10, -10],
  ]) {
    ctx.beginPath();
    ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Cracked Sky Pillar (5840, 3920)
  traceMiniIsland(ctx, 5840, 3920, 68, 44, 91);
  ctx.fillStyle = 'rgba(72,202,228,0.3)';
  ctx.fill();
  traceMiniIsland(ctx, 5840, 3920, 48, 30, 91);
  ctx.fillStyle = '#94a3b8';
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.fillRect(5816, 3864, 48, 60);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(5824, 3840, 32, 32);
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.arc(5840, 3840, 14, 0, Math.PI * 2);
  ctx.fill();

  // Shoal Shell Cove (5420, 740)
  traceMiniIsland(ctx, 5420, 740, 68, 44, 92);
  ctx.fillStyle = 'rgba(125,211,252,0.34)';
  ctx.fill();
  traceMiniIsland(ctx, 5420, 740, 48, 30, 92);
  ctx.fillStyle = '#f5ebd4';
  ctx.fill();
  for (const [c, sx, sy] of [
    ['#f472b6', 5404, 734],
    ['#38bdf8', 5434, 730],
    ['#c084fc', 5424, 752],
  ]) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(sx, sy, 6.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#92400e';
  ctx.fillRect(5412, 738, 14, 10);

  // 4 Corner Expansion Islands
  const expSeeds = [71, 72, 73, 74];
  (spec.expansions || []).forEach((z, idx) => {
    traceMiniIsland(ctx, z.x, z.y, 120, 80, expSeeds[idx % 4]);
    ctx.fillStyle = z.theme === 'space' ? 'rgba(192,132,252,0.22)' : 'rgba(72,202,228,0.2)';
    ctx.fill();
    traceMiniIsland(ctx, z.x, z.y, 92, 64, expSeeds[idx % 4]);
    ctx.fillStyle = z.theme === 'space' ? '#1e1045' : '#334155';
    ctx.fill();
    ctx.fillStyle = 'rgba(241,245,249,0.78)';
    for (const [dx, dy, rr] of [
      [-28, -8, 26],
      [26, -10, 24],
      [0, -20, 28],
      [-16, 12, 22],
      [18, 10, 22],
    ]) {
      ctx.beginPath();
      ctx.arc(z.x + dx, z.y + dy, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function createContinentRenderer(spec, options = {}) {
  const chunkSize = spec?.world?.chunkSize || DEFAULT_CHUNK_SIZE;
  const maxChunks = options.maxChunks || DEFAULT_MAX_CHUNKS;
  const cache = createChunkCache(maxChunks);
  const stitchImages = new Map();
  let minimapCanvas = null;
  let destroyed = false;

  const particles = [];
  const shockwaves = [];

  function getOrBakeChunk(cx, cy) {
    const key = `${cx}:${cy}`;
    const cached = cache.get(key);
    if (cached) return cached;
    if (typeof document === 'undefined') return null;
    const chunk = document.createElement('canvas');
    chunk.width = chunkSize;
    chunk.height = chunkSize;
    const cctx = chunk.getContext('2d');
    if (cctx) {
      cctx.save();
      cctx.translate(-cx * chunkSize, -cy * chunkSize);
      renderStaticWorldLayer(cctx, spec, stitchImages);
      cctx.restore();
    }
    return cache.set(key, chunk);
  }

  function getMinimapCanvas(width = 360, height = 240) {
    if (minimapCanvas) return minimapCanvas;
    if (typeof document === 'undefined') return null;
    minimapCanvas = document.createElement('canvas');
    minimapCanvas.width = width;
    minimapCanvas.height = height;
    const mctx = minimapCanvas.getContext('2d');
    if (mctx) {
      mctx.save();
      mctx.scale(width / spec.world.width, height / spec.world.height);
      renderStaticWorldLayer(mctx, spec, stitchImages);
      mctx.restore();
    }
    return minimapCanvas;
  }

  function setStitchTile(biomeId, image) {
    if (!biomeId) return;
    if (image) stitchImages.set(biomeId, image);
    else stitchImages.delete(biomeId);
    cache.clear();
    if (minimapCanvas) {
      minimapCanvas.width = 0;
      minimapCanvas.height = 0;
      minimapCanvas = null;
    }
  }

  function spawnFireworks(x, y) {
    const cols = ['#fde047', '#f43f5e', '#38bdf8', '#4ade80', '#e879f9', '#fb923c'];
    for (let burst = 0; burst < 3; burst++) {
      const bx = x + (burst - 1) * 68;
      const by = y - 80 - burst * 24;
      const col = cols[Math.floor(Math.random() * cols.length)];
      for (let i = 0; i < 20; i++) {
        const ang = (i / 20) * Math.PI * 2 + Math.random() * 0.25;
        const spd = 55 + Math.random() * 130;
        particles.push({
          x: bx,
          y: by,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.9 + Math.random() * 0.5,
          maxLife: 1.4,
          col,
          sz: 5.5,
          grav: 55,
        });
      }
    }
  }

  function spawnBeatWave(x, y) {
    shockwaves.push({ x, y, r: 16, maxR: 230, col: '#e879f9', life: 0.9, maxLife: 0.9 });
    shockwaves.push({ x, y, r: 8, maxR: 170, col: '#22d3ee', life: 0.75, maxLife: 0.75 });
    const notes = ['♪', '♫', '♬'];
    for (let i = 0; i < 8; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 60,
        y: y - 12,
        vx: (Math.random() - 0.5) * 56,
        vy: -60 - Math.random() * 52,
        life: 1.2,
        maxLife: 1.2,
        col: i % 2 ? '#f472b6' : '#fde047',
        glyph: notes[i % 3],
        grav: -8,
      });
    }
  }

  function spawnGrassRustle(x, y) {
    for (let k = 0; k < 6; k++) {
      particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 90,
        vy: -40 - Math.random() * 50,
        life: 0.55,
        maxLife: 0.55,
        col: '#4ade80',
        sz: 4.5,
        grav: 96,
      });
    }
  }

  function spawnWarpBurst(x, y, col = '#38bdf8') {
    shockwaves.push({ x, y, r: 10, maxR: 115, col, life: 0.55, maxLife: 0.55 });
  }

  function renderFrame(ctx, camera, state = {}) {
    if (destroyed || !ctx || !camera) return;
    const {
      tSec = 0,
      dt = 0.016,
      lampsOn = true,
      discoveredSecrets = new Set(),
      activeRoomsByType = {},
      reducedMotion = false,
    } = state;
    const W = spec.world.width;
    const H = spec.world.height;

    ctx.save();
    ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
    ctx.fillStyle = '#092a47';
    ctx.fillRect(0, 0, camera.viewportW, camera.viewportH);

    ctx.scale(camera.scale, camera.scale);
    ctx.translate(-camera.camX, -camera.camY);

    const startCx = Math.max(0, Math.floor(camera.camX / chunkSize));
    const endCx = Math.min(
      Math.ceil(W / chunkSize) - 1,
      Math.floor((camera.camX + camera.visWorldW) / chunkSize),
    );
    const startCy = Math.max(0, Math.floor(camera.camY / chunkSize));
    const endCy = Math.min(
      Math.ceil(H / chunkSize) - 1,
      Math.floor((camera.camY + camera.visWorldH) / chunkSize),
    );
    for (let cy = startCy; cy <= endCy; cy++) {
      for (let cx = startCx; cx <= endCx; cx++) {
        const chunk = getOrBakeChunk(cx, cy);
        if (chunk) ctx.drawImage(chunk, cx * chunkSize, cy * chunkSize);
      }
    }

    const animT = reducedMotion ? 0 : tSec;

    // Waterfall into 119 River
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(3650, 836, 20, 44);
    ctx.fillStyle = '#ffffff';
    for (let w = 0; w < 4; w++) {
      ctx.fillRect(3652 + (w % 2) * 8, 838 + ((animT * 48 + w * 12) % 40), 6, 8);
    }

    // Windmill blades
    ctx.save();
    ctx.translate(3140, 1780);
    ctx.rotate(animT * 1.1);
    for (let b = 0; b < 4; b++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#785028';
      ctx.fillRect(-2.4, 0, 4.8, 44);
      ctx.fillStyle = '#fdf6e3';
      ctx.fillRect(2.4, 10, 12, 30);
    }
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, 0, 6.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Cruising Sailboats
    for (const bt of [
      { cx: 1580, cy: 3860, rx: 120, ry: 44, sp: 0.28, ph: 0 },
      { cx: 4860, cy: 2380, rx: 110, ry: 60, sp: -0.22, ph: 1.8 },
    ]) {
      const bx = bt.cx + Math.cos(animT * bt.sp + bt.ph) * bt.rx;
      const by = bt.cy + Math.sin(animT * bt.sp + bt.ph) * bt.ry;
      ctx.save();
      ctx.translate(bx, by);
      ctx.strokeStyle = 'rgba(202,240,248,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 8, 24, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#854d27';
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(18, 0);
      ctx.lineTo(12, 10);
      ctx.lineTo(-12, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fdf8e8';
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(16, -2);
      ctx.lineTo(0, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (lampsOn) {
      for (const [lx, ly] of LAMP_POSTS) {
        const lg = ctx.createRadialGradient(lx, ly - 22, 2, lx, ly - 22, 30);
        lg.addColorStop(0, 'rgba(254,240,138,0.85)');
        lg.addColorStop(1, 'rgba(254,240,138,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly - 22, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(lx, ly - 22, 4.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Lighthouse beam (920, 3844)
    ctx.save();
    ctx.translate(920, 3844);
    ctx.rotate(animT * 0.85);
    const lhg = ctx.createLinearGradient(0, 0, 250, 0);
    lhg.addColorStop(0, 'rgba(254,240,138,0.45)');
    lhg.addColorStop(1, 'rgba(254,240,138,0)');
    ctx.fillStyle = lhg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 250, -0.22, 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Cyber Radar sweep (4540, 1820)
    ctx.save();
    ctx.translate(4540, 1820);
    ctx.rotate(animT * 1.6);
    const rdg = ctx.createLinearGradient(0, 0, 126, 0);
    rdg.addColorStop(0, 'rgba(34,211,238,0.45)');
    rdg.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = rdg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 126, -0.35, 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Shimmering Mirage Island (6060, 3260)
    const mirageAlpha = 0.42 + 0.52 * (0.5 + 0.5 * Math.sin(animT * 1.15));
    ctx.save();
    ctx.globalAlpha = mirageAlpha;
    traceMiniIsland(ctx, 6060, 3260, 62, 40, 93);
    ctx.fillStyle = 'rgba(110,231,183,0.36)';
    ctx.fill();
    traceMiniIsland(ctx, 6060, 3260, 46, 28, 93);
    ctx.fillStyle = '#a7f3d0';
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(6056, 3248, 8, 18);
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(6060, 3240, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(6054, 3238, 4, 0, Math.PI * 2);
    ctx.arc(6066, 3244, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Interactive Devices
    for (const d of spec.devices || []) {
      ctx.save();
      ctx.translate(d.x, d.y);
      if (d.type === 'boost') {
        ctx.rotate(d.dir || 0);
        ctx.fillStyle = 'rgba(15,23,42,0.78)';
        ctx.beginPath();
        ctx.roundRect(-32, -22, 64, 44, 10);
        ctx.fill();
        ctx.strokeStyle = d.accent;
        ctx.lineWidth = 4;
        ctx.stroke();
        for (let c = -1; c <= 1; c++) {
          const on = Math.floor(animT * 7 - c) % 3 === 0;
          ctx.strokeStyle = on ? '#ffffff' : d.accent;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(c * 16 - 6, -12);
          ctx.lineTo(c * 16 + 6, 0);
          ctx.lineTo(c * 16 - 6, 12);
          ctx.stroke();
        }
      } else if (d.type === 'warp') {
        const spin = animT * 2.2;
        const wg = ctx.createRadialGradient(0, 0, 4, 0, 0, 40);
        wg.addColorStop(0, 'rgba(255,255,255,0.85)');
        wg.addColorStop(0.55, d.accent);
        wg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(0, 0, 40, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 24, spin, spin + 4.4);
        ctx.stroke();
      } else if (d.type === 'firework') {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.ellipse(0, 8, 24, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-10, -20, 20, 28);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-12, -22, 24, 6);
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, -26, 5 + Math.sin(animT * 9) * 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'lever') {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(-16, -4, 32, 16);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(lampsOn ? 16 : -16, -22);
        ctx.stroke();
        ctx.fillStyle = lampsOn ? '#facc15' : '#ef4444';
        ctx.beginPath();
        ctx.arc(lampsOn ? 16 : -16, -22, 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'beat') {
        const p = 0.5 + 0.5 * Math.sin(animT * 6);
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.fillStyle = `rgba(232,121,249,${0.35 + p * 0.5})`;
        ctx.beginPath();
        ctx.arc(0, 0, 12 + p * 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const pulse = 0.5 + 0.5 * Math.sin(animT * 4);
    for (const p of spec.portals || []) {
      const count = (p.gameType && activeRoomsByType[p.gameType]) || 0;
      if (count > 0) {
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 5;
        ctx.globalAlpha = 0.4 + 0.45 * pulse;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (p.radius || 84) * 0.78 + pulse * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    for (let i = 0; i < (spec.secrets || []).length; i++) {
      const s = spec.secrets[i];
      const sp = 0.45 + 0.55 * Math.sin(animT * 3.2 + i * 1.3);
      ctx.save();
      ctx.translate(s.x + 32, s.y - 32);
      ctx.fillStyle = discoveredSecrets.has(s.id) ? '#fde047' : s.accent;
      ctx.globalAlpha = 0.55 + 0.45 * sp;
      const sz = 7 + sp * 5;
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * 0.3, -sz * 0.3);
      ctx.lineTo(sz, 0);
      ctx.lineTo(sz * 0.3, sz * 0.3);
      ctx.lineTo(0, sz);
      ctx.lineTo(-sz * 0.3, sz * 0.3);
      ctx.lineTo(-sz, 0);
      ctx.lineTo(-sz * 0.3, -sz * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      const prog = 1 - sw.life / sw.maxLife;
      ctx.strokeStyle = sw.col;
      ctx.globalAlpha = sw.life / sw.maxLife;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r + prog * sw.maxR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += (pt.grav || 0) * dt;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.col;
      if (pt.glyph) {
        ctx.font = 'bold 28px system-ui, sans-serif';
        ctx.fillText(pt.glyph, pt.x, pt.y);
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.sz || 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    if (!lampsOn) {
      ctx.fillStyle = 'rgba(10, 18, 42, 0.22)';
      ctx.fillRect(camera.camX, camera.camY, camera.visWorldW, camera.visWorldH);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const minX = camera.camX - 180;
    const maxX = camera.camX + camera.visWorldW + 180;
    const minY = camera.camY - 120;
    const maxY = camera.camY + camera.visWorldH + 120;
    const camCenterX = camera.camX + camera.visWorldW / 2;
    const camCenterY = camera.camY + camera.visWorldH / 2;

    for (const p of spec.portals || []) {
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
      const rooms = (p.gameType && activeRoomsByType[p.gameType]) || 0;
      const lbl =
        rooms > 0 ? `${p.icon || ''} ${p.label} · ${rooms}桌` : `${p.icon || ''} ${p.label}`;
      ctx.font = 'bold 18px system-ui, sans-serif';
      const tw = ctx.measureText(lbl).width;
      const pw = tw + 22;
      const ph = 28;
      const ny = p.y + (p.radius || 90) * 0.72 + 20;
      ctx.fillStyle = 'rgba(14, 28, 50, 0.88)';
      ctx.beginPath();
      ctx.roundRect(p.x - pw / 2, ny - ph / 2, pw, ph, 7);
      ctx.fill();
      ctx.strokeStyle = rooms > 0 ? '#fde047' : p.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fdf7e7';
      ctx.fillText(lbl, p.x, ny + 1);
    }

    for (const s of spec.secrets || []) {
      if (Math.hypot(s.x - camCenterX, s.y - camCenterY) > 720) continue;
      const txt = `✦ ${s.label}`;
      ctx.font = 'bold 16px system-ui, sans-serif';
      const tw = ctx.measureText(txt).width;
      const pw = tw + 18;
      const ph = 24;
      const ny = s.y + 52;
      ctx.fillStyle = 'rgba(10, 34, 30, 0.86)';
      ctx.beginPath();
      ctx.roundRect(s.x - pw / 2, ny - ph / 2, pw, ph, 6);
      ctx.fill();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = discoveredSecrets.has(s.id) ? '#fde047' : s.accent;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = discoveredSecrets.has(s.id) ? '#fef08a' : '#a7f3d0';
      ctx.fillText(txt, s.x, ny + 1);
    }

    for (const d of spec.devices || []) {
      if (Math.hypot(d.x - camCenterX, d.y - camCenterY) > 540) continue;
      const txt = `${d.icon || '⚙️'} ${d.label}`;
      ctx.font = 'bold 15px system-ui, sans-serif';
      const tw = ctx.measureText(txt).width;
      const pw = tw + 16;
      const ph = 22;
      const ny = d.y + 44;
      ctx.fillStyle = 'rgba(30, 20, 48, 0.86)';
      ctx.beginPath();
      ctx.roundRect(d.x - pw / 2, ny - ph / 2, pw, ph, 6);
      ctx.fill();
      ctx.strokeStyle = d.accent;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillText(txt, d.x, ny + 1);
    }

    ctx.restore();
  }

  function renderMinimapFrame(ctx, w, h, camera, state = {}) {
    if (destroyed || !ctx) return;
    const {
      visitors = [],
      selfId = '',
      discoveredSecrets = new Set(),
      activeRoomsByType = {},
    } = state;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#092a47';
    ctx.fillRect(0, 0, w, h);
    const thumb = getMinimapCanvas(w, h);
    if (thumb) ctx.drawImage(thumb, 0, 0, w, h);
    const sx = w / spec.world.width;
    const sy = h / spec.world.height;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
    for (const p of spec.portals || []) {
      const count = (p.gameType && activeRoomsByType[p.gameType]) || 0;
      if (count > 0) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x * sx, p.y * sy, 3.2 + pulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (const s of spec.secrets || []) {
      if (!discoveredSecrets.has(s.id)) continue;
      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath();
      ctx.arc(s.x * sx, s.y * sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const v of visitors) {
      const isSelf = v.id === selfId;
      ctx.fillStyle = isSelf ? '#fde047' : '#38bdf8';
      ctx.beginPath();
      ctx.arc((v.x / 100) * w, (v.y / 100) * h, isSelf ? 3.5 : 2.3, 0, Math.PI * 2);
      ctx.fill();
      if (isSelf) {
        ctx.strokeStyle = '#09111f';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    if (camera && camera.worldW > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(
        (camera.camX / camera.worldW) * w,
        (camera.camY / camera.worldH) * h,
        (camera.visWorldW / camera.worldW) * w,
        (camera.visWorldH / camera.worldH) * h,
      );
    }
  }

  function destroy() {
    destroyed = true;
    cache.clear();
    if (minimapCanvas) {
      minimapCanvas.width = 0;
      minimapCanvas.height = 0;
      minimapCanvas = null;
    }
    particles.length = 0;
    shockwaves.length = 0;
  }

  return {
    cache,
    renderFrame,
    getMinimapCanvas,
    renderMinimapFrame,
    setStitchTile,
    spawnFireworks,
    spawnBeatWave,
    spawnGrassRustle,
    spawnWarpBurst,
    destroy,
  };
}
