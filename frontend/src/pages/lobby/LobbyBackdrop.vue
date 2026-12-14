<script setup lang="ts">
import sceneRules from '../../../../public/shared/scene-rules.json';
import { arenaPortalLabels, arenaZonePoints, type ArenaCover } from '../../contracts/lobby-arena';
const bushOutline = (bush: ArenaCover) =>
  arenaZonePoints(bush.shape, 'bush')
    .map(([x, y]) => x * 1.2 + ',' + y * 0.7)
    .join(' ');
const bushClip = (bush: ArenaCover) =>
  'polygon(' +
  arenaZonePoints(bush.shape, 'bush')
    .map(([x, y]) => x + '% ' + y + '%')
    .join(',') +
  ')';
import SceneHazards from '../../components/SceneHazards.vue';
import MobileSceneControls from '../../components/MobileSceneControls.vue';
import {
  sceneDirections,
  sceneSkillKey,
  useSceneControls,
  useSceneKeyMovement,
} from '../../services/scene-controls';
import ScenePickups from '../../components/ScenePickups.vue';
import BossPassiveFields from '../../components/BossPassiveFields.vue';
import { createScenePickupSounds } from '../../services/scene-pickup-sounds.js';
import SceneCovers from '../../components/SceneCovers.vue';
import SceneFragments from '../../components/SceneFragments.vue';
import SceneSealCards from '../../components/SceneSealCards.vue';
import ExpressionSounds from '../../engines/expression-sounds.js';
import MotionPolicy from '../../engines/motion-policy.js';

import { sizedImage } from '../../services/image-size';
import { focusFromPointer } from '../../services/pointer-focus';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { visibleSummons } from '../../services/attack-placement';
import { useLobbyStore } from '../../stores/lobby';
import { useLobbyBackgroundStore } from '../../stores/lobby-background';
import { usePreferencesStore } from '../../stores/preferences';
import {
  clientToWorldPercent,
  computeSceneCamera,
  worldTransformCss,
  type SceneCameraState,
} from '../../services/scene-camera';
import UiDialog from '../../components/UiDialog.vue';
import UiButton from '../../components/UiButton.vue';
import UiChoiceCard from '../../components/UiChoiceCard.vue';
import StatusSlot from '../../components/StatusSlot.vue';
import LobbyVisitor from './LobbyVisitor.vue';
import SceneMines from '../../components/SceneMines.vue';
import LobbyAttackLayer from './LobbyAttackLayer.vue';
import BossArrivalNotice from '../../components/BossArrivalNotice.vue';
import BossHealthHud from '../../components/BossHealthHud.vue';
import LobbyBackgroundArt from '../../components/LobbyBackgroundArt.vue';
import SceneOnlinePlayers from '../../components/SceneOnlinePlayers.vue';
import SceneEdgeControls from '../../components/SceneEdgeControls.vue';
import type { SceneEdge } from '../../engines/scene-path.js';
import WorldContinentCanvas from './WorldContinentCanvas.vue';
import rawZonesSpec from '../../../../public/shared/world-zones.json';
import {
  findNearestWalkableInZone,
  getZoneById,
  isWalkableInZone,
  resolveZoneMove,
  resolveZoneStep,
  type WorldZonesSpec,
} from '../../services/world-zone-engine';
const zonesSpec = rawZonesSpec as unknown as WorldZonesSpec;
import LobbyBarrage from './LobbyBarrage.vue';
import type { BarrageController, BarrageEvent } from '../../contracts/social';
// Visitors live behind the page. A click that lands on the page's empty floor
// (not on any UI) walks the own character there; clicking the own character
// opens its expressions. UI keeps every pointer interaction it covers: controls,
// the site header, painted surfaces (background, border, shadow) and text.
const INTERACTIVE =
  'a, button, input, select, textarea, label, summary, dialog, [role="button"], [contenteditable], .game-tile, [data-site-header]';
const props = defineProps<{
  arenaPage?: boolean;
  arenaWarmup?: boolean;
  trainingLoadout?: { q: string; w: string; e: string; r: string };
  continentMode?: boolean;
  activeZoneId?: string;
  activeRoomsByType?: Record<string, number>;
  hasNearbyTarget?: boolean;
}>();
const emit = defineEmits<{
  (e: 'player-position', pos: { x: number; y: number }): void;
  (e: 'interact'): void;
}>();
const emptyRooms: Record<string, number> = {};
const continentCanvas = ref<InstanceType<typeof WorldContinentCanvas> | null>(null);
const expressionNoticeKey = ref(0);
const lobby = useLobbyStore(),
  stage = ref<HTMLElement | null>(null),
  dialog = ref<InstanceType<typeof UiDialog> | null>(null),
  chat = ref<InstanceType<typeof UiDialog> | null>(null),
  opened = ref(false),
  selfHover = ref(false),
  arrivals = ref(new Set<string>());
const inMatch = computed(
  () =>
    lobby.snapshot?.arena?.match?.phase === 'running' &&
    lobby.snapshot.arena.match.players.some((p) => p.id === lobby.snapshot?.selfId && !p.forfeited),
);
const battlePlaying = computed(() => props.arenaPage && inMatch.value);
const pickupSounds = createScenePickupSounds();
watch(
  () => [lobby.snapshot, lobby.connected] as const,
  ([snapshot, connected]) =>
    pickupSounds.update(
      snapshot,
      connected,
      props.arenaPage ? (location.search.includes('training') ? 'training' : 'arena') : 'lobby',
    ),
  { immediate: true },
);
onBeforeUnmount(() => pickupSounds.destroy());
const prefs = usePreferencesStore();
const background = useLobbyBackgroundStore();
const expanded = computed(() => battlePlaying.value && !!lobby.snapshot?.arena?.expanded);
const isContinent = computed(() => !props.arenaPage && !!props.continentMode);
const currentZoneId = computed(() => props.activeZoneId || zonesSpec.defaultZone);
const activeZone = computed(() => getZoneById(currentZoneId.value, zonesSpec)!);
let lastValidatedZoneKey = '';
let pendingZoneWarp: { zoneId: string; x: number; y: number; until: number } | null = null;
const world = ref<HTMLElement | null>(null);
const cameraPanning = ref(false);
const focusPoint = { x: 50, y: 50 };
let camera: SceneCameraState = computeSceneCamera({
  viewportW: typeof window === 'object' ? window.innerWidth : 1280,
  viewportH: typeof window === 'object' ? window.innerHeight : 720,
  expanded: false,
  focusX: 50,
  focusY: 50,
  fov: prefs.sceneFov,
  dpr: typeof window === 'object' ? window.devicePixelRatio : 1,
});
watch(
  [() => background.visible, () => background.selected],
  ([vis, sel]) => {
    if (typeof document !== 'undefined') document.body.dataset.lobbyBg = vis ? sel : 'default';
  },
  { immediate: true },
);
const readCamera = () => camera;
let stageObserver: ResizeObserver | null = null;
let cachedViewport = { width: 0, height: 0 };
let appliedWorldW = 0,
  appliedWorldH = 0;
function measureViewport() {
  const host = stage.value;
  if (!host) return;
  const rect = host.getBoundingClientRect();
  if (rect.width && rect.height) {
    cachedViewport.width = rect.width;
    cachedViewport.height = rect.height;
  }
}
function applyCamera(remeasure = false) {
  const host = stage.value,
    element = world.value;
  if (!host || !element) return;
  if (remeasure || !cachedViewport.width || !cachedViewport.height) measureViewport();
  if (!cachedViewport.width || !cachedViewport.height) return;
  camera = computeSceneCamera({
    viewportW: cachedViewport.width,
    viewportH: cachedViewport.height,
    expanded: expanded.value,
    continent: isContinent.value,
    worldW: isContinent.value ? zonesSpec.world.width : undefined,
    worldH: isContinent.value ? zonesSpec.world.height : undefined,
    clampBounds: isContinent.value,
    focusX: focusPoint.x,
    focusY: focusPoint.y,
    fov: prefs.sceneFov,
    dpr: window.devicePixelRatio || 1,
  });
  cameraPanning.value = camera.panning;
  if (appliedWorldW !== camera.worldW || appliedWorldH !== camera.worldH) {
    appliedWorldW = camera.worldW;
    appliedWorldH = camera.worldH;
    element.style.width = `${camera.worldW}px`;
    element.style.height = `${camera.worldH}px`;
  }
  applyWorldTransform();
}
// Trauma-based directional camera micro-shake + ultimate zoom punch (pure GPU transform, 0 layout!)
let camTrauma = 0,
  camKickX = 0,
  camKickY = 0,
  camZoomPunch = 0,
  camShakeFrame = 0,
  camShakeLast = 0;
function applyWorldTransform() {
  const element = world.value;
  if (!element) return;
  if (camTrauma <= 0.002 && camZoomPunch <= 0.0005) {
    element.style.transform = worldTransformCss(camera);
    return;
  }
  const mag = camTrauma * camTrauma * 12;
  const ox = ((Math.random() * 2 - 1) * mag + camKickX * camTrauma * 7) / (camera.scale || 1);
  const oy = ((Math.random() * 2 - 1) * mag + camKickY * camTrauma * 7) / (camera.scale || 1);
  const s = camera.scale * (1 + camZoomPunch);
  element.style.transform = `scale(${s.toFixed(5)}) translate3d(${(-camera.camX + ox).toFixed(2)}px, ${(-camera.camY + oy).toFixed(2)}px, 0)`;
}
function tickCameraShake(ts: number) {
  camShakeFrame = 0;
  const dt = camShakeLast ? Math.min(0.05, Math.max(0.004, (ts - camShakeLast) / 1000)) : 0.016;
  camShakeLast = ts;
  camTrauma = Math.max(0, camTrauma - dt * 3.4);
  camZoomPunch = Math.max(0, camZoomPunch - dt * 0.24);
  applyWorldTransform();
  if (camTrauma > 0.002 || camZoomPunch > 0.0005) {
    camShakeFrame = requestAnimationFrame(tickCameraShake);
  } else {
    camShakeLast = 0;
  }
}
function handleCombatImpact(payload: {
  tier: number;
  blocked: boolean;
  dirX: number;
  dirY: number;
}) {
  if (prefs.motion?.enabled === false || prefs.motion?.reduced === true || payload.blocked) return;
  const add = payload.tier >= 2 ? 0.72 : payload.tier === 1 ? 0.42 : 0.22;
  camTrauma = Math.min(1, camTrauma + add);
  camKickX = payload.dirX || 0;
  camKickY = payload.dirY || 0;
  if (payload.tier >= 2) camZoomPunch = Math.max(camZoomPunch, 0.032);
  else if (payload.tier === 1) camZoomPunch = Math.max(camZoomPunch, 0.012);
  if (!camShakeFrame) {
    camShakeLast = 0;
    camShakeFrame = requestAnimationFrame(tickCameraShake);
  }
}
const onViewportResize = () => applyCamera(true);
function moveCamera(x: number, y: number) {
  focusPoint.x = x;
  focusPoint.y = y;
  applyCamera();
  if (isContinent.value) emit('player-position', { x, y });
}
watch(
  [
    stage,
    world,
    expanded,
    isContinent,
    currentZoneId,
    () => prefs.sceneFov,
    () => lobby.snapshot?.selfId,
  ],
  () => {
    const me = lobby.snapshot?.visitors.find((visitor) => visitor.id === lobby.snapshot?.selfId);
    if (me) {
      const zoneKey = currentZoneId.value + ':' + me.id;
      if (
        isContinent.value &&
        pendingZoneWarp &&
        pendingZoneWarp.zoneId === currentZoneId.value &&
        performance.now() < pendingZoneWarp.until
      ) {
        lastValidatedZoneKey = zoneKey;
        focusPoint.x = pendingZoneWarp.x;
        focusPoint.y = pendingZoneWarp.y;
        emit('player-position', { x: pendingZoneWarp.x, y: pendingZoneWarp.y });
      } else if (
        isContinent.value &&
        lobby.connected &&
        lastValidatedZoneKey !== zoneKey &&
        !isWalkableInZone(me.x, me.y, activeZone.value)
      ) {
        lastValidatedZoneKey = zoneKey;
        const sp = activeZone.value.spawn;
        focusPoint.x = sp.xPct;
        focusPoint.y = sp.yPct;
        emit('player-position', { x: sp.xPct, y: sp.yPct });
        lobby.move({ x: sp.xPct, y: sp.yPct, zoneWarp: true });
      } else {
        if (isContinent.value) lastValidatedZoneKey = zoneKey;
        focusPoint.x = me.x;
        focusPoint.y = me.y;
        if (isContinent.value) emit('player-position', { x: me.x, y: me.y });
      }
    } else if (isContinent.value) {
      focusPoint.x = activeZone.value.spawn.xPct;
      focusPoint.y = activeZone.value.spawn.yPct;
    }
    applyCamera();
  },
  { flush: 'post' },
);
const sceneEnabled = computed(() => lobby.connected && (!inMatch.value || props.arenaPage));
const ownVisitor = computed(() =>
  lobby.snapshot?.visitors.find((visitor) => visitor.id === lobby.snapshot?.selfId),
);
function crossEdge(edge: SceneEdge) {
  focusFromPointer(stage.value);
  lobby.crossEdge(edge);
}
const sceneSnapshot = computed(() => {
  const snapshot = lobby.snapshot;
  if (!snapshot) return null;
  const match = snapshot.arena?.match;
  const contestants = new Set(
    match?.phase === 'running' ? match.players.filter((p) => !p.forfeited).map((p) => p.id) : [],
  );
  const visible = (id: string) =>
    id === snapshot.selfId ||
    snapshot.visitors.some((v) => v.id === id && v.bossId) ||
    contestants.has(id) === !!props.arenaPage;
  return {
    ...snapshot,
    visitors: snapshot.visitors.filter((v) => visible(v.id)),
    attacks: snapshot.attacks.filter((a) => visible(a.fromId) && visible(a.toId)),
  };
});
const detailedBosses = computed(() => {
  const scene = sceneSnapshot.value;
  const rendered = (scene?.visitors ?? []).filter(
    (visitor) => visitor.bossId && visitor.health && !visitor.bossParts?.length,
  );
  if (rendered.length <= 3) return new Set(rendered.map((visitor) => visitor.id));
  // Layered poses carry the rendering cost. Keep the player's own Boss in this budget.
  const own = rendered.find((visitor) => visitor.id === scene?.selfId);
  const priority = own ? [own, ...rendered.filter((visitor) => visitor !== own)] : rendered;
  return new Set(priority.slice(0, 2).map((visitor) => visitor.id));
});
const controls = useSceneControls({
  teleportCost: sceneRules.energy.lobbyTeleportCost,
  context: () =>
    [
      lobby.snapshot?.selfId,
      lobby.snapshot?.arena?.match?.id,
      lobby.snapshot?.visitors.find((v) => v.id === lobby.snapshot?.selfId)?.bossId,
    ].join(':'),
  enabled: () => sceneEnabled.value && !props.arenaWarmup,
  snapshot: () => lobby.snapshot,
  send: async (action, direction) => {
    if (action === 'q' || action === 'w' || action === 'e' || action === 'r')
      return lobby.attack(action, attackAim);
    if (action === 'c') {
      closeDialogs();
      return lobby.teleport();
    }
    const [dx, dy] = direction || sceneDirections[action];
    if (isContinent.value) {
      const resolved = resolveZoneStep(focusPoint.x, focusPoint.y, dx, dy, activeZone.value, 5.4);
      if (!resolved.blocked) lobby.move({ x: resolved.x, y: resolved.y });
      return true;
    }
    lobby.step(dx, dy);
    return true;
  },
});
useSceneKeyMovement({
  enabled: () => sceneEnabled.value && !props.arenaWarmup,
  onMove: (action, direction) => {
    void controls.run(action, direction);
  },
});
const summons = computed(() => visibleSummons(lobby.snapshot));
const sounds = ExpressionSounds?.create();
let attackAim: { x: number; y: number } | undefined;
let disposed = false,
  controller: BarrageController | null = null,
  known: Set<string> | null = null,
  hoverFrame = 0;
watch(
  () => lobby.snapshot,
  (value) => {
    if (value) {
      // Existing visitors are already standing here; only arrivals apparate,
      // including our own character when we first walk in.
      const ids = value.visitors
          .filter((visitor) => !visitor.id.includes(':clone:'))
          .map((visitor) => visitor.id),
        fresh = known
          ? ids.filter((id) => !known!.has(id))
          : ids.filter((id) => id === value.selfId);
      known = new Set(ids);
      if (fresh.length) arrivals.value = new Set([...arrivals.value, ...fresh]);
      if (isContinent.value) {
        const me = value.visitors.find((v) => v.id === value.selfId);
        if (me && !me.moving) {
          focusPoint.x = me.x;
          focusPoint.y = me.y;
          applyCamera();
          emit('player-position', { x: me.x, y: me.y });
        }
      }
    }
    if (!value || !lobby.connected || document.hidden) {
      sounds?.reset();
      return;
    }
    sounds?.update({
      contextId: 'lobby:' + value.selfId,
      serverNow: value.serverNow,
      events: value.visitors.flatMap((visitor) =>
        visitor.emote
          ? [
              {
                id: visitor.emote.id,
                kind: 'expression' as const,
                at: visitor.emote.at,
                sound: visitor.emote.sound,
              },
            ]
          : [],
      ),
    });
  },
);
// Lobby chat messages show as speech bubbles above their characters.
watch(
  [() => lobby.snapshot, () => lobby.connected],
  ([value]) => {
    if (!value) return;
    controller ??=
      MotionPolicy?.createBarrageController((item: BarrageEvent) => lobby.showSpeech(item)) || null;
    if (!lobby.connected) {
      controller?.disconnect();
      return;
    }
    controller?.update({
      ...value,
      code: 'lobby',
      type: 'majority',
      me: value.selfId,
      phase: 'lobby',
      host: false,
      players: [],
    } as never);
  },
  { flush: 'post' },
);
watch(
  () => lobby.connected,
  (value) => {
    if (!value) {
      sounds?.reset();
      closeDialogs();
    }
  },
);
function arrived(id: string) {
  const next = new Set(arrivals.value);
  next.delete(id);
  arrivals.value = next;
}
function closeDialogs() {
  dialog.value?.close();
  chat.value?.close();
}
watch(
  () => lobby.emotePending,
  (pending, previous) => {
    if (previous && !pending) expressionNoticeKey.value++;
  },
  { flush: 'sync' },
);
async function open(trigger: HTMLElement) {
  if (!lobby.connected) return;
  void lobby.loadExpressions();
  opened.value = true;
  await dialog.value?.open(trigger);
}
async function use(expression: string) {
  if (await lobby.emote(expression)) {
    dialog.value?.close();
    await nextTick();
    if (!disposed) selfAvatar()?.focus({ preventScroll: true });
  }
}
function selfAvatar() {
  return stage.value?.querySelector<HTMLButtonElement>('.lobby-avatar.is-self') || null;
}
function paints(style: CSSStyleDeclaration) {
  return (
    !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(style.backgroundColor) ||
    style.backgroundImage !== 'none' ||
    style.boxShadow !== 'none' ||
    (['Top', 'Right', 'Bottom', 'Left'] as const).some(
      (side) =>
        parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none',
    )
  );
}
function overText(element: Element, x: number, y: number) {
  const range = document.createRange();
  return [...element.childNodes].some((node) => {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) return false;
    range.selectNodeContents(node);
    return [...range.getClientRects()].some(
      (rect) => x >= rect.left - 4 && x <= rect.right + 4 && y >= rect.top && y <= rect.bottom,
    );
  });
}
function onFloor(target: EventTarget | null, x: number, y: number) {
  if (target === document.documentElement) return true;
  if (!(target instanceof Element) || target.closest(INTERACTIVE)) return false;
  for (let element: Element | null = target; element; element = element.parentElement) {
    if (element === document.body) return true;
    if (overText(element, x, y) || paints(getComputedStyle(element))) return false;
  }
  return true;
}
function overSelf(x: number, y: number) {
  const box = selfAvatar()?.getBoundingClientRect();
  return !!box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}
function floorPoint(x: number, y: number) {
  const rect = stage.value?.querySelector<HTMLElement>('.lobby-visitors')?.getBoundingClientRect();
  if (!rect) return;
  return clientToWorldPercent(x, y, rect) || undefined;
}
function click(event: MouseEvent) {
  if (
    event.button !== 0 ||
    event.defaultPrevented ||
    !onFloor(event.target, event.clientX, event.clientY)
  )
    return;
  if (getSelection()?.toString()) return;
  const avatar = selfAvatar();
  if (avatar && overSelf(event.clientX, event.clientY)) {
    void open(avatar);
    return;
  }
  const point = floorPoint(event.clientX, event.clientY);
  if (!sceneEnabled.value || !point) return;
  focusFromPointer(stage.value);
  attackAim = point;
  if (isContinent.value) {
    const resolved = resolveZoneMove(
      focusPoint.x,
      focusPoint.y,
      point.x,
      point.y,
      activeZone.value,
    );
    if (!resolved.blocked) lobby.move({ x: resolved.x, y: resolved.y });
    return;
  }
  lobby.move(point);
}
function hover(event: MouseEvent) {
  if (hoverFrame) return;
  const { clientX, clientY, target } = event;
  if (onFloor(target, clientX, clientY) || stage.value?.contains(target as Node))
    attackAim = floorPoint(clientX, clientY);
  hoverFrame = requestAnimationFrame(() => {
    hoverFrame = 0;
    selfHover.value = overSelf(clientX, clientY) && onFloor(target, clientX, clientY);
    document.body.classList.toggle('lobby-self-hover', selfHover.value);
  });
}
function key(event: KeyboardEvent) {
  if (
    !sceneEnabled.value ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    (event.isComposing && !event.code.startsWith('Key') && !event.code.startsWith('Digit')) ||
    document.hidden ||
    (event.target instanceof Element &&
      event.target.closest(
        'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]',
      )) ||
    document.querySelector('dialog[open]')
  )
    return;
  if (
    isContinent.value &&
    props.hasNearbyTarget &&
    (event.code === 'KeyE' ||
      event.code === 'KeyF' ||
      event.key.toLowerCase() === 'e' ||
      event.key.toLowerCase() === 'f')
  ) {
    if (event.repeat) return;
    event.preventDefault();
    emit('interact');
    return;
  }
  const skill = sceneSkillKey(event);
  if (skill) {
    if (event.repeat) return;
    event.preventDefault();
    void controls.run(skill);
  }
}

function visibility() {
  if (document.hidden) {
    sounds?.reset();
    closeDialogs();
  }
}
function profile() {
  closeDialogs();
}
onMounted(() => {
  document.addEventListener('click', click);
  document.addEventListener('keydown', key);
  document.addEventListener('mousemove', hover, { passive: true });
  document.body.classList.add('has-lobby-backdrop');
  document.body.dataset.lobbyBg = background.visible ? background.selected : 'default';
  window.addEventListener('resize', onViewportResize, { passive: true });
  if (typeof ResizeObserver === 'function' && stage.value) {
    stageObserver = new ResizeObserver(onViewportResize);
    stageObserver.observe(stage.value);
  }
  applyCamera(true);
});
document.addEventListener('visibilitychange', visibility);
window.addEventListener('profile-updated', profile);
onBeforeUnmount(() => {
  disposed = true;
  controller?.dispose();
  sounds?.destroy();
  if (hoverFrame) cancelAnimationFrame(hoverFrame);
  if (camShakeFrame) cancelAnimationFrame(camShakeFrame);
  document.body.classList.remove('lobby-self-hover', 'has-lobby-backdrop');
  delete document.body.dataset.lobbyBg;
  document.removeEventListener('click', click);
  document.removeEventListener('keydown', key);
  document.removeEventListener('mousemove', hover);
  window.removeEventListener('resize', onViewportResize);
  stageObserver?.disconnect();
  stageObserver = null;
  document.removeEventListener('visibilitychange', visibility);
  window.removeEventListener('profile-updated', profile);
});
async function openChat() {
  if (lobby.connected) await chat.value?.open();
}
function walkToPercent(x: number, y: number, opts?: { zoneWarp?: boolean; zoneId?: string }) {
  if (!sceneEnabled.value) return;
  const clampedX = Math.max(2, Math.min(98, x));
  const clampedY = Math.max(2, Math.min(98, y));
  const targetZone = opts?.zoneId ? getZoneById(opts.zoneId, zonesSpec) : activeZone.value;
  const target =
    isContinent.value && targetZone
      ? findNearestWalkableInZone(clampedX, clampedY, targetZone)
      : { x: clampedX, y: clampedY };
  if (opts?.zoneWarp) {
    const destZoneId = opts.zoneId || currentZoneId.value;
    const selfId = lobby.snapshot?.selfId || '';
    if (selfId) lastValidatedZoneKey = destZoneId + ':' + selfId;
    pendingZoneWarp = {
      zoneId: destZoneId,
      x: target.x,
      y: target.y,
      until: performance.now() + 900,
    };
    focusPoint.x = target.x;
    focusPoint.y = target.y;
    applyCamera();
    emit('player-position', { x: target.x, y: target.y });
  }
  lobby.move({ x: target.x, y: target.y, ...(opts?.zoneWarp ? { zoneWarp: true } : {}) });
}
defineExpose({
  openChat,
  readCamera,
  walkToPercent,
  renderMinimapFrame: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state?: {
      visitors?: { id: string; x: number; y: number }[];
      selfId?: string;
      activeRoomsByType?: Record<string, number>;
    },
  ) => continentCanvas.value?.renderMinimapFrame(ctx, w, h, camera, state),
});
</script>
<template>
  <div class="scene-hud-layer">
    <SceneOnlinePlayers
      :enabled="sceneEnabled && !!ownVisitor"
      :stage="stage"
      :self-id="sceneSnapshot?.selfId"
      :players="
        (sceneSnapshot?.visitors || []).filter(
          (visitor) =>
            !visitor.id.includes(':clone:') &&
            !visitor.id.startsWith('scene-bot:') &&
            (!visitor.bossId || visitor.controlledBoss),
        )
      "
    />
    <SceneEdgeControls
      :visitor="ownVisitor"
      :enabled="sceneEnabled && !arenaWarmup && !expanded && !isContinent"
      :server-now="lobby.snapshot?.serverNow || 0"
      :busy="controls.disabled('up')"
      @cross="crossEdge"
    />
    <BossHealthHud
      :visitors="sceneSnapshot?.visitors || []"
      :connected="sceneEnabled"
      :self-id="sceneSnapshot?.selfId"
    />
    <MobileSceneControls
      :controls="controls"
      :enabled="sceneEnabled"
      :battle="
        battlePlaying ||
        !!props.trainingLoadout ||
        !!lobby.snapshot?.visitors.find((v) => v.id === lobby.snapshot?.selfId)?.controlledBoss
      "
      :disable-teleport="
        !!lobby.snapshot?.visitors.find((v) => v.id === lobby.snapshot?.selfId)?.controlledBoss
      "
      :locked-loadout="
        lobby.snapshot?.visitors.find((v) => v.id === lobby.snapshot?.selfId)?.bossLoadout ||
        props.trainingLoadout ||
        (battlePlaying
          ? lobby.snapshot?.arena?.match?.players.find((p) => p.id === lobby.snapshot?.selfId)
              ?.loadout
          : undefined)
      "
      :message="
        (lobby.attackStatus === '已向最近玩家發射特效' ? '' : lobby.attackStatus) ||
        lobby.presenceStatus
      "
    />
  </div>
  <Teleport to="body"
    ><div
      ref="stage"
      class="lobby-backdrop"
      :data-background="background.visible ? background.selected : 'default'"
      :class="{
        'is-self-hover': selfHover,
        'arena-expanded-stage': expanded,
        'is-continent-stage': isContinent,
      }"
      tabindex="0"
      :aria-label="
        battlePlaying
          ? '戰鬥競技場：WASD 或點地面移動，1 2 3 4 施放招式，C 瞬移'
          : '好友大廳：WASD、點擊空白處或拖曳搖桿移動，1 2 3 4 施放招式，點自己的角色發表情'
      "
      :aria-keyshortcuts="
        lobby.snapshot?.visitors.some((v) => v.id === lobby.snapshot?.selfId && v.controlledBoss)
          ? 'W A S D 1 2 3 4 Alt Tab'
          : 'W A S D 1 2 3 4 C Alt Tab'
      "
      data-ping-anchor="lobby-stage"
      :aria-busy="!lobby.connected"
      ><WorldContinentCanvas
        v-if="isContinent"
        ref="continentCanvas"
        :spec="zonesSpec"
        :zone-id="currentZoneId"
        :read-camera="readCamera"
        :active-rooms-by-type="props.activeRoomsByType || emptyRooms" /><div
        ref="world"
        class="arena-camera-world"
        :class="{ 'is-expanded': expanded, 'is-continent': isContinent }"
      >
        <BossArrivalNotice
          :arrivals="sceneSnapshot?.bossArrivals || []"
          :bots="sceneSnapshot?.botArrivals || []"
          :now="sceneSnapshot?.serverNow || 0"
          :connected="lobby.connected" />
        <LobbyAttackLayer
          :snapshot="sceneSnapshot"
          :arena="props.arenaPage"
          :read-camera="readCamera"
          :connected="lobby.connected"
          @impact="handleCombatImpact" /><LobbyBackgroundArt
          v-if="background.visible && !isContinent"
          :id="background.selected" /><div class="lobby-visitors"
          ><div v-if="expanded" class="arena-map-boundary" aria-hidden="true"></div>
          <div
            v-for="portal in lobby.snapshot?.arena?.portals || []"
            :key="portal.id"
            class="arena-wormhole"
            :data-pair="portal.id === 'east' || portal.id === 'west' ? 'lateral' : 'vertical'"
            :style="{
              left: portal.x + '%',
              top: portal.y + '%',
              width: 2 * (lobby.snapshot?.arena?.portalRadius || 2) + '%',
              height: 2 * (lobby.snapshot?.arena?.portalRadius || 2) + '%',
            }"
            :aria-label="arenaPortalLabels[portal.id] + '側蟲洞'"
          ></div>
          <div v-if="battlePlaying" class="arena-bushes" aria-label="可遮蔽敵方視野的草叢">
            <svg
              v-for="bush in lobby.snapshot?.arena?.bushes || []"
              :key="bush.id"
              class="arena-bush"
              viewBox="0 0 120 70"
              preserveAspectRatio="none"
              :style="{
                left: bush.x + '%',
                top: bush.y + '%',
                width: bush.width + '%',
                height: bush.height + '%',
                clipPath: bushClip(bush),
              }"
            >
              <ellipse class="arena-bush-shadow" cx="60" cy="56" rx="57" ry="12" />
              <polygon class="arena-bush-understory" :points="bushOutline(bush)" />
              <g
                v-for="leaf in 18"
                :key="leaf"
                :transform="
                  'translate(' +
                  (9 + ((leaf * 31) % 101)) +
                  ' ' +
                  (16 + ((leaf * 17) % 40)) +
                  ') rotate(' +
                  (((leaf * 37) % 110) - 55) +
                  ')'
                "
              >
                <path
                  class="arena-bush-leaf"
                  :class="{ 'is-light': leaf % 3 === 0 }"
                  d="M0 13Q-12 0 0-12Q12 0 0 13Z"
                />
                <path class="arena-bush-vein" d="M0 10V-7" />
              </g>
            </svg> </div
          ><SceneHazards
            v-if="battlePlaying"
            :zones="lobby.snapshot?.arena?.hazards || []" /><ScenePickups
            :items="lobby.snapshot?.arena?.pickups || []" /><BossPassiveFields
            :visitors="sceneSnapshot?.visitors || []"
            :connected="lobby.connected" /><SceneCovers
            v-if="battlePlaying"
            :covers="lobby.snapshot?.arena?.covers || []" /><SceneFragments
            :visitors="sceneSnapshot?.visitors || []" /><SceneSealCards
            :visitors="sceneSnapshot?.visitors || []" /><SceneMines
            :mines="sceneSnapshot?.mines || []" /><LobbyVisitor
            v-for="visitor in sceneSnapshot?.visitors || []"
            :key="visitor.id"
            v-show="!visitor.bossParts?.length"
            :visitor="visitor"
            :detailed-boss-pose="detailedBosses.has(visitor.id)"
            :show-summon="summons.has(visitor.id)"
            :team="
              battlePlaying
                ? lobby.snapshot?.arena?.teams.find((p) => p.id === visitor.id.split(':clone:')[0])
                    ?.team
                : undefined
            "
            :message="lobby.speeches[visitor.id]"
            :self="visitor.id === lobby.snapshot?.selfId"
            :follow-camera="
              (isContinent || expanded || cameraPanning) && visitor.id === lobby.snapshot?.selfId
            "
            @position="moveCamera"
            :reset="lobby.positionReset"
            :snapshot-age-ms="lobby.snapshotAgeMs"
            :server-now="sceneSnapshot?.serverNow"
            :open="opened"
            :connected="lobby.connected"
            :arrive="arrivals.has(visitor.id)"
            @select="open"
            @arrived="arrived(visitor.id)" /></div></div></div
    ><div v-if="lobby.presenceStatus && !props.arenaPage" class="vue-lobby-presence"
      ><StatusSlot
        :message="lobby.presenceStatus"
        persistent
        :error="!lobby.connected && !!lobby.snapshot" /><UiButton
        icon="refresh"
        icon-only
        label="重新連接大廳"
        :disabled="lobby.connected"
        @click="lobby.sync()" /></div
  ></Teleport>
  <!-- Background mode hides and inerts the lobby page, so the dialogs live on body. -->
  <Teleport to="body"
    ><UiDialog
      ref="dialog"
      class="vue-approved-lobby-expressions"
      title="角色表情"
      compact
      @closing="opened = false"
      @closed="opened = false"
      ><div class="vue-lobby-expression-body"
        ><p class="vue-lobby-expression-intro">使用目前角色的表情；聲音依照你的音效設定播放。</p
        ><div class="vue-lobby-expressions" :aria-busy="lobby.expressionsLoading"
          ><p v-if="lobby.expressionsLoading">正在載入表情…</p
          ><p v-else-if="!lobby.expressions.length">{{
            lobby.expressionStatus || '這個角色尚無表情，可到「我的角色」新增。'
          }}</p
          ><UiChoiceCard
            v-for="expression in lobby.expressions"
            :key="expression.expression"
            :label="expression.label"
            action
            :disabled="lobby.emotePending || !lobby.connected"
            @click="use(expression.expression)"
            ><img :src="sizedImage(expression.image, 128)" alt="" /></UiChoiceCard></div
        ><StatusSlot
          :message="lobby.emotePending ? '正在送出表情…' : lobby.expressionStatus"
          :notice-key="expressionNoticeKey"
          :persistent="lobby.emotePending"
          :error="!!lobby.expressionStatus" /></div
    ></UiDialog>
    <UiDialog ref="chat" title="對話" compact><LobbyBarrage @sent="chat?.close()" /></UiDialog
  ></Teleport>
</template>
