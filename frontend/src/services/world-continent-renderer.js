// Nobody Saves the World (DrinkBox Studios) comic-ink cel-shaded RPG Continent renderer
// 9600x6600 Hoenn x OASIS six-theme overworld with 512x512 LRU chunk cache (cap 48).

export const DEFAULT_CHUNK_SIZE = 512;
export const DEFAULT_MAX_CHUNKS = 48;

const INK = '#150f24';
const SHADOW = 'rgba(18, 10, 34, 0.36)';
const OCEAN_BG = '#12648c';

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

function hashString(str) {
  let h = 2166136261;
  const s = String(str || 'biome');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function strokeInk(ctx, width = 4, color = INK) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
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

function traceMiniIsland(ctx, cx, cy, rx, ry, seed, lobes = 11, wobble = 0.34) {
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
  [4320, 2880],
  [4290, 2220],
  [3660, 3090],
  [4950, 2910],
  [4515, 4020],
  [5640, 3330],
  [6270, 2700],
  [7530, 2520],
  [1560, 5490],
  [7260, 4890],
  [6390, 5040],
  [4710, 4560],
];

// --- Nobody Saves the World Comic Props ---

function drawCartoonRock(ctx, x, y, sc = 1, tint = 'stone') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  const base = tint === 'desert' ? '#d98a4a' : tint === 'cyber' ? '#4f2c7a' : '#858ca8';
  const hi = tint === 'desert' ? '#f7c47c' : tint === 'cyber' ? '#8c52cc' : '#bfc7de';
  const dark = tint === 'desert' ? '#8f4c24' : tint === 'cyber' ? '#2c174d' : '#535975';
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  ctx.ellipse(5, 8, 20, 9, 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-18, 6);
  ctx.lineTo(-14, -10);
  ctx.lineTo(-2, -16);
  ctx.lineTo(13, -11);
  ctx.lineTo(19, 4);
  ctx.lineTo(8, 10);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  ctx.fillStyle = base;
  ctx.fill();
  ctx.fillStyle = hi;
  ctx.beginPath();
  ctx.moveTo(-14, -10);
  ctx.lineTo(-2, -16);
  ctx.lineTo(8, -10);
  ctx.lineTo(-3, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(8, -10);
  ctx.lineTo(13, -11);
  ctx.lineTo(19, 4);
  ctx.lineTo(8, 10);
  ctx.lineTo(4, -2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-18, 6);
  ctx.lineTo(-14, -10);
  ctx.lineTo(-2, -16);
  ctx.lineTo(13, -11);
  ctx.lineTo(19, 4);
  ctx.lineTo(8, 10);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  strokeInk(ctx, 3.8);
  ctx.restore();
}

function drawCartoonFlower(ctx, x, y, col = '#ff5da2', sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = col;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 5.2, Math.sin(a) * 5.2, 4.2, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2.1);
  }
  ctx.fillStyle = '#ffe552';
  ctx.beginPath();
  ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 2);
  ctx.restore();
}

function drawCartoonMushroom(ctx, x, y, capCol = '#ff3e6c', sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  ctx.ellipse(3, 7, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.roundRect(-5, -4, 10, 12, 4);
  ctx.fill();
  strokeInk(ctx, 3);
  ctx.fillStyle = capCol;
  ctx.beginPath();
  ctx.ellipse(0, -6, 14, 10, 0, Math.PI, 0);
  ctx.quadraticCurveTo(14, -1, 0, -1);
  ctx.quadraticCurveTo(-14, -1, -14, -6);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3.2);
  ctx.fillStyle = '#fff9e6';
  ctx.beginPath();
  ctx.arc(-5, -9, 2.8, 0, Math.PI * 2);
  ctx.arc(5, -8, 2.2, 0, Math.PI * 2);
  ctx.arc(1, -12, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCalamityCrystal(ctx, x, y, sc = 1, col = '#d946ef') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  ctx.ellipse(4, 8, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  const shards = [
    [-10, 4, -14, -14, -2, -6, '#9333ea'],
    [10, 4, 16, -12, 3, -5, '#a855f7'],
    [-7, 6, 0, -26, 9, 6, col],
  ];
  for (const [x1, y1, x2, y2, x3, y3, c] of shards) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 3.2);
  }
  ctx.fillStyle = '#fdf4ff';
  ctx.beginPath();
  ctx.moveTo(-2, -18);
  ctx.lineTo(1, -22);
  ctx.lineTo(2, -10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCartoonSignpost(ctx, x, y, flip = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  ctx.ellipse(4, 6, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8b522a';
  ctx.beginPath();
  ctx.roundRect(-4, -24, 8, 30, 2);
  ctx.fill();
  strokeInk(ctx, 3);
  ctx.fillStyle = '#e0a054';
  ctx.beginPath();
  ctx.moveTo(-16, -22);
  ctx.lineTo(12, -25);
  ctx.lineTo(20, -17);
  ctx.lineTo(12, -10);
  ctx.lineTo(-16, -12);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3);
  ctx.restore();
}

function drawTree(ctx, x, y, style = 'oak', sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  if (style === 'cactus') {
    ctx.fillStyle = SHADOW;
    ctx.beginPath();
    ctx.ellipse(5, 5, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38b54c';
    ctx.beginPath();
    ctx.roundRect(-6, -28, 12, 32, 6);
    ctx.roundRect(-16, -24, 12, 7, 3);
    ctx.roundRect(-16, -34, 7, 15, 3);
    ctx.roundRect(4, -22, 12, 7, 3);
    ctx.roundRect(10, -35, 7, 17, 3);
    ctx.fill();
    strokeInk(ctx, 3.6);
    ctx.fillStyle = '#7ef266';
    ctx.fillRect(-3, -24, 4, 22);
    // Bright comic desert blossom on top
    ctx.fillStyle = '#ff4da6';
    ctx.beginPath();
    ctx.arc(0, -30, 5, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2.2);
    ctx.restore();
    return;
  }

  // Flat graphic-novel oval shadow
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  ctx.ellipse(7, 7, 23, 11, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Chunky slightly flared cartoon trunk with thick ink outline
  ctx.fillStyle = '#8a502c';
  ctx.beginPath();
  ctx.moveTo(-7, 6);
  ctx.lineTo(-5, -14);
  ctx.lineTo(5, -14);
  ctx.lineTo(8, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b57141';
  ctx.fillRect(-4, -12, 4, 16);
  ctx.beginPath();
  ctx.moveTo(-7, 6);
  ctx.lineTo(-5, -14);
  ctx.lineTo(5, -14);
  ctx.lineTo(8, 6);
  ctx.closePath();
  strokeInk(ctx, 3.6);

  if (style === 'pine') {
    const tiers = [
      [0, -10, 24, 20, '#1e6e53', '#39b57a'],
      [0, -24, 19, 18, '#268762', '#52cf88'],
      [0, -37, 14, 16, '#32a873', '#8cf09e'],
    ];
    for (const [cx, cy, rw, rh, dark, hi] of tiers) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - rh);
      ctx.quadraticCurveTo(cx + rw * 0.7, cy - rh * 0.2, cx + rw, cy + 5);
      ctx.quadraticCurveTo(cx, cy + 10, cx - rw, cy + 5);
      ctx.quadraticCurveTo(cx - rw * 0.7, cy - rh * 0.2, cx, cy - rh);
      ctx.closePath();
      ctx.fillStyle = dark;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.ellipse(cx - rw * 0.35, cy - rh * 0.25, rw * 0.75, rh * 0.85, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      strokeInk(ctx, 3.8);
    }
  } else {
    // DrinkBox-style puffy inked oak canopy (bold silhouette + cel-shaded bands)
    const traceCanopy = () => {
      ctx.beginPath();
      ctx.arc(-11, -19, 15, Math.PI * 0.65, Math.PI * 1.85);
      ctx.arc(0, -30, 17, Math.PI * 1.05, Math.PI * 1.98);
      ctx.arc(13, -19, 15, Math.PI * 1.25, Math.PI * 0.45);
      ctx.arc(1, -13, 15, 0, Math.PI);
      ctx.closePath();
    };
    traceCanopy();
    ctx.fillStyle = '#257d3b';
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Mid cel-shade
    ctx.fillStyle = '#48bd4a';
    ctx.beginPath();
    ctx.arc(-4, -26, 25, 0, Math.PI * 2);
    ctx.fill();
    // Crisp bright acid-lime comic highlight
    ctx.fillStyle = '#92f25c';
    ctx.beginPath();
    ctx.ellipse(-9, -33, 13, 8, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    traceCanopy();
    strokeInk(ctx, 4.2);
  }
  ctx.restore();
}

function drawMountain(ctx, x, y, sc = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  ctx.ellipse(12, 8, 52, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main angular comic peak
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(-50, 8);
  ctx.lineTo(4, 14);
  ctx.lineTo(50, 8);
  ctx.closePath();
  ctx.fillStyle = '#d49a6a';
  ctx.fill();

  // Sunlit left facet
  ctx.fillStyle = '#f2c78a';
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(-50, 8);
  ctx.lineTo(-10, 11);
  ctx.lineTo(2, -16);
  ctx.closePath();
  ctx.fill();

  // Cool purple-brown DrinkBox shadow facet
  ctx.fillStyle = '#6c4966';
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(50, 8);
  ctx.lineTo(4, 14);
  ctx.lineTo(-2, -18);
  ctx.closePath();
  ctx.fill();

  // Stylized cream snowcap with comic zig-zag rim
  ctx.fillStyle = '#fff5dc';
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(-18, -31);
  ctx.lineTo(-8, -24);
  ctx.lineTo(-1, -30);
  ctx.lineTo(8, -24);
  ctx.lineTo(18, -31);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3.2);

  // Outer silhouette ink
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(-50, 8);
  ctx.lineTo(4, 14);
  ctx.lineTo(50, 8);
  ctx.closePath();
  strokeInk(ctx, 4.8);

  // Inner comic ridge line
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.lineTo(-2, -12);
  ctx.lineTo(4, 14);
  strokeInk(ctx, 3);
  ctx.restore();
}

function drawBuilding(ctx, x, y, opts) {
  const {
    w = 60,
    h = 44,
    roof = '#e03e52',
    roofHi = '#ff7b72',
    wall = '#fff5dc',
    trim = '#6b3b28',
    glow = '#ffe761',
    awning = null,
  } = opts;
  ctx.save();
  ctx.translate(x, y);

  // Hard offset graphic-novel shadow
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 10, -h / 2 + 14, w + 4, h, 8);
  ctx.fill();

  // Quirky slightly tapered storybook wall
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 3, h / 2);
  ctx.lineTo(-w / 2, -4);
  ctx.lineTo(w / 2, -4);
  ctx.lineTo(w / 2 - 3, h / 2);
  ctx.closePath();
  ctx.fillStyle = wall;
  ctx.fill();
  // Stone plinth shadow band
  ctx.fillStyle = 'rgba(42, 28, 66, 0.22)';
  ctx.fillRect(-w / 2 + 2, h / 2 - 9, w - 4, 9);
  // Corner timber beams
  ctx.fillStyle = trim;
  ctx.fillRect(-w / 2, -4, 6, h / 2 + 4);
  ctx.fillRect(w / 2 - 6, -4, 6, h / 2 + 4);
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 3, h / 2);
  ctx.lineTo(-w / 2, -4);
  ctx.lineTo(w / 2, -4);
  ctx.lineTo(w / 2 - 3, h / 2);
  ctx.closePath();
  strokeInk(ctx, 4.2);

  // Chunky arched wooden door with ink outline
  ctx.fillStyle = '#5c2f1b';
  ctx.beginPath();
  ctx.roundRect(-9, h / 2 - 20, 18, 20, [9, 9, 0, 0]);
  ctx.fill();
  strokeInk(ctx, 3.2);
  ctx.fillStyle = '#ffd644';
  ctx.beginPath();
  ctx.arc(4, h / 2 - 9, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Bold cartoon windows with diagonal white shine
  for (const wx of [-w / 2 + 9, w / 2 - 20]) {
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.roundRect(wx, 3, 11, 11, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath();
    ctx.moveTo(wx + 2, 12);
    ctx.lineTo(wx + 8, 4);
    ctx.lineTo(wx + 10, 4);
    ctx.lineTo(wx + 4, 12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(wx, 3, 11, 11, 2);
    strokeInk(ctx, 2.8);
  }

  // Optional striped comic awning
  if (awning) {
    ctx.fillStyle = awning;
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 3, -3, w - 6, 8, 3);
    ctx.fill();
    strokeInk(ctx, 2.8);
  }

  // Expressive cel-shaded storybook roof with thick ink contour
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 9, 1);
  ctx.lineTo(-w / 2 + 5, -h / 2 - 11);
  ctx.lineTo(w / 2 - 5, -h / 2 - 11);
  ctx.lineTo(w / 2 + 9, 1);
  ctx.closePath();
  ctx.fillStyle = roof;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Crisp top cel-highlight band
  ctx.fillStyle = roofHi;
  ctx.fillRect(-w / 2 - 10, -h / 2 - 12, w + 20, (h / 2 + 12) * 0.46);
  // Subtle darker lower eaves band
  ctx.fillStyle = 'rgba(21, 15, 36, 0.22)';
  ctx.fillRect(-w / 2 - 10, -5, w + 20, 7);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 9, 1);
  ctx.lineTo(-w / 2 + 5, -h / 2 - 11);
  ctx.lineTo(w / 2 - 5, -h / 2 - 11);
  ctx.lineTo(w / 2 + 9, 1);
  ctx.closePath();
  strokeInk(ctx, 4.6);

  // Cute comic chimney
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.roundRect(w / 2 - 17, -h / 2 - 18, 10, 12, 2);
  ctx.fill();
  strokeInk(ctx, 3);

  ctx.restore();
}

function drawBlendedRoad(ctx, road) {
  const { from, ctrl, to, cFrom, cMid, cTo, dash, dashCol } = road;
  const width = 30;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Comic ink outer border
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.quadraticCurveTo(ctrl[0], ctrl[1], to[0], to[1]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + 10;
  ctx.stroke();

  // Warm comic road fill
  const rg = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
  rg.addColorStop(0, cFrom);
  if (cMid) rg.addColorStop(0.5, cMid);
  rg.addColorStop(1, cTo);
  ctx.strokeStyle = rg;
  ctx.lineWidth = width;
  ctx.stroke();

  // Subtle sunlit inner lane band
  ctx.strokeStyle = 'rgba(255, 250, 232, 0.26)';
  ctx.lineWidth = width * 0.46;
  ctx.stroke();

  // Bold comic cobblestones / lane dashes
  if (dash && dashCol) {
    ctx.strokeStyle = dashCol;
    ctx.lineWidth = 4.5;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.strokeStyle = 'rgba(21, 15, 36, 0.2)';
    ctx.lineWidth = 5;
    ctx.setLineDash([4, 24]);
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

  // Hard water shadow
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  ctx.roundRect(-2, -10, len + 4, 38, 6);
  ctx.fill();

  const fillCol =
    style === 'cycle'
      ? '#64748b'
      : style === 'space'
        ? '#5b21b6'
        : style === 'cyber'
          ? '#24144a'
          : style === 'city'
            ? '#475569'
            : style === 'stone'
              ? '#e8dcc0'
              : '#d98a42';
  const railCol =
    style === 'space'
      ? '#c084fc'
      : style === 'cyber'
        ? '#ff3ea5'
        : style === 'cycle' || style === 'city'
          ? '#ffe047'
          : style === 'stone'
            ? '#fff5dc'
            : '#f7c177';

  // Bridge deck with bold comic outline
  ctx.fillStyle = fillCol;
  ctx.beginPath();
  ctx.roundRect(0, -18, len, 36, 4);
  ctx.fill();
  strokeInk(ctx, 4.5);

  // Bold cartoon planks
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  for (let x = 16; x < len - 6; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x, -17);
    ctx.lineTo(x, 17);
    ctx.stroke();
  }

  // Thick cartoon side rails
  for (const ry of [-20, 14]) {
    ctx.fillStyle = railCol;
    ctx.beginPath();
    ctx.roundRect(-2, ry, len + 4, 6, 3);
    ctx.fill();
    strokeInk(ctx, 3);
  }
  // End bollard posts
  for (const px of [0, len]) {
    for (const py of [-18, 18]) {
      ctx.fillStyle = railCol;
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, 3.2);
    }
  }
  ctx.restore();
}

function drawPortalLandmark(ctx, p) {
  const { bld } = p;
  const x = 0;
  const y = 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(0.68, 0.68);
  if (bld === 'shrine') {
    ctx.fillStyle = SHADOW;
    ctx.beginPath();
    ctx.ellipse(x + 8, y + 18, 98, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5dea6';
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 96, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 5);
    ctx.strokeStyle = '#d4a259';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 74, 44, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawBuilding(ctx, x, y - 4, {
      w: 72,
      h: 52,
      roof: '#d97706',
      roofHi: '#ffe552',
      wall: '#fff8e1',
      glow: '#fff08a',
    });
  } else if (bld === 'tavern') {
    drawBuilding(ctx, x, y, {
      w: 64,
      h: 44,
      roof: '#c2410c',
      roofHi: '#ff9642',
      wall: '#fff2d6',
      awning: '#ff5c47',
    });
  } else if (bld === 'library') {
    drawBuilding(ctx, x, y, {
      w: 64,
      h: 44,
      roof: '#1d4ed8',
      roofHi: '#60b5ff',
      wall: '#eef5ff',
      glow: '#9be7ff',
    });
  } else if (bld === 'gift') {
    drawBuilding(ctx, x, y, {
      w: 60,
      h: 44,
      roof: '#db2777',
      roofHi: '#ff7ec3',
      wall: '#fff2f8',
      awning: '#ff4da6',
    });
    ctx.fillStyle = '#ffe047';
    ctx.beginPath();
    ctx.roundRect(x - 5, y - 34, 10, 34, 2);
    ctx.fill();
    strokeInk(ctx, 3);
  } else if (bld === 'majority') {
    drawBuilding(ctx, x, y, {
      w: 68,
      h: 44,
      roof: '#dc2626',
      roofHi: '#3b82f6',
      wall: '#fffbeb',
      awning: '#ff4d4f',
    });
  } else if (bld === 'bluff') {
    ctx.fillStyle = '#48d6ff';
    ctx.beginPath();
    ctx.ellipse(x + 48, y + 12, 32, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 4.2);
    ctx.fillStyle = '#b5f5ff';
    ctx.beginPath();
    ctx.ellipse(x + 42, y + 8, 12, 5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    drawBuilding(ctx, x, y, {
      w: 60,
      h: 40,
      roof: '#b45309',
      roofHi: '#ffb536',
      wall: '#fff5d1',
      awning: '#f59e0b',
    });
  } else if (bld === 'arena') {
    ctx.fillStyle = SHADOW;
    ctx.beginPath();
    ctx.ellipse(x + 10, y + 14, 138, 88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2d9a2';
    ctx.beginPath();
    ctx.ellipse(x, y, 134, 86, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 6);
    ctx.fillStyle = '#d49a5a';
    ctx.beginPath();
    ctx.ellipse(x, y, 98, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 4.5);
    ctx.fillStyle = '#ffe5ad';
    ctx.beginPath();
    ctx.ellipse(x, y, 82, 48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38b54c';
    for (const [bx, by] of [
      [-46, -10],
      [46, 10],
    ]) {
      ctx.beginPath();
      ctx.arc(x + bx, y + by, 14, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, 3);
    }
    ctx.fillStyle = '#ff6b2c';
    ctx.beginPath();
    ctx.ellipse(x, y, 19, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3.5);
    for (const wx of [-76, 76]) {
      ctx.fillStyle = '#38e8ff';
      ctx.beginPath();
      ctx.arc(x + wx, y, 11, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, 3.5);
    }
  } else if (bld === 'thunder') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 44;
    ctx.beginPath();
    ctx.ellipse(x, y, 160, 76, -0.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#3b3248';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.ellipse(x, y, 160, 76, -0.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffe047';
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.ellipse(x, y, 160, 76, -0.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    drawBuilding(ctx, x, y - 10, {
      w: 60,
      h: 40,
      roof: '#d9480f',
      roofHi: '#ff922b',
      wall: '#f5d0a9',
    });
  } else if (bld === 'track') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 44;
    ctx.beginPath();
    ctx.ellipse(x, y, 160, 80, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ff3864';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.ellipse(x, y, 160, 80, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(x, y, 170, 88, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y, 150, 72, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    drawBuilding(ctx, x, y - 8, {
      w: 60,
      h: 40,
      roof: '#059669',
      roofHi: '#4ade80',
      wall: '#ffffff',
    });
  } else if (bld === 'draw') {
    drawBuilding(ctx, x, y, {
      w: 68,
      h: 48,
      roof: '#0284c7',
      roofHi: '#4ce6ff',
      wall: '#ffffff',
      awning: '#ff5da2',
    });
  } else if (bld === 'crystal') {
    ctx.strokeStyle = '#ff66d9';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 80, 30, -0.22, 0, Math.PI * 2);
    ctx.stroke();
    strokeInk(ctx, 2.5);
    drawBuilding(ctx, x, y, {
      w: 58,
      h: 46,
      roof: '#6d28d9',
      roofHi: '#d87aff',
      wall: '#2c1957',
      trim: '#38e8ff',
      glow: '#ff66d9',
    });
    ctx.fillStyle = '#38e8ff';
    ctx.beginPath();
    ctx.moveTo(x, y - 54);
    ctx.lineTo(x + 15, y - 24);
    ctx.lineTo(x - 15, y - 24);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 3.6);
  } else if (bld === 'minimal') {
    drawBuilding(ctx, x, y, {
      w: 54,
      h: 40,
      roof: '#ef4444',
      roofHi: '#ff8787',
      wall: '#ffffff',
    });
    ctx.fillStyle = '#ffe047';
    ctx.beginPath();
    ctx.arc(x - 36, y + 12, 13, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 4);
  } else if (bld === 'mail') {
    drawBuilding(ctx, x, y, {
      w: 54,
      h: 40,
      roof: '#d97706',
      roofHi: '#ffe552',
      wall: '#fff9db',
    });
  } else if (bld === 'quacks') {
    drawBuilding(ctx, x, y - 48, {
      w: 68,
      h: 44,
      roof: '#7c3aed',
      roofHi: '#c084fc',
      wall: '#f7efd6',
    });
    // Bubbling comic cauldron
    ctx.fillStyle = '#251a3d';
    ctx.beginPath();
    ctx.arc(x, y + 20, 40, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 5);
    ctx.fillStyle = '#3ef08a';
    ctx.beginPath();
    ctx.arc(x, y + 20, 28, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3);
    ctx.fillStyle = '#b9ff9e';
    ctx.beginPath();
    ctx.arc(x - 8, y + 14, 7, 0, Math.PI * 2);
    ctx.arc(x + 10, y + 24, 5, 0, Math.PI * 2);
    ctx.fill();
    for (const [c, dx, dy] of [
      ['#ffffff', -60, 12],
      ['#ff7a29', 60, 12],
      ['#38bdf8', -52, 52],
      ['#ffe047', 52, 52],
    ]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 12, 0, Math.PI * 2);
      ctx.fill();
      strokeInk(ctx, 3.6);
    }
  } else if (bld === 'radar') {
    ctx.fillStyle = SHADOW;
    ctx.beginPath();
    ctx.roundRect(x - 102, y - 60, 216, 136, 22);
    ctx.fill();
    ctx.fillStyle = '#1b113d';
    ctx.beginPath();
    ctx.roundRect(x - 108, y - 68, 216, 136, 22);
    ctx.fill();
    strokeInk(ctx, 5.5);
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x - 98, y - 58, 196, 116, 16);
    ctx.stroke();
    drawBuilding(ctx, x, y, {
      w: 72,
      h: 48,
      roof: '#0891b2',
      roofHi: '#38f5ff',
      wall: '#2b244d',
      trim: '#00e5ff',
      glow: '#5eff8a',
    });
  } else if (bld === 'bar') {
    drawBuilding(ctx, x, y, {
      w: 72,
      h: 48,
      roof: '#be185d',
      roofHi: '#ff4da6',
      wall: '#2d1647',
      trim: '#ff66d9',
      glow: '#ffe047',
      awning: '#ff3ea5',
    });
  } else if (bld === 'vinyl') {
    ctx.fillStyle = SHADOW;
    ctx.beginPath();
    ctx.arc(x + 8, y + 10, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d1430';
    ctx.beginPath();
    ctx.arc(x, y, 68, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 5.5);
    ctx.strokeStyle = '#ff3ea5';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe047';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3.6);
  } else if (bld === 'poker') {
    drawBuilding(ctx, x, y, {
      w: 80,
      h: 52,
      roof: '#059669',
      roofHi: '#4ade80',
      wall: '#f0fff4',
      awning: '#ffe047',
    });
  } else if (bld === 'ceo') {
    ctx.fillStyle = SHADOW;
    ctx.beginPath();
    ctx.roundRect(x - 24, y - 48, 66, 86, 6);
    ctx.fill();
    ctx.fillStyle = '#252c4a';
    ctx.beginPath();
    ctx.roundRect(x - 34, y - 62, 68, 86, 6);
    ctx.fill();
    ctx.fillStyle = '#3d4775';
    ctx.fillRect(x - 30, y - 58, 22, 78);
    ctx.beginPath();
    ctx.roundRect(x - 34, y - 62, 68, 86, 6);
    strokeInk(ctx, 5);
    ctx.strokeStyle = '#ffe047';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(x - 28, y - 56, 56, 74);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = '#ffe552';
        ctx.fillRect(x - 22 + c * 18, y - 48 + r * 16, 10, 9);
        strokeInk(ctx, 2);
      }
    }
  } else if (bld === 'market') {
    ctx.fillStyle = SHADOW;
    ctx.beginPath();
    ctx.roundRect(x - 48, y - 36, 114, 90, 8);
    ctx.fill();
    ctx.fillStyle = '#1f2544';
    ctx.beginPath();
    ctx.roundRect(x - 56, y - 44, 112, 88, 8);
    ctx.fill();
    strokeInk(ctx, 5);
    ctx.strokeStyle = '#ffe047';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(x - 49, y - 37, 98, 74);
    for (const [dx, dy, ch, up] of [
      [-40, 0, 30, true],
      [-18, -16, 44, true],
      [4, -4, 26, false],
      [26, -26, 48, true],
    ]) {
      ctx.fillStyle = up ? '#ff4757' : '#2ed573';
      ctx.beginPath();
      ctx.roundRect(x + dx, y + dy, 13, ch, 2);
      ctx.fill();
      strokeInk(ctx, 2.6);
    }
  } else if (bld === 'lighthouse') {
    ctx.fillStyle = '#c47b3b';
    ctx.beginPath();
    ctx.roundRect(x - 96, y - 16, 192, 48, 6);
    ctx.fill();
    strokeInk(ctx, 4.5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    for (let px = x - 76; px <= x + 76; px += 20) {
      ctx.beginPath();
      ctx.moveTo(px, y - 16);
      ctx.lineTo(px, y + 32);
      ctx.stroke();
    }
    drawBuilding(ctx, x - 52, y - 36, {
      w: 48,
      h: 36,
      roof: '#475569',
      roofHi: '#94a3b8',
      wall: '#f1f5f9',
    });
    // Tapered cartoon lighthouse tower
    ctx.beginPath();
    ctx.moveTo(x - 18, y);
    ctx.lineTo(x - 13, y - 98);
    ctx.lineTo(x + 13, y - 98);
    ctx.lineTo(x + 18, y);
    ctx.closePath();
    ctx.fillStyle = '#fff9ed';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#ff3855';
    ctx.fillRect(x - 20, y - 82, 40, 16);
    ctx.fillRect(x - 20, y - 48, 40, 16);
    ctx.restore();
    strokeInk(ctx, 4.5);
    ctx.fillStyle = '#252c4a';
    ctx.beginPath();
    ctx.roundRect(x - 21, y - 106, 42, 10, 4);
    ctx.fill();
    strokeInk(ctx, 3.6);
    ctx.fillStyle = '#ffe552';
    ctx.beginPath();
    ctx.roundRect(x - 13, y - 122, 26, 16, 3);
    ctx.fill();
    strokeInk(ctx, 3.6);
  } else if (bld === 'coc') {
    ctx.fillStyle = 'rgba(45, 212, 191, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2ef2d6';
    ctx.lineWidth = 5;
    ctx.stroke();
    for (const [dx, dy] of [
      [-44, -36],
      [44, -36],
      [-44, 28],
      [44, 28],
    ]) {
      ctx.fillStyle = '#22a699';
      ctx.beginPath();
      ctx.roundRect(x + dx - 8, y + dy - 20, 16, 32, 3);
      ctx.fill();
      ctx.fillStyle = '#75ffea';
      ctx.fillRect(x + dx - 5, y + dy - 17, 6, 22);
      ctx.beginPath();
      ctx.roundRect(x + dx - 8, y + dy - 20, 16, 32, 3);
      strokeInk(ctx, 3.6);
    }
    ctx.fillStyle = '#2ef2d6';
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 4.2);
  }
  ctx.restore();
}

function paintLandmassBase(ctx, pts, opts = {}) {
  const { crater = null, theme = 'grassland' } = opts;
  const [cx, cy] = polyCenter(pts);
  if (theme === 'space') {
    traceSmoothPoly(ctx, pts, cx, cy, 1.12, 0);
    ctx.fillStyle = 'rgba(217, 70, 239, 0.24)';
    ctx.fill();
    traceSmoothPoly(ctx, pts, cx, cy, 1.03, 24);
    ctx.fillStyle = '#12082b';
    ctx.fill();
    strokeInk(ctx, 5);
    traceSmoothPoly(ctx, pts, cx, cy, 1.0, 0);
    ctx.fillStyle = '#261452';
    ctx.fill();
    ctx.strokeStyle = '#d87aff';
    ctx.lineWidth = 8;
    ctx.stroke();
    strokeInk(ctx, 4.5);
    return;
  }

  const turfColor =
    theme === 'cyberpunk'
      ? '#24134a'
      : theme === 'city'
        ? '#3b4366'
        : crater
          ? '#2e8a7d'
          : '#58bf4c';
  const rimColor =
    theme === 'cyberpunk'
      ? '#00e5ff'
      : theme === 'city'
        ? '#cbd5e1'
        : crater
          ? '#f1f5f9'
          : '#ffe399';
  const cliffDeep = theme === 'cyberpunk' || theme === 'city' ? '#232842' : '#6e3d24';
  const cliffMid = theme === 'cyberpunk' || theme === 'city' ? '#3d456b' : '#a86336';

  // Stylized DrinkBox cartoon turquoise foam rings
  traceSmoothPoly(ctx, pts, cx, cy, 1.065, 0);
  ctx.fillStyle = theme === 'cyberpunk' ? 'rgba(255, 62, 165, 0.34)' : '#39b8d9';
  ctx.fill();
  traceSmoothPoly(ctx, pts, cx, cy, 1.032, 0);
  ctx.fillStyle = theme === 'cyberpunk' ? 'rgba(0, 229, 255, 0.38)' : '#a8f4ff';
  ctx.fill();

  // Solid comic ocean drop shadow
  traceSmoothPoly(ctx, pts, cx, cy, 1.01, 30);
  ctx.fillStyle = SHADOW;
  ctx.fill();

  // Chunky 2-step cartoon cliff wall with thick comic outline
  traceSmoothPoly(ctx, pts, cx, cy, 1.005, 22);
  ctx.fillStyle = cliffDeep;
  ctx.fill();
  strokeInk(ctx, 6);

  traceSmoothPoly(ctx, pts, cx, cy, 1.005, 11);
  ctx.fillStyle = cliffMid;
  ctx.fill();
  strokeInk(ctx, 4.5);

  // Sandy beach / neon collar + outer ink outline
  traceSmoothPoly(ctx, pts, cx, cy, 1.004, 0);
  ctx.fillStyle = rimColor;
  ctx.fill();
  strokeInk(ctx, 5.5);

  // Main elevated turf plateau with crisp cartoon ink border
  traceSmoothPoly(ctx, pts, cx, cy, 0.96, 0);
  ctx.fillStyle = turfColor;
  ctx.fill();
  strokeInk(ctx, 4.5);

  if (crater) {
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.ellipse(crater.x, crater.y, crater.rx + 32, crater.ry + 28, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 5);
    ctx.fillStyle = '#0e7c7b';
    ctx.beginPath();
    ctx.ellipse(crater.x, crater.y, crater.rx + 6, crater.ry + 4, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 4);
    ctx.fillStyle = '#18b8b2';
    ctx.beginPath();
    ctx.ellipse(crater.x, crater.y, crater.rx - 14, crater.ry - 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Cel-shaded hand-drawn organic biome zones (flat cartoon shapes instead of fuzzy airbrush!)
function paintSoftBiome(ctx, b) {
  const seed = hashString(b.id || b.label);
  const paletteByTheme = {
    grassland: { outer: '#63cc4e', inner: '#7ee359', accent: '#3da342' },
    desert: { outer: '#e3883b', inner: '#f7ba54', accent: '#c96228' },
    city: { outer: '#3a4266', inner: '#4f5a87', accent: '#2c3252' },
    cyberpunk: { outer: '#281352', inner: '#3d1c75', accent: '#ff3ea5' },
    space: { outer: '#1d1042', inner: '#311a6e', accent: '#c084fc' },
    ocean: { outer: '#279e92', inner: '#3ec7b4', accent: '#1a7570' },
  };
  const pal = paletteByTheme[b.theme] || { outer: b.mid || '#58bf4c', inner: b.inner || '#7ce05a' };
  const isSketch = b.id === 'sketch';

  ctx.save();
  // Outer cel-shaded organic region lobe
  traceMiniIsland(ctx, b.x, b.y, b.rx * 0.96, b.ry * 0.96, seed, 14, 0.24);
  ctx.fillStyle = isSketch ? '#f5f0dc' : pal.outer;
  ctx.fill();
  ctx.strokeStyle = isSketch ? '#38bdf8' : 'rgba(21, 15, 36, 0.22)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Inner sunlit cel-shaded core
  traceMiniIsland(
    ctx,
    b.x - b.rx * 0.04,
    b.y - b.ry * 0.04,
    b.rx * 0.66,
    b.ry * 0.64,
    seed + 7,
    12,
    0.22,
  );
  ctx.fillStyle = isSketch ? '#fffdf5' : pal.inner;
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

  // Vivid DrinkBox comic turquoise-cobalt sea
  const og = ctx.createLinearGradient(0, 0, W, H);
  og.addColorStop(0, '#1d8bb5');
  og.addColorStop(0.55, '#156f99');
  og.addColorStop(1, OCEAN_BG);
  ctx.fillStyle = og;
  ctx.fillRect(0, 0, W, H);

  // Cel-shaded ocean current ribbons
  ctx.fillStyle = 'rgba(86, 212, 240, 0.14)';
  for (const [cx, cy, rx, ry, rot] of [
    [1800, 4800, 900, 260, -0.2],
    [6200, 1200, 1100, 280, 0.15],
    [7900, 5200, 1050, 310, -0.18],
    [4100, 5950, 960, 240, 0.1],
  ]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // NW Outer Space Nebula Rift (Comic-book cosmic vortex!)
  traceMiniIsland(ctx, 1470, 1230, 1420, 1160, 801, 14, 0.22);
  ctx.fillStyle = '#2d1466';
  ctx.fill();
  strokeInk(ctx, 7, '#a855f7');
  traceMiniIsland(ctx, 1470, 1230, 1080, 880, 802, 12, 0.2);
  ctx.fillStyle = '#180a3d';
  ctx.fill();
  ctx.strokeStyle = '#ff4fd8';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Chunky cartoon 4-point stars
  for (let i = 0; i < 160; i++) {
    const sx = rand() * 2775;
    const sy = rand() * 2400;
    if (Math.hypot(sx - 1470, sy - 1230) > 1300) continue;
    const sz = 4 + rand() * 5;
    ctx.fillStyle = i % 5 === 0 ? '#ff66d9' : i % 3 === 0 ? '#38f5ff' : '#fff5a5';
    if (i % 4 === 0) {
      ctx.beginPath();
      ctx.moveTo(sx, sy - sz * 1.6);
      ctx.lineTo(sx + sz * 0.4, sy - sz * 0.4);
      ctx.lineTo(sx + sz * 1.6, sy);
      ctx.lineTo(sx + sz * 0.4, sy + sz * 0.4);
      ctx.lineTo(sx, sy + sz * 1.6);
      ctx.lineTo(sx - sz * 0.4, sy + sz * 0.4);
      ctx.lineTo(sx - sz * 1.6, sy);
      ctx.lineTo(sx - sz * 0.4, sy - sz * 0.4);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, sz * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Comic ringed planet with thick black ink outline
  ctx.save();
  ctx.translate(930, 930);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.ellipse(0, 8, 134, 34, -0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffe047';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.ellipse(0, 8, 134, 34, -0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#a855f7';
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff66d9';
  ctx.beginPath();
  ctx.arc(-18, -18, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  strokeInk(ctx, 6);
  // Front arc of ring
  ctx.strokeStyle = '#ffe047';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.ellipse(0, 8, 134, 34, -0.3, 0.1, Math.PI - 0.1);
  ctx.stroke();
  ctx.restore();

  // Stylized cartoon Dive Trenches
  for (const [tx, ty, rx, ry] of [
    [7020, 3480, 315, 180],
    [8430, 4440, 360, 195],
    [6780, 5790, 290, 165],
    [5190, 6180, 345, 155],
  ]) {
    ctx.fillStyle = '#093c5e';
    ctx.beginPath();
    ctx.ellipse(tx, ty, rx, ry, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38d8f5';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 14]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Stylized comic wave curls across ocean
  for (let i = 0; i < 420; i++) {
    const wx = rand() * W;
    const wy = rand() * H;
    if (Math.hypot(wx - 1470, wy - 1230) < 1180) continue;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(215, 252, 255, 0.42)' : 'rgba(130, 228, 255, 0.28)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wx - 16, wy);
    ctx.quadraticCurveTo(wx - 8, wy - 8, wx, wy);
    ctx.quadraticCurveTo(wx + 8, wy - 8, wx + 16, wy);
    ctx.stroke();
  }

  // Decorative comic reef islets with thick ink outlines
  for (const [ix, iy, rx, ry, sd] of [
    [2340, 5790, 86, 46, 11],
    [3840, 5670, 76, 42, 12],
    [7380, 1770, 82, 48, 13],
    [8910, 1560, 88, 50, 14],
    [7290, 6240, 92, 52, 15],
    [720, 4290, 74, 44, 16],
  ]) {
    traceMiniIsland(ctx, ix, iy, rx + 26, ry + 18, sd);
    ctx.fillStyle = '#5ee8ff';
    ctx.fill();
    traceMiniIsland(ctx, ix, iy + 13, rx, ry, sd);
    ctx.fillStyle = '#754228';
    ctx.fill();
    strokeInk(ctx, 4.5);
    traceMiniIsland(ctx, ix, iy, rx, ry, sd);
    ctx.fillStyle = '#ffe399';
    ctx.fill();
    strokeInk(ctx, 4.5);
    traceMiniIsland(ctx, ix, iy - 2, rx * 0.7, ry * 0.7, sd);
    ctx.fillStyle = '#58bf4c';
    ctx.fill();
    strokeInk(ctx, 3.2);
  }

  paintLandmassBase(ctx, spec.mainland, { theme: 'grassland' });
  for (const isl of spec.islands || []) {
    paintLandmassBase(ctx, isl.pts, { crater: isl.crater || null, theme: isl.theme || 'ocean' });
  }

  const [mcx, mcy] = polyCenter(spec.mainland);
  ctx.save();
  traceSmoothPoly(ctx, spec.mainland, mcx, mcy, 0.958, 0);
  ctx.clip();

  for (const b of spec.biomes || []) {
    if (b.theme === 'ocean' || b.id === 'music' || b.id === 'space') continue;
    paintSoftBiome(ctx, b);
  }

  // Subtle cartoon grass-clump & ground-stipple accents across mainland
  for (let i = 0; i < 240; i++) {
    const gx = 820 + rand() * 6450;
    const gy = 720 + rand() * 4400;
    if (gx > 4450 && gy > 3500) continue;
    if (gx > 6100 && gy > 2150 && gy < 3380) continue;
    if (gx < 2750 && gy > 2280 && gy < 4020) continue;
    if (gx > 2500 && gx < 5200 && gy < 1750) continue;
    ctx.strokeStyle = '#2d823b';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 5, gy - 9);
    ctx.moveTo(gx + 6, gy);
    ctx.lineTo(gx + 9, gy - 10);
    ctx.stroke();
  }

  // Sketchbook graph-paper valley (comic notebook style!)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(1980, 3180, 1080, 810, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
  ctx.lineWidth = 2.5;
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
  ctx.strokeStyle = '#ff4d6d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(1380, 2310);
  ctx.lineTo(1380, 4050);
  ctx.stroke();
  ctx.restore();

  // Desert sand dune ink contour ridges
  ctx.strokeStyle = '#8c3d19';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    const dx = 2475 + rand() * 3525;
    const dy = 540 + rand() * 1170;
    ctx.beginPath();
    ctx.arc(dx, dy, 52 + rand() * 70, 0.35, 1.75);
    ctx.stroke();
  }

  // Metropolis City Avenue Grid (bold comic street blocks)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(5370, 4350, 1000, 700, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 224, 71, 0.28)';
  ctx.lineWidth = 3;
  for (let x = 4350; x <= 6390; x += 84) {
    ctx.beginPath();
    ctx.moveTo(x, 3600);
    ctx.lineTo(x, 5100);
    ctx.stroke();
  }
  for (let y = 3600; y <= 5100; y += 84) {
    ctx.beginPath();
    ctx.moveTo(4350, y);
    ctx.lineTo(6390, y);
    ctx.stroke();
  }
  ctx.restore();

  // Cyberpunk Neon Circuit Grid (East Cliff)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(6810, 2730, 760, 520, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.38)';
  ctx.lineWidth = 3;
  for (let x = 6030; x <= 7590; x += 68) {
    ctx.beginPath();
    ctx.moveTo(x, 2190);
    ctx.lineTo(x, 3270);
    ctx.stroke();
  }
  for (let y = 2190; y <= 3270; y += 68) {
    ctx.beginPath();
    ctx.moveTo(6030, y);
    ctx.lineTo(7590, y);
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

  // Winding 119 Hoenn River with bold comic ink banks!
  ctx.fillStyle = '#187ca8';
  ctx.beginPath();
  ctx.ellipse(5490, 1320, 92, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 5);
  ctx.fillStyle = '#4ad8f5';
  ctx.beginPath();
  ctx.ellipse(5490, 1320, 62, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(5490, 1350);
  ctx.bezierCurveTo(5160, 2280, 4410, 2490, 3870, 4380);
  ctx.strokeStyle = '#ffe399';
  ctx.lineWidth = 80;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 62;
  ctx.stroke();
  ctx.strokeStyle = '#1c8db8';
  ctx.lineWidth = 50;
  ctx.stroke();
  ctx.strokeStyle = '#4ee0fa';
  ctx.lineWidth = 28;
  ctx.stroke();
  ctx.strokeStyle = '#e0fcff';
  ctx.lineWidth = 6;
  ctx.setLineDash([22, 28]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  for (const road of spec.roads || []) {
    if (road.from[0] > 7650) continue;
    drawBlendedRoad(ctx, road);
  }

  // Inked cartoon tall-grass patches
  for (const g of spec.tallGrass || []) {
    ctx.fillStyle = '#257d3b';
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, g.rx, g.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 4);
    for (let k = 0; k < 22; k++) {
      const ang = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand());
      const gx = g.x + Math.cos(ang) * g.rx * 0.82 * rr;
      const gy = g.y + Math.sin(ang) * g.ry * 0.82 * rr;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx, gy + 7);
      ctx.lineTo(gx - 7, gy - 11);
      ctx.moveTo(gx, gy + 7);
      ctx.lineTo(gx + 7, gy - 11);
      ctx.stroke();
      ctx.strokeStyle = k % 2 === 0 ? '#52cf58' : '#9ef76a';
      ctx.lineWidth = 3.2;
      ctx.stroke();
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
    drawMountain(ctx, mx, my, sc);
  }

  // Spacious Mainland Flora + Quirky DrinkBox Props (mushrooms, rocks, crystals, wildflowers)
  const avoidSpots = [...(spec.portals || []), ...(spec.devices || []), ...(spec.secrets || [])];
  const flowerCols = ['#ff5da2', '#ffe047', '#4ce6ff', '#d68cff'];
  for (let i = 0; i < 420; i++) {
    const tx = 750 + rand() * 6600;
    const ty = 630 + rand() * 4650;
    let skip = false;
    for (const s of avoidSpots) {
      if (Math.hypot(tx - s.x, ty - s.y) < (s.radius || 96) + 215) {
        skip = true;
        break;
      }
    }
    if (skip) continue;
    if ((spec.tallGrass || []).some((g) => Math.hypot(tx - g.x, ty - g.y) < 150)) continue;
    if (tx > 4500 && ty > 3525) continue;
    if (tx > 6150 && ty > 2175 && ty < 3375) continue;
    if (tx < 2775 && ty > 2280 && ty < 4020) continue;

    const roll = rand();
    const sc = 0.85 + rand() * 0.32;
    if (tx > 2550 && tx < 5100 && ty < 1800) {
      if (roll < 0.34) drawTree(ctx, tx, ty, 'cactus', sc);
      else if (roll < 0.48) drawCartoonRock(ctx, tx, ty, sc * 0.9, 'desert');
    } else if (tx < 2700 && ty > 4050) {
      if (roll < 0.65) drawTree(ctx, tx, ty, 'pine', sc);
      else if (roll < 0.82) drawCartoonMushroom(ctx, tx, ty, '#c084fc', sc);
      else drawCalamityCrystal(ctx, tx, ty, sc * 0.9, '#e879f9');
    } else {
      if (roll < 0.56) drawTree(ctx, tx, ty, rand() < 0.28 ? 'pine' : 'oak', sc);
      else if (roll < 0.7) drawCartoonRock(ctx, tx, ty, sc * 0.85, 'stone');
      else if (roll < 0.82)
        drawCartoonMushroom(ctx, tx, ty, rand() < 0.5 ? '#ff3e6c' : '#ff9f1c', sc);
      else drawCartoonFlower(ctx, tx, ty, flowerCols[i % flowerCols.length], sc);
    }
  }

  // Quirky crooked RPG signposts near key road junctions
  for (const [sx, sy, fl] of [
    [4180, 3040, 1],
    [4780, 2600, -1],
    [3420, 2550, 1],
    [4520, 3880, -1],
    [5940, 2860, 1],
  ]) {
    drawCartoonSignpost(ctx, sx, sy, fl);
  }

  // Cartoon Windmill tower
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  ctx.ellipse(4716, 2740, 28, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.moveTo(4690, 2736);
  ctx.lineTo(4698, 2668);
  ctx.lineTo(4722, 2668);
  ctx.lineTo(4730, 2736);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4.2);
  ctx.fillStyle = '#ff4757';
  ctx.beginPath();
  ctx.arc(4710, 2668, 16, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4);

  // Secret Treehouse Base on 119 riverbank (5370, 1830)
  ctx.save();
  ctx.translate(5370, 1830);
  ctx.scale(0.85, 0.85);
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  ctx.ellipse(8, 26, 50, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a502c';
  ctx.beginPath();
  ctx.roundRect(-22, -10, 44, 36, 6);
  ctx.fill();
  strokeInk(ctx, 4.5);
  ctx.fillStyle = '#ffe552';
  ctx.beginPath();
  ctx.arc(0, 12, 11, Math.PI, 0);
  ctx.lineTo(11, 25);
  ctx.lineTo(-11, 25);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3.2);
  ctx.fillStyle = '#ff4757';
  ctx.beginPath();
  ctx.roundRect(-15, 27, 30, 9, 3);
  ctx.fill();
  strokeInk(ctx, 3);
  ctx.fillStyle = '#38b54c';
  ctx.beginPath();
  ctx.arc(-28, -16, 28, 0, Math.PI * 2);
  ctx.arc(28, -16, 28, 0, Math.PI * 2);
  ctx.arc(0, -32, 34, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 4.5);
  ctx.fillStyle = '#8cf25e';
  for (const [cx, cy, r] of [
    [-12, -34, 16],
    [14, -24, 13],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.restore();

  // Island Interiors (9600x6600)
  for (const isl of spec.islands || []) {
    const [icx, icy] = polyCenter(isl.pts);
    ctx.save();
    traceSmoothPoly(ctx, isl.pts, icx, icy, 0.955, 0);
    ctx.clip();
    if (isl.theme === 'cyberpunk') {
      ctx.strokeStyle = 'rgba(255, 62, 165, 0.36)';
      ctx.lineWidth = 3;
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
        if (road.from[0] > 7650) drawBlendedRoad(ctx, road);
      }
      if (stitchImages?.has('music')) {
        drawFeatheredStitchTile(
          ctx,
          spec.biomes.find((b) => b.id === 'music'),
          stitchImages.get('music'),
        );
      }
    } else if (isl.theme === 'city') {
      ctx.strokeStyle = 'rgba(255, 224, 71, 0.28)';
      ctx.lineWidth = 3;
      for (let x = 5250; x <= 7440; x += 68) {
        ctx.beginPath();
        ctx.moveTo(x, 3900);
        ctx.lineTo(x, 6030);
        ctx.stroke();
      }
      for (let y = 3900; y <= 6030; y += 68) {
        ctx.beginPath();
        ctx.moveTo(5250, y);
        ctx.lineTo(7440, y);
        ctx.stroke();
      }
    } else if (isl.theme === 'space') {
      for (let i = 0; i < 84; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#ff66d9' : '#38f5ff';
        ctx.beginPath();
        ctx.arc(1230 + rand() * 1050, 930 + rand() * 870, 2.5 + rand() * 2.4, 0, Math.PI * 2);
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

  // Inked cartoon streetlamps
  for (const [lx, ly] of LAMP_POSTS) {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(lx - 3.5, ly - 20, 7, 24, 2);
    ctx.fill();
    strokeInk(ctx, 2.6);
    ctx.fillStyle = '#252c4a';
    ctx.beginPath();
    ctx.roundRect(lx - 7, ly - 25, 14, 7, 3);
    ctx.fill();
    strokeInk(ctx, 2.6);
  }

  // Abandoned Ship (3090, 5910)
  ctx.save();
  ctx.translate(3090, 5910);
  ctx.rotate(-0.18);
  ctx.scale(0.85, 0.85);
  ctx.strokeStyle = '#a8f4ff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(0, 6, 62, 28, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#8c4a2b';
  ctx.beginPath();
  ctx.moveTo(-54, -10);
  ctx.lineTo(42, -16);
  ctx.lineTo(58, 2);
  ctx.lineTo(36, 18);
  ctx.lineTo(-46, 14);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4.5);
  ctx.fillStyle = '#f5ebd6';
  ctx.beginPath();
  ctx.roundRect(-20, -12, 32, 16, 3);
  ctx.fill();
  strokeInk(ctx, 3);
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(30, -34);
  strokeInk(ctx, 5);
  ctx.restore();

  // Sealed Braille Chamber (4560, 6060)
  traceMiniIsland(ctx, 4560, 6060, 72, 44, 95);
  ctx.fillStyle = '#5ee8ff';
  ctx.fill();
  traceMiniIsland(ctx, 4560, 6060, 54, 34, 95);
  ctx.fillStyle = '#7e8ba8';
  ctx.fill();
  strokeInk(ctx, 4.5);
  ctx.save();
  ctx.translate(4560, 6060);
  ctx.scale(0.85, 0.85);
  ctx.fillStyle = '#4f5a78';
  ctx.beginPath();
  ctx.arc(0, -6, 32, Math.PI, 0);
  ctx.lineTo(32, 20);
  ctx.lineTo(-32, 20);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4.5);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(0, 4, 16, Math.PI, 0);
  ctx.lineTo(16, 20);
  ctx.lineTo(-16, 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#38f5ff';
  for (const [bx, by] of [
    [-10, -18],
    [0, -18],
    [10, -18],
    [-10, -10],
    [0, -10],
    [10, -10],
  ]) {
    ctx.beginPath();
    ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Cracked Sky Pillar (8760, 5880)
  traceMiniIsland(ctx, 8760, 5880, 68, 44, 91);
  ctx.fillStyle = '#5ee8ff';
  ctx.fill();
  traceMiniIsland(ctx, 8760, 5880, 50, 32, 91);
  ctx.fillStyle = '#9aa6bf';
  ctx.fill();
  strokeInk(ctx, 4.5);
  ctx.fillStyle = '#586585';
  ctx.beginPath();
  ctx.roundRect(8740, 5832, 40, 52, 4);
  ctx.fill();
  strokeInk(ctx, 4.2);
  ctx.fillStyle = '#7c8aa8';
  ctx.beginPath();
  ctx.roundRect(8746, 5810, 28, 28, 4);
  ctx.fill();
  strokeInk(ctx, 4);
  ctx.fillStyle = '#2ef2a4';
  ctx.beginPath();
  ctx.arc(8760, 5810, 13, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 3.5);

  // Shoal Shell Cove (8130, 1110)
  traceMiniIsland(ctx, 8130, 1110, 68, 44, 92);
  ctx.fillStyle = '#8ef0ff';
  ctx.fill();
  traceMiniIsland(ctx, 8130, 1110, 50, 32, 92);
  ctx.fillStyle = '#fff0c7';
  ctx.fill();
  strokeInk(ctx, 4.5);
  for (const [c, sx, sy] of [
    ['#ff5da2', 8114, 1104],
    ['#38f5ff', 8144, 1100],
    ['#d87aff', 8134, 1122],
  ]) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(sx, sy, 7, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2.8);
  }
  ctx.fillStyle = '#c47b3b';
  ctx.beginPath();
  ctx.roundRect(8121, 1107, 16, 11, 2);
  ctx.fill();
  strokeInk(ctx, 2.8);

  // 4 Corner Expansion Islands wrapped in chunky cartoon clouds!
  const expSeeds = [71, 72, 73, 74];
  (spec.expansions || []).forEach((z, idx) => {
    traceMiniIsland(ctx, z.x, z.y, 122, 82, expSeeds[idx % 4]);
    ctx.fillStyle = z.theme === 'space' ? 'rgba(217, 70, 239, 0.28)' : '#4fd8f2';
    ctx.fill();
    traceMiniIsland(ctx, z.x, z.y, 92, 64, expSeeds[idx % 4]);
    ctx.fillStyle = z.theme === 'space' ? '#2c175e' : '#4a5578';
    ctx.fill();
    strokeInk(ctx, 5);
    ctx.fillStyle = '#f8fafc';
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
      strokeInk(ctx, 3.6);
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
    const cols = ['#ffe047', '#ff3e6c', '#38f5ff', '#5eff8a', '#ff66d9', '#ff922b'];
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
    shockwaves.push({ x, y, r: 16, maxR: 230, col: '#ff3ea5', life: 0.9, maxLife: 0.9 });
    shockwaves.push({ x, y, r: 8, maxR: 170, col: '#00e5ff', life: 0.75, maxLife: 0.75 });
    const notes = ['♪', '♫', '♬'];
    for (let i = 0; i < 8; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 60,
        y: y - 12,
        vx: (Math.random() - 0.5) * 56,
        vy: -60 - Math.random() * 52,
        life: 1.2,
        maxLife: 1.2,
        col: i % 2 ? '#ff5da2' : '#ffe047',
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
        col: '#7ef25a',
        sz: 5,
        grav: 96,
      });
    }
  }

  function spawnWarpBurst(x, y, col = '#38f5ff') {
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
    ctx.fillStyle = OCEAN_BG;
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

    // Cartoon Waterfall into 119 River (5490, 1260)
    ctx.fillStyle = '#5ee8ff';
    ctx.beginPath();
    ctx.roundRect(5478, 1254, 24, 66, 4);
    ctx.fill();
    strokeInk(ctx, 3.5);
    ctx.fillStyle = '#ffffff';
    for (let w = 0; w < 4; w++) {
      ctx.fillRect(5482 + (w % 2) * 9, 1258 + ((animT * 48 + w * 14) % 58), 6, 9);
    }

    // Cartoon Windmill blades (4710, 2668)
    ctx.save();
    ctx.translate(4710, 2668);
    ctx.rotate(animT * 1.1);
    for (let b = 0; b < 4; b++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#fff5dc';
      ctx.beginPath();
      ctx.roundRect(2, 8, 12, 28, 3);
      ctx.fill();
      strokeInk(ctx, 2.8);
      ctx.fillStyle = '#8a502c';
      ctx.fillRect(-2.5, 0, 5, 40);
      strokeInk(ctx, 2.2);
    }
    ctx.fillStyle = '#ffe047';
    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2.8);
    ctx.restore();

    // Cruising Cartoon Sailboats
    for (const bt of [
      { cx: 2370, cy: 5790, rx: 160, ry: 54, sp: 0.28, ph: 0 },
      { cx: 7290, cy: 3570, rx: 140, ry: 74, sp: -0.22, ph: 1.8 },
    ]) {
      const bx = bt.cx + Math.cos(animT * bt.sp + bt.ph) * bt.rx;
      const by = bt.cy + Math.sin(animT * bt.sp + bt.ph) * bt.ry;
      ctx.save();
      ctx.translate(bx, by);
      ctx.strokeStyle = '#b5f5ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 9, 23, 7.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#a85a2e';
      ctx.beginPath();
      ctx.moveTo(-17, 0);
      ctx.lineTo(17, 0);
      ctx.lineTo(11, 10);
      ctx.lineTo(-11, 10);
      ctx.closePath();
      ctx.fill();
      strokeInk(ctx, 3.2);
      ctx.fillStyle = '#fff9ed';
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(16, -2);
      ctx.lineTo(0, -2);
      ctx.closePath();
      ctx.fill();
      strokeInk(ctx, 3);
      ctx.restore();
    }

    if (lampsOn) {
      for (const [lx, ly] of LAMP_POSTS) {
        const lg = ctx.createRadialGradient(lx, ly - 22, 2, lx, ly - 22, 30);
        lg.addColorStop(0, 'rgba(255, 229, 82, 0.85)');
        lg.addColorStop(1, 'rgba(255, 229, 82, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly - 22, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe552';
        ctx.beginPath();
        ctx.arc(lx, ly - 22, 5, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 2.2);
      }
    }

    // Lighthouse beam (1380, 5860)
    ctx.save();
    ctx.translate(1380, 5860);
    ctx.rotate(animT * 0.85);
    const lhg = ctx.createLinearGradient(0, 0, 260, 0);
    lhg.addColorStop(0, 'rgba(255, 229, 82, 0.52)');
    lhg.addColorStop(1, 'rgba(255, 229, 82, 0)');
    ctx.fillStyle = lhg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 260, -0.22, 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Cyber Radar sweep (6810, 2730)
    ctx.save();
    ctx.translate(6810, 2730);
    ctx.rotate(animT * 1.6);
    const rdg = ctx.createLinearGradient(0, 0, 120, 0);
    rdg.addColorStop(0, 'rgba(0, 229, 255, 0.5)');
    rdg.addColorStop(1, 'rgba(0, 229, 255, 0)');
    ctx.fillStyle = rdg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 120, -0.35, 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Shimmering Mirage Island (9090, 4890)
    const mirageAlpha = 0.45 + 0.5 * (0.5 + 0.5 * Math.sin(animT * 1.15));
    ctx.save();
    ctx.globalAlpha = mirageAlpha;
    traceMiniIsland(ctx, 9090, 4890, 62, 40, 93);
    ctx.fillStyle = '#75ffca';
    ctx.fill();
    traceMiniIsland(ctx, 9090, 4890, 46, 28, 93);
    ctx.fillStyle = '#c2ffdf';
    ctx.fill();
    strokeInk(ctx, 4);
    ctx.fillStyle = '#8a502c';
    ctx.fillRect(9086, 4878, 8, 18);
    ctx.fillStyle = '#2ef29a';
    ctx.beginPath();
    ctx.arc(9090, 4870, 16, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3.2);
    ctx.fillStyle = '#ffe047';
    ctx.beginPath();
    ctx.arc(9084, 4868, 4.5, 0, Math.PI * 2);
    ctx.arc(9096, 4874, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Interactive Devices (chunky comic-inked!)
    for (const d of spec.devices || []) {
      ctx.save();
      ctx.translate(d.x, d.y);
      if (d.type === 'boost') {
        ctx.rotate(d.dir || 0);
        ctx.fillStyle = '#1f1638';
        ctx.beginPath();
        ctx.roundRect(-34, -23, 68, 46, 10);
        ctx.fill();
        strokeInk(ctx, 4.5);
        ctx.strokeStyle = d.accent;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.roundRect(-28, -17, 56, 34, 7);
        ctx.stroke();
        for (let c = -1; c <= 1; c++) {
          const on = Math.floor(animT * 7 - c) % 3 === 0;
          ctx.strokeStyle = on ? '#ffffff' : d.accent;
          ctx.lineWidth = 5.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(c * 16 - 6, -11);
          ctx.lineTo(c * 16 + 6, 0);
          ctx.lineTo(c * 16 - 6, 11);
          ctx.stroke();
        }
      } else if (d.type === 'warp') {
        const spin = animT * 2.2;
        ctx.fillStyle = '#1b1138';
        ctx.beginPath();
        ctx.arc(0, 0, 36, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 4.5);
        ctx.fillStyle = d.accent;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 18, spin, spin + 4.3);
        ctx.stroke();
      } else if (d.type === 'firework') {
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.ellipse(0, 8, 25, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 4);
        ctx.fillStyle = '#ff3855';
        ctx.beginPath();
        ctx.roundRect(-11, -22, 22, 30, 4);
        ctx.fill();
        strokeInk(ctx, 4);
        ctx.fillStyle = '#ffe047';
        ctx.beginPath();
        ctx.roundRect(-13, -24, 26, 7, 3);
        ctx.fill();
        strokeInk(ctx, 3);
        ctx.fillStyle = '#fff59d';
        ctx.beginPath();
        ctx.arc(0, -29, 5.5 + Math.sin(animT * 9) * 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'lever') {
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.roundRect(-18, -5, 36, 18, 4);
        ctx.fill();
        strokeInk(ctx, 3.8);
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(lampsOn ? 16 : -16, -22);
        strokeInk(ctx, 7);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.fillStyle = lampsOn ? '#ffe047' : '#ff3855';
        ctx.beginPath();
        ctx.arc(lampsOn ? 16 : -16, -22, 9, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 3.4);
      } else if (d.type === 'beat') {
        const p = 0.5 + 0.5 * Math.sin(animT * 6);
        ctx.fillStyle = '#24144a';
        ctx.beginPath();
        ctx.arc(0, 0, 32, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 4.5);
        ctx.strokeStyle = '#ff3ea5';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#00e5ff';
        ctx.beginPath();
        ctx.arc(0, 0, 10 + p * 8, 0, Math.PI * 2);
        ctx.fill();
        strokeInk(ctx, 2.8);
      }
      ctx.restore();
    }

    // Active room pulsing ring
    const pulse = 0.5 + 0.5 * Math.sin(animT * 4);
    for (const p of spec.portals || []) {
      const count = (p.gameType && activeRoomsByType[p.gameType]) || 0;
      if (count > 0) {
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 6;
        ctx.globalAlpha = 0.45 + 0.45 * pulse;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (p.radius || 84) * 0.78 + pulse * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // Sparkling comic 4-point secret stars
    for (let i = 0; i < (spec.secrets || []).length; i++) {
      const s = spec.secrets[i];
      const sp = 0.45 + 0.55 * Math.sin(animT * 3.2 + i * 1.3);
      ctx.save();
      ctx.translate(s.x + 32, s.y - 32);
      ctx.fillStyle = discoveredSecrets.has(s.id) ? '#ffe047' : s.accent;
      ctx.globalAlpha = 0.65 + 0.35 * sp;
      const sz = 8 + sp * 5.5;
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
      ctx.fillStyle = 'rgba(18, 12, 42, 0.24)';
      ctx.fillRect(camera.camX, camera.camY, camera.visWorldW, camera.visWorldH);
    }

    // Comic-Book Inked Nameplate Badges (Nobody Saves the World UI style!)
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
      ctx.font = '900 15px system-ui, sans-serif';
      const tw = ctx.measureText(lbl).width;
      const pw = tw + 20;
      const ph = 26;
      const ny = p.y + (p.radius || 84) * 0.62 + 16;
      // Hard comic drop shadow
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(p.x - pw / 2 + 3, ny - ph / 2 + 4, pw, ph, 8);
      ctx.fill();
      // Badge body
      ctx.fillStyle = rooms > 0 ? '#301b52' : '#1e1538';
      ctx.beginPath();
      ctx.roundRect(p.x - pw / 2, ny - ph / 2, pw, ph, 8);
      ctx.fill();
      ctx.strokeStyle = rooms > 0 ? '#ffe047' : p.accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#fff9e6';
      ctx.fillText(lbl, p.x, ny + 1);
    }

    for (const s of spec.secrets || []) {
      if (Math.hypot(s.x - camCenterX, s.y - camCenterY) > 720) continue;
      const txt = `✦ ${s.label}`;
      ctx.font = '900 15px system-ui, sans-serif';
      const tw = ctx.measureText(txt).width;
      const pw = tw + 18;
      const ph = 25;
      const ny = s.y + 52;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(s.x - pw / 2 + 3, ny - ph / 2 + 4, pw, ph, 8);
      ctx.fill();
      ctx.fillStyle = '#153830';
      ctx.beginPath();
      ctx.roundRect(s.x - pw / 2, ny - ph / 2, pw, ph, 8);
      ctx.fill();
      ctx.strokeStyle = discoveredSecrets.has(s.id) ? '#ffe047' : s.accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = discoveredSecrets.has(s.id) ? '#fff59d' : '#a7ffeb';
      ctx.fillText(txt, s.x, ny + 1);
    }

    for (const d of spec.devices || []) {
      if (Math.hypot(d.x - camCenterX, d.y - camCenterY) > 540) continue;
      const txt = `${d.icon || '⚙️'} ${d.label}`;
      ctx.font = '900 14px system-ui, sans-serif';
      const tw = ctx.measureText(txt).width;
      const pw = tw + 18;
      const ph = 24;
      const ny = d.y + 44;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(d.x - pw / 2 + 3, ny - ph / 2 + 3, pw, ph, 7);
      ctx.fill();
      ctx.fillStyle = '#2b1648';
      ctx.beginPath();
      ctx.roundRect(d.x - pw / 2, ny - ph / 2, pw, ph, 7);
      ctx.fill();
      ctx.strokeStyle = d.accent;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.fillStyle = '#ffe552';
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
    ctx.fillStyle = OCEAN_BG;
    ctx.fillRect(0, 0, w, h);
    const thumb = getMinimapCanvas(w, h);
    if (thumb) ctx.drawImage(thumb, 0, 0, w, h);
    const sx = w / spec.world.width;
    const sy = h / spec.world.height;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
    for (const p of spec.portals || []) {
      const count = (p.gameType && activeRoomsByType[p.gameType]) || 0;
      if (count > 0) {
        ctx.strokeStyle = '#ffe047';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p.x * sx, p.y * sy, 3.2 + pulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (const s of spec.secrets || []) {
      if (!discoveredSecrets.has(s.id)) continue;
      ctx.fillStyle = '#5eff8a';
      ctx.beginPath();
      ctx.arc(s.x * sx, s.y * sy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const v of visitors) {
      const isSelf = v.id === selfId;
      ctx.fillStyle = isSelf ? '#ffe047' : '#38f5ff';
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
      ctx.strokeStyle = '#ffffff';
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
    spawnFireworks,
    spawnBeatWave,
    spawnGrassRustle,
    spawnWarpBurst,
    destroy,
  };
}
