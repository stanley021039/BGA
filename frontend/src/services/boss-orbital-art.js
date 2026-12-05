function orbitalSegment(ctx, x, y, x2, y2, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function orbitalRing(ctx, x, y, radius, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
}

function pod(ctx, x, y, angle, scale, spec) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#253249';
  ctx.strokeStyle = spec.color;
  ctx.lineWidth = 0.16;
  ctx.beginPath();
  ctx.moveTo(1.55, -0.38);
  ctx.lineTo(0.58, -0.74);
  ctx.lineTo(-0.85, -0.58);
  ctx.lineTo(-1.48, -0.95);
  ctx.lineTo(-1.22, 0.95);
  ctx.lineTo(0.64, 0.69);
  ctx.lineTo(1.55, 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  orbitalSegment(ctx, -0.82, 0, 1.1, 0, 0.17, spec.phase === 3 ? '#da9bfa' : spec.accent);
  orbitalSegment(ctx, -1.65, 0, -2.45, 0, 0.26, spec.color);
  for (const side of [-1, 1]) {
    orbitalSegment(ctx, -1.25, side * 0.56, -0.55, side * 0.42, 0.12, spec.accent);
    orbitalSegment(ctx, 0.55, side * 0.38, 1.55, side * 0.22, 0.1, spec.color);
  }
  ctx.restore();
}

// Each pod reaches the position used by the server before its beam fires.
export function drawOrbitalStrike(ctx, spec, zones, source, age, shoulders) {
  const elapsed = age - spec.windup;
  if (elapsed < -spec.windup || elapsed > 500) return;
  const launch = Math.min(1, Math.max(0, 1 + elapsed / 640));
  const travel = 1 - (1 - launch) ** 2;
  const tail = Math.max(0, 1 - Math.max(0, elapsed) / 460);
  const firing = elapsed >= 0;
  ctx.save();
  ctx.lineCap = 'round';
  if (!firing) {
    const charge = Math.min(1, Math.max(0, age / spec.windup));
    const radius = 0.65 + charge * 1.55;
    ctx.globalAlpha = 0.28 + charge * 0.52;
    for (const { x, y } of shoulders || [source]) {
      orbitalRing(ctx, x, y, radius, 0.24, spec.color);
      orbitalRing(ctx, x, y, radius * 0.52, 0.18, spec.accent);
    }
  }
  for (const [index, zone] of zones.entries()) {
    const linear = zone.shape === 'line';
    const end = linear ? { x: zone.x2, y: zone.y2 } : zone;
    if (spec.motif !== 'rail' && !firing) {
      if (!launch) continue;
      const dx = zone.x - source.x;
      const dy = zone.y - source.y;
      const x = source.x + dx * travel;
      const y = source.y + dy * travel - Math.sin(travel * Math.PI) * (5 + index * 1.5);
      const heading = Math.atan2(dy, dx);
      const aim = linear ? Math.atan2(end.y - zone.y, end.x - zone.x) : heading;
      ctx.globalAlpha = Math.min(1, launch * 3);
      pod(ctx, x, y, travel < 0.85 ? heading : aim, spec.slot === 'r' ? 1.24 : 1, spec);
      continue;
    }
    if (!firing) continue;
    if (linear) {
      const heading = Math.atan2(end.y - zone.y, end.x - zone.x);
      if (spec.twinMuzzles && shoulders?.length === 2) {
        const merge = {
          x: zone.x + (end.x - zone.x) * 0.24,
          y: zone.y + (end.y - zone.y) * 0.24,
        };
        for (const muzzle of shoulders) {
          ctx.globalAlpha = tail * 0.62;
          orbitalSegment(ctx, muzzle.x, muzzle.y, merge.x, merge.y, 3.4, spec.color);
          ctx.globalAlpha = tail;
          orbitalSegment(ctx, muzzle.x, muzzle.y, merge.x, merge.y, 1, spec.accent);
          orbitalRing(ctx, muzzle.x, muzzle.y, 0.9 + elapsed / 125, 0.45, spec.accent);
        }
        ctx.globalAlpha = tail * 0.72;
        orbitalRing(ctx, end.x, end.y, 2.2 + elapsed / 37, 0.65, spec.color);
        orbitalRing(ctx, end.x, end.y, 1.2 + elapsed / 55, 0.32, spec.accent);
      }
      if (spec.motif === 'pods') {
        ctx.globalAlpha = tail;
        pod(ctx, zone.x, zone.y, heading, spec.slot === 'r' ? 1.24 : 1, spec);
      }
      ctx.globalAlpha = tail * 0.38;
      orbitalSegment(ctx, zone.x, zone.y, end.x, end.y, zone.w * 0.75, spec.color);
      ctx.globalAlpha = tail;
      orbitalSegment(ctx, zone.x, zone.y, end.x, end.y, zone.w * 0.26, spec.accent);
      if (elapsed < 220) {
        const muzzle = spec.motif === 'rail' ? shoulders?.[index % 2] || source : zone;
        const spread = 0.65 + elapsed / 134;
        orbitalRing(ctx, muzzle.x, muzzle.y, spread, 0.28, spec.accent);
        for (const side of [-1, 1]) {
          const dir = heading + side * 0.35;
          orbitalSegment(
            ctx,
            muzzle.x,
            muzzle.y,
            muzzle.x + Math.cos(dir) * spread * 1.8,
            muzzle.y + Math.sin(dir) * spread * 1.8,
            0.17,
            spec.color,
          );
        }
      }
    } else {
      const blast = Math.max(0.03, Math.min(1, elapsed / 285));
      ctx.globalAlpha = tail * 0.68;
      orbitalRing(ctx, end.x, end.y, zone.r * blast, 0.85, spec.color);
      orbitalRing(ctx, end.x, end.y, zone.r * blast * 0.62, 0.35, spec.accent);
      for (let index = 0; index < 6; index++) {
        const angle = (index * Math.PI) / 3;
        const dx = Math.cos(angle) * zone.r * blast;
        const dy = Math.sin(angle) * zone.r * blast;
        orbitalSegment(
          ctx,
          end.x + dx * 0.65,
          end.y + dy * 0.65,
          end.x + dx,
          end.y + dy,
          0.24,
          spec.accent,
        );
      }
    }
  }
  ctx.restore();
}
