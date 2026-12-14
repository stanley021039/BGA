// Unified 32-bit Cozy Indie RPG Pixel Art Tileset & Sprite Bakery (Stardew Valley x Eastward)
// Every tile, tree, prop, plaza, and landmark building is baked on a consistent low-res pixel grid
// (1 art pixel = 3x3 world pixels) and drawn with imageSmoothingEnabled = false so the ENTIRE
// 9600x6600 continent shares one seamless, hand-crafted 32-bit pixel aesthetic with zero seams.

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) ctx.imageSmoothingEnabled = false;
  return { canvas: c, ctx };
}

// Crisp integer pixel primitives (warm dark-brown/indigo pixel outline — never harsh pure black!)
const PX_OUTLINE = '#261e1b';
const PX_OUTLINE_COOL = '#18182a';

function px(ctx, x, y, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function pxBox(ctx, x, y, w, h, fill, border = PX_OUTLINE, hi = null, shade = null) {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  px(ctx, x, y, w, h, border);
  px(ctx, x + 1, y + 1, Math.max(0, w - 2), Math.max(0, h - 2), fill);
  if (hi && w > 3 && h > 3) px(ctx, x + 1, y + 1, w - 2, 1, hi);
  if (shade && w > 3 && h > 3) px(ctx, x + 1, y + h - 2, w - 2, 1, shade);
}

function pxEllipse(ctx, cx, cy, rx, ry, col) {
  ctx.fillStyle = col;
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) ctx.fillRect(x, y, 1, 1);
    }
  }
}

function pxRoofShingles(ctx, x, y, w, h, cols, border = PX_OUTLINE) {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  pxBox(ctx, x, y, w, h, cols[1], border, cols[0], cols[2]);
  for (let ry = y + 2; ry < y + h - 2; ry += 3) {
    const off = ((ry - y) / 3) % 2 ? 2 : 0;
    for (let rx = x + 2 + off; rx < x + w - 3; rx += 4) {
      px(ctx, rx, ry, 3, 2, cols[0]);
      px(ctx, rx, ry + 2, 3, 1, cols[2]);
    }
  }
}

function pxTimberWall(
  ctx,
  x,
  y,
  w,
  h,
  wallCol = '#e6d4b2',
  beamCol = '#6e472d',
  shadeCol = '#c4ae88',
) {
  pxBox(ctx, x, y, w, h, wallCol, PX_OUTLINE, '#f4e6c8', shadeCol);
  px(ctx, x + 1, y + 1, 2, h - 2, beamCol);
  px(ctx, x + w - 3, y + 1, 2, h - 2, beamCol);
  px(ctx, x + 1, y + 1, w - 2, 2, beamCol);
  px(ctx, x + 1, y + Math.floor(h * 0.55), w - 2, 1, beamCol);
}

function pxStoneWall(
  ctx,
  x,
  y,
  w,
  h,
  base = '#b5a793',
  hi = '#cfc2ad',
  dark = '#807465',
  seed = 7,
) {
  const rand = mulberry32(seed);
  pxBox(ctx, x, y, w, h, dark, PX_OUTLINE);
  for (let ry = y + 1; ry < y + h - 2; ry += 4) {
    const off = ((ry - y) / 4) % 2 ? 3 : 0;
    for (let rx = x + 1 + off; rx < x + w - 2; rx += 6) {
      const bw = Math.min(5, x + w - 1 - rx);
      const bh = Math.min(3, y + h - 1 - ry);
      if (bw <= 0 || bh <= 0) continue;
      const col = rand() < 0.35 ? hi : base;
      px(ctx, rx, ry, bw, bh, col);
      px(ctx, rx, ry, bw, 1, hi);
    }
  }
}

function pxGlowWindow(
  ctx,
  x,
  y,
  w = 6,
  h = 7,
  frame = '#593b28',
  glow = '#ffdf75',
  core = '#fff5c2',
) {
  pxBox(ctx, x, y, w, h, glow, frame);
  if (w >= 5 && h >= 5) {
    px(ctx, x + 2, y + 2, w - 4, h - 4, core);
    px(ctx, x + Math.floor(w / 2), y + 1, 1, h - 2, frame);
    px(ctx, x + 1, y + Math.floor(h / 2), w - 2, 1, frame);
  }
}

function pxDoor(ctx, x, y, w = 8, h = 11, fill = '#7d4d2c', frame = '#3b2416') {
  pxBox(ctx, x, y, w, h, fill, frame, '#9c643b', '#52311b');
  px(ctx, x + Math.floor(w / 2), y + 1, 1, h - 2, '#5a351d');
  px(ctx, x + w - 3, y + Math.floor(h / 2), 1, 1, '#f5d061');
}

function pxLantern(ctx, x, y, glowCol = '#ffdf78') {
  px(ctx, x - 1, y - 8, 3, 2, '#3a2c26');
  px(ctx, x, y - 6, 1, 7, '#4d3d35');
  px(ctx, x - 1, y - 6, 3, 3, glowCol);
  px(ctx, x, y - 5, 1, 1, '#fff9db');
}

function pxFlag(ctx, x, y, col, h = 10) {
  px(ctx, x, y - h, 1, h, '#4f3a2c');
  px(ctx, x, y - h - 1, 1, 1, '#f2c94c');
  px(ctx, x + 1, y - h + 1, 6, 4, col);
  px(ctx, x + 7, y - h + 2, 2, 2, col);
  px(ctx, x + 1, y - h + 1, 5, 1, 'rgba(255,255,255,0.28)');
}

// =========================================================================
// 1. SEAMLESS 32-BIT PIXEL TERRAIN PATTERNS (Stardew x Eastward warm palette)
// =========================================================================
const patternCache = new Map();

export function getPixelTerrainPattern(ctx, kind) {
  if (!ctx?.createPattern || typeof document === 'undefined') return null;
  const cached = patternCache.get(kind);
  if (cached) return cached;

  const grid = 48;
  const scale = 3;
  const low = makeCanvas(grid, grid);
  if (!low?.ctx) return null;
  const l = low.ctx;
  const rand = mulberry32(hashStr('px-terrain-' + kind));

  if (kind === 'grass') {
    px(l, 0, 0, grid, grid, '#64853f');
    for (let i = 0; i < 16; i++) {
      pxEllipse(
        l,
        rand() * grid,
        rand() * grid,
        3 + rand() * 5,
        2 + rand() * 4,
        rand() < 0.55 ? '#729446' : '#577736',
      );
    }
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        const r = rand();
        if (r < 0.08) px(l, x, y, 1, 1, '#7fa14f');
        else if (r < 0.14) px(l, x, y, 1, 1, '#4f6e31');
      }
    }
    for (let i = 0; i < 18; i++) {
      const tx = Math.floor(rand() * (grid - 4)) + 1;
      const ty = Math.floor(rand() * (grid - 4)) + 2;
      px(l, tx, ty, 3, 1, '#45612a');
      px(l, tx, ty - 1, 1, 1, '#8fb059');
      px(l, tx + 2, ty - 2, 1, 2, '#99ba60');
    }
    for (let i = 0; i < 4; i++) {
      const fx = Math.floor(rand() * (grid - 4)) + 2;
      const fy = Math.floor(rand() * (grid - 4)) + 2;
      px(l, fx, fy + 1, 1, 1, '#3f5b26');
      px(l, fx, fy, 1, 1, i % 2 === 0 ? '#f0d574' : '#f7f1d5');
    }
  } else if (kind === 'forest') {
    px(l, 0, 0, grid, grid, '#3f6338');
    for (let i = 0; i < 14; i++) {
      pxEllipse(
        l,
        rand() * grid,
        rand() * grid,
        4 + rand() * 4,
        3 + rand() * 3,
        rand() < 0.5 ? '#4c7541' : '#33522e',
      );
    }
    for (let i = 0; i < 14; i++) {
      const tx = Math.floor(rand() * (grid - 3)) + 1;
      const ty = Math.floor(rand() * (grid - 3)) + 1;
      px(l, tx, ty, 2, 1, '#263e23');
      px(l, tx + 1, ty - 1, 1, 1, '#689452');
    }
  } else if (kind === 'desert') {
    px(l, 0, 0, grid, grid, '#cc9156');
    for (let i = 0; i < 12; i++) {
      pxEllipse(
        l,
        rand() * grid,
        rand() * grid,
        5 + rand() * 6,
        2 + rand() * 2,
        rand() < 0.5 ? '#dba265' : '#ba7e46',
      );
    }
    for (let y = 3; y < grid; y += 8) {
      const rx = Math.floor(rand() * 28);
      px(l, rx, y, 8, 1, '#e3b074');
      px(l, rx + 1, y + 1, 7, 1, '#b3753f');
    }
    for (let i = 0; i < 10; i++) {
      px(l, Math.floor(rand() * grid), Math.floor(rand() * grid), 2, 1, '#9c6334');
    }
  } else if (kind === 'cobble') {
    px(l, 0, 0, grid, grid, '#7d6a52');
    const tones = ['#bca584', '#ad9675', '#cbb694', '#a0896a', '#c4af8d'];
    for (let row = 0; row < 8; row++) {
      const y = row * 6;
      const off = row % 2 ? 4 : 0;
      for (let col = -1; col < 7; col++) {
        const x = col * 8 + off;
        const c = tones[Math.floor(rand() * tones.length)];
        px(l, x + 1, y + 1, 6, 4, c);
        px(l, x + 1, y + 1, 6, 1, '#dfd0b4');
        px(l, x + 1, y + 4, 6, 1, '#8c775c');
      }
    }
  } else if (kind === 'city') {
    px(l, 0, 0, grid, grid, '#465060');
    const tones = ['#5a6578', '#525c6e', '#657185', '#4c5666'];
    for (let row = 0; row < 8; row++) {
      const y = row * 6;
      const off = row % 2 ? 6 : 0;
      for (let col = -1; col < 5; col++) {
        const x = col * 12 + off;
        px(l, x + 1, y + 1, 10, 4, tones[Math.floor(rand() * tones.length)]);
        px(l, x + 1, y + 1, 10, 1, '#79869c');
      }
    }
  } else if (kind === 'cyberpunk') {
    px(l, 0, 0, grid, grid, '#1a1830');
    for (let y = 0; y < grid; y += 12) {
      for (let x = 0; x < grid; x += 12) {
        px(l, x + 1, y + 1, 10, 10, '#23203d');
        px(l, x + 1, y + 1, 10, 1, '#2f2b52');
      }
    }
    px(l, 0, 23, grid, 1, 'rgba(66, 224, 235, 0.25)');
    px(l, 23, 0, 1, grid, 'rgba(235, 86, 198, 0.22)');
    px(l, 23, 23, 2, 2, '#5ce6f0');
  } else if (kind === 'water') {
    px(l, 0, 0, grid, grid, '#215f6e');
    for (let y = 0; y < grid; y += 6) {
      const rx = Math.floor(rand() * 34);
      px(l, rx, y, 10, 2, '#2a6f7f');
      px(l, rx + 2, y, 5, 1, '#4d98a3');
    }
    for (let i = 0; i < 8; i++) {
      const sx = Math.floor(rand() * (grid - 4));
      const sy = Math.floor(rand() * grid);
      px(l, sx, sy, 3, 1, '#7bc4c9');
    }
  } else if (kind === 'space') {
    px(l, 0, 0, grid, grid, '#1a1538');
    for (let i = 0; i < 18; i++) {
      const sx = Math.floor(rand() * grid);
      const sy = Math.floor(rand() * grid);
      px(l, sx, sy, 1, 1, i % 4 === 0 ? '#e3c7ff' : '#8578ba');
    }
  }

  const hi = makeCanvas(grid * scale, grid * scale);
  if (!hi?.ctx) return null;
  hi.ctx.imageSmoothingEnabled = false;
  hi.ctx.drawImage(low.canvas, 0, 0, grid * scale, grid * scale);
  const pat = ctx.createPattern(hi.canvas, 'repeat');
  if (pat) patternCache.set(kind, pat);
  return pat;
}

// =========================================================================
// 2. PRE-BAKED 32-BIT PIXEL FLORA & PROPS (Stardew x Eastward trees, rocks, bushes)
// =========================================================================
const propSpriteCache = new Map();

export function getPixelPropSprite(kind) {
  if (typeof document === 'undefined') return null;
  if (propSpriteCache.has(kind)) return propSpriteCache.get(kind);

  let sprite = null;
  if (kind === 'oak' || kind === 'autumnOak') {
    const w = 44;
    const h = 52;
    const c = makeCanvas(w, h);
    if (!c?.ctx) return null;
    const g = c.ctx;
    const isAutumn = kind === 'autumnOak';
    const cDark = isAutumn ? '#5c3318' : '#264226';
    const cMid = isAutumn ? '#9c5620' : '#3f6b32';
    const cMain = isAutumn ? '#c97e2a' : '#5e8c3d';
    const cHi = isAutumn ? '#ebb044' : '#8cb34c';
    const cTop = isAutumn ? '#f7d26a' : '#b2cf63';

    pxEllipse(g, 22, 46, 15, 5, 'rgba(20, 28, 20, 0.38)');
    pxBox(g, 18, 32, 8, 14, '#6e492f', PX_OUTLINE, '#8c6140', '#4a301e');
    px(g, 16, 43, 3, 3, '#5c3c26');
    px(g, 25, 43, 3, 3, '#4a301e');
    px(g, 20, 34, 2, 9, '#8c6140');
    const puffs = [
      [14, 27, 10, 8],
      [30, 27, 10, 8],
      [22, 30, 12, 8],
      [15, 19, 10, 9],
      [29, 19, 10, 9],
      [22, 14, 12, 10],
    ];
    for (const [cx, cy, rx, ry] of puffs) pxEllipse(g, cx, cy, rx + 1, ry + 1, cDark);
    for (const [cx, cy, rx, ry] of puffs) pxEllipse(g, cx, cy, rx, ry, cMid);
    for (const [cx, cy, rx, ry] of puffs) pxEllipse(g, cx - 1, cy - 2, rx - 1, ry - 2, cMain);
    for (const [cx, cy, rx, ry] of puffs.slice(3))
      pxEllipse(g, cx - 2, cy - 3, rx - 3, ry - 3, cHi);
    pxEllipse(g, 20, 10, 6, 4, cTop);
    pxEllipse(g, 12, 16, 4, 3, cTop);
    pxEllipse(g, 28, 15, 4, 3, cHi);
    const rand = mulberry32(isAutumn ? 99 : 42);
    for (let i = 0; i < 24; i++) {
      const lx = 10 + Math.floor(rand() * 24);
      const ly = 8 + Math.floor(rand() * 20);
      px(g, lx, ly, 2, 1, rand() < 0.5 ? cTop : cDark);
    }
    sprite = { canvas: c.canvas, w: w * 3, h: h * 3, anchorX: 22 * 3, anchorY: 45 * 3 };
  } else if (kind === 'pine') {
    const w = 38;
    const h = 56;
    const c = makeCanvas(w, h);
    if (!c?.ctx) return null;
    const g = c.ctx;
    pxEllipse(g, 19, 50, 13, 4, 'rgba(18, 28, 22, 0.38)');
    pxBox(g, 16, 39, 6, 11, '#5e3d28', PX_OUTLINE, '#7d5438', '#40291a');
    const tiers = [
      { y: 34, w: 30, h: 10 },
      { y: 24, w: 26, h: 11 },
      { y: 15, w: 20, h: 10 },
      { y: 6, w: 12, h: 10 },
    ];
    for (const t of tiers) {
      for (let r = 0; r < t.h; r++) {
        const span = Math.max(2, Math.round((t.w * (r + 2)) / (t.h + 1)));
        const x0 = Math.round(19 - span / 2);
        px(g, x0 - 1, t.y + r, span + 2, 1, '#1d3324');
        px(g, x0, t.y + r, span, 1, r < 3 ? '#5e8c48' : r < 6 ? '#3d6639' : '#29482c');
        if (r < 5) px(g, x0 + 1, t.y + r, Math.max(1, Math.floor(span * 0.45)), 1, '#79a653');
      }
    }
    sprite = { canvas: c.canvas, w: w * 3, h: h * 3, anchorX: 19 * 3, anchorY: 50 * 3 };
  } else if (kind === 'cactus') {
    const w = 24;
    const h = 34;
    const c = makeCanvas(w, h);
    if (!c?.ctx) return null;
    const g = c.ctx;
    pxEllipse(g, 12, 30, 8, 3, 'rgba(42, 26, 14, 0.35)');
    pxBox(g, 9, 7, 6, 23, '#4c803d', PX_OUTLINE, '#75ad50', '#33592a');
    pxBox(g, 3, 13, 6, 4, '#4c803d', PX_OUTLINE, '#75ad50');
    pxBox(g, 3, 9, 4, 7, '#4c803d', PX_OUTLINE, '#75ad50');
    pxBox(g, 15, 15, 6, 4, '#4c803d', PX_OUTLINE, '#75ad50');
    pxBox(g, 17, 10, 4, 8, '#4c803d', PX_OUTLINE, '#75ad50');
    px(g, 11, 5, 2, 2, '#e85872');
    sprite = { canvas: c.canvas, w: w * 3, h: h * 3, anchorX: 12 * 3, anchorY: 30 * 3 };
  } else if (kind === 'bush') {
    const w = 24;
    const h = 18;
    const c = makeCanvas(w, h);
    if (!c?.ctx) return null;
    const g = c.ctx;
    pxEllipse(g, 12, 14, 10, 4, 'rgba(20, 30, 20, 0.34)');
    pxEllipse(g, 12, 10, 10, 7, '#254224');
    pxEllipse(g, 12, 9, 9, 6, '#467336');
    pxEllipse(g, 10, 7, 6, 4, '#6e9c46');
    px(g, 8, 7, 2, 2, '#f0d26c');
    px(g, 15, 9, 2, 2, '#e8788a');
    sprite = { canvas: c.canvas, w: w * 3, h: h * 3, anchorX: 12 * 3, anchorY: 14 * 3 };
  } else if (kind === 'rock') {
    const w = 22;
    const h = 16;
    const c = makeCanvas(w, h);
    if (!c?.ctx) return null;
    const g = c.ctx;
    pxEllipse(g, 11, 13, 9, 3, 'rgba(22, 22, 20, 0.34)');
    pxEllipse(g, 11, 9, 8, 6, '#454340');
    pxEllipse(g, 11, 8, 7, 5, '#7c7870');
    pxEllipse(g, 9, 6, 4, 3, '#a8a296');
    px(g, 14, 10, 3, 2, '#5a7d41');
    sprite = { canvas: c.canvas, w: w * 3, h: h * 3, anchorX: 11 * 3, anchorY: 13 * 3 };
  } else if (kind === 'mountain') {
    const w = 52;
    const h = 42;
    const c = makeCanvas(w, h);
    if (!c?.ctx) return null;
    const g = c.ctx;
    pxEllipse(g, 26, 36, 22, 6, 'rgba(24, 18, 14, 0.36)');
    for (let row = 0; row < 28; row++) {
      const span = Math.max(4, Math.round(row * 1.55 + 4));
      const x0 = Math.round(26 - span / 2);
      const y = 7 + row;
      px(g, x0 - 1, y, span + 2, 1, PX_OUTLINE);
      const mid = Math.round(26 + (row % 3) - 1);
      px(g, x0, y, Math.max(1, mid - x0), 1, row < 7 ? '#f2ece1' : '#ba8e62');
      px(g, mid, y, Math.max(1, x0 + span - mid), 1, row < 7 ? '#cfc6b8' : '#855d3e');
      if (row >= 7 && row % 4 === 0) {
        px(g, x0 + 2, y, Math.max(1, Math.floor(span * 0.3)), 1, '#d9b082');
      }
    }
    sprite = { canvas: c.canvas, w: w * 3, h: h * 3, anchorX: 26 * 3, anchorY: 36 * 3 };
  }

  if (sprite) propSpriteCache.set(kind, sprite);
  return sprite;
}

// =========================================================================
// 3. CENTRAL 302 STARLIGHT PLAZA FOUNTAIN PIXEL CENTERPIECE (100% transparent!)
// =========================================================================
let fountainSpriteCache = null;

export function getPixelFountainSprite() {
  if (typeof document === 'undefined') return null;
  if (fountainSpriteCache) return fountainSpriteCache;
  const w = 72;
  const h = 68;
  const c = makeCanvas(w, h);
  if (!c?.ctx) return null;
  const g = c.ctx;
  const cx = 36;
  const cy = 36;

  // 8-point golden starlight compass medallion (pixel-clean, transparent outer!)
  pxEllipse(g, cx, cy, 32, 24, '#7d6338');
  pxEllipse(g, cx, cy, 30, 22, '#c9a359');
  pxEllipse(g, cx, cy, 27, 20, '#b59d74');
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? 31 : 24;
    for (let r = 10; r <= len; r++) {
      const half = Math.max(1, Math.round(((len - r) / len) * 5));
      const sx = Math.round(cx + Math.cos(a) * r);
      const sy = Math.round(cy + Math.sin(a) * r * 0.76);
      px(g, sx - half, sy - 1, half * 2, 2, i % 2 === 0 ? '#f2c85b' : '#d6a545');
    }
  }

  // Tiered pixel stone fountain basin
  pxEllipse(g, cx, cy + 2, 18, 13, 'rgba(26, 22, 16, 0.42)');
  pxEllipse(g, cx, cy, 17, 12, '#4d463f');
  pxEllipse(g, cx, cy - 1, 16, 11, '#c9bea9');
  pxEllipse(g, cx, cy - 1, 13, 9, '#2b7d94');
  pxEllipse(g, cx, cy - 2, 11, 7, '#4cb0c7');
  pxEllipse(g, cx - 2, cy - 3, 7, 4, '#8de0ed');

  pxBox(g, cx - 4, cy - 12, 8, 10, '#aba08e', '#4d463f', '#dbd0bc', '#7d7365');
  pxEllipse(g, cx, cy - 12, 7, 4, '#c9bea9');
  pxEllipse(g, cx, cy - 13, 5, 3, '#5bc4db');
  pxBox(g, cx - 2, cy - 19, 4, 7, '#c9bea9', '#4d463f', '#ebe2d0');
  px(g, cx - 1, cy - 22, 2, 4, '#b8f2ff');
  px(g, cx - 5, cy - 16, 2, 6, '#90e4f5');
  px(g, cx + 4, cy - 16, 2, 6, '#90e4f5');
  px(g, cx - 7, cy - 8, 2, 5, '#b8f2ff');
  px(g, cx + 6, cy - 8, 2, 5, '#b8f2ff');

  fountainSpriteCache = { canvas: c.canvas, w: w * 3, h: h * 3 };
  return fountainSpriteCache;
}

// =========================================================================
// 4. ALL 23 TRANSPARENT-BACKGROUND 32-BIT PIXEL LANDMARK BUILDINGS
// =========================================================================
const landmarkBakeryCache = new Map();

export function getPixelLandmarkSprite(portal) {
  if (typeof document === 'undefined' || !portal) return null;
  const key = portal.id || portal.bld;
  if (landmarkBakeryCache.has(key)) return landmarkBakeryCache.get(key);

  const bld = portal.bld;
  const w = bld === 'arena' || bld === 'track' || bld === 'shrine' ? 104 : 92;
  const h = 86;
  const c = makeCanvas(w, h);
  if (!c?.ctx) return null;
  const g = c.ctx;
  const cx = Math.floor(w / 2);
  const baseY = h - 10;

  pxEllipse(g, cx, baseY + 2, Math.floor(w * 0.36), 9, 'rgba(18, 16, 14, 0.34)');

  if (bld === 'shrine') {
    pxStoneWall(g, cx - 34, baseY - 10, 68, 12, '#bfb39f', '#ded4c1', '#827768', 11);
    pxBox(g, cx - 10, baseY - 4, 20, 7, '#d4cab6', PX_OUTLINE, '#ede5d5');
    pxBox(g, cx - 28, baseY - 34, 56, 25, '#8c2824', PX_OUTLINE, '#b53a32', '#5c1816');
    for (const dx of [-24, -12, 10, 22]) {
      pxBox(g, cx + dx, baseY - 34, 4, 25, '#c93c2e', PX_OUTLINE, '#eb684b');
    }
    pxBox(g, cx - 8, baseY - 26, 16, 17, '#ffdc70', '#541c14', '#fff5bd');
    pxBox(g, cx - 5, baseY - 22, 10, 13, '#471e1a', '#b8822c');
    px(g, cx - 2, baseY - 17, 4, 5, '#ffe066');
    pxRoofShingles(g, cx - 38, baseY - 48, 76, 16, ['#f7d05c', '#d99a26', '#945d14']);
    px(g, cx - 42, baseY - 44, 5, 4, '#f7d05c');
    px(g, cx + 37, baseY - 44, 5, 4, '#f7d05c');
    pxRoofShingles(g, cx - 26, baseY - 62, 52, 15, ['#ffe074', '#e0a228', '#9c6216']);
    px(g, cx - 18, baseY - 65, 36, 4, '#ffe688');
    pxLantern(g, cx - 31, baseY - 26, '#ffcf5c');
    pxLantern(g, cx + 31, baseY - 26, '#ffcf5c');
    pxBox(g, cx - 38, baseY - 20, 6, 14, '#c7342c', PX_OUTLINE, '#f5ca56');
    pxBox(g, cx + 32, baseY - 20, 6, 14, '#c7342c', PX_OUTLINE, '#f5ca56');
  } else if (bld === 'tavern') {
    pxTimberWall(g, cx - 34, baseY - 28, 46, 26);
    pxDoor(g, cx - 22, baseY - 14, 8, 12);
    pxGlowWindow(g, cx - 31, baseY - 22, 7, 7);
    pxGlowWindow(g, cx - 10, baseY - 22, 7, 7);
    pxBox(g, cx - 36, baseY - 4, 50, 5, '#8c5a34', PX_OUTLINE, '#b07848');
    pxRoofShingles(g, cx - 37, baseY - 48, 52, 22, ['#ba6736', '#944a24', '#632e16']);
    pxBox(g, cx - 20, baseY - 44, 10, 9, '#e6d4b2', PX_OUTLINE);
    pxGlowWindow(g, cx - 18, baseY - 42, 6, 5);
    pxStoneWall(g, cx + 2, baseY - 56, 8, 14, '#9e958a', '#c2b9ad', '#6b645c', 21);
    pxBox(g, cx - 38, baseY - 10, 6, 8, '#8a552e', PX_OUTLINE, '#b37544');
    pxEllipse(g, cx + 24, baseY - 6, 10, 6, '#6e6860');
    pxEllipse(g, cx + 24, baseY - 7, 7, 4, '#3d281c');
    px(g, cx + 21, baseY - 12, 6, 6, '#f26c29');
    px(g, cx + 22, baseY - 15, 4, 6, '#ffbe3d');
    px(g, cx + 23, baseY - 12, 2, 3, '#fff6b8');
    pxBox(g, cx + 15, baseY + 1, 10, 3, '#7a4b2a', PX_OUTLINE);
    pxBox(g, cx + 27, baseY - 1, 10, 3, '#7a4b2a', PX_OUTLINE);
  } else if (bld === 'library') {
    pxStoneWall(g, cx - 28, baseY - 32, 56, 30, '#c7bfb0', '#e3dccd', '#8c8477', 31);
    for (const dx of [-22, -12, 8, 18]) {
      pxBox(g, cx + dx, baseY - 30, 4, 24, '#e6dfd0', '#635c52', '#f7f3e8');
    }
    pxDoor(g, cx - 6, baseY - 22, 12, 18, '#6e4326');
    pxBox(g, cx - 10, baseY - 5, 20, 6, '#d9d1c3', PX_OUTLINE, '#f0eae0');
    pxRoofShingles(g, cx - 32, baseY - 50, 64, 19, ['#69788a', '#4c5969', '#313a47']);
    pxBox(g, cx - 16, baseY - 37, 32, 7, '#dbd3c3', PX_OUTLINE, '#f2ece0');
    px(g, cx + 18, baseY - 26, 6, 12, '#4e7d3c');
    px(g, cx + 20, baseY - 20, 4, 8, '#7aa84d');
    pxBox(g, cx - 38, baseY - 16, 9, 14, '#7a4b2a', PX_OUTLINE, '#9e663d');
    px(g, cx - 36, baseY - 13, 5, 2, '#d94c4c');
    px(g, cx - 36, baseY - 9, 5, 2, '#4c8ed9');
    px(g, cx - 36, baseY - 5, 5, 2, '#e6b84c');
  } else if (bld === 'spyhq') {
    pxStoneWall(g, cx - 30, baseY - 30, 60, 28, '#aba296', '#cfc6b8', '#736c63', 44);
    pxTimberWall(g, cx - 16, baseY - 30, 32, 28, '#e3d3b6', '#543928');
    pxDoor(g, cx - 5, baseY - 16, 10, 14, '#593322');
    pxGlowWindow(g, cx - 26, baseY - 22, 7, 7, '#383036', '#ffde73');
    pxGlowWindow(g, cx + 19, baseY - 22, 7, 7, '#383036', '#ffde73');
    pxRoofShingles(g, cx - 34, baseY - 50, 68, 22, ['#53617a', '#3b465c', '#262e40']);
    pxStoneWall(g, cx + 12, baseY - 58, 8, 12, '#857d75', '#a89f96', '#59534d', 45);
    pxFlag(g, cx - 22, baseY - 49, '#e04252', 13);
    pxFlag(g, cx + 16, baseY - 49, '#3b82f6', 13);
    pxLantern(g, cx - 12, baseY - 6);
    pxLantern(g, cx + 12, baseY - 6);
  } else if (bld === 'draw') {
    pxEllipse(g, cx, baseY - 4, 34, 14, '#7d705e');
    pxEllipse(g, cx, baseY - 5, 31, 12, '#bfb097');
    pxBox(g, cx - 14, baseY - 32, 4, 30, '#8f5b34', PX_OUTLINE, '#b57b4a');
    pxBox(g, cx + 10, baseY - 32, 4, 30, '#8f5b34', PX_OUTLINE, '#b57b4a');
    pxBox(g, cx - 2, baseY - 52, 4, 48, '#7a4b29', PX_OUTLINE);
    pxBox(g, cx - 20, baseY - 48, 40, 28, '#f5ecd7', '#59371f');
    px(g, cx - 17, baseY - 45, 34, 11, '#79c4eb');
    px(g, cx + 6, baseY - 43, 6, 5, '#ffe066');
    px(g, cx - 17, baseY - 34, 34, 11, '#689e46');
    pxEllipse(g, cx - 8, baseY - 32, 7, 5, '#437332');
    px(g, cx - 18, baseY - 21, 36, 3, '#8f5b34');
    pxBox(g, cx - 26, baseY - 12, 7, 8, '#d4d0c8', PX_OUTLINE, '#ef4444');
    pxBox(g, cx + 19, baseY - 12, 7, 8, '#d4d0c8', PX_OUTLINE, '#3b82f6');
    pxEllipse(g, cx + 12, baseY - 2, 7, 4, '#c7935b');
    px(g, cx + 9, baseY - 3, 2, 2, '#ef4444');
    px(g, cx + 13, baseY - 3, 2, 2, '#facc15');
    px(g, cx + 11, baseY - 1, 2, 2, '#38bdf8');
  } else if (bld === 'minimal') {
    pxBox(g, cx - 32, baseY - 40, 42, 38, '#f2eee4', PX_OUTLINE, '#ffffff', '#cfc9bc');
    pxBox(g, cx + 6, baseY - 30, 26, 28, '#e8e3d8', PX_OUTLINE, '#ffffff', '#c2bcb0');
    pxBox(g, cx - 30, baseY - 32, 12, 16, '#d93d3d', PX_OUTLINE);
    pxBox(g, cx - 16, baseY - 16, 12, 12, '#2d68c4', PX_OUTLINE);
    pxBox(g, cx - 30, baseY - 14, 12, 10, '#f0c435', PX_OUTLINE);
    pxBox(g, cx - 12, baseY - 36, 18, 12, '#647d94', PX_OUTLINE, '#94b2cc');
    pxBox(g, cx + 12, baseY - 16, 14, 14, '#546b80', PX_OUTLINE);
    pxBox(g, cx + 10, baseY - 20, 18, 4, '#d93d3d', PX_OUTLINE);
    pxBox(g, cx - 38, baseY - 14, 6, 12, '#ded9ce', PX_OUTLINE, '#ffffff');
    px(g, cx - 37, baseY - 19, 4, 5, '#f5f2eb');
  } else if (bld === 'mail') {
    pxBox(g, cx - 28, baseY - 28, 56, 26, '#ebbf52', PX_OUTLINE, '#fae084', '#c2922b');
    pxDoor(g, cx - 6, baseY - 16, 10, 14, '#8c4c28');
    pxBox(g, cx - 8, baseY - 19, 14, 4, '#c73a32', PX_OUTLINE, '#f7e5c3');
    pxGlowWindow(g, cx - 22, baseY - 22, 8, 7);
    pxGlowWindow(g, cx + 14, baseY - 22, 8, 7);
    pxRoofShingles(g, cx - 32, baseY - 48, 64, 22, ['#cc5a39', '#a63f24', '#6e2716']);
    pxStoneWall(g, cx + 12, baseY - 56, 7, 12, '#9e958a', '#c2b9ad', '#6b645c', 55);
    pxBox(g, cx - 37, baseY - 13, 6, 11, '#d63636', PX_OUTLINE, '#f56767');
    pxBox(g, cx + 31, baseY - 11, 7, 9, '#b57b46', PX_OUTLINE, '#d99e62');
  } else if (bld === 'crystal') {
    pxBox(g, cx - 28, baseY - 30, 56, 28, '#5a4385', PX_OUTLINE_COOL, '#7d62ad', '#382759');
    pxDoor(g, cx - 5, baseY - 16, 10, 14, '#2a1d47', '#9e82d9');
    pxGlowWindow(g, cx - 22, baseY - 22, 6, 8, '#2d204a', '#a8d8ff', '#eef8ff');
    pxGlowWindow(g, cx + 16, baseY - 22, 6, 8, '#2d204a', '#a8d8ff', '#eef8ff');
    pxEllipse(g, cx, baseY - 32, 22, 18, '#261c42');
    pxEllipse(g, cx, baseY - 32, 20, 16, '#4c659c');
    pxEllipse(g, cx - 4, baseY - 36, 12, 10, '#7898d4');
    px(g, cx - 2, baseY - 48, 4, 18, '#23203d');
    pxBox(g, cx + 1, baseY - 54, 14, 4, '#e0b048', PX_OUTLINE_COOL, '#fae084');
    for (const [kx, ky, kh] of [
      [-32, baseY - 4, 22],
      [28, baseY - 4, 20],
      [-24, baseY - 2, 14],
    ]) {
      pxBox(g, cx + kx, ky - kh, 7, kh, '#b064f5', PX_OUTLINE_COOL, '#e8b8ff', '#6d30b8');
      px(g, cx + kx + 2, ky - kh - 3, 3, 3, '#f2d9ff');
    }
  } else if (bld === 'quacks') {
    pxEllipse(g, cx, baseY - 2, 16, 6, '#59331d');
    px(g, cx - 8, baseY - 6, 16, 5, '#eb6826');
    px(g, cx - 4, baseY - 8, 8, 4, '#ffd04d');
    pxEllipse(g, cx, baseY - 20, 22, 17, '#1d1b24');
    pxEllipse(g, cx, baseY - 20, 20, 15, '#3b3747');
    pxEllipse(g, cx - 5, baseY - 22, 8, 8, '#5a546b');
    pxEllipse(g, cx, baseY - 33, 21, 7, '#26232e');
    pxEllipse(g, cx, baseY - 33, 18, 5, '#2ec76a');
    pxEllipse(g, cx - 3, baseY - 34, 10, 3, '#82f79d');
    px(g, cx - 4, baseY - 42, 4, 4, '#b8ffd0');
    px(g, cx + 5, baseY - 46, 3, 3, '#82f79d');
    px(g, cx - 1, baseY - 52, 5, 4, 'rgba(184, 255, 208, 0.75)');
    for (const [mx, my, mr] of [
      [-28, baseY - 6, 7],
      [-20, baseY - 14, 5],
      [27, baseY - 8, 7],
      [20, baseY - 2, 5],
    ]) {
      pxBox(g, cx + mx - 2, my - 5, 4, 7, '#e8dec5', PX_OUTLINE);
      pxEllipse(g, cx + mx, my - 7, mr, Math.ceil(mr * 0.65), '#6b2c91');
      pxEllipse(g, cx + mx - 1, my - 8, mr - 1, Math.ceil(mr * 0.5), '#9b4dca');
      px(g, cx + mx - 2, my - 9, 2, 2, '#f5d9ff');
      px(g, cx + mx + 2, my - 7, 1, 1, '#f5d9ff');
    }
  } else if (bld === 'lighthouse') {
    pxTimberWall(g, cx - 36, baseY - 24, 34, 22);
    pxRoofShingles(g, cx - 38, baseY - 38, 38, 15, ['#a65a34', '#824224', '#542916']);
    pxDoor(g, cx - 23, baseY - 13, 7, 11);
    pxGlowWindow(g, cx - 33, baseY - 18, 6, 6);
    for (let i = 0; i < 6; i++) {
      const tw = 20 - i;
      const ty = baseY - 8 - i * 8;
      const isRed = i % 2 === 1;
      pxBox(
        g,
        cx + 18 - Math.floor(tw / 2),
        ty,
        tw,
        8,
        isRed ? '#c93832' : '#f0e8d5',
        PX_OUTLINE,
        isRed ? '#eb5b52' : '#ffffff',
        isRed ? '#8c221e' : '#c7beab',
      );
    }
    pxDoor(g, cx + 15, baseY - 10, 6, 9, '#5e3820');
    pxBox(g, cx + 11, baseY - 62, 14, 9, '#ffe066', '#3b2c26', '#fff8c4');
    pxEllipse(g, cx + 18, baseY - 63, 8, 5, '#b82e28');
    px(g, cx - 6, baseY - 61, 17, 6, 'rgba(255, 232, 128, 0.25)');
    px(g, cx + 25, baseY - 61, 16, 6, 'rgba(255, 232, 128, 0.25)');
  } else if (bld === 'coc') {
    pxEllipse(g, cx, baseY - 8, 36, 15, '#2b2429');
    pxEllipse(g, cx, baseY - 9, 32, 12, '#473c42');
    pxEllipse(g, cx, baseY - 9, 24, 9, '#1c5c61');
    pxStoneWall(g, cx - 18, baseY - 36, 7, 26, '#758278', '#9eb0a2', '#4c574f', 71);
    pxStoneWall(g, cx + 11, baseY - 36, 7, 26, '#758278', '#9eb0a2', '#4c574f', 72);
    pxStoneWall(g, cx - 22, baseY - 44, 44, 10, '#6a786e', '#94a698', '#424d45', 73);
    px(g, cx - 18, baseY - 42, 12, 4, '#4e7d46');
    for (const [rx, ry, rh] of [
      [-28, baseY - 10, 16],
      [24, baseY - 12, 18],
      [0, baseY - 16, 14],
    ]) {
      pxBox(g, cx + rx - 3, ry - rh, 6, rh, '#53615c', PX_OUTLINE_COOL, '#7d918a');
      px(g, cx + rx - 1, ry - rh + 3, 2, rh - 6, '#40f2d0');
    }
  } else if (bld === 'thunder') {
    for (let i = 0; i < 10; i++) {
      px(g, cx - 30 + i * 6, baseY - 10, 6, 4, i % 2 === 0 ? '#f0ebe0' : '#262220');
      px(g, cx - 30 + i * 6, baseY - 6, 6, 4, i % 2 === 1 ? '#f0ebe0' : '#262220');
    }
    pxBox(g, cx - 32, baseY - 52, 8, 46, '#7d442b', PX_OUTLINE, '#a85f3d', '#4f2919');
    pxBox(g, cx + 24, baseY - 52, 8, 46, '#7d442b', PX_OUTLINE, '#a85f3d', '#4f2919');
    pxBox(g, cx - 34, baseY - 56, 68, 12, '#8c4e30', PX_OUTLINE, '#ba6d45', '#572e1b');
    px(g, cx - 24, baseY - 52, 48, 4, '#f5c242');
    pxEllipse(g, cx - 35, baseY - 6, 6, 4, '#292626');
    pxEllipse(g, cx - 35, baseY - 10, 6, 4, '#3d3939');
    pxBox(g, cx + 31, baseY - 14, 6, 10, '#c93c2e', PX_OUTLINE, '#eb6352');
    pxLantern(g, cx - 28, baseY - 56, '#ff8f33');
    pxLantern(g, cx + 28, baseY - 56, '#ff8f33');
  } else if (bld === 'arena') {
    pxEllipse(g, cx, baseY - 18, 42, 26, '#5c432b');
    pxEllipse(g, cx, baseY - 22, 40, 24, '#c7a474');
    pxEllipse(g, cx, baseY - 26, 36, 20, '#dec090');
    pxEllipse(g, cx, baseY - 24, 24, 13, '#8f6c48');
    pxEllipse(g, cx, baseY - 22, 20, 10, '#d9b582');
    for (let i = -3; i <= 3; i++) {
      const ax = cx + i * 10;
      const ay = baseY - 12 + Math.abs(i) * -1;
      pxBox(g, ax - 3, ay - 6, 6, 8, '#4a3422', '#785a3a');
    }
    px(g, cx - 5, baseY - 26, 10, 2, '#d8e2eb');
    px(g, cx - 1, baseY - 29, 2, 8, '#d8e2eb');
    px(g, cx - 3, baseY - 23, 6, 2, '#f2c249');
    pxFlag(g, cx - 24, baseY - 42, '#d93838', 11);
    pxFlag(g, cx + 22, baseY - 42, '#2d7ae0', 11);
  } else if (bld === 'track') {
    pxEllipse(g, cx, baseY - 22, 42, 24, '#6b3224');
    pxEllipse(g, cx, baseY - 22, 40, 22, '#c95c3c');
    pxEllipse(g, cx, baseY - 22, 34, 18, '#e07b55');
    pxEllipse(g, cx, baseY - 22, 32, 16, '#c95c3c');
    pxEllipse(g, cx, baseY - 22, 24, 11, '#4f8c42');
    pxEllipse(g, cx, baseY - 22, 20, 8, '#6aad52');
    px(g, cx - 2, baseY - 8, 4, 8, '#f7f5eb');
    pxBox(g, cx - 20, baseY - 50, 40, 7, '#9c683d', PX_OUTLINE, '#c28855');
    pxLantern(g, cx - 38, baseY - 38, '#ffbe42');
    pxLantern(g, cx + 38, baseY - 38, '#ffbe42');
  } else if (bld === 'poker') {
    pxBox(g, cx - 34, baseY - 34, 68, 32, '#d9b566', PX_OUTLINE, '#f5d98c', '#9e7c38');
    pxDoor(g, cx - 8, baseY - 18, 16, 16, '#1f6b47', '#f5cb5c');
    pxBox(g, cx - 12, baseY - 22, 24, 5, '#1f8a58', PX_OUTLINE, '#45c784');
    for (const dx of [-28, -19, 13, 22]) {
      pxGlowWindow(g, cx + dx, baseY - 26, 6, 8, '#735723', '#ffea8a');
    }
    pxBox(g, cx - 36, baseY - 40, 72, 7, '#277a54', PX_OUTLINE, '#49ab7b');
    pxEllipse(g, cx, baseY - 44, 18, 13, '#1a543a');
    pxEllipse(g, cx, baseY - 45, 16, 11, '#2d8f63');
    pxEllipse(g, cx - 4, baseY - 48, 8, 6, '#58c491');
    px(g, cx - 1, baseY - 60, 2, 7, '#f7d560');
  } else if (bld === 'ceo') {
    pxBox(g, cx - 20, baseY - 56, 40, 54, '#8f4c36', PX_OUTLINE, '#b5684c', '#5e2e1f');
    pxBox(g, cx - 14, baseY - 66, 28, 12, '#a35d42', PX_OUTLINE, '#c97c5b');
    pxEllipse(g, cx, baseY - 68, 10, 6, '#d99e2b');
    pxEllipse(g, cx - 2, baseY - 70, 6, 4, '#ffe066');
    px(g, cx - 1, baseY - 80, 2, 10, '#ffe885');
    for (let wy = baseY - 50; wy <= baseY - 20; wy += 9) {
      for (const wx of [-14, -4, 6]) {
        pxGlowWindow(g, cx + wx, wy, 7, 6, '#543222', '#ffdf75');
      }
    }
    pxBox(g, cx - 12, baseY - 12, 24, 10, '#e3be68', PX_OUTLINE, '#fae08c');
    pxDoor(g, cx - 5, baseY - 10, 10, 8, '#3b261b');
  } else if (bld === 'market') {
    pxStoneWall(g, cx - 32, baseY - 10, 64, 10, '#787d8a', '#9ea4b3', '#494d57', 88);
    px(g, cx - 15, baseY - 58, 2, 12, '#ffa6a6');
    pxBox(g, cx - 24, baseY - 46, 18, 38, '#e03a48', '#6e141e', '#ff8a92', '#9e1f2a');
    px(g, cx - 21, baseY - 43, 4, 32, '#ffadb3');
    px(g, cx + 13, baseY - 72, 2, 14, '#b3ffd6');
    pxBox(g, cx + 6, baseY - 58, 18, 50, '#26bd74', '#105936', '#7ef2b6', '#16854f');
    px(g, cx + 9, baseY - 55, 4, 44, '#a6ffd0');
  } else if (bld === 'majority') {
    const stalls = [
      [cx - 32, baseY - 38, '#d4483b'],
      [cx + 6, baseY - 38, '#e08932'],
      [cx - 32, baseY - 16, '#d96b38'],
      [cx + 6, baseY - 16, '#c73e4c'],
    ];
    for (const [sx, sy, roofCol] of stalls) {
      pxBox(g, sx, sy, 26, 14, '#7d4d2c', PX_OUTLINE, '#a36b40');
      pxBox(g, sx - 2, sy - 9, 30, 10, roofCol, PX_OUTLINE, '#f7e5c3');
      for (let rx = sx + 2; rx < sx + 24; rx += 6) px(g, rx, sy - 8, 3, 8, '#f5e8cc');
      px(g, sx + 4, sy + 2, 18, 4, '#ffdf78');
    }
    for (let i = 0; i < 7; i++) {
      const lx = cx - 26 + i * 9;
      const ly = baseY - 44 + Math.abs(i - 3) * 2;
      px(g, lx, ly, 4, 4, i % 2 === 0 ? '#ff6f38' : '#ffd152');
    }
  } else if (bld === 'gift') {
    pxBox(g, cx - 26, baseY - 36, 52, 34, '#cf384c', PX_OUTLINE, '#eb5b6e', '#8c1f2e');
    px(g, cx - 4, baseY - 35, 8, 32, '#f5c749');
    px(g, cx - 25, baseY - 22, 50, 6, '#f5c749');
    pxDoor(g, cx - 6, baseY - 14, 12, 12, '#7d4628');
    pxGlowWindow(g, cx - 21, baseY - 14, 7, 7);
    pxGlowWindow(g, cx + 14, baseY - 14, 7, 7);
    pxBox(g, cx - 28, baseY - 42, 56, 7, '#de4559', PX_OUTLINE, '#ff7888');
    pxEllipse(g, cx - 12, baseY - 48, 12, 7, '#d99e26');
    pxEllipse(g, cx - 12, baseY - 49, 9, 5, '#ffe066');
    pxEllipse(g, cx + 12, baseY - 48, 12, 7, '#d99e26');
    pxEllipse(g, cx + 12, baseY - 49, 9, 5, '#ffe066');
    pxBox(g, cx - 5, baseY - 51, 10, 8, '#f5c749', PX_OUTLINE, '#fff0a6');
    pxBox(g, cx - 34, baseY - 10, 8, 8, '#38bdf8', PX_OUTLINE, '#facc15');
    pxBox(g, cx + 26, baseY - 10, 8, 8, '#a855f7', PX_OUTLINE, '#f472b6');
  } else if (bld === 'bluff') {
    pxBox(g, cx - 34, baseY - 14, 68, 12, '#9e683b', PX_OUTLINE, '#c28854', '#6e4524');
    for (let row = 0; row < 28; row++) {
      const span = Math.max(4, Math.round((row + 4) * 2.1));
      const x0 = Math.round(cx - span / 2);
      const y = baseY - 52 + row;
      px(g, x0 - 1, y, span + 2, 1, PX_OUTLINE);
      for (let x = x0; x < x0 + span; x++) {
        const stripe = Math.floor(((x - x0) / Math.max(1, span)) * 7) % 2 === 0;
        px(g, x, y, 1, 1, stripe ? '#cf3838' : '#f5ebd6');
      }
    }
    pxFlag(g, cx, baseY - 52, '#f5c749', 10);
    pxBox(g, cx - 18, baseY - 24, 36, 12, '#3b2428', PX_OUTLINE);
    px(g, cx, baseY - 21, 1, 8, '#d4dbe3');
    px(g, cx - 1, baseY - 23, 3, 2, '#f5cb5c');
    pxBox(g, cx - 28, baseY - 20, 7, 10, '#2c2c38', PX_OUTLINE, '#54546b');
    pxBox(g, cx + 21, baseY - 20, 7, 10, '#2c2c38', PX_OUTLINE, '#54546b');
  } else if (bld === 'radar') {
    pxStoneWall(g, cx - 30, baseY - 34, 60, 32, '#7d5646', '#9e6f5c', '#4f352b', 91);
    pxBox(g, cx - 26, baseY - 46, 36, 14, '#545a69', PX_OUTLINE_COOL, '#7b8396');
    pxDoor(g, cx - 20, baseY - 16, 10, 14, '#363b47', '#22d3ee');
    pxGlowWindow(g, cx + 4, baseY - 24, 16, 8, '#262b38', '#22d3ee', '#c7faff');
    pxBox(g, cx + 10, baseY - 46, 6, 14, '#474f5e', PX_OUTLINE_COOL);
    pxEllipse(g, cx + 14, baseY - 52, 13, 10, '#135c6e');
    pxEllipse(g, cx + 14, baseY - 53, 11, 8, '#22d3ee');
    pxEllipse(g, cx + 16, baseY - 54, 7, 5, '#aef7ff');
    px(g, cx + 18, baseY - 58, 2, 6, '#ffffff');
    px(g, cx - 18, baseY - 62, 2, 16, '#8b95a8');
    px(g, cx - 18, baseY - 64, 2, 2, '#ff4d6d');
  } else if (bld === 'bar') {
    pxBox(g, cx - 32, baseY - 34, 64, 32, '#241f3d', PX_OUTLINE_COOL, '#3c3463', '#151226');
    px(g, cx - 31, baseY - 31, 62, 2, '#22d3ee');
    px(g, cx - 31, baseY - 27, 62, 2, '#f43f8e');
    pxBox(g, cx - 9, baseY - 16, 18, 14, '#451a38', '#f43f8e', '#ff8ec7');
    pxGlowWindow(g, cx - 26, baseY - 20, 11, 8, '#22d3ee', '#ff66b2', '#ffe0f2');
    pxGlowWindow(g, cx + 15, baseY - 20, 11, 8, '#22d3ee', '#ff66b2', '#ffe0f2');
    pxBox(g, cx - 14, baseY - 56, 28, 22, '#18142b', '#22d3ee');
    px(g, cx - 8, baseY - 52, 16, 2, '#22d3ee');
    px(g, cx - 6, baseY - 50, 12, 2, '#5cebf7');
    px(g, cx - 4, baseY - 48, 8, 2, '#f43f8e');
    px(g, cx - 1, baseY - 46, 2, 8, '#22d3ee');
    px(g, cx - 5, baseY - 38, 10, 2, '#22d3ee');
  } else if (bld === 'vinyl') {
    pxBox(g, cx - 34, baseY - 36, 68, 34, '#292742', PX_OUTLINE_COOL, '#423f69', '#181629');
    for (let i = 0; i < 8; i++) {
      const hBar = 4 + ((i * 5) % 9);
      px(g, cx - 30 + i * 8, baseY - 4 - hBar, 5, hBar, i % 2 === 0 ? '#22d3ee' : '#e879f9');
    }
    pxEllipse(g, cx - 2, baseY - 22, 22, 14, '#11101a');
    pxEllipse(g, cx - 2, baseY - 22, 18, 11, '#232233');
    pxEllipse(g, cx - 2, baseY - 22, 14, 8, '#141321');
    pxEllipse(g, cx - 2, baseY - 22, 7, 4, '#e879f9');
    px(g, cx - 3, baseY - 23, 2, 2, '#fff0ff');
    pxBox(g, cx + 22, baseY - 30, 5, 6, '#94a3b8', PX_OUTLINE_COOL);
    px(g, cx + 10, baseY - 25, 14, 2, '#cbd5e1');
  } else {
    pxTimberWall(g, cx - 26, baseY - 28, 52, 26);
    pxRoofShingles(g, cx - 30, baseY - 46, 60, 20, ['#b85e38', '#8f4426', '#5e2b18']);
    pxDoor(g, cx - 5, baseY - 15, 10, 13);
    pxGlowWindow(g, cx - 20, baseY - 20, 7, 7);
    pxGlowWindow(g, cx + 13, baseY - 20, 7, 7);
  }

  const res = { canvas: c.canvas, w: w * 3, h: h * 3, anchorX: cx * 3, anchorY: baseY * 3 };
  landmarkBakeryCache.set(key, res);
  return res;
}
