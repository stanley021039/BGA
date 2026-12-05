export const ultimateTurn = 2 * Math.PI;
export const ultimateClamp = (n) => Math.max(0, Math.min(1, n));

export function ultimateStroke(ctx, points, tint, width) {
  ctx.beginPath();
  for (const [i, [x, y]] of points.entries()) {
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.strokeStyle = tint;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function ultimateShape(ctx, points, tint) {
  ctx.beginPath();
  for (const [i, [x, y]] of points.entries()) {
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = tint;
  ctx.fill();
}

export function ultimateOval(ctx, x, y, rx, ry, tilt, tint) {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, tilt, 0, ultimateTurn);
  ctx.fill();
}

export function ultimateArc(ctx, x, y, rx, ry, tilt, start, span, tint, width) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, tilt, start, start + span);
  ctx.strokeStyle = tint;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function ultimateGlow(ctx, x, y, r, tint) {
  const glow = ctx.createRadialGradient?.(x, y, 0, x, y, r);
  if (!glow) return;
  glow.addColorStop(0, tint);
  glow.addColorStop(0.23, tint + 'b8');
  glow.addColorStop(1, tint + '00');
  ultimateOval(ctx, x, y, r, r, 0, glow);
}

export function ultimateColumn(ctx, height, width, tint, light) {
  const gradient = ctx.createLinearGradient?.(0, -height, 0, 0);
  gradient?.addColorStop(0, tint + '00');
  gradient?.addColorStop(0.55, tint);
  gradient?.addColorStop(1, light);
  ultimateShape(
    ctx,
    [
      [-width, 0],
      [-width * 0.38, -height * 0.77],
      [0, -height],
      [width * 0.64, -height * 0.53],
      [width, 0],
    ],
    gradient || tint,
  );
}
