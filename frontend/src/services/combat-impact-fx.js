// Zero-allocation object-pooled Canvas2D combat impact effects:
// - Velocity-stretched directional comic sparks (160-slot ring buffer)
// - Crisp comic ink impact shockwave rings + 2-frame white flash disc (24-slot pool)
// - Arcing floating damage popups with CRIT/ULT/BLOCK styling (32-slot pool)
// - Local visual Hitstop micro-freeze (35ms crit / 62ms ult) + vignette flash
// - Personal COMBO counter with decay timer

const MAX_SPARKS = 160;
const MAX_RINGS = 24;
const MAX_POPUPS = 32;
const COMBO_WINDOW_MS = 3200;

export function createCombatImpactFx() {
  const sparks = Array.from({ length: MAX_SPARKS }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    age: 0,
    life: 240,
    size: 3,
    color: '#fff5d6',
    ink: '#231b18',
  }));
  let sparkCursor = 0;

  const rings = Array.from({ length: MAX_RINGS }, () => ({
    active: false,
    x: 0,
    y: 0,
    age: 0,
    life: 260,
    maxR: 48,
    tier: 0,
    blocked: false,
    color: '#ffe066',
  }));
  let ringCursor = 0;

  const popups = Array.from({ length: MAX_POPUPS }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    age: 0,
    life: 780,
    text: '',
    prefix: '',
    tier: 0,
    blocked: false,
    weakened: false,
  }));
  let popupCursor = 0;

  let hitstopUntil = 0;
  let hitstopJitter = 0;
  let vignetteAlpha = 0;
  let comboCount = 0;
  let comboUntil = 0;
  let comboPopAt = 0;
  let activeCount = 0;
  let lastTick = 0;

  function formatDamage(n) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
    if (n >= 10000) return `${Math.round(n / 1000)}K`;
    return n.toLocaleString();
  }

  function spawn({
    x,
    y,
    dirX = 1,
    dirY = 0,
    damage = 0,
    tier = 0,
    blocked = false,
    weakened = false,
    isSelfAttack = false,
    now = performance.now(),
  }) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    // 1. Local visual Hitstop (never blocks network/input; purely pauses FX & adds impact vibration)
    if (!blocked && tier >= 1) {
      const stopMs = tier >= 2 ? 62 : 35;
      hitstopUntil = Math.max(hitstopUntil, now + stopMs);
      hitstopJitter = Math.max(hitstopJitter, tier >= 2 ? 4.5 : 2.2);
      if (tier >= 2) vignetteAlpha = Math.max(vignetteAlpha, 0.28);
    }

    // 2. Personal Combo counter
    if (isSelfAttack && !blocked && damage > 0) {
      comboCount = now <= comboUntil ? Math.min(999, comboCount + 1) : 1;
      comboUntil = now + COMBO_WINDOW_MS;
      comboPopAt = now;
    }

    // 3. Shockwave Ring + 2-frame Additive White Flash Disc
    const ring = rings[ringCursor];
    ringCursor = (ringCursor + 1) % MAX_RINGS;
    ring.active = true;
    ring.x = x;
    ring.y = y;
    ring.age = 0;
    ring.life = tier >= 2 ? 340 : tier === 1 ? 260 : 200;
    ring.maxR = blocked ? 38 : tier >= 2 ? 86 : tier === 1 ? 60 : 42;
    ring.tier = tier;
    ring.blocked = blocked;
    ring.color = blocked ? '#7dd3fc' : tier >= 2 ? '#ff5f87' : tier === 1 ? '#ffd166' : '#fff3c4';

    // 4. Directional Velocity-Stretched Sparks (Object Pooled)
    const count = blocked ? 6 : tier >= 2 ? 18 : tier === 1 ? 12 : 8;
    const baseAngle = Math.atan2(dirY, dirX);
    for (let i = 0; i < count; i++) {
      const s = sparks[sparkCursor];
      sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
      const spread = (Math.random() - 0.5) * (tier >= 2 ? Math.PI * 1.9 : Math.PI * 1.15);
      const angle = baseAngle + spread;
      const speed = (tier >= 2 ? 380 : tier === 1 ? 290 : 210) * (0.55 + Math.random() * 0.75);
      s.active = true;
      s.x = x + (Math.random() - 0.5) * 10;
      s.y = y + (Math.random() - 0.5) * 10;
      s.vx = Math.cos(angle) * speed;
      s.vy = Math.sin(angle) * speed - 40;
      s.age = 0;
      s.life = (tier >= 2 ? 340 : 240) * (0.7 + Math.random() * 0.55);
      s.size = (tier >= 2 ? 4.4 : tier === 1 ? 3.5 : 2.6) * (0.8 + Math.random() * 0.5);
      s.color = blocked
        ? '#bae6fd'
        : i % 3 === 0
          ? '#ffffff'
          : tier >= 2
            ? '#ff758f'
            : tier === 1
              ? '#ffd166'
              : '#fde68a';
      s.ink = '#231b18';
    }

    // 5. Arcing Floating Damage Popup
    if (blocked || damage > 0) {
      const p = popups[popupCursor];
      popupCursor = (popupCursor + 1) % MAX_POPUPS;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 18;
      p.y = y - 22;
      p.vx = (dirX || (Math.random() < 0.5 ? -1 : 1)) * (26 + Math.random() * 34);
      p.vy = -(tier >= 2 ? 155 : tier === 1 ? 132 : 108);
      p.age = 0;
      p.life = tier >= 2 ? 920 : tier === 1 ? 820 : 700;
      p.text = blocked ? 'BLOCK' : formatDamage(damage);
      p.prefix = blocked ? '' : tier >= 2 ? 'ULT ' : tier === 1 ? 'CRIT ' : '';
      p.tier = tier;
      p.blocked = blocked;
      p.weakened = weakened;
    }

    activeCount = 1;
  }

  function hasActive(now = performance.now()) {
    return activeCount > 0 || vignetteAlpha > 0.005 || (comboCount > 0 && now <= comboUntil);
  }

  function isFrozen(now) {
    return now < hitstopUntil;
  }

  function draw(ctx, now, camera) {
    const rawDt = lastTick ? Math.min(48, Math.max(0, now - lastTick)) : 16;
    lastTick = now;
    const frozen = now < hitstopUntil;
    const dt = frozen ? 0 : rawDt;
    const dtSec = dt / 1000;
    let alive = 0;

    ctx.save();
    if (frozen && hitstopJitter > 0) {
      const jx = (Math.random() - 0.5) * hitstopJitter * 2;
      const jy = (Math.random() - 0.5) * hitstopJitter * 2;
      ctx.translate(jx, jy);
    }

    // 1. Shockwave rings & 2-frame additive white impact flash
    for (let i = 0; i < MAX_RINGS; i++) {
      const r = rings[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        continue;
      }
      alive++;
      const t = r.age / r.life;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const radius = Math.max(2, r.maxR * easeOut);

      // 2-frame pure white/gold flash disc at impact origin (< 45ms)
      if (r.age < 48) {
        const flashAlpha = (1 - r.age / 48) * (r.tier >= 2 ? 0.92 : 0.78);
        ctx.save();
        ctx.globalAlpha = flashAlpha;
        ctx.fillStyle = r.blocked ? '#e0f2fe' : '#ffffff';
        ctx.beginPath();
        ctx.arc(r.x, r.y, Math.max(4, r.maxR * 0.44 * (1 - r.age / 96)), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Comic bold shockwave ring (warm ink outer + bright core)
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.lineWidth = Math.max(1.5, (r.tier >= 2 ? 6.5 : 4.2) * (1 - t * 0.65));
      ctx.strokeStyle = '#231b18';
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius + 1.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = Math.max(1.2, (r.tier >= 2 ? 4.2 : 2.6) * (1 - t * 0.55));
      ctx.strokeStyle = r.color;
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Double inner ring on Ultimate (tier 2)
      if (r.tier >= 2 && t < 0.75) {
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(r.x, r.y, Math.max(2, radius * 0.62), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Velocity-stretched directional sparks
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = sparks[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        continue;
      }
      alive++;
      const drag = Math.pow(0.06, dtSec);
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      s.vx *= drag;
      s.vy = s.vy * drag + 220 * dtSec;
      const t = s.age / s.life;
      const tailLen = Math.min(24, Math.hypot(s.vx, s.vy) * 0.045 + s.size * 1.4);
      const ang = Math.atan2(s.vy, s.vx);
      const tx = s.x - Math.cos(ang) * tailLen;
      const ty = s.y - Math.sin(ang) * tailLen;

      ctx.globalAlpha = Math.max(0, 1 - t * t);
      ctx.lineCap = 'round';
      ctx.strokeStyle = s.ink;
      ctx.lineWidth = s.size + 2;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();

      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }

    // 3. Arcing Floating Damage Popups
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (let i = 0; i < MAX_POPUPS; i++) {
      const p = popups[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      alive++;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vy += 310 * dtSec; // Crisp gravity arc
      p.vx *= Math.pow(0.35, dtSec);

      const t = p.age / p.life;
      // Elastic pop-in scale: 1.65x -> 1.0x over first 110ms
      const popT = Math.min(1, p.age / 110);
      const popScale = 1 + (1 - popT) * (1 - popT) * (p.tier >= 1 ? 0.72 : 0.48);
      const alpha = t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1;
      const fontSize = p.blocked ? 15 : p.tier >= 2 ? 25 : p.tier === 1 ? 21 : 16;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.scale(popScale, popScale);
      ctx.font = `900 ${fontSize}px "Noto Sans TC", "Segoe UI", system-ui, sans-serif`;
      const label = p.prefix ? p.prefix + p.text : p.text;
      ctx.lineWidth = p.tier >= 1 ? 5 : 4;
      ctx.strokeStyle = '#231b18';
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = p.blocked
        ? '#7dd3fc'
        : p.tier >= 2
          ? '#ff7eb6'
          : p.tier === 1
            ? '#ffd166'
            : p.weakened
              ? '#cbd5e1'
              : '#fffdf7';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }

    ctx.restore();

    // 4. Ultimate Impact Vignette Flash & Personal Combo Badge (in camera viewport space)
    const camX = camera?.camX ?? 0;
    const camY = camera?.camY ?? 0;
    const vw = camera?.visWorldW ?? 1280;
    const vh = camera?.visWorldH ?? 720;

    if (vignetteAlpha > 0.005) {
      alive++;
      ctx.save();
      ctx.globalAlpha = vignetteAlpha;
      const grad = ctx.createRadialGradient(
        camX + vw * 0.5,
        camY + vh * 0.5,
        Math.min(vw, vh) * 0.28,
        camX + vw * 0.5,
        camY + vh * 0.5,
        Math.max(vw, vh) * 0.65,
      );
      grad.addColorStop(0, 'rgba(35,27,24,0)');
      grad.addColorStop(1, 'rgba(35,27,24,0.85)');
      ctx.fillStyle = grad;
      ctx.fillRect(camX, camY, vw, vh);
      ctx.restore();
      if (!frozen) vignetteAlpha = Math.max(0, vignetteAlpha - dtSec * 1.45);
    }

    if (comboCount >= 2 && now <= comboUntil) {
      alive++;
      const remain = Math.max(0, (comboUntil - now) / COMBO_WINDOW_MS);
      const popAge = now - comboPopAt;
      const popS = popAge < 130 ? 1 + (1 - popAge / 130) * 0.32 : 1;
      const cx = camX + vw - 118;
      const cy = camY + 128;
      const badgeColor =
        comboCount >= 25
          ? '#ff5f87'
          : comboCount >= 12
            ? '#fb923c'
            : comboCount >= 5
              ? '#ffd166'
              : '#fffdf7';

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(popS, popS);
      ctx.globalAlpha = Math.min(1, remain * 3.5);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.font = '900 32px "Noto Sans TC", "Segoe UI", system-ui, sans-serif';
      const mainTxt = `${comboCount} HIT`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#231b18';
      ctx.strokeText(mainTxt, 0, 0);
      ctx.fillStyle = badgeColor;
      ctx.fillText(mainTxt, 0, 0);

      ctx.font = '800 12px "Noto Sans TC", system-ui, sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeText('COMBO', 0, 22);
      ctx.fillStyle = '#fff3c4';
      ctx.fillText('COMBO', 0, 22);

      // Combo decay bar
      const barW = 86;
      ctx.fillStyle = 'rgba(35,27,24,0.75)';
      ctx.fillRect(-barW, 32, barW, 5);
      ctx.fillStyle = badgeColor;
      ctx.fillRect(-barW, 32, barW * remain, 5);
      ctx.restore();
    } else if (comboCount > 0 && now > comboUntil) {
      comboCount = 0;
    }

    activeCount = alive;
    return alive > 0;
  }

  function clear() {
    for (const s of sparks) s.active = false;
    for (const r of rings) r.active = false;
    for (const p of popups) p.active = false;
    hitstopUntil = 0;
    hitstopJitter = 0;
    vignetteAlpha = 0;
    comboCount = 0;
    comboUntil = 0;
    activeCount = 0;
    lastTick = 0;
  }

  return { spawn, draw, hasActive, isFrozen, clear, getCombo: () => comboCount };
}
