// Cozy 32-bit Indie Pixel (Stardew Valley × Eastward) RPG Continent renderer (Style C)
// 9600x6600 overworld with 512x512 LRU chunk cache (cap 48) + per-chunk spatial culling.
// Features strictly vertical/horizontal orthogonal roads blended naturally into each biome,
// an open Central Starlight Spawn Plaza, and 6 genre-grouped macro-zones.

import { getContinentObstacles } from './world-continent-collision.js';
import {
  getPixelFountainSprite,
  getPixelLandmarkSprite,
  getPixelPropSprite,
  getPixelTerrainPattern,
} from './world-continent-pixel-art.js';

export const DEFAULT_CHUNK_SIZE = 512;
export const DEFAULT_MAX_CHUNKS = 48;

// Cached 32-bit Style-C (Stardew x Eastward) seamless offscreen pixel tile patterns
const styleCPatternCache = new Map();
function getStyleCPattern(ctx, kind) {
  const unified = getPixelTerrainPattern(ctx, kind);
  if (unified) return unified;
  if (typeof document === 'undefined' || !ctx?.createPattern) return null;
  const cached = styleCPatternCache.get(kind);
  if (cached) return cached;
  const size = 128;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;
  const rand = mulberry32(hashString('stylec-tile-' + kind));

  if (kind === 'grass') {
    tctx.fillStyle = '#5f8243';
    tctx.fillRect(0, 0, size, size);
    // Warm sunlit pixel grass dither blocks (4x4 micro-pixels)
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const r = rand();
        if (r < 0.22) {
          tctx.fillStyle = '#70944b';
          tctx.fillRect(x, y, 4, 4);
        } else if (r < 0.36) {
          tctx.fillStyle = '#4e7037';
          tctx.fillRect(x, y, 4, 4);
        } else if (r < 0.43) {
          tctx.fillStyle = '#82a354';
          tctx.fillRect(x, y, 4, 2);
        }
      }
    }
    // Crisp 3-pixel meadow grass tufts & occasional tiny warm wildflowers
    for (let i = 0; i < 24; i++) {
      const tx = Math.floor(rand() * 30) * 4;
      const ty = Math.floor(rand() * 30) * 4;
      tctx.fillStyle = '#3f5d2c';
      tctx.fillRect(tx, ty + 4, 8, 3);
      tctx.fillStyle = '#8db05a';
      tctx.fillRect(tx, ty, 3, 5);
      tctx.fillRect(tx + 4, ty - 2, 3, 6);
    }
    for (let i = 0; i < 5; i++) {
      const fx = Math.floor(rand() * 28 + 2) * 4;
      const fy = Math.floor(rand() * 28 + 2) * 4;
      tctx.fillStyle = i % 2 === 0 ? '#ebd071' : '#f2ebd0';
      tctx.fillRect(fx, fy, 4, 4);
    }
  } else if (kind === 'cobble') {
    tctx.fillStyle = '#8b775b';
    tctx.fillRect(0, 0, size, size);
    const stones = ['#b8a17e', '#a9916f', '#c7b28f', '#9c8464', '#bfaa88'];
    for (let row = 0; row < 8; row++) {
      const y = row * 16;
      const offset = row % 2 ? 12 : 0;
      for (let col = -1; col < 6; col++) {
        const x = col * 24 + offset;
        tctx.fillStyle = stones[Math.floor(rand() * stones.length)];
        tctx.fillRect(x + 2, y + 2, 20, 12);
        // Sunlit top bevel highlight
        tctx.fillStyle = 'rgba(255, 244, 214, 0.24)';
        tctx.fillRect(x + 2, y + 2, 20, 3);
        // Warm mortar bottom shade
        tctx.fillStyle = 'rgba(62, 48, 34, 0.25)';
        tctx.fillRect(x + 2, y + 12, 20, 2);
      }
    }
  } else if (kind === 'city') {
    tctx.fillStyle = '#3d4554';
    tctx.fillRect(0, 0, size, size);
    const pavers = ['#4e5869', '#576275', '#464f5e', '#606c80'];
    for (let row = 0; row < 8; row++) {
      const y = row * 16;
      const offset = row % 2 ? 16 : 0;
      for (let col = -1; col < 5; col++) {
        const x = col * 32 + offset;
        tctx.fillStyle = pavers[Math.floor(rand() * pavers.length)];
        tctx.fillRect(x + 2, y + 2, 28, 12);
        tctx.fillStyle = 'rgba(218, 228, 245, 0.12)';
        tctx.fillRect(x + 2, y + 2, 28, 2);
      }
    }
  } else if (kind === 'cyberpunk') {
    tctx.fillStyle = '#19162e';
    tctx.fillRect(0, 0, size, size);
    tctx.strokeStyle = 'rgba(64, 214, 232, 0.14)';
    tctx.lineWidth = 2;
    for (let i = 0; i < size; i += 32) {
      tctx.strokeRect(i + 2, 2, 28, 28);
      tctx.strokeRect(i + 2, 34, 28, 28);
      tctx.strokeRect(i + 2, 66, 28, 28);
      tctx.strokeRect(i + 2, 98, 28, 28);
    }
    tctx.fillStyle = 'rgba(232, 89, 192, 0.18)';
    tctx.fillRect(30, 30, 4, 4);
    tctx.fillRect(94, 94, 4, 4);
  } else if (kind === 'desert') {
    tctx.fillStyle = '#c48a54';
    tctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const r = rand();
        if (r < 0.2) {
          tctx.fillStyle = '#d49d64';
          tctx.fillRect(x, y, 8, 4);
        } else if (r < 0.34) {
          tctx.fillStyle = '#ad7340';
          tctx.fillRect(x, y, 4, 4);
        }
      }
    }
  }
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) styleCPatternCache.set(kind, pat);
  return pat;
}

const INK = '#211c19';
const INK_MID = '#3d332c';
const SHADOW_AO = 'rgba(14, 22, 18, 0.36)';
const OCEAN_DEEP = '#133d4a';

export function percentToWorld(xPct, yPct, spec) {
  const width = spec?.world?.width || 9600;
  const height = spec?.world?.height || 6600;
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
  const width = spec?.world?.width || 9600;
  const height = spec?.world?.height || 6600;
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
    const limit = (item.radius || 96) + radiusPadding;
    if (dist <= limit && dist < bestDist) {
      best = item;
      bestDist = dist;
    }
  }
  return best ? { item: best, dist: bestDist } : null;
}

export function findNearestPortal(xPct, yPct, spec, padding = 64) {
  return findNearestSpot(xPct, yPct, spec?.portals || [], spec, padding);
}

export function findNearestDevice(xPct, yPct, spec, padding = 34) {
  return findNearestSpot(xPct, yPct, spec?.devices || [], spec, padding);
}

export function findNearestSecret(xPct, yPct, spec, padding = 40) {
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

function hashString(str) {
  let h = 2166136261;
  const s = String(str || 'biome');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function inBounds(bounds, x, y, pad = 260) {
  if (!bounds) return true;
  return (
    x >= bounds.minX - pad &&
    x <= bounds.maxX + pad &&
    y >= bounds.minY - pad &&
    y <= bounds.maxY + pad
  );
}

function strokeInk(ctx, width = 2.2, color = INK) {
  ctx.save();
  ctx.globalAlpha = Math.min(ctx.globalAlpha, 0.52);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, width * 0.65);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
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

function traceMiniIsland(ctx, cx, cy, rx, ry, seed, lobes = 11, wobble = 0.3) {
  const rand = mulberry32(seed);
  const pts = [];
  for (let i = 0; i < lobes; i++) {
    const ang = (i / lobes) * Math.PI * 2;
    const jitter = 1 - wobble * 0.5 + rand() * wobble;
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
  // Central Starlight Spawn Plaza 4 corners
  [4070, 2990],
  [4570, 2990],
  [4070, 3370],
  [4570, 3370],
  // Cardinal orthogonal avenue lanterns
  [4320, 2640],
  [3120, 3180],
  [5580, 2640],
  [4680, 4200],
  [5760, 3990],
  [6870, 2820],
  [8160, 2820],
  [1500, 5310],
  [2790, 5340],
  [6450, 4260],
];

const ROAD_STYLE_BY_THEME = {
  grassland: {
    base: '#9e8562',
    center: '#b59b76',
    verge: 'rgba(68, 108, 56, 0.72)',
    accent: '#786245',
    tuftA: '#669650',
    tuftB: '#44703c',
    kind: 'moss-stone',
  },
  desert: {
    base: '#a87042',
    center: '#bf8452',
    verge: 'rgba(170, 112, 60, 0.66)',
    accent: '#82532e',
    tuftA: '#cf9155',
    tuftB: '#a66b38',
    kind: 'pixel-sand',
  },
  paper: {
    base: '#cfc4a8',
    center: '#dfd5bc',
    verge: 'rgba(176, 164, 136, 0.6)',
    accent: '#a69b80',
    tuftA: '#d4c9ae',
    tuftB: '#b8ad92',
    kind: 'flagstone',
  },
  forest: {
    base: '#6b5c47',
    center: '#827159',
    verge: 'rgba(38, 78, 54, 0.78)',
    accent: '#4d4233',
    tuftA: '#3b7352',
    tuftB: '#26523a',
    kind: 'moss-stone',
  },
  city: {
    base: '#626c7d',
    center: '#778294',
    verge: 'rgba(72, 82, 98, 0.68)',
    accent: '#48505e',
    tuftA: '#6b778a',
    tuftB: '#4f5969',
    kind: 'sidewalk',
  },
  cyberpunk: {
    base: '#201e38',
    center: '#2c2a4d',
    verge: 'rgba(232, 121, 249, 0.28)',
    accent: '#22d3ee',
    tuftA: '#22d3ee',
    tuftB: '#e879f9',
    kind: 'circuit',
  },
  space: {
    base: '#281f4f',
    center: '#3a2d70',
    verge: 'rgba(168, 85, 247, 0.34)',
    accent: '#c084fc',
    tuftA: '#d8b4fe',
    tuftB: '#7dd3fc',
    kind: 'stardust',
  },
  ocean: {
    base: '#8c7d65',
    center: '#a39379',
    verge: 'rgba(50, 102, 90, 0.68)',
    accent: '#6b5e4b',
    tuftA: '#4e8f7b',
    tuftB: '#366e60',
    kind: 'boardwalk',
  },
};

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (!l2) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function isNearAnyRoad(x, y, roads, pad = 74) {
  for (const r of roads || []) {
    const pts = Array.isArray(r.points) && r.points.length >= 2 ? r.points : [r.from, r.to];
    for (let i = 0; i < pts.length - 1; i++) {
      if (pointToSegmentDist(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) < pad) {
        return true;
      }
    }
  }
  return false;
}

// --- Nobody Saves the World Hand-Inked Architectural & Nature Primitives ---

function drawGrassTuft(ctx, x, y, sc = 1, col = '#8fa33c') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-5, -8, -9, -12);
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(0, -10, 1, -15);
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(6, -8, 10, -11);
  ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.1;
  ctx.stroke();
  ctx.restore();
}

function drawPennantFlag(ctx, x, y, col = '#b82c38', h = 62, dir = 1) {
  ctx.save();
  ctx.translate(x, y);
  // Ground AO dot
  ctx.fillStyle = SHADOW_AO;
  ctx.beginPath();
  ctx.ellipse(2, 2, 10, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Slightly crooked wooden flagpole
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(dir * 2, -h);
  ctx.stroke();
  ctx.strokeStyle = '#73533c';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  // Swallowtail crimson pennant
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(dir * 2, -h + 4);
  ctx.quadraticCurveTo(dir * 18, -h + 1, dir * 32, -h + 8);
  ctx.lineTo(dir * 23, -h + 15);
  ctx.lineTo(dir * 31, -h + 23);
  ctx.quadraticCurveTo(dir * 16, -h + 21, dir * 2, -h + 24);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 2.8);
  // Gold finial knob
  ctx.fillStyle = '#e5b94c';
  ctx.beginPath();
  ctx.arc(dir * 2, -h, 4.2, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 2.2);
  ctx.restore();
}

function drawStoneBrickCourse(ctx, x, y, w, h, palette, seed = 1, brickW = 16, brickH = 11) {
  const rand = mulberry32(seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  let row = 0;
  for (let by = y; by < y + h; by += brickH) {
    const offset = (row % 2) * (brickW * 0.5);
    for (let bx = x - brickW; bx < x + w + brickW; bx += brickW) {
      const col = palette[Math.floor(rand() * palette.length)];
      const bw = brickW - 1.2;
      const bh = brickH - 1.2;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(bx + offset + 0.6, by + 0.6, bw, bh, 2.2);
      ctx.fill();
      ctx.strokeStyle = INK_MID;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    row++;
  }
  ctx.restore();
}

function drawCourtyardPad(ctx, x, y, rx, ry, seed = 7, palette) {
  const stones = palette || ['#b89b72', '#a58962', '#947a58', '#c4a87e', '#8c7456'];
  ctx.save();
  ctx.fillStyle = SHADOW_AO;
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 10, rx + 8, ry + 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8b7355';
  ctx.fill();
  ctx.save();
  ctx.clip();
  drawStoneBrickCourse(ctx, x - rx, y - ry, rx * 2, ry * 2, stones, seed, 20, 14);
  // Soft inner vignette
  const vg = ctx.createRadialGradient(x, y, rx * 0.35, x, y, rx);
  vg.addColorStop(0, 'rgba(255,244,214,0.08)');
  vg.addColorStop(1, 'rgba(35,27,24,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  strokeInk(ctx, 3.6);
  ctx.restore();
}

function drawCalamityCluster(ctx, x, y, sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = 'rgba(42, 16, 62, 0.42)';
  ctx.beginPath();
  ctx.ellipse(4, 10, 34, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  // Organic DrinkBox Calamity purple-magenta blobs & tentacles
  const blobs = [
    [-16, -2, 15, '#6a267a', '#9c3ea8'],
    [16, 2, 13, '#5c1e6e', '#8e329e'],
    [-2, -14, 18, '#7c2b8a', '#ba4cc2'],
    [10, -14, 11, '#9c367c', '#d65ca8'],
  ];
  for (const [bx, by, r, dark, hi] of blobs) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hi;
    ctx.beginPath();
    ctx.arc(bx - r * 0.25, by - r * 0.25, r * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    strokeInk(ctx, 3.2);
  }
  // Glowing magenta save-crystal core
  ctx.fillStyle = '#e056fd';
  ctx.beginPath();
  ctx.moveTo(-6, 4);
  ctx.lineTo(0, -24);
  ctx.lineTo(7, 4);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 2.8);
  ctx.fillStyle = '#ffd6ff';
  ctx.beginPath();
  ctx.moveTo(-1, -16);
  ctx.lineTo(1, -19);
  ctx.lineTo(2, -7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCartoonRock(ctx, x, y, sc = 1, tint = 'stone') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  const base = tint === 'desert' ? '#c27b48' : tint === 'cyber' ? '#58486e' : '#7b787d';
  const hi = tint === 'desert' ? '#dfa26b' : tint === 'cyber' ? '#7d6899' : '#a49fa3';
  const dark = tint === 'desert' ? '#854d2b' : tint === 'cyber' ? '#382d4a' : '#4e4b52';
  ctx.fillStyle = SHADOW_AO;
  ctx.beginPath();
  ctx.ellipse(5, 9, 26, 11, 0.08, 0, Math.PI * 2);
  ctx.fill();

  const traceRock = () => {
    ctx.beginPath();
    ctx.moveTo(-24, 7);
    ctx.lineTo(-19, -12);
    ctx.lineTo(-3, -21);
    ctx.lineTo(17, -14);
    ctx.lineTo(25, 5);
    ctx.lineTo(11, 13);
    ctx.lineTo(-16, 12);
    ctx.closePath();
  };
  traceRock();
  ctx.fillStyle = base;
  ctx.fill();
  ctx.fillStyle = hi;
  ctx.beginPath();
  ctx.moveTo(-19, -12);
  ctx.lineTo(-3, -21);
  ctx.lineTo(11, -13);
  ctx.lineTo(-4, -3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(11, -13);
  ctx.lineTo(17, -14);
  ctx.lineTo(25, 5);
  ctx.lineTo(11, 13);
  ctx.lineTo(5, -2);
  ctx.closePath();
  ctx.fill();
  traceRock();
  strokeInk(ctx, 3.6);
  // Hand-inked inner facet crack
  ctx.beginPath();
  ctx.moveTo(-4, -3);
  ctx.lineTo(6, -12);
  ctx.moveTo(-4, -3);
  ctx.lineTo(-9, 10);
  strokeInk(ctx, 1.8, INK_MID);
  ctx.restore();
}

function drawCartoonFlower(ctx, x, y, col = '#e8688c', sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = col;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 5, Math.sin(a) * 5, 3.8, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 1.8);
  }
  ctx.fillStyle = '#f2cc59';
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 1.6);
  ctx.restore();
}

function drawCartoonMushroom(ctx, x, y, capCol = '#c94158', sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = SHADOW_AO;
  ctx.beginPath();
  ctx.ellipse(3, 8, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.roundRect(-6, -5, 12, 14, 4);
  ctx.fill();
  strokeInk(ctx, 2.8);
  ctx.fillStyle = capCol;
  ctx.beginPath();
  ctx.ellipse(0, -8, 18, 12, 0, Math.PI, 0);
  ctx.quadraticCurveTo(18, -1, 0, -1);
  ctx.quadraticCurveTo(-18, -1, -18, -8);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3.2);
  ctx.fillStyle = '#f7edd4';
  ctx.beginPath();
  ctx.arc(-6, -11, 3.2, 0, Math.PI * 2);
  ctx.arc(6, -10, 2.6, 0, Math.PI * 2);
  ctx.arc(1, -15, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCartoonSignpost(ctx, x, y, flip = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.fillStyle = SHADOW_AO;
  ctx.beginPath();
  ctx.ellipse(4, 5, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6e472c';
  ctx.beginPath();
  ctx.moveTo(-4, 5);
  ctx.lineTo(-3, -36);
  ctx.lineTo(4, -36);
  ctx.lineTo(5, 5);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3);
  ctx.fillStyle = '#b8834b';
  ctx.beginPath();
  ctx.moveTo(-22, -31);
  ctx.lineTo(15, -35);
  ctx.lineTo(25, -24);
  ctx.lineTo(15, -14);
  ctx.lineTo(-22, -17);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3);
  // Subtle ink woodgrain lines
  ctx.beginPath();
  ctx.moveTo(-14, -26);
  ctx.lineTo(10, -28);
  ctx.moveTo(-12, -21);
  ctx.lineTo(8, -22);
  strokeInk(ctx, 1.5, INK_MID);
  ctx.restore();
}

// Billowing DrinkBox Multi-Puff Tree (~155px tall = ~2.7x player height, exact match to screenshot!)
function drawTree(ctx, x, y, style = 'oak', sc = 1, seed = 19) {
  const spriteKind =
    style === 'cactus'
      ? 'cactus'
      : style === 'pine'
        ? 'pine'
        : Math.abs(Math.round(x * 7 + y * 13)) % 3 === 0
          ? 'autumnOak'
          : 'oak';
  const sp = getPixelPropSprite(spriteKind);
  if (sp) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sp.canvas, -sp.anchorX, -sp.anchorY, sp.w, sp.h);
    ctx.restore();
    return;
  }
  const rand = mulberry32(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);

  if (style === 'cactus') {
    ctx.fillStyle = SHADOW_AO;
    ctx.beginPath();
    ctx.ellipse(8, 8, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c7d3c';
    ctx.beginPath();
    ctx.roundRect(-10, -56, 20, 62, 10);
    ctx.roundRect(-29, -46, 22, 12, 5);
    ctx.roundRect(-29, -66, 12, 28, 6);
    ctx.roundRect(8, -42, 22, 12, 5);
    ctx.roundRect(18, -68, 12, 32, 6);
    ctx.fill();
    strokeInk(ctx, 3.8);
    ctx.fillStyle = '#7ea84c';
    ctx.fillRect(-5, -50, 6, 44);
    ctx.beginPath();
    ctx.moveTo(-1, -52);
    ctx.lineTo(-1, -4);
    strokeInk(ctx, 1.6, INK_MID);
    ctx.fillStyle = '#d94862';
    ctx.beginPath();
    ctx.arc(0, -59, 7, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2.4);
    ctx.restore();
    return;
  }

  // Deep painterly ambient-occlusion shadow pool under the tree
  const sg = ctx.createRadialGradient(4, 10, 12, 4, 10, 64);
  sg.addColorStop(0, 'rgba(18, 28, 20, 0.54)');
  sg.addColorStop(0.68, 'rgba(18, 28, 20, 0.28)');
  sg.addColorStop(1, 'rgba(18, 28, 20, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.ellipse(4, 10, 66, 32, 0, 0, Math.PI * 2);
  ctx.fill();

  // Thick gnarled twisted DrinkBox trunk with flaring roots
  ctx.fillStyle = '#695342';
  ctx.beginPath();
  ctx.moveTo(-22, 12);
  ctx.quadraticCurveTo(-13, -4, -12, -32);
  ctx.lineTo(13, -32);
  ctx.quadraticCurveTo(14, -4, 24, 12);
  ctx.quadraticCurveTo(8, 6, 0, 13);
  ctx.quadraticCurveTo(-9, 6, -22, 12);
  ctx.closePath();
  ctx.fill();
  // Shaded right half of trunk
  ctx.fillStyle = '#47362b';
  ctx.beginPath();
  ctx.moveTo(2, -32);
  ctx.lineTo(13, -32);
  ctx.quadraticCurveTo(14, -4, 24, 12);
  ctx.quadraticCurveTo(10, 6, 2, 11);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-22, 12);
  ctx.quadraticCurveTo(-13, -4, -12, -32);
  ctx.lineTo(13, -32);
  ctx.quadraticCurveTo(14, -4, 24, 12);
  ctx.quadraticCurveTo(8, 6, 0, 13);
  ctx.quadraticCurveTo(-9, 6, -22, 12);
  ctx.closePath();
  strokeInk(ctx, 3.6);
  // Hand-inked bark lines
  ctx.beginPath();
  ctx.moveTo(-6, -24);
  ctx.quadraticCurveTo(-8, -8, -11, 6);
  ctx.moveTo(3, -22);
  ctx.quadraticCurveTo(5, -6, 9, 5);
  strokeInk(ctx, 1.8, INK_MID);

  if (style === 'pine') {
    const tiers = [
      [0, -24, 46, 36, '#1f3e32', '#356145', '#5d8a4b'],
      [0, -52, 38, 34, '#244a3a', '#43754d', '#739e4b'],
      [0, -78, 28, 30, '#2c5942', '#568a52', '#8eb34d'],
    ];
    for (const [cx, cy, rw, rh, deep, mid, hi] of tiers) {
      const traceTier = () => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - rh);
        ctx.quadraticCurveTo(cx + rw * 0.65, cy - rh * 0.25, cx + rw, cy + 8);
        ctx.quadraticCurveTo(cx + rw * 0.5, cy + 16, cx + rw * 0.2, cy + 10);
        ctx.quadraticCurveTo(cx, cy + 18, cx - rw * 0.2, cy + 10);
        ctx.quadraticCurveTo(cx - rw * 0.5, cy + 16, cx - rw, cy + 8);
        ctx.quadraticCurveTo(cx - rw * 0.65, cy - rh * 0.25, cx, cy - rh);
        ctx.closePath();
      };
      traceTier();
      ctx.fillStyle = deep;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.ellipse(cx - rw * 0.14, cy - rh * 0.18, rw * 0.85, rh * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.ellipse(cx - rw * 0.26, cy - rh * 0.36, rw * 0.48, rh * 0.45, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      traceTier();
      strokeInk(ctx, 3.6);
    }
  } else {
    // Authentic DrinkBox billowing multi-puff oak canopy (just like the screenshot!)
    const puffs = [];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + (rand() - 0.5) * 0.2;
      const rr = 34 + rand() * 14;
      puffs.push([Math.cos(ang) * rr * 1.12, -62 + Math.sin(ang) * rr * 0.86, 17 + rand() * 7]);
    }
    // 1. Thick outer ink silhouette pass
    ctx.fillStyle = INK;
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px, py, pr + 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, -64, 42, 0, Math.PI * 2);
    ctx.fill();

    // 2. Deep forest-teal underside canopy
    ctx.fillStyle = '#264234';
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, -64, 39, 0, Math.PI * 2);
    ctx.fill();

    // 3. Mid mossy sage leaf puffs with subtle scalloped ink arcs
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const px = Math.cos(ang) * 28 - 3;
      const py = -67 + Math.sin(ang) * 21;
      const pr = 14 + (i % 3) * 3;
      ctx.fillStyle = py < -68 ? '#698538' : '#436339';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(35, 27, 24, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }

    // 4. Warm golden-olive sunlit upper crown puffs (DrinkBox signature!)
    const topPuffs = [
      [-16, -80, 16, '#8da13e'],
      [4, -84, 17, '#95a840'],
      [20, -76, 13, '#7b913a'],
      [-6, -72, 15, '#7c943c'],
      [-22, -68, 13, '#6e8738'],
    ];
    for (const [px, py, pr, col] of topPuffs) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(35, 27, 24, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0.25, Math.PI - 0.35);
      ctx.stroke();
    }
    // Warm top-left sunlit olive highlight dots
    ctx.fillStyle = '#b4c253';
    ctx.beginPath();
    ctx.ellipse(-10, -86, 11, 5.5, -0.25, 0, Math.PI * 2);
    ctx.ellipse(8, -89, 8, 4.5, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMountain(ctx, x, y, sc = 1) {
  const sp = getPixelPropSprite('mountain');
  if (sp) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sp.canvas, -sp.anchorX, -sp.anchorY, sp.w, sp.h);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = SHADOW_AO;
  ctx.beginPath();
  ctx.ellipse(12, 10, 62, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  const tracePeak = () => {
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(-62, 10);
    ctx.lineTo(4, 18);
    ctx.lineTo(62, 10);
    ctx.closePath();
  };
  tracePeak();
  ctx.fillStyle = '#9e785a';
  ctx.fill();

  ctx.fillStyle = '#c49b72';
  ctx.beginPath();
  ctx.moveTo(0, -68);
  ctx.lineTo(-62, 10);
  ctx.lineTo(-10, 14);
  ctx.lineTo(2, -20);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#5c4a54';
  ctx.beginPath();
  ctx.moveTo(0, -68);
  ctx.lineTo(62, 10);
  ctx.lineTo(4, 18);
  ctx.lineTo(-2, -22);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#efe3c8';
  ctx.beginPath();
  ctx.moveTo(0, -68);
  ctx.lineTo(-22, -38);
  ctx.lineTo(-9, -30);
  ctx.lineTo(-1, -37);
  ctx.lineTo(10, -30);
  ctx.lineTo(22, -38);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3);

  tracePeak();
  strokeInk(ctx, 4.6);

  ctx.beginPath();
  ctx.moveTo(0, -36);
  ctx.lineTo(-2, -14);
  ctx.lineTo(4, 17);
  ctx.moveTo(-26, -12);
  ctx.lineTo(-14, -4);
  ctx.moveTo(22, -16);
  ctx.lineTo(34, -2);
  strokeInk(ctx, 2.4, INK_MID);
  ctx.restore();
}

// 3/4-View Painterly Hand-Inked Storybook Building (sized to ~2.7-3.2x character height!)
function drawBuilding(ctx, x, y, opts) {
  const {
    w = 112,
    h = 74,
    roof = '#9e3b3b',
    roofHi = '#c95c4d',
    wall = '#e6d7b8',
    trim = '#5e3c28',
    glow = '#ffcf5c',
    awning = null,
    stone = false,
    flag = null,
    seed = 42,
  } = opts;
  ctx.save();
  ctx.translate(x, y);

  // Soft ambient-occlusion shadow pool under walls
  ctx.fillStyle = SHADOW_AO;
  ctx.beginPath();
  ctx.ellipse(6, h / 2 + 4, w * 0.62, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Slightly slanted asymmetric DrinkBox walls
  const wallTop = -8;
  const wallBot = h / 2;
  const traceWall = () => {
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, wallBot);
    ctx.lineTo(-w / 2 - 2, wallTop);
    ctx.lineTo(w / 2 + 2, wallTop);
    ctx.lineTo(w / 2 - 4, wallBot);
    ctx.closePath();
  };
  traceWall();
  ctx.fillStyle = wall;
  ctx.fill();
  ctx.save();
  ctx.clip();
  if (stone) {
    drawStoneBrickCourse(
      ctx,
      -w / 2 - 4,
      wallTop,
      w + 8,
      wallBot - wallTop,
      ['#9e939e', '#8c808f', '#b09d8b', '#7b7182', '#a6968a'],
      seed,
      18,
      11,
    );
  } else {
    // Timber-frame storybook plaster + stone foundation plinth
    ctx.fillStyle = '#857870';
    ctx.fillRect(-w / 2 - 4, wallBot - 12, w + 8, 14);
    ctx.strokeStyle = INK_MID;
    ctx.lineWidth = 1.6;
    for (let sx = -w / 2; sx < w / 2; sx += 16) {
      ctx.strokeRect(sx, wallBot - 12, 16, 12);
    }
    // Dark wood corner & cross beams
    ctx.fillStyle = trim;
    ctx.fillRect(-w / 2 - 2, wallTop, 8, wallBot - wallTop);
    ctx.fillRect(w / 2 - 6, wallTop, 8, wallBot - wallTop);
    ctx.fillRect(-w / 2, wallTop + 14, w, 4);
  }
  // Right-side shadow wash
  ctx.fillStyle = 'rgba(28, 20, 32, 0.18)';
  ctx.fillRect(w * 0.18, wallTop, w * 0.4, wallBot - wallTop);
  ctx.restore();
  traceWall();
  strokeInk(ctx, 3.8);

  // Stone entry steps + tall arched wooden/stone doorway (sized for a 58px character!)
  ctx.fillStyle = '#b59d7a';
  ctx.beginPath();
  ctx.roundRect(-20, wallBot - 3, 40, 10, 3);
  ctx.fill();
  strokeInk(ctx, 2.8);

  ctx.fillStyle = '#4a2b1d';
  ctx.beginPath();
  ctx.roundRect(-14, wallBot - 33, 28, 33, [14, 14, 0, 0]);
  ctx.fill();
  strokeInk(ctx, 3.2);
  // Dark interior arch rim & door planks
  ctx.strokeStyle = INK_MID;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-4, wallBot - 31);
  ctx.lineTo(-4, wallBot);
  ctx.moveTo(4, wallBot - 31);
  ctx.lineTo(4, wallBot);
  ctx.stroke();
  ctx.fillStyle = '#e5b94c';
  ctx.beginPath();
  ctx.arc(8, wallBot - 15, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Warm amber arched windows with soft glow halo
  for (const wx of [-w / 2 + 16, w / 2 - 32]) {
    const wg = ctx.createRadialGradient(wx + 8, 8, 2, wx + 8, 8, 24);
    wg.addColorStop(0, 'rgba(255, 210, 95, 0.45)');
    wg.addColorStop(1, 'rgba(255, 210, 95, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(wx + 8, 8, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.roundRect(wx, 0, 16, 17, [8, 8, 2, 2]);
    ctx.fill();
    strokeInk(ctx, 2.6);
    ctx.beginPath();
    ctx.moveTo(wx + 8, 1);
    ctx.lineTo(wx + 8, 17);
    ctx.moveTo(wx, 9);
    ctx.lineTo(wx + 16, 9);
    strokeInk(ctx, 1.5, INK_MID);
  }

  // Optional striped scalloped awning
  if (awning) {
    ctx.fillStyle = awning;
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 4, wallTop - 1, w - 8, 11, 3);
    ctx.fill();
    strokeInk(ctx, 2.6);
  }

  // Hand-inked scalloped shingled roof with quirky slight peak sway
  const roofPeakY = -h / 2 - 22;
  const traceRoof = () => {
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 14, wallTop + 4);
    ctx.quadraticCurveTo(-w / 2 - 2, roofPeakY + 8, -w / 2 + 16, roofPeakY);
    ctx.quadraticCurveTo(0, roofPeakY - 5, w / 2 - 14, roofPeakY + 2);
    ctx.quadraticCurveTo(w / 2 + 4, roofPeakY + 10, w / 2 + 14, wallTop + 4);
    ctx.quadraticCurveTo(0, wallTop + 9, -w / 2 - 14, wallTop + 4);
    ctx.closePath();
  };
  traceRoof();
  ctx.fillStyle = roof;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Sunlit upper slope gradient
  const rg = ctx.createLinearGradient(0, roofPeakY, 0, wallTop + 6);
  rg.addColorStop(0, roofHi);
  rg.addColorStop(0.55, roof);
  rg.addColorStop(1, 'rgba(30, 18, 22, 0.35)');
  ctx.fillStyle = rg;
  ctx.fillRect(-w / 2 - 16, roofPeakY - 8, w + 32, wallTop - roofPeakY + 20);
  // Hand-inked scalloped shingle rows
  ctx.strokeStyle = 'rgba(35, 27, 24, 0.42)';
  ctx.lineWidth = 1.6;
  for (let sy = roofPeakY + 10; sy < wallTop + 2; sy += 11) {
    ctx.beginPath();
    for (let sx = -w / 2 - 12; sx < w / 2 + 12; sx += 14) {
      ctx.arc(sx + 7, sy, 7, 0.15, Math.PI - 0.15);
    }
    ctx.stroke();
  }
  ctx.restore();
  traceRoof();
  strokeInk(ctx, 4.2);

  // Quirky crooked stone chimney
  ctx.fillStyle = '#7e7378';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 26, roofPeakY + 4);
  ctx.lineTo(w / 2 - 29, roofPeakY - 14);
  ctx.lineTo(w / 2 - 12, roofPeakY - 16);
  ctx.lineTo(w / 2 - 11, roofPeakY + 5);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3);

  if (flag) {
    drawPennantFlag(ctx, -w / 2 + 16, roofPeakY + 2, flag, 34, 1);
  }
  ctx.restore();
}

// Authentic Nobody Saves the World Striped Stitched Circus/Market Tent!
function drawCircusTent(ctx, x, y, w = 136, h = 112, stripeA = '#c93847', stripeB = '#f0e2c4') {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = SHADOW_AO;
  ctx.beginPath();
  ctx.ellipse(6, h * 0.36, w * 0.62, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  const baseY = h * 0.32;
  const topY = -h * 0.52;
  const traceBody = () => {
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, baseY);
    ctx.quadraticCurveTo(-w * 0.44, -8, 0, topY);
    ctx.quadraticCurveTo(w * 0.44, -8, w * 0.48, baseY);
    ctx.quadraticCurveTo(0, baseY + 12, -w * 0.48, baseY);
    ctx.closePath();
  };
  traceBody();
  ctx.fillStyle = stripeB;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Alternating curved tent stripes
  const stripes = 7;
  for (let i = 0; i < stripes; i++) {
    if (i % 2 === 0) {
      const t0 = -0.52 + (i / stripes) * 1.04;
      const t1 = -0.52 + ((i + 1) / stripes) * 1.04;
      ctx.fillStyle = stripeA;
      ctx.beginPath();
      ctx.moveTo(0, topY);
      ctx.lineTo(w * t0, baseY + 18);
      ctx.lineTo(w * t1, baseY + 18);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Painterly shade on right side
  ctx.fillStyle = 'rgba(28, 18, 32, 0.24)';
  ctx.fillRect(w * 0.14, topY, w * 0.4, h);
  ctx.restore();
  traceBody();
  strokeInk(ctx, 4.2);

  // Scalloped horizontal valance band
  ctx.fillStyle = stripeA;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -2);
  for (let i = 0; i < 6; i++) {
    const sx = -w * 0.5 + (i / 6) * w;
    const nx = -w * 0.5 + ((i + 1) / 6) * w;
    ctx.quadraticCurveTo((sx + nx) / 2, 12, nx, -2);
  }
  ctx.lineTo(w * 0.48, -12);
  ctx.lineTo(-w * 0.48, -12);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3);

  // Open theatrical archway + red carpet
  ctx.fillStyle = '#231624';
  ctx.beginPath();
  ctx.roundRect(-22, baseY - 38, 44, 40, [22, 22, 0, 0]);
  ctx.fill();
  strokeInk(ctx, 3.4);
  ctx.fillStyle = '#d44858';
  ctx.beginPath();
  ctx.moveTo(-14, baseY + 2);
  ctx.lineTo(14, baseY + 2);
  ctx.lineTo(20, baseY + 22);
  ctx.lineTo(-20, baseY + 22);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 2.6);

  drawPennantFlag(ctx, 0, topY + 2, '#e5b94c', 36, 1);
  ctx.restore();
}

// Authentic Nobody Saves the World Stone Castle Keep / Turret (like screenshot #3!)
function drawCastleTower(ctx, x, y, w = 78, h = 112, roofCol = '#685b7a', flagCol = '#b82c38') {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = SHADOW_AO;
  ctx.beginPath();
  ctx.ellipse(5, h * 0.42, w * 0.62, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  const topY = -h * 0.36;
  const botY = h * 0.4;
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, botY);
  ctx.lineTo(-w * 0.5, topY);
  ctx.lineTo(w * 0.5, topY);
  ctx.lineTo(w * 0.46, botY);
  ctx.closePath();
  ctx.fillStyle = '#8f8394';
  ctx.fill();
  ctx.save();
  ctx.clip();
  drawStoneBrickCourse(
    ctx,
    -w * 0.52,
    topY,
    w * 1.04,
    botY - topY,
    ['#9c8fa1', '#887b8f', '#ad9c8a', '#74697d', '#96877d'],
    Math.abs(Math.round(x + y)) + 3,
    18,
    12,
  );
  ctx.fillStyle = 'rgba(26, 20, 34, 0.22)';
  ctx.fillRect(w * 0.14, topY, w * 0.4, botY - topY);
  ctx.restore();
  strokeInk(ctx, 4);

  // Stone crenellated battlements
  const bw = w * 1.12;
  ctx.fillStyle = '#9c8fa1';
  ctx.beginPath();
  ctx.roundRect(-bw / 2, topY - 12, bw, 16, 4);
  ctx.fill();
  strokeInk(ctx, 3.6);
  for (const mx of [-bw * 0.36, 0, bw * 0.36]) {
    ctx.fillStyle = '#b0a2b5';
    ctx.beginPath();
    ctx.roundRect(mx - 8, topY - 22, 16, 12, 2);
    ctx.fill();
    strokeInk(ctx, 2.8);
  }

  // Conical shingled turret roof
  ctx.fillStyle = roofCol;
  ctx.beginPath();
  ctx.moveTo(-w * 0.48, topY - 12);
  ctx.quadraticCurveTo(-4, topY - 62, 0, topY - 68);
  ctx.quadraticCurveTo(6, topY - 62, w * 0.48, topY - 12);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4);

  // Glowing arched arrow-slit window
  ctx.fillStyle = '#ffcf5c';
  ctx.beginPath();
  ctx.roundRect(-7, topY + 20, 14, 22, [7, 7, 2, 2]);
  ctx.fill();
  strokeInk(ctx, 2.6);

  if (flagCol) {
    drawPennantFlag(ctx, 0, topY - 66, flagCol, 34, 1);
  }
  ctx.restore();
}

// Pokémon Emerald-inspired strictly horizontal & vertical orthogonal road renderer
// with zero harsh black borders and soft biome-matched environment blending.
function drawBlendedRoad(ctx, road, bounds) {
  const pts =
    Array.isArray(road.points) && road.points.length >= 2
      ? road.points
      : [road.from, road.to].filter(Boolean);
  if (pts.length < 2) return;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [px, py] of pts) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  if (
    bounds &&
    (maxX + 90 < bounds.minX ||
      minX - 90 > bounds.maxX ||
      maxY + 90 < bounds.minY ||
      minY - 90 > bounds.maxY)
  ) {
    return;
  }

  const rFrom = ROAD_STYLE_BY_THEME[road.fromTheme] || ROAD_STYLE_BY_THEME.grassland;
  const rTo = ROAD_STYLE_BY_THEME[road.toTheme] || rFrom;
  const pStart = pts[0];
  const pEnd = pts[pts.length - 1];
  const width = 58;

  const traceOrtho = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  };

  ctx.save();
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';

  // 1. Soft feathered biome-transition verge (replaces harsh black comic outline!)
  const vg = ctx.createLinearGradient(pStart[0], pStart[1], pEnd[0], pEnd[1]);
  vg.addColorStop(0, rFrom.verge);
  vg.addColorStop(1, rTo.verge);
  traceOrtho();
  ctx.strokeStyle = vg;
  ctx.lineWidth = width + 24;
  ctx.stroke();

  // 2. Subtle recessed ground contact edge (natural earthen seam)
  traceOrtho();
  ctx.strokeStyle = 'rgba(46, 40, 28, 0.14)';
  ctx.lineWidth = width + 7;
  ctx.stroke();

  // 3. Main biome-blended walkable surface
  const bg = ctx.createLinearGradient(pStart[0], pStart[1], pEnd[0], pEnd[1]);
  bg.addColorStop(0, rFrom.base);
  bg.addColorStop(1, rTo.base);
  traceOrtho();
  ctx.strokeStyle = bg;
  ctx.lineWidth = width;
  ctx.stroke();

  // 4. Sunlit inner crown + 32-bit Style-C cobblestone masonry texture
  const cg = ctx.createLinearGradient(pStart[0], pStart[1], pEnd[0], pEnd[1]);
  cg.addColorStop(0, rFrom.center);
  cg.addColorStop(1, rTo.center);
  traceOrtho();
  ctx.strokeStyle = cg;
  ctx.lineWidth = width - 16;
  ctx.stroke();

  if (road.fromTheme !== 'cyberpunk' && road.fromTheme !== 'space') {
    const cobblePat = getStyleCPattern(ctx, road.fromTheme === 'city' ? 'city' : 'cobble');
    if (cobblePat) {
      ctx.save();
      ctx.globalAlpha = 0.56;
      traceOrtho();
      ctx.strokeStyle = cobblePat;
      ctx.lineWidth = width - 8;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Crisp pixel-art / biome organic surface textures + encroaching edge tufts
  const rand = mulberry32(Math.round(pStart[0] * 13 + pEnd[1] * 7));
  for (let s = 0; s < pts.length - 1; s++) {
    const [x1, y1] = pts[s];
    const [x2, y2] = pts[s + 1];
    const horiz = Math.abs(y2 - y1) < 2;
    const segLen = Math.hypot(x2 - x1, y2 - y1);
    const step = 30;
    const count = Math.max(1, Math.floor(segLen / step));
    const dx = (x2 - x1) / count;
    const dy = (y2 - y1) / count;
    const segFrac = (s + 0.5) / Math.max(1, pts.length - 1);
    const spec = segFrac < 0.5 ? rFrom : rTo;

    for (let k = 0; k <= count; k++) {
      const px = x1 + dx * k;
      const py = y1 + dy * k;
      if (!inBounds(bounds, px, py, 75)) continue;

      if (spec.kind === 'pixel-sand') {
        // Subtle sunlit pebbles & soil flecks
        ctx.fillStyle = spec.accent;
        ctx.globalAlpha = 0.36;
        const ox = (rand() - 0.5) * 20;
        const oy = (rand() - 0.5) * 20;
        ctx.fillRect(px + ox - 3, py + oy - 2, 6, 4);
        if (k % 3 === 0) {
          ctx.fillStyle = '#fff5dc';
          ctx.globalAlpha = 0.32;
          ctx.fillRect(px - ox * 0.6 - 2, py - oy * 0.6 - 1.5, 4, 3);
        }

        // Encroaching grass tufts / sand wisps breaking up the straight road edge naturally!
        ctx.globalAlpha = 0.86;
        for (const dir of [-1, 1]) {
          if ((k + (dir > 0 ? 1 : 0)) % 2 !== 0) continue;
          const edgeOff = dir * (width / 2 - 2 + rand() * 5);
          const ex = horiz ? px + (rand() - 0.5) * 8 : px + edgeOff;
          const ey = horiz ? py + edgeOff : py + (rand() - 0.5) * 8;
          ctx.fillStyle = spec.tuftA;
          ctx.fillRect(ex - 5, ey - 4, 10, 8);
          ctx.fillStyle = spec.tuftB;
          ctx.fillRect(ex - 3, ey - 2, 6, 4);
        }
      } else if (spec.kind === 'flagstone' || spec.kind === 'moss-stone') {
        // Orthogonal grid-aligned stone slabs without harsh black borders
        ctx.globalAlpha = 0.34;
        ctx.strokeStyle = spec.accent;
        ctx.lineWidth = 1.6;
        const bw = horiz ? 24 : 18;
        const bh = horiz ? 18 : 24;
        const lane = k % 2 === 0 ? -10 : 10;
        const sx = horiz ? px - bw / 2 : px + lane - bw / 2;
        const sy = horiz ? py + lane - bh / 2 : py - bh / 2;
        ctx.beginPath();
        ctx.roundRect(sx, sy, bw, bh, 3);
        ctx.stroke();

        if (spec.kind === 'moss-stone' && k % 2 === 0) {
          ctx.globalAlpha = 0.72;
          const side = (k % 4 === 0 ? 1 : -1) * (width / 2 + 1);
          ctx.fillStyle = spec.tuftA;
          ctx.beginPath();
          ctx.arc(horiz ? px : px + side, horiz ? py + side : py, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (spec.kind === 'sidewalk') {
        ctx.globalAlpha = 0.36;
        ctx.strokeStyle = spec.accent;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        if (horiz) {
          ctx.moveTo(px, py - width / 2 + 6);
          ctx.lineTo(px, py + width / 2 - 6);
        } else {
          ctx.moveTo(px - width / 2 + 6, py);
          ctx.lineTo(px + width / 2 - 6, py);
        }
        ctx.stroke();
      } else if (spec.kind === 'circuit') {
        ctx.globalAlpha = 0.48;
        ctx.strokeStyle = spec.accent;
        ctx.lineWidth = 2.2;
        for (const sOff of [-width / 2 + 6, width / 2 - 6]) {
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(px - 10, py + sOff);
            ctx.lineTo(px + 10, py + sOff);
          } else {
            ctx.moveTo(px + sOff, py - 10);
            ctx.lineTo(px + sOff, py + 10);
          }
          ctx.stroke();
        }
      } else if (spec.kind === 'stardust') {
        ctx.globalAlpha = 0.58;
        ctx.fillStyle = k % 2 === 0 ? spec.tuftA : spec.tuftB;
        ctx.beginPath();
        ctx.arc(px + (rand() - 0.5) * 28, py + (rand() - 0.5) * 28, 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (spec.kind === 'boardwalk') {
        ctx.globalAlpha = 0.34;
        ctx.strokeStyle = spec.accent;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        if (horiz) {
          ctx.moveTo(px, py - width / 2 + 5);
          ctx.lineTo(px, py + width / 2 - 5);
        } else {
          ctx.moveTo(px - width / 2 + 5, py);
          ctx.lineTo(px + width / 2 - 5, py);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

// Welcoming Open Central Starlight Spawn Plaza (302 星光集會廣場)
function drawSpawnPlaza(ctx, plaza, bounds, landmarkImages = null) {
  if (!plaza) return;
  const { x, y, rx = 280, ry = 210 } = plaza;
  if (!inBounds(bounds, x, y, Math.max(rx, ry) + 120)) return;

  ctx.save();
  ctx.translate(x, y);

  // Soft mossy olive border feathering into the meadow (Style C Cozy Pixel)
  ctx.fillStyle = 'rgba(68, 108, 56, 0.68)';
  ctx.beginPath();
  ctx.roundRect(-rx - 22, -ry - 22, (rx + 22) * 2, (ry + 22) * 2, 34);
  ctx.fill();

  // Outer weathered warm sandstone terrace
  ctx.fillStyle = '#9e8562';
  ctx.beginPath();
  ctx.roundRect(-rx, -ry, rx * 2, ry * 2, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(58, 46, 34, 0.38)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Inner warm 32-bit pixel cobblestone courtyard
  ctx.fillStyle = getPixelTerrainPattern(ctx, 'cobble') || '#baa37e';
  ctx.beginPath();
  ctx.roundRect(-rx + 18, -ry + 18, (rx - 18) * 2, (ry - 18) * 2, 16);
  ctx.fill();

  // Subtle orthogonal flagstone tile grid
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-rx + 18, -ry + 18, (rx - 18) * 2, (ry - 18) * 2, 16);
  ctx.clip();
  ctx.strokeStyle = 'rgba(84, 68, 48, 0.28)';
  ctx.lineWidth = 1.6;
  for (let gx = -rx; gx <= rx; gx += 44) {
    ctx.beginPath();
    ctx.moveTo(gx, -ry);
    ctx.lineTo(gx, ry);
    ctx.stroke();
  }
  for (let gy = -ry; gy <= ry; gy += 44) {
    ctx.beginPath();
    ctx.moveTo(-rx, gy);
    ctx.lineTo(rx, gy);
    ctx.stroke();
  }
  ctx.restore();

  const plazaSprite = landmarkImages?.get('spawn-fountain');
  if (
    plazaSprite &&
    plazaSprite.complete &&
    plazaSprite.naturalWidth > 0 &&
    plazaSprite.naturalHeight > 0
  ) {
    const pw = rx * 2.04;
    const ph = ry * 2.04;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-rx - 4, -ry - 4, (rx + 4) * 2, (ry + 4) * 2, 26);
    ctx.clip();
    ctx.drawImage(plazaSprite, -pw / 2, -ph / 2, pw, ph);
    ctx.restore();
    ctx.restore();
    return;
  }

  // 4 cardinal entrance welcome runner mats aligned with N/S/E/W orthogonal avenues
  ctx.fillStyle = '#ad946f';
  ctx.fillRect(-34, -ry - 6, 68, 46);
  ctx.fillRect(-34, ry - 40, 68, 46);
  ctx.fillRect(-rx - 6, -34, 46, 68);
  ctx.fillRect(rx - 40, -34, 46, 68);

  const pxFountain = getPixelFountainSprite();
  if (pxFountain) {
    // 4 warm wooden benches + cozy flowerbeds framing the Starlight Plaza
    const beds = [
      [-rx + 28, -ry + 28, 72, 24],
      [rx - 100, -ry + 28, 72, 24],
      [-rx + 28, ry - 52, 72, 24],
      [rx - 100, ry - 52, 72, 24],
    ];
    for (const [bx, by, bw, bh] of beds) {
      ctx.fillStyle = '#476b32';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 6);
      ctx.fill();
      ctx.fillStyle = '#6e9c46';
      ctx.fillRect(bx + 4, by + 4, bw - 8, bh - 8);
      for (let fx = bx + 10; fx < bx + bw - 10; fx += 14) {
        ctx.fillStyle = fx % 28 === 0 ? '#f5cb5c' : '#eb6b7f';
        ctx.fillRect(fx, by + 8, 6, 6);
      }
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      pxFountain.canvas,
      -pxFountain.w / 2,
      -pxFountain.h / 2 - 6,
      pxFountain.w,
      pxFountain.h,
    );
    ctx.restore();
    ctx.restore();
    return;
  }

  // Decorative inlaid 8-point Starlight Compass Rose mosaic around fountain
  ctx.fillStyle = 'rgba(214, 174, 96, 0.34)';
  ctx.beginPath();
  ctx.arc(0, 0, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(176, 134, 62, 0.45)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = 'rgba(245, 198, 72, 0.42)';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? 96 : 42;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Central sculpted stone Starlight Fountain
  ctx.fillStyle = SHADOW_AO;
  ctx.beginPath();
  ctx.ellipse(6, 10, 60, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d6ccb4';
  ctx.beginPath();
  ctx.ellipse(0, 2, 56, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 2.8);

  ctx.fillStyle = '#3fb8d6';
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#74dcf0';
  ctx.beginPath();
  ctx.ellipse(-4, -3, 30, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fountain pedestal & star finial
  ctx.fillStyle = '#e8dfc8';
  ctx.beginPath();
  ctx.ellipse(0, -10, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 2.2);
  ctx.fillStyle = '#f5cb5c';
  ctx.beginPath();
  ctx.arc(0, -22, 8, 0, Math.PI * 2);
  ctx.fill();

  // 4 corner manicured flowerbeds + cozy wooden benches
  const flowerCols = ['#f472b6', '#facc15', '#38bdf8', '#fb923c'];
  for (const [cx, cy, idx] of [
    [-rx + 56, -ry + 52, 0],
    [rx - 56, -ry + 52, 1],
    [-rx + 56, ry - 52, 2],
    [rx - 56, ry - 52, 3],
  ]) {
    ctx.fillStyle = '#60ad52';
    ctx.beginPath();
    ctx.roundRect(cx - 28, cy - 18, 56, 36, 10);
    ctx.fill();
    ctx.fillStyle = flowerCols[idx];
    for (const [fx, fy] of [
      [-14, -5],
      [0, 5],
      [14, -4],
      [-5, 8],
      [10, 7],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + fx, cy + fy, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const [bx, by] of [
    [-130, -ry + 42],
    [130, -ry + 42],
    [-130, ry - 42],
    [130, ry - 42],
  ]) {
    ctx.fillStyle = '#8f5e38';
    ctx.beginPath();
    ctx.roundRect(bx - 22, by - 7, 44, 14, 3);
    ctx.fill();
    strokeInk(ctx, 2);
  }

  ctx.restore();
}

// Authentic Nobody Saves the World Cobblestone River Bridge (exact homage to screenshot #3!)
function drawBridge(ctx, bridge, bounds) {
  const [x1, y1] = bridge.from;
  const [x2, y2] = bridge.to;
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (!inBounds(bounds, midX, midY, len * 0.6 + 120)) return;

  const style = bridge.style || 'stone';
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const deckW = 74;

  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);

  // Soft water drop shadow below bridge
  ctx.fillStyle = 'rgba(14, 48, 46, 0.45)';
  ctx.beginPath();
  ctx.roundRect(-4, -deckW / 2 + 12, len + 8, deckW + 6, 6);
  ctx.fill();

  // Bridge stone deck + staggered individual bricks
  ctx.beginPath();
  ctx.roundRect(0, -deckW / 2, len, deckW, 4);
  ctx.fillStyle =
    style === 'space'
      ? '#4b3b6e'
      : style === 'cyber'
        ? '#3f325c'
        : style === 'wood'
          ? '#9e6b42'
          : '#a68d70';
  ctx.fill();

  const palette =
    style === 'space'
      ? ['#695494', '#55427d', '#7b63a8', '#463669']
      : style === 'cyber'
        ? ['#5c477d', '#493769', '#6e5694', '#3c2c59']
        : style === 'wood'
          ? ['#b87e4b', '#a36c3e', '#8f5d34', '#c48d5a']
          : ['#bda484', '#a89074', '#967f66', '#c7b091', '#8c7660'];
  drawStoneBrickCourse(ctx, 0, -deckW / 2, len, deckW, palette, Math.round(x1 + y2), 20, 13);

  ctx.beginPath();
  ctx.roundRect(0, -deckW / 2, len, deckW, 4);
  strokeInk(ctx, 4.2);

  // Dark-iron side balustrades with small riveted posts (exact match to screenshot #3!)
  const railCol = style === 'space' ? '#b388eb' : style === 'cyber' ? '#45d9e8' : '#6b727d';
  for (const ry of [-deckW / 2 - 4, deckW / 2 - 4]) {
    ctx.fillStyle = railCol;
    ctx.beginPath();
    ctx.roundRect(-2, ry, len + 4, 8, 2);
    ctx.fill();
    strokeInk(ctx, 2.8);
    for (let px = 14; px < len - 10; px += 24) {
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath();
      ctx.roundRect(px - 3, ry - 2, 6, 12, 2);
      ctx.fill();
      strokeInk(ctx, 2.2);
    }
  }

  // Chunky stone bridge-end bollards
  for (const px of [0, len]) {
    for (const py of [-deckW / 2, deckW / 2]) {
      ctx.fillStyle = '#8c858f';
      ctx.beginPath();
      ctx.roundRect(px - 8, py - 8, 16, 16, 4);
      ctx.fill();
      strokeInk(ctx, 3);
    }
  }
  ctx.restore();

  // Crimson pennant flags flanking the ends of the bridge (just like screenshot #3!)
  const nx = -(y2 - y1) / Math.max(1, len);
  const ny = (x2 - x1) / Math.max(1, len);
  drawPennantFlag(ctx, x1 + nx * 46, y1 + ny * 46, '#b82c38', 54, 1);
  drawPennantFlag(ctx, x2 + nx * 46, y2 + ny * 46, '#b82c38', 54, 1);
}

// Elevated Signature Game Zone Courtyard (makes playable game portals unmistakably distinct
// from general background terrain and decorative props!)
function drawGameZoneStage(ctx, p, bounds) {
  if (!inBounds(bounds, p.x, p.y, 380)) return;
  const isFacility = p.kind === 'route' && p.gameType !== 'market';
  const accent = p.accent || '#f5cb5c';
  const rx = p.bld === 'arena' || p.bld === 'track' ? 210 : p.bld === 'shrine' ? 195 : 172;
  const ry = p.bld === 'arena' || p.bld === 'track' ? 148 : p.bld === 'shrine' ? 138 : 122;

  ctx.save();
  ctx.translate(p.x, p.y + 10);

  // 1. Soft atmospheric ambient spotlight separating the playable zone from scenery
  const halo = ctx.createRadialGradient(
    0,
    0,
    Math.min(rx, ry) * 0.45,
    0,
    0,
    Math.max(rx, ry) * 1.24,
  );
  halo.addColorStop(0, isFacility ? 'rgba(245, 203, 92, 0.22)' : 'rgba(255, 244, 212, 0.16)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 1.25, ry * 1.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Elevated beveled plinth drop shadow
  ctx.fillStyle = 'rgba(12, 18, 16, 0.42)';
  ctx.beginPath();
  ctx.roundRect(-rx + 4, -ry + 10, rx * 2, ry * 2, 22);
  ctx.fill();

  // 3. Outer plinth curb (distinct game-stage frame)
  const isDarkZone = p.theme === 'cyberpunk' || p.theme === 'space' || p.theme === 'city';
  ctx.fillStyle = isDarkZone ? '#25233c' : '#735e46';
  ctx.beginPath();
  ctx.roundRect(-rx, -ry, rx * 2, ry * 2, 20);
  ctx.fill();

  // 4. Inner raised themed 32-bit pixel courtyard floor
  const stagePatKind =
    p.theme === 'cyberpunk'
      ? 'cyberpunk'
      : p.theme === 'space'
        ? 'space'
        : p.theme === 'city'
          ? 'city'
          : p.theme === 'desert'
            ? 'desert'
            : p.biome === 'quacks'
              ? 'forest'
              : 'cobble';
  ctx.fillStyle =
    getPixelTerrainPattern(ctx, stagePatKind) ||
    (isDarkZone ? '#25233c' : p.theme === 'desert' ? '#c99762' : '#ab9470');
  ctx.beginPath();
  ctx.roundRect(-rx + 10, -ry + 10, (rx - 10) * 2, (ry - 10) * 2, 14);
  ctx.fill();

  // 5. Accent-tinted signature inner trim line (dashed for facility, crisp solid for game!)
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = isFacility ? 0.58 : 0.78;
  ctx.lineWidth = isFacility ? 2.6 : 3.6;
  if (isFacility) ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.roundRect(-rx + 16, -ry + 16, (rx - 16) * 2, (ry - 16) * 2, 10);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 6. Game-specific iconic floor motif inside the courtyard
  ctx.save();
  ctx.globalAlpha = 0.28;
  const b = p.bld;
  if (b === 'draw') {
    // Colorful paint splatters across artist courtyard
    for (const [sx, sy, sr, sc] of [
      [-110, 42, 26, '#38bdf8'],
      [115, 36, 22, '#f43f5e'],
      [-92, -62, 20, '#facc15'],
      [104, -54, 18, '#a855f7'],
    ]) {
      ctx.fillStyle = sc;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (b === 'minimal') {
    // Bold Bauhaus primary-color corner tiles
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-rx + 22, -ry + 22, 62, 46);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(rx - 84, ry - 68, 62, 46);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(rx - 52, -ry + 48, 22, 0, Math.PI * 2);
    ctx.fill();
  } else if (b === 'quacks' || b === 'coc' || b === 'crystal') {
    // Glowing arcane / eldritch / starlight concentric ritual rings
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(0, 6, rx * 0.78, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.ellipse(0, 6, rx * 0.58, ry * 0.54, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (b === 'thunder' || b === 'track') {
    // Checkered racing start/finish threshold strip
    ctx.globalAlpha = 0.55;
    for (let i = -5; i <= 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#1e293b';
      ctx.fillRect(i * 18 - 9, ry - 32, 18, 12);
    }
  } else if (b === 'poker') {
    // Emerald felt casino carpet rim
    ctx.fillStyle = '#059669';
    ctx.beginPath();
    ctx.roundRect(-rx + 26, -ry + 26, (rx - 26) * 2, (ry - 26) * 2, 12);
    ctx.fill();
  } else if (b === 'market') {
    // Glowing red/green K-line floor stripes
    ctx.globalAlpha = 0.4;
    for (const [kx, kh, kc] of [
      [-115, 48, '#22c55e'],
      [-92, 64, '#ef4444'],
      [92, 54, '#22c55e'],
      [115, 72, '#ef4444'],
    ]) {
      ctx.fillStyle = kc;
      ctx.fillRect(kx - 7, ry - 26 - kh, 14, kh);
    }
  } else if (b === 'vinyl' || b === 'radar' || b === 'bar') {
    // Concentric neon pulse rings
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 4, rx * 0.8, ry * 0.74, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 7. Southern Welcome Entry Threshold Mat (clear Pokémon-Gym-style "ENTER HERE" cue!)
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.roundRect(-42, ry - 12, 84, 22, 6);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(20, 18, 24, 0.75)';
  ctx.beginPath();
  ctx.roundRect(-34, ry - 7, 68, 12, 4);
  ctx.fill();

  // 8. 4 Corner Glowing Beacons / Pillars marking the exact playable stage footprint
  for (const [bx, by] of [
    [-rx + 12, -ry + 12],
    [rx - 12, -ry + 12],
    [-rx + 12, ry - 12],
    [rx - 12, ry - 12],
  ]) {
    ctx.fillStyle = '#2d2622';
    ctx.beginPath();
    ctx.arc(bx, by, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(bx, by - 1, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// Grand 3/4-View RPG Landmarks seated atop their Signature Game Zone Stage
function drawPortalLandmark(ctx, p, bounds, landmarkImages = null) {
  if (!inBounds(bounds, p.x, p.y, 380)) return;
  drawGameZoneStage(ctx, p, bounds);
  // Prefer external transparent WebP sprite if provided, else use unified 32-bit pixel bakery sprite
  const extSprite = landmarkImages?.get(p.id);
  if (extSprite && extSprite.complete && extSprite.naturalWidth > 0) {
    const isWide = p.bld === 'arena' || p.bld === 'track';
    const maxW = isWide ? 340 : 280;
    const maxH = isWide ? 280 : 250;
    const sc = Math.min(maxW / extSprite.naturalWidth, maxH / extSprite.naturalHeight);
    const dw = extSprite.naturalWidth * sc;
    const dh = extSprite.naturalHeight * sc;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(extSprite, p.x - dw / 2, p.y + 42 - dh, dw, dh);
    ctx.restore();
    return;
  }
  const pxBld = getPixelLandmarkSprite(p);
  if (pxBld) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pxBld.canvas, p.x - pxBld.anchorX, p.y + 46 - pxBld.anchorY, pxBld.w, pxBld.h);
    ctx.restore();
    return;
  }
  const { bld } = p;
  const x = 0;
  const y = 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1.16, 1.16);

  if (bld === 'shrine') {
    // Grand Crenellated Castle Keep Courtyard (Central Spawn Plaza!)
    drawCourtyardPad(ctx, x, y + 18, 128, 76, 101);
    drawCastleTower(ctx, x - 68, y - 18, 62, 92, '#7d3948', '#b82c38');
    drawCastleTower(ctx, x + 68, y - 18, 62, 92, '#7d3948', '#b82c38');
    drawBuilding(ctx, x, y - 4, {
      w: 118,
      h: 82,
      roof: '#b36b24',
      roofHi: '#e3a544',
      wall: '#d9ccb2',
      glow: '#ffdb6e',
      stone: true,
      flag: '#b82c38',
      seed: 102,
    });
  } else if (bld === 'tavern') {
    drawCourtyardPad(ctx, x, y + 22, 94, 54, 103);
    drawBuilding(ctx, x, y, {
      w: 114,
      h: 74,
      roof: '#9e3b24',
      roofHi: '#d46a3e',
      wall: '#e8d9bc',
      awning: '#b83830',
      flag: '#d98a36',
      seed: 104,
    });
  } else if (bld === 'library') {
    drawCourtyardPad(ctx, x, y + 22, 98, 56, 105);
    drawCastleTower(ctx, x - 56, y - 14, 50, 80, '#2c588c', null);
    drawBuilding(ctx, x + 10, y, {
      w: 108,
      h: 74,
      roof: '#2d588f',
      roofHi: '#5a8dc4',
      wall: '#e3dec8',
      glow: '#9ee8ff',
      stone: true,
      seed: 106,
    });
  } else if (bld === 'gift') {
    // DrinkBox Striped Circus Gift Tent!
    drawCourtyardPad(ctx, x, y + 26, 102, 56, 107);
    drawCircusTent(ctx, x, y - 4, 146, 118, '#c9385f', '#f0e3c7');
  } else if (bld === 'majority') {
    drawCourtyardPad(ctx, x, y + 22, 98, 56, 108);
    drawCircusTent(ctx, x, y - 4, 140, 112, '#b8333a', '#3c68a3');
  } else if (bld === 'bluff') {
    drawCourtyardPad(ctx, x, y + 20, 96, 54, 109);
    // Warm desert oasis pond beside tavern
    ctx.fillStyle = '#3bb898';
    ctx.beginPath();
    ctx.ellipse(x + 76, y + 18, 36, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3.6);
    ctx.fillStyle = 'rgba(205, 255, 236, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x + 68, y + 14, 14, 6, -0.2, 0, Math.PI * 2);
    ctx.fill();
    drawBuilding(ctx, x - 8, y, {
      w: 108,
      h: 70,
      roof: '#944a24',
      roofHi: '#d48238',
      wall: '#ebd8b0',
      awning: '#c9762e',
      seed: 110,
    });
  } else if (bld === 'arena') {
    // Grand Crenellated Stone Colosseum
    ctx.fillStyle = SHADOW_AO;
    ctx.beginPath();
    ctx.ellipse(x + 10, y + 16, 148, 94, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y, 144, 92, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#998b8f';
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawStoneBrickCourse(
      ctx,
      -150,
      -96,
      300,
      192,
      ['#a89a99', '#94868c', '#baaa99', '#80747d'],
      111,
      22,
      14,
    );
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(x, y, 144, 92, 0, 0, Math.PI * 2);
    strokeInk(ctx, 5);

    ctx.fillStyle = '#d4b887';
    ctx.beginPath();
    ctx.ellipse(x, y, 98, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 4);

    // Arena runes & glowing center sigil
    ctx.strokeStyle = '#c4582e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, 42, 24, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#d46032';
    ctx.beginPath();
    ctx.ellipse(x, y, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2.8);
    for (const wx of [-74, 74]) {
      ctx.fillStyle = '#4ad8c4';
      ctx.beginPath();
      ctx.arc(x + wx, y, 12, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, 3);
    }
    drawPennantFlag(ctx, -110, -48, '#b82c38', 48, 1);
    drawPennantFlag(ctx, 110, -48, '#2f6ea8', 48, -1);
  } else if (bld === 'thunder') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 46;
    ctx.beginPath();
    ctx.ellipse(x, y, 166, 82, -0.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#6b5344';
    ctx.lineWidth = 36;
    ctx.beginPath();
    ctx.ellipse(x, y, 166, 82, -0.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#e5b94c';
    ctx.lineWidth = 4;
    ctx.setLineDash([16, 14]);
    ctx.beginPath();
    ctx.ellipse(x, y, 166, 82, -0.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    drawBuilding(ctx, x, y - 10, {
      w: 102,
      h: 68,
      roof: '#b34c24',
      roofHi: '#df8342',
      wall: '#dfc399',
      flag: '#e5b94c',
      seed: 112,
    });
  } else if (bld === 'track') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 46;
    ctx.beginPath();
    ctx.ellipse(x, y, 166, 84, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#b8424a';
    ctx.lineWidth = 36;
    ctx.beginPath();
    ctx.ellipse(x, y, 166, 84, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#f2e8d0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, 176, 92, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y, 156, 76, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    drawBuilding(ctx, x, y - 8, {
      w: 102,
      h: 68,
      roof: '#2d7a56',
      roofHi: '#59a874',
      wall: '#efe8d5',
      flag: '#b82c38',
      seed: 113,
    });
  } else if (bld === 'draw') {
    drawCourtyardPad(ctx, x, y + 22, 98, 56, 114);
    drawBuilding(ctx, x, y, {
      w: 114,
      h: 76,
      roof: '#2d78a6',
      roofHi: '#62b2d9',
      wall: '#f5efe0',
      awning: '#c94e72',
      flag: '#e5b94c',
      seed: 115,
    });
  } else if (bld === 'crystal') {
    // Cosmic Wizard Observatory Tower + Calamity Amethyst Crystals
    drawCourtyardPad(ctx, x, y + 22, 102, 58, 116, ['#5a4a7a', '#4a3c69', '#6c5a8f', '#3d3057']);
    ctx.strokeStyle = '#c87cf0';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 86, 32, -0.22, 0, Math.PI * 2);
    ctx.stroke();
    drawCastleTower(ctx, x, y - 10, 76, 108, '#5f328f', '#c87cf0');
    drawCalamityCluster(ctx, x + 56, y + 22, 0.72);
  } else if (bld === 'minimal') {
    drawCourtyardPad(ctx, x, y + 20, 90, 52, 117);
    drawBuilding(ctx, x, y, {
      w: 104,
      h: 68,
      roof: '#b83838',
      roofHi: '#de6a5d',
      wall: '#f2ead8',
      seed: 118,
    });
  } else if (bld === 'mail') {
    drawCourtyardPad(ctx, x, y + 20, 92, 52, 119);
    drawBuilding(ctx, x, y, {
      w: 106,
      h: 70,
      roof: '#b58328',
      roofHi: '#e3b84f',
      wall: '#f2e8cc',
      flag: '#b82c38',
      seed: 120,
    });
  } else if (bld === 'quacks') {
    // Alchemist Guild Hall + Giant Bubbling Emerald Cauldron!
    drawCourtyardPad(ctx, x, y + 14, 116, 74, 121);
    drawBuilding(ctx, x, y - 34, {
      w: 112,
      h: 72,
      roof: '#5c3c82',
      roofHi: '#8a62b5',
      wall: '#e6dbc2',
      stone: true,
      seed: 122,
    });
    // Giant iron cauldron in front courtyard
    ctx.fillStyle = '#332b38';
    ctx.beginPath();
    ctx.arc(x, y + 34, 34, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 4.2);
    ctx.fillStyle = '#4ad48a';
    ctx.beginPath();
    ctx.arc(x, y + 34, 24, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2.6);
    ctx.fillStyle = '#b4ff9e';
    ctx.beginPath();
    ctx.arc(x - 7, y + 29, 6, 0, Math.PI * 2);
    ctx.arc(x + 8, y + 38, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (bld === 'radar') {
    drawCourtyardPad(ctx, x, y + 18, 118, 68, 123, ['#463a66', '#3a3057', '#584a7a', '#2e2547']);
    drawCastleTower(ctx, x + 56, y - 16, 52, 86, '#267d8c', '#45d9e8');
    drawBuilding(ctx, x - 10, y, {
      w: 112,
      h: 74,
      roof: '#216e7a',
      roofHi: '#42b8c9',
      wall: '#484066',
      trim: '#45d9e8',
      glow: '#78f0a4',
      stone: true,
      seed: 124,
    });
  } else if (bld === 'bar') {
    drawCourtyardPad(ctx, x, y + 20, 102, 58, 125, ['#4a3559', '#3b294a', '#5c426e', '#2f203d']);
    drawBuilding(ctx, x, y, {
      w: 116,
      h: 76,
      roof: '#8c2658',
      roofHi: '#c94b82',
      wall: '#453054',
      trim: '#d668b3',
      glow: '#ffcf5c',
      awning: '#b83574',
      stone: true,
      seed: 126,
    });
  } else if (bld === 'vinyl') {
    drawCourtyardPad(ctx, x, y + 14, 102, 62, 127, ['#4a3559', '#3b294a', '#5c426e']);
    ctx.fillStyle = '#241c30';
    ctx.beginPath();
    ctx.arc(x, y, 68, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 5);
    ctx.strokeStyle = '#d65ca8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(x, y, 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#45d9e8';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(x, y, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e5b94c';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3.2);
  } else if (bld === 'poker') {
    drawCourtyardPad(ctx, x, y + 22, 106, 60, 128);
    drawBuilding(ctx, x, y, {
      w: 122,
      h: 78,
      roof: '#246e52',
      roofHi: '#4da37c',
      wall: '#ebe3cf',
      awning: '#d4a238',
      flag: '#b82c38',
      seed: 129,
    });
  } else if (bld === 'ceo') {
    drawCourtyardPad(ctx, x, y + 22, 104, 58, 130, ['#736e7d', '#625d6e', '#847e8f']);
    drawCastleTower(ctx, x - 48, y - 22, 54, 96, '#484a69', '#e5b94c');
    drawCastleTower(ctx, x + 48, y - 22, 54, 96, '#484a69', '#e5b94c');
    drawBuilding(ctx, x, y - 4, {
      w: 98,
      h: 82,
      roof: '#3a3d59',
      roofHi: '#62678f',
      wall: '#787285',
      glow: '#ffdb6e',
      stone: true,
      seed: 131,
    });
  } else if (bld === 'market') {
    drawCourtyardPad(ctx, x, y + 22, 114, 62, 132, ['#78707d', '#67606e', '#8a828f']);
    drawBuilding(ctx, x, y - 4, {
      w: 130,
      h: 82,
      roof: '#424766',
      roofHi: '#6c7399',
      wall: '#dfd5c0',
      awning: '#c99732',
      stone: true,
      flag: '#e5b94c',
      seed: 133,
    });
    // Painted candlestick guild sign on roof front
    for (const [dx, dy, ch, up] of [
      [-26, -24, 16, true],
      [-10, -32, 24, true],
      [6, -26, 14, false],
      [22, -36, 28, true],
    ]) {
      ctx.fillStyle = up ? '#c93c47' : '#3ba864';
      ctx.beginPath();
      ctx.roundRect(x + dx, y + dy, 10, ch, 2);
      ctx.fill();
      strokeInk(ctx, 2);
    }
  } else if (bld === 'lighthouse') {
    // Timber coastal pier + tall striped stone lighthouse
    ctx.fillStyle = '#9c6b42';
    ctx.beginPath();
    ctx.roundRect(x - 104, y - 14, 208, 52, 5);
    ctx.fill();
    strokeInk(ctx, 4);
    ctx.strokeStyle = INK_MID;
    ctx.lineWidth = 2;
    for (let px = x - 84; px <= x + 84; px += 18) {
      ctx.beginPath();
      ctx.moveTo(px, y - 14);
      ctx.lineTo(px, y + 38);
      ctx.stroke();
    }
    drawBuilding(ctx, x - 56, y - 34, {
      w: 76,
      h: 54,
      roof: '#48596e',
      roofHi: '#748ba6',
      wall: '#e3dcd0',
      seed: 134,
    });
    // Tapered lighthouse tower
    ctx.beginPath();
    ctx.moveTo(x - 24, y + 6);
    ctx.lineTo(x - 16, y - 112);
    ctx.lineTo(x + 16, y - 112);
    ctx.lineTo(x + 24, y + 6);
    ctx.closePath();
    ctx.fillStyle = '#f2ead8';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#bf3942';
    ctx.fillRect(x - 26, y - 92, 52, 18);
    ctx.fillRect(x - 26, y - 54, 52, 18);
    ctx.restore();
    strokeInk(ctx, 4.2);
    ctx.fillStyle = '#363b4d';
    ctx.beginPath();
    ctx.roundRect(x - 24, y - 122, 48, 12, 4);
    ctx.fill();
    strokeInk(ctx, 3.4);
    ctx.fillStyle = '#ffe073';
    ctx.beginPath();
    ctx.roundRect(x - 15, y - 140, 30, 18, 3);
    ctx.fill();
    strokeInk(ctx, 3.2);
  } else if (bld === 'spyhq') {
    drawCourtyardPad(ctx, x, y + 20, 112, 62, 136, ['#696275', '#585263', '#7c748a']);
    drawBuilding(ctx, x, y - 4, {
      w: 124,
      h: 80,
      roof: '#453459',
      roofHi: '#6e568c',
      wall: '#e8dec6',
      awning: '#b8323e',
      stone: true,
      seed: 137,
    });
    drawPennantFlag(ctx, x - 64, y - 16, '#c93847', 46, 1);
    drawPennantFlag(ctx, x + 64, y - 16, '#2b6cb0', 46, -1);
  } else if (bld === 'coc') {
    // Ancient Mossy Eldritch Stone Monolith Shrine
    drawCourtyardPad(ctx, x, y + 8, 96, 62, 135, ['#5c7370', '#4a5e5c', '#6e8783']);
    ctx.strokeStyle = '#4ad8c4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 62, 0, Math.PI * 2);
    ctx.stroke();
    for (const [dx, dy] of [
      [-48, -38],
      [48, -38],
      [-48, 28],
      [48, 28],
    ]) {
      ctx.fillStyle = '#4f6e6b';
      ctx.beginPath();
      ctx.roundRect(x + dx - 10, y + dy - 26, 20, 40, 3);
      ctx.fill();
      ctx.fillStyle = '#75ebd8';
      ctx.fillRect(x + dx - 4, y + dy - 18, 8, 20);
      ctx.beginPath();
      ctx.roundRect(x + dx - 10, y + dy - 26, 20, 40, 3);
      strokeInk(ctx, 3.4);
    }
    drawCalamityCluster(ctx, x, y - 6, 1.05);
  }
  ctx.restore();
}

// Painterly Stepped Overhanging Mossy Landmass (matching screenshot #3 cliffs & banks!)
function paintLandmassBase(ctx, pts, opts = {}) {
  const { crater = null, theme = 'grassland' } = opts;
  const [cx, cy] = polyCenter(pts);
  if (theme === 'space') {
    traceSmoothPoly(ctx, pts, cx, cy, 1.12, 0);
    ctx.fillStyle = 'rgba(156, 78, 214, 0.24)';
    ctx.fill();
    traceSmoothPoly(ctx, pts, cx, cy, 1.03, 24);
    ctx.fillStyle = '#1b1233';
    ctx.fill();
    strokeInk(ctx, 5);
    traceSmoothPoly(ctx, pts, cx, cy, 1.0, 0);
    ctx.fillStyle = '#2d2052';
    ctx.fill();
    ctx.strokeStyle = '#b978eb';
    ctx.lineWidth = 6;
    ctx.stroke();
    strokeInk(ctx, 4.2);
    return;
  }

  const turfColor =
    theme === 'cyberpunk'
      ? '#18152b'
      : theme === 'city'
        ? '#4d5666'
        : crater
          ? '#366e60'
          : '#4e7d44';
  const rimColor =
    theme === 'cyberpunk'
      ? '#2d264f'
      : theme === 'city'
        ? '#677285'
        : crater
          ? '#9cb8ad'
          : '#669650';
  const cliffDeep = theme === 'cyberpunk' || theme === 'city' ? '#232033' : '#4a3224';
  const cliffMid = theme === 'cyberpunk' || theme === 'city' ? '#38344f' : '#6e4d37';

  // Soft dark-teal water depth shadow hugging shoreline (just like screenshot #3!)
  traceSmoothPoly(ctx, pts, cx, cy, 1.045, 10);
  ctx.fillStyle = 'rgba(16, 58, 54, 0.42)';
  ctx.fill();

  // Translucent mint foam rim
  traceSmoothPoly(ctx, pts, cx, cy, 1.022, 2);
  ctx.fillStyle = 'rgba(176, 245, 222, 0.44)';
  ctx.fill();

  // Warm dark-inked 2-tier earthen cliff wall
  traceSmoothPoly(ctx, pts, cx, cy, 1.006, 22);
  ctx.fillStyle = cliffDeep;
  ctx.fill();
  strokeInk(ctx, 5.5);

  traceSmoothPoly(ctx, pts, cx, cy, 1.005, 11);
  ctx.fillStyle = cliffMid;
  ctx.fill();
  strokeInk(ctx, 4);

  // Overhanging sunlit mossy grass lip with soft warm earthy seam (no harsh cartoon ink!)
  traceSmoothPoly(ctx, pts, cx, cy, 1.004, 0);
  ctx.fillStyle = rimColor;
  ctx.fill();
  ctx.strokeStyle = 'rgba(42, 34, 24, 0.45)';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Main warm 32-bit Style-C pixel turf ground
  traceSmoothPoly(ctx, pts, cx, cy, 0.968, 0);
  const patKind =
    theme === 'cyberpunk' ? 'cyberpunk' : theme === 'city' ? 'city' : crater ? null : 'grass';
  const pat = patKind ? getStyleCPattern(ctx, patKind) : null;
  ctx.fillStyle = pat || turfColor;
  ctx.fill();

  if (crater) {
    ctx.fillStyle = '#cbd4cf';
    ctx.beginPath();
    ctx.ellipse(crater.x, crater.y, crater.rx + 32, crater.ry + 28, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 4.6);
    ctx.fillStyle = '#257d72';
    ctx.beginPath();
    ctx.ellipse(crater.x, crater.y, crater.rx + 6, crater.ry + 4, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3.8);
    ctx.fillStyle = '#40b89c';
    ctx.beginPath();
    ctx.ellipse(crater.x, crater.y, crater.rx - 14, crater.ry - 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Painterly Warm Storybook Ground Washes (soft sunlit olive / terracotta / mossy slate blends!)
function paintSoftBiome(ctx, b, bounds) {
  if (!inBounds(bounds, b.x, b.y, Math.max(b.rx || 300, b.ry || 240) + 120)) return;
  const seed = hashString(b.id || b.label);
  const paletteByTheme = {
    grassland: { outer: 'rgba(116, 154, 72, 0.22)', inner: 'rgba(148, 182, 92, 0.18)' },
    desert: { outer: 'rgba(176, 118, 66, 0.86)', inner: 'rgba(204, 142, 82, 0.72)' },
    city: { outer: 'rgba(77, 86, 102, 0.86)', inner: 'rgba(99, 109, 128, 0.72)' },
    cyberpunk: { outer: 'rgba(24, 21, 43, 0.9)', inner: 'rgba(37, 32, 64, 0.82)' },
    space: { outer: 'rgba(22, 17, 48, 0.94)', inner: 'rgba(35, 28, 74, 0.9)' },
    ocean: { outer: 'rgba(54, 110, 96, 0.84)', inner: 'rgba(71, 135, 117, 0.8)' },
  };
  const biomePat =
    b.theme === 'desert'
      ? getStyleCPattern(ctx, 'desert')
      : b.theme === 'city'
        ? getStyleCPattern(ctx, 'city')
        : b.theme === 'cyberpunk'
          ? getStyleCPattern(ctx, 'cyberpunk')
          : null;
  const pal = paletteByTheme[b.theme] || {
    outer: 'rgba(78, 125, 68, 0.78)',
    inner: 'rgba(102, 150, 80, 0.72)',
  };
  const isSketch = false;
  const isAlchemyForest = b.id === 'quacks';

  ctx.save();
  traceMiniIsland(ctx, b.x, b.y, b.rx * 0.98, b.ry * 0.98, seed, 14, 0.22);
  ctx.fillStyle = isSketch ? '#dfd5bc' : isAlchemyForest ? 'rgba(36, 74, 52, 0.88)' : pal.outer;
  ctx.fill();
  if (isSketch) {
    strokeInk(ctx, 2.2, '#7c96a8');
  }
  traceMiniIsland(
    ctx,
    b.x - b.rx * 0.04,
    b.y - b.ry * 0.04,
    b.rx * 0.68,
    b.ry * 0.65,
    seed + 7,
    12,
    0.2,
  );
  ctx.fillStyle = isSketch ? '#ede4ce' : isAlchemyForest ? 'rgba(48, 96, 68, 0.68)' : pal.inner;
  ctx.fill();
  if (biomePat && !isSketch) {
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.56;
    ctx.fillStyle = biomePat;
    ctx.fillRect(
      b.x - (b.rx || 300) - 60,
      b.y - (b.ry || 240) - 60,
      (b.rx || 300) * 2 + 120,
      (b.ry || 240) * 2 + 120,
    );
    ctx.restore();
  }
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

let cachedPixelPatterns = null;

function getStyleCPixelPatterns(ctx) {
  if (cachedPixelPatterns || typeof document === 'undefined') return cachedPixelPatterns;
  const makeTile = (size, seed, paintCell) => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const tctx = c.getContext('2d');
    if (!tctx) return null;
    const rand = mulberry32(seed);
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        paintCell(tctx, x, y, rand());
      }
    }
    return ctx.createPattern(c, 'repeat');
  };
  cachedPixelPatterns = {
    grass: makeTile(64, 4101, (g, x, y, r) => {
      if (r < 0.14) {
        g.fillStyle = 'rgba(116, 166, 86, 0.18)';
        g.fillRect(x, y, 4, 4);
      } else if (r > 0.88) {
        g.fillStyle = 'rgba(28, 56, 36, 0.16)';
        g.fillRect(x, y, 4, 4);
      }
    }),
    ocean: makeTile(64, 4102, (g, x, y, r) => {
      if (r < 0.09) {
        g.fillStyle = 'rgba(164, 232, 230, 0.12)';
        g.fillRect(x, y, 8, 3);
      } else if (r > 0.92) {
        g.fillStyle = 'rgba(10, 32, 42, 0.18)';
        g.fillRect(x, y, 6, 3);
      }
    }),
  };
  return cachedPixelPatterns;
}

function renderStaticWorldLayer(ctx, spec, stitchImages, bounds = null, landmarkImages = null) {
  const W = spec.world.width;
  const H = spec.world.height;
  const rand = mulberry32(3022026);
  const pixelPatterns = getStyleCPixelPatterns(ctx);

  // Style C Cozy 32-bit deep teal-slate ocean (Stardew × Eastward)
  const og = ctx.createLinearGradient(0, 0, W, H);
  og.addColorStop(0, '#236a7a');
  og.addColorStop(0.55, '#1b5363');
  og.addColorStop(1, OCEAN_DEEP);
  ctx.fillStyle = og;
  ctx.fillRect(0, 0, W, H);
  if (pixelPatterns?.ocean) {
    ctx.fillStyle = pixelPatterns.ocean;
    ctx.fillRect(0, 0, W, H);
  }

  // Swirling translucent mint water caustics (exact signature from screenshot #3!)
  for (let i = 0; i < 360; i++) {
    const wx = rand() * W;
    const wy = rand() * H;
    const rx = 50 + rand() * 110;
    const ry = 22 + rand() * 48;
    const rot = (rand() - 0.5) * 1.4;
    if (Math.hypot(wx - 1470, wy - 1230) < 1180) continue;
    if (!inBounds(bounds, wx, wy, rx + 40)) continue;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(rot);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(196, 255, 232, 0.26)' : 'rgba(138, 235, 206, 0.2)';
    ctx.lineWidth = 7 + (i % 3) * 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.55, 0.2, 2.2);
    ctx.stroke();
    ctx.restore();
  }

  // NW Outer Space Nebula Rift (Painterly Storybook Calamity Cosmos!)
  if (inBounds(bounds, 1470, 1230, 1550)) {
    traceMiniIsland(ctx, 1470, 1230, 1420, 1160, 801, 14, 0.22);
    ctx.fillStyle = '#2d1b4d';
    ctx.fill();
    strokeInk(ctx, 6, '#9c5ad4');
    traceMiniIsland(ctx, 1470, 1230, 1080, 880, 802, 12, 0.2);
    ctx.fillStyle = '#1b1133';
    ctx.fill();
    ctx.strokeStyle = '#d468c8';
    ctx.lineWidth = 4.5;
    ctx.stroke();
  }

  for (let i = 0; i < 150; i++) {
    const sx = rand() * 2775;
    const sy = rand() * 2400;
    const sz = 4 + rand() * 4.5;
    if (Math.hypot(sx - 1470, sy - 1230) > 1300) continue;
    if (!inBounds(bounds, sx, sy, 30)) continue;
    ctx.fillStyle = i % 5 === 0 ? '#e380d8' : i % 3 === 0 ? '#85e8f2' : '#f7eab2';
    ctx.beginPath();
    ctx.arc(sx, sy, sz * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  if (inBounds(bounds, 930, 930, 220)) {
    ctx.save();
    ctx.translate(930, 930);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.ellipse(0, 8, 134, 34, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#e5be5c';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.ellipse(0, 8, 134, 34, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7e48a6';
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ba6ec4';
    ctx.beginPath();
    ctx.arc(-18, -18, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    strokeInk(ctx, 5.5);
    ctx.strokeStyle = '#e5be5c';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.ellipse(0, 8, 134, 34, -0.3, 0.1, Math.PI - 0.1);
    ctx.stroke();
    ctx.restore();
  }

  // Deep Turquoise Dive Trenches
  for (const [tx, ty, rx, ry] of [
    [7020, 3480, 315, 180],
    [8430, 4440, 360, 195],
    [6780, 5790, 290, 165],
    [5190, 6180, 345, 155],
  ]) {
    if (!inBounds(bounds, tx, ty, rx + 40)) continue;
    ctx.fillStyle = 'rgba(18, 66, 66, 0.62)';
    ctx.beginPath();
    ctx.ellipse(tx, ty, rx, ry, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 232, 206, 0.42)';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 14]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Decorative Reef Islets (cleared away from Southwest TRPG/CoC Archipelago)
  for (const [ix, iy, rx, ry, sd] of [
    [7410, 5280, 86, 46, 11],
    [3840, 5670, 76, 42, 12],
    [7380, 1770, 82, 48, 13],
    [8910, 1560, 88, 50, 14],
    [7290, 6240, 92, 52, 15],
    [720, 4290, 74, 44, 16],
  ]) {
    if (!inBounds(bounds, ix, iy, rx + 50)) continue;
    traceMiniIsland(ctx, ix, iy, rx + 22, ry + 16, sd);
    ctx.fillStyle = 'rgba(176, 232, 230, 0.36)';
    ctx.fill();
    traceMiniIsland(ctx, ix, iy + 13, rx, ry, sd);
    ctx.fillStyle = '#5c4232';
    ctx.fill();
    strokeInk(ctx, 3.6);
    traceMiniIsland(ctx, ix, iy, rx, ry, sd);
    ctx.fillStyle = '#669650';
    ctx.fill();
    strokeInk(ctx, 3.6);
    traceMiniIsland(ctx, ix, iy - 2, rx * 0.7, ry * 0.7, sd);
    ctx.fillStyle = '#4e7d44';
    ctx.fill();
  }

  paintLandmassBase(ctx, spec.mainland, { theme: 'grassland' });
  for (const isl of spec.islands || []) {
    paintLandmassBase(ctx, isl.pts, { crater: isl.crater || null, theme: isl.theme || 'ocean' });
  }

  const [mcx, mcy] = polyCenter(spec.mainland);
  ctx.save();
  traceSmoothPoly(ctx, spec.mainland, mcx, mcy, 0.968, 0);
  ctx.clip();

  for (const b of spec.biomes || []) {
    if (b.theme === 'ocean' || b.id === 'music' || b.id === 'space') continue;
    paintSoftBiome(ctx, b, bounds);
  }

  // Subtle 32-bit pixel dither texture over mainland terrain (Style C Stardew × Eastward grain)
  if (pixelPatterns?.grass) {
    ctx.fillStyle = pixelPatterns.grass;
    if (bounds) {
      ctx.fillRect(bounds.minX, bounds.minY, bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
    } else {
      ctx.fillRect(0, 0, W, H);
    }
  }

  // Cozy sunlit olive / deep forest dappled ground washes (Style C)
  for (let i = 0; i < 160; i++) {
    const px = 780 + rand() * 6500;
    const py = 650 + rand() * 4550;
    const pr = 90 + rand() * 140;
    const sunny = rand() < 0.55;
    if (px > 4400 && py > 3480) continue;
    if (px > 6050 && py > 2150 && py < 3400) continue;
    if (px < 2800 && py > 2250 && py < 4050) continue;
    if (px > 2500 && px < 5200 && py < 1780) continue;
    if (!inBounds(bounds, px, py, pr + 20)) continue;
    const g = ctx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
    g.addColorStop(0, sunny ? 'rgba(132, 174, 86, 0.24)' : 'rgba(22, 48, 34, 0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft 3-blade pixel grass tufts across meadows (avoiding plaza & roads)
  for (let i = 0; i < 320; i++) {
    const gx = 820 + rand() * 6450;
    const gy = 720 + rand() * 4400;
    const sc = 0.78 + rand() * 0.42;
    if (gx > 4450 && gy > 3500) continue;
    if (gx > 6100 && gy > 2150 && gy < 3380) continue;
    if (gx < 2750 && gy > 2280 && gy < 4020) continue;
    if (gx > 2500 && gx < 5200 && gy < 1750) continue;
    if (
      spec.plaza &&
      Math.abs(gx - spec.plaza.x) < (spec.plaza.rx || 280) + 60 &&
      Math.abs(gy - spec.plaza.y) < (spec.plaza.ry || 210) + 60
    ) {
      continue;
    }
    if (isNearAnyRoad(gx, gy, spec.roads, 52)) continue;
    if (!inBounds(bounds, gx, gy, 30)) continue;
    drawGrassTuft(ctx, gx, gy, sc, i % 2 === 0 ? '#669650' : '#4a7a42');
  }

  // Drawing Valley blends cleanly with warm pixel meadow grass (matching Style C reference)
  if (false && inBounds(bounds, 1980, 3180, 1200)) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(1980, 3180, 1080, 810, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(84, 136, 173, 0.34)';
    ctx.lineWidth = 2.2;
    for (let x = 840; x <= 3120; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 2310);
      ctx.lineTo(x, 4050);
      ctx.stroke();
    }
    for (let y = 2310; y <= 4050; y += 64) {
      ctx.beginPath();
      ctx.moveTo(840, y);
      ctx.lineTo(3120, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(196, 68, 86, 0.55)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(1380, 2310);
    ctx.lineTo(1380, 4050);
    ctx.stroke();
    ctx.restore();
  }

  // Desert hand-inked terracotta dune ridges
  ctx.strokeStyle = '#7d4423';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    const dx = 2475 + rand() * 3525;
    const dy = 540 + rand() * 1170;
    const rad = 52 + rand() * 70;
    if (!inBounds(bounds, dx, dy, rad + 20)) continue;
    ctx.beginPath();
    ctx.arc(dx, dy, rad, 0.35, 1.75);
    ctx.stroke();
  }

  // Grand Guild City Flagstone Plaza Grid
  if (inBounds(bounds, 5370, 4350, 1100)) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(5370, 4350, 1000, 700, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(35, 27, 24, 0.24)';
    ctx.lineWidth = 2.4;
    for (let x = 4350; x <= 6390; x += 72) {
      ctx.beginPath();
      ctx.moveTo(x, 3600);
      ctx.lineTo(x, 5100);
      ctx.stroke();
    }
    for (let y = 3600; y <= 5100; y += 72) {
      ctx.beginPath();
      ctx.moveTo(4350, y);
      ctx.lineTo(6390, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Second Wind Emerald Athletics Oval Track (NE Highland 6870, 1320)
  if (inBounds(bounds, 6870, 1320, 420)) {
    ctx.save();
    ctx.translate(6870, 1320);
    ctx.strokeStyle = '#a85742';
    ctx.lineWidth = 54;
    ctx.beginPath();
    ctx.roundRect(-245, -142, 490, 284, 142);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(248, 244, 230, 0.58)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-245, -142, 490, 284, 142);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-227, -124, 454, 248, 124);
    ctx.stroke();
    ctx.fillStyle = '#5c9450';
    ctx.beginPath();
    ctx.roundRect(-212, -110, 424, 220, 110);
    ctx.fill();
    ctx.restore();
  }

  // Cyberpunk Alchemical-Neon Circuit Grid (East Cliff 6870, 2820)
  if (inBounds(bounds, 6870, 2820, 860)) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(6870, 2820, 760, 520, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(56, 212, 232, 0.24)';
    ctx.lineWidth = 2.4;
    for (let x = 6090; x <= 7650; x += 68) {
      ctx.beginPath();
      ctx.moveTo(x, 2280);
      ctx.lineTo(x, 3360);
      ctx.stroke();
    }
    for (let y = 2280; y <= 3360; y += 68) {
      ctx.beginPath();
      ctx.moveTo(6090, y);
      ctx.lineTo(7650, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (stitchImages && stitchImages.size) {
    for (const b of spec.biomes || []) {
      const img = stitchImages.get(b.id);
      if (img && !['trpg', 'coc', 'music', 'space'].includes(b.id)) {
        drawFeatheredStitchTile(ctx, b, img);
      }
    }
  }

  // Winding 119 Cozy Deep-Teal River (Style C Stardew × Eastward water)
  if (inBounds(bounds, 4680, 2860, 1750)) {
    ctx.fillStyle = '#1f6473';
    ctx.beginPath();
    ctx.ellipse(5490, 1320, 96, 54, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3.6);
    ctx.fillStyle = '#348a94';
    ctx.beginPath();
    ctx.ellipse(5490, 1320, 64, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(5490, 1350);
    ctx.bezierCurveTo(5160, 2280, 4410, 2490, 3870, 4380);
    ctx.strokeStyle = '#5e4430';
    ctx.lineWidth = 100;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(30, 26, 22, 0.55)';
    ctx.lineWidth = 86;
    ctx.stroke();
    ctx.strokeStyle = '#1b505e';
    ctx.lineWidth = 76;
    ctx.stroke();
    ctx.strokeStyle = getPixelTerrainPattern(ctx, 'water') || '#2a7280';
    ctx.lineWidth = 60;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(184, 238, 236, 0.45)';
    ctx.lineWidth = 9;
    ctx.setLineDash([28, 32]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  for (const road of spec.roads || []) {
    if (road.island) continue;
    drawBlendedRoad(ctx, road, bounds);
  }

  // Open Central Starlight Spawn Plaza merging cleanly with the 4 cardinal orthogonal roads
  if (spec.plaza) {
    drawSpawnPlaza(ctx, spec.plaza, bounds, landmarkImages);
  }

  // Soft feathered 32-bit pixel tall grass patches (no harsh cartoon black ring!)
  for (const g of spec.tallGrass || []) {
    if (!inBounds(bounds, g.x, g.y, Math.max(g.rx, g.ry) + 40)) continue;
    ctx.fillStyle = 'rgba(46, 82, 42, 0.42)';
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, g.rx, g.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let k = 0; k < 20; k++) {
      const ang = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand());
      const gx = g.x + Math.cos(ang) * g.rx * 0.82 * rr;
      const gy = g.y + Math.sin(ang) * g.ry * 0.82 * rr;
      drawGrassTuft(ctx, gx, gy, 1.15, k % 2 === 0 ? '#79993c' : '#9eb84c');
    }
  }

  // Northern Hoenn Volcanic Mountain Chain
  for (const [mx, my, sc] of [
    [4830, 840, 1.45],
    [4980, 735, 1.2],
    [6120, 870, 1.35],
    [6270, 990, 1.15],
    [5490, 1230, 1.35],
    [3480, 810, 1.2],
    [3660, 750, 1.05],
  ]) {
    if (inBounds(bounds, mx, my, 150)) drawMountain(ctx, mx, my, sc);
  }

  // Spacious Mainland Flora + Quirky DrinkBox Props (generous clearings around all 22 grand landmarks!)
  const avoidSpots = [...(spec.portals || []), ...(spec.devices || []), ...(spec.secrets || [])];
  const flowerCols = ['#e66789', '#f2cc59', '#75d8e8', '#c682e3'];
  for (let i = 0; i < 360; i++) {
    const tx = 750 + rand() * 6600;
    const ty = 630 + rand() * 4650;
    const roll = rand();
    const sc = 0.82 + rand() * 0.34;
    const subRoll = rand();
    const treeSeed = 1000 + i * 31;
    let skip = false;
    for (const s of avoidSpots) {
      if (Math.hypot(tx - s.x, ty - s.y) < (s.radius || 100) + 255) {
        skip = true;
        break;
      }
    }
    if (skip) continue;
    if (
      spec.plaza &&
      Math.abs(tx - spec.plaza.x) < (spec.plaza.rx || 280) + 120 &&
      Math.abs(ty - spec.plaza.y) < (spec.plaza.ry || 210) + 120
    ) {
      continue;
    }
    if (isNearAnyRoad(tx, ty, spec.roads, 82)) continue;
    if ((spec.tallGrass || []).some((g) => Math.hypot(tx - g.x, ty - g.y) < 165)) continue;
    if (tx > 4500 && ty > 3525) continue;
    if (tx > 6150 && ty > 2175 && ty < 3375) continue;
    if (tx < 2775 && ty > 2280 && ty < 4020) continue;
    if (!inBounds(bounds, tx, ty, 190)) continue;

    if (tx > 2550 && tx < 5100 && ty < 1800) {
      if (roll < 0.32) drawTree(ctx, tx, ty, 'cactus', sc, treeSeed);
      else if (roll < 0.5) drawCartoonRock(ctx, tx, ty, sc * 0.9, 'desert');
    } else if (tx < 2700 && ty > 4050) {
      if (roll < 0.55) drawTree(ctx, tx, ty, 'pine', sc, treeSeed);
      else if (roll < 0.74) drawCartoonMushroom(ctx, tx, ty, '#9e4cb8', sc);
      else drawCalamityCluster(ctx, tx, ty, sc * 0.85);
    } else {
      if (roll < 0.5) drawTree(ctx, tx, ty, subRoll < 0.25 ? 'pine' : 'oak', sc, treeSeed);
      else if (roll < 0.66) drawCartoonRock(ctx, tx, ty, sc * 0.88, 'stone');
      else if (roll < 0.8)
        drawCartoonMushroom(ctx, tx, ty, subRoll < 0.5 ? '#c94158' : '#d48238', sc);
      else drawCartoonFlower(ctx, tx, ty, flowerCols[i % flowerCols.length], sc);
    }
  }

  // Quirky crooked wooden RPG signposts near road junctions
  for (const [sx, sy, fl] of [
    [4180, 3040, 1],
    [4780, 2600, -1],
    [3420, 2550, 1],
    [4520, 3880, -1],
    [5940, 2860, 1],
  ]) {
    if (inBounds(bounds, sx, sy, 60)) drawCartoonSignpost(ctx, sx, sy, fl);
  }

  // Storybook Stone Windmill Tower (4710, 2736)
  if (inBounds(bounds, 4710, 2700, 140)) {
    ctx.fillStyle = SHADOW_AO;
    ctx.beginPath();
    ctx.ellipse(4716, 2742, 34, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8dbc0';
    ctx.beginPath();
    ctx.moveTo(4684, 2738);
    ctx.lineTo(4694, 2658);
    ctx.lineTo(4726, 2658);
    ctx.lineTo(4736, 2738);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 4);
    ctx.fillStyle = '#a83c38';
    ctx.beginPath();
    ctx.arc(4710, 2658, 20, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 3.8);
  }

  // Secret Treehouse Base on 119 riverbank (5370, 1830)
  if (inBounds(bounds, 5370, 1830, 160)) {
    ctx.save();
    ctx.translate(5370, 1830);
    drawTree(ctx, 0, 8, 'oak', 1.15, 5370);
    ctx.fillStyle = '#ffcf5c';
    ctx.beginPath();
    ctx.roundRect(-12, -20, 24, 26, [12, 12, 0, 0]);
    ctx.fill();
    strokeInk(ctx, 3);
    ctx.fillStyle = '#b82c38';
    ctx.beginPath();
    ctx.roundRect(-16, 10, 32, 9, 3);
    ctx.fill();
    strokeInk(ctx, 2.8);
    ctx.restore();
  }

  ctx.restore();

  // Island Interiors (9600x6600)
  for (const isl of spec.islands || []) {
    const [icx, icy] = polyCenter(isl.pts);
    ctx.save();
    traceSmoothPoly(ctx, isl.pts, icx, icy, 0.96, 0);
    ctx.clip();
    if (isl.theme === 'cyberpunk') {
      ctx.strokeStyle = 'rgba(214, 92, 168, 0.28)';
      ctx.lineWidth = 2.6;
      for (let x = 7590; x <= 9240; x += 68) {
        ctx.beginPath();
        ctx.moveTo(x, 1830);
        ctx.lineTo(x, 4080);
        ctx.stroke();
      }
      for (let y = 1830; y <= 4080; y += 68) {
        ctx.beginPath();
        ctx.moveTo(7590, y);
        ctx.lineTo(9240, y);
        ctx.stroke();
      }
      for (const road of spec.roads || []) {
        if (road.island === isl.id) drawBlendedRoad(ctx, road, bounds);
      }
      if (stitchImages?.has('music')) {
        drawFeatheredStitchTile(
          ctx,
          spec.biomes.find((b) => b.id === 'music'),
          stitchImages.get('music'),
        );
      }
    } else if (isl.theme === 'city') {
      ctx.strokeStyle = 'rgba(35, 27, 24, 0.16)';
      ctx.lineWidth = 2.2;
      for (let x = 5250; x <= 7440; x += 72) {
        ctx.beginPath();
        ctx.moveTo(x, 3900);
        ctx.lineTo(x, 6030);
        ctx.stroke();
      }
      for (let y = 3900; y <= 6030; y += 72) {
        ctx.beginPath();
        ctx.moveTo(5250, y);
        ctx.lineTo(7440, y);
        ctx.stroke();
      }
      for (const road of spec.roads || []) {
        if (road.island === isl.id) drawBlendedRoad(ctx, road, bounds);
      }
    } else if (isl.theme === 'space') {
      for (let i = 0; i < 80; i++) {
        const sx = 1230 + rand() * 1050;
        const sy = 930 + rand() * 870;
        const sr = 2.5 + rand() * 2.2;
        if (!inBounds(bounds, sx, sy, 20)) continue;
        ctx.fillStyle = i % 3 === 0 ? '#d882e8' : '#85e8f2';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const road of spec.roads || []) {
        if (road.island === isl.id) drawBlendedRoad(ctx, road, bounds);
      }
      if (stitchImages?.has('space')) {
        drawFeatheredStitchTile(
          ctx,
          spec.biomes.find((b) => b.id === 'space'),
          stitchImages.get('space'),
        );
      }
    } else {
      for (const road of spec.roads || []) {
        if (road.island === isl.id) drawBlendedRoad(ctx, road, bounds);
      }
      if (isl.id === 'isl-trpg' && stitchImages?.has('trpg')) {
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
    }
    ctx.restore();
  }

  for (const bridge of spec.bridges || []) drawBridge(ctx, bridge, bounds);

  for (const p of spec.portals || []) {
    if (!stitchImages?.has(p.biome)) drawPortalLandmark(ctx, p, bounds, landmarkImages);
  }

  // Tall Slender Dark-Iron Street Lantern Posts (~82px tall = ~1.4x char height, matching screenshot #3!)
  for (const [lx, ly] of LAMP_POSTS) {
    if (!inBounds(bounds, lx, ly, 120)) continue;
    ctx.fillStyle = SHADOW_AO;
    ctx.beginPath();
    ctx.ellipse(lx + 3, ly + 4, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b353c';
    ctx.beginPath();
    ctx.roundRect(lx - 4, ly - 72, 8, 76, 3);
    ctx.fill();
    strokeInk(ctx, 2.8);
    ctx.fillStyle = '#29242b';
    ctx.beginPath();
    ctx.roundRect(lx - 11, ly - 80, 22, 10, 4);
    ctx.fill();
    strokeInk(ctx, 2.8);
  }

  // Abandoned Ship (3900, 5910 — cleared east of Southwest TRPG Archipelago)
  if (inBounds(bounds, 3900, 5910, 140)) {
    ctx.save();
    ctx.translate(3900, 5910);
    ctx.rotate(-0.18);
    ctx.strokeStyle = 'rgba(196, 255, 232, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 8, 72, 32, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#784c35';
    ctx.beginPath();
    ctx.moveTo(-64, -12);
    ctx.lineTo(48, -18);
    ctx.lineTo(68, 2);
    ctx.lineTo(42, 22);
    ctx.lineTo(-54, 16);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 4.4);
    ctx.fillStyle = '#e8dbc0';
    ctx.beginPath();
    ctx.roundRect(-24, -14, 38, 19, 3);
    ctx.fill();
    strokeInk(ctx, 3);
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(34, -40);
    strokeInk(ctx, 5);
    ctx.restore();
  }

  // Sealed Braille Chamber (4560, 6060)
  if (inBounds(bounds, 4560, 6060, 140)) {
    traceMiniIsland(ctx, 4560, 6060, 84, 52, 95);
    ctx.fillStyle = 'rgba(176, 245, 222, 0.44)';
    ctx.fill();
    traceMiniIsland(ctx, 4560, 6060, 64, 40, 95);
    ctx.fillStyle = '#7b7885';
    ctx.fill();
    strokeInk(ctx, 4.4);
    ctx.save();
    ctx.translate(4560, 6060);
    ctx.fillStyle = '#585466';
    ctx.beginPath();
    ctx.arc(0, -8, 36, Math.PI, 0);
    ctx.lineTo(36, 24);
    ctx.lineTo(-36, 24);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 4.2);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 5, 18, Math.PI, 0);
    ctx.lineTo(18, 24);
    ctx.lineTo(-18, 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6be8f0';
    for (const [bx, by] of [
      [-12, -20],
      [0, -20],
      [12, -20],
      [-12, -10],
      [0, -10],
      [12, -10],
    ]) {
      ctx.beginPath();
      ctx.arc(bx, by, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Cracked Sky Pillar (8760, 5880)
  if (inBounds(bounds, 8760, 5880, 150)) {
    traceMiniIsland(ctx, 8760, 5880, 80, 50, 91);
    ctx.fillStyle = 'rgba(176, 245, 222, 0.44)';
    ctx.fill();
    traceMiniIsland(ctx, 8760, 5880, 60, 38, 91);
    ctx.fillStyle = '#8b8e99';
    ctx.fill();
    strokeInk(ctx, 4.4);
    drawCastleTower(ctx, 8760, 5856, 54, 88, '#38856b', '#4ad48a');
  }

  // Shoal Shell Cove (8130, 1110)
  if (inBounds(bounds, 8130, 1110, 140)) {
    traceMiniIsland(ctx, 8130, 1110, 76, 48, 92);
    ctx.fillStyle = 'rgba(176, 245, 222, 0.44)';
    ctx.fill();
    traceMiniIsland(ctx, 8130, 1110, 56, 36, 92);
    ctx.fillStyle = '#ebdcba';
    ctx.fill();
    strokeInk(ctx, 4.2);
    for (const [c, sx, sy] of [
      ['#e06c8e', 8114, 1104],
      ['#56c9c4', 8144, 1100],
      ['#b57cd9', 8134, 1122],
    ]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(sx, sy, 8, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, 2.8);
    }
    ctx.fillStyle = '#9c6638';
    ctx.beginPath();
    ctx.roundRect(8120, 1106, 18, 13, 3);
    ctx.fill();
    strokeInk(ctx, 2.8);
  }

  // 4 Corner Expansion Islands wrapped in painterly storybook clouds
  const expSeeds = [71, 72, 73, 74];
  (spec.expansions || []).forEach((z, idx) => {
    if (!inBounds(bounds, z.x, z.y, 180)) return;
    traceMiniIsland(ctx, z.x, z.y, 126, 84, expSeeds[idx % 4]);
    ctx.fillStyle = z.theme === 'space' ? 'rgba(168, 92, 214, 0.28)' : 'rgba(176, 245, 222, 0.4)';
    ctx.fill();
    traceMiniIsland(ctx, z.x, z.y, 96, 66, expSeeds[idx % 4]);
    ctx.fillStyle = z.theme === 'space' ? '#2c1f52' : '#4f5d66';
    ctx.fill();
    strokeInk(ctx, 4.6);
    ctx.fillStyle = '#f2ece0';
    for (const [dx, dy, rr] of [
      [-30, -8, 28],
      [28, -10, 26],
      [0, -22, 30],
      [-16, 14, 24],
      [18, 12, 24],
    ]) {
      ctx.beginPath();
      ctx.arc(z.x + dx, z.y + dy, rr, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, 3.2);
    }
  });
}

export function createContinentRenderer(spec, options = {}) {
  const chunkSize = spec?.world?.chunkSize || DEFAULT_CHUNK_SIZE;
  const maxChunks = options.maxChunks || DEFAULT_MAX_CHUNKS;
  const cache = createChunkCache(maxChunks);
  const stitchImages = new Map();
  const landmarkImages = new Map();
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
      const ox = cx * chunkSize;
      const oy = cy * chunkSize;
      cctx.save();
      cctx.translate(-ox, -oy);
      renderStaticWorldLayer(
        cctx,
        spec,
        stitchImages,
        {
          minX: ox,
          minY: oy,
          maxX: ox + chunkSize,
          maxY: oy + chunkSize,
        },
        landmarkImages,
      );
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
      renderStaticWorldLayer(mctx, spec, stitchImages, null, landmarkImages);
      mctx.restore();
    }
    return minimapCanvas;
  }

  function invalidateStaticCaches() {
    cache.clear();
    if (minimapCanvas) {
      minimapCanvas.width = 0;
      minimapCanvas.height = 0;
      minimapCanvas = null;
    }
  }

  function setStitchTile(biomeId, image) {
    if (!biomeId) return;
    if (image) stitchImages.set(biomeId, image);
    else stitchImages.delete(biomeId);
    invalidateStaticCaches();
  }

  function setLandmarkSprite(landmarkId, image) {
    if (!landmarkId) return;
    if (image) landmarkImages.set(landmarkId, image);
    else landmarkImages.delete(landmarkId);
    invalidateStaticCaches();
  }

  // Auto-load any high-res transparent Style-C landmark WebP sprites declared in spec.spriteLandmarks
  if (typeof Image !== 'undefined' && Array.isArray(spec?.spriteLandmarks)) {
    for (const id of spec.spriteLandmarks) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!destroyed) setLandmarkSprite(id, img);
      };
      img.src = `/assets/world/landmarks/${id}.webp`;
    }
  }

  function spawnFireworks(x, y) {
    const cols = ['#f5cb5c', '#e05263', '#56d9c4', '#7ed46c', '#d66ee3', '#e88b48'];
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
          sz: 6,
          grav: 55,
        });
      }
    }
  }

  function spawnBeatWave(x, y) {
    shockwaves.push({ x, y, r: 16, maxR: 230, col: '#d65ca8', life: 0.9, maxLife: 0.9 });
    shockwaves.push({ x, y, r: 8, maxR: 170, col: '#4ad8c4', life: 0.75, maxLife: 0.75 });
    const notes = ['♪', '♫', '♬'];
    for (let i = 0; i < 8; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 60,
        y: y - 12,
        vx: (Math.random() - 0.5) * 56,
        vy: -60 - Math.random() * 52,
        life: 1.2,
        maxLife: 1.2,
        col: i % 2 ? '#e878b5' : '#f5cb5c',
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
        col: '#9eb84c',
        sz: 5,
        grav: 96,
      });
    }
  }

  function spawnWarpBurst(x, y, col = '#c87cf0') {
    shockwaves.push({ x, y, r: 10, maxR: 120, col, life: 0.55, maxLife: 0.55 });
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
    ctx.fillStyle = OCEAN_DEEP;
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

    // Animated emerald waterfall into 119 River (5490, 1260)
    ctx.fillStyle = '#5ee0be';
    ctx.beginPath();
    ctx.roundRect(5474, 1252, 32, 70, 5);
    ctx.fill();
    strokeInk(ctx, 3.6);
    ctx.fillStyle = 'rgba(235, 255, 246, 0.85)';
    for (let w = 0; w < 4; w++) {
      ctx.fillRect(5480 + (w % 2) * 11, 1256 + ((animT * 48 + w * 14) % 60), 7, 10);
    }

    // Windmill blades (4710, 2658)
    ctx.save();
    ctx.translate(4710, 2658);
    ctx.rotate(animT * 1.0);
    for (let b = 0; b < 4; b++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#f2e8d0';
      ctx.beginPath();
      ctx.roundRect(2, 10, 14, 34, 3);
      ctx.fill();
      strokeInk(ctx, 2.8);
      ctx.fillStyle = '#6e472c';
      ctx.fillRect(-3, 0, 6, 48);
      strokeInk(ctx, 2.2);
    }
    ctx.fillStyle = '#e5b94c';
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2.8);
    ctx.restore();

    // Cruising Storybook Sailboats
    for (const bt of [
      { cx: 2370, cy: 5790, rx: 160, ry: 54, sp: 0.28, ph: 0 },
      { cx: 7290, cy: 3570, rx: 140, ry: 74, sp: -0.22, ph: 1.8 },
    ]) {
      const bx = bt.cx + Math.cos(animT * bt.sp + bt.ph) * bt.rx;
      const by = bt.cy + Math.sin(animT * bt.sp + bt.ph) * bt.ry;
      ctx.save();
      ctx.translate(bx, by);
      ctx.strokeStyle = 'rgba(202, 255, 234, 0.65)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 10, 28, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#8a5534';
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(22, 0);
      ctx.lineTo(14, 12);
      ctx.lineTo(-14, 12);
      ctx.closePath();
      ctx.fill();
      strokeInk(ctx, 3.4);
      ctx.fillStyle = '#f5ecd8';
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(20, -2);
      ctx.lineTo(0, -2);
      ctx.closePath();
      ctx.fill();
      strokeInk(ctx, 3.2);
      ctx.restore();
    }

    // Warm Golden-Amber DrinkBox Street Lantern Halos (signature from screenshot #3!)
    if (lampsOn) {
      for (const [lx, ly] of LAMP_POSTS) {
        const lg = ctx.createRadialGradient(lx, ly - 74, 4, lx, ly - 74, 96);
        lg.addColorStop(0, 'rgba(255, 224, 118, 0.72)');
        lg.addColorStop(0.35, 'rgba(255, 196, 76, 0.28)');
        lg.addColorStop(1, 'rgba(255, 196, 76, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly - 74, 96, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe57f';
        ctx.beginPath();
        ctx.roundRect(lx - 7, ly - 88, 14, 16, 5);
        ctx.fill();
        strokeInk(ctx, 2.6);
      }
    }

    // Lighthouse sweeping beam (1380, 5810)
    ctx.save();
    ctx.translate(1380, 5810);
    ctx.rotate(animT * 0.85);
    const lhg = ctx.createLinearGradient(0, 0, 310, 0);
    lhg.addColorStop(0, 'rgba(255, 226, 120, 0.52)');
    lhg.addColorStop(1, 'rgba(255, 226, 120, 0)');
    ctx.fillStyle = lhg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 310, -0.22, 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Cyber Radar sweep (6870, 2820)
    ctx.save();
    ctx.translate(6870, 2820);
    ctx.rotate(animT * 1.6);
    const rdg = ctx.createLinearGradient(0, 0, 150, 0);
    rdg.addColorStop(0, 'rgba(69, 217, 232, 0.45)');
    rdg.addColorStop(1, 'rgba(69, 217, 232, 0)');
    ctx.fillStyle = rdg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 150, -0.35, 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Animated Central Starlight Spawn Plaza Fountain Ripples
    if (spec.plaza) {
      const px = spec.plaza.x;
      const py = spec.plaza.y;
      const r1 = 12 + ((animT * 16) % 24);
      ctx.save();
      ctx.strokeStyle = 'rgba(235, 252, 255, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = Math.max(0, 1 - (r1 - 12) / 24);
      ctx.beginPath();
      ctx.ellipse(px, py, r1 * 1.35, r1 * 0.85, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Shimmering Mirage Island (9090, 4890)
    const mirageAlpha = 0.48 + 0.46 * (0.5 + 0.5 * Math.sin(animT * 1.15));
    ctx.save();
    ctx.globalAlpha = mirageAlpha;
    traceMiniIsland(ctx, 9090, 4890, 74, 48, 93);
    ctx.fillStyle = 'rgba(176, 245, 222, 0.5)';
    ctx.fill();
    traceMiniIsland(ctx, 9090, 4890, 54, 34, 93);
    ctx.fillStyle = '#9ce8b8';
    ctx.fill();
    strokeInk(ctx, 4);
    drawTree(ctx, 9090, 4888, 'oak', 0.62, 9090);
    ctx.restore();

    // Interactive Devices (DrinkBox Save-Crystal Warp Pads & Hand-Inked Contraptions!)
    for (const d of spec.devices || []) {
      ctx.save();
      ctx.translate(d.x, d.y);
      if (d.type === 'boost') {
        ctx.rotate(d.dir || 0);
        ctx.fillStyle = '#383042';
        ctx.beginPath();
        ctx.roundRect(-38, -26, 76, 52, 10);
        ctx.fill();
        strokeInk(ctx, 4.2);
        ctx.strokeStyle = d.accent;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.roundRect(-30, -18, 60, 36, 7);
        ctx.stroke();
        for (let c = -1; c <= 1; c++) {
          const on = Math.floor(animT * 7 - c) % 3 === 0;
          ctx.strokeStyle = on ? '#fff5d6' : d.accent;
          ctx.lineWidth = 5.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(c * 17 - 6, -11);
          ctx.lineTo(c * 17 + 7, 0);
          ctx.lineTo(c * 17 - 6, 11);
          ctx.stroke();
        }
      } else if (d.type === 'warp') {
        // DrinkBox Glowing Amethyst Save/Warp Rune Pad!
        const spin = animT * 2.1;
        ctx.fillStyle = '#342747';
        ctx.beginPath();
        ctx.arc(0, 0, 42, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 4.2);
        ctx.fillStyle = d.accent;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(0, 0, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#f5e6ff';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 22, spin, spin + 4.3);
        ctx.stroke();
        ctx.fillStyle = '#d86eff';
        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.lineTo(11, 2);
        ctx.lineTo(0, 12);
        ctx.lineTo(-11, 2);
        ctx.closePath();
        ctx.fill();
        strokeInk(ctx, 3);
      } else if (d.type === 'firework') {
        ctx.fillStyle = '#585c6b';
        ctx.beginPath();
        ctx.ellipse(0, 10, 28, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 4);
        ctx.fillStyle = '#b8323e';
        ctx.beginPath();
        ctx.roundRect(-13, -26, 26, 36, 5);
        ctx.fill();
        strokeInk(ctx, 4);
        ctx.fillStyle = '#e5b94c';
        ctx.beginPath();
        ctx.roundRect(-15, -28, 30, 8, 3);
        ctx.fill();
        strokeInk(ctx, 3);
        ctx.fillStyle = '#ffe57f';
        ctx.beginPath();
        ctx.arc(0, -34, 6 + Math.sin(animT * 9) * 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'lever') {
        ctx.fillStyle = '#6c727d';
        ctx.beginPath();
        ctx.roundRect(-20, -6, 40, 20, 5);
        ctx.fill();
        strokeInk(ctx, 3.8);
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(lampsOn ? 18 : -18, -26);
        strokeInk(ctx, 7);
        ctx.strokeStyle = '#d9d2c5';
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.fillStyle = lampsOn ? '#f2c744' : '#c93842';
        ctx.beginPath();
        ctx.arc(lampsOn ? 18 : -18, -26, 10, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 3.4);
      } else if (d.type === 'beat') {
        const p = 0.5 + 0.5 * Math.sin(animT * 6);
        ctx.fillStyle = '#33244a';
        ctx.beginPath();
        ctx.arc(0, 0, 36, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 4.2);
        ctx.strokeStyle = '#d65ca8';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(0, 0, 27, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#4ad8c4';
        ctx.beginPath();
        ctx.arc(0, 0, 12 + p * 8, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 2.8);
      }
      ctx.restore();
    }

    // Active room pulsing magic circle around landmark courtyard
    const pulse = 0.5 + 0.5 * Math.sin(animT * 4);
    for (const p of spec.portals || []) {
      const count = (p.gameType && activeRoomsByType[p.gameType]) || 0;
      if (count > 0) {
        ctx.strokeStyle = '#f2c744';
        ctx.lineWidth = 5.5;
        ctx.globalAlpha = 0.45 + 0.45 * pulse;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 18, 120 + pulse * 14, 72 + pulse * 8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // Sparkling 4-point secret stars
    for (let i = 0; i < (spec.secrets || []).length; i++) {
      const s = spec.secrets[i];
      const sp = 0.45 + 0.55 * Math.sin(animT * 3.2 + i * 1.3);
      ctx.save();
      ctx.translate(s.x + 36, s.y - 42);
      ctx.fillStyle = discoveredSecrets.has(s.id) ? '#f5cb5c' : s.accent;
      ctx.globalAlpha = 0.65 + 0.35 * sp;
      const sz = 9 + sp * 5.5;
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * 0.32, -sz * 0.32);
      ctx.lineTo(sz, 0);
      ctx.lineTo(sz * 0.32, sz * 0.32);
      ctx.lineTo(0, sz);
      ctx.lineTo(-sz * 0.32, sz * 0.32);
      ctx.lineTo(-sz, 0);
      ctx.lineTo(-sz * 0.32, -sz * 0.32);
      ctx.closePath();
      ctx.fill();
      strokeInk(ctx, 2.4);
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
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r + prog * sw.maxR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (
      typeof location !== 'undefined' &&
      new URLSearchParams(location.search).get('debugCollision') === '1'
    ) {
      const obstacles = getContinentObstacles(spec);
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.92)';
      ctx.lineWidth = 3;
      for (const ob of obstacles) {
        if (ob.kind === 'circle') {
          ctx.beginPath();
          ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(ob.minX, ob.minY, ob.maxX - ob.minX, ob.maxY - ob.minY);
          ctx.strokeRect(ob.minX, ob.minY, ob.maxX - ob.minX, ob.maxY - ob.minY);
        }
      }
      ctx.restore();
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
        ctx.font = '900 28px system-ui, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = INK;
        ctx.strokeText(pt.glyph, pt.x, pt.y);
        ctx.fillText(pt.glyph, pt.x, pt.y);
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.sz || 5.5, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 2);
      }
      ctx.globalAlpha = 1;
    }

    if (!lampsOn) {
      ctx.fillStyle = 'rgba(20, 18, 36, 0.28)';
      ctx.fillRect(camera.camX, camera.camY, camera.visWorldW, camera.visWorldH);
    }

    // Warm Storybook Dark-Ink Nameplates (harmonized with Nobody Saves the World UI!)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const minX = camera.camX - 240;
    const maxX = camera.camX + camera.visWorldW + 240;
    const minY = camera.camY - 180;
    const maxY = camera.camY + camera.visWorldH + 180;
    const camCenterX = camera.camX + camera.visWorldW / 2;
    const camCenterY = camera.camY + camera.visWorldH / 2;

    for (const p of spec.portals || []) {
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
      const rooms = (p.gameType && activeRoomsByType[p.gameType]) || 0;
      const isFacility = p.kind === 'route' && p.gameType !== 'market';
      const accent = p.accent || '#f2c744';
      const tagPrefix = isFacility ? '🏛️ 設施' : rooms > 0 ? `🔥 ${rooms}桌進行中` : '🎮 遊戲';
      const lbl = `${p.icon || ''} ${p.label}`;
      ctx.font = '800 16px system-ui, sans-serif';
      const tw = ctx.measureText(lbl).width;
      ctx.font = '700 11px system-ui, sans-serif';
      const tagW = ctx.measureText(tagPrefix).width + 14;
      const pw = Math.max(tw + 26, tagW + 24);
      const ph = 30;
      const ny = p.y + Math.max(114, (p.radius || 96) * 1.18);

      // Gentle breathing entry glow on every playable game threshold
      const glowPulse = 0.35 + 0.25 * Math.sin(animT * 3.2 + p.x * 0.01);
      ctx.save();
      ctx.fillStyle = accent;
      ctx.globalAlpha = rooms > 0 ? 0.42 : glowPulse * 0.55;
      ctx.beginPath();
      ctx.ellipse(p.x, ny - 16, 46, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Drop shadow
      ctx.fillStyle = 'rgba(12, 14, 18, 0.72)';
      ctx.beginPath();
      ctx.roundRect(p.x - pw / 2 + 3, ny - ph / 2 + 4, pw, ph, 9);
      ctx.fill();

      // Main nameplate body
      ctx.fillStyle = isFacility ? '#222633' : rooms > 0 ? '#3b241d' : '#1e1b26';
      ctx.beginPath();
      ctx.roundRect(p.x - pw / 2, ny - ph / 2, pw, ph, 9);
      ctx.fill();
      ctx.strokeStyle = rooms > 0 ? '#f2c744' : accent;
      ctx.lineWidth = isFacility ? 2.2 : 3;
      ctx.stroke();

      // Top role pill ("🎮 遊戲" vs "🏛️ 設施" vs "🔥 X桌進行中")
      ctx.fillStyle = rooms > 0 ? '#f2c744' : isFacility ? '#64748b' : accent;
      ctx.beginPath();
      ctx.roundRect(p.x - tagW / 2, ny - ph / 2 - 12, tagW, 16, 8);
      ctx.fill();
      ctx.font = '800 11px system-ui, sans-serif';
      ctx.fillStyle = '#14131a';
      ctx.fillText(tagPrefix, p.x, ny - ph / 2 - 4);

      // Game / facility title
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillStyle = '#faf0d7';
      ctx.fillText(lbl, p.x, ny + 2);
    }

    for (const s of spec.secrets || []) {
      if (Math.hypot(s.x - camCenterX, s.y - camCenterY) > 760) continue;
      const txt = `✦ ${s.label}`;
      ctx.font = '800 15px system-ui, sans-serif';
      const tw = ctx.measureText(txt).width;
      const pw = tw + 20;
      const ph = 26;
      const ny = s.y + 62;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(s.x - pw / 2 + 3, ny - ph / 2 + 4, pw, ph, 8);
      ctx.fill();
      ctx.fillStyle = '#1f362e';
      ctx.beginPath();
      ctx.roundRect(s.x - pw / 2, ny - ph / 2, pw, ph, 8);
      ctx.fill();
      ctx.strokeStyle = discoveredSecrets.has(s.id) ? '#f2c744' : '#78d9b8';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.fillStyle = discoveredSecrets.has(s.id) ? '#fff2b2' : '#c7fae8';
      ctx.fillText(txt, s.x, ny + 1);
    }

    for (const d of spec.devices || []) {
      if (Math.hypot(d.x - camCenterX, d.y - camCenterY) > 560) continue;
      const txt = `${d.icon || '⚙️'} ${d.label}`;
      ctx.font = '800 14px system-ui, sans-serif';
      const tw = ctx.measureText(txt).width;
      const pw = tw + 18;
      const ph = 25;
      const ny = d.y + 52;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(d.x - pw / 2 + 3, ny - ph / 2 + 3, pw, ph, 7);
      ctx.fill();
      ctx.fillStyle = '#2e2238';
      ctx.beginPath();
      ctx.roundRect(d.x - pw / 2, ny - ph / 2, pw, ph, 7);
      ctx.fill();
      ctx.strokeStyle = '#d6c198';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = '#f7e6b5';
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
    ctx.fillStyle = OCEAN_DEEP;
    ctx.fillRect(0, 0, w, h);
    const thumb = getMinimapCanvas(w, h);
    if (thumb) ctx.drawImage(thumb, 0, 0, w, h);
    const sx = w / spec.world.width;
    const sy = h / spec.world.height;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
    for (const p of spec.portals || []) {
      const count = (p.gameType && activeRoomsByType[p.gameType]) || 0;
      if (count > 0) {
        ctx.strokeStyle = '#f2c744';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p.x * sx, p.y * sy, 3.2 + pulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (const s of spec.secrets || []) {
      if (!discoveredSecrets.has(s.id)) continue;
      ctx.fillStyle = '#78e6a8';
      ctx.beginPath();
      ctx.arc(s.x * sx, s.y * sy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const v of visitors) {
      const isSelf = v.id === selfId;
      ctx.fillStyle = isSelf ? '#f5cb5c' : '#85e8f2';
      ctx.beginPath();
      ctx.arc((v.x / 100) * w, (v.y / 100) * h, isSelf ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
      if (isSelf) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    if (camera && camera.worldW > 0) {
      ctx.strokeStyle = '#faf0d7';
      ctx.lineWidth = 1.5;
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
    setLandmarkSprite,
    spawnFireworks,
    spawnBeatWave,
    spawnGrassRustle,
    spawnWarpBurst,
    destroy,
  };
}
