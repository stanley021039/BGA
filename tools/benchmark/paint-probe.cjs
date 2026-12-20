// This function is serialized by Playwright into each benchmark browser context.
function installAttackPaintProbe() {
  const prototype = CanvasRenderingContext2D.prototype;
  const methods = [
    'fill',
    'stroke',
    'fillRect',
    'strokeRect',
    'drawImage',
    'fillText',
    'strokeText',
    'putImageData',
  ];
  let firstPaintAt = null;
  const restorers = [];
  function stop() {
    for (const restore of restorers.splice(0)) restore();
    return firstPaintAt;
  }
  function start() {
    stop();
    firstPaintAt = null;
    for (const name of methods) {
      const original = prototype[name];
      function observed(...args) {
        const result = original.apply(this, args);
        const canvas = this.canvas;
        if (
          !document.hidden &&
          canvas.isConnected &&
          canvas.width &&
          canvas.height &&
          this.globalAlpha > 0 &&
          this.globalCompositeOperation !== 'destination-out' &&
          canvas.matches('.lobby-attack-layer > canvas, .lobby-attack[data-attack-id] canvas') &&
          !canvas.closest('.is-still')
        ) {
          const box = canvas.getBoundingClientRect();
          const style = getComputedStyle(canvas);
          if (
            box.width > 0 &&
            box.height > 0 &&
            style.visibility === 'visible' &&
            Number(style.opacity) > 0
          ) {
            firstPaintAt = Date.now();
            // One real draw per client is enough. Restore native calls immediately.
            stop();
          }
        }
        return result;
      }
      prototype[name] = observed;
      restorers.push(() => {
        if (prototype[name] === observed) prototype[name] = original;
      });
    }
  }
  window.__benchmarkAttackPaint = { start, stop };
}

module.exports = { installAttackPaintProbe };
