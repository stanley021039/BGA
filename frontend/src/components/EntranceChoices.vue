<script setup lang="ts">
import { useRandomLockStore } from '../stores/random-locks';
import '../styles/entrance-preview.scss';
import UiLink from './UiLink.vue';
import UiButton from './UiButton.vue';
import StatusSlot from './StatusSlot.vue';
import { randomEntrance } from '../services/random-effects';
import MotionPolicy from '../engines/motion-policy.js';

import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { entranceEffectGroups } from '../services/effect-variants';
import { requestJson } from '../services/http';
import { sizedImage } from '../services/image-size';
import { apparate } from '../pages/lobby/apparition';
import {
  entranceEffect,
  isFreeEntrance,
  isGachaOnlyEntrance,
  setEntranceEffect,
  type EntranceEffectId,
} from '../services/entrance-effects';
import { usePreferencesStore } from '../stores/preferences';
import { useSessionStore } from '../stores/session';
import EffectVariantGroup from './EffectVariantGroup.vue';
import UiChoiceCard from './UiChoiceCard.vue';
const props = defineProps<{ image?: string; name?: string }>();
const locks = useRandomLockStore();
const prefs = usePreferencesStore();
const unlocked = ref<string[]>([]);
const ownershipPending = ref(true),
  ownershipError = ref(false),
  session = useSessionStore();
let ownershipRequest: AbortController | undefined;
const allowed = (id: string) => isFreeEntrance(id) || unlocked.value.includes(id);
const condition = (id: string) =>
  isGachaOnlyEntrance(id) ? '抽卡或碎片兌換解鎖' : '抽卡、碎片兌換或兌換碼解鎖';
watch(
  () => session.user?.id,
  async () => {
    ownershipRequest?.abort();
    const request = (ownershipRequest = new AbortController());
    unlocked.value = [];
    ownershipPending.value = true;
    ownershipError.value = false;
    try {
      const data = (await requestJson('/api/achievements', { signal: request.signal })) as {
        bonusRewards: { entrances: string[] };
        achievements: { id: string; description: string }[];
      };
      if (request.signal.aborted) return;
      unlocked.value = data.bonusRewards.entrances;
      if (!allowed(entranceEffect.value)) setEntranceEffect('classic');
    } catch {
      if (!request.signal.aborted) ownershipError.value = true;
    } finally {
      if (!request.signal.aborted) ownershipPending.value = false;
    }
  },
  { immediate: true },
);
const stages = new Map<string, HTMLElement>();
let stop: (() => void) | undefined;
let disposed = false;
const still = () =>
  prefs.motion?.enabled === false ||
  prefs.motion?.reduced === true ||
  !MotionPolicy?.allowsMotion();
function play(groupId: string, id: EntranceEffectId) {
  if (disposed) return;
  const stage = stages.get(groupId),
    actor = stage?.querySelector<HTMLElement>('.entrance-preview-actor');
  stop?.();
  stop = undefined;
  if (!stage || !actor || still()) return;
  stop = apparate(actor, stage, id);
}
async function choose(groupId: string, id: EntranceEffectId) {
  if (allowed(id) && entranceEffect.value !== id) setEntranceEffect(id);
  await nextTick();
  play(groupId, id);
}
async function randomize() {
  if (ownershipPending.value || ownershipError.value || locks.personal.includes('entrance')) return;
  const id = randomEntrance(entranceEffect.value, allowed);
  if (id) {
    setEntranceEffect(id);
    await nextTick();
    const group = entranceEffectGroups.find((group) =>
      group.versions.some((effect) => effect.id === id),
    );
    if (group) play(group.original.id, id);
  }
}
onBeforeUnmount(() => {
  disposed = true;
  ownershipRequest?.abort();
  stop?.();
  stages.clear();
});
watch(
  () => props.image,
  () => stop?.(),
);
</script>
<template>
  <UiLink href="/arena?training=1" label="進入訓練場" target="_blank" rel="noopener" />
  <UiButton
    label="隨機進場特效"
    :disabled="ownershipPending || ownershipError || locks.personal.includes('entrance')"
    @click="randomize"
  />
  <UiButton
    label="隨機時鎖定進場特效"
    icon="lock"
    :aria-pressed="locks.personal.includes('entrance')"
    :variant="locks.personal.includes('entrance') ? 'primary' : 'ghost'"
    @click="locks.toggle('entrance')"
  />
  <StatusSlot
    :message="
      ownershipPending
        ? '正在讀取進場解鎖狀態…'
        : ownershipError
          ? '無法讀取進場解鎖狀態，請重新開啟設定'
          : ''
    "
    :error="ownershipError"
    :persistent="ownershipPending || ownershipError"
  />
  <div class="entrance-grid" role="group" aria-label="可用進場特效">
    <EffectVariantGroup
      v-for="group in entranceEffectGroups"
      :key="
        group.original.id +
        (group.versions.some((effect) => effect.id === entranceEffect) ? ':' + entranceEffect : '')
      "
      :original="group.original"
      :versions="group.versions"
      :preferred="[entranceEffect]"
      :allowed="allowed"
      @preview="play(group.original.id, $event)"
      v-slot="{ effect }"
      ><UiChoiceCard
        class="entrance-choice"
        :label="effect.label + (allowed(effect.id) ? '進場特效' : '進場特效預覽（未解鎖）')"
        :selected="entranceEffect === effect.id"
        @click="choose(group.original.id, effect.id)"
        @pointerenter="
          (event: PointerEvent) =>
            event.pointerType === 'mouse' && play(group.original.id, effect.id)
        "
        @focus="play(group.original.id, effect.id)"
        ><span
          :ref="(node) => node && stages.set(group.original.id, node as HTMLElement)"
          class="entrance-stage"
          aria-hidden="true"
          ><span class="entrance-preview-actor"
            ><img
              :src="sizedImage(image || '/assets/characters/community-asian-neutral.webp', 128)"
              alt=""
              draggable="false"
            /><span>{{ name || '玩家' }}</span></span
          ></span
        ><template #label
          ><strong class="ui-choice-label">{{ effect.label }}</strong
          ><span class="entrance-description">{{ effect.description }}</span></template
        ><template #selection
          ><span class="entrance-selection ui-choice-state">{{
            !allowed(effect.id)
              ? '🔒 ' + condition(effect.id)
              : entranceEffect === effect.id
                ? '✓ 使用中'
                : '套用特效'
          }}</span></template
        ></UiChoiceCard
      ></EffectVariantGroup
    >
  </div>
</template>
<style lang="scss">
.entrance-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
  align-items: stretch;
  gap: var(--stitch-gap-controls);
  padding: var(--stitch-space-8);
}
.entrance-description {
  min-block-size: 3em;
  font-size: var(--stitch-text-hint);
  line-height: var(--stitch-line-height-body);
}
.entrance-selection {
  min-block-size: 3em;
  font-size: var(--stitch-text-hint);
  font-weight: var(--stitch-weight-title);
}
</style>
