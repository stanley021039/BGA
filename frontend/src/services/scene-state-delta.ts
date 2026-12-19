type WireRecord = Record<string, unknown>;

function record(value: unknown): WireRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw Error('Invalid scene update');
  }
  return value as WireRecord;
}

function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw Error('Invalid scene list');
  return value;
}

function applyFields(previous: WireRecord, patch: WireRecord): WireRecord {
  const next = { ...previous, ...record(patch.set) };
  for (const key of array(patch.unset)) {
    if (typeof key !== 'string') throw Error('Invalid scene field');
    delete next[key];
  }
  return next;
}

// The baseline belongs exclusively to the stream. A newer HTTP response must
// never become the baseline of a patch that refers to an earlier SSE frame.
export function applySceneDelta(previous: unknown, value: unknown): WireRecord {
  const base = record(previous);
  const patch = record(value);
  if (
    typeof base.stateTag !== 'string' ||
    patch.baseTag !== base.stateTag ||
    typeof patch.stateTag !== 'string' ||
    typeof patch.serverNow !== 'number'
  ) {
    throw Error('Scene stream baseline changed');
  }
  const next = applyFields(base, patch);
  const lists = record(patch.lists);
  for (const key of ['visitors', 'attacks']) {
    if (!Object.hasOwn(lists, key)) continue;
    const list = record(lists[key]);
    const oldRows = array(base[key]).map(record);
    const rows = new Map(oldRows.map((row) => [row.id, row]));
    for (const value of array(list.rows)) {
      const item = record(value);
      if (typeof item.id !== 'string') throw Error('Invalid scene row');
      const row = applyFields(rows.get(item.id) || {}, item);
      if (row.id !== item.id) throw Error('Invalid scene row id');
      rows.set(item.id, row);
    }
    const order = list.order === undefined ? oldRows.map((row) => row.id) : array(list.order);
    next[key] = order.map((id) => {
      const row = rows.get(id);
      if (!row) throw Error('Scene row missing');
      return row;
    });
  }
  return { ...next, stateTag: patch.stateTag, serverNow: patch.serverNow };
}
