import { nextTick, onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import type { AthleteGame, AthleteResult } from '../../contracts/second-wind';
import { motionAllowed, watchMotionCancellation } from '../../services/motion-lifetime.js';

type Event = AthleteGame['events'][number];
type DiceEvent = Event & { value: number; playerId: string };
export function dieKind(event: Event) {
  if (event.type === 'rolloff-die') return 'initiative';
  if (event.type === 'reroll') return 'reroll';
  return event.purpose && event.purpose !== 'main' ? 'ability' : 'main';
}
const dieFrames = {
  initiative: [
    'translateY(-.7rem) rotate(-110deg) scale(.75)',
    'translateY(.12rem) rotate(10deg)',
    'translateY(0) rotate(0deg)',
  ],
  main: ['rotate(-300deg) scale(.7)', 'rotate(25deg) scale(1.15)', 'rotate(0deg) scale(1)'],
  reroll: [
    'translateX(-.65rem) rotate(-36deg)',
    'translateX(.55rem) rotate(26deg)',
    'translateX(0) rotate(0deg)',
  ],
  ability: ['scale(.55)', 'scale(1.22)', 'scale(1)'],
};

export function isAthleteDie(event: Event): event is DiceEvent {
  return (
    ['rolloff-die', 'die', 'reroll'].includes(event.type) &&
    typeof event.playerId === 'string' &&
    typeof event.value === 'number' &&
    Number.isInteger(event.value) &&
    event.value >= 1 &&
    event.value <= 6
  );
}

export function useAthleteDice(
  root: Ref<HTMLElement | null>,
  game: Ref<AthleteGame>,
  scope: () => string,
  connected: () => boolean,
  serverNow: () => number,
) {
  const visibleDice = shallowRef<DiceEvent[]>([]);
  const visiblePowers = shallowRef<Event[]>([]);
  const visibleResult = shallowRef<AthleteResult | null>(null);
  const animations = new Set<Animation>();
  let release = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let previousScope: string | undefined;
  let lastId = 0;
  let wasConnected = false;

  function stop() {
    clearTimeout(timer);
    timer = undefined;
    release();
    for (const animation of animations) animation.cancel();
    animations.clear();
    visibleDice.value = [];
    visiblePowers.value = [];
    visibleResult.value = null;
  }

  function reset() {
    stop();
    wasConnected = false;
  }

  document.addEventListener('visibilitychange', reset);
  window.addEventListener('pagehide', reset);
  watch(
    () => [scope(), game.value.events, connected()] as const,
    async ([key, events, online]) => {
      const previousId = lastId;
      lastId = events.at(-1)?.id ?? 0;
      const continuing = key === previousScope && online && wasConnected && lastId >= previousId;
      previousScope = key;
      wasConnected = online;
      if (!continuing) {
        stop();
        return;
      }

      const next = events.filter((event) => event.id > previousId);
      if (!root.value || document.hidden || !next.length || next[0]!.id !== previousId + 1) return;
      const now = serverNow();
      const fresh = next.filter(
        (event) => typeof event.at === 'number' && event.at >= now - 3000 && event.at <= now + 1000,
      );
      const canAnimate = motionAllowed();
      const dice = canAnimate ? fresh.filter(isAthleteDie).slice(-6) : [];
      const powers = fresh.filter((event) => event.type === 'power' && event.text).slice(-2);
      const result = fresh.some((event) => event.type === 'race-end')
        ? game.value.results?.at(-1)
        : null;
      if (!dice.length && !powers.length && !result) return;

      stop();
      visibleDice.value = dice;
      visiblePowers.value = powers;
      visibleResult.value = result || null;
      timer = setTimeout(stop, result ? 5500 : powers.length ? 2400 : 1450);
      if (canAnimate) release = watchMotionCancellation(reset);
      await nextTick();
      if (visibleDice.value !== dice) return;
      for (const die of dice) {
        const target = root.value?.querySelector(`[data-athlete-die-popup="${die.id}"]`);
        if (!target?.animate) continue;
        const animation = target.animate(
          dieFrames[dieKind(die)].map((transform) => ({ transform })),
          { duration: 650, easing: 'ease-out' },
        );
        animations.add(animation);
        void animation.finished.catch(() => {}).finally(() => animations.delete(animation));
      }
    },
    { immediate: true, flush: 'post' },
  );
  onScopeDispose(() => {
    stop();
    document.removeEventListener('visibilitychange', reset);
    window.removeEventListener('pagehide', reset);
  });
  return { visibleDice, visiblePowers, visibleResult };
}
