// Art reference: Stitch #410 R3 and #452 R4-A/R4-B (reviewed 2026-12-01).
// Adapt material, impact and silhouette details to the authoritative clock/zones;
// do not import the prototype's actors, damage simulation, shake or timers.
import { ghidorahMouthsFor, ghidorahStrikeHeads } from './boss-mouths.js';
import { traceBossZone } from '../engines/boss-geometry.js';
import { drawBossW } from './boss-w-art.js';
import { drawOrbitalStrike } from './boss-orbital-art.js';
export function drawBossStrike(ctx, spec, zones, options, age) {
  const aspect = options.aspectRatio || 1.6,
    d = Math.max(1, aspect);
  const origin = { x: (options.bossFrom.x * aspect) / d, y: options.bossFrom.y / d };
  const caster = options.readCaster?.();
  // readCaster is a portrait centre in stage pixels. It follows the real sprite,
  // while the ground endpoints remain fixed to the server's cast snapshot.
  const emitters = {
    mutalith: [0.56, 0.26],
    cthulhu: spec.slot === 'q' ? [0.72, 0.7] : [0.5, 0.3],
    gatanozoa: spec.slot === 'q' ? [0.74, 0.65] : [0.5, 0.5],
    arkveld: [0.23, 0.5],
    greeza: [0.5, 0.35],
    'hyper-zetton': spec.slot === 'q' ? [0.76, 0.65] : [0.5, 0.4],
    colossal: spec.slot === 'q' ? [0.5, 0.94] : [0.5, 0.5],
    'steel-behemoth': spec.slot === 'r' ? [0.5, 0.12] : [0.7, 0.35],
    'prismatic-void': spec.slot === 'q' ? [0.72, 0.5] : [0.5, 0.44],
    gyo: spec.slot === 'q' ? [0.5, 0.7] : [0.5, 0.3],
    'gleam-eyes': spec.slot === 'e' ? [0.5, 0.32] : [0.27, 0.62],
    'dark-zagi': spec.slot === 'r' ? [0.5, 0.44] : [0.41, 0.45],
    'ghidorah-turtle': (() => {
      const m = ghidorahMouthsFor(spec.phase)[1];
      return [m.x / 256, m.y / 256];
    })(),
  };
  const wAnchors = {
    mutalith: [0.56, 0.26],
    cthulhu: [0.5, 0.3],
    gatanozoa: [0.45, 0.36],
    arkveld: [0.23, 0.5],
    greeza: [0.5, 0.35],
    'hyper-zetton': [0.5, 0.4],
    colossal: [0.74, 0.6],
    'steel-behemoth': [0.66, 0.35],
    'prismatic-void': [0.72, 0.5],
    gyo: [0.5, 0.3],
    'ghidorah-turtle': [0.5, 0.86],
    'gleam-eyes': [0.77, 0.84],
    'dark-zagi': [0.48, 0.85],
  };
  const anchor = (spec.slot === 'w' ? wAnchors[spec.boss] : emitters[spec.boss]) || [0.5, 0.5];
  function atAnchor(anchor) {
    if (caster?.bossPoint) {
      const part = anchor[1] <= 0.42 ? 'head' : anchor[1] >= 0.8 ? 'lower' : 'torso';
      const point = caster.bossPoint(anchor[0], anchor[1], part);
      if (point)
        return {
          x: (point.x * 100 * aspect) / (options.width * d),
          y: (point.y * 100) / (options.height * d),
        };
    }
    const anchorX = caster?.facingLeft ? 1 - anchor[0] : anchor[0];
    return caster
      ? {
          x:
            ((caster.x + (anchorX - 0.5) * (caster.width || 0)) * 100 * aspect) /
            (options.width * d),
          y: ((caster.y + (anchor[1] - 0.5) * (caster.height || 0)) * 100) / (options.height * d),
        }
      : { x: origin.x, y: origin.y - 5 };
  }
  if (spec.boss === 'orbital-mech') {
    const emitter =
      spec.motif === 'rail'
        ? [
            [0.12, 0.666],
            [0.135, 0.21],
            [0.112, 0.64],
          ][spec.phase - 1] || [0.12, 0.666]
        : [0.49, 0.31];
    const shoulders = spec.twinMuzzles
      ? [atAnchor([0.27, 0.055]), atAnchor([0.73, 0.047])]
      : undefined;
    drawOrbitalStrike(ctx, spec, zones, atAnchor(emitter), age, shoulders);
    for (const zone of zones) paintBossFinish(ctx, spec, zone, age);
    return;
  }
  const source = atAnchor(anchor);
  if (spec.slot === 'w' && spec.boss !== 'sealed-titan') {
    const flanks =
      spec.boss === 'ghidorah-turtle' && zones.length > 1
        ? [atAnchor([0.36, 0.84]), atAnchor([0.62, 0.86])]
        : undefined;
    drawBossW(ctx, spec, zones, source, age, flanks);
    for (const zone of zones) paintBossFinish(ctx, spec, zone, age);
    return;
  }
  if (spec.boss === 'ghidorah-turtle') {
    drawGhidorahStrike(ctx, spec, zones, age, atAnchor);
    for (const zone of zones) paintBossFinish(ctx, spec, zone, age);
    return;
  }
  const charge = Math.max(0, Math.min(1, age / spec.windup));
  const active = age >= spec.windup;
  const impactAge = Math.max(0, age - spec.windup);
  const phase =
    spec.slot === 'r' ? (impactAge % 550) / 550 : Math.min(1, impactAge / spec.duration);
  const travel = Math.max(0, Math.min(1, (age - spec.windup + 260) / 260));
  const alpha = Math.max(0, Math.min(1, (spec.windup + spec.duration + 500 - age) / 500));
  const bead = (x, y, rx, ry = rx, fill = spec.color) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const curve = (points, width, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    ctx.bezierCurveTo(...points.slice(2));
    ctx.stroke();
  };
  const ring = (x, y, r, width, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.01, r), 0, Math.PI * 2);
    ctx.stroke();
  };
  const shard = (x, y, r, a, color = spec.accent) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = color;
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 0.16;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(-r * 0.55, -r * 0.3);
    ctx.lineTo(-r * 0.2, 0);
    ctx.lineTo(-r * 0.55, r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  if (!active && spec.boss !== 'steel-behemoth')
    drawBossWindup(ctx, spec, source, bossContactPoint(zones[0]), charge);
  // Ultimate accents are bounded to the cast clock, not a second particle loop.
  // The short impact outline follows actual zones, including their safe corridors.
  if (spec.slot === 'r') {
    ctx.save();
    if (!active && spec.boss !== 'steel-behemoth') {
      ctx.globalAlpha = alpha * charge * 0.65;
      for (let i = 0; i < 2; i++) {
        const radius = 3 + (1 - charge) * (8 + i * 3);
        ring(source.x, source.y, radius, 0.2 + charge * 0.3, i ? spec.color : spec.accent);
      }
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4 + age / 1800;
        const radius = 3 + (1 - charge) * 12;
        shard(
          source.x + Math.cos(angle) * radius,
          source.y + Math.sin(angle) * radius,
          0.3 + charge * 0.6,
          angle + Math.PI,
        );
      }
    } else if (impactAge < 280) {
      ctx.globalAlpha = alpha * (1 - impactAge / 280) * 0.65;
      ctx.strokeStyle = spec.accent;
      for (const zone of zones) {
        ctx.save();
        clipBossStrikeZone(ctx, zone);
        ctx.lineWidth = 0.7;
        traceBossZone(ctx, zone);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }
  for (const [index, z] of zones.entries()) {
    ctx.save();
    const headAnchors = ghidorahMouthsFor(spec.phase).map((m) => [m.x / 256, m.y / 256]);
    const source =
      spec.boss === 'ghidorah-turtle'
        ? atAnchor(
            spec.slot === 'e'
              ? [index % 2 ? 0.82 : 0.18, 0.43]
              : headAnchors[
                  ghidorahStrikeHeads(spec, zones.length)[
                    index % ghidorahStrikeHeads(spec, zones.length).length
                  ]
                ],
          )
        : atAnchor(anchor);
    const target = bossContactPoint(z);
    const dx = target.x - source.x,
      dy = target.y - source.y;
    const angle = Math.atan2(dy, dx),
      nx = -Math.sin(angle),
      ny = Math.cos(angle);
    let x = source.x + dx * travel,
      y = source.y + dy * travel;
    ctx.save();
    if (
      !active &&
      age >= spec.windup - 550 &&
      ['beam', 'rail'].includes(spec.motif) &&
      z.shape === 'line'
    ) {
      ctx.globalAlpha = 0.12;
      curve(
        [
          source.x,
          source.y,
          source.x + dx / 3,
          source.y + dy / 3,
          source.x + (dx * 2) / 3,
          source.y + (dy * 2) / 3,
          target.x,
          target.y,
        ],
        0.12,
        spec.accent,
      );
    }
    const extension = spec.slot === 'q' && ['tendril', 'chains', 'hoses'].includes(spec.motif);
    if (extension) {
      drawBossExtension(ctx, spec, source, target, travel, age - spec.windup);
    } else if (['orbs', 'drones', 'missiles', 'pools', 'eyes'].includes(spec.motif)) {
      if (age > spec.windup - 260 && !active) {
        const lift = Math.sin(travel * Math.PI) * (spec.motif === 'missiles' ? 10 : 6);
        const py = y - lift;
        // Sample the actual projectile equation rather than an unrelated Bezier
        // trail. Its tangent also controls the physical missile/drone heading.
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = 0.3;
        ctx.beginPath();
        ctx.moveTo(source.x, source.y);
        for (let segment = 1; segment <= 8; segment++) {
          const t = (travel * segment) / 8;
          ctx.lineTo(
            source.x + dx * t,
            source.y + dy * t - Math.sin(t * Math.PI) * (spec.motif === 'missiles' ? 10 : 6),
          );
        }
        ctx.stroke();
        const flightAngle = Math.atan2(
          dy - Math.cos(travel * Math.PI) * Math.PI * (spec.motif === 'missiles' ? 10 : 6),
          dx,
        );
        if (spec.motif === 'missiles') {
          ctx.save();
          ctx.translate(x, py);
          ctx.rotate(flightAngle);
          ctx.fillStyle = spec.color;
          ctx.strokeStyle = spec.accent;
          ctx.lineWidth = 0.16;
          ctx.beginPath();
          ctx.moveTo(2.1, 0);
          ctx.lineTo(0.7, -0.55);
          ctx.lineTo(-1.7, -0.55);
          ctx.lineTo(-1.7, 0.55);
          ctx.lineTo(0.7, 0.55);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = spec.accent;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(-0.6, side * 0.4);
            ctx.lineTo(-2, side * 1.1);
            ctx.lineTo(-1.7, 0);
            ctx.closePath();
            ctx.fill();
          }
          curve([-1.8, 0, -2.3, -0.3, -3.1, 0.3, -4, 0], 0.55, spec.accent);
          for (let k = 0; k < 5; k++) {
            ctx.globalAlpha = alpha * (1 - k / 5) * 0.3;
            bead(-4 - k * 1.1, Math.sin(k + travel * 6) * 0.25, 0.3 + k * 0.12);
          }
          ctx.restore();
        } else if (spec.motif === 'drones') {
          ctx.save();
          ctx.translate(x, py);
          ctx.rotate(flightAngle);
          ctx.fillStyle = spec.color;
          ctx.fillRect(-1, -0.6, 2, 1.2);
          ctx.fillStyle = spec.accent;
          ctx.beginPath();
          ctx.moveTo(1.5, 0);
          ctx.lineTo(-0.7, -0.35);
          ctx.lineTo(-0.7, 0.35);
          ctx.closePath();
          ctx.fill();
          for (const s of [-1, 1]) {
            ring(0, s * 1.1, 0.75, 0.2, spec.accent);
            ctx.strokeStyle = spec.accent;
            ctx.beginPath();
            ctx.moveTo(-1, s * 1.1);
            ctx.lineTo(1, s * 1.1);
            ctx.stroke();
          }
          ctx.restore();
        } else {
          bead(x, py, 1.3, 1.3, spec.color);
          bead(x - 0.3, py - 0.3, 0.5, 0.5, spec.accent);
        }
      }
      if (active) {
        clipBossStrikeZone(ctx, z);
        const r = z.r * (0.3 + 0.7 * phase);
        if (spec.motif === 'eyes') {
          ctx.fillStyle = spec.color;
          ctx.beginPath();
          ctx.ellipse(z.x, z.y, z.r * 0.85, z.r * 0.38, 0, 0, Math.PI * 2);
          ctx.fill();
          bead(z.x, z.y, 0.65, 1.8, spec.accent);
          for (let k = 0; k < 4; k++)
            shard(
              z.x + Math.cos((k * Math.PI) / 2) * z.r,
              z.y + Math.sin((k * Math.PI) / 2) * z.r,
              0.7,
              (k * Math.PI) / 2,
            );
        } else {
          ring(z.x, z.y, r, 0.65 * (1 - phase) + 0.15, spec.accent);
          bead(z.x, z.y, z.r * 0.45 * (1 - phase), z.r * 0.25 * (1 - phase), spec.color);
        }
        if (spec.motif === 'pools')
          for (let k = 0; k < 5; k++) {
            const a = k * 2.4;
            bead(z.x + Math.cos(a) * z.r * 0.5, z.y + Math.sin(a) * z.r * 0.5, 1.4, 1, spec.color);
          }
      }
    } else if (z.shape === 'line' && active) {
      const anchored = !['cross', 'rifts', 'prism'].includes(spec.motif);
      const start = anchored ? source : z;
      ctx.translate(start.x, start.y);
      ctx.rotate(Math.atan2(z.y2 - start.y, z.x2 - start.x));
      const L = Math.max(0.01, Math.hypot(z.x2 - start.x, z.y2 - start.y));
      if (['beam', 'rail'].includes(spec.motif)) {
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = z.w * (0.35 + 0.4 * Math.sin(phase * Math.PI));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(L, 0);
        ctx.stroke();
        ctx.strokeStyle = spec.accent;
        ctx.lineWidth = 0.5;
        ctx.stroke();
        for (let k = 0; k < 6; k++)
          shard((L * (k / 6 + phase / 6)) % L, Math.sin(k * 4 + phase * 6) * z.w * 0.3, 0.65, 0);
      } else if (spec.motif !== 'pincer') {
        drawBossLane(ctx, spec, z.w, L, phase, age);
      }
    } else if (z.shape !== 'line' && active) {
      clipBossStrikeZone(ctx, z);
      drawBossArea(ctx, spec, z, phase, age);
    }
    ctx.restore();
    ctx.save();
    if (active) clipBossStrikeZone(ctx, z);
    paintBossMaterial(ctx, spec, z, source, target, age, index);
    paintBossSilhouette(ctx, spec, z, age);
    paintBossFinish(ctx, spec, z, age, true);
    ctx.restore();
    ctx.restore();
    paintBossWeapon(ctx, spec, z, source, target, age);
    if (spec.boss === 'mutalith' && spec.slot === 'e') paintStationaryTornado(ctx, spec, z, age);
  }
  ctx.restore();
}

function clipBossStrikeZone(ctx, z) {
  if (z.shape !== 'line') traceBossZone(ctx, z);
  else {
    const a = Math.atan2(z.y2 - z.y, z.x2 - z.x),
      r = z.w / 2,
      nx = -Math.sin(a) * r,
      ny = Math.cos(a) * r;
    ctx.beginPath();
    ctx.moveTo(z.x + nx, z.y + ny);
    ctx.lineTo(z.x2 + nx, z.y2 + ny);
    ctx.arc(z.x2, z.y2, r, a + Math.PI / 2, a - Math.PI / 2, true);
    ctx.lineTo(z.x - nx, z.y - ny);
    ctx.arc(z.x, z.y, r, a - Math.PI / 2, a + Math.PI / 2, true);
    ctx.closePath();
  }
  ctx.clip('evenodd');
}

function bossContactPoint(zone) {
  if (zone.shape === 'line') return { x: zone.x2, y: zone.y2 };
  if (zone.shape === 'sector')
    return {
      x: zone.x + Math.cos(zone.direction) * zone.r * 0.68,
      y: zone.y + Math.sin(zone.direction) * zone.r * 0.68,
    };
  return zone;
}

function strokeBossArt(ctx, points, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function fillBossFacet(ctx, points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function drawBossExtension(ctx, spec, source, target, travel, elapsed) {
  if (elapsed < -260 || elapsed > 340) return;
  const contact = elapsed >= 0;
  const attack = contact ? 1 - Math.min(1, elapsed / 340) : travel ** 2;
  const distance = Math.hypot(target.x - source.x, target.y - source.y);
  const reach = attack * distance;
  if (reach < 0.75) return;
  ctx.save();
  ctx.translate(source.x, source.y);
  ctx.rotate(Math.atan2(target.y - source.y, target.x - source.x));
  ctx.globalAlpha *= contact ? 1 - Math.max(0, elapsed / 340) * 0.55 : Math.min(1, attack * 2);
  if (spec.motif === 'chains') {
    // Each steel link is independent. The gaps remain visible even at full extension.
    const step = reach / 8;
    for (let index = 0; index < 8; index++) {
      const x = (index + 0.5) * step;
      const span = step * 0.49;
      const y = Math.sin((index * Math.PI) / 8) * (1 - attack) * 1.7;
      const width = index % 2 ? 0.39 : 0.78;
      const link = [
        [x - span, y],
        [x - span * 0.6, y - width],
        [x + span * 0.58, y - width],
        [x + span, y],
        [x + span * 0.59, y + width],
        [x - span * 0.61, y + width],
        [x - span, y],
      ];
      strokeBossArt(ctx, link, '#20232e', 0.5);
      strokeBossArt(ctx, link, index % 2 ? spec.color : spec.accent, 0.22);
    }
    fillBossFacet(
      ctx,
      [
        [reach - 2.2, -0.9],
        [reach, -0.52],
        [reach + 1.6, 0],
        [reach, 0.52],
        [reach - 2.2, 0.9],
      ],
      spec.accent,
    );
  } else if (spec.motif === 'hoses') {
    // A bolted elbow joint and accordion housing give the pipe a rigid silhouette.
    const elbow = reach * 0.48;
    const bend = Math.min(3.2, reach * 0.09) * (1.2 - attack * 0.4);
    const pipe = [
      [0, 0],
      [elbow - bend, 0],
      [elbow, -bend],
      [reach - bend, -bend],
      [reach, 0],
    ];
    strokeBossArt(ctx, pipe, '#252119', 1.85);
    strokeBossArt(ctx, pipe, spec.color, 1.25);
    strokeBossArt(
      ctx,
      [
        [elbow, -bend - 0.32],
        [reach - bend, -bend - 0.32],
      ],
      spec.accent,
      0.2,
    );
    for (let i = 1; i < 7; i++) {
      const x = elbow + ((reach - elbow - bend) * i) / 7;
      strokeBossArt(
        ctx,
        [
          [x, -bend - 0.67],
          [x, -bend + 0.63],
        ],
        '#30291e',
        0.25,
      );
    }
    fillBossFacet(
      ctx,
      [
        [reach - 1.2, -1],
        [reach + 0.75, -0.7],
        [reach + 0.75, 0.65],
        [reach - 1.2, 1],
      ],
      spec.accent,
    );
  } else {
    const deep = spec.boss === 'cthulhu';
    const raised = Math.min(3.4, reach * 0.11) * (0.35 + 0.65 * Math.sin(attack * Math.PI));
    const width = deep ? 1.2 : 0.9;
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.moveTo(0, -width);
    ctx.quadraticCurveTo(reach * 0.53, -raised - width, reach, 0);
    ctx.quadraticCurveTo(reach * 0.52, -raised + width, 0, width);
    ctx.closePath();
    ctx.fill();
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      const x = reach * t;
      const y = -4 * raised * t * (1 - t) + width * 0.22;
      if (deep) {
        ctx.strokeStyle = spec.accent;
        ctx.lineWidth = 0.19;
        ctx.beginPath();
        ctx.ellipse(x, y, 0.28 * (1.25 - t), 0.39 * (1.25 - t), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        fillBossFacet(
          ctx,
          [
            [x - 0.65, y],
            [x, y - 0.55],
            [x + 0.58, y - 0.12],
            [x + 0.14, y + 0.27],
          ],
          spec.accent,
        );
      }
    }
  }
  ctx.restore();
}

function drawBossLane(ctx, spec, width, length, phase, age) {
  const reach = length * (0.4 + phase * 0.6);
  const end = reach * (1 - phase * 0.08);
  if (['cross', 'rifts'].includes(spec.motif)) {
    // Broken planar edges part at impact, leaving sharp seams instead of cords.
    for (let i = 0; i < 6; i++) {
      const x = (length * i) / 6;
      const span = length / 6;
      const side = i % 2 ? -1 : 1;
      fillBossFacet(
        ctx,
        [
          [x, 0],
          [x + span * 0.63, -side * width * 0.35],
          [x + span, 0],
          [x + span * 0.32, side * width * 0.25],
        ],
        spec.color,
      );
      strokeBossArt(
        ctx,
        [
          [x, 0],
          [x + span * 0.46, side * 0.24],
          [x + span, 0],
        ],
        spec.accent,
        0.24,
      );
    }
  } else if (spec.motif === 'stones') {
    for (let i = 0; i < 6; i++) {
      const x = (end * (i + 0.2)) / 6;
      const lift = (0.85 + (i % 2) * 0.65) * (1 - phase * 0.4);
      fillBossFacet(
        ctx,
        [
          [x - 0.9, width * 0.24],
          [x - 0.3, -lift],
          [x + 0.6, -lift * 0.72],
          [x + 1.1, width * 0.18],
        ],
        spec.color,
      );
      strokeBossArt(
        ctx,
        [
          [x - 0.8, width * 0.23],
          [x - 0.3, -lift],
          [x + 0.6, -lift * 0.72],
        ],
        spec.accent,
        0.16,
      );
    }
  } else if (['flame', 'spray'].includes(spec.motif)) {
    const flame = spec.motif === 'flame';
    for (let i = 0; i < 7; i++) {
      const x = (end * (i + 0.4)) / 7;
      const s = (0.6 + 0.4 * Math.sin(i * 2 + age / 74)) * width * (flame ? 0.54 : 0.3);
      fillBossFacet(
        ctx,
        [
          [x - 1.2, -s * 0.5],
          [x, -s],
          [x + 2.6, 0],
          [x - 0.3, s],
          [x - 1.35, s * 0.4],
        ],
        i % 2 ? spec.color : spec.accent,
      );
    }
  } else {
    // Blades and dashes have a solid bevel and brief, straight pressure trails.
    const thickness = Math.min(2.7, width * (spec.motif === 'dash' ? 0.24 : 0.44));
    const shoulder = end * (spec.motif === 'dash' ? 0.37 : 0.72);
    fillBossFacet(
      ctx,
      [
        [0, 0],
        [shoulder, -thickness],
        [end, 0],
        [end * 0.61, thickness * 0.58],
      ],
      spec.color,
    );
    strokeBossArt(
      ctx,
      [
        [end * 0.18, -thickness * 0.18],
        [shoulder, -thickness],
        [end, 0],
      ],
      spec.accent,
      spec.slot === 'r' ? 0.42 : 0.24,
    );
    for (const side of [-1, 1]) {
      const start = end * (side > 0 ? 0.26 : 0.38);
      strokeBossArt(
        ctx,
        [
          [start, side * thickness],
          [end * 0.92, side * thickness * 0.38],
        ],
        spec.accent,
        0.16,
      );
    }
  }
}

function drawBossArea(ctx, spec, zone, phase, age) {
  const outer = zone.r;
  const inner = zone.shape === 'ring' ? zone.inner : 0;
  const travel = Math.max(0, Math.min(1, phase));
  const sector = zone.shape === 'sector';
  const halfAngle = sector ? zone.angle / 2 : Math.PI;
  const radius = inner + (outer - inner) * (0.34 + travel * 0.6);
  const heading = sector ? zone.direction : 0;
  ctx.save();
  ctx.translate(zone.x, zone.y);
  ctx.rotate(heading);
  if (['blades', 'wings', 'dash'].includes(spec.motif)) {
    const angle = Math.min(halfAngle, 0.26 + travel * 0.55);
    const points = [
      [radius * 0.55, -radius * Math.sin(angle)],
      [radius * 0.8, -radius * Math.sin(angle) * 0.68],
      [radius, 0.04],
      [radius * 0.7, radius * Math.sin(angle) * 0.81],
      [radius * 0.34, radius * 0.17],
    ];
    fillBossFacet(ctx, points, spec.color);
    strokeBossArt(ctx, points.slice(0, 4), spec.accent, 0.25 + 0.28 * (1 - travel));
    strokeBossArt(
      ctx,
      [
        [0, 0],
        [radius * 0.66, -radius * 0.14],
        [radius * 0.95, 0],
      ],
      spec.accent,
      0.18,
    );
  } else if (['stomp', 'shock', 'stones'].includes(spec.motif)) {
    const bars = sector ? 5 : 8;
    for (let i = 0; i < bars; i++) {
      const a = sector ? (i / (bars - 1) - 0.5) * halfAngle * 1.85 : (i / bars) * Math.PI * 2;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const start = inner || radius * 0.23;
      const face = radius * (0.65 + (i % 3) * 0.13);
      const split = Math.min(2.7, radius * 0.16);
      const chip = [
        [dx * start, dy * start],
        [dx * face - dy * split, dy * face + dx * split - 0.35],
        [dx * radius, dy * radius],
      ];
      strokeBossArt(ctx, chip, spec.color, 0.85 * (1 - travel * 0.55));
      strokeBossArt(ctx, chip, spec.accent, 0.22);
      if (spec.motif !== 'shock')
        fillBossFacet(
          ctx,
          [
            [dx * face - 0.6, dy * face],
            [dx * face, dy * face - split],
            [dx * face + 0.8, dy * face - 0.28],
          ],
          spec.accent,
        );
    }
  } else if (['steam', 'plague', 'spray'].includes(spec.motif)) {
    for (let i = 0; i < 6; i++) {
      const turn = (i / 5 - 0.5) * halfAngle * 1.75;
      const reach = inner + (radius - inner) * (0.62 + (i % 3) * 0.15);
      const steam = spec.motif === 'steam';
      const x = Math.cos(turn) * reach;
      const y = Math.sin(turn) * reach - (steam ? travel * 3.1 : travel * 1.1);
      ctx.globalAlpha = (1 - travel * 0.8) * (steam ? 0.28 : 0.44);
      ctx.fillStyle = spec.color;
      ctx.beginPath();
      ctx.ellipse(
        x,
        y,
        0.65 + travel * 2.1,
        0.55 + travel * (steam ? 2.8 : 1.4),
        turn * 0.2,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.fillStyle = spec.accent;
      ctx.beginPath();
      ctx.ellipse(
        x + 0.1,
        y - 0.4,
        0.3 + travel * 0.64,
        0.18 + travel * 0.43,
        turn,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  } else {
    const deep = spec.boss === 'cthulhu';
    const facets = spec.boss === 'prismatic-void' || spec.boss === 'greeza';
    const crystal = spec.boss === 'mutalith';
    const fire = spec.boss === 'hyper-zetton';
    for (let i = 0; i < 6; i++) {
      const a =
        -halfAngle + (i / 6) * halfAngle * 2 + 0.2 + (spec.motif === 'spiral' ? travel * 0.55 : 0);
      const sweep = (halfAngle / 7) * (deep ? 1.35 : 0.85);
      const da = facets ? 0 : Math.sin(age / 125 + i) * 0.045;
      const size = radius * (0.44 + (i % 3) * 0.12);
      const edge = radius * (1 - (i % 2) * 0.16);
      if (deep) {
        ctx.strokeStyle = i % 2 ? spec.accent : spec.color;
        ctx.lineWidth = 0.55 + (1 - travel) * (i % 2 ? 0.66 : 1.45);
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(inner, edge), a - sweep, a + sweep + da);
        ctx.stroke();
        ctx.strokeStyle = spec.accent;
        ctx.lineWidth = 0.16;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(inner, edge * 0.94), a - sweep * 0.6, a + sweep * 0.8);
        ctx.stroke();
      } else {
        const point = (r, direction) => [r * Math.cos(direction), r * Math.sin(direction)];
        const heel = point(Math.max(inner, size), a - sweep);
        const tip = point(edge, a + (fire ? sweep * 0.42 : da));
        const base = point(Math.max(inner, size * 0.85), a + sweep);
        fillBossFacet(ctx, [heel, point(edge * 0.85, a - sweep * 0.62), tip, base], spec.color);
        strokeBossArt(ctx, [heel, tip, base], spec.accent, crystal || facets ? 0.32 : 0.2);
      }
    }
  }
  ctx.restore();
}

const bossFinishProfiles = {
  mutalith: ['shards', 1.18, 0.9, 1.9],
  cthulhu: ['wash', 0.85, 0.56, 1.3],
  gatanozoa: ['fault', 0.98, 0.9, 0.9],
  arkveld: ['cut', 1.0, 0.96, 1.28],
  greeza: ['rift', 0.85, 0.92, 1.12],
  'hyper-zetton': ['blast', 1.02, 0.85, 1.55],
  colossal: ['fault', 1.25, 0.84, 1.16],
  'steel-behemoth': ['blast', 1.18, 0.8, 0.93],
  'prismatic-void': ['shards', 0.88, 0.96, 1.33],
  gyo: ['wash', 0.98, 0.66, 0.88],
  'ghidorah-turtle': ['arc', 1.05, 0.86, 1.52],
  'gleam-eyes': ['cut', 0.85, 0.91, 1.7],
  'dark-zagi': ['arc', 0.93, 0.75, 1.41],
  'sealed-titan': ['sigil', 1.08, 0.81, 1.37],
  'orbital-mech': ['plasma', 0.86, 0.75, 0.99],
};

function drawBossWindup(ctx, spec, point, aim, charge) {
  const direction = Math.atan2(aim.y - point.y, aim.x - point.x);
  const size = 0.8 + charge * (spec.slot === 'r' ? 3.2 : 1.9);
  const form = bossFinishProfiles[spec.boss][0];
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(direction);
  ctx.globalAlpha = (0.42 + charge * 0.48) * (spec.slot === 'r' ? 0.96 : 0.78);
  if (form === 'wash') {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i ? spec.accent : spec.color;
      ctx.beginPath();
      ctx.ellipse(
        -i * size * 0.25,
        -i * size * 0.32,
        size * (1 - i * 0.4),
        size * (0.33 - i * 0.15),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  } else if (form === 'sigil' || form === 'rift' || form === 'shards') {
    const sides = form === 'sigil' ? 4 : 3;
    for (let i = 0; i < sides; i++) {
      const angle = (i * Math.PI * 2) / sides;
      const x = Math.cos(angle) * size;
      const y = Math.sin(angle) * size;
      fillBossFacet(
        ctx,
        [
          [x, y],
          [Math.cos(angle - 0.25) * size * 0.7, Math.sin(angle - 0.25) * size * 0.7],
          [0, 0],
          [Math.cos(angle + 0.25) * size * 0.75, Math.sin(angle + 0.25) * size * 0.75],
        ],
        i % 2 ? spec.color : spec.accent,
      );
    }
  } else if (form === 'cut' || form === 'fault' || spec.motif === 'shock') {
    // A tight bevel or armour plate at the limb communicates where the swing starts.
    fillBossFacet(
      ctx,
      [
        [-size, 0],
        [-size * 0.33, -size * 0.57],
        [size * 0.98, 0],
        [-size * 0.3, size * 0.58],
      ],
      spec.color,
    );
    strokeBossArt(
      ctx,
      [
        [-size * 0.8, 0.03],
        [-size * 0.3, -size * 0.57],
        [size * 0.98, 0],
      ],
      spec.accent,
      0.23 + charge * 0.08,
    );
  } else {
    for (const side of [-1, 1]) {
      strokeBossArt(
        ctx,
        [
          [-size, side * size * 0.8],
          [-size * 0.2, side * size * 0.5],
          [size * 0.1, side * size * 0.22],
        ],
        spec.color,
        0.44,
      );
      strokeBossArt(
        ctx,
        [
          [-size * 0.36, side * size * 0.48],
          [size * 0.65, side * size * 0.16],
        ],
        spec.accent,
        0.16 + charge * 0.16,
      );
    }
  }
  ctx.restore();
}

function paintBossFinish(ctx, spec, zone, age, clipped = false) {
  const elapsed = age - spec.windup;
  if (elapsed < 0 || elapsed >= 490) return;
  const [form, force, spread, lift] = bossFinishProfiles[spec.boss];
  const linear = zone.shape === 'line';
  const origin = bossContactPoint(zone);
  const range = linear ? zone.w * 0.95 : zone.r * 0.68;
  const r = Math.max(
    0.24,
    Math.min(8.5, range * force) * (0.23 + 0.77 * Math.min(1, elapsed / 280)),
  );
  const t = elapsed / 490;
  const intensity = spec.slot === 'r' ? 1 : 0.77;
  ctx.save();
  if (!clipped) clipBossStrikeZone(ctx, zone);
  ctx.translate(origin.x, origin.y);
  if (linear) ctx.rotate(Math.atan2(zone.y2 - zone.y, zone.x2 - zone.x));
  else if (zone.shape === 'sector') ctx.rotate(zone.direction);
  ctx.globalAlpha = intensity * (1 - t) ** 1.5;
  if (form === 'blast' || form === 'plasma') {
    const flame = form === 'blast';
    const ordnance = spec.boss === 'steel-behemoth';
    const height = 0.82 + t * 0.5;
    const flash = ctx.createRadialGradient?.(0, 0, 0, 0, 0, r * height);
    if (flash?.addColorStop) {
      flash.addColorStop(0, ordnance ? '#fff2c5' : spec.accent);
      flash.addColorStop(0.45 - t * 0.2, ordnance ? '#e77b36' : spec.color);
      if (ordnance) flash.addColorStop(0.77, '#664339');
      flash.addColorStop(1, 'transparent');
    }
    ctx.fillStyle = flash?.addColorStop ? flash : spec.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.95, r * height, 0, 0, Math.PI * 2);
    ctx.fill();
    const pitch = flame ? 0.34 : 0.2;
    ctx.strokeStyle = ordnance ? '#f3b779' : spec.accent;
    ctx.lineWidth = 0.22 + (1 - t) * 0.24;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * (0.92 + t * 0.28), r * pitch, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (form === 'wash') {
    for (let i = 0; i < 2; i++) {
      ctx.strokeStyle = i ? spec.accent : spec.color;
      ctx.lineWidth = 0.42 - i * 0.18;
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        r * (0.74 + i * 0.22),
        r * spread * (0.68 + i * 0.13),
        0,
        0.08,
        Math.PI * (1.85 - t * 0.3),
      );
      ctx.stroke();
    }
  } else if (form === 'sigil' || form === 'rift') {
    const corners = form === 'sigil' ? 4 : 3;
    const spin = (form === 'sigil' ? 0.5 : -0.82) + (spec.phase - 1) * 0.17;
    const points = Array.from({ length: corners + 1 }, (_, i) => {
      const angle = spin + (i / corners) * Math.PI * 2;
      return [Math.cos(angle) * r, Math.sin(angle) * r * spread];
    });
    strokeBossArt(ctx, points, spec.accent, 0.24);
    strokeBossArt(
      ctx,
      points.map(([x, y]) => [x * 0.62, y * 0.62]),
      spec.color,
      0.45,
    );
  } else if (form === 'cut') {
    fillBossFacet(
      ctx,
      [
        [-r, r * 0.2],
        [r * 0.16, -r * 0.46],
        [r, -r * 0.38],
        [r * 0.27, -r * 0.14],
      ],
      spec.color,
    );
    strokeBossArt(
      ctx,
      [
        [-r, r * 0.2],
        [r * 0.16, -r * 0.46],
        [r, -r * 0.38],
      ],
      spec.accent,
      0.32,
    );
  }
  if (zone.shape === 'ring') {
    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = 0.22;
    ctx.beginPath();
    ctx.arc(0, 0, zone.inner + (zone.r - zone.inner) * (0.18 + t * 0.75), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const pieces = spec.phase === 3 ? 5 : 4;
  for (let i = 0; i < pieces; i++) {
    const a = i * 2.4 + (spec.phase - 1) * 0.28;
    const x = r * Math.cos(a) * (0.55 + (i % 3) * 0.17);
    const y = r * Math.sin(a) * spread;
    const raise = Math.sin(t * Math.PI) * lift;
    if (form === 'fault' || form === 'arc') {
      strokeBossArt(
        ctx,
        [
          [x * 0.22, y * 0.22],
          [x * 0.61 - 0.4, y * 0.55],
          [x * 0.77 + 0.34, y * 0.65],
          [x, y],
        ],
        i % 2 ? spec.color : spec.accent,
        0.16 + (1 - t) * 0.27,
      );
    } else if (form === 'wash') {
      ctx.fillStyle = i % 2 ? spec.color : spec.accent;
      ctx.beginPath();
      ctx.ellipse(
        x,
        y - raise,
        Math.max(0.13, 0.45 - t * 0.26),
        0.2 + raise * 0.18,
        a,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    } else {
      fillBossFacet(
        ctx,
        [
          [x - 0.55, y - raise],
          [x + 0.22, y - raise - 0.66],
          [x + 0.62, y - raise + 0.22],
        ],
        i % 2 ? spec.color : spec.accent,
      );
    }
  }
  ctx.restore();
}

function drawGhidorahStrike(ctx, spec, zones, age, anchor) {
  const elapsed = age - spec.windup,
    active = elapsed >= 0;
  if (elapsed > 550) return;
  const mouths = ghidorahMouthsFor(spec.phase),
    heads = ghidorahStrikeHeads(spec, zones.length);
  const stroke = (points, width, color, alpha = 1) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  zones.forEach((zone, i) => {
    const mouth = mouths[heads[i % heads.length]],
      wing = spec.slot === 'e';
    const from = anchor(wing ? [i % 2 ? 0.82 : 0.18, 0.43] : [mouth.x / 256, mouth.y / 256]);
    const floor = zone.shape === 'line' ? { x: zone.x2, y: zone.y2 } : { x: zone.x, y: zone.y };
    const target = floor;
    if (!active) {
      const charge = Math.max(0, Math.min(1, age / spec.windup));
      ctx.globalAlpha = 0.25 + charge * 0.6;
      ctx.fillStyle = spec.color;
      ctx.beginPath();
      ctx.arc(from.x, from.y, 0.3 + charge * 1.3, 0, Math.PI * 2);
      ctx.fill();
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI * 2) / 3 + age / 230,
          r = 2.8 - charge * 1.2;
        stroke(
          [
            [from.x + Math.cos(a) * r, from.y + Math.sin(a) * r],
            [from.x + Math.cos(a + 0.3) * r * 0.45, from.y + Math.sin(a + 0.3) * r * 0.45],
            [from.x, from.y],
          ],
          0.18,
          spec.accent,
          charge * 0.8,
        );
      }
      if (!wing && age >= spec.windup - 550)
        stroke(
          [
            [from.x, from.y],
            [target.x, target.y],
          ],
          0.12,
          spec.accent,
          0.12,
        );
      return;
    }
    const fade = Math.max(0, 1 - elapsed / 550),
      dx = target.x - from.x,
      dy = target.y - from.y;
    if (wing) {
      const angle = zone.shape === 'sector' ? zone.direction : Math.atan2(dy, dx),
        reach = (zone.r || Math.hypot(dx, dy)) * (0.3 + Math.min(1, elapsed / 280) * 0.65);
      ctx.save();
      ctx.translate(from.x, from.y);
      ctx.rotate(angle);
      ctx.globalAlpha = fade * 0.8;
      ctx.fillStyle = spec.color;
      ctx.strokeStyle = spec.accent;
      ctx.lineWidth = 0.32;
      ctx.beginPath();
      ctx.moveTo(reach * 0.2, -1);
      ctx.lineTo(reach * 0.53, -4.6);
      ctx.lineTo(reach * 0.67, -2.4);
      ctx.lineTo(reach, -0.2);
      ctx.lineTo(reach * 0.69, 1.3);
      ctx.lineTo(reach * 0.52, 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      for (let k = 0; k < 5; k++)
        stroke(
          [
            [reach * (0.3 + k * 0.11), -1],
            [reach * (0.26 + k * 0.11), -2.5],
            [reach * (0.39 + k * 0.11), -0.4],
          ],
          0.2,
          spec.accent,
          fade,
        );
      ctx.restore();
      return;
    }
    // The aerial ray starts at the real mouth, never at a clipped ground capsule.
    const length = Math.hypot(dx, dy) || 1,
      nx = -dy / length,
      ny = dx / length,
      points = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      points.push([from.x + dx * t, from.y + dy * t]);
    }
    stroke(points, spec.slot === 'r' ? 2.1 : 1.55, spec.color, fade * 0.65);
    stroke(points, spec.slot === 'r' ? 0.85 : 0.58, spec.accent, fade);
    stroke(
      [
        [from.x, from.y],
        [target.x, target.y],
      ],
      0.18,
      'white',
      fade * 0.9,
    );
    for (const k of spec.phase === 3 ? [2, 4, 6] : [3, 6]) {
      const p = points[k],
        side = k === 3 ? -1 : 1;
      stroke(
        [
          p,
          [p[0] + nx * side * 2 - dx * 0.025, p[1] + ny * side * 2 - dy * 0.025],
          [p[0] + nx * side * 3 + dx * 0.03, p[1] + ny * side * 3 + dy * 0.03],
        ],
        0.2,
        spec.accent,
        fade * 0.8,
      );
    }
    ctx.save();
    clipBossStrikeZone(ctx, zone);
    ctx.globalAlpha = fade * 0.8;
    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(floor.x, floor.y, 0.5 + Math.min(2, elapsed / 100), 0, Math.PI * 2);
    ctx.fill();
    for (let k = 0; k < 5; k++) {
      const a = k * 2.4,
        r = 1 + elapsed / 160;
      stroke(
        [
          [floor.x + Math.cos(a) * r * 0.5, floor.y + Math.sin(a) * r * 0.5],
          [floor.x + Math.cos(a) * r, floor.y + Math.sin(a) * r],
        ],
        0.25,
        spec.color,
        fade,
      );
    }
    ctx.restore();
  });
  ctx.restore();
}

// A vertical volume above a fixed ground disk; it never chases the target or adds hits.
function paintStationaryTornado(ctx, spec, z, age) {
  const elapsed = age - spec.windup;
  if (z.shape !== 'circle' || elapsed < -220 || elapsed > 500) return;
  const growth = Math.max(0, Math.min(1, (elapsed + 220) / 300));
  const fade = Math.min(1, (500 - elapsed) / 220),
    r = z.r * 0.7,
    height = z.r * 1.65 * growth;
  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.globalAlpha = fade * 0.65;
  ctx.strokeStyle = spec.color;
  ctx.lineWidth = 0.6;
  for (let strand = 0; strand < 3; strand++) {
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const t = i / 20,
        a = t * Math.PI * 5 + age / 95 + (strand * Math.PI * 2) / 3;
      const x = Math.cos(a) * r * (0.16 + t * 0.7),
        y = -height * t + Math.sin(a) * r * 0.2;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = spec.accent;
  ctx.lineWidth = 0.25;
  for (let i = 0; i < 8; i++) {
    const t = (i / 8 + age / 1200) % 1,
      a = i * 2.4 + age / 170;
    const x = Math.cos(a) * r * (0.2 + t * 0.5),
      y = -height * t + Math.sin(a) * r * 0.15;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.strokeRect(-0.4, -0.3, 0.8, 0.6);
    ctx.restore();
  }
  ctx.restore();
}

// R4 physical silhouettes: actual armour/weapon faces rather than a recoloured whip.
function paintBossWeapon(ctx, spec, zone, source, target, age) {
  const elapsed = age - spec.windup;
  if (elapsed < -180 || elapsed > 420) return;
  const kind =
    spec.boss === 'sealed-titan'
      ? spec.motif === 'blades'
        ? 'fist'
        : spec.motif === 'stomp'
          ? 'foot'
          : ''
      : spec.boss === 'dark-zagi' && spec.slot === 'q'
        ? 'fist'
        : spec.boss === 'gleam-eyes' && spec.slot !== 'e'
          ? 'sword'
          : spec.boss === 'hyper-zetton' && spec.slot === 'q'
            ? 'scythe'
            : spec.boss === 'arkveld'
              ? 'chainblade'
              : spec.boss === 'dark-zagi' && spec.slot === 'e'
                ? 'wingblade'
                : spec.boss === 'gatanozoa' && spec.slot === 'q'
                  ? 'claw'
                  : spec.boss === 'colossal' && spec.slot === 'q'
                    ? 'foot'
                    : spec.boss === 'colossal' && spec.slot === 'e'
                      ? 'arm'
                      : spec.boss === 'prismatic-void' && spec.slot === 'q'
                        ? 'prism'
                        : spec.boss === 'ghidorah-turtle' && spec.slot === 'e'
                          ? 'wingblade'
                          : '';
  if (!kind) return;
  const t = Math.max(0, Math.min(1, elapsed / 420));
  // Contact timing stays authoritative. The follow-through depends on mass:
  // a snapping claw recoils quickly, while a heavy blade travels through.
  const heavy = ['foot', 'arm', 'sword', 'chainblade'].includes(kind);
  const followThrough = heavy ? 1 - t ** 1.5 : (1 - t) ** 2.5;
  const thrust = elapsed < 0 ? Math.max(0, (1 + elapsed / 180) ** 3) : followThrough;
  const angle =
    zone.shape === 'sector' ? zone.direction : Math.atan2(target.y - source.y, target.x - source.x);
  const length = zone.shape === 'line' ? Math.hypot(zone.x2 - zone.x, zone.y2 - zone.y) : zone.r;
  const size = Math.max(3, Math.min(kind === 'fist' ? 7 : 17, length * 0.7));
  ctx.save();
  ctx.globalAlpha = elapsed < 0 ? (elapsed + 180) / 180 : Math.max(0, 1 - t * 0.8);
  const physicalOrigin = kind === 'foot' ? { x: zone.x, y: zone.y - 3 * (1 - thrust) } : source;
  ctx.translate(
    physicalOrigin.x + Math.cos(angle) * thrust * length * (kind === 'claw' ? 0.78 : 0.45),
    physicalOrigin.y + Math.sin(angle) * thrust * length * (kind === 'claw' ? 0.78 : 0.45),
  );
  const swing = ['sword', 'chainblade', 'scythe', 'wingblade'].includes(kind);
  ctx.rotate(angle + (swing ? (t - 0.32) * 1.1 : 0));
  const metal = ctx.createLinearGradient?.(0, -size * 0.25, 0, size * 0.25);
  if (metal?.addColorStop) {
    const organic = ['foot', 'arm', 'claw'].includes(kind);
    metal.addColorStop(0, 'rgb(20 24 31)');
    metal.addColorStop(0.3, spec.color);
    metal.addColorStop(organic ? 0.52 : 0.36, spec.accent);
    metal.addColorStop(organic ? 0.82 : 0.51, spec.color);
    metal.addColorStop(1, 'rgb(20 24 31)');
    ctx.fillStyle = metal;
  } else ctx.fillStyle = spec.color;
  ctx.strokeStyle = spec.accent;
  ctx.lineWidth = 0.12;
  const polygon = (points) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  if (kind === 'foot') {
    polygon([
      [-size * 0.55, -size * 0.25],
      [-size * 0.1, -size * 0.32],
      [size * 0.6, -size * 0.2],
      [size * 0.8, size * 0.25],
      [0, size * 0.42],
      [-size * 0.6, size * 0.2],
    ]);
    for (let i = 0; i < 5; i++) {
      const y = (i - 2) * size * 0.11;
      polygon([
        [size * 0.45, y - size * 0.045],
        [size * (0.86 - i * 0.025), y - size * 0.04],
        [size * (0.93 - i * 0.025), y + size * 0.045],
        [size * 0.45, y + size * 0.05],
      ]);
    }
  } else if (kind === 'arm') {
    polygon([
      [-size * 0.9, -size * 0.2],
      [-size * 0.25, -size * 0.35],
      [size * 0.2, -size * 0.25],
      [size * 0.65, -size * 0.18],
      [size * 0.78, size * 0.12],
      [size * 0.3, size * 0.25],
      [-size * 0.8, size * 0.2],
    ]);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-size * 0.8, size * (i - 1.5) * 0.08);
      ctx.quadraticCurveTo(
        -size * 0.2,
        size * (i - 1.5) * 0.18,
        size * 0.3,
        size * (i - 1.5) * 0.07,
      );
      ctx.stroke();
    }
  } else if (kind === 'fist') {
    // Wrist cuff, forearm, four knuckles, thumb and separate finger grooves.
    polygon([
      [-size, -size * 0.24],
      [-size * 0.2, -size * 0.32],
      [size * 0.45, -size * 0.36],
      [size * 0.8, -size * 0.2],
      [size * 0.9, size * 0.22],
      [size * 0.55, size * 0.4],
      [-size * 0.2, size * 0.3],
      [-size, size * 0.2],
    ]);
    for (let i = 0; i < 4; i++) {
      const y = (i - 1.5) * size * 0.17;
      polygon([
        [size * 0.28, y - size * 0.07],
        [size * 0.69, y - size * 0.07],
        [size * 0.78, y + size * 0.05],
        [size * 0.28, y + size * 0.06],
      ]);
    }
    polygon([
      [size * 0.05, size * 0.2],
      [size * 0.38, size * 0.08],
      [size * 0.58, size * 0.23],
      [size * 0.25, size * 0.43],
    ]);
    ctx.strokeRect(-size * 0.65, -size * 0.29, size * 0.18, size * 0.58);
  } else if (kind === 'claw') {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(1, side);
      ctx.rotate((0.7 - thrust * 0.6) * side);
      polygon([
        [-size * 0.3, 0],
        [0, -size * 0.4],
        [size * 0.6, -size * 0.34],
        [size, -size * 0.05],
        [size * 0.5, -size * 0.13],
        [size * 0.35, 0.08],
        [size * 0.1, -size * 0.05],
        [-size * 0.3, size * 0.12],
      ]);
      for (let k = 0; k < 3; k++)
        ctx.strokeRect(k * size * 0.18 - size * 0.1, -size * 0.3, size * 0.15, size * 0.2);
      ctx.restore();
    }
  } else if (kind === 'scythe') {
    polygon([
      [-size * 0.6, -size * 0.06],
      [size * 0.4, -size * 0.05],
      [size * 0.4, size * 0.06],
      [-size * 0.6, size * 0.06],
    ]);
    ctx.beginPath();
    ctx.moveTo(size * 0.2, -size * 0.15);
    ctx.bezierCurveTo(size * 0.9, -size * 0.9, size * 1.1, -size * 0.4, size * 0.65, size * 0.55);
    ctx.bezierCurveTo(size * 0.78, size * 0.03, size * 0.5, -size * 0.24, size * 0.2, -size * 0.15);
    ctx.fill();
    ctx.stroke();
  } else {
    const width = kind === 'sword' ? 0.19 : 0.28;
    polygon([
      [0, -size * width],
      [size * 0.74, -size * width * 0.65],
      [size, 0],
      [size * 0.74, size * width * 0.65],
      [0, size * width],
    ]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, 0);
    ctx.stroke();
    if (kind === 'prism') {
      ctx.beginPath();
      ctx.moveTo(size * 0.18, -size * width);
      ctx.lineTo(size * 0.65, 0);
      ctx.lineTo(size * 0.18, size * width);
      ctx.stroke();
    }
    if (kind === 'sword') {
      polygon([
        [-size * 0.1, -size * 0.32],
        [size * 0.04, -size * 0.32],
        [size * 0.04, size * 0.32],
        [-size * 0.1, size * 0.32],
      ]);
      ctx.fillStyle = spec.color;
      ctx.fillRect(-size * 0.4, -size * 0.07, size * 0.3, size * 0.14);
      for (let i = 0; i < 4; i++)
        ctx.strokeRect(-size * 0.4 + i * size * 0.07, -size * 0.07, size * 0.07, size * 0.14);
    } else if (kind === 'chainblade') {
      for (let i = 0; i < 5; i++) ctx.strokeRect(-size * 0.18 * (i + 1), -0.42, 1.1, 0.84);
    }
  }
  ctx.restore();
}

// Large readable silhouettes, clipped to the same locked impact footprint.
// Uses the existing cast clock and a fixed number of strokes, never another loop.
function paintBossSilhouette(ctx, spec, z, age) {
  const elapsed = age - spec.windup;
  if (elapsed < 0 || elapsed > 430) return;
  const t = elapsed / 430;
  const line = z.shape === 'line';
  const radius = line ? z.w / 2 : z.r;
  ctx.save();
  ctx.globalAlpha = (1 - t) ** 1.6 * (spec.slot === 'r' ? 0.62 : 0.42);
  if (line) {
    const angle = Math.atan2(z.y2 - z.y, z.x2 - z.x);
    ctx.translate(z.x, z.y);
    ctx.rotate(angle);
    const length = Math.hypot(z.x2 - z.x, z.y2 - z.y);
    ctx.beginPath();
    ctx.rect(0, -radius, length, radius * 2);
    ctx.clip();
    ctx.translate(length * (0.25 + t * 0.5), 0);
  } else {
    traceBossZone(ctx, z);
    ctx.clip('evenodd');
    ctx.translate(z.x, z.y);
  }
  ctx.strokeStyle = spec.accent;
  ctx.fillStyle = spec.color;
  ctx.lineWidth = spec.slot === 'r' ? 0.55 : 0.3;
  const stroke = (points) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  const ellipse = (x, y, rx, ry, rotation = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rotation, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  const r = radius * (0.5 + t * 0.45);
  switch (spec.boss) {
    case 'mutalith':
      for (let i = 0; i < 3; i++) {
        ctx.rotate(Math.PI / 3);
        ellipse(0, 0, r, r * 0.3, t * 2);
      }
      break;
    case 'cthulhu':
      if (spec.motif !== 'tendril') break;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + t;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
        ctx.bezierCurveTo(
          Math.cos(a + 0.8) * r,
          Math.sin(a + 0.8) * r,
          Math.cos(a - 0.6) * r,
          Math.sin(a - 0.6) * r,
          Math.cos(a) * r * 1.2,
          Math.sin(a) * r * 1.2,
        );
        ctx.stroke();
        ellipse(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, 0.7, 0.3, a);
      }
      break;
    case 'gatanozoa':
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-r, side * r);
        ctx.quadraticCurveTo(r * 1.2, side * r, r * (1 - t), 0);
        ctx.quadraticCurveTo(0, side * r * 0.35, -r, side * r);
        ctx.fill();
        ctx.stroke();
      }
      break;
    case 'arkveld':
      for (let i = -2; i <= 2; i++) {
        stroke([
          [-r, (i * radius) / 3],
          [0, (i * radius) / 3 - r * 0.2],
          [r, (i * radius) / 3],
        ]);
        ctx.strokeRect((i * r) / 2 - 0.55, -0.65, 1.1, 1.3);
      }
      break;
    case 'greeza':
      for (let i = -2; i <= 2; i++) {
        const x = (i * radius) / 3;
        stroke([
          [x - 1, -r],
          [x + 1, -r * 0.3],
          [x - 0.8, r * 0.25],
          [x + 1, r],
        ]);
        ctx.fillRect(x - 0.7, -r * 0.4, 1.4, r * 0.5);
      }
      break;
    case 'hyper-zetton':
    case 'steel-behemoth': {
      const mechanical = spec.boss === 'steel-behemoth';
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const x = Math.cos(a) * r,
          y = Math.sin(a) * r;
        if (mechanical) {
          stroke([
            [x * 0.6, y * 0.6],
            [x * 1.25, y * 1.25],
          ]);
          ellipse(x * 0.7, y * 0.7 - t, radius * 0.2, radius * 0.13);
        } else {
          ctx.beginPath();
          ctx.moveTo(x * 0.2, y * 0.2);
          ctx.quadraticCurveTo(x - y * 0.3, y + x * 0.3, x, y);
          ctx.quadraticCurveTo(x + y * 0.3, y - x * 0.3, 0, 0);
          ctx.fill();
          ctx.stroke();
        }
      }
      break;
    }
    case 'colossal':
      for (let i = -3; i <= 3; i++) {
        const x = (i * r) / 3;
        ellipse(x, -t * radius * 0.3, radius * 0.22, radius * (0.2 + t * 0.4));
        stroke([
          [x, r * 0.4],
          [x - 0.5, r * 0.7],
          [x + 0.7, r],
        ]);
      }
      break;
    case 'prismatic-void':
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(r * 0.25, -r * 0.12);
        ctx.lineTo(r, 0);
        ctx.lineTo(r * 0.5, r * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      break;
    case 'gyo':
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3;
        ellipse(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, r * 0.35, r * 0.14, a);
        stroke([
          [Math.cos(a) * r, Math.sin(a) * r],
          [Math.cos(a) * r, Math.sin(a) * r - 1.4],
        ]);
      }
      break;
    case 'ghidorah-turtle':
      for (let i = -1; i <= 1; i++) {
        stroke([
          [-r, i * r * 0.45],
          [-r * 0.3, i * r * 0.45 + 0.8],
          [0, i * r * 0.45 - 0.7],
          [r, i * r * 0.45],
        ]);
      }
      break;
    case 'gleam-eyes':
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.5 + i * 0.2), -1.3 + t * 0.4, 1.3 + t * 0.4);
        ctx.stroke();
      }
      break;
    case 'dark-zagi':
      for (const side of [-1, 1]) {
        stroke([
          [-r, side * r * 0.7],
          [0, side * r * 0.2],
          [r, side * r * 0.7],
        ]);
        stroke([
          [-r * 0.7, side * r],
          [0, 0],
          [r * 0.7, side * r],
        ]);
      }
      break;
  }
  ctx.restore();
}

// Bounded details, sampled from the same cast age. No extra animation owner,
// random particles, hit tests, screen transforms or persistent drawing state.
function paintBossMaterial(ctx, spec, zone, source, target, age, index) {
  const windup = Math.max(1, spec.windup);
  const active = age >= windup;
  const elapsed = Math.max(0, age - windup);
  if (age > windup + spec.duration + 400) return;
  const beat = Math.min(1, (spec.slot === 'r' ? elapsed % 550 : elapsed) / 450);
  const fade = active
    ? Math.max(0, 1 - elapsed / (spec.duration + 400))
    : Math.min(1, age / windup);
  const line = (points, width, color = spec.accent) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
    ctx.stroke();
  };
  const oval = (x, y, rx, ry, color = spec.color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const glow = (x, y, radius, color = spec.color) => {
    const r = Math.max(0.1, radius);
    const gradient = ctx.createRadialGradient?.(x, y, 0, x, y, r);
    if (gradient?.addColorStop) {
      gradient.addColorStop(0, spec.accent);
      gradient.addColorStop(0.28, color);
      gradient.addColorStop(1, color + '00');
      ctx.fillStyle = gradient;
    } else ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const lineZone = zone.shape === 'line';
  const direction = Math.atan2(target.y - source.y, target.x - source.x);
  const width = lineZone ? zone.w : Math.max(1, zone.r || 4);
  ctx.save();
  ctx.globalAlpha = fade * 0.75;
  if (spec.boss === 'dark-zagi' && !active && spec.slot === 'r') {
    const spread = 3 * (1 - Math.min(1, age / windup)) + 1;
    line(
      [
        [source.x - spread, source.y - spread],
        [source.x + spread, source.y + spread],
      ],
      0.8,
    );
    line(
      [
        [source.x - spread, source.y + spread],
        [source.x + spread, source.y - spread],
      ],
      0.8,
    );
    glow(source.x, source.y, 1.2 + (age / windup) * 2);
  }
  if (
    active &&
    lineZone &&
    spec.boss === 'gleam-eyes' &&
    spec.slot === 'e' &&
    spec.motif !== 'flame'
  ) {
    ctx.save();
    ctx.translate(source.x, source.y);
    ctx.rotate(direction);
    const length = Math.hypot(target.x - source.x, target.y - source.y);
    for (let i = 0; i < 9; i++) {
      const x = length * (i / 9 + beat / 18),
        flare = width * (0.3 + 0.15 * Math.sin(i * 2 + age / 90));
      ctx.fillStyle = i % 2 ? spec.color : spec.accent;
      ctx.beginPath();
      ctx.moveTo(x, -flare);
      ctx.quadraticCurveTo(x + length / 12, -flare * 1.3, x + length / 8, 0);
      ctx.quadraticCurveTo(x + length / 12, flare * 1.3, x, flare);
      ctx.closePath();
      ctx.fill();
    }
    line(
      [
        [0, 0],
        [length, 0],
      ],
      width * 0.18,
      spec.accent,
    );
    ctx.restore();
  }
  if (active && zone.shape === 'sector' && ['gleam-eyes', 'dark-zagi'].includes(spec.boss)) {
    const radius = zone.r * (0.4 + 0.6 * beat),
      a = zone.direction - zone.angle / 2;
    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = spec.boss === 'gleam-eyes' ? 1.2 : 2;
    ctx.beginPath();
    ctx.arc(zone.x, zone.y, radius, a, a + zone.angle);
    ctx.stroke();
    const strikeAngle = zone.direction;
    glow(
      zone.x + Math.cos(strikeAngle) * radius,
      zone.y + Math.sin(strikeAngle) * radius,
      2.2 * (1 - beat) + 0.3,
    );
    if (spec.boss === 'dark-zagi') {
      const x = zone.x + Math.cos(strikeAngle) * radius,
        y = zone.y + Math.sin(strikeAngle) * radius;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(strikeAngle);
      ctx.fillStyle = spec.color;
      ctx.fillRect(-2, -1.7, 3.8, 3.4);
      for (let i = 0; i < 3; i++)
        line(
          [
            [1.8, -1.2 + i * 0.9],
            [2.4, -1.2 + i * 0.9],
          ],
          0.4,
        );
      ctx.restore();
    }
  }
  if (!active) {
    if (spec.boss === 'steel-behemoth') {
      // Sliding gun housing and compression rails, not a magic charging halo.
      ctx.translate(source.x, source.y);
      ctx.rotate(direction);
      for (const side of [-1, 1]) {
        line(
          [
            [-2, side],
            [1.5, side],
            [2, side * 0.45],
          ],
          0.3,
          spec.color,
        );
        line(
          [
            [-1 + fade, side * 0.6],
            [2, side * 0.6],
          ],
          0.2,
        );
      }
    } else if (spec.boss === 'ghidorah-turtle' && spec.slot !== 'e') {
      for (let k = 0; k < 3; k++) {
        const a = age / 180 + k * 2.1;
        line(
          [
            [source.x + Math.cos(a) * 2.3, source.y + Math.sin(a) * 2.3],
            [source.x, source.y],
          ],
          0.2,
        );
      }
    }
    ctx.restore();
    return;
  }
  if (lineZone) {
    // Perspective streaks live inside the actual lane and never widen the hit box.
    const from = ['cross', 'rifts'].includes(spec.motif) ? zone : source;
    const length = Math.max(0.1, Math.hypot(target.x - from.x, target.y - from.y));
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.rotate(Math.atan2(target.y - from.y, target.x - from.x));
    if (spec.boss === 'greeza' || spec.boss === 'prismatic-void') {
      for (let k = 0; k < 7; k++) {
        const x = (length * k) / 7,
          step = length / 7;
        const side = k % 2 ? -1 : 1;
        ctx.fillStyle = k % 2 ? spec.color : spec.accent;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + step * 0.4, side * width * 0.33);
        ctx.lineTo(x + step, 0);
        ctx.lineTo(x + step * 0.55, side * width * 0.1);
        ctx.closePath();
        ctx.fill();
      }
    } else if (['beam', 'rail'].includes(spec.motif)) {
      const beamWidth = Math.max(0.1, width * 0.35 * (1 - beat * 0.4));
      const gradient = ctx.createLinearGradient?.(0, -beamWidth, 0, beamWidth);
      if (gradient?.addColorStop) {
        gradient.addColorStop(0, spec.color + '00');
        gradient.addColorStop(0.3, spec.color);
        gradient.addColorStop(0.5, spec.accent);
        gradient.addColorStop(0.7, spec.color);
        gradient.addColorStop(1, spec.color + '00');
        ctx.fillStyle = gradient;
      } else ctx.fillStyle = spec.color;
      ctx.fillRect(0, -beamWidth, length, beamWidth * 2);
      glow(0, 0, width * 0.7);
      glow(length, 0, width * 0.6);
      for (const side of [-1, 1]) {
        const points = [];
        for (let k = 0; k <= 10; k++)
          points.push([
            (length * k) / 10,
            side * width * (0.2 + 0.1 * Math.sin(k * 2.1 + beat * 8)),
          ]);
        line(points, spec.boss === 'ghidorah-turtle' ? 0.32 : 0.16);
      }
      oval(length, 0, width * (0.2 + beat * 0.2), width * 0.28, spec.accent);
    } else if (spec.boss === 'arkveld') {
      for (let k = 0; k < 5; k++) {
        const x = (length * (k + 0.7)) / 6;
        line(
          [
            [x - 2, -width * 0.25],
            [x + 1, 0],
            [x - 2, width * 0.25],
          ],
          0.3,
        );
      }
    } else if (spec.boss === 'gyo' && spec.slot === 'e') {
      for (let k = 0; k < 9; k++) {
        const t = (k / 9 + beat * 0.2) % 1;
        oval(length * t, Math.sin(k * 2.3) * width * 0.25, 0.45 + t * 0.6, 0.2 + t * 0.3);
      }
    } else if (spec.boss === 'cthulhu' || spec.boss === 'mutalith') {
      for (let k = 0; k < 6; k++) {
        const x = (length * (k + 0.5)) / 7;
        oval(x, Math.sin(k * 2 + beat * 3) * width * 0.16, 0.45, 0.23, spec.accent);
      }
    }
    ctx.restore();
  } else {
    const inner = zone.shape === 'ring' ? zone.inner : 0;
    const radius = Math.max(inner + 0.1, zone.r || 4);
    const explosion = spec.boss === 'steel-behemoth' || spec.boss === 'hyper-zetton';
    if (!inner && zone.shape === 'circle' && explosion) {
      ctx.save();
      const blast = radius * (0.3 + beat * 0.45);
      ctx.globalAlpha = fade * (1 - beat * 0.65);
      glow(zone.x, zone.y, radius * (0.7 + beat * 0.2));
      ctx.fillStyle = spec.accent;
      ctx.beginPath();
      for (let k = 0; k < 20; k++) {
        const a = (k * Math.PI) / 10;
        const r = blast * (k % 2 ? 0.42 : 1);
        const x = zone.x + Math.cos(a) * r,
          y = zone.y + Math.sin(a) * r;
        if (k) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      // Dark fire keeps a compressed centre; ordnance keeps a bright pressure core.
      ctx.globalAlpha = fade * 0.9;
      oval(
        zone.x,
        zone.y,
        blast * 0.35,
        blast * 0.27,
        spec.boss === 'hyper-zetton' ? spec.accent : 'white',
      );
      ctx.restore();
    } else if (!inner && zone.shape === 'circle' && spec.boss === 'mutalith') {
      glow(zone.x, zone.y, radius * 0.75);
      ctx.save();
      ctx.translate(zone.x, zone.y);
      ctx.rotate(age / 500 + index);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * 0.8, radius * 0.25, s * 0.5, 0, Math.PI * 2);
        ctx.strokeStyle = s > 0 ? spec.color : spec.accent;
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }
      oval(0, 0, radius * 0.25, radius * 0.25, spec.accent);
      ctx.restore();
    }
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + index * 0.3;
      const r = inner + (radius - inner) * (0.4 + beat * 0.45);
      const x = zone.x + Math.cos(a) * r,
        y = zone.y + Math.sin(a) * r;
      if (spec.boss === 'hyper-zetton') {
        // Pointed black-fire lobes with a thin hot inner edge.
        line(
          [
            [x - Math.sin(a), y + Math.cos(a)],
            [x + Math.cos(a) * 1.1, y + Math.sin(a) * 1.1],
            [x + Math.sin(a), y - Math.cos(a)],
          ],
          0.8,
          spec.color,
        );
        line(
          [
            [x, y],
            [x + Math.cos(a) * 0.9, y + Math.sin(a) * 0.9],
          ],
          0.25,
        );
        ctx.save();
        ctx.globalAlpha = fade * 0.35;
        glow(x, y, (radius - inner) * 0.18, spec.accent);
        ctx.restore();
      } else if (spec.boss === 'cthulhu' || spec.boss === 'prismatic-void') {
        oval(x, y, 0.8, 0.35);
        oval(x, y, 0.16, 0.32, spec.accent);
      } else if (spec.boss === 'mutalith' || spec.boss === 'greeza') {
        line(
          [
            [x - Math.sin(a), y + Math.cos(a)],
            [x + Math.cos(a), y + Math.sin(a)],
            [x + Math.sin(a), y - Math.cos(a)],
          ],
          0.35,
        );
      } else if (spec.boss === 'gyo' || spec.boss === 'gatanozoa') {
        oval(x, y, 0.4 + beat * 0.5, 0.25 + beat * 0.3);
        line(
          [
            [x, y],
            [x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5 - 1],
          ],
          0.12,
        );
        ctx.save();
        ctx.globalAlpha = fade * 0.2;
        glow(x, y, (radius - inner) * 0.22);
        ctx.restore();
      } else if (spec.boss === 'colossal') {
        const startR = inner + (radius - inner) * 0.3;
        line(
          [
            [zone.x + Math.cos(a) * startR, zone.y + Math.sin(a) * startR],
            [x - 0.4, y],
            [x, y],
          ],
          0.28,
        );
        ctx.save();
        ctx.globalAlpha = fade * (spec.slot === 'e' ? 0.15 : 0.35);
        glow(x, y, (radius - inner) * 0.22, spec.accent);
        ctx.restore();
      }
    }
  }
  // SAGIUS impacts are a fireball, sharp metal fragments and expanding smoke;
  // the quiet interval between separate waves remains visible.
  if (spec.boss === 'steel-behemoth' && beat < 0.85) {
    const size = Math.min(lineZone ? width * 0.4 : width * 0.45, 3.8);
    ctx.globalAlpha = fade * (1 - beat) * 0.8;
    oval(target.x, target.y, size * (0.4 + beat), size * (0.25 + beat * 0.6), spec.accent);
    for (let k = 0; k < 6; k++) {
      const a = k * 2.4,
        r = size * (0.5 + beat);
      line(
        [
          [target.x + Math.cos(a) * r * 0.5, target.y + Math.sin(a) * r * 0.5],
          [target.x + Math.cos(a) * r, target.y + Math.sin(a) * r],
        ],
        0.2,
      );
      ctx.globalAlpha = fade * beat * 0.18;
      oval(
        target.x + Math.cos(a) * size * beat,
        target.y + Math.sin(a) * size * beat - beat,
        size * 0.35,
        size * 0.3,
      );
    }
  }
  ctx.restore();
}
