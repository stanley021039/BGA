const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const source = fs
  .readFileSync(path.join(__dirname, '../src/services/entrance-body.js'), 'utf8')
  .replaceAll('export function ', 'function ');
const effects = require('../../public/shared/entrance-stitch.json');
test('all 24 Stitch entrances materialize the actual image and name, then restore their original styles on cancellation', () => {
  const context = {};
  vm.createContext(context);
  vm.runInContext(source, context);
  assert.equal(effects.length, 24);
  for (const effect of effects) {
    const calls = [];
    const element = {
      style: { opacity: '.75', transform: 'rotate(2deg)' },
      animate(frames, options) {
        const animation = {
          frames,
          options,
          cancelled: 0,
          cancel() {
            this.cancelled++;
          },
        };
        calls.push(animation);
        return animation;
      },
    };
    const original = { ...element.style };
    const stop = context.playEntranceBody(
      { querySelector: () => element },
      element,
      effect.id,
      effect.duration,
    );
    assert.equal(calls.length, 2, effect.id);
    assert.equal(calls[0].frames[0].opacity, 0);
    assert.equal(
      calls[0].frames[1].offset,
      ['stitch-saiyan', 'stitch-zanka'].includes(effect.id) ? 0.24 : 0.34,
    );
    assert.equal(calls[0].frames.at(-1).opacity, 1);
    assert.equal(calls[0].options.duration, effect.duration);
    assert.equal(calls[1].frames[1].opacity, 0);
    stop();
    stop();
    assert.ok(calls.every((a) => a.cancelled === 1));
    assert.deepEqual(element.style, original);
  }
});
test('the seven original effects and unavailable animation support preserve their existing renderer', () => {
  const context = {};
  vm.createContext(context);
  vm.runInContext(source, context);
  for (const id of ['classic', 'smoke', 'sparks', 'ink', 'runes', 'rift', 'particles'])
    context.playEntranceBody(
      {},
      {
        animate() {
          throw Error('original overwritten');
        },
      },
      id,
      1000,
    )();
  context.playEntranceBody({}, null, 'stitch-purple', 1000)();
});
test('each theme has distinct body poses and the actor is raised above the effect only for its bounded lifetime', () => {
  const context = {};
  vm.createContext(context);
  vm.runInContext(source, context);
  const poses = new Set();
  for (const effect of effects) {
    const animations = [];
    const animate = (frames, options) => {
      const item = {
        frames,
        options,
        cancelled: 0,
        cancel() {
          this.cancelled++;
        },
      };
      animations.push(item);
      return item;
    };
    const anchor = { style: { zIndex: 12 }, animate, querySelector: () => ({ animate }) };
    const stop = context.playEntranceBody(anchor, { animate }, effect.id, effect.duration);
    poses.add(JSON.stringify(animations[0].frames.map((f) => f.transform)));
    assert.equal(animations[1].frames[0].zIndex, 201);
    anchor.style.zIndex = 44;
    stop();
    assert.equal(anchor.style.zIndex, 44);
    assert.ok(animations.every((a) => a.cancelled === 1));
  }
  assert.equal(poses.size, 24);
});

test('all imported backdrops fade out by the settled pose of their character', () => {
  const scope = {};
  vm.createContext(scope);
  vm.runInContext(source, scope);
  for (const effect of effects) {
    const animations = [];
    const node = {
      animate(frames, options) {
        const animation = {
          frames,
          options,
          cancel() {
            this.cancelled = true;
          },
        };
        animations.push(animation);
        return animation;
      },
      querySelector: () => null,
    };
    const cleanup = scope.playEntranceBackdrop(node, effect.duration);
    scope.playEntranceBody(node, node, effect.id, effect.duration);
    const [backdrop, character] = animations;
    const rest = character.frames.find(
      (frame) => frame.opacity === 1 && frame.transform === 'none',
    );
    assert.equal(
      backdrop.frames.find((frame) => frame.opacity === 0).offset,
      rest.offset,
      effect.id,
    );
    assert.equal(backdrop.options.duration, character.options.duration);
    assert.equal(backdrop.options.easing, character.options.easing);
    cleanup();
    assert.equal(backdrop.cancelled, true);
  }
});

test('playEntranceBody animates equipped outfits around the character feet pivot and cancels them on cleanup', () => {
  const scope = {};
  vm.createContext(scope);
  vm.runInContext(source, scope);
  const calls = new Map();
  const makeNode = (name, rect, mirrored = false) => ({
    name,
    getBoundingClientRect: () => rect,
    closest: (sel) => (mirrored && sel.includes('data-mirrored') ? {} : null),
    animate(frames, options) {
      const animation = {
        frames,
        options,
        cancelled: 0,
        cancel() {
          this.cancelled++;
        },
      };
      calls.set(name, animation);
      return animation;
    },
  });
  const img = makeNode('img', {
    left: 100,
    right: 154,
    top: 100,
    bottom: 158,
    width: 54,
    height: 58,
  });
  const halo = makeNode('halo', {
    left: 100,
    right: 154,
    top: 80,
    bottom: 108,
    width: 54,
    height: 28,
  });
  const wings = makeNode(
    'wings',
    { left: 73, right: 181, top: 96, bottom: 154, width: 108, height: 58 },
    true,
  );
  const anchor = {
    querySelector: () => null,
    querySelectorAll: (sel) => {
      assert.equal(sel, '.scene-outfit, .scene-avatar-wings');
      return [halo, wings];
    },
  };
  const stop = scope.playEntranceBody(anchor, img, 'stitch-zanka', 1000);
  assert.equal(calls.size, 3);
  const imgAnim = calls.get('img');
  const haloAnim = calls.get('halo');
  const wingsAnim = calls.get('wings');
  assert.equal(haloAnim.options.duration, 1000);
  assert.deepEqual(
    haloAnim.frames.map((f) => f.transform),
    imgAnim.frames.map((f) => f.transform),
  );
  assert.deepEqual(
    haloAnim.frames.map((f) => f.opacity),
    imgAnim.frames.map((f) => f.opacity),
  );
  assert.equal(haloAnim.frames[0].transformOrigin, '50% 278.57142857142856%');
  assert.equal(haloAnim.frames.at(-1).clipPath, 'none');
  assert.equal(wingsAnim.frames[0].transformOrigin, '50% 106.89655172413792%');
  stop();
  assert.equal(imgAnim.cancelled, 1);
  assert.equal(haloAnim.cancelled, 1);
  assert.equal(wingsAnim.cancelled, 1);
});
