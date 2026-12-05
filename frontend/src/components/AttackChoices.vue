<script setup lang="ts">
import RandomLoadoutField from './RandomLoadoutField.vue';
import { useRandomLockStore } from '../stores/random-locks';
import AttackChoiceTools from './AttackChoiceTools.vue';
import sceneRules from '../../../public/shared/scene-rules.json';
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { attackEffectGroups } from '../services/effect-variants';
import { requestJson } from '../services/http';
import { randomAttacks } from '../services/random-effects';
import { useSessionStore } from '../stores/session';
import {
  attackEffects,
  attackAlreadyEquipped,
  attackSlots,
  fitsAttackSlot,
  useAttackLoadoutStore,
  type AttackSlot,
} from '../stores/attack-loadout';
import AttackArtwork from './AttackArtwork.vue';
import EffectVariantGroup from './EffectVariantGroup.vue';
import StatusSlot from './StatusSlot.vue';
import UiButton from './UiButton.vue';
import UiChoiceCard from './UiChoiceCard.vue';
import UiPanel from './UiPanel.vue';
import UiTabs from './UiTabs.vue';
withDefaults(
  defineProps<{
    showCurrent?: boolean;
    disableTeleport?: boolean;
    expandedList?: boolean;
    showTools?: boolean;
  }>(),
  {
    showCurrent: false,
    showTools: true,
  },
);
const locks = useRandomLockStore();
const currentRevision = ref({ q: 0, w: 0, e: 0, r: 0 });
const previewTabs: { id: 'normal' | 'ultimate'; label: string }[] = [
  { id: 'normal', label: '一般招式' },
  { id: 'ultimate', label: '大招' },
];
const previewTabsId = useId();
const previewMode = ref('normal');
const previewBySlot = ref({ q: 'barrage', r: 'guanyin_barrage' });
const previewSlot = computed(() => (previewMode.value === 'ultimate' ? 'r' : 'q'));
const preview = computed(() => previewBySlot.value[previewSlot.value]);
const previewGroups = {
  normal: attackEffectGroups.filter((group) => fitsAttackSlot('q', group.original.id)),
  ultimate: attackEffectGroups.filter((group) => fitsAttackSlot('r', group.original.id)),
};
const store = useAttackLoadoutStore(),
  revision = ref(0),
  noticeKey = ref(0),
  loadPending = ref(false),
  selection = ref({ ...store.loadout });
const equipped = computed(() => Object.values(store.loadout));
async function loadLoadout() {
  noticeKey.value++;
  loadPending.value = true;
  try {
    await store.load();
  } finally {
    loadPending.value = false;
  }
}
onMounted(() => void loadLoadout());
watch(
  () => store.loadout,
  (loadout) => (selection.value = { ...loadout }),
);
const owned = ref<string[]>(['barrage', 'beam']),
  ownershipPending = ref(false),
  conditions = ref<Record<string, string>>({}),
  ownershipError = ref(''),
  session = useSessionStore();
let ownershipRequest: AbortController | null = null;
async function loadOwnership() {
  ownershipRequest?.abort();
  owned.value = ['barrage', 'beam'];
  conditions.value = {};
  ownershipError.value = '';
  noticeKey.value++;
  ownershipPending.value = !!session.user?.id;
  if (!session.user?.id) return;
  const request = (ownershipRequest = new AbortController());
  try {
    const data = (await requestJson('/api/achievements', { signal: request.signal })) as {
      bonusRewards: { attacks: string[] };
      achievements: { id: string; description: string }[];
    };
    if (ownershipRequest !== request || request.signal.aborted) return;
    owned.value = data.bonusRewards.attacks;
    conditions.value = Object.fromEntries(data.achievements.map((a) => [a.id, a.description]));
  } catch {
    if (!request.signal.aborted) ownershipError.value = '無法讀取解鎖狀態，請重新開啟選單';
  } finally {
    if (ownershipRequest === request && !request.signal.aborted) {
      ownershipPending.value = false;
      noticeKey.value++;
    }
  }
}
watch(() => session.user?.id, loadOwnership, { immediate: true });
onMounted(() => window.addEventListener('achievement-rewards-updated', loadOwnership));
onBeforeUnmount(() => {
  ownershipRequest?.abort();
  window.removeEventListener('achievement-rewards-updated', loadOwnership);
});
const allowed = (id: string) => owned.value.includes(id);

async function change(slot: AttackSlot, value: string | number | null | undefined) {
  selection.value[slot] = String(value ?? '');
  noticeKey.value++;
  try {
    await store.choose(slot, selection.value[slot]);
  } finally {
    selection.value = { ...store.loadout };
    noticeKey.value++;
  }
}
function play(id: string) {
  previewBySlot.value[previewSlot.value] = id;
  revision.value++;
}
async function randomize() {
  noticeKey.value++;
  await store.chooseAll(randomAttacks(store.loadout, allowed, locks.personal));
  noticeKey.value++;
}
</script>
<template>
  <div class="attack-choices" :class="{ 'attack-choices-expanded': expandedList }"
    ><AttackChoiceTools v-if="showTools" /><div
      v-if="showCurrent"
      class="attack-current-previews"
      role="group"
      aria-label="目前攻擊特效預覽"
    >
      <UiPanel
        v-for="slot in attackSlots"
        :key="slot"
        :title="slot.toUpperCase() + ' 鍵目前特效'"
        :description="
          store.ready
            ? attackEffects.find((effect) => effect.id === store.loadout[slot])?.label || '尚未配裝'
            : '正在讀取攻擊設定…'
        "
      >
        <div
          v-if="store.ready && store.loadout[slot]"
          class="attack-preview"
          :aria-label="slot.toUpperCase() + ' 鍵目前特效預覽'"
        >
          <AttackArtwork :effect="store.loadout[slot]" :play-key="currentRevision[slot]" />
        </div>
        <UiButton
          v-if="store.ready && store.loadout[slot]"
          icon="play"
          :label="'重播 ' + slot.toUpperCase() + ' 鍵目前特效'"
          @click="currentRevision[slot]++"
        />
      </UiPanel> </div
    ><div class="attack-guide">
      <p
        ><strong>操作</strong
        ><span
          >Q／W／E 普通招式，R 大招（大廳與競技場消耗
          {{ sceneRules.energy.lobbyMaximum }} 能量）<span v-if="!disableTeleport">，C 瞬移</span
          >。</span
        ></p
      >
      <p
        ><strong>回能</strong
        ><span
          >普通招式首段命中 +{{ sceneRules.energy.lobbyOrdinaryHit }}，受傷 +{{
            sceneRules.energy.receivedHit
          }}，移動每秒 +{{
            sceneRules.energy.movementPerSecond
          }}。第二、三段回能減半，第四段起不回能。大招命中不回能。</span
        ></p
      > </div
    ><UiButton
      label="隨機配招"
      :disabled="
        !store.ready ||
        store.pending ||
        ownershipPending ||
        !!ownershipError ||
        attackSlots.every((slot) => locks.personal.includes(slot))
      "
      @click="randomize"
    />
    <div class="attack-loadout" :class="{ 'has-confirm': $slots.confirm }"
      ><RandomLoadoutField
        v-for="slot in attackSlots"
        :key="slot"
        :class="{ 'attack-normal-slot': slot !== 'r' }"
        :label="slot.toUpperCase() + (slot === 'r' ? ' 鍵大招' : ' 鍵普通招式')"
        :model-value="selection[slot]"
        :locked="locks.personal.includes(slot)"
        @toggle-lock="locks.toggle(slot)"
        :disabled="!store.ready || store.pending"
        @update:model-value="change(slot, $event)"
        ><option v-if="slot === 'w' || slot === 'r'" value="">尚未配裝</option
        ><optgroup
          v-for="group in attackEffectGroups.filter((group) =>
            fitsAttackSlot(slot, group.original.id),
          )"
          :key="group.original.id"
          :label="group.original.label"
          ><option
            v-for="effect in group.versions"
            :key="effect.id"
            :value="effect.id"
            :disabled="!allowed(effect.id) || attackAlreadyEquipped(selection, slot, effect.id)"
            >{{
              (('styleLabel' in effect && effect.styleLabel) || effect.label) +
              (!allowed(effect.id)
                ? '（未解鎖）'
                : attackAlreadyEquipped(selection, slot, effect.id)
                  ? '（已配裝）'
                  : '')
            }}</option
          ></optgroup
        ></RandomLoadoutField
      ><div v-if="$slots.confirm" class="attack-confirm"><slot name="confirm" /></div></div
    ><div class="attack-feedback"
      ><StatusSlot
        :message="
          ownershipError ||
          store.message ||
          (!store.ready ? '正在讀取攻擊設定…' : store.pending ? '正在儲存…' : '')
        "
        :notice-key="noticeKey"
        :persistent="loadPending || store.pending || (!store.ready && !!store.message)"
        :error="!!store.message || !!ownershipError" /><div class="attack-retry-slot"
        ><UiButton
          v-if="!store.ready && store.message"
          icon="refresh"
          icon-only
          label="重新讀取攻擊設定"
          :pending="loadPending"
          @click="loadLoadout" /></div></div
    ><slot name="rules" /><UiTabs
      v-model="previewMode"
      :items="previewTabs"
      label="招式預覽分類"
      :id-prefix="previewTabsId + '-tab'"
      :panel-prefix="previewTabsId + '-panel'"
    /><div
      v-for="tab in previewTabs"
      v-show="tab.id === previewMode"
      :id="previewTabsId + '-panel-' + tab.id"
      :key="tab.id"
      class="attack-preview-section"
      role="tabpanel"
      :aria-labelledby="previewTabsId + '-tab-' + tab.id"
      ><template v-if="tab.id === previewMode"
        ><div
          class="attack-preview attack-preview-main"
          :class="{ 'is-ultimate': previewMode === 'ultimate' }"
          :aria-label="previewMode === 'ultimate' ? '大招預覽' : '一般招式預覽'"
          ><AttackArtwork :effect="preview" :play-key="revision" /><span
            class="attack-preview-label"
            >{{ attackEffects.find((e) => e.id === preview)?.label }}</span
          ></div
        ></template
      ><div class="attack-effect-grid" role="group" aria-label="攻擊特效預覽選擇" tabindex="0"
        ><EffectVariantGroup
          v-for="group in previewGroups[tab.id]"
          :key="group.original.id"
          :original="group.original"
          :versions="group.versions"
          :preferred="equipped"
          :allowed="allowed"
          @preview="play"
          v-slot="{ effect }"
          ><UiChoiceCard
            :label="effect.label + '預覽' + (allowed(effect.id) ? '' : '（未解鎖）')"
            :selected="preview === effect.id"
            @click="play(effect.id)"
            ><template #label
              ><span class="attack-effect-heading"
                ><span
                  class="attack-color"
                  :style="{ background: effect.color }"
                  aria-hidden="true"
                ></span
                ><span class="ui-choice-label">{{ effect.label }}</span></span
              ><span class="attack-effect-detail">{{
                allowed(effect.id) ? '已解鎖・預覽' : '未解鎖・預覽'
              }}</span
              ><span v-if="!allowed(effect.id)" class="attack-effect-detail">{{
                'paletteHue' in effect ? '抽卡或碎片兌換解鎖' : '抽卡、碎片兌換或兌換碼解鎖'
              }}</span></template
            ><template #selection
              ><span class="ui-choice-state" aria-hidden="true">{{
                preview === effect.id ? '✓ 正在預覽' : ''
              }}</span></template
            ></UiChoiceCard
          ></EffectVariantGroup
        ></div
      ></div
    ></div
  >
</template>
<style scoped>
.attack-choices,
.attack-preview-section {
  display: grid;
  gap: var(--stitch-gap-controls);
  min-inline-size: 0;
}
.attack-choices p {
  margin: 0;
}
.attack-preview-section {
  grid-template-rows: auto auto;
  align-content: start;
}
.attack-current-previews {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  gap: var(--stitch-gap-controls);
  min-inline-size: 0;
}
.attack-current-previews > :deep(.ui-panel) {
  grid-row: span 3;
  grid-template-rows: subgrid;
}
.attack-current-previews > :deep(.ui-panel > .ui-panel-heading) {
  align-items: flex-start;
}
.attack-loadout {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--stitch-gap-controls);
}
.attack-guide {
  display: grid;
  gap: var(--stitch-space-8);
  line-height: var(--stitch-line-height-body);
  font-size: var(--stitch-text-body);
}
.attack-guide p {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: var(--stitch-space-16);
  align-items: baseline;
}
.attack-guide strong {
  white-space: nowrap;
}
.attack-confirm {
  align-self: end;
}
.attack-confirm :deep(.vue-button) {
  inline-size: 100%;
  min-block-size: calc(var(--stitch-control-height) + var(--stitch-space-8));
}
.attack-feedback {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--stitch-control-height);
  align-items: start;
  gap: var(--stitch-gap-inline);
  min-inline-size: 0;
}
.attack-retry-slot {
  min-block-size: var(--stitch-control-height);
}
.attack-preview {
  position: relative;
  block-size: 200px;
  overflow: hidden;
  border: var(--stitch-border);
  border-radius: var(--stitch-radius-panel);
  background: var(--stitch-artwork-preview-bg);
}
.attack-preview-main {
  block-size: clamp(180px, 34dvh, 310px);
}
.attack-preview-main.is-ultimate {
  block-size: clamp(220px, 43dvh, 405px);
}
.attack-preview-label {
  position: absolute;
  inset-inline-start: var(--stitch-space-12);
  inset-block-end: var(--stitch-space-12);
  color: var(--stitch-artwork-preview-ink);
  font-size: var(--stitch-text-hint);
}
.attack-effect-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: max-content;
  align-content: start;
  gap: var(--stitch-gap-controls);
  padding: var(--stitch-space-8);
  min-block-size: 0;
  max-block-size: max(18rem, 60dvh);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
}
.attack-effect-heading {
  display: flex;
  align-items: center;
  gap: var(--stitch-gap-label);
}
@media (min-width: 601px) {
  .attack-choices-expanded .attack-effect-grid {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  }
}
.attack-effect-detail {
  font-size: var(--stitch-text-hint);
  line-height: var(--stitch-line-height-body);
}
.attack-color {
  inline-size: var(--stitch-space-12);
  block-size: var(--stitch-space-12);
  flex: none;
  border-radius: var(--stitch-radius-pill);
}
@media (max-width: 600px) {
  .attack-loadout.has-confirm {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .attack-loadout.has-confirm .attack-normal-slot {
    grid-column: 1 / -1;
  }
  .attack-loadout,
  .attack-effect-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
