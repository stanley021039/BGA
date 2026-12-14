import { computed, onScopeDispose, reactive, ref, watch } from 'vue';
import type { LobbySnapshot } from '../contracts/lobby';
import { prepareActionAudio } from './action-sounds';
import combatRules from '../../../public/shared/scene-rules.json';

export type SceneAction = 'q' | 'w' | 'e' | 'r' | 'c' | 'up' | 'down' | 'left' | 'right';
export type SceneDirection = readonly [number, number];
export const sceneDirections = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
} as const;
export function sceneInputBlocked() {
  const active = document.activeElement;
  return (
    document.hidden ||
    !!document.querySelector('dialog[open], :popover-open, .vue-room-drawer-backdrop') ||
    (active instanceof Element &&
      !!active.closest(
        'form,input,textarea,select,[contenteditable]:not([contenteditable="false"]),[inert]',
      ))
  );
}

// Keyboard and touch share locks. A stale response cannot affect a new room.
export function useSceneControls(options: {
  context: () => string;
  enabled: () => boolean;
  snapshot: () => LobbySnapshot | null;
  teleportCost?: number;
  send: (action: SceneAction, direction?: SceneDirection) => Promise<boolean>;
}) {
  const pending = reactive<Record<string, boolean>>({});
  const until = reactive<Record<string, number>>({});
  const now = ref(Date.now());
  let generation = 0,
    disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const group = (action: SceneAction) => (action in sceneDirections ? 'move' : action);
  const skillCooldown = (effect = '') => {
    const base = effect.replace(/_alt$/, '') as keyof typeof combatRules.utilitySkills;
    const skill = combatRules.utilitySkills[base];
    return skill && 'cooldownMs' in skill ? skill.cooldownMs : combatRules.attackCooldownMs;
  };
  function tick() {
    clearTimeout(timer);
    timer = undefined;
    now.value = Date.now();
    const remaining = Object.values(until)
      .filter((value) => value > now.value)
      .map((value) => value - now.value);
    if (!disposed && !document.hidden && remaining.length)
      timer = setTimeout(tick, Math.min(100, ...remaining));
  }
  function seconds(action: SceneAction) {
    return Math.max(0, Math.ceil(((until[group(action)] || 0) - now.value) / 1000));
  }
  const knockedOut = computed(() => {
    const snapshot = options.snapshot();
    const own = snapshot?.visitors.find((v) => v.id === snapshot.selfId);
    return !!own && own.health === 0;
  });
  const own = computed(() => {
    const snapshot = options.snapshot();
    return snapshot?.visitors.find((v) => v.id === snapshot.selfId);
  });
  const energy = computed(() => own.value?.energy ?? 0);
  const energyMaximum = computed(() => own.value?.energyMaximum ?? combatRules.energy.maximum);
  const ultimateCost = computed(() => own.value?.ultimateCost ?? energyMaximum.value);
  function disabled(action: SceneAction) {
    return (
      !options.enabled() ||
      knockedOut.value ||
      !!pending[group(action)] ||
      seconds(action) > 0 ||
      (until.flight || 0) > now.value ||
      (until.bossCast || 0) > now.value ||
      (action === 'c' && own.value?.controlledBoss === true) ||
      (!(action in sceneDirections) && (until.seal || 0) > now.value) ||
      (action === 'c' &&
        ((until.teleportBlocked || 0) > now.value ||
          energy.value < (own.value?.teleportCost ?? options.teleportCost ?? 0))) ||
      (action === 'r' && energy.value < ultimateCost.value) ||
      (!(action in sceneDirections) && (until.frenzy || 0) > now.value)
    );
  }
  async function run(action: SceneAction, direction?: SceneDirection) {
    tick();
    if (disposed || sceneInputBlocked() || disabled(action)) return false;
    if (action === 'r') prepareActionAudio();
    const epoch = generation,
      key = group(action);
    pending[key] = true;
    try {
      const ok = await options.send(action, direction);
      if (ok && epoch === generation && !disposed) {
        until[key] = Math.max(
          until[key] || 0,
          Date.now() + (key === 'move' ? 200 : key === 'c' ? 1000 : combatRules.attackCooldownMs),
        );
        tick();
      }
      return ok;
    } finally {
      if (epoch === generation && !disposed) pending[key] = false;
    }
  }
  watch(
    options.context,
    () => {
      generation++;
      for (const key of Object.keys(pending)) delete pending[key];
      for (const key of Object.keys(until)) delete until[key];
      tick();
    },
    { flush: 'sync' },
  );
  watch(
    options.snapshot,
    (snapshot) => {
      if (!snapshot) return;
      const own = snapshot.visitors.find((v) => v.id === snapshot.selfId);
      until.flight = Date.now() + Math.max(0, (own?.heroFlightUntil || 0) - snapshot.serverNow);
      until.bossCast = Date.now() + Math.max(0, (own?.bossCastUntil || 0) - snapshot.serverNow);
      if (own?.controlledBoss) {
        for (const slot of ['q', 'w', 'e', 'r'])
          until[slot] =
            Date.now() +
            Math.max(
              0,
              (slot === 'r' ? own.bossRReadyAt || 0 : own.bossReadyAt || 0) - snapshot.serverNow,
            );
      }
      until.frenzy = Date.now() + (own?.frenzyMs || 0);
      until.seal = Date.now() + Math.max(0, (own?.sealedUntil || 0) - snapshot.serverNow);
      until.teleportBlocked =
        Date.now() + Math.max(0, (own?.teleportBlockedUntil || 0) - snapshot.serverNow);
      // Server timestamps also cover actions from another tab or keyboard.
      for (const event of snapshot.attacks) {
        if (event.fromId !== snapshot.selfId) continue;
        const duration = skillCooldown(event.effect);
        const remaining = Math.max(0, Math.min(duration, event.at + duration - snapshot.serverNow));
        if (remaining) until[event.slot] = Math.max(until[event.slot] || 0, Date.now() + remaining);
      }
      tick();
    },
    { immediate: true },
  );
  document.addEventListener('visibilitychange', tick);
  onScopeDispose(() => {
    disposed = true;
    generation++;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', tick);
  });
  return { run, pending, seconds, disabled, knockedOut, energy, energyMaximum, ultimateCost };
}

export type SceneMoveAction = keyof typeof sceneDirections;
export type SceneSkillAction = 'q' | 'w' | 'e' | 'r' | 'c';

const SKILL_BY_CODE: Record<string, SceneSkillAction> = {
  Digit1: 'q',
  Numpad1: 'q',
  Digit2: 'w',
  Numpad2: 'w',
  Digit3: 'e',
  Numpad3: 'e',
  Digit4: 'r',
  Numpad4: 'r',
  KeyC: 'c',
};

const SKILL_BY_KEY: Record<string, SceneSkillAction> = {
  '1': 'q',
  '2': 'w',
  '3': 'e',
  '4': 'r',
  c: 'c',
};

const MOVE_BY_WASD: Record<string, SceneMoveAction> = {
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
};

const MOVE_BY_ARROW: Record<string, SceneMoveAction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

const ARROW_WIDGET_SELECTOR =
  'button, a, [role="tab"], [role="slider"], [role="listbox"], [role="option"], .game-carousel, canvas, [data-drawing-surface]';

export function sceneSkillKey(event: KeyboardEvent): SceneSkillAction | null {
  return SKILL_BY_CODE[event.code] || SKILL_BY_KEY[event.key.toLowerCase()] || null;
}

export function sceneMoveKey(event: KeyboardEvent): SceneMoveAction | null {
  const wasd = MOVE_BY_WASD[event.code];
  if (wasd) return wasd;
  const arrow = MOVE_BY_ARROW[event.code] || MOVE_BY_ARROW[event.key];
  if (!arrow) return null;
  if (event.target instanceof Element && event.target.closest(ARROW_WIDGET_SELECTOR)) return null;
  return arrow;
}

export function useSceneKeyMovement(options: {
  enabled: () => boolean;
  isIgnored?: (event: KeyboardEvent) => boolean;
  onMove: (action: SceneMoveAction, direction: SceneDirection) => void;
}) {
  const held = new Set<SceneMoveAction>();
  let timer: ReturnType<typeof setInterval> | undefined;

  function stop() {
    held.clear();
    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  function step() {
    if (!held.size || !options.enabled() || sceneInputBlocked()) {
      if (!options.enabled() || sceneInputBlocked()) stop();
      return;
    }
    let dx = 0;
    let dy = 0;
    if (held.has('left')) dx -= 1;
    if (held.has('right')) dx += 1;
    if (held.has('up')) dy -= 1;
    if (held.has('down')) dy += 1;
    if (!dx && !dy) return;
    const len = Math.hypot(dx, dy) || 1;
    const action: SceneMoveAction =
      Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    options.onMove(action, [dx / len, dy / len]);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (
      !options.enabled() ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      (event.isComposing && !event.code.startsWith('Key')) ||
      sceneInputBlocked() ||
      options.isIgnored?.(event)
    )
      return;
    const dir = sceneMoveKey(event);
    if (!dir) return;
    event.preventDefault();
    const added = !held.has(dir);
    held.add(dir);
    if (added) step();
    if (!timer) timer = setInterval(step, 120);
  }

  function onKeyUp(event: KeyboardEvent) {
    const dir = MOVE_BY_WASD[event.code] || MOVE_BY_ARROW[event.code] || MOVE_BY_ARROW[event.key];
    if (!dir || !held.has(dir)) return;
    held.delete(dir);
    if (!held.size && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  function onVisibility() {
    if (document.hidden) stop();
  }

  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', onVisibility);

  onScopeDispose(() => {
    stop();
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', stop);
    document.removeEventListener('visibilitychange', onVisibility);
  });

  return { stop };
}
