import AudioSettings from '../engines/audio-settings.js';
import { bossTransformPlan } from './boss-transformation.js';
// Audio stays independent of motion preference, but never survives its scene owner.
export function playBossTransformationSounds(id, phase, remainingMs) {
  const plan = bossTransformPlan(id, phase, remainingMs);
  if (!plan || document.hidden) return () => {};
  let live = true,
    charge,
    burst,
    chargeTimer;
  const due = performance.now() + plan.delay + Math.max(0, plan.revealAt - plan.elapsed);
  const stop = () => {
    if (!live) return;
    live = false;
    clearTimeout(chargeTimer);
    clearTimeout(timer);
    clearTimeout(finish);
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', stop);
    if (charge) AudioSettings?.stopEffect?.(charge);
    if (burst) AudioSettings?.stopEffect?.(burst);
  };
  const visibility = () => {
    if (document.hidden) stop();
  };
  const playCharge = () => {
    if (live && !document.hidden)
      charge = AudioSettings?.playEffect?.(phase === 3 ? 'combat-critical' : 'combat-block');
  };
  if (plan.elapsed <= 180) {
    if (plan.delay) chargeTimer = setTimeout(playCharge, plan.delay);
    else playCharge();
  }
  const timer = setTimeout(
    () => {
      if (!live || document.hidden || performance.now() - due > 180) return stop();
      if (charge) AudioSettings?.stopEffect?.(charge);
      charge = undefined;
      burst =
        AudioSettings?.playEffect?.('boss-shatter') ||
        AudioSettings?.playEffect?.('combat-shatter');
    },
    Math.max(0, due - performance.now()),
  );
  const finish = setTimeout(stop, Math.max(0, due - performance.now()) + 900);
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', stop);
  return stop;
}
