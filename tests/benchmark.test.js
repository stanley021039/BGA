'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { runInNewContext } = require('node:vm');
const { installAttackPaintProbe } = require('../tools/benchmark/paint-probe.cjs');
const { installLobbyDeliveryProbe } = require('../tools/benchmark/delivery-probe.cjs');
const { distribution, compare, assertSourceStable } = require('../tools/benchmark/stats.cjs');
function report() {
  const phase = () => ({
    apiLatencyMs: { p95: 10 },
    downloadBytes: 10000,
    uploadBodyBytes: 1000,
    durationMs: 1000,
    frameIntervalMs: { p95: 16 },
    server: { cpuPercentOfOneCore: 5, peakRssBytes: 100 },
    resources: {
      client: { cpuPercentOfOneCore: 50, peakRssBytes: 200, peakGpuDedicatedBytes: null },
    },
  });
  return {
    schemaVersion: 1,
    harness: { client: 'a', server: 'a' },
    valid: true,
    scenario: { id: 'test', users: 10 },
    browser: 'same',
    client: { cpus: 4 },
    server: { cpus: 2 },
    gpuAdapter: [{ device: 1 }],
    phases: { idle: phase(), effects: phase() },
  };
}
test('nearest-rank percentiles retain tail latency and do not invent absent GPU values', () => {
  assert.deepEqual(distribution([null, undefined, NaN, Infinity]), {
    count: 0,
    p50: null,
    p95: null,
    p99: null,
    max: null,
  });
  const d = distribution(Array.from({ length: 100 }, (_, i) => 100 - i));
  assert.equal(d.p50, 50);
  assert.equal(d.p95, 95);
  assert.equal(d.p99, 99);
  assert.equal(d.max, 100);
});
test('comparisons normalize traffic by client count and actual time', () => {
  const before = report(),
    after = report();
  after.phases.effects.durationMs = 2000;
  after.phases.effects.downloadBytes = 20000;
  after.phases.effects.apiLatencyMs.p95 = 15;
  const rows = compare(before, after).filter((r) => r.phase === 'effects');
  assert.equal(rows.find((r) => r.metric === 'downloadBytesPerClientSecond').changePercent, 0);
  assert.equal(rows.find((r) => r.metric === 'apiP95Ms').changePercent, 50);
  assert.equal(rows.find((r) => r.metric === 'clientGpuDedicatedBytes').changePercent, null);
});
test('invalid or incompatible environments cannot become performance baselines', () => {
  for (const mutate of [
    (r) => {
      r.valid = false;
    },
    (r) => {
      r.schemaVersion = 2;
    },
    (r) => {
      r.harness.client = 'b';
    },
    (r) => {
      r.scenario.users = 9;
    },
    (r) => {
      r.browser = 'different';
    },
    (r) => {
      r.client.cpus = 8;
    },
    (r) => {
      r.server.cpus = 8;
    },
    (r) => {
      r.gpuAdapter = [];
    },
  ]) {
    const after = report();
    mutate(after);
    assert.throws(() => compare(report(), after));
  }
});
test('a rebuild during a run invalidates its source evidence', () => {
  const before = { revision: 'a', frontendManifestSha256: 'old', sourcePatchSha256: 'x' };
  assert.doesNotThrow(() => assertSourceStable(before, { ...before }));
  assert.throws(() => assertSourceStable(before, { ...before, frontendManifestSha256: 'new' }));
  assert.throws(() => assertSourceStable(before, { ...before, sourcePatchSha256: 'changed' }));
});

test('attack paint probe only records a real visible draw and restores native calls', () => {
  let drawn = 0;
  class CanvasContext {
    clearRect() {}
  }
  for (const name of [
    'fill',
    'stroke',
    'fillRect',
    'strokeRect',
    'drawImage',
    'fillText',
    'strokeText',
    'putImageData',
  ]) {
    CanvasContext.prototype[name] = function () {
      drawn++;
      return 7;
    };
  }
  const original = CanvasContext.prototype.fill;
  const window = {},
    document = { hidden: false };
  const sandbox = {
    window,
    document,
    CanvasRenderingContext2D: CanvasContext,
    getComputedStyle: () => ({ visibility: 'visible', opacity: '1' }),
  };
  runInNewContext('(' + installAttackPaintProbe.toString() + ')()', sandbox);
  const probe = window.__benchmarkAttackPaint;
  const context = new CanvasContext();
  const canvas = {
    isConnected: true,
    width: 100,
    height: 100,
    matches: () => false,
    closest: () => null,
    getBoundingClientRect: () => ({ width: 100, height: 100 }),
  };
  Object.assign(context, { canvas, globalAlpha: 1, globalCompositeOperation: 'source-over' });
  probe.start();
  context.clearRect();
  context.fill();
  assert.equal(probe.stop(), null);
  assert.equal(CanvasContext.prototype.fill, original);

  for (const selector of ['.lobby-attack-layer > canvas', '.lobby-attack[data-attack-id] canvas']) {
    probe.start();
    canvas.matches = (value) => value.includes(selector);
    document.hidden = true;
    context.fill();
    document.hidden = false;
    context.globalAlpha = 0;
    context.fill();
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'destination-out';
    context.fill();
    context.globalCompositeOperation = 'source-over';
    assert.notEqual(CanvasContext.prototype.fill, original);
    assert.equal(context.fill(), 7);
    assert.equal(CanvasContext.prototype.fill, original);
    assert.ok(Number.isFinite(probe.stop()));
  }
  assert.equal(drawn, 9);
});

test('delivery probe counts HTTP, full SSE and valid delta updates once per ID', async () => {
  class Source {
    listeners = {};
    addEventListener(type, callback) {
      this.listeners[type] = callback;
    }
    emit(type, frame) {
      this.listeners[type]?.({ data: JSON.stringify(frame) });
    }
  }
  let now = 100;
  const state = { ids: ['a'], incoming: {}, phase: 'effects', otherVisitorsPeak: 0 };
  const response = {
    clone: () => ({
      json: async () => ({ attacks: [{ id: 'http' }, { id: 'sse' }], visitors: [{ id: 'a' }] }),
    }),
  };
  const window = { __benchmark: state, EventSource: Source, fetch: async () => response };
  runInNewContext('(' + installLobbyDeliveryProbe.toString() + ')()', {
    window,
    Request,
    Date: { now: () => now },
  });
  const source = new window.EventSource('/api/lobby/events?delta=1');
  source.emit('state', { stateTag: 'a', attacks: [{ id: 'sse' }], visitors: [{ id: 'a' }] });
  now = 200;
  assert.equal(await window.fetch('/api/lobby/attack'), response);
  await Promise.resolve();
  assert.deepEqual(state.incoming, { sse: 100, http: 200 });
  now = 300;
  source.emit('state-delta', {
    baseTag: 'a',
    stateTag: 'b',
    lists: {
      attacks: { rows: [{ id: 'new', set: { id: 'new' }, unset: [] }], order: ['sse', 'new'] },
      visitors: { rows: [{ id: 'other', set: { id: 'other' }, unset: [] }], order: ['a', 'other'] },
    },
  });
  assert.equal(state.incoming.new, 300);
  assert.equal(state.otherVisitorsPeak, 1);
  source.emit('state-delta', {
    baseTag: 'bad',
    stateTag: 'c',
    lists: {
      attacks: { rows: [{ id: 'invalid', set: { id: 'invalid' }, unset: [] }], order: ['invalid'] },
    },
  });
  assert.equal(state.incoming.invalid, undefined);
  source.emit('state', {
    stateTag: 'c',
    attacks: [{ id: 'reconnected' }],
    visitors: [{ id: 'a' }],
  });
  source.emit('state-delta', {
    baseTag: 'c',
    stateTag: 'd',
    lists: { attacks: { rows: [], order: ['unknown'] } },
  });
  assert.equal(state.incoming.unknown, undefined);
  assert.equal(state.incoming.reconnected, 300);
  const unrelated = new window.EventSource('/api/gacha/events');
  unrelated.emit('state', { attacks: [{ id: 'unrelated' }] });
  assert.equal(state.incoming.unrelated, undefined);
});
