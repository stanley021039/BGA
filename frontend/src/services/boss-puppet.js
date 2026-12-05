import { bossStageSpec } from '../engines/boss-geometry.js';
import { motionAllowed, watchMotionCancellation } from './motion-lifetime.js';
import abilities from '../../../public/shared/boss-abilities.json' with { type: 'json' };
const owners = new Set();
// Passive reactions use the original body art, never a generic rune or aura.
export function bossPassiveMotion(id) {
  const poses = {
    mutalith: ['translateY(-2px) scale(1.035,1.025)', 1900],
    cthulhu: ['translateY(2px) scale(1.025,1.015)', 2900],
    gatanozoa: ['translateY(2px) scale(1.025,.975)', 650],
    arkveld: ['translateY(-2px) scale(1.055,1.01)', 1700],
    greeza: ['translateX(2px) scale(.985,1.015)', 1500],
    'hyper-zetton': ['translateY(1px) scale(.98,1.025)', 1900],
    colossal: ['translateY(-1px) scale(1.025,1.015)', 2500],
    'steel-behemoth': ['translateY(2px) rotate(-1deg)', 1400],
    'orbital-mech': ['translateY(-3px) rotate(-0.75deg)', 2000],
    'sealed-titan': ['translateY(1px) scale(1.02,.99)', 1750],
    'prismatic-void': ['translateX(-2px) rotate(1.5deg) scale(.985,1.02)', 1800],
    gyo: ['translateY(1px) scale(1.015,.99)', 2100],
    'ghidorah-turtle': ['translateY(-1px) scale(1.02,1.015)', 2200],
    'gleam-eyes': ['translateY(3px) rotate(1.5deg) scale(.99,.985)', 1800],
    'dark-zagi': ['translateY(-2px) scale(1.035,1.01)', 1600],
  };
  const pose = poses[id];
  return pose
    ? { transform: pose[0], duration: pose[1], opacity: id === 'greeza' ? 0.62 : 1 }
    : null;
}
export function bossMotionProfile(id) {
  if (id === 'gleam-eyes') return { gait: 'stalk', period: 1250, sway: 3.2, lift: 4 };
  if (id === 'dark-zagi') return { gait: 'float', period: 1650, sway: 1.4, lift: 6 };
  if (id === 'ghidorah-turtle') return { gait: 'dragon', period: 2000, sway: 2.6, lift: 5 };
  if (['cthulhu', 'mutalith', 'gyo'].includes(id))
    return { gait: 'crawl', period: 2200, sway: 3.5, lift: 2 };
  if (['greeza', 'prismatic-void'].includes(id))
    return { gait: 'float', period: 2800, sway: 2, lift: 7 };
  if (id === 'orbital-mech') return { gait: 'machine', period: 1460, sway: 1.1, lift: 2 };
  if (id === 'all-for-one') return { gait: 'stalk', period: 1580, sway: 1.2, lift: 3 };
  if (id === 'steel-behemoth') return { gait: 'machine', period: 1600, sway: 0.7, lift: 1.5 };
  if (['arkveld', 'hyper-zetton'].includes(id))
    return { gait: 'stalk', period: 1050, sway: 2.5, lift: 4 };
  return { gait: 'heavy', period: 1450, sway: 1.3, lift: 3 };
}
// Up to five lobby bosses, bounded native tracks per actor; no JS frame loop.
export function createBossPuppet(node, id) {
  if (!node?.animate || owners.size >= 5 || !motionAllowed()) return null;
  owners.add(node);
  const profile = bossMotionProfile(id),
    tracks = new Set();
  let gait = '',
    castKey = '',
    attack = null,
    hit = null,
    arrival = null,
    arrivalKey = 0,
    previousHealth,
    passiveKey = '',
    passiveMotion = null,
    passiveAir = null,
    live = true;
  const parts = ['head', 'torso', 'lower'].map((part) =>
    node.querySelector('[data-boss-part="' + part + '"]'),
  );
  function animate(target, frames, options, set = tracks) {
    if (!target?.animate) return null;
    const a = target.animate(frames, options);
    if (set) set.add(a);
    return a;
  }
  function clearGait() {
    for (const a of tracks) a.cancel();
    tracks.clear();
  }
  function stop() {
    if (!live) return;
    live = false;
    clearGait();
    attack?.cancel();
    hit?.cancel();
    arrival?.cancel();
    passiveMotion?.cancel();
    passiveAir?.cancel();
    owners.delete(node);
    release();
    node.removeAttribute('data-animated');
  }
  let release = () => {};
  release = watchMotionCancellation(stop);
  if (!live) {
    release();
    return null;
  }
  node.setAttribute('data-animated', '');
  function update(state, now) {
    if (!live) return;
    if (!state.connected || !state.health || state.paralysed) {
      stop();
      return;
    }
    const phase = [1, 2, 3].includes(state.phase) ? state.phase : 1;
    const passive = state.passive;
    const nextPassive =
      passive?.active || (passive?.charges || 0) > 0 ? phase + ':' + (passive.charges || 0) : '';
    if (nextPassive !== passiveKey) {
      passiveKey = nextPassive;
      passiveMotion?.cancel();
      passiveAir?.cancel();
      passiveMotion = null;
      passiveAir = null;
      const pose = nextPassive && bossPassiveMotion(id);
      if (pose) {
        passiveMotion = animate(
          node.querySelector('[data-boss-passive-motion]'),
          [
            { transform: 'translate(0,0) scale(1,1)', opacity: 1 },
            { transform: pose.transform, opacity: pose.opacity, offset: 0.5 },
            { transform: 'translate(0,0) scale(1,1)', opacity: 1 },
          ],
          { duration: pose.duration, iterations: Infinity, easing: 'ease-in-out' },
          null,
        );
        passiveAir = animate(
          node.querySelector('[data-boss-passive-air]'),
          [
            { transform: 'translateY(3px)', opacity: 0 },
            {
              transform: id === 'gyo' ? 'translateY(7px)' : 'translateY(-3px)',
              opacity: 0.7,
              offset: 0.25,
            },
            {
              transform: id === 'gyo' ? 'translateY(15px)' : 'translateY(-13px)',
              opacity: 0.3,
              offset: 0.75,
            },
            { transform: id === 'gyo' ? 'translateY(23px)' : 'translateY(-20px)', opacity: 0 },
          ],
          {
            duration: id === 'steel-behemoth' ? 1000 : 1800,
            iterations: Infinity,
            easing: 'ease-out',
          },
          null,
        );
      }
    }
    const next = (state.moving ? 'walk' : 'idle') + phase;
    if (state.arrivalAt && arrivalKey !== state.arrivalAt && now - state.arrivalAt < 1000) {
      arrivalKey = state.arrivalAt;
      arrival = animate(
        node,
        [
          { transform: 'translateY(-75vh) scale(.8,1.15)', offset: 0 },
          { transform: 'translateY(0) scale(1.18,.78)', offset: 700 / 1100 },
          { transform: 'translateY(-12px) scale(.96,1.05)', offset: 0.83 },
          { transform: 'translateY(0) scale(1,1)', offset: 1 },
        ],
        { duration: 1000, easing: 'cubic-bezier(.4,0,1,1)' },
        null,
      );
      if (arrival) arrival.currentTime = Math.max(0, now - state.arrivalAt);
    }
    if (next !== gait) {
      gait = next;
      clearGait();
      const motion = state.moving ? 1 : 0.35,
        period = (state.moving ? profile.period : profile.period * 1.8) / [1, 1.15, 1.3][phase - 1];
      parts.forEach((part, i) => {
        const sign = i === 1 ? -1 : 1,
          sway = profile.sway * motion * sign,
          lift = profile.lift * motion * (i === 2 ? 0.4 : 1);
        animate(
          part,
          [
            { transform: 'translate(0,0) rotate(0deg) scale(1,1)' },
            {
              transform:
                'translate(' +
                sway +
                'px,' +
                -lift +
                'px) rotate(' +
                sway * 0.7 +
                'deg) scale(1.025,1.015)',
              offset: 0.5,
            },
            { transform: 'translate(0,0) rotate(0deg) scale(1,1)' },
          ],
          {
            duration: period,
            iterations: Infinity,
            easing: 'ease-in-out',
            delay: (-period * i) / 3,
          },
        );
      });
    }
    const intent = state.intent,
      spec =
        id === 'all-for-one' && intent
          ? { windup: intent.until - now, duration: 450, slot: intent.ultimate ? 'r' : 'q' }
          : bossStageSpec(
              abilities.find((a) => a.id === intent?.effect),
              intent?.attackRate === 1.3 ? 3 : intent?.attackRate === 1.15 ? 2 : 1,
            );
    if (spec && intent.until > now && intent.until !== castKey) {
      castKey = intent.until;
      attack?.cancel();
      const rate = Math.max(1, Math.min(1.3, Number(intent.attackRate) || 1));
      const duration = (spec.windup + spec.duration) / rate,
        at = spec.windup / (spec.windup + spec.duration);
      const force = (spec.slot === 'r' ? 1.6 : 1) * (state.facing === 'left' ? -1 : 1);
      attack = animate(
        node.querySelector('[data-boss-action]'),
        [
          { transform: 'translate(0,0) rotate(0deg) scale(1,1)', offset: 0 },
          {
            transform:
              'translate(' + -4 * force + 'px,4px) rotate(' + -5 * force + 'deg) scale(1.04,.94)',
            offset: at * 0.7,
          },
          {
            transform:
              'translate(' + -6 * force + 'px,3px) rotate(' + -7 * force + 'deg) scale(1.06,.92)',
            offset: at * 0.98,
          },
          {
            transform:
              'translate(' + 12 * force + 'px,-3px) rotate(' + 7 * force + 'deg) scale(1.08,1.04)',
            offset: at + (1 - at) * 0.12,
          },
          {
            transform: 'translate(' + -3 * force + 'px,2px) rotate(-2deg) scale(.98,1.02)',
            offset: at + (1 - at) * 0.5,
          },
          { transform: 'translate(0,0) rotate(0deg) scale(1,1)', offset: 1 },
        ],
        { duration, easing: 'ease-out' },
        null,
      );
      if (attack) attack.currentTime = Math.max(0, now - (intent.until - spec.windup / rate));
    }
    if (previousHealth !== undefined && state.health < previousHealth) {
      hit?.cancel();
      hit = animate(
        node,
        [
          { translate: '0px 0px' },
          { translate: '-5px -2px', offset: 0.3 },
          { translate: '3px 0px', offset: 0.6 },
          { translate: '0px 0px' },
        ],
        { duration: 280, easing: 'ease-out' },
        null,
      );
    }
    previousHealth = state.health;
  }
  return { update, dispose: stop };
}
