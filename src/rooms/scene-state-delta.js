'use strict';

const noFields = new Set();

// Both inputs are decoded JSON. Compare primitives directly and avoid
// serializing the unchanged portions of every visitor on every push.
function same(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && same(left[key], right[key]))
  );
}

// Only compare already-authorized views. Keep baselines private to one SSE connection.
function changes(before, after, skip = noFields) {
  const set = {};
  const unset = [];
  for (const [key, value] of Object.entries(after)) {
    if (!skip.has(key) && !same(before[key], value)) set[key] = value;
  }
  for (const key of Object.keys(before)) {
    if (!skip.has(key) && !Object.hasOwn(after, key)) unset.push(key);
  }
  return { set, unset };
}

const listKeys = ['visitors', 'attacks'];
const ignored = new Set([...listKeys, 'stateTag', 'serverNow']);

function sceneStateDelta(before, after) {
  const delta = {
    baseTag: before.stateTag,
    stateTag: after.stateTag,
    serverNow: after.serverNow,
    ...changes(before, after, ignored),
    lists: {},
  };
  for (const key of listKeys) {
    const previous = new Map(before[key].map((row) => [row.id, row]));
    const order = after[key].map((row) => row.id);
    const rows = [];
    for (const row of after[key]) {
      const patch = changes(previous.get(row.id) || {}, row);
      if (Object.keys(patch.set).length || patch.unset.length) rows.push({ id: row.id, ...patch });
    }
    const orderChanged =
      order.length !== previous.size || order.some((id, i) => id !== before[key][i]?.id);
    if (rows.length || orderChanged) {
      delta.lists[key] = { rows, ...(orderChanged ? { order } : {}) };
    }
  }
  return delta;
}

module.exports = { sceneStateDelta };
