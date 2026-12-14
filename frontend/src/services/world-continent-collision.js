// Pure geometric collision system for the 9600x6600 Style-C RPG Continent Overworld.
// Blocks ocean/deep water, inland river & waterfall pond (except over bridges),
// central fountain basin, and all 23 portal building footprints while keeping
// roads, bridges, spawn plaza terrace, portal front courtyards, devices, and secrets walkable.

const RIVER_POND = { x: 5490, y: 1320, rx: 92, ry: 50 };
const RIVER_CURVE = [
  [5490, 1350],
  [5160, 2280],
  [4410, 2490],
  [3870, 4380],
];
const RIVER_HALF_WIDTH = 40;
const BRIDGE_HALF_WIDTH = 66;
const BRIDGE_END_PAD = 56;
const ROAD_HALF_WIDTH = 46;
const FOUNTAIN_RADIUS = 56;
const PLAYER_RADIUS = 18;

// Pre-sample cubic Bezier river centerline into dense polyline segments for fast O(N) distance checks.
function sampleCubicBezier(p0, p1, p2, p3, steps = 40) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

const RIVER_POLYLINE = sampleCubicBezier(
  RIVER_CURVE[0],
  RIVER_CURVE[1],
  RIVER_CURVE[2],
  RIVER_CURVE[3],
  44,
);

function pointInPolygon(x, y, pts) {
  if (!Array.isArray(pts) || pts.length < 3) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

function distToPolygonEdge(x, y, pts) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const d = distToSegment(x, y, pts[j][0], pts[j][1], pts[i][0], pts[i][1]);
    if (d < best) best = d;
  }
  return best;
}

function isOnBridge(x, y, bridges) {
  for (const br of bridges || []) {
    const [ax, ay] = br.from;
    const [bx, by] = br.to;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;
    const ux = dx / len;
    const uy = dy / len;
    // Extend bridge ends slightly into land so shoreline transitions never snag
    const ex1 = ax - ux * BRIDGE_END_PAD;
    const ey1 = ay - uy * BRIDGE_END_PAD;
    const ex2 = bx + ux * BRIDGE_END_PAD;
    const ey2 = by + uy * BRIDGE_END_PAD;
    if (distToSegment(x, y, ex1, ey1, ex2, ey2) <= BRIDGE_HALF_WIDTH) return true;
  }
  return false;
}

function isOnRoad(x, y, roads) {
  for (const road of roads || []) {
    const pts = road.points;
    if (Array.isArray(pts) && pts.length >= 2) {
      for (let i = 0; i < pts.length - 1; i++) {
        if (
          distToSegment(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) <= ROAD_HALF_WIDTH
        )
          return true;
      }
    } else if (road.from && road.to) {
      if (
        distToSegment(x, y, road.from[0], road.from[1], road.to[0], road.to[1]) <= ROAD_HALF_WIDTH
      )
        return true;
    }
  }
  return false;
}

function isInRiver(x, y) {
  // Waterfall pond
  const pnx = (x - RIVER_POND.x) / (RIVER_POND.rx + PLAYER_RADIUS);
  const pny = (y - RIVER_POND.y) / (RIVER_POND.ry + PLAYER_RADIUS);
  if (pnx * pnx + pny * pny <= 1) return true;
  // Quick bounding box check for river curve
  if (x < 3750 || x > 5600 || y < 1260 || y > 4460) return false;
  for (let i = 0; i < RIVER_POLYLINE.length - 1; i++) {
    const d = distToSegment(
      x,
      y,
      RIVER_POLYLINE[i][0],
      RIVER_POLYLINE[i][1],
      RIVER_POLYLINE[i + 1][0],
      RIVER_POLYLINE[i + 1][1],
    );
    if (d <= RIVER_HALF_WIDTH + PLAYER_RADIUS * 0.5) return true;
  }
  return false;
}

// Solid building collision AABBs seated in the upper-center of each portal's raised courtyard,
// keeping the south front entrance welcome mat (p.y + 42..140) and side walkways 100% open.
export function getPortalCollisionBox(p) {
  const isWide = p.bld === 'arena' || p.bld === 'track' || p.bld === 'shrine';
  const halfW = isWide ? 84 : 66;
  const topH = isWide ? 82 : 70;
  const bottomH = isWide ? 28 : 22;
  return {
    id: p.id,
    kind: 'building',
    minX: p.x - halfW,
    maxX: p.x + halfW,
    minY: p.y - topH,
    maxY: p.y + bottomH,
  };
}

export function getContinentObstacles(spec) {
  const boxes = [];
  for (const p of spec?.portals || []) {
    boxes.push(getPortalCollisionBox(p));
  }
  if (spec?.plaza) {
    boxes.push({
      id: 'spawn-fountain',
      kind: 'circle',
      x: spec.plaza.x,
      y: spec.plaza.y,
      r: FOUNTAIN_RADIUS,
    });
  }
  return boxes;
}

function hitsSolidObstacle(x, y, spec) {
  // 1. Central Spawn Plaza fountain basin
  if (spec?.plaza) {
    if (Math.hypot(x - spec.plaza.x, y - spec.plaza.y) < FOUNTAIN_RADIUS + PLAYER_RADIUS) {
      return { blocked: true, reason: 'fountain', id: 'spawn-fountain' };
    }
  }
  // 2. All 23 portal building footprints
  for (const p of spec?.portals || []) {
    const box = getPortalCollisionBox(p);
    if (
      x >= box.minX - PLAYER_RADIUS &&
      x <= box.maxX + PLAYER_RADIUS &&
      y >= box.minY - PLAYER_RADIUS &&
      y <= box.maxY + PLAYER_RADIUS
    ) {
      return { blocked: true, reason: 'building', id: p.id };
    }
  }
  return null;
}

function isOnLandmass(x, y, spec) {
  // Mainland polygon (with generous 36px shoreline cushion matching rendered rounded turf)
  if (spec?.mainland) {
    if (pointInPolygon(x, y, spec.mainland) || distToPolygonEdge(x, y, spec.mainland) <= 36) {
      return true;
    }
  }
  // All 6 offshore islands
  for (const isl of spec?.islands || []) {
    if (!isl.pts) continue;
    if (pointInPolygon(x, y, isl.pts) || distToPolygonEdge(x, y, isl.pts) <= 34) {
      return true;
    }
  }
  // Raised portal stages are always walkable ground (outside their building box)
  for (const p of spec?.portals || []) {
    const rx = p.bld === 'arena' || p.bld === 'track' ? 214 : p.bld === 'shrine' ? 198 : 176;
    const ry = p.bld === 'arena' || p.bld === 'track' ? 152 : p.bld === 'shrine' ? 142 : 126;
    if (Math.abs(x - p.x) <= rx && Math.abs(y - (p.y + 10)) <= ry) {
      return true;
    }
  }
  // Spawn plaza terrace
  if (spec?.plaza) {
    if (
      Math.abs(x - spec.plaza.x) <= (spec.plaza.rx || 280) + 24 &&
      Math.abs(y - spec.plaza.y) <= (spec.plaza.ry || 210) + 24
    ) {
      return true;
    }
  }
  // Devices & secrets pads
  for (const item of [...(spec?.devices || []), ...(spec?.secrets || [])]) {
    if (Math.hypot(x - item.x, y - item.y) <= 78) return true;
  }
  return false;
}

export function checkContinentPointWorld(x, y, spec) {
  const width = spec?.world?.width || 9600;
  const height = spec?.world?.height || 6600;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { walkable: false, reason: 'bounds' };
  }
  if (x < 320 || x > width - 320 || y < 320 || y > height - 260) {
    return { walkable: false, reason: 'bounds' };
  }
  // Solid building / fountain boxes always block
  const solid = hitsSolidObstacle(x, y, spec);
  if (solid) return { walkable: false, reason: solid.reason, id: solid.id };

  // Bridges & spawn plaza always allow crossing over water/river
  if (isOnBridge(x, y, spec?.bridges)) return { walkable: true, reason: 'bridge' };
  if (
    spec?.plaza &&
    Math.abs(x - spec.plaza.x) <= (spec.plaza.rx || 280) + 16 &&
    Math.abs(y - spec.plaza.y) <= (spec.plaza.ry || 210) + 16
  ) {
    return { walkable: true, reason: 'plaza' };
  }

  // Inland river & waterfall pond block unless on a bridge or plaza
  if (isInRiver(x, y)) return { walkable: false, reason: 'river' };

  // Roads & landmasses are walkable
  if (isOnRoad(x, y, spec?.roads) || isOnLandmass(x, y, spec)) {
    return { walkable: true, reason: 'land' };
  }

  return { walkable: false, reason: 'ocean' };
}

export function isWalkableWorld(x, y, spec) {
  return checkContinentPointWorld(x, y, spec).walkable;
}

export function isWalkablePercent(xPct, yPct, spec) {
  const width = spec?.world?.width || 9600;
  const height = spec?.world?.height || 6600;
  return isWalkableWorld((xPct / 100) * width, (yPct / 100) * height, spec);
}

export function findNearestWalkableWorld(x, y, spec, maxRadius = 420) {
  if (isWalkableWorld(x, y, spec)) return { x, y, snapped: false };
  const dirs = 16;
  for (let r = 24; r <= maxRadius; r += 24) {
    for (let i = 0; i < dirs; i++) {
      // Bias slightly southward first (i=0 -> +Y front entrance side)
      const angle = Math.PI / 2 + (i * Math.PI * 2) / dirs;
      const cx = x + Math.cos(angle) * r;
      const cy = y + Math.sin(angle) * r;
      if (isWalkableWorld(cx, cy, spec)) return { x: cx, y: cy, snapped: true };
    }
  }
  const spawnX = spec?.plaza?.x ?? 4320;
  const spawnY = (spec?.plaza?.y ?? 3180) + 132;
  return { x: spawnX, y: spawnY, snapped: true };
}

export function findNearestWalkablePercent(xPct, yPct, spec) {
  const width = spec?.world?.width || 9600;
  const height = spec?.world?.height || 6600;
  const res = findNearestWalkableWorld((xPct / 100) * width, (yPct / 100) * height, spec);
  return {
    x: Number(((res.x / width) * 100).toFixed(3)),
    y: Number(((res.y / height) * 100).toFixed(3)),
    snapped: res.snapped,
  };
}

function rayMarchWorld(fromX, fromY, toX, toY, spec, stepSize = 18) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: fromX, y: fromY, hit: null, moved: false };
  const steps = Math.max(1, Math.ceil(dist / stepSize));
  let lastX = fromX;
  let lastY = fromY;
  let hit = null;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const cx = fromX + dx * t;
    const cy = fromY + dy * t;
    const check = checkContinentPointWorld(cx, cy, spec);
    if (!check.walkable) {
      hit = check;
      break;
    }
    lastX = cx;
    lastY = cy;
  }
  return {
    x: lastX,
    y: lastY,
    hit,
    moved: Math.hypot(lastX - fromX, lastY - fromY) >= 4,
  };
}

// Smooth movement resolution with axis wall-sliding (for keyboard steps and click-to-walk).
export function resolveContinentMove(fromXPct, fromYPct, toXPct, toYPct, spec) {
  const width = spec?.world?.width || 9600;
  const height = spec?.world?.height || 6600;
  let fx = (fromXPct / 100) * width;
  let fy = (fromYPct / 100) * height;
  const tx = (toXPct / 100) * width;
  const ty = (toYPct / 100) * height;

  // Unstick player if somehow currently inside an obstacle
  if (!isWalkableWorld(fx, fy, spec)) {
    const safe = findNearestWalkableWorld(fx, fy, spec);
    fx = safe.x;
    fy = safe.y;
  }

  const direct = rayMarchWorld(fx, fy, tx, ty, spec);
  let finalX = direct.x;
  let finalY = direct.y;
  let hit = direct.hit;

  // Wall-sliding: if blocked before reaching target, try sliding along remaining X or Y axis
  if (hit && Math.hypot(tx - finalX, ty - finalY) > 10) {
    const slideX = rayMarchWorld(finalX, finalY, tx, finalY, spec);
    const slideY = rayMarchWorld(finalX, finalY, finalX, ty, spec);
    const distX = Math.hypot(slideX.x - finalX, slideX.y - finalY);
    const distY = Math.hypot(slideY.x - finalX, slideY.y - finalY);
    if (distX >= distY && distX >= 8) {
      finalX = slideX.x;
      finalY = slideX.y;
    } else if (distY >= 8) {
      finalX = slideY.x;
      finalY = slideY.y;
    }
  }

  const moved = Math.hypot(finalX - fx, finalY - fy) >= 4;
  return {
    x: Number(((finalX / width) * 100).toFixed(3)),
    y: Number(((finalY / height) * 100).toFixed(3)),
    blocked: !moved,
    collided: !!hit,
    reason: hit?.reason || null,
  };
}

export function resolveContinentStep(fromXPct, fromYPct, dx, dy, spec, stepWorldPx = 220) {
  const width = spec?.world?.width || 9600;
  const height = spec?.world?.height || 6600;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const toXPct = fromXPct + ((nx * stepWorldPx) / width) * 100;
  const toYPct = fromYPct + ((ny * stepWorldPx) / height) * 100;
  return resolveContinentMove(fromXPct, fromYPct, toXPct, toYPct, spec);
}
