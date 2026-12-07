export interface LobbyDelta {
  now?: number;
  vu?: Record<string, unknown>[];
  vp?: Record<string, Record<string, unknown>>;
  vk?: Record<string, string[]>;
  vr?: string[];
  vo?: string[];
  aa?: Record<string, unknown>[];
  ar?: string[];
  ap?: Record<string, unknown>;
  ad?: string[];
  f?: Record<string, unknown>;
  fd?: string[];
}

export function applyLobbyDelta(
  prev: Record<string, unknown>,
  delta: LobbyDelta,
): Record<string, unknown> {
  const next: Record<string, unknown> = {
    ...prev,
    serverNow: delta.now ?? prev.serverNow,
  };

  if (delta.f) {
    for (const [key, value] of Object.entries(delta.f)) next[key] = value;
  }
  if (delta.fd) {
    for (const key of delta.fd) delete next[key];
  }

  if (delta.ap || delta.ad) {
    const prevArena =
      prev.arena && typeof prev.arena === 'object' && !Array.isArray(prev.arena)
        ? (prev.arena as Record<string, unknown>)
        : {};
    const arena: Record<string, unknown> = { ...prevArena };
    if (delta.ap) {
      for (const [key, value] of Object.entries(delta.ap)) arena[key] = value;
    }
    if (delta.ad) {
      for (const key of delta.ad) delete arena[key];
    }
    next.arena = arena;
  }

  if (delta.vu || delta.vp || delta.vk || delta.vr || delta.vo) {
    const removed = new Set(delta.vr || []);
    const byId = new Map<string, Record<string, unknown>>();
    const order: string[] = [];
    const prevVisitors = Array.isArray(prev.visitors)
      ? (prev.visitors as Record<string, unknown>[])
      : [];
    for (const item of prevVisitors) {
      const id = String(item.id || '');
      if (!id || removed.has(id)) continue;
      let updated = item;
      const patch = delta.vp?.[id];
      const delKeys = delta.vk?.[id];
      if (patch || delKeys) {
        updated = { ...item, ...(patch || {}) };
        if (delKeys) for (const k of delKeys) delete updated[k];
      }
      byId.set(id, updated);
      order.push(id);
    }
    for (const added of delta.vu || []) {
      const id = String(added.id || '');
      if (!id) continue;
      if (!byId.has(id)) order.push(id);
      byId.set(id, added);
    }
    const finalOrder = delta.vo || order;
    next.visitors = finalOrder
      .map((id) => byId.get(id))
      .filter((item): item is Record<string, unknown> => Boolean(item));
  }

  if (delta.aa || delta.ar) {
    const removed = new Set(delta.ar || []);
    const replaced = new Map<string, Record<string, unknown>>();
    for (const item of delta.aa || []) {
      const id = String(item.id || '');
      if (id) replaced.set(id, item);
    }
    const out: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    const prevAttacks = Array.isArray(prev.attacks)
      ? (prev.attacks as Record<string, unknown>[])
      : [];
    for (const item of prevAttacks) {
      const id = String(item.id || '');
      if (removed.has(id)) continue;
      out.push(replaced.has(id) ? replaced.get(id)! : item);
      seen.add(id);
    }
    for (const item of delta.aa || []) {
      const id = String(item.id || '');
      if (!seen.has(id)) out.push(item);
    }
    next.attacks = out;
  }

  return next;
}
