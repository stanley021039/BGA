import { onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import type { Athlete, AthleteGame } from '../../contracts/second-wind';
import { motionAllowed, watchMotionCancellation } from '../../services/motion-lifetime.js';

type Frame = { racer: string; position?: number; tripped?: boolean };
const stepMs = 230;
const maxFrames = 30;

export function useAthleteTrack(
  game: Ref<AthleteGame>,
  scope: () => string,
  connected: () => boolean,
  serverNow: () => number,
) {
  const presentation = shallowRef<Athlete[] | null>(null);
  const frames: Frame[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let release = () => {};

  function stop() {
    clearTimeout(timer);
    timer = undefined;
    release();
    frames.length = 0;
    presentation.value = null;
  }
  function advance() {
    const frame = frames.shift();
    if (!frame) return stop();
    const { racer, ...changes } = frame;
    presentation.value = presentation.value!.map((item) =>
      item.id === racer ? { ...item, ...changes } : item,
    );
    timer = setTimeout(advance, stepMs);
  }

  watch(
    () => [scope(), game.value.events, game.value.racers, connected()] as const,
    ([key, events, racers, online], [previousKey, oldEvents, oldRacers, wasOnline]) => {
      if (key !== previousKey || !online || !wasOnline || !oldRacers || !racers || !motionAllowed())
        return stop();
      const last = oldEvents.at(-1)?.id ?? 0;
      const next = events.filter((event) => event.id > last);
      if (!next.length) return;
      if (next[0]!.id !== last + 1) return stop();
      const now = serverNow();
      for (const event of next) {
        if (
          !event.racer ||
          event.at === undefined ||
          event.at < now - 3000 ||
          event.at > now + 1000
        )
          continue;
        if (event.type === 'trip' || event.type === 'recover') {
          frames.push({ racer: event.racer, tripped: event.type === 'trip' });
        } else if (event.type === 'move' || event.type === 'warp') {
          const { from, to } = event;
          if (
            from === undefined ||
            to === undefined ||
            !Number.isInteger(from) ||
            !Number.isInteger(to) ||
            from === to
          )
            continue;
          if (from < 0 || from > 30 || to < 0 || to > 30) continue;
          const direction = Math.sign(to - from);
          if (event.type === 'warp') frames.push({ racer: event.racer, position: to });
          else
            for (let cell = from + direction; cell !== to + direction; cell += direction)
              frames.push({ racer: event.racer, position: cell });
        }
      }
      if (frames.length > maxFrames) return stop();
      if (timer || !frames.length) return;
      presentation.value = oldRacers;
      timer = setTimeout(advance, stepMs);
      release = watchMotionCancellation(stop);
    },
  );
  onScopeDispose(stop);
  return presentation;
}
