<script setup lang="ts">
import { ref, shallowRef, computed, watch, onBeforeUnmount, onMounted } from 'vue';
import type { LobbyVisitor } from '../contracts/lobby';
import BossPhaseDetails from './BossPhaseDetails.vue';
import BossMouths from './BossMouths.vue';
import BossPassiveAtmosphere from './BossPassiveAtmosphere.vue';
import BossChargedScales from './BossChargedScales.vue';
import abilities from '../../../public/shared/boss-abilities.json';
import playerAbilities from '../../../public/shared/attack-effects.json';
import { bossStageSpec, bossAttackPlan } from '../engines/boss-geometry.js';
import { ghidorahMouthOpenings, ghidorahStrikeHeads } from '../services/boss-mouths.js';
import { createBossPuppet } from '../services/boss-puppet.js';
import { bossPhaseArt, bossPhaseImage } from '../services/boss-body-art';
import { warm } from '../services/preload';
import AudioSettings from '../engines/audio-settings.js';
import { sizedImage } from '../services/image-size';
import { playBossTransformation, bossTransformPlan } from '../services/boss-transformation.js';
import { playBossTransformationSounds } from '../services/boss-transformation-sounds.js';
const props = withDefaults(
  defineProps<{
    visitor: LobbyVisitor;
    src: string;
    active: boolean;
    connected?: boolean;
    poseEnabled?: boolean;
    serverNow: number;
  }>(),
  { poseEnabled: true },
);
const phase = computed(() => props.visitor.bossPhase || 1);
const displayPhase = ref(phase.value);
const copyCharge = computed(() => {
  const intent = props.visitor.bossIntent;
  if (
    props.visitor.bossId !== 'all-for-one' ||
    !intent ||
    !props.visitor.health ||
    props.serverNow > intent.until
  )
    return null;
  const ability = playerAbilities.find((entry) => entry.id === intent.effect);
  const hand = [
    [94, 91],
    [93, 101],
    [78, 117],
  ][displayPhase.value - 1] || [94, 91];
  return ability ? { color: ability.color, size: intent.ultimate ? 13 : 8, hand } : null;
});
let stopTransformation: (() => void) | null = null;
let stopTransformSounds: (() => void) | undefined;
watch(
  [
    () => props.visitor.bossId,
    phase,
    () => props.connected ?? props.active,
    () => props.visitor.health === 0,
  ],
  ([id, next, active, dead], previous) => {
    stopTransformation?.();
    stopTransformation = null;
    stopTransformSounds?.();
    stopTransformSounds = undefined;
    const reveal = () => {
      displayPhase.value = Number(next);
    };
    if (
      !node.value ||
      !active ||
      dead ||
      !previous ||
      !previous[2] ||
      previous[3] ||
      id !== previous[0] ||
      Number(next) <= Number(previous[1]) ||
      !bossTransformPlan(String(id), Number(next), props.visitor.bossPhaseLockMs || 0)
    ) {
      reveal();
      return;
    }
    beamIntent.value = null;
    const effects = AudioSettings?.get().effects;
    if (effects?.enabled && effects.volume && !document.hidden)
      warm(['/assets/game-sounds/boss-stage-shatter.mp3'], { idle: false });
    stopTransformSounds = playBossTransformationSounds(
      String(id),
      Number(next),
      props.visitor.bossPhaseLockMs || 0,
    );
    stopTransformation = playBossTransformation(
      node.value,
      String(id),
      Number(next),
      props.visitor.bossPhaseLockMs || 0,
      reveal,
    );
  },
  { flush: 'post' },
);
const imageSize = ref<128 | 256 | 512>(256);
const sealPartsVisible = computed(() => Boolean(props.visitor.bossParts?.length));
const body = computed(() =>
  sealPartsVisible.value || (props.visitor.bossId === 'sealed-titan' && displayPhase.value === 1)
    ? ''
    : bossPhaseImage(props.visitor.bossId || '', displayPhase.value, props.src, imageSize.value),
);
watch(
  () =>
    [
      props.visitor.bossId,
      imageSize.value,
      props.visitor.bossId === 'sealed-titan' ? phase.value : undefined,
    ] as const,
  ([id, size, sealPhase]) => {
    const art = id && bossPhaseArt[id];
    if (!art) return;
    if (sealPhase !== undefined) {
      const image = art[sealPhase];
      if (image) warm([sizedImage(image, size)]);
      return;
    }
    warm(Object.values(art).map((url) => sizedImage(url, size)));
  },
  { immediate: true },
);
const node = ref<HTMLElement | null>(null);
let sizeObserver: ResizeObserver | undefined;
onMounted(() => {
  if (!node.value || typeof ResizeObserver === 'undefined') return;
  sizeObserver = new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width;
    if (width === 0) return;
    imageSize.value = width <= 128 ? 128 : width <= 256 ? 256 : 512;
  });
  sizeObserver.observe(node.value);
});
const beamIntent = shallowRef<NonNullable<LobbyVisitor['bossIntent']> | null>(null);
watch(
  () => [props.visitor.bossIntent, props.visitor.bossId, props.visitor.health, props.active],
  () => {
    const intent = props.visitor.bossIntent;
    if (!props.active || !props.visitor.health || props.visitor.bossId !== 'ghidorah-turtle') {
      beamIntent.value = null;
    } else if (intent) {
      if (!['boss_ghidorah_turtle_q', 'boss_ghidorah_turtle_r'].includes(intent.effect))
        beamIntent.value = null;
      else if (
        beamIntent.value?.until !== intent.until ||
        beamIntent.value?.effect !== intent.effect
      )
        beamIntent.value = { ...intent };
    }
  },
  { immediate: true },
);
const beamPose = computed(() => {
  const intent = beamIntent.value;
  if (!intent) return null;
  const rate = intent.attackRate === 1.3 ? 1.3 : intent.attackRate === 1.15 ? 1.15 : 1;
  const spec = bossStageSpec(
    abilities.find((a) => a.id === intent.effect),
    rate === 1.3 ? 3 : rate === 1.15 ? 2 : 1,
  );
  if (!spec) return null;
  const plan = bossAttackPlan(spec, { x: 20, y: 65 }, { x: 55, y: 65 });
  const strikes = plan.map((s) => ({
    at: s.at,
    heads: ghidorahStrikeHeads(s.spec, s.zones.length),
  }));
  const hold = spec.slot === 'q' && plan.length === 1 ? Math.min(700, spec.duration) : 350;
  const start = intent.until - spec.windup / rate;
  return {
    strikes,
    windup: spec.windup,
    rate,
    hold,
    start,
    energy: spec.accent,
    end: start + Math.min(4200, plan.at(-1)!.at + hold + 200) / rate,
  };
});
const mouthOpenings = computed(() =>
  beamPose.value
    ? ghidorahMouthOpenings(
        beamPose.value.strikes,
        (props.serverNow - beamPose.value.start) * beamPose.value.rate,
        beamPose.value.windup,
        beamPose.value.hold,
      )
    : [0, 0, 0],
);
let puppet: ReturnType<typeof createBossPuppet> = null;
function refresh() {
  if (beamPose.value && props.serverNow > beamPose.value.end) beamIntent.value = null;
  if (!node.value) return;
  if (
    !props.active ||
    sealPartsVisible.value ||
    props.poseEnabled === false ||
    !props.visitor.health ||
    (props.visitor.immobileUntil || 0) > props.serverNow
  ) {
    beamIntent.value = null;
    puppet?.dispose();
    puppet = null;
    return;
  }
  puppet ||= createBossPuppet(node.value, props.visitor.bossId || '');
  puppet?.update(
    {
      moving: props.visitor.moving,
      phase: props.visitor.bossPhase || 1,
      arrivalAt: props.visitor.bossArrivalAt,
      facing: props.visitor.facing,
      intent: props.visitor.bossIntent,
      health: props.visitor.health,
      passive: props.visitor.bossPassive,
      connected: props.active,
    },
    props.serverNow,
  );
}
onMounted(refresh);
watch(() => [props.visitor, props.active, props.poseEnabled, props.serverNow], refresh, {
  flush: 'post',
});
function visibility() {
  if (document.hidden) {
    stopTransformSounds?.();
    stopTransformSounds = undefined;
  }
  if (document.hidden) {
    stopTransformation?.();
    stopTransformation = null;
  }
  if (document.hidden) beamIntent.value = null;
  puppet?.dispose();
  puppet = null;
  if (!document.hidden) refresh();
}
onMounted(() => document.addEventListener('visibilitychange', visibility));
onBeforeUnmount(() => {
  stopTransformSounds?.();
  stopTransformation?.();
  sizeObserver?.disconnect();
  beamIntent.value = null;
  puppet?.dispose();
  document.removeEventListener('visibilitychange', visibility);
});
</script>
<template>
  <div
    ref="node"
    class="boss-puppet"
    :class="{ 'is-facing-left': visitor.facing === 'left' }"
    aria-hidden="true"
  >
    <svg class="boss-still" viewBox="0 0 256 256">
      <BossMouths
        v-if="visitor.bossId === 'ghidorah-turtle'"
        :src="body"
        :phase="displayPhase"
        :openings="mouthOpenings"
        :energy="beamPose?.energy || ''"
      />
      <image v-else-if="body" :href="body" width="256" height="256" />
    </svg>
    <div class="boss-passive-motion" data-boss-passive-motion
      ><div v-if="poseEnabled !== false" class="boss-action" data-boss-action>
        <div
          v-for="part in ['lower', 'torso', 'head']"
          :key="part"
          class="boss-part"
          :data-boss-part="part"
        >
          <svg viewBox="0 0 256 256">
            <BossMouths
              v-if="visitor.bossId === 'ghidorah-turtle' && part === 'head'"
              :src="body"
              :phase="displayPhase"
              :openings="mouthOpenings"
              :energy="beamPose?.energy || ''"
            />
            <image v-else-if="body" :href="body" width="256" height="256" />
            <BossChargedScales
              v-if="visitor.bossId === 'ghidorah-turtle' && part === 'head'"
              :src="body"
              :phase="displayPhase"
              :charges="visitor.bossPassive?.charges || 0"
              :resonating="visitor.bossPassive?.active || false"
            />
          </svg>
        </div> </div
      ><BossPassiveAtmosphere
        v-if="active && visitor.bossPassive?.active"
        :boss="visitor.bossId || ''"
    /></div>
    <BossPhaseDetails
      v-if="visitor.health && phase > 1 && !bossPhaseArt[visitor.bossId || '']"
      :boss="visitor.bossId || ''"
      :phase="visitor.bossPhase || 1"
      :src="src"
    />
    <svg v-if="copyCharge" class="boss-copy-charge" viewBox="0 0 256 256">
      <g
        :fill="copyCharge.color"
        :stroke="copyCharge.color"
        :transform="'translate(' + copyCharge.hand.join(' ') + ')'"
      >
        <circle :r="copyCharge.size * 1.35" fill-opacity=".22" stroke="none" />
        <circle :r="copyCharge.size * 0.42" fill-opacity=".84" />
        <path d="M-15 2L-6 -3L3 2L11 -4M-3 -13L0 -5L8 -6" fill="none" />
      </g>
    </svg>
  </div>
</template>
<style scoped>
.boss-puppet {
  display: inline-block;
  position: relative;
}
.boss-puppet :deep(.boss-transform-shell) {
  position: absolute;
  inset: -15%;
  width: 130%;
  height: 130%;
  overflow: visible;
  pointer-events: none;
  z-index: 5;
}
.boss-puppet svg {
  display: block;
  width: 100%;
  height: 100%;
}
.boss-puppet.is-facing-left svg {
  transform: scaleX(-1);
}
.boss-passive-motion,
.boss-action,
.boss-part {
  position: absolute;
  inset: 0;
  transform-origin: 50% 85%;
}
.boss-copy-charge {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.boss-action {
  visibility: hidden;
}
.boss-puppet[data-seal-assembling] .boss-still,
.boss-puppet[data-seal-assembling] .boss-passive-motion {
  opacity: 0;
}
.boss-puppet[data-animated] .boss-still {
  visibility: hidden;
}
.boss-puppet[data-animated] .boss-action {
  visibility: visible;
}
.boss-part[data-boss-part='head'] {
  clip-path: inset(0 0 58% 0);
  transform-origin: 50% 44%;
}
.boss-part[data-boss-part='torso'] {
  clip-path: inset(36% 0 20% 0);
  transform-origin: 50% 76%;
}
.boss-part[data-boss-part='lower'] {
  clip-path: inset(74% 0 0 0);
}
.boss-puppet[data-animated] :deep(.boss-phase-energy) {
  animation: boss-phase-breathe 2.4s ease-in-out infinite alternate;
}
@keyframes boss-phase-breathe {
  from {
    opacity: 0.55;
  }
  to {
    opacity: 1;
  }
}
</style>
