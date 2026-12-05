import type { ObjectDirective } from 'vue';
import centers from '../assets/character-framing.json';

// Builtins use the same framing as collection cards. Account portraits have an
// opaque /characters URL, so read only their small, same-origin thumbnail once.
const cache = new Map<string, number>();
export function portraitCenter(image: HTMLImageElement): number {
  const url = new URL(image.currentSrc || image.src, location.href);
  const known = url.pathname.startsWith('/assets/characters/')
    ? (centers as Record<string, number>)[url.pathname.split('/').pop() || '']
    : undefined;
  if (known !== undefined) return known;
  if (url.origin !== location.origin || !image.naturalWidth || !image.naturalHeight) return 0.5;
  const key = url.href;
  if (cache.has(key)) return cache.get(key)!;
  let center = 0.5;
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 128 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return center;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let left = canvas.width,
      right = -1;
    for (let y = 0; y < canvas.height; y++)
      for (let x = 0; x < canvas.width; x++)
        if (pixels[(y * canvas.width + x) * 4 + 3] > 16) {
          left = Math.min(left, x);
          right = Math.max(right, x);
        }
    if (right >= left) center = (left + right + 1) / (2 * canvas.width);
  } catch {
    return center;
  }
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(key, center);
  return center;
}
export function alignScenePortrait(image: HTMLImageElement, facingLeft: boolean) {
  if (!image.naturalWidth || !image.naturalHeight) return;
  const style = typeof getComputedStyle === 'function' ? getComputedStyle(image) : null;
  const inset = (value: string | undefined) => Number.parseFloat(value || '0') || 0;
  const width = Math.min(
    Math.max(0, image.clientWidth - inset(style?.paddingLeft) - inset(style?.paddingRight)),
    (Math.max(0, image.clientHeight - inset(style?.paddingTop) - inset(style?.paddingBottom)) *
      image.naturalWidth) /
      image.naturalHeight,
  );
  const shift = (0.5 - portraitCenter(image)) * width * (facingLeft ? -1 : 1);
  image.style.translate = `${shift}px 0px`;
}
const states = new WeakMap<
  HTMLImageElement,
  { left: boolean; refresh: () => void; observer: ResizeObserver }
>();
export const scenePortrait: ObjectDirective<HTMLImageElement, boolean> = {
  mounted(image, binding) {
    const state = {
      left: binding.value,
      refresh: () => {},
      observer: null as unknown as ResizeObserver,
    };
    state.refresh = () => alignScenePortrait(image, state.left);
    state.observer = new ResizeObserver(state.refresh);
    states.set(image, state);
    image.addEventListener('load', state.refresh);
    state.observer.observe(image);
    state.refresh();
  },
  updated(image, binding) {
    const state = states.get(image);
    if (!state) return;
    state.left = binding.value;
    state.refresh();
  },
  unmounted(image) {
    const state = states.get(image);
    state?.observer.disconnect();
    if (state) image.removeEventListener('load', state.refresh);
    states.delete(image);
  },
};
