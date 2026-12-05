const catalog = require('../../public/shared/boss-passives.json');
const ailments = require('./boss-ailments');
const linkedSkills = {
  'orbital-mech': { moves: ['q', 'e'], duration: 2000, cooldown: 7000 },
  'sealed-titan': { moves: ['q', 'w', 'e'], duration: 2500, cooldown: 8000 },
};
const distance = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) / 1.6);
function state(actor, time) {
  if (!actor.bossId || !actor.health) return null;
  let s = actor.bossPassive;
  if (!s || s.life !== actor.lifeId || s.boss !== actor.bossId) {
    s = actor.bossPassive = {
      life: actor.lifeId,
      boss: actor.bossId,
      at: time,
      since: time,
      x: actor.x,
      y: actor.y,
      teleport: actor.teleportId || 0,
      lastMove: time,
      lastHit: time,
      distance: 0,
      damage: 0,
      until: 0,
      readyAt: time,
      hits: [],
      zones: [],
      casts: new WeakSet(),
      outgoingCasts: new WeakSet(),
    };
  }
  return s;
}
function activate(s, time, duration, cooldown) {
  s.until = time + duration;
  s.readyAt = time + cooldown;
}
function advance(actor, time) {
  const s = state(actor, time);
  if (!s || time <= s.at) return;
  const moved = distance(actor, s);
  const teleported = (actor.teleportId || 0) !== s.teleport;
  const walking = moved > 0.02 && !teleported;
  const stationary = time - s.lastMove;
  if (walking) {
    if (s.boss === 'arkveld' && stationary >= 3000 && time >= s.readyAt)
      activate(s, time, 1500, 7000);
    s.lastMove = time;
    s.distance = Math.min(40, s.distance + moved);
    if (s.boss === 'gyo' && time >= s.readyAt) {
      s.zones.push({ x: actor.x, y: actor.y, until: time + 1800 });
      s.zones = s.zones.slice(-2);
      s.readyAt = time + 900;
    }
  } else if (teleported) {
    s.lastMove = time;
    if (s.boss === 'gatanozoa') s.until = time + 700;
  }
  if (s.boss === 'hyper-zetton' && s.distance >= 20 && time >= s.readyAt) {
    activate(s, time, 2000, 8000);
    s.distance = 0;
  }
  if (s.boss === 'greeza' && time - s.since >= 10000 && time >= s.readyAt)
    activate(s, time, 3000, 10000);
  if (s.boss === 'colossal') s.hot = time - s.lastMove >= 4000;
  if (s.boss === 'ghidorah-turtle' && time >= (s.chargeUntil || 0)) s.charges = 0;
  s.zones = s.zones.filter((z) => z.until > time);
  s.x = actor.x;
  s.y = actor.y;
  s.teleport = actor.teleportId || 0;
  s.at = time;
}
function outgoing(actor, time, effect) {
  const s = state(actor, time);
  return s?.boss === 'colossal' && s.hot && effect === 'boss_contact' ? 1.15 : 1;
}
function speed(actor, time) {
  const s = state(actor, time);
  if (!s) return 1;
  if (s.boss === 'colossal' && s.hot) return 0.85;
  if (time >= s.until) return 1;
  if (s.boss === 'orbital-mech') return 1.15;
  return s.boss === 'mutalith'
    ? 1.18
    : s.boss === 'arkveld'
      ? 1.2
      : s.boss === 'dark-zagi'
        ? 1.15
        : 1;
}
function incoming(actor, time) {
  const s = state(actor, time);
  if (!s || time >= s.until) return 1;
  if (s.boss === 'greeza') return 0.75;
  if (s.boss === 'sealed-titan') return 0.88;
  if (s.boss === 'hyper-zetton') return 0.85;
  if (['steel-behemoth', 'prismatic-void', 'gleam-eyes'].includes(s.boss)) return 1.15;
  return 1;
}
function hit(from, to, time, damage) {
  if (!(damage > 0)) return;
  const source = from.energyActor || from;
  const dealt = state(source, time);
  if (dealt) {
    dealt.lastHit = time;
    if (dealt.boss === 'dark-zagi') dealt.until = 0;
    const link = linkedSkills[dealt.boss];
    const ability = from.bossAbilityId;
    const slot = ability?.match(/^boss_(?:orbital_mech|sealed_titan)_([qwe])$/)?.[1];
    const cast = from.bossBarBudget;
    if (
      link?.moves.includes(slot) &&
      cast &&
      time >= dealt.readyAt &&
      !dealt.outgoingCasts.has(cast) &&
      (dealt.boss !== 'sealed-titan' || source.bossPhase > 1)
    ) {
      dealt.outgoingCasts.add(cast);
      if (dealt.linkSlot && dealt.linkSlot !== slot && time - dealt.linkAt <= 5000) {
        activate(dealt, time, link.duration, link.cooldown);
        dealt.linkSlot = null;
      } else {
        dealt.linkSlot = slot;
        dealt.linkAt = time;
      }
    }
    if (dealt.boss === 'ghidorah-turtle' && from.bossBarBudget) {
      const token = from.bossBarBudget;
      const slot = from.bossAbilityId?.replace('boss_ghidorah_turtle_', '');
      if (time >= (dealt.chargeUntil || 0)) dealt.charges = 0;
      if (slot === 'r') {
        if (dealt.charges === 3 && time >= dealt.readyAt) {
          dealt.charges = 0;
          dealt.resonantCast = token;
          dealt.resonanceUntil = time + 4200;
          activate(dealt, time, 2000, 8000);
        }
        if (dealt.resonantCast === token && time < dealt.resonanceUntil)
          ailments.mark(to, 'recovery', 40, time, 2000);
      } else if (
        ['q', 'w', 'e'].includes(slot) &&
        time >= dealt.readyAt &&
        !dealt.outgoingCasts.has(token)
      ) {
        dealt.outgoingCasts.add(token);
        dealt.charges = Math.min(3, (dealt.charges || 0) + 1);
        dealt.chargeUntil = time + 12000;
      }
    }
  }
  const s = state(to, time);
  if (!s) return;
  if (s.boss === 'greeza') s.until = 0;
  const token = from.bossBarBudget;
  const fresh = !token || !s.casts.has(token);
  if (token && fresh) s.casts.add(token);
  if (s.boss === 'mutalith' && time >= s.readyAt) {
    s.damage += damage;
    if (s.damage >= to.maxHealth * 0.12) {
      activate(s, time, 2000, 8000);
      s.damage = 0;
    }
  }
  if (s.boss === 'steel-behemoth' && fresh && time >= s.readyAt) {
    s.hits = s.hits.filter((at) => at > time - 3000);
    s.hits.push(time);
    if (s.hits.length >= 3) {
      activate(s, time, 3000, 10000);
      s.hits = [];
    }
  }
  if (s.boss === 'prismatic-void' && fresh && time >= s.readyAt) {
    const origin = { x: from.originX ?? from.x, y: from.originY ?? from.y };
    const band = distance(origin, to) <= 12 ? 'near' : 'far';
    if (s.band && s.band !== band && time - s.bandAt <= 3000) activate(s, time, 2000, 8000);
    s.band = band;
    s.bandAt = time;
  }
}
function missed(actor, time) {
  const s = state(actor, time);
  if (s?.boss === 'gleam-eyes' && time >= s.readyAt) activate(s, time, 2000, 6000);
}
// Called by the existing scene sweep, at most 5 Bosses x 80 actors. No timers.
function advanceGroup(actors, time, canAffect) {
  const bodies = [...actors];
  for (const boss of bodies) {
    advance(boss, time);
    const s = state(boss, time);
    if (!s) continue;
    const others = bodies.filter((a) => a.health > 0 && a.id !== boss.id && canAffect(boss, a));
    if (s.boss === 'cthulhu')
      for (const other of others)
        if (distance(boss, other) <= 8) ailments.mark(other, 'healing', 15, time, 1500);
    if (s.boss === 'gyo')
      for (const other of others)
        if (s.zones.some((z) => distance(z, other) <= 3))
          ailments.mark(other, 'recovery', 10, time, 1000);
    if (s.boss === 'dark-zagi' && others.length && time - s.lastHit >= 6000 && time >= s.readyAt)
      activate(s, time, 2000, 8000);
  }
}
function view(actor, time) {
  const s = state(actor, time),
    spec = catalog.find((p) => p.boss === actor.bossId);
  if (!s || !spec) return {};
  const active = time < s.until || !!s.hot || s.boss === 'cthulhu' || !!s.zones.length;
  return {
    bossPassive: {
      name: spec.name,
      description: spec.description,
      active,
      ...(s.boss === 'ghidorah-turtle'
        ? { charges: time < s.chargeUntil ? s.charges || 0 : 0 }
        : {}),
      ...(s.zones.length ? { zones: s.zones.map((z) => ({ ...z })) } : {}),
    },
  };
}
module.exports = { catalog, advance, advanceGroup, incoming, outgoing, speed, hit, missed, view };
