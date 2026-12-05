'use strict';
const { HttpError } = require('../http/errors');
const { attackReadyAt } = require('./scene-energy');
const { sceneDistance } = require('./scene-combat');
const { attackRange } = require('../../public/shared/scene-rules.json');
const effects = new Map(require('../../public/shared/attack-effects.json').map((e) => [e.id, e]));

function createFrenzyDriver() {
  let active = false;
  return function drive(actors, time, createLoadout, opponents, allies, cast, aspectRatio) {
    if (active) return;
    active = true;
    try {
      for (const actor of actors) {
        const frenzy = actor.frenzy;
        if (!actor.health || !frenzy || time < frenzy.nextAt || time >= frenzy.until) continue;
        frenzy.nextAt = time + 1000;
        const target = actors
          .filter(
            (other) =>
              other !== actor &&
              other.id !== frenzy.fromId &&
              other.health > 0 &&
              opponents(actor, other) &&
              sceneDistance(actor, other, aspectRatio) <= attackRange,
          )
          .sort(
            (a, b) =>
              Number(allies(actor, b)) - Number(allies(actor, a)) ||
              sceneDistance(actor, a, aspectRatio) - sceneDistance(actor, b, aspectRatio) ||
              a.id.localeCompare(b.id),
          )[0];
        if (!target) continue;
        const loadout = createLoadout(actor) || { q: 'barrage', e: 'beam' };
        const slot = ['q', 'w', 'e'].find((key) => {
          const effect = effects.get(loadout[key]);
          return (
            effect &&
            (effect.damageMultiplier ?? 1) > 0 &&
            !effect.ultimate &&
            !effect.area &&
            time >= attackReadyAt(actor, key, effect.id)
          );
        });
        if (!slot) continue;
        try {
          cast(actor, target, slot, loadout[slot], frenzy.fromId);
        } catch (error) {
          if (!(error instanceof HttpError)) throw error;
        }
      }
    } finally {
      active = false;
    }
  };
}
module.exports = { createFrenzyDriver };
