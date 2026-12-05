import { traceBossZone } from '../engines/boss-geometry.js';
import {
  ultimateTurn,
  ultimateClamp,
  ultimateStroke,
  ultimateShape,
  ultimateOval,
  ultimateArc,
  ultimateGlow,
  ultimateColumn,
} from './boss-ultimate-paint.js';
import { drawBossUltimateBlast } from './boss-ultimate-blast.js';

const ultimateLooks = {
  mutalith: ['rift', '#22142f', '#f1a6ff', '#5be9ff'],
  cthulhu: ['surf', '#061d25', '#98f7cc', '#d6fff1'],
  gatanozoa: ['basalt', '#2a202b', '#d2a7e1', '#ffbc6e'],
  arkveld: ['chains', '#2f2341', '#ebe7d9', '#b796ff'],
  greeza: ['fracture', '#150f2d', '#edb64f', '#a284ff'],
  'hyper-zetton': ['sun', '#290d14', '#fb7b29', '#fff4a4'],
  colossal: ['steam', '#492124', '#f28a67', '#fff3d9'],
  'steel-behemoth': ['shell', '#2d2128', '#ff8a36', '#fff1ba'],
  'prismatic-void': ['glass', '#211237', '#ed7fd0', '#8af8ff'],
  gyo: ['mire', '#242812', '#a8bb56', '#f0d672'],
  'ghidorah-turtle': ['lightning', '#30205a', '#cdb6ff', '#fff2ae'],
  'gleam-eyes': ['blades', '#182b45', '#68bcff', '#e0fbff'],
  'dark-zagi': ['wings', '#34091c', '#ff3159', '#ffb6c4'],
  'sealed-titan': ['sigil', '#301930', '#eac16a', '#fff4bc'],
  'orbital-mech': ['pods', '#17263d', '#809bff', '#d9fdff'],
};

function ultimateBand(ctx, zone, look, phase, elapsed) {
  const [kind, shadow, tint, light] = look;
  const p = ultimateClamp(elapsed / 365);
  const fade = 1 - p;
  if (!fade) return;
  const dx = zone.x2 - zone.x,
    dy = zone.y2 - zone.y;
  const length = Math.hypot(dx, dy);
  const half = zone.w / 2;
  ctx.save();
  ctx.translate(zone.x, zone.y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.globalAlpha = fade * 0.46;
  ultimateStroke(
    ctx,
    [
      [0, 0],
      [length, 0],
    ],
    shadow,
    zone.w * 0.86,
  );
  ctx.globalAlpha = fade * 0.88;

  if (kind === 'chains') {
    const radius = Math.min(half * 0.78, length / 15);
    for (let i = 0; i < 9; i++) {
      const x = (length * (i + 0.5)) / 9;
      const tilt = i % 2 ? 0.64 : -0.64;
      const y = Math.sin(i * 1.4 + p * 5) * half * 0.2;
      ultimateArc(ctx, x, y, radius * 1.45, radius * 0.69, tilt, 0, ultimateTurn, shadow, 1.4);
      ultimateArc(ctx, x, y, radius * 1.45, radius * 0.69, tilt, 0, ultimateTurn, tint, 0.58);
      ultimateArc(ctx, x, y, radius * 1.45, radius * 0.69, tilt, tilt, 2.35, light, 0.27);
      const edge = half * (i % 2 ? 0.88 : -0.88);
      ultimateShape(
        ctx,
        [
          [x - radius, y],
          [x + radius * 0.9, edge],
          [x + radius * 0.37, y],
        ],
        tint,
      );
    }
  } else if (kind === 'lightning') {
    const spine = [[0, 0]];
    const points = phase === 3 ? 18 : 13;
    for (let i = 1; i < points; i++) {
      const x = (length * i) / points;
      const y = Math.sin(i * 9.18 + p * 17) * half * (i % 2 ? 0.73 : 0.49);
      spine.push([x, y]);
      if (i % 3 === 0) {
        const crest = (i % 2 ? 1 : -1) * half * 0.95;
        ultimateStroke(
          ctx,
          [
            [x, y],
            [x + length * 0.033, crest * 0.62],
            [x + length * 0.05, crest],
          ],
          tint,
          0.35,
        );
      }
    }
    spine.push([length, 0]);
    ultimateStroke(ctx, spine, tint, Math.max(0.42, half * 0.35));
    ultimateStroke(ctx, spine, light, Math.max(0.2, half * 0.1));
  } else if (kind === 'fracture' || kind === 'basalt') {
    const count = phase === 3 ? 11 : 8;
    for (let i = 0; i < count; i++) {
      const segment = length / count;
      const x = i * segment;
      const y = half * (i % 2 ? 1 : -1);
      const fracture = kind === 'fracture';
      const lift = p * y * (fracture ? 0.65 : 0.48);
      const mesh = [
        [x + segment * (fracture ? 0.17 : 0), y * 0.16 - lift],
        [x + segment * (fracture ? 0.24 : 0.4), y - lift * 0.27],
        [x + segment * 0.91, y * 0.81 - lift * 0.23],
        [x + segment * 0.75, y * 0.2 - lift],
      ];
      ultimateShape(ctx, mesh, i % 3 === 0 ? tint : shadow);
      ultimateStroke(ctx, [mesh[0], mesh[1], mesh[2]], i % 2 ? light : tint, 0.34);
      if (fracture) {
        ctx.fillStyle = i % 2 ? '#bca3fa' : '#e8b14a';
        ctx.fillRect(x + segment * 0.32, -y * 0.51, segment * 0.48, 0.32);
      } else {
        ultimateStroke(ctx, [mesh[0], [x + segment * 0.57, y * 0.54], mesh[2]], tint, 0.24);
      }
    }
    ctx.globalAlpha = fade * 0.54;
    ultimateStroke(
      ctx,
      [
        [0, 0],
        [length, 0],
      ],
      kind === 'basalt' ? tint : shadow,
      half * 0.43,
    );
  } else if (kind === 'wings' || kind === 'blades') {
    // The sweep is a continuous curved edge with an opening dark core.
    for (const side of [-1, 1]) {
      const edge = side * half * (0.7 + 0.24 * p);
      const start = kind === 'blades' ? length * 0.06 : 0;
      ctx.beginPath();
      ctx.moveTo(start, 0);
      ctx.bezierCurveTo(length * 0.29, edge * 1.18, length * 0.65, edge, length, edge * 0.16);
      ctx.quadraticCurveTo(length * 0.5, edge * 0.25, start, 0);
      ctx.fillStyle = tint;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(start, 0);
      ctx.bezierCurveTo(length * 0.29, edge * 1.18, length * 0.65, edge, length, edge * 0.16);
      ctx.strokeStyle = light;
      ctx.lineWidth = kind === 'blades' ? 0.57 : 0.32;
      ctx.stroke();
    }
    ctx.globalAlpha = fade * 0.92;
    ultimateStroke(
      ctx,
      [
        [0, 0],
        [length, 0],
      ],
      kind === 'wings' ? '#fff2e7' : light,
      half * (0.25 - p * 0.14),
    );
  } else {
    const coreTint = kind === 'shell' ? '#599fb8' : tint;
    const coreLight = kind === 'shell' ? '#d5f5ff' : light;
    const width = half * (1.48 - p * 0.95);
    const core = ctx.createLinearGradient?.(0, -width / 2, 0, width / 2);
    core?.addColorStop(0, coreTint + '18');
    core?.addColorStop(0.29, coreTint);
    core?.addColorStop(0.49, coreLight);
    core?.addColorStop(0.71, coreTint);
    core?.addColorStop(1, coreTint + '18');
    ultimateStroke(
      ctx,
      [
        [0, 0],
        [length, 0],
      ],
      core || coreLight,
      width,
    );
    if (kind === 'sigil') {
      for (let i = 1; i <= 5; i++) {
        const x = (i * length) / 6;
        const size = half * (0.63 + p * 0.35);
        ultimateStroke(
          ctx,
          [
            [x - size, 0],
            [x, -size],
            [x + size, 0],
            [x, size],
            [x - size, 0],
          ],
          coreLight,
          0.29,
        );
      }
    } else {
      ctx.globalAlpha = fade * 0.56;
      ultimateGlow(ctx, Math.min(2, length / 4), 0, half * 1.5, coreLight);
      if (kind === 'pods')
        for (const side of [-1, 1])
          ultimateStroke(
            ctx,
            [
              [length * 0.042, side * half * 0.82],
              [length * 0.86, side * half * 0.45],
            ],
            coreLight,
            0.21,
          );
    }
  }
  ctx.restore();
}

function ultimateCrest(ctx, kind, height, breadth, shadow, tint, light) {
  if (kind === 'surf') {
    ctx.beginPath();
    ctx.moveTo(-breadth * 1.3, 0);
    ctx.bezierCurveTo(
      -breadth * 1.15,
      -height * 0.82,
      breadth * 0.3,
      -height * 1.45,
      breadth * 0.95,
      -height * 0.51,
    );
    ctx.bezierCurveTo(
      breadth * 0.36,
      -height * 0.92,
      breadth * 0.33,
      -height * 0.28,
      breadth * 1.18,
      0,
    );
    ctx.closePath();
    ctx.fillStyle = shadow;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-breadth * 0.89, -height * 0.24);
    ctx.bezierCurveTo(
      -breadth * 0.66,
      -height * 0.8,
      breadth * 0.4,
      -height * 1.02,
      breadth * 0.95,
      -height * 0.51,
    );
    ctx.strokeStyle = tint;
    ctx.lineWidth = 0.75;
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const s = (i - 2) / 3;
      ultimateStroke(
        ctx,
        [
          [breadth * s, -height * (0.31 + i * 0.12)],
          [breadth * (s + 0.18), -height * (0.43 + i * 0.12)],
        ],
        i % 2 ? light : tint,
        0.22,
      );
    }
  } else if (kind === 'steam') {
    // Broad low pressure and turbulent condensation instead of a crest.
    for (let i = 0; i < 3; i++) {
      const w = breadth * (0.91 + 0.25 * i);
      const h = height * (0.21 + 0.11 * i);
      const x = (i - 1) * breadth * 0.54;
      const y = -height * (0.26 + 0.24 * i);
      const gradient = ctx.createRadialGradient?.(x + w * 0.2, y + h * 0.15, 0, x, y, w);
      gradient?.addColorStop(0, light + 'dd');
      gradient?.addColorStop(0.4, tint + '91');
      gradient?.addColorStop(1, shadow + '00');
      ultimateOval(ctx, x, y, w, h, (i - 1) * 0.36, gradient || tint);
    }
    ultimateStroke(
      ctx,
      [
        [-breadth, 0],
        [-breadth * 0.27, -height * 0.12],
        [breadth * 0.14, 0],
        [breadth * 0.79, -height * 0.13],
      ],
      light,
      0.25,
    );
  } else if (kind === 'mire') {
    ultimateOval(ctx, 0, -height * 0.47, breadth * 0.67, height * 0.54, -0.24, shadow);
    ultimateArc(
      ctx,
      0,
      -height * 0.48,
      breadth * 0.64,
      height * 0.51,
      -0.24,
      3.32,
      2.15,
      tint,
      0.52,
    );
    for (let i = 0; i < 4; i++) {
      const x = breadth * (i * 0.36 - 0.53);
      const y = -height * (0.22 + i * 0.17);
      ultimateOval(ctx, x, y, 0.31 + i * 0.11, 0.45 + i * 0.11, -0.3, i % 2 ? light : tint);
      ultimateOval(ctx, x * 0.98, y + 0.12, 0.16, 0.22, -0.3, shadow);
    }
  } else if (kind === 'sigil') {
    ultimateShape(
      ctx,
      [
        [-breadth * 0.72, 0],
        [-breadth, -height * 0.79],
        [0, -height],
        [breadth, -height * 0.78],
        [breadth * 0.72, 0],
      ],
      shadow,
    );
    ultimateStroke(
      ctx,
      [
        [-breadth * 0.72, 0],
        [-breadth, -height * 0.79],
        [0, -height],
        [breadth, -height * 0.78],
        [breadth * 0.72, 0],
        [-breadth * 0.72, 0],
      ],
      tint,
      0.45,
    );
    ultimateStroke(
      ctx,
      [
        [0, -height * 0.78],
        [-breadth * 0.49, -height * 0.43],
        [0, -height * 0.18],
        [breadth * 0.49, -height * 0.43],
        [0, -height * 0.78],
        [0, 0],
      ],
      light,
      0.3,
    );
  } else if (kind === 'blades') {
    ctx.beginPath();
    ctx.moveTo(-breadth * 1.25, 0);
    ctx.bezierCurveTo(
      -breadth * 0.78,
      -height * 0.82,
      breadth * 0.27,
      -height * 1.05,
      breadth * 1.37,
      -height,
    );
    ctx.bezierCurveTo(
      breadth * 0.27,
      -height * 0.69,
      -breadth * 0.3,
      -height * 0.34,
      -breadth * 1.25,
      0,
    );
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-breadth * 1.25, 0);
    ctx.bezierCurveTo(
      -breadth * 0.78,
      -height * 0.82,
      breadth * 0.27,
      -height * 1.05,
      breadth * 1.37,
      -height,
    );
    ctx.strokeStyle = light;
    ctx.lineWidth = 0.55;
    ctx.stroke();
  } else if (kind === 'glass') {
    const face = [
      [-breadth * 0.64, 0],
      [-breadth, -height * 0.64],
      [breadth * 0.39, -height],
      [breadth * 0.91, -height * 0.26],
    ];
    ultimateShape(ctx, face, tint + '9a');
    ultimateShape(ctx, [face[0], [-breadth * 0.03, -height * 0.5], face[2], face[3]], shadow);
    ultimateStroke(ctx, [face[0], face[1], face[2], face[3], face[0]], light, 0.3);
    ultimateStroke(ctx, [face[1], [-breadth * 0.03, -height * 0.5], face[3]], tint, 0.42);
  } else if (kind === 'rift') {
    const tear = [
      [-breadth * 0.82, 0],
      [-breadth * 0.31, -height * 0.3],
      [-breadth * 0.63, -height * 0.62],
      [breadth * 0.72, -height],
      [breadth * 0.37, -height * 0.58],
      [breadth * 0.92, -height * 0.26],
      [breadth * 0.32, 0],
    ];
    ultimateShape(ctx, tear, shadow);
    ultimateStroke(ctx, [tear[0], tear[1], tear[2], tear[3]], tint, 0.42);
    ultimateStroke(ctx, [tear[3], tear[4], tear[5], tear[6]], light, 0.29);
  } else if (kind === 'sun') {
    ctx.beginPath();
    ctx.moveTo(-breadth, 0);
    ctx.bezierCurveTo(
      -breadth * 0.58,
      -height * 0.64,
      breadth * 0.27,
      -height * 0.31,
      breadth * 0.58,
      -height,
    );
    ctx.bezierCurveTo(breadth * 0.83, -height * 0.53, breadth * 0.48, -height * 0.34, breadth, 0);
    ctx.fillStyle = shadow;
    ctx.fill();
    ultimateStroke(
      ctx,
      [
        [-breadth * 0.72, 0],
        [-breadth * 0.19, -height * 0.39],
        [breadth * 0.27, -height * 0.56],
        [breadth * 0.58, -height],
      ],
      tint,
      0.39,
    );
    ultimateGlow(ctx, 0, -height * 0.22, breadth * 0.82, tint);
  } else {
    ultimateColumn(ctx, height, breadth, tint, light);
    ultimateStroke(
      ctx,
      [
        [-breadth * 0.23, 0],
        [breadth * 0.29, -height * 0.4],
        [0, -height],
      ],
      light,
      0.26,
    );
  }
}

function ultimateField(ctx, zone, strike, look, elapsed, density) {
  const [kind, shadow, tint, light] = look;
  const p = ultimateClamp(elapsed / 510),
    fade = 1 - p,
    spread = Math.sqrt(p);
  if (!fade) return;
  const { x, y, r } = zone;
  const inner = zone.inner || 0,
    step = strike.index;
  const count =
    kind === 'sigil'
      ? 5
      : Math.max(
          3,
          Math.round((kind === 'blades' ? 6 : strike.spec.phase === 3 ? 10 : 8) * density),
        );
  const front = 0.22 + 0.76 * spread;
  const dist = inner + (r - inner) * front;
  // A travelling front lights the exact wedge, ring or patch. The open side stays open.
  const ground = density >= 0.65 && ctx.createRadialGradient?.(x, y, inner, x, y, r);
  if (ground) {
    ground.addColorStop(0, shadow + '33');
    ground.addColorStop(Math.max(0, front - 0.16), shadow + '99');
    ground.addColorStop(front, tint + 'ba');
    ground.addColorStop(Math.min(1, front + 0.12), tint + '20');
    ground.addColorStop(1, tint + '00');
  }
  ctx.globalAlpha = fade * (kind === 'steam' || kind === 'surf' ? 0.62 : 0.44);
  ctx.fillStyle = ground || tint;
  traceBossZone(ctx, zone);
  ctx.fill('evenodd');
  const span = zone.shape === 'sector' ? zone.angle : ultimateTurn - (zone.gap || 0);
  const start =
    zone.shape === 'sector'
      ? zone.direction - span / 2
      : (zone.direction || step * 0.4) + (zone.gap || 0) / 2;
  ctx.globalAlpha = fade * 0.85;
  if (kind === 'surf' || kind === 'steam' || kind === 'blades') {
    const front = Math.max(0.15, dist - (r - inner) * 0.11);
    ultimateArc(ctx, x, y, dist, dist, 0, start, span, tint, kind === 'steam' ? 0.38 : 0.9);
    ultimateArc(ctx, x, y, front, front, 0, start, span, light, 0.26);
  }
  for (let i = 0; i < count; i++) {
    const a = start + ((i + 0.5) / count) * span;
    const d = Math.min(r * 0.98, dist + (r - inner) * (i % 2 ? 0.02 : 0.09));
    const h = r * (0.14 + (i % 3) * 0.043) * (0.65 + spread * 0.6);
    const broad = kind === 'surf' || kind === 'blades' || kind === 'steam';
    const w = Math.min(broad ? 7 : 4.6, r * (i % 2 ? 0.075 : 0.105) * (broad ? 1.55 : 1));
    ctx.save();
    ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
    ctx.rotate(Math.cos(a) * (kind === 'blades' ? 0.85 : 0.25));
    ctx.globalAlpha = fade * (0.58 + (i % 3) * 0.12);
    ultimateCrest(
      ctx,
      kind,
      h,
      w,
      shadow,
      i % 3 === 2 && kind === 'glass' ? strike.spec.color : tint,
      light,
    );
    ctx.restore();
  }
}

export function drawBossUltimateCharge(ctx, spec, from, aspect, age, at) {
  const look = ultimateLooks[spec.boss];
  if (!look || age < at - 1350 || age >= at) return;
  const [kind, shadow, tint, light] = look;
  const t = ultimateClamp(1 - (at - age) / 1350);
  const x = (from.x * aspect) / Math.max(1, aspect);
  const y = from.y / Math.max(1, aspect);
  const phase = spec.phase - 1;
  const r = (5.1 + phase * 1.45) * (0.48 + t * 0.52);
  ctx.save();
  ctx.translate(x, y - 4.2);
  ctx.globalAlpha = t * 0.65;
  ultimateGlow(ctx, 0, 0, r * 1.4, tint);
  ctx.globalAlpha = t * 0.92;
  switch (kind) {
    case 'wings':
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const end = side * r * (1.0 + i * 0.32);
          ultimateShape(
            ctx,
            [
              [0, 0],
              [end * 0.34, -r * (0.31 + i * 0.23)],
              [end, -r * (0.51 + i * 0.3)],
              [end * 0.68, -r * 0.09],
            ],
            i % 2 ? shadow : tint,
          );
          ultimateStroke(
            ctx,
            [
              [0, 0],
              [end * 0.46, -r * (0.24 + i * 0.23)],
              [end, -r * (0.51 + i * 0.3)],
            ],
            i % 2 ? tint : light,
            0.29,
          );
        }
      }
      break;
    case 'sun':
      ultimateOval(ctx, 0, -r * 0.35, r * 0.81, r * 0.81, 0, '#190f20');
      for (let i = 0; i < 6; i++) {
        ultimateArc(
          ctx,
          0,
          -r * 0.35,
          r * (0.79 + (i % 3) * 0.16),
          r * (0.79 + (i % 3) * 0.16),
          0,
          i * 1.05 + t * 2.2,
          0.7,
          i % 2 ? tint : light,
          0.29,
        );
      }
      break;
    case 'shell':
    case 'pods':
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3 + phase; i++) {
          const offset = r * (0.33 + i * 0.26);
          const height = -r * (0.16 + i * 0.16);
          ultimateStroke(
            ctx,
            [
              [side * 0.6, 0],
              [side * offset * 0.64, height * 0.6],
              [side * offset, height],
            ],
            tint,
            0.24,
          );
          ultimateOval(ctx, side * offset, height, 0.55 + t * 0.26, 0.36, -side * 0.45, light);
        }
      }
      break;
    default: {
      const lobes = kind === 'lightning' ? 3 : kind === 'sigil' ? 5 : 4;
      for (let i = 0; i < lobes; i++) {
        const a = (i / lobes) * ultimateTurn + t * (kind === 'sigil' ? 0.55 : 1.35);
        ctx.save();
        ctx.translate(Math.cos(a) * r * 0.77, Math.sin(a) * r * 0.5);
        ctx.rotate(a + 1.57);
        ultimateCrest(ctx, kind, r * (0.55 + t * 0.23), r * 0.19, shadow, tint, light);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function drawSpecialField(ctx, zone, strike, look, elapsed) {
  const motif = strike.spec.motif;
  if (!['tornado', 'seal-orb', 'crystal-pillar'].includes(motif)) return;
  if (zone.shape !== 'circle') return;
  const [, dark, tint, light] = look;
  const progress = ultimateClamp(elapsed / 420);
  const radius = zone.r;
  ctx.save();
  ctx.translate(zone.x, zone.y);
  ctx.globalAlpha = 1 - progress;
  if (motif === 'tornado') {
    for (let i = 0; i < 6; i++) {
      const width = radius * (0.28 + i * 0.105);
      const height = -radius * i * 0.3;
      const angle = (strike.reverse ? -1 : 1) * progress * 9 + i * 0.71;
      ctx.beginPath();
      ctx.ellipse(0, height, width, width * 0.3, 0, angle, angle + 4.8);
      ctx.lineWidth = 0.34 + (1 - progress) * 0.67;
      ctx.strokeStyle = i % 2 === 0 ? light : tint;
      ctx.stroke();
    }
  } else if (motif === 'crystal-pillar') {
    const rise = radius * Math.min(1.3, elapsed / 100);
    for (const side of [-1, 0, 1]) {
      const x = side * radius * 0.24;
      ultimateShape(
        ctx,
        [
          [x - 1.8, 0],
          [x, -rise * (side ? 0.77 : 1.3)],
          [x + 2.3, -rise * 0.3],
          [x + 2.7, 0],
        ],
        tint,
      );
      ultimateStroke(
        ctx,
        [
          [x - 1.8, 0],
          [x, -rise * (side ? 0.77 : 1.3)],
          [x + 2.3, -rise * 0.3],
        ],
        light,
        0.24,
      );
    }
  } else {
    const orb = radius * (0.36 + progress * 0.22);
    const height = -radius * (0.74 - progress * 0.32);
    ultimateGlow(ctx, 0, height, orb * 2.2, tint);
    ultimateOval(ctx, 0, height, orb, orb, 0, dark);
    ultimateOval(ctx, 0, height, orb * 0.55, orb * 0.55, 0, light);
    for (const turn of [-0.42, 0.42])
      ultimateArc(ctx, 0, height, orb * 1.28, orb * 0.36, turn, 0, ultimateTurn, light, 0.28);
  }
  ctx.restore();
}

export function drawBossUltimateBeat(ctx, strike, age, density = 1) {
  const look = ultimateLooks[strike.spec.boss];
  if (!look) return;
  const elapsed = age - strike.at;
  if (elapsed < -415 || elapsed >= 510) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [index, zone] of strike.zones.entries()) {
    if (strike.spec.motif === 'bombardment')
      drawBossUltimateBlast(ctx, zone, index, strike, look, elapsed, density);
    else if (elapsed >= 0) {
      if (zone.shape === 'line') ultimateBand(ctx, zone, look, strike.spec.phase, elapsed);
      else {
        ultimateField(ctx, zone, strike, look, elapsed, density);
        drawSpecialField(ctx, zone, strike, look, elapsed);
      }
    }
  }
  ctx.restore();
}
