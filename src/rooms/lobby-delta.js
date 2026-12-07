'use strict';

// Lossless, structure-aware delta encoder/decoder for LobbySnapshot views.
// Separates static per-visitor and per-arena fields (avatars, display names,
// covers, bushes, portals, maps) from high-frequency motion/combat fields so
// movement and battle frames transmit only what actually changed.

function sameValue(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameValue(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const keysA = Object.keys(a),
    keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (!Object.hasOwn(b, k) || !sameValue(a[k], b[k])) return false;
  }
  return true;
}

function diffObject(prev, next) {
  const set = {},
    del = [];
  let changed = false;
  for (const key of Object.keys(next)) {
    if (!Object.hasOwn(prev, key) || !sameValue(prev[key], next[key])) {
      set[key] = next[key];
      changed = true;
    }
  }
  for (const key of Object.keys(prev)) {
    if (!Object.hasOwn(next, key)) {
      del.push(key);
      changed = true;
    }
  }
  return changed ? { set, del } : null;
}

function diffVisitors(prevList, nextList) {
  const prevMap = new Map();
  for (const item of prevList) if (item && typeof item.id === 'string') prevMap.set(item.id, item);

  const vu = [], // new visitors (full object)
    vp = {}, // patched visitors: id -> partial field updates
    vk = {}, // deleted keys per visitor: id -> string[]
    vr = []; // removed visitor ids
  const nextIds = new Set();
  let changed = false;

  for (const next of nextList) {
    if (!next || typeof next.id !== 'string') return { replace: nextList };
    nextIds.add(next.id);
    const prev = prevMap.get(next.id);
    if (!prev) {
      vu.push(next);
      changed = true;
      continue;
    }
    const diff = diffObject(prev, next);
    if (diff) {
      if (Object.keys(diff.set).length) vp[next.id] = diff.set;
      if (diff.del.length) vk[next.id] = diff.del;
      changed = true;
    }
  }

  for (const id of prevMap.keys()) {
    if (!nextIds.has(id)) {
      vr.push(id);
      changed = true;
    }
  }

  // Track order only if surviving + appended order differs from nextList.
  const expectedOrder = prevList.map((v) => v.id).filter((id) => nextIds.has(id));
  for (const added of vu) expectedOrder.push(added.id);
  let orderChanged = expectedOrder.length !== nextList.length;
  if (!orderChanged) {
    for (let i = 0; i < expectedOrder.length; i++) {
      if (expectedOrder[i] !== nextList[i].id) {
        orderChanged = true;
        break;
      }
    }
  }
  if (orderChanged) changed = true;

  if (!changed) return null;
  const out = {};
  if (vu.length) out.vu = vu;
  if (Object.keys(vp).length) out.vp = vp;
  if (Object.keys(vk).length) out.vk = vk;
  if (vr.length) out.vr = vr;
  if (orderChanged) out.vo = nextList.map((v) => v.id);
  return out;
}

function diffKeyedList(prevList, nextList) {
  if (!Array.isArray(prevList) || !Array.isArray(nextList)) return { replace: nextList };
  const prevMap = new Map();
  for (const item of prevList) {
    if (!item || typeof item.id !== 'string') return { replace: nextList };
    prevMap.set(item.id, item);
  }
  const add = [],
    rem = [];
  const nextIds = new Set();
  let changed = false;

  for (const next of nextList) {
    if (!next || typeof next.id !== 'string') return { replace: nextList };
    nextIds.add(next.id);
    const prev = prevMap.get(next.id);
    if (!prev || !sameValue(prev, next)) {
      add.push(next);
      changed = true;
    }
  }
  for (const id of prevMap.keys()) {
    if (!nextIds.has(id)) {
      rem.push(id);
      changed = true;
    }
  }
  if (!changed && prevList.length === nextList.length) {
    for (let i = 0; i < prevList.length; i++) {
      if (prevList[i].id !== nextList[i].id) return { replace: nextList };
    }
    return null;
  }
  if (!changed) return null;
  const out = {};
  if (add.length) out.add = add;
  if (rem.length) out.rem = rem;
  return out;
}

function diffLobbyView(prev, next) {
  if (!prev || !next) return null;
  const delta = {};
  let changed = false;

  // 1. Visitors
  if (Array.isArray(prev.visitors) && Array.isArray(next.visitors)) {
    const vd = diffVisitors(prev.visitors, next.visitors);
    if (vd) {
      if (vd.replace) {
        delta.f = delta.f || {};
        delta.f.visitors = vd.replace;
      } else {
        Object.assign(delta, vd);
      }
      changed = true;
    }
  } else if (!sameValue(prev.visitors, next.visitors)) {
    delta.f = delta.f || {};
    delta.f.visitors = next.visitors;
    changed = true;
  }

  // 2. Attacks
  if (Array.isArray(prev.attacks) && Array.isArray(next.attacks)) {
    const ad = diffKeyedList(prev.attacks, next.attacks);
    if (ad) {
      if (ad.replace) {
        delta.f = delta.f || {};
        delta.f.attacks = ad.replace;
      } else {
        if (ad.add) delta.aa = ad.add;
        if (ad.rem) delta.ar = ad.rem;
      }
      changed = true;
    }
  } else if (!sameValue(prev.attacks, next.attacks)) {
    delta.f = delta.f || {};
    delta.f.attacks = next.attacks;
    changed = true;
  }

  // 3. Arena nested diff (keeps static covers/bushes/portals/maps at 0 bytes)
  if (
    prev.arena &&
    next.arena &&
    typeof prev.arena === 'object' &&
    typeof next.arena === 'object' &&
    !Array.isArray(prev.arena) &&
    !Array.isArray(next.arena)
  ) {
    const arenaDiff = diffObject(prev.arena, next.arena);
    if (arenaDiff) {
      if (Object.keys(arenaDiff.set).length) delta.ap = arenaDiff.set;
      if (arenaDiff.del.length) delta.ad = arenaDiff.del;
      changed = true;
    }
  } else if (!sameValue(prev.arena, next.arena)) {
    if (Object.hasOwn(next, 'arena')) {
      delta.f = delta.f || {};
      delta.f.arena = next.arena;
    } else {
      delta.fd = delta.fd || [];
      delta.fd.push('arena');
    }
    changed = true;
  }

  // 4. All remaining top-level keys (excluding serverNow which is always carried as `now`)
  const skip = new Set(['serverNow', 'visitors', 'attacks', 'arena']);
  for (const key of Object.keys(next)) {
    if (skip.has(key)) continue;
    if (!Object.hasOwn(prev, key) || !sameValue(prev[key], next[key])) {
      delta.f = delta.f || {};
      delta.f[key] = next[key];
      changed = true;
    }
  }
  for (const key of Object.keys(prev)) {
    if (skip.has(key)) continue;
    if (!Object.hasOwn(next, key)) {
      delta.fd = delta.fd || [];
      delta.fd.push(key);
      changed = true;
    }
  }

  if (!changed) return null;
  delta.now = next.serverNow;
  return delta;
}

function applyLobbyDelta(prev, delta) {
  const next = { ...prev, serverNow: delta.now ?? prev.serverNow };

  // 1. Top-level fields
  if (delta.f) {
    for (const [key, value] of Object.entries(delta.f)) next[key] = value;
  }
  if (delta.fd) {
    for (const key of delta.fd) delete next[key];
  }

  // 2. Arena patch
  if (delta.ap || delta.ad) {
    const arena = { ...(prev.arena || {}) };
    if (delta.ap) {
      for (const [key, value] of Object.entries(delta.ap)) arena[key] = value;
    }
    if (delta.ad) {
      for (const key of delta.ad) delete arena[key];
    }
    next.arena = arena;
  }

  // 3. Visitors patch
  if (delta.vu || delta.vp || delta.vk || delta.vr || delta.vo) {
    const removed = new Set(delta.vr || []);
    const byId = new Map();
    const order = [];
    for (const item of prev.visitors || []) {
      if (removed.has(item.id)) continue;
      let updated = item;
      const patch = delta.vp?.[item.id];
      const delKeys = delta.vk?.[item.id];
      if (patch || delKeys) {
        updated = { ...item, ...(patch || {}) };
        if (delKeys) for (const k of delKeys) delete updated[k];
      }
      byId.set(item.id, updated);
      order.push(item.id);
    }
    for (const added of delta.vu || []) {
      if (!byId.has(added.id)) order.push(added.id);
      byId.set(added.id, added);
    }
    const finalOrder = delta.vo || order;
    next.visitors = finalOrder.map((id) => byId.get(id)).filter(Boolean);
  }

  // 4. Attacks patch
  if (delta.aa || delta.ar) {
    const removed = new Set(delta.ar || []);
    const replaced = new Map();
    for (const item of delta.aa || []) replaced.set(item.id, item);
    const out = [];
    const seen = new Set();
    for (const item of prev.attacks || []) {
      if (removed.has(item.id)) continue;
      out.push(replaced.has(item.id) ? replaced.get(item.id) : item);
      seen.add(item.id);
    }
    for (const item of delta.aa || []) {
      if (!seen.has(item.id)) out.push(item);
    }
    next.attacks = out;
  }

  return next;
}

function isLobbyActive(view) {
  if (!view) return false;
  if (Array.isArray(view.attacks) && view.attacks.length > 0) return true;
  if (view.arena?.match?.phase === 'running') return true;
  if (Array.isArray(view.visitors)) {
    for (const v of view.visitors) {
      if ((v.remainingMs || 0) > 0 || v.bossId || v.bossIntent) return true;
    }
  }
  return false;
}

module.exports = {
  sameValue,
  diffLobbyView,
  applyLobbyDelta,
  isLobbyActive,
};
