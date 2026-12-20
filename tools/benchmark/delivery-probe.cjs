// Serialized by Playwright; observers share the same client clock across HTTP and SSE.
function installLobbyDeliveryProbe() {
  function observe(attacks, visitors, at) {
    const state = window.__benchmark;
    for (const id of attacks) state.incoming[id] ??= at;
    if (state.phase && visitors) {
      state.otherVisitorsPeak = Math.max(
        state.otherVisitorsPeak,
        visitors.filter((id) => !state.ids.includes(id)).length,
      );
    }
  }
  function ids(rows) {
    return Array.isArray(rows) ? rows.map((row) => row.id) : [];
  }
  function listIds(previous, patch) {
    if (!patch) return previous;
    const known = new Set(previous);
    for (const row of patch.rows) {
      if (
        typeof row.id !== 'string' ||
        !row.set ||
        !Array.isArray(row.unset) ||
        (!known.has(row.id) && row.set.id !== row.id) ||
        (Object.hasOwn(row.set, 'id') && row.set.id !== row.id) ||
        row.unset.includes('id')
      ) {
        throw Error('Invalid scene row');
      }
      known.add(row.id);
    }
    const order = patch.order ?? previous;
    if (!Array.isArray(order) || order.some((id) => !known.has(id)))
      throw Error('Invalid scene list');
    return order;
  }
  const original = window.fetch;
  window.fetch = async (...args) => {
    const response = await original(...args);
    const url = String(args[0] instanceof Request ? args[0].url : args[0]);
    if (/\/api\/lobby(?:[/?]|$)/.test(url)) {
      response
        .clone()
        .json()
        .then((data) => {
          observe(
            ids(data.attacks),
            Array.isArray(data.visitors) ? ids(data.visitors) : null,
            Date.now(),
          );
        })
        .catch(() => {});
    }
    return response;
  };
  const NativeEventSource = window.EventSource;
  if (!NativeEventSource) return;
  window.EventSource = class extends NativeEventSource {
    constructor(url, options) {
      super(url, options);
      if (!/\/api\/lobby\/events(?:[?]|$)/.test(String(url))) return;
      let baseline = null;
      this.addEventListener('open', () => {
        baseline = null;
      });
      this.addEventListener('state', (event) => {
        try {
          const data = JSON.parse(event.data);
          if (!Array.isArray(data.attacks) || !Array.isArray(data.visitors))
            throw Error('Invalid scene state');
          const attacks = ids(data.attacks),
            visitors = ids(data.visitors);
          if ([...attacks, ...visitors].some((id) => typeof id !== 'string'))
            throw Error('Invalid scene ID');
          baseline = { tag: data.stateTag, attacks, visitors };
          observe(attacks, visitors, Date.now());
        } catch {
          baseline = null;
        }
      });
      this.addEventListener('state-delta', (event) => {
        try {
          const delta = JSON.parse(event.data);
          if (
            !baseline ||
            typeof baseline.tag !== 'string' ||
            delta.baseTag !== baseline.tag ||
            typeof delta.stateTag !== 'string'
          ) {
            baseline = null;
            return;
          }
          // The wire protocol includes a complete ID order whenever list membership changes.
          // Otherwise the previous order remains valid. No product state is mutated here.
          const attacks = listIds(baseline.attacks, delta.lists.attacks);
          const visitors = listIds(baseline.visitors, delta.lists.visitors);
          baseline = { tag: delta.stateTag, attacks, visitors };
          observe(attacks, visitors, Date.now());
        } catch {
          baseline = null;
        }
      });
    }
  };
}

module.exports = { installLobbyDeliveryProbe };
