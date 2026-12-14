<script setup lang="ts">
import MotionPolicy from '../../engines/motion-policy.js';
import BossPuppet from '../../components/BossPuppet.vue';
import BearCompanion from '../../components/BearCompanion.vue';
import BarrageFrames from '../../engines/barrage-frames.js';

import SceneHealth from '../../components/SceneHealth.vue';
import SceneWalkRibbon from '../../components/SceneWalkRibbon.vue';
import SceneCosmeticArt from '../../components/SceneCosmeticArt.vue';
import { cosmetic } from '../../contracts/scene-cosmetics';
import SceneTitleArt from '../../components/SceneTitleArt.vue';
import SceneWingArt from '../../components/SceneWingArt.vue';
import SceneMountArt from '../../components/SceneMountArt.vue';
import SceneNameplate from '../../components/SceneNameplate.vue';
import { motionAllowed, watchMotionCancellation } from '../../services/motion-lifetime.js';
import SummonArtwork from '../../components/SummonArtwork.vue';
import { sceneWalkWithSpeed } from '../../engines/scene-path.js';
import { interpolateSceneVisitor } from '../../services/scene-interpolation';
import { sceneCorrection, reconcileScenePosition } from '../../services/scene-reconciliation.js';
import { sizedImage } from '../../services/image-size';
import { scenePortrait as vScenePortrait } from '../../services/scene-portrait';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import type { LobbyVisitor } from '../../contracts/lobby';
import { playKnockback } from '../../services/scene-knockback';
import type { BarrageEvent } from '../../contracts/social';
import { usePreferencesStore } from '../../stores/preferences';
import { apparate, entranceDuration } from './apparition';
const NAME_LIMIT = 10;
const identityLabels = { original: '本體', clone: '分身', disguise: '偽裝中' };
const props = withDefaults(
    defineProps<{
      visitor: LobbyVisitor;
      team?: string;
      message?: BarrageEvent;
      self: boolean;
      reset: number;
      open: boolean;
      connected: boolean;
      serverNow?: number;
      snapshotAgeMs?: number;
      arrive?: boolean;
      followCamera?: boolean;
      showSummon?: boolean;
      detailedBossPose?: boolean;
    }>(),
    { detailedBossPose: true },
  ),
  emit = defineEmits<{
    select: [element: HTMLElement];
    arrived: [];
    position: [x: number, y: number];
  }>();
const node = ref<HTMLElement | null>(null),
  speech = ref<HTMLElement | null>(null),
  left = ref(props.visitor.x),
  top = ref(props.visitor.y),
  duration = ref(0),
  placing = ref(true),
  bubbleLeft = ref('50%'),
  messageLeft = ref('0px'),
  messageTop = ref('0px'),
  messageOnscreen = ref(true),
  tailShift = ref('0px'),
  bubbleBelow = ref(false),
  bubbleHeight = ref('180px'),
  ornate = ref(false);
watch(
  [left, top, () => props.followCamera],
  ([x, y, follow]) => {
    if (follow) emit('position', x, y);
  },
  { immediate: true, flush: 'post' },
);
const shortName = computed(() => {
  if (props.visitor.bossId) return props.visitor.name;
  const chars = [...props.visitor.name];
  return chars.length > NAME_LIMIT ? chars.slice(0, NAME_LIMIT).join('') + '…' : props.visitor.name;
});
const prefs = usePreferencesStore(),
  hasSpeech = computed(() => !!props.message || !!props.visitor.emote),
  still = computed(() => prefs.motion?.enabled === false || prefs.motion?.reduced === true);
const outfit = computed(() => cosmetic(props.visitor.cosmetics?.outfit));
const wing = computed(() =>
  outfit.value?.art === 'back-wings' && (!props.visitor.bossId || props.visitor.bossDisguised)
    ? outfit.value
    : undefined,
);
const mount = computed(() =>
  props.visitor.bossId && !props.visitor.bossDisguised
    ? undefined
    : cosmetic(props.visitor.cosmetics?.mount),
);
const avatarImage = computed(() =>
  sizedImage(props.visitor.emote?.image || props.visitor.image, 128),
);
const title = computed(() => cosmetic(props.visitor.cosmetics?.title));
const nameStyle = computed(() => cosmetic(props.visitor.cosmetics?.name));
const trailParent = computed(() => node.value?.parentElement);
const trail = ref<
  { id: number; x: number; y: number; endX: number; endY: number; angle: number }[]
>([]);
const mountedTrailScale = computed(() =>
  props.visitor.cosmetics?.mount && !props.visitor.controlledBoss ? 1.4 : 1,
);
const trailSize = ref({ width: 0, height: 0 });
const walkingArt = computed(() => cosmetic(props.visitor.cosmetics?.trail));
const trailDesign = computed(() => walkingArt.value?.variantOf || walkingArt.value?.id);
const ribbonTrail = computed(() => trailDesign.value === 'trail-rainbow');
const orientedTrail = computed(() =>
  ['trail-galaxy', 'trail-dragon-spine'].includes(trailDesign.value || ''),
);
let trailFrom: { x: number; y: number; time: number } | null = null;
let trailSerial = 0;
let stopTrailMotion: (() => void) | undefined;
function clearTrail() {
  trail.value = [];
  trailFrom = null;
  stopTrailMotion?.();
  stopTrailMotion = undefined;
}
watch(
  [
    () => props.visitor.teleportId,
    () => props.visitor.wrapId,
    () => props.visitor.cosmetics?.trail,
    () => props.visitor.cosmetics?.mount,
    () => props.visitor.cosmetics?.title,
    () => props.visitor.health === 0,
    () => props.reset,
    () => props.connected,
    still,
  ],
  clearTrail,
  { flush: 'sync' },
);
watch([left, top], ([x, y]) => {
  const visitor = props.visitor;
  if (
    !visitor.cosmetics?.trail ||
    !visitor.cosmeticWalk ||
    !visitor.moving ||
    visitor.health === 0 ||
    visitor.knockback ||
    visitor.passage ||
    visitor.bossId ||
    !props.connected ||
    still.value ||
    placing.value ||
    !motionAllowed()
  ) {
    trailFrom = null;
    return;
  }
  const time = performance.now();
  if (!trailFrom || Math.hypot(trailFrom.x - x, trailFrom.y - y) > 10) {
    trailFrom = { x, y, time };
    return;
  }
  if (time - trailFrom.time < 175 || Math.hypot(trailFrom.x - x, trailFrom.y - y) < 0.7) return;
  const parent = trailParent.value;
  if (!parent?.clientWidth || !parent.clientHeight) return;
  const width = parent.clientWidth;
  const height = parent.clientHeight;
  if (trailSize.value.width !== width || trailSize.value.height !== height)
    trailSize.value = { width, height };
  const angle = Math.atan2((y - trailFrom.y) * height, (x - trailFrom.x) * width);
  // Avoid per-step getBoundingClientRect() layout flushes; use element offsetHeight cleanly.
  const halfH = (node.value?.offsetHeight || 72) * 0.5;
  const offsetY = Math.max(0, ((halfH + 9) / height) * 100);
  const trailY = (value: number) => Math.min(value + offsetY, 100 - (12 / height) * 100);
  trail.value = [
    ...trail.value.slice(-2),
    { id: ++trailSerial, x: trailFrom.x, y: trailY(trailFrom.y), endX: x, endY: trailY(y), angle },
  ];
  trailFrom = { x, y, time };
  stopTrailMotion ??= watchMotionCancellation(clearTrail);
});
function removeTrail(id: number) {
  trail.value = trail.value.filter((point) => point.id !== id);
  if (trail.value.length) return;
  stopTrailMotion?.();
  stopTrailMotion = undefined;
}
onBeforeUnmount(clearTrail);
let disposed = false,
  revision = 0,
  frame = 0,
  observer: ResizeObserver | null = null,
  stopArrival: (() => void) | null = null;
let stopKnockback: (() => void) | null = null;
const guard = ref<'full' | 'residual' | null>(null);
const guardSweep = ref<SVGGElement | null>(null);
let guardTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  [() => props.visitor, () => props.connected],
  ([visitor, connected], _, onCleanup) => {
    const remaining = visitor.guardMs || 0;
    const full = Math.min(visitor.guardFullMs || 0, remaining);
    if (!connected || !visitor.health || remaining <= 0) {
      guard.value = null;
      return;
    }
    const started = performance.now();
    const refresh = () => {
      const elapsed = performance.now() - started;
      guard.value = elapsed < full ? 'full' : elapsed < remaining ? 'residual' : null;
      if (guard.value)
        guardTimer = setTimeout(
          refresh,
          Math.ceil((guard.value === 'full' ? full : remaining) - elapsed),
        );
    };
    onCleanup(() => clearTimeout(guardTimer));
    refresh();
  },
  { immediate: true },
);
watch(guardSweep, (sweep, _, onCleanup) => {
  if (!sweep || still.value) return;
  const animation = MotionPolicy?.animate(
    sweep,
    [
      { transform: 'rotate(0deg)', opacity: 0 },
      { opacity: 1, offset: 0.18 },
      { transform: 'rotate(145deg)', opacity: 0 },
    ],
    { duration: 620, easing: 'ease-out' },
  );
  if (animation) onCleanup(() => animation.cancel());
});
watch(
  () => props.visitor.knockback?.id,
  async (id) => {
    if (!id) return;
    stopKnockback?.();
    stopKnockback = null;
    if (still.value || !props.connected) return;
    await nextTick();
    if (
      !disposed &&
      node.value &&
      props.visitor.knockback?.id === id &&
      !still.value &&
      props.connected
    )
      stopKnockback = playKnockback(node.value, props.visitor);
  },
);
watch(
  [
    still,
    () => props.connected,
    () => props.visitor.moveId,
    () => props.visitor.teleportId,
    () => props.visitor.health === 0,
  ],
  () => {
    stopKnockback?.();
    stopKnockback = null;
  },
);
watch(
  [() => props.arrive, () => props.visitor.teleportId, () => props.visitor.health === 0],
  async ([value, id, dead], previous) => {
    if (props.visitor.bossId || dead) {
      stopArrival?.();
      emit('arrived');
      return;
    }
    if (!value && !(previous && id > 0 && id !== previous[1])) return;
    await nextTick();
    const layer = node.value?.closest<HTMLElement>('.lobby-backdrop');
    if (
      disposed ||
      !node.value ||
      !layer ||
      props.visitor.health === 0 ||
      still.value ||
      document.hidden ||
      !MotionPolicy?.allowsMotion()
    ) {
      emit('arrived');
      return;
    }
    stopArrival?.();
    stopArrival = apparate(node.value, layer, props.visitor.entrance);
    setTimeout(() => !disposed && emit('arrived'), entranceDuration(props.visitor.entrance) + 50);
  },
  { immediate: true },
);
function positionBubble() {
  if (!node.value || !speech.value) return;
  const stage = node.value.closest('.lobby-backdrop')?.getBoundingClientRect(),
    box = node.value.getBoundingClientRect(),
    half = speech.value.offsetWidth / 2;
  if (!stage) return;
  if (props.message) {
    const width = stage.width;
    const center = box.left + box.width / 2;
    const safe = Math.max(half + 16, Math.min(width - half - 16, center - stage.left));
    const above = box.top - stage.top - 24,
      below = stage.bottom - box.bottom - 24;
    bubbleBelow.value = speech.value.scrollHeight > above && below > above;
    bubbleHeight.value = Math.max(60, bubbleBelow.value ? below : above) + 'px';
    messageLeft.value = safe + 'px';
    messageTop.value =
      (bubbleBelow.value ? box.bottom - stage.top + 18 : box.top - stage.top - 18) + 'px';
    messageOnscreen.value = box.bottom > stage.top && box.top < stage.bottom;
    tailShift.value = center - stage.left - safe + 'px';
    return;
  }
  const center = box.left + box.width / 2,
    safe = Math.max(stage.left + half + 8, Math.min(stage.right - half - 8, center));
  bubbleLeft.value = `calc(50% + ${safe - center}px)`;
  tailShift.value = center - safe + 'px';
  const above = box.top - stage.top - 12,
    below = stage.bottom - box.bottom - 12;
  bubbleBelow.value = speech.value.scrollHeight > above && below > above;
  bubbleHeight.value = Math.max(60, bubbleBelow.value ? below : above) + 'px';
}
watch(
  () => props.message?.id,
  async () => {
    await nextTick();
    if (disposed || !props.message || !speech.value) return;
    speech.value.replaceChildren();
    if (BarrageFrames)
      BarrageFrames.decorate(
        speech.value,
        props.message.frame,
        props.message.name,
        props.message.message,
      );
    else speech.value.textContent = props.message.message;
    const pointer = document.createElement('span');
    pointer.className = 'lobby-chat-pointer';
    pointer.setAttribute('aria-hidden', 'true');
    speech.value.append(pointer);
    ornate.value = speech.value.classList.contains('barrage-frame-ornate');
    await nextTick();
    positionBubble();
    transition();
  },
  { immediate: true, flush: 'post' },
);
let moveFrame = 0;
let moveIdentity: { reset: number; teleport: number; dead: boolean } | null = null;
const wrap = (value: number) => ((value % 100) + 100) % 100;
watch(
  [() => props.visitor, () => props.reset, () => props.connected, still],
  async () => {
    if (moveFrame) cancelAnimationFrame(moveFrame);
    const epoch = ++revision,
      visitor = props.visitor;
    const previous = moveIdentity;
    moveIdentity = { reset: props.reset, teleport: visitor.teleportId, dead: visitor.health === 0 };
    duration.value = 0;
    if (!props.connected || document.hidden) {
      placing.value = false;
      return;
    }
    const age = Math.max(0, Math.min(500, props.snapshotAgeMs || 0));
    const predict = (elapsed: number) => {
      if (still.value || !visitor.moving || !visitor.remainingMs)
        return { x: visitor.x, y: visitor.y, remainingMs: 0 };
      return (visitor.archetype ||
        visitor.pickupEffects?.speedUntil ||
        visitor.bossId ||
        visitor.bossBlessingMs) &&
        !visitor.passage
        ? interpolateSceneVisitor(visitor, elapsed + age)
        : sceneWalkWithSpeed(
            visitor,
            { x: visitor.targetX, y: visitor.targetY },
            elapsed + age,
            visitor.passage,
            {
              ...visitor,
              speed: visitor.mountSpeedMultiplier ?? 1 + (mount.value?.speedPercent || 0) / 100,
            },
          );
    };
    const correction = sceneCorrection(
      { x: left.value, y: top.value },
      predict(0),
      !!previous &&
        previous.reset === props.reset &&
        previous.teleport === visitor.teleportId &&
        !previous.dead &&
        visitor.health !== 0 &&
        !still.value &&
        !visitor.passage &&
        !visitor.knockback &&
        (visitor.immobileUntil || 0) <= (props.serverNow || 0),
    );
    if (!correction) {
      placing.value = true;
      const position = predict(0);
      left.value = wrap(position.x);
      top.value = wrap(position.y);
      await nextTick();
      if (disposed || epoch !== revision) return;
    }
    placing.value = false;
    if (!correction && predict(0).remainingMs <= 0) return;
    const started = performance.now();
    const tick = (time: number) => {
      moveFrame = 0;
      if (disposed || epoch !== revision || document.hidden || !props.connected) return;
      const elapsed = time - started;
      const position = reconcileScenePosition(predict(elapsed), correction, elapsed);
      left.value = wrap(position.x);
      top.value = wrap(position.y);
      if (hasSpeech.value) positionBubble();
      if (position.remainingMs > 0 || (correction && elapsed < 160))
        moveFrame = requestAnimationFrame(tick);
    };
    moveFrame = requestAnimationFrame(tick);
  },
  { immediate: true },
);
watch(
  [
    () => props.visitor.x,
    () => props.visitor.y,
    () => props.visitor.emote?.id,
    () => props.message?.id,
  ],
  async () => {
    await nextTick();
    if (!disposed) {
      positionBubble();
      if (!observer && node.value) {
        observer = new ResizeObserver(positionBubble);
        const stage = node.value.closest('.lobby-backdrop');
        if (stage) observer.observe(stage);
      }
    }
  },
  { immediate: true },
);
function transition() {
  if (frame) cancelAnimationFrame(frame);
  const epoch = revision;
  const tick = () => {
    frame = 0;
    if (disposed || document.hidden || !props.connected || epoch !== revision || !hasSpeech.value)
      return;
    positionBubble();
    frame = requestAnimationFrame(tick);
  };
  if (hasSpeech.value && props.connected && !document.hidden) frame = requestAnimationFrame(tick);
}
onBeforeUnmount(() => {
  disposed = true;
  stopKnockback?.();
  revision++;
  if (moveFrame) cancelAnimationFrame(moveFrame);
  observer?.disconnect();
  stopArrival?.();
  if (frame) cancelAnimationFrame(frame);
  window.removeEventListener('scroll', positionBubble, true);
  window.removeEventListener('resize', positionBubble);
});
window.addEventListener('scroll', positionBubble, true);
window.addEventListener('resize', positionBubble);
</script>
<template>
  <component
    :is="self ? 'button' : 'div'"
    ref="node"
    :type="self ? 'button' : undefined"
    class="lobby-avatar"
    :class="{
      'is-self': self,
      'is-placing': placing || still || !connected,
      'is-moving': visitor.moving && connected && !still,
      'facing-left': visitor.facing === 'left',
      'is-emoting': visitor.emote && !still,
      'has-scene-title': !!title && visitor.health !== 0,
      'has-royal-title': title?.id === 'title-citizen' && visitor.health !== 0,
    }"
    :style="{
      left: left + '%',
      top: top + '%',
      zIndex: (hasSpeech ? 200 : 0) + Math.round(visitor.y),
      '--lobby-move-duration': duration + 'ms',
    }"
    :data-ping-player="visitor.id"
    :data-arena-team="team"
    :data-scene-boss="visitor.bossId || undefined"
    :data-arena-concealed="visitor.concealed || undefined"
    :aria-label="
      self
        ? visitor.name +
          (visitor.controlledBoss
            ? '（你），點一下發表情，WASD 移動，1、2、3、4 施放 Boss 招式'
            : '（你），點一下發表情，WASD 移動，1～3 普通招式、4 鍵施放大招、C 鍵瞬移')
        : undefined
    "
    :aria-haspopup="self ? 'dialog' : undefined"
    :aria-expanded="self ? open : undefined"
    :disabled="self && !connected ? true : undefined"
    @click.stop="self && node && emit('select', node)"
    @transitionrun="transition"
  >
    <Teleport to=".lobby-backdrop"
      ><div
        v-if="message"
        :key="message.id"
        ref="speech"
        class="lobby-chat-bubble game-barrage game-barrage-framed"
        :data-speaker-id="visitor.id"
        role="status"
        :class="{ 'is-below': bubbleBelow, 'barrage-frame-ornate': ornate }"
        :style="{
          left: messageLeft,
          top: messageTop,
          visibility: messageOnscreen ? undefined : 'hidden',
          '--speech-height': bubbleHeight,
          '--tail-shift': tailShift,
          transform: bubbleBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
        }"
        @click.stop
    /></Teleport>
    <div
      v-if="!message && visitor.emote"
      :key="visitor.emote.id"
      ref="speech"
      class="lobby-speech"
      :style="{ left: bubbleLeft, transform: 'translateX(-50%)' }"
      >{{ visitor.emote.label }}</div
    >
    <div
      v-if="visitor.dotPulse"
      :key="visitor.dotPulse.id"
      :class="{ 'is-weak': visitor.dotPulse.weakened }"
      class="scene-dot-number"
      aria-hidden="true"
      >{{
        visitor.dotPulse.damage.toLocaleString() + (visitor.dotPulse.weakened ? ' (WEAK)' : '')
      }}</div
    >
    <div v-show="visitor.health !== 0" class="scene-avatar-portrait">
      <SceneMountArt
        v-if="mount && visitor.health !== 0"
        :id="mount.id"
        :facing="visitor.facing"
        scene
        :moving="connected && !still && visitor.moving && visitor.cosmeticWalk"
      >
        <SceneWingArt
          v-if="wing"
          :id="wing.id"
          class="scene-avatar-wings"
          :facing="visitor.facing"
          :moving="visitor.moving"
          :animate="connected && !still"
          scene
        />
        <img
          class="scene-avatar-image scene-mount-avatar"
          :src="avatarImage"
          :style="{ clipPath: visitor.severed ? 'inset(0 0 50% 0)' : undefined }"
          alt=""
          draggable="false"
        />
      </SceneMountArt>
      <SceneCosmeticArt
        v-if="outfit && outfit.art !== 'back-wings'"
        :id="outfit.id"
        class="scene-outfit"
        :class="{ 'scene-outfit-halo': (outfit.variantOf || outfit.id) === 'golden-halo' }"
      />
      <BearCompanion
        v-if="connected && visitor.bearCompanion"
        :index="visitor.bearCompanion.index"
        :last-drain="visitor.bearCompanion.lastDrain"
      />
      <SummonArtwork
        v-if="showSummon && connected && !still && visitor.summon"
        :key="visitor.summon.until"
        :effect="visitor.summon.effect"
        :remaining-ms="visitor.summon.remainingMs"
      />
      <BossPuppet
        v-if="visitor.bossId && !visitor.bossDisguised"
        class="scene-avatar-image"
        :visitor="visitor"
        :src="sizedImage(visitor.image, 256)"
        :pose-enabled="detailedBossPose"
        :active="connected && !still"
        :connected="connected"
        :server-now="serverNow || Date.now()"
      />
      <template v-else-if="!mount">
        <SceneWingArt
          v-if="wing && visitor.health !== 0"
          :id="wing.id"
          class="scene-avatar-wings"
          :facing="visitor.facing"
          :moving="visitor.moving"
          :animate="connected && !still"
          scene
        />
        <img
          v-scene-portrait="visitor.facing === 'left'"
          class="scene-avatar-image"
          :src="avatarImage"
          :style="{ clipPath: visitor.severed ? 'inset(0 0 50% 0)' : undefined }"
          alt=""
          draggable="false"
        />
      </template>
      <svg
        v-if="connected && visitor.equationLocked"
        class="scene-equation-bind"
        viewBox="0 0 144 110"
        aria-hidden="true"
      >
        <ellipse cx="72" cy="54" rx="64" ry="24" transform="rotate(-25 72 54)" />
        <ellipse cx="72" cy="61" rx="62" ry="22" transform="rotate(24 72 61)" />
        <text x="18" y="27" transform="rotate(-12 18 27)">x² + y²</text>
        <text x="88" y="37" transform="rotate(15 88 37)">Σ n²</text>
        <text x="3" y="79" transform="rotate(-8 3 79)">∫ f(x) dx</text>
        <text x="82" y="94" transform="rotate(10 82 94)">√(a² + b²)</text>
      </svg>
      <svg
        v-if="connected && visitor.kissedUntil"
        class="scene-kiss-mark"
        viewBox="0 0 100 64"
        aria-hidden="true"
      >
        <path
          d="M3 31C18 26 28 7 38 9c6 0 9 5 13 9 4-4 8-9 14-9 11 1 20 15 32 22-11 14-24 25-46 25S16 46 3 31Zm16 1c10 7 22 10 32 10s21-3 32-10c-11-1-22-5-32-3-10-2-21 2-32 3Z"
          fill-rule="evenodd"
        />
      </svg>
      <svg
        v-if="guard"
        class="scene-avatar-guard"
        :data-guard-phase="guard"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <circle class="guard-rim" cx="50" cy="50" r="44" />
        <g v-if="guard === 'full'" fill="none">
          <path class="guard-trace" d="M17 40 L30 20 H70 L83 40 V60 L70 80 H30 L17 60 Z" />
          <path
            class="guard-arcs"
            d="M10 26 A47 47 0 0 1 41 4 M59 4 A47 47 0 0 1 90 26
               M90 74 A47 47 0 0 1 59 96 M41 96 A47 47 0 0 1 10 74"
          />
          <path class="guard-nodes" d="M4 45 L8 50 L4 55 L0 50 Z M96 45 L100 50 L96 55 L92 50 Z" />
          <g ref="guardSweep" class="guard-sweep">
            <path d="M50 6 A44 44 0 0 1 91 34" />
            <circle cx="91" cy="34" r="1.5" />
          </g>
        </g>
      </svg>
    </div>
    <SceneTitleArt v-if="title && visitor.health !== 0" :id="title.id" scene />
    <SceneNameplate
      v-if="visitor.health !== 0"
      :tone="team === 'red' ? 'success' : team === 'blue' ? 'info' : self ? 'primary' : 'neutral'"
      :title="visitor.name"
      :appearance="nameStyle?.id"
      :class="{ 'scene-cosmetic-name': nameStyle }"
      :data-alt-name="nameStyle?.variantOf ? true : undefined"
      >{{ team ? (team === 'red' ? '綠隊 · ' : '藍隊 · ') : '' }}{{ shortName
      }}{{ visitor.concealed ? ' · 隱身' : '' }}{{ visitor.frenzyMs ? ' · 狂亂' : ''
      }}<small
        v-if="visitor.identityHint"
        class="scene-identity-hint"
        :data-scene-identity="visitor.identityHint"
        >{{ identityLabels[visitor.identityHint] }}</small
      ></SceneNameplate
    >
    <SceneHealth v-if="visitor.maxHealth" :visitor="visitor" :self="self" :connected="connected" />
    <Teleport v-if="trailParent && visitor.cosmetics?.trail && trail.length" :to="trailParent">
      <SceneWalkRibbon
        v-if="ribbonTrail"
        :segments="trail"
        :width="trailSize.width"
        :height="trailSize.height"
        :size-scale="mountedTrailScale"
        :alternate="!!walkingArt?.variantOf"
      />
      <template v-for="point in trail" :key="point.id">
        <span
          v-if="ribbonTrail"
          class="walk-ribbon-segment"
          aria-hidden="true"
          @animationend.self="removeTrail(point.id)"
        />
        <SceneCosmeticArt
          v-else
          :id="visitor.cosmetics.trail"
          scene
          class="scene-walk-trail"
          :class="{ 'scene-walk-trail-new': trailDesign?.startsWith('trail-') }"
          :style="{
            left: point.x + '%',
            top: point.y + '%',
            '--trail-scale': mountedTrailScale,
            '--trail-heading': orientedTrail ? point.angle + 0.41 + 'rad' : '0rad',
          }"
          @animationend.self="removeTrail(point.id)"
        />
      </template>
    </Teleport>
  </component>
</template>
<style scoped>
.scene-identity-hint {
  margin-inline-start: 0.35em;
  padding-inline-start: 0.35em;
  border-inline-start: 1px solid currentColor;
  font-size: 0.86em;
}
.scene-identity-hint[data-scene-identity='clone'] {
  opacity: 0.78;
}
.lobby-avatar[data-scene-boss] {
  --scene-boss-width: min(315px, 66vh, 48vw);
  --scene-boss-height: min(327px, 69vh, 49.8vw);
}
.lobby-avatar[data-scene-boss] .scene-avatar-image {
  width: var(--scene-boss-width);
  height: var(--scene-boss-height);
  object-fit: contain;
}
@media (max-height: 500px) {
  .lobby-avatar[data-scene-boss] {
    --scene-boss-width: min(315px, 44vh, 48vw);
    --scene-boss-height: min(327px, 46vh, 49.8vw);
  }
}
.lobby-avatar {
  --scene-title-height: 28px;
  --scene-title-separation: 2px;
  contain: layout style;
}
.lobby-avatar.has-royal-title {
  --scene-title-height: clamp(34px, 4.6vw, 36px);
}
.lobby-avatar.has-scene-title {
  /* Keep the portrait anchored when the title adds a row above the name. */
  transform: translate(
    -50%,
    calc(-78% + (var(--scene-title-height) + var(--scene-title-separation) + 1px) * 0.78)
  );
}
.scene-avatar-portrait {
  position: relative;
  line-height: 0;
}
.scene-avatar-image {
  position: relative;
}
.lobby-avatar:not(.is-apparating) img.scene-mount-avatar {
  animation: none;
  transform: none;
}
.scene-avatar-wings {
  position: absolute;
  inset-inline-start: 50%;
  inset-block-start: 56%;
  inline-size: 200%;
  block-size: auto;
  translate: -50% -62%;
}
.scene-outfit {
  position: absolute;
  inset: 0 auto auto 50%;
  inline-size: 220%;
  block-size: 100%;
  translate: -50% 0;
  pointer-events: none;
}
.scene-outfit-halo {
  inset-block-start: -34%;
  inline-size: 100%;
  block-size: 48%;
}
.scene-walk-trail {
  position: absolute;
  inline-size: calc(46px * var(--trail-scale, 1));
  block-size: calc(29px * var(--trail-scale, 1));
  transform: translate(-50%, -26%);
  pointer-events: none;
  animation: scene-walk-fade 440ms ease-out both;
}
.scene-walk-trail-new {
  inline-size: calc(clamp(45px, 8vmin, 64px) * var(--trail-scale, 1));
  block-size: calc(clamp(29px, 5vmin, 40px) * var(--trail-scale, 1));
  transform: translate(-50%, -26%) rotate(var(--trail-heading));
}
.walk-ribbon-segment {
  position: absolute;
  inline-size: 0;
  block-size: 0;
  pointer-events: none;
  animation: scene-walk-fade 440ms ease-out both;
}
@keyframes scene-walk-fade {
  from {
    opacity: 0.8;
  }
  to {
    opacity: 0;
  }
}
.scene-cosmetic-name {
  text-shadow: 0 0 4px var(--stitch-artwork-swatch-7dd3fc);
}
.scene-cosmetic-name[data-alt-name='true'] {
  text-shadow: 0 0 4px var(--stitch-artwork-swatch-f59e0b);
}
.scene-equation-bind {
  position: absolute;
  inset: -10% auto auto 50%;
  width: 205%;
  height: 122%;
  transform: translateX(-50%);
  overflow: visible;
  pointer-events: none;
  color: var(--stitch-primary);
}
.scene-equation-bind ellipse {
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-dasharray: 6 4;
}
.scene-equation-bind text {
  fill: currentColor;
  stroke: var(--stitch-artwork-preview-bg);
  stroke-width: 3;
  paint-order: stroke;
  font-size: var(--stitch-text-label);
  font-weight: 900;
}
.scene-avatar-guard {
  position: absolute;
  inset: -8% auto auto -14%;
  width: 128%;
  height: 116%;
  overflow: visible;
  pointer-events: none;
  color: var(--stitch-info-ink);
}
.guard-rim {
  fill: var(--stitch-info-bg);
  fill-opacity: 0.16;
  stroke: currentColor;
  stroke-width: 1.8;
}
.guard-trace {
  stroke: currentColor;
  stroke-width: 1;
  opacity: 0.5;
}
.guard-arcs,
.guard-nodes {
  stroke: currentColor;
  stroke-width: 2.5;
  stroke-linecap: round;
  filter: drop-shadow(0 0 2px var(--stitch-info-line));
}
.guard-nodes {
  fill: var(--stitch-surface);
  stroke-width: 1.5;
}
.guard-sweep {
  opacity: 0;
  transform-origin: center;
}
.guard-sweep path {
  stroke: color-mix(in srgb, currentColor 45%, var(--stitch-surface));
  stroke-width: 3.5;
  stroke-linecap: round;
}
.guard-sweep circle {
  fill: var(--stitch-surface);
}
.scene-avatar-guard[data-guard-phase='residual'] .guard-rim {
  fill: none;
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
  opacity: 0.65;
}
.scene-kiss-mark {
  position: absolute;
  width: 82%;
  inset: 20% auto auto 9%;
  rotate: -13deg;
  fill: var(--stitch-artwork-swatch-f43f5e, var(--stitch-danger-ink));
  stroke: var(--stitch-surface);
  stroke-width: 1.5;
  pointer-events: none;
}
.scene-dot-number {
  position: absolute;
  bottom: 100%;
  left: 50%;
  color: var(--stitch-danger-ink);
  font-size: var(--stitch-text-section);
  font-weight: 700;
  pointer-events: none;
  translate: -50% -12px;
}
.is-weak {
  color: var(--stitch-artwork-swatch-8edcff, lightblue);
}
</style>
