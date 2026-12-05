// Stitch R5 (2026-12-02): retain the material/pose storyboard, with server-locked
// zones and the existing canvas lifecycle instead of the prototype's timers.
export function drawBossW(ctx, spec, zones, emitter, age, flankEmitters) {
  const t = age - spec.windup;
  if (t < -900 || t > 550) return;
  const travelMs =
    {
      'shell-mortar': 480,
      'stone-throw': 520,
      'drone-dive': 540,
      'acid-sac': 360,
      'chain-anchor': 330,
      'prism-shear': 280,
      'tail-hammer': 430,
      'snake-bite': 230,
      'axe-heel': 360,
      'heel-aftershock': 180,
    }[spec.motif] || 420;
  const p = Math.max(0, Math.min(1, (t + travelMs) / travelMs));
  const impact = Math.max(0, t / 550);
  const fade = t < 0 ? 1 : 1 - impact;
  const lift = Math.sin(p * Math.PI) * (spec.motif === 'stone-throw' ? 18 : 9);
  const dark = 'rgb(19 23 32)';
  const metal = (x, y, height, color = spec.color, edge = spec.accent) => {
    const gradient = ctx.createLinearGradient?.(
      x - height * 0.25,
      y - height,
      x + height * 0.25,
      y + 0.1,
    );
    if (!gradient?.addColorStop) return color;
    gradient.addColorStop(0, dark);
    gradient.addColorStop(0.35, color);
    gradient.addColorStop(0.47, edge);
    gradient.addColorStop(0.59, color);
    gradient.addColorStop(1, dark);
    return gradient;
  };
  const polygon = (points, fill, stroke) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.14;
      ctx.stroke();
    }
  };
  const oval = (x, y, rx, ry, fill) => {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const line = (points, width, color) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.lineJoin = 'round';
  if (t < -travelMs) {
    const progress = (t + 900) / (900 - travelMs);
    const aim = zones[0];
    const floor = ['crystal-pillar', 'water-bell', 'fold-panel', 'flame-lance'].includes(
      spec.motif,
    );
    const point = floor ? aim : emitter;
    const charge = Math.max(0.03, progress);
    ctx.translate(point.x, point.y);
    ctx.globalAlpha = charge * 0.62;
    if (spec.motif === 'water-bell') {
      oval(0, -charge * 0.6, 1 + charge * 2, 0.4 + charge * 0.45, spec.color);
      line(
        [
          [-1.8, 0.3],
          [-0.6, -0.5],
          [0.6, -0.5],
          [1.8, 0.3],
        ],
        0.21,
        spec.accent,
      );
    } else if (spec.motif === 'fold-panel') {
      for (const side of [-1, 1]) {
        polygon(
          [
            [side * charge, 0],
            [side * 0.56, -1.9 * charge],
            [side * (1.8 - charge), -1.45 * charge],
            [side * 1.85, -0.2],
          ],
          dark,
          spec.accent,
        );
      }
    } else if (floor) {
      for (let i = -1; i <= 1; i++) {
        const height = charge * (i ? 1.6 : 2.9);
        const offset = i * (2.1 - charge * 0.95);
        polygon(
          [
            [offset - 0.55, 0.55],
            [offset + i * 0.3, -height],
            [offset + 0.45, 0.12],
          ],
          spec.color,
          spec.accent,
        );
      }
    } else if (['drone-dive', 'shell-mortar'].includes(spec.motif)) {
      for (const side of [-1, 1]) {
        polygon(
          [
            [side * 2.1, 0.6],
            [side * (1.4 - charge * 0.45), -0.85],
            [side * 0.34, -1.1],
            [side * 0.55, 0.34],
          ],
          dark,
          spec.accent,
        );
        line(
          [
            [side * 1.5, 0.2],
            [side * 0.62, 0.2],
          ],
          0.34,
          spec.color,
        );
      }
    } else {
      const bearing = Math.atan2(aim.y - emitter.y, aim.x - emitter.x);
      ctx.rotate(bearing);
      polygon(
        [
          [-2.1, -0.65],
          [-0.72, -1.15],
          [1.6 * charge, 0],
          [-0.71, 0.9],
          [-2.1, 0.56],
        ],
        dark,
        spec.color,
      );
      line(
        [
          [-1.6, -0.45],
          [-0.55, -0.67],
          [charge * 1.4, 0],
        ],
        0.23,
        spec.accent,
      );
    }
    ctx.restore();
    return;
  }
  for (const [index, z] of zones.entries()) {
    const source = flankEmitters?.[index % 2] || emitter;
    const end =
      z.shape === 'line'
        ? { x: z.x2, y: z.y2 }
        : z.shape === 'sector'
          ? {
              x: z.x + Math.cos(z.direction) * z.r * 0.65,
              y: z.y + Math.sin(z.direction) * z.r * 0.65,
            }
          : z;
    const x = source.x + (end.x - source.x) * p,
      y = source.y + (end.y - source.y) * p - lift;
    const angle = Math.atan2(end.y - source.y, end.x - source.x);
    // Cast shadows remain on the locked ground; airborne meshes are never
    // clipped to a floor hitbox, so limbs and projectiles cannot be cut off.
    ctx.globalAlpha = fade * (t < 0 ? 0.26 : 0.45);
    oval(end.x, end.y, 2.5 + impact * 2, 0.65, dark);
    ctx.globalAlpha = fade;
    switch (spec.motif) {
      case 'crystal-pillar': {
        const h = t < 0 ? Math.max(0, 1 + t / 150) * 11 : 11 * (1 - impact ** 2);
        if (h === 0) {
          line(
            [
              [end.x - 4, end.y + 1],
              [end.x - 1, end.y],
              [end.x + 1, end.y + 0.7],
              [end.x + 4, end.y - 1],
            ],
            0.2,
            spec.accent,
          );
          break;
        }
        for (let i = -spec.phase; i <= spec.phase; i++) {
          const bx = end.x + i * 1.35;
          const spike = h * (1.2 - Math.abs(i) * 0.17);
          const lean = i * 0.9 + Math.sin(p * 4 + i) * 1.2;
          polygon(
            [
              [bx - 1.4, end.y],
              [bx + lean - 0.8, end.y - spike * 0.8],
              [bx + lean + 0.4, end.y - spike],
              [bx + 1.6, end.y],
            ],
            metal(bx, end.y, spike),
          );
          polygon(
            [
              [bx + lean + 0.4, end.y - spike],
              [bx + 0.5, end.y],
              [bx + 1.6, end.y],
            ],
            spec.color,
          );
        }
        break;
      }
      case 'water-bell': {
        const fall = Math.max(0, Math.min(1, (t + 300) / 300));
        const top = end.y - 20 * (1 - fall);
        ctx.globalAlpha = fade * 0.72;
        const spread = 2.5 + impact * 7;
        const height = t < 0 ? 9 + fall * 7 : 14 * (1 - impact) ** 2;
        ctx.beginPath();
        ctx.moveTo(end.x - spread, top);
        ctx.bezierCurveTo(
          end.x - spread * 0.5,
          top - height,
          end.x + spread * 0.7,
          top - height,
          end.x + spread,
          top,
        );
        ctx.quadraticCurveTo(end.x, top + 2.6, end.x - spread, top);
        ctx.fillStyle = metal(end.x, top, height);
        ctx.fill();
        ctx.globalAlpha = fade * 0.36;
        ctx.beginPath();
        ctx.moveTo(end.x - spread * 1.1, top - 1);
        ctx.bezierCurveTo(
          end.x - spread * 1.9,
          top - height * 0.3,
          end.x + spread * 1.9,
          top - height * 0.55,
          end.x + spread * 1.1,
          top - 1,
        );
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = 0.68;
        ctx.stroke();
        for (let i = 0; i < 3 + spec.phase; i++) {
          const offset = (i / (2 + spec.phase) - 0.5) * spread * 1.6;
          line(
            [
              [end.x + offset * 0.55, top - height * 0.66],
              [end.x + offset, top - 0.45],
            ],
            0.13 + i * 0.035,
            spec.accent,
          );
        }
        if (t >= 0) {
          ctx.globalAlpha = fade * 0.72;
          for (let i = 0; i < 12; i++) {
            const a = i * 2.4;
            const range = 2 + impact * (4 + (i % 5));
            oval(
              end.x + Math.cos(a) * range,
              end.y + Math.sin(a) * range * 0.55 - Math.sin(impact * Math.PI) * (4 + (i % 3)),
              0.13 + (i % 3) * 0.08,
              0.34 + (i % 4) * 0.13,
              spec.accent,
            );
          }
        }
        break;
      }
      case 'shell-mortar':
      case 'stone-throw': {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p * 5 + index + impact * 2);
        const shell = spec.motif === 'shell-mortar';
        if (t >= 0) ctx.scale(1 - impact * 0.7, 1 - impact * 0.7);
        const body = shell
          ? [
              [-3.6, 1],
              [-3, -1.3],
              [-0.6, -2.8],
              [1.2, -2.6],
              [2.7, -0.9],
              [3.5, 1.8],
              [0.6, 1.1],
              [-1.6, 2.1],
            ]
          : [
              [-4, 0],
              [-2.7, -3.3],
              [2.5, -2.8],
              [4, 0],
              [2.4, 2.7],
              [-1.8, 2.2],
            ];
        polygon(
          body,
          metal(
            0,
            1,
            4,
            shell ? spec.color : 'rgb(103 92 81)',
            shell ? spec.accent : 'rgb(195 186 169)',
          ),
        );
        if (!shell) {
          polygon([body[1], body[2], [1.4, -0.3], [-1.6, 0.55]], 'rgb(146 132 116)');
          polygon(
            [
              [-4, 0],
              [-1.6, 0.55],
              [1.4, -0.3],
              [2.4, 2.7],
              [-1.8, 2.2],
            ],
            'rgb(71 65 62)',
          );
          line(
            [
              [-2.7, -3.3],
              [-1.6, 0.55],
              [-0.7, 1.3],
            ],
            0.2,
            dark,
          );
        }
        if (shell) {
          ctx.beginPath();
          for (let i = 0; i < 30; i++) {
            const a = i * 0.4,
              r = i * 0.055;
            const dx = Math.cos(a) * r,
              dy = Math.sin(a) * r;
            i ? ctx.lineTo(dx, dy) : ctx.moveTo(dx, dy);
          }
          ctx.strokeStyle = spec.accent;
          ctx.lineWidth = 0.22;
          ctx.stroke();
        }
        ctx.restore();
        break;
      }
      case 'fold-panel': {
        const squash = t < 0 ? 1.8 - p : Math.max(0.05, 1 - impact * 3);
        for (let i = 0; i < 3 + spec.phase; i++) {
          const by = end.y - i * 2.4 * squash;
          const shift = (1 - p) * (i % 2 ? 2 : -2) + impact * i * 0.7;
          ctx.globalAlpha = fade * (0.18 + i * 0.08);
          polygon(
            [
              [end.x - 5 + i + shift, by - 1],
              [end.x + 4 + shift, by - 3],
              [end.x + 6 - i + shift, by + 1],
              [end.x - 3 + shift, by + 3],
            ],
            metal(end.x, by, 5),
            spec.accent,
          );
        }
        break;
      }
      case 'flame-lance': {
        const h = t < 0 ? Math.max(0, 1 + t / 180) * 13 : 13 * (1 - impact ** 2);
        if (h === 0) {
          line(
            [
              [x - 1.5, y - 0.6],
              [x + 1.3, y],
              [x - 1, y + 0.5],
            ],
            0.8,
            spec.color,
          );
          break;
        }
        polygon(
          [
            [end.x - 2, end.y],
            [end.x - 0.6, end.y - h],
            [end.x + 0.6, end.y - h - 3],
            [end.x + 2, end.y],
          ],
          metal(end.x, end.y, h, dark, spec.color),
        );
        polygon(
          [
            [end.x - 0.5, end.y],
            [end.x + 0.6, end.y - h - 3],
            [end.x + 0.6, end.y],
          ],
          spec.color,
        );
        for (let i = 0; i < spec.phase + 2; i++) {
          const n = i / (spec.phase + 1);
          line(
            [
              [end.x - 1 + n * 2, end.y - n * h],
              [end.x - 0.4 + n, end.y - n * h - 1.5],
            ],
            0.12,
            spec.accent,
          );
        }
        break;
      }
      case 'drone-dive': {
        ctx.save();
        const returnFlight = impact ** 1.6;
        ctx.translate(x + Math.cos(angle) * returnFlight * 6, y - returnFlight * 17);
        ctx.rotate(angle - Math.sin(p * Math.PI) * 0.45 - returnFlight * 0.7);
        polygon(
          [
            [-3, 0],
            [-1, -1.3],
            [1, -1],
            [3, 0],
            [1, 1],
            [-1, 1.3],
          ],
          metal(0, 1.3, 2.7),
        );
        polygon(
          [
            [-2, -0.5],
            [-3, -3],
            [0, -1],
            [1, 0],
            [-3, 3],
            [-2, 0.5],
          ],
          metal(0, 3, 6),
        );
        line(
          [
            [-3, 0],
            [-6 - 0.8 * Math.sin(p * 30), 0],
          ],
          0.5,
          spec.accent,
        );
        polygon(
          [
            [-1, -0.6],
            [0.7, -0.6],
            [1.7, 0],
            [0.7, 0.6],
            [-1, 0.6],
          ],
          dark,
        );
        line(
          [
            [-2.4, -2.5],
            [-1.2, -1.1],
            [0.3, -0.8],
          ],
          0.16,
          spec.accent,
        );
        line(
          [
            [-2.4, 2.5],
            [-1.2, 1.1],
            [0.3, 0.8],
          ],
          0.16,
          spec.accent,
        );
        ctx.restore();
        if (t >= 0 && t < 160) {
          ctx.globalAlpha = (1 - t / 160) * 0.85;
          for (let i = 0; i < 3; i++) {
            const offset = (i - 1) * 1.8;
            const groundX = end.x - Math.cos(angle) * (3 - offset);
            const groundY = end.y - Math.sin(angle) * (3 - offset);
            line(
              [
                [groundX - 1.8, groundY - 5 - i],
                [groundX, groundY],
              ],
              0.23,
              spec.accent,
            );
          }
        }
        break;
      }
      case 'acid-sac': {
        const r = t < 0 ? 1.6 + p * 1.5 : 3.1 + impact * 2;
        ctx.globalAlpha = fade * 0.75;
        oval(x, y, r, t < 0 ? r * 1.2 : r * (1 - impact) ** 2, metal(x, y + r, r * 2));
        ctx.globalAlpha = fade * 0.38;
        for (let i = 0; i < 4 + spec.phase; i++) {
          const a = i * 2.4 + p;
          oval(x + Math.cos(a) * r * 0.64, y + Math.sin(a) * r * 0.6, 0.38, 0.28, spec.accent);
        }
        if (t >= 0)
          for (let i = 0; i < 5; i++)
            oval(
              end.x + Math.cos(i * 2.4) * impact * 7,
              end.y + Math.sin(i * 2.4) * impact * 4,
              0.45,
              0.75,
              spec.color,
            );
        break;
      }
      case 'chain-anchor': {
        const extension = t < 0 ? p : 1 - impact ** 2;
        const tip = {
          x: source.x + (end.x - source.x) * extension,
          y: source.y + (end.y - source.y) * extension,
        };
        const sag = Math.sin(extension * Math.PI) * 4;
        const links = Math.max(
          2,
          Math.min(24, Math.ceil(Math.hypot(tip.x - source.x, tip.y - source.y) / 1.9)),
        );
        for (let i = 0; i < links; i++) {
          const q = i / links;
          const linkX = source.x + (tip.x - source.x) * q,
            linkY = source.y + (tip.y - source.y) * q + Math.sin(q * Math.PI) * sag;
          ctx.beginPath();
          ctx.ellipse(
            linkX,
            linkY,
            1.28,
            i % 2 ? 0.38 : 0.58,
            angle + (i % 2) * 0.7,
            0,
            Math.PI * 2,
          );
          ctx.strokeStyle = metal(linkX, linkY, 0.8);
          ctx.lineWidth = 0.52;
          ctx.stroke();
        }
        polygon(
          [
            [tip.x - 2, tip.y - 3],
            [tip.x, tip.y + 2],
            [tip.x + 3, tip.y - 3],
            [tip.x + 0.7, tip.y - 1],
          ],
          metal(tip.x, tip.y, 4),
          spec.color,
        );
        break;
      }
      case 'prism-shear': {
        const side = index % 2 ? 1 : -1;
        const spread = side * ((1 - p) * 8 + impact * 2);
        polygon(
          [
            [source.x, source.y],
            [end.x - 2, end.y - spread - 2],
            [end.x + 2, end.y - spread],
            [source.x + 2, source.y + 1],
          ],
          metal(end.x, end.y + spread, 9),
        );
        polygon(
          [
            [source.x + 2, source.y + 1],
            [end.x + 2, end.y - spread],
            [end.x, end.y - spread + 1],
          ],
          spec.color,
        );
        line(
          [
            [source.x + 2, source.y + 1],
            [end.x + 2, end.y - spread],
          ],
          0.23,
          spec.accent,
        );
        break;
      }
      case 'tail-hammer': {
        const extension = t < 0 ? Math.sin((p * Math.PI) / 2) : 1 - impact ** 2;
        const tipX = source.x + (end.x - source.x) * extension;
        const tipY = source.y + (end.y - source.y) * extension - (1 - p) * 10;
        const bend = source.y - 9 * Math.sin(p * Math.PI) + impact * 2;
        ctx.beginPath();
        ctx.moveTo(source.x, source.y);
        ctx.quadraticCurveTo((source.x + tipX) / 2, bend, tipX, tipY);
        ctx.lineWidth = 3.1;
        ctx.strokeStyle = metal((source.x + tipX) / 2, tipY + 2, Math.abs(tipY - bend) + 3);
        ctx.stroke();
        for (let i = 0; i < 12; i++) {
          const q = i / 12,
            tx = source.x + (tipX - source.x) * q,
            ty = (1 - q) ** 2 * source.y + 2 * (1 - q) * q * bend + q * q * tipY;
          polygon(
            [
              [tx - 1, ty],
              [tx, ty - 1.5],
              [tx + 1.1, ty],
              [tx, ty + 0.6],
            ],
            metal(tx, ty + 1, 2.2),
            spec.color,
          );
        }
        polygon(
          [
            [tipX - 2, tipY - 1.8],
            [tipX + 1.5, tipY - 2.4],
            [tipX + 3, tipY],
            [tipX, tipY + 1.5],
          ],
          metal(tipX, tipY + 1.5, 4.2),
        );
        break;
      }
      case 'snake-bite': {
        const q = t < 0 ? p ** 2 : 1 - impact;
        const tip = { x: source.x + (end.x - source.x) * q, y: source.y + (end.y - source.y) * q };
        ctx.beginPath();
        ctx.moveTo(source.x, source.y);
        ctx.bezierCurveTo(source.x + 8, source.y - 5, tip.x - 8, tip.y + 4, tip.x, tip.y);
        ctx.lineWidth = 2.3;
        ctx.strokeStyle = metal(tip.x, tip.y + 1.4, 5);
        ctx.stroke();
        ctx.save();
        ctx.translate(tip.x, tip.y);
        ctx.rotate(angle);
        const jaw = Math.sin(p * Math.PI) * 1.8 + 0.35;
        polygon(
          [
            [-2, 0],
            [1, -jaw],
            [3, -jaw * 0.7],
            [1, 0.2],
          ],
          metal(0, 0, 2),
        );
        polygon(
          [
            [-2, 0.2],
            [3, jaw],
            [0, jaw + 0.5],
          ],
          metal(0, 2, 2),
        );
        polygon(
          [
            [1, -jaw],
            [1.3, -jaw + 1],
            [1.7, -jaw],
          ],
          spec.accent,
        );
        ctx.restore();
        break;
      }
      case 'axe-heel': {
        const tip = { x: end.x, y: end.y - (1 - p ** 3) * 15 - impact * 5 };
        const knee = {
          x: (source.x + tip.x) * 0.5 + 2,
          y: (source.y + tip.y) * 0.5 - 4 + impact * 3,
        };
        polygon(
          [
            [source.x - 1.6, source.y],
            [source.x + 1, source.y - 2],
            [knee.x + 2, knee.y - 1.8],
            [tip.x + 1.5, tip.y - 3],
            [tip.x - 1, tip.y - 2],
            [knee.x - 1.6, knee.y + 1.2],
          ],
          metal(knee.x, knee.y + 2, 7),
        );
        polygon(
          [
            [tip.x - 1, tip.y - 3],
            [tip.x + 2, tip.y - 3],
            [tip.x + 3, tip.y],
            [tip.x - 2, tip.y],
          ],
          metal(tip.x, tip.y, 3),
        );
        polygon(
          [
            [knee.x - 1.3, knee.y],
            [knee.x, knee.y - 1.5],
            [knee.x + 1.2, knee.y],
            [knee.x, knee.y + 1],
          ],
          dark,
          spec.color,
        );
        line(
          [
            [knee.x, knee.y],
            [tip.x, tip.y - 3],
            [tip.x + 2, tip.y - 1],
          ],
          0.35,
          spec.accent,
        );
        break;
      }
      case 'heel-aftershock': {
        if (t < 0) break;
        const radius = z.r * (0.32 + impact * 0.64);
        ctx.globalAlpha = fade * 0.68;
        for (let i = 0; i < 5; i++) {
          const direction = z.direction + (i / 4 - 0.5) * z.angle * 0.8;
          const x = z.x + Math.cos(direction) * radius;
          const y = z.y + Math.sin(direction) * radius;
          line(
            [
              [x, y],
              [x + 1, y - 1.4 * fade],
              [x + 1.6, y - 0.4],
            ],
            0.3,
            spec.color,
          );
        }
        break;
      }
    }
    if (t >= 0 && !['water-bell', 'acid-sac', 'fold-panel'].includes(spec.motif)) {
      // Hard materials shed angular debris. Fluid and dimensional casts have their own cleanup.
      ctx.globalAlpha = fade * 0.72;
      const reach = Math.min(7, z.r || z.w || 4);
      for (let i = 0; i < 6 + spec.phase; i++) {
        const a = i * 2.4 + index * 0.3,
          r = impact * reach * (0.45 + (i % 4) * 0.17);
        const dx = end.x + Math.cos(a) * r,
          dy = end.y + Math.sin(a) * r * 0.5 - Math.sin(impact * Math.PI) * (i % 3);
        polygon(
          [
            [dx, dy],
            [dx + Math.cos(a + 0.7) * 0.8, dy + Math.sin(a + 0.7) * 0.7],
            [dx + Math.cos(a) * 1.2, dy + Math.sin(a) * 0.9],
          ],
          i % 3 ? spec.color : spec.accent,
        );
      }
    }
  }
  ctx.restore();
}
