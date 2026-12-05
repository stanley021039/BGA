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
// Sky accents use the exact planned impact centres and resolve at the server strike time.
export function drawBossUltimateBlast(ctx, zone, index, strike, look, elapsed, density) {
  const [kind, shadow, tint, light] = look;
  const r = zone.r;
  if (elapsed < 0) {
    const flight = ultimateClamp(1 + elapsed / 415);
    const fall = flight * flight;
    if (!flight) return;
    const height = (1 - fall) * (29 + r);
    const skew = (index - 1) * 0.51 + (strike.index % 2 ? 0.42 : -0.42);
    const x = zone.x - height * skew;
    const y = zone.y - height;
    ctx.globalAlpha = Math.min(0.93, flight * 3);
    const head = Math.atan2(1, skew);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(head - Math.PI / 2);
    ultimateColumn(ctx, 7 + r * (0.4 + fall), r * 0.24, tint, light);
    ultimateOval(ctx, 0, -0.5, r * 0.14, r * 0.31, 0, shadow);
    if (kind === 'shell') {
      ultimateShape(
        ctx,
        [
          [-0.8, -1.9],
          [0.8, -1.9],
          [0.8, 0.7],
          [0, 1.8],
          [-0.8, 0.7],
        ],
        '#b9c4d3',
      );
      ultimateStroke(
        ctx,
        [
          [-0.65, -0.45],
          [0.65, -0.45],
        ],
        '#dc923e',
        0.38,
      );
    } else {
      ultimateOval(ctx, 0, 0, r * 0.13, r * 0.32, 0, light);
      ultimateOval(ctx, 0, -0.1, r * 0.07, r * 0.2, 0, kind === 'sun' ? '#22131c' : tint);
    }
    ctx.restore();
    return;
  }

  const p = ultimateClamp(elapsed / 510);
  const seed = 3 + index * 2.37 + strike.index * 3.1;
  ctx.save();
  ctx.translate(zone.x, zone.y);
  if (kind === 'shell') drawOrdnanceExplosion(ctx, r, p, seed, density);
  else if (kind === 'pods') drawIonExplosion(ctx, r, p, seed, density);
  else drawMeteorExplosion(ctx, r, p, seed, density);
  ctx.restore();
}

function fillBlastCloud(ctx, x, y, rx, ry, seed, colors) {
  const glow = ctx.createRadialGradient?.(x - rx * 0.16, y + ry * 0.13, 0, x, y, Math.max(rx, ry));
  if (glow) {
    glow.addColorStop(0, colors[0]);
    glow.addColorStop(0.32, colors[1]);
    glow.addColorStop(0.74, colors[2]);
    glow.addColorStop(1, colors[3]);
  }
  const points = [];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * ultimateTurn;
    const f = 0.97 + 0.18 * Math.sin(i * 2.13 + seed) + 0.1 * Math.cos(i * 3.5 - seed);
    points.push({ x: x + Math.cos(a) * rx * f, y: y + Math.sin(a) * ry * f });
  }
  ctx.beginPath();
  const tail = points.at(-1);
  ctx.moveTo((tail.x + points[0].x) / 2, (tail.y + points[0].y) / 2);
  for (let i = 0; i < points.length; i++) {
    const at = points[i],
      next = points[(i + 1) % points.length];
    ctx.quadraticCurveTo(at.x, at.y, (at.x + next.x) / 2, (at.y + next.y) / 2);
  }
  ctx.closePath();
  ctx.fillStyle = glow || colors[1];
  ctx.fill();
}

const blastFire = ['#fff9d5', '#ffbc54', '#da4b18ee', '#53221600'];
const blastSoot = ['#615050ee', '#382c30aa', '#130e17aa', '#17121800'];
const blastBlackFire = ['#ffe899', '#f46b24', '#601326ef', '#170b2000'];

function drawOrdnanceExplosion(ctx, r, p, seed, density) {
  const fade = 1 - p,
    bloom = Math.sqrt(p),
    flash = Math.max(0, 1 - p * 5.5);
  ctx.globalAlpha = flash * 0.94;
  ultimateGlow(ctx, 0, 0, r * 0.94, '#fff5d1');
  const shock = r * (0.3 + bloom * 0.69);
  ctx.globalAlpha = fade * Math.min(0.9, p * 6) * 0.78;
  ultimateArc(ctx, 0, 0, shock, shock, 0, 0, ultimateTurn, '#ffbc77', 0.42 + flash * 0.84);
  ctx.globalAlpha = fade * 0.7;
  const cloudHeight = r * (0.23 + bloom * 0.89);
  const billow = r * (0.35 + bloom * 0.6);
  fillBlastCloud(ctx, 0, -cloudHeight * 0.76, billow, billow * 0.64, seed, blastSoot);
  for (let i = 0; i < 3; i++) {
    if (density < 0.65 && i !== 1) continue;
    const side = i - 1;
    ctx.globalAlpha = fade * (1 - p * 0.75);
    fillBlastCloud(
      ctx,
      side * r * (0.17 + p * 0.65),
      -cloudHeight * (0.56 - Math.abs(side) * 0.27),
      billow * (i % 2 ? 0.75 : 0.53),
      billow * (i % 2 ? 0.8 : 0.55),
      seed + i * 2,
      blastFire,
    );
  }
  ctx.globalAlpha = fade * 0.9;
  ultimateGlow(ctx, 0, -r * (0.07 + bloom * 0.28), r * (0.37 + bloom * 0.45), '#ffb758');
  const embers = Math.max(4, Math.round(9 * density));
  for (let i = 0; i < embers; i++) {
    const a = seed + i * 2.4;
    const d = r * (0.2 + bloom * (0.51 + (i % 3) * 0.12));
    const x = Math.cos(a) * d,
      y = Math.sin(a) * d - Math.sin(p * Math.PI) * r * 0.53;
    ctx.globalAlpha = fade * (0.45 + (i % 2) * 0.4);
    ultimateStroke(
      ctx,
      [
        [x * 0.71, y * 0.72],
        [x, y],
      ],
      i % 2 ? '#fff3bb' : '#ec7935',
      0.16 + (i % 3) * 0.1,
    );
    ultimateShape(
      ctx,
      [
        [x - 0.42, y + 0.25],
        [x + 0.35, y + 0.32],
        [x + 0.32, y - 0.53],
      ],
      i % 3 ? '#43323a' : '#e78551',
    );
  }
}

function drawIonExplosion(ctx, r, p, seed, density) {
  const flash = Math.max(0, 1 - p * 7),
    fade = 1 - p,
    surge = Math.sqrt(p);
  const blast = r * (0.39 + surge * 0.57);
  ctx.globalAlpha = flash * 0.9;
  ultimateGlow(ctx, 0, 0, r * 0.91, '#dcfbff');
  ctx.globalAlpha = fade * 0.76;
  ultimateGlow(ctx, 0, -r * (0.4 - p * 0.25), r * (0.75 + surge * 0.24), '#8dacff');
  const height = r * (0.42 + surge * 1.6);
  const branches = Math.max(3, Math.round(6 * density));
  for (let i = 0; i < branches; i++) {
    const a = (i * ultimateTurn) / branches + seed;
    const sign = i % 2 === 0 ? 1 : -1;
    const x = Math.cos(a) * blast,
      y = Math.sin(a) * blast;
    ctx.globalAlpha = fade;
    ultimateStroke(
      ctx,
      [
        [0, 0],
        [x * 0.33, y * 0.34 - height * 0.12],
        [x * 0.6, y * 0.45 + sign * height * 0.1],
        [x * 0.71, y * 0.71],
        [x, y],
      ],
      '#738bff',
      0.75 + flash * 0.42,
    );
    ultimateStroke(
      ctx,
      [
        [x * 0.3, y * 0.29 - height * 0.12],
        [x * 0.58, y * 0.42 + sign * height * 0.1],
        [x * 0.71, y * 0.71],
      ],
      '#e9fbff',
      0.22 + flash * 0.19,
    );
    const tooth = i < 3 ? height * 0.81 : height * 0.49;
    ctx.globalAlpha = fade * (i % 2 ? 0.53 : 0.8);
    ultimateShape(
      ctx,
      [
        [x * 0.08, y * 0.12],
        [x * 0.28, y * 0.43 - tooth],
        [x * 0.59, y * 0.56 - tooth * 0.73],
        [x * 0.37, y * 0.55],
      ],
      i % 2 ? '#6789ff' : '#bde5ff',
    );
  }
  ctx.globalAlpha = fade * 0.93;
  ultimateOval(ctx, 0, 0, r * (0.13 + surge * 0.12), r * (0.12 + surge * 0.12), 0, '#f0fcff');
}

function drawMeteorExplosion(ctx, r, p, seed, density) {
  const fade = 1 - p,
    surge = Math.sqrt(p);
  const distance = r * (0.35 + surge * 0.64);
  const flash = Math.max(0, 1 - p * 5.8);
  ctx.globalAlpha = flash * 0.95;
  ultimateGlow(ctx, 0, 0, r * 0.89, '#ffbe4c');
  const fissures = Math.max(3, Math.round(5 * density));
  for (let i = 0; i < fissures; i++) {
    const a = (i * ultimateTurn) / fissures + seed;
    const x = Math.cos(a) * distance,
      y = Math.sin(a) * distance;
    ctx.globalAlpha = fade * 0.68;
    ultimateStroke(
      ctx,
      [
        [x * 0.12, y * 0.12],
        [x * 0.5, y * 0.53],
        [x * 0.66, y * 0.78 - r * 0.12],
        [x, y],
      ],
      '#db4f24',
      0.37,
    );
    ctx.globalAlpha = fade * 0.88;
    fillBlastCloud(
      ctx,
      x * 0.61,
      y * 0.58 - r * (0.12 + p * 0.68),
      r * (0.26 + surge * 0.27),
      r * (0.23 + surge * 0.52),
      seed + i * 1.25,
      blastBlackFire,
    );
  }
  ctx.globalAlpha = fade * 0.95;
  ultimateOval(
    ctx,
    0,
    -r * (0.06 + surge * 0.51),
    r * (0.22 + p * 0.24),
    r * (0.25 + p * 0.36),
    -0.2,
    '#200e22',
  );
  ctx.globalAlpha = fade * 0.83;
  ultimateArc(
    ctx,
    0,
    -r * (0.06 + surge * 0.51),
    r * (0.22 + p * 0.24),
    r * (0.25 + p * 0.36),
    -0.2,
    seed + p * 3,
    Math.PI * 1.19,
    '#ff963d',
    0.28 + flash * 0.55,
  );
}
