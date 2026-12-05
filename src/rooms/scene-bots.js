const { HttpError } = require('../http/errors');
const { fitsSlot } = require('./scene-energy');
const { attackFamily } = require('./attack-kind');
const attacks = new Set(require('../../public/shared/attack-effects.json').map((e) => e.id));
const palette = require('../../public/shared/entrance-palette.json');
const { driveBoss } = require('./scene-bosses');
const { sceneDistance } = require('./scene-combat');
const { contact } = require('../../public/shared/boss-rules.json');
const { isSealed, partsFor, activePart } = require('./boss-seals');
const entrances = new Set(
  [
    ...palette.starters,
    ...palette.variants,
    ...require('../../public/shared/entrance-requirements.json'),
  ].map((e) => e.id),
);

const lockableFields = ['q', 'w', 'e', 'r', 'entrance'];

function botSettings(input, characters) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(
      (k) =>
        ![
          'action',
          'id',
          'characterId',
          'entrance',
          'q',
          'w',
          'e',
          'r',
          'mode',
          'team',
          'randomLocks',
        ].includes(k),
    )
  )
    throw new HttpError(400, 'INVALID_SCENE_BOT', '機器人設定不正確');
  const characterId = input.characterId ?? characters[0]?.id;
  const entrance = input.entrance ?? 'classic';
  const mode = input.mode ?? 'attack';
  const team = input.team ?? 'blue';
  const locks = input.randomLocks ?? [];
  if (!Array.isArray(locks) || locks.some((field) => !lockableFields.includes(field)))
    throw new HttpError(400, 'INVALID_SCENE_BOT', '隨機鎖定設定不正確');
  const loadout = {
    q: input.q ?? 'barrage',
    w: input.w ?? '',
    e: input.e ?? 'beam',
    r: input.r ?? 'guanyin_barrage',
  };
  const ordinary = [loadout.q, loadout.w, loadout.e].filter(Boolean).map(attackFamily);
  if (
    new Set(ordinary).size !== ordinary.length ||
    !characters.some((c) => c.id === characterId) ||
    !entrances.has(entrance) ||
    !['idle', 'attack'].includes(mode) ||
    !['red', 'blue'].includes(team) ||
    Object.entries(loadout).some(([slot, id]) =>
      slot === 'w' && id === '' ? false : !attacks.has(id) || !fitsSlot(slot, id),
    )
  )
    throw new HttpError(400, 'INVALID_SCENE_BOT', '請選擇有效角色、招式與行為');
  return {
    characterId,
    entrance,
    mode,
    team,
    ...loadout,
    randomLocks: lockableFields.filter((field) => locks.includes(field)),
  };
}

// Uses the existing scene projection clock; no extra timers or per-bot loops.
function createBotDriver(random = Math.random) {
  const states = new Map();
  const contacts = new Map();
  let driving = false,
    lastTick = -Infinity;
  function drive({
    time,
    bots,
    manualBosses = [],
    positions,
    events,
    cast,
    castBoss = () => {},
    canTarget = () => true,
    canAct = () => true,
    isHuman,
    touchBoss = () => {},
  }) {
    if (driving || time - lastTick < 400) return;
    lastTick = time;
    driving = true;
    const participants = [...bots, ...manualBosses];
    const ids = new Set(participants.map((b) => b.id));
    const bossIds = new Set(participants.filter((b) => b.bossId).map((b) => b.id));
    const human = isHuman || ((p) => !ids.has(p.id));
    for (const [id, entry] of contacts) {
      const p = positions.get(id);
      if (!p || !p.health || p.lifeId !== entry.lifeId || time >= entry.until) contacts.delete(id);
    }
    for (const id of states.keys()) if (!ids.has(id)) states.delete(id);
    let casts = 0;
    try {
      for (const bot of participants) {
        const actor = positions.get(bot.id);
        if (!actor?.health || time < (actor.bossArrivalAt || 0) + 700 || !canAct(actor)) continue;
        if (actor.botArrivalAt && time < actor.botArrivalAt + 1500) continue;
        let state = states.get(bot.id);
        if (!state) states.set(bot.id, (state = { moveAt: time + 400, attackAt: time + 1200 }));
        const candidates = [...positions.values()].filter(
          (p) => p.id !== actor.id && p.health > 0 && canTarget(actor, p),
        );
        const rank = (p) => (bot.bossId ? (human(p) ? 0 : bossIds.has(p.id) ? 2 : 1) : 0);
        const target = candidates.sort(
          (a, b) =>
            rank(a) - rank(b) ||
            Math.hypot(a.x - actor.x, a.y - actor.y) - Math.hypot(b.x - actor.x, b.y - actor.y),
        )[0];
        if (bot.bossId) {
          const contactBodies = isSealed(actor) ? partsFor(actor).filter(activePart) : [actor];
          for (const victim of candidates) {
            if (bossIds.has(victim.id) || contacts.has(victim.id)) continue;
            const origin = contactBodies.find(
              (body) => sceneDistance(body, victim, 1.6) <= contact.radius,
            );
            if (origin && touchBoss(bot, victim, time, origin) !== false)
              contacts.set(victim.id, { lifeId: victim.lifeId, until: time + contact.intervalMs });
          }
          if (bot.manual || casts >= 1) continue;
          const effect = driveBoss(bot, actor, target, time, state, random);
          if (effect) {
            try {
              castBoss(bot, effect, target, time);
              casts++;
            } catch (error) {
              if (!(error instanceof HttpError)) throw error;
            }
          }
          continue;
        }
        const attacking = bot.mode === 'attack';
        if (time >= state.moveAt) {
          const chase = attacking && target;
          actor.targetX = Math.max(
            6,
            Math.min(
              94,
              chase ? target.x + (actor.x < target.x ? -7 : 7) : actor.x + (random() - 0.5) * 8,
            ),
          );
          actor.targetY = Math.max(
            15,
            Math.min(95, chase ? target.y + (random() - 0.5) * 5 : actor.y + (random() - 0.5) * 5),
          );
          actor.facing = actor.targetX < actor.x ? 'left' : 'right';
          actor.moveId++;
          state.moveAt = time + 2200 + random() * 1800;
        }
        if (!attacking || !target || time < state.attackAt || casts >= 1) continue;
        state.attackAt = time + 3200 + random() * 1600;
        const slots = ['q', 'w', 'e'].filter((slot) => bot[slot]);
        const slot =
          actor.energy >= (actor.energyMaximum || 150) && bot.r
            ? 'r'
            : slots[Math.floor(random() * slots.length)];
        try {
          cast(bot, slot);
          casts++;
        } catch (error) {
          if (!(error instanceof HttpError)) throw error;
        }
      }
    } finally {
      driving = false;
    }
  }
  return {
    drive,
    clear: () => {
      states.clear();
      contacts.clear();
      lastTick = -Infinity;
    },
  };
}
module.exports = { botSettings, createBotDriver };
