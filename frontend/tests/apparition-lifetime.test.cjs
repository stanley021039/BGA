const { withEngineImports } = require('../../tests/helpers/browser-modules.cjs');
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path'),
  ts = require('typescript');
const lifetime = fs
  .readFileSync(path.join(__dirname, '../src/services/motion-lifetime.js'), 'utf8')
  .toString();
const code = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/pages/lobby/apparition.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const timing = require('./helpers/entrance-timing.cjs');
for (const renderer of ['imported', 'arrival'])
  test(`${renderer} entrances share mid-flight cancellation, finite concurrency and quota cleanup`, () => {
    let allowed = true,
      started = 0,
      stopped = 0,
      sequence = 0;
    const subscriptions = new Set(),
      bodyAnimations = [],
      mountAnimations = [],
      timers = new Map();
    const root = {
      document: { hidden: false },
      MotionPolicy: {
        allowsMotion: () => allowed,
        subscribe(fn) {
          subscriptions.add(fn);
          fn();
          return () => subscriptions.delete(fn);
        },
      },
    };
    const sandbox = {
      window: root,
      exports: {},
      document: { createElement: () => ({ setAttribute() {}, remove() {} }) },
      requestAnimationFrame: () => 1,
      cancelAnimationFrame() {},
      setTimeout(fn) {
        const id = ++sequence;
        timers.set(id, fn);
        return id;
      },
      clearTimeout: (id) => timers.delete(id),
    };
    vm.createContext(withEngineImports(sandbox));
    vm.runInContext(
      require('../../tests/helpers/browser-modules.cjs').fixtureSource(lifetime),
      sandbox,
    );
    sandbox.require = (name) =>
      name.includes('entrance-timing')
        ? timing
        : name.includes('arrival-effects')
          ? {
              isArrival: (id) => id.startsWith('arrival-'),
              playArrival() {
                started++;
                return () => stopped++;
              },
            }
          : name.includes('motion-lifetime')
            ? {
                motionAllowed: sandbox.motionAllowed,
                watchMotionCancellation: sandbox.watchMotionCancellation,
                acquireEffectContext: sandbox.acquireEffectContext,
              }
            : name.includes('stitch-entrances')
              ? {
                  stitchEntrances: [{ id: 'stitch-imported', duration: 2000 }],
                  playStitchEntrance() {
                    started++;
                    return () => stopped++;
                  },
                }
              : name.includes('entrance-body')
                ? {
                    entranceOutfits: sandbox.entranceOutfits,
                    alignedEntranceOrigin: sandbox.alignedEntranceOrigin,
                    playEntranceBody: sandbox.playEntranceBody,
                    playEntranceBackdrop: sandbox.playEntranceBackdrop,
                  }
                : name.endsWith('/entrance-effects')
                  ? {
                      arrivalEffects: [{ id: 'arrival-test', duration: 2500 }],
                      entranceVariant: (id) =>
                        id === 'stitch-imported-alt'
                          ? { variantOf: 'stitch-imported', paletteHue: 170 }
                          : undefined,
                    }
                  : {};
    vm.runInContext(
      fs
        .readFileSync(path.join(__dirname, '../src/services/entrance-body.js'), 'utf8')
        .replaceAll('export function ', 'function '),
      sandbox,
    );
    vm.runInContext(code, sandbox);
    const anchors = [];
    const play = (
      id = renderer === 'arrival' ? 'arrival-test' : 'stitch-imported',
      mounted = false,
    ) => {
      const classes = new Set();
      const makeImage = (height, animations) => ({
        animate() {
          const a = {
            cancelled: 0,
            cancel() {
              this.cancelled++;
            },
          };
          animations.push(a);
          return a;
        },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 72, height, bottom: height }),
      });
      const portrait = makeImage(78, bodyAnimations);
      const mount = mounted ? makeImage(176, mountAnimations) : null;
      const anchor = {
        dataset: {},
        querySelector: (selector) => (selector.includes('.mount-image') ? mount : portrait),
        classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 72, height: 78, bottom: 78 }),
      };
      anchors.push({ anchor, classes });
      return sandbox.exports.apparate(
        anchor,
        { append() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) },
        id,
      );
    };
    for (let i = 0; i < 7; i++)
      play(
        renderer === 'arrival' ? 'arrival-test' : i % 2 ? 'stitch-imported-alt' : 'stitch-imported',
        i % 2 === 0,
      );
    assert.equal(started, 6);
    assert.equal(timers.size, 6);
    allowed = false;
    for (const fn of [...subscriptions]) fn();
    assert.equal(stopped, 6);
    assert.equal(subscriptions.size, 0);
    assert.equal(timers.size, 0);
    assert.ok(anchors.every((a) => !a.classes.has('is-apparating')));
    assert.equal(bodyAnimations.length, renderer === 'arrival' ? 0 : 12);
    assert.ok(bodyAnimations.every((a) => a.cancelled === 1));
    assert.equal(mountAnimations.length, 3);
    assert.ok(mountAnimations.every((a) => a.cancelled === 1));
    play();
    assert.equal(started, 6);
    allowed = true;
    const stop = play();
    assert.equal(started, 7);
    stop();
    stop();
    assert.equal(stopped, 7);
    assert.equal(timers.size, 0);
    assert.equal(subscriptions.size, 0);
  });

test('starter entrance sets and cleans up aligned --entrance-origin on equipped outfits', () => {
  const timers = new Map();
  let sequence = 0;
  const sandbox = {
    window: {
      document: { hidden: false },
      MotionPolicy: {
        allowsMotion: () => true,
        subscribe(fn) {
          fn();
          return () => {};
        },
      },
    },
    exports: {},
    document: {
      createElement: () => ({
        setAttribute() {},
        remove() {},
        append() {},
        style: { setProperty() {} },
        classList: { add() {} },
      }),
    },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    setTimeout(fn) {
      const id = ++sequence;
      timers.set(id, fn);
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
  };
  vm.createContext(withEngineImports(sandbox));
  vm.runInContext(
    require('../../tests/helpers/browser-modules.cjs').fixtureSource(lifetime),
    sandbox,
  );
  sandbox.require = (name) =>
    name.includes('entrance-timing')
      ? timing
      : name.includes('arrival-effects')
        ? { isArrival: () => false, playArrival: () => () => {} }
        : name.includes('motion-lifetime')
          ? {
              motionAllowed: sandbox.motionAllowed,
              watchMotionCancellation: sandbox.watchMotionCancellation,
              acquireEffectContext: sandbox.acquireEffectContext,
            }
          : name.includes('stitch-entrances')
            ? { stitchEntrances: [], playStitchEntrance: () => () => {} }
            : name.includes('entrance-body')
              ? {
                  entranceOutfits: sandbox.entranceOutfits,
                  alignedEntranceOrigin: sandbox.alignedEntranceOrigin,
                  playEntranceBody: sandbox.playEntranceBody,
                  playEntranceBackdrop: sandbox.playEntranceBackdrop,
                }
              : name.endsWith('/entrance-effects')
                ? { arrivalEffects: [], entranceVariant: () => undefined }
                : {};
  vm.runInContext(
    fs
      .readFileSync(path.join(__dirname, '../src/services/entrance-body.js'), 'utf8')
      .replaceAll('export function ', 'function '),
    sandbox,
  );
  vm.runInContext(code, sandbox);
  const props = new Map();
  const outfit = {
    style: {
      getPropertyValue: (k) => props.get(k) || '',
      setProperty: (k, v) => props.set(k, v),
      removeProperty: (k) => props.delete(k),
    },
    getBoundingClientRect: () => ({
      left: 100,
      right: 154,
      top: 80,
      bottom: 108,
      width: 54,
      height: 28,
    }),
  };
  const portrait = {
    getBoundingClientRect: () => ({
      left: 100,
      right: 154,
      top: 100,
      bottom: 158,
      width: 54,
      height: 58,
    }),
  };
  const anchor = {
    dataset: {},
    querySelector: () => portrait,
    querySelectorAll: () => [outfit],
    classList: { add() {}, remove() {} },
    getBoundingClientRect: () => ({ left: 100, top: 100, width: 54, height: 58, bottom: 158 }),
  };
  const stop = sandbox.exports.apparate(
    anchor,
    { append() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) },
    'ink',
  );
  assert.equal(props.get('--entrance-origin'), '50% 278.57142857142856%');
  stop();
  assert.equal(props.has('--entrance-origin'), false);
});
