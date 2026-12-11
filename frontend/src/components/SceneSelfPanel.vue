<script setup lang="ts">
import RandomLoadoutField from './RandomLoadoutField.vue';
import LoadoutEffectOptions from './LoadoutEffectOptions.vue';
import { useRandomLockStore } from '../stores/random-locks';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  useAttackLoadoutStore,
  attackAlreadyEquipped,
  attackEffects,
  attackSlots,
  fitsAttackSlot,
} from '../stores/attack-loadout';
import { useLobbyStore } from '../stores/lobby';
import {
  entranceEffect,
  entranceEffects,
  isFreeEntrance,
  setEntranceEffect,
} from '../services/entrance-effects';
import { attackEffectGroups, entranceEffectGroups } from '../services/effect-variants';
import { randomAttacks, randomEntrance } from '../services/random-effects';
import { requestJson } from '../services/http';
import { sceneApiPath } from '../services/scene-scope';
import SceneSelfAppearance from './SceneSelfAppearance.vue';
import UiField from './UiField.vue';
import UiPanel from './UiPanel.vue';
import UiButton from './UiButton.vue';
import StatusSlot from './StatusSlot.vue';
const props = defineProps<{ locked?: boolean }>();
type Settings = { q: string; w: string; e: string; r: string; entrance: string };
const emit = defineEmits<{ trainingSettings: [settings: Settings] }>();
const appearance = ref<InstanceType<typeof SceneSelfAppearance> | null>(null);
const attackSearch = ref(''),
  entranceSearch = ref('');
const training =
  location.pathname === '/arena' && new URLSearchParams(location.search).has('training');
const prefs = useRandomLockStore();
const locks = computed(() => (training ? prefs.training : prefs.personal));
const store = useAttackLoadoutStore(),
  lobby = useLobbyStore();
const form = ref<Settings>({ ...store.loadout, entrance: entranceEffect.value });
const loading = ref(true),
  loaded = ref(false),
  pending = ref(false),
  error = ref(''),
  saved = ref(false);
const ownedAttacks = ref<string[]>([]),
  ownedEntrances = ref<string[]>([]);
const controller = new AbortController();
const locked = computed(
  () => props.locked || (!training && lobby.snapshot?.arena?.match?.phase === 'running'),
);
const disabled = computed(
  () =>
    !loaded.value ||
    loading.value ||
    pending.value ||
    store.pending ||
    locked.value ||
    !!error.value,
);
const attackAllowed = (id: string) => training || ownedAttacks.value.includes(id);
const entranceAllowed = (id: string) =>
  training || isFreeEntrance(id) || ownedEntrances.value.includes(id);
const attackLabel = (id: string) => attackEffects.find((e) => e.id === id)?.label || '未裝備';
async function load() {
  loading.value = true;
  error.value = '';
  try {
    if (training) {
      const data = (await requestJson(sceneApiPath('/api/lobby/training'), {
        signal: controller.signal,
      })) as { settings: Settings };
      if (!controller.signal.aborted)
        form.value = {
          q: data.settings.q,
          w: data.settings.w ?? '',
          e: data.settings.e,
          r: data.settings.r,
          entrance: data.settings.entrance,
        };
    } else {
      const [data] = await Promise.all([
        requestJson('/api/achievements', { signal: controller.signal }) as Promise<{
          bonusRewards: { attacks: string[]; entrances: string[] };
        }>,
        store.load(),
      ]);
      if (controller.signal.aborted) return;
      if (!store.ready) throw Error(store.message || '無法讀取自己的招式');
      ownedAttacks.value = data.bonusRewards.attacks;
      ownedEntrances.value = data.bonusRewards.entrances;
      form.value = { ...store.loadout, entrance: entranceEffect.value };
    }
    if (!controller.signal.aborted) loaded.value = true;
  } catch (e) {
    if (!controller.signal.aborted) error.value = e instanceof Error ? e.message : '無法讀取設定';
  } finally {
    if (!controller.signal.aborted) loading.value = false;
  }
}
onMounted(() => void load());
onBeforeUnmount(() => controller.abort());
function randomize() {
  if (disabled.value) return;
  saved.value = false;
  form.value = {
    ...randomAttacks(form.value, attackAllowed, locks.value),
    entrance: randomEntrance(
      form.value.entrance,
      entranceAllowed,
      locks.value.includes('entrance'),
    ),
  };
  void save();
}
async function save() {
  if (disabled.value) return;
  pending.value = true;
  saved.value = false;
  try {
    if (training) {
      await requestJson(sceneApiPath('/api/lobby/training'), {
        method: 'POST',
        body: { action: 'settings', ...form.value },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      emit('trainingSettings', { ...form.value });
      await lobby.sync();
    } else {
      const { q, w, e, r } = form.value;
      if (attackSlots.some((slot) => store.loadout[slot] !== form.value[slot]))
        await store.chooseAll({ q, w, e, r });
      if (controller.signal.aborted) return;
      if (store.message && attackSlots.some((slot) => store.loadout[slot] !== form.value[slot]))
        throw Error(store.message);
      setEntranceEffect(form.value.entrance);
    }
    if (!controller.signal.aborted) saved.value = true;
  } catch (e) {
    if (!controller.signal.aborted) error.value = e instanceof Error ? e.message : '儲存失敗';
  } finally {
    if (!controller.signal.aborted) pending.value = false;
  }
}
function retry() {
  if (!loaded.value) {
    void load();
    return;
  }
  error.value = '';
  void save();
}
</script>
<template>
  <div class="scene-self-settings">
    <p v-if="locked">對戰中不能更換自己的招式與進場，請在對戰結束後調整。</p>
    <div class="scene-self-main">
      <UiPanel title="招式" density="compact" class="scene-self-attacks">
        <UiField v-model="attackSearch" label="搜尋招式" :disabled="disabled" />
        <div class="scene-self-fields">
          <RandomLoadoutField
            v-for="slot in attackSlots"
            :key="slot"
            :label="slot === 'r' ? 'R 大招' : slot.toUpperCase() + ' 普通招式'"
            :selected-label="attackLabel(form[slot])"
            v-model="form[slot]"
            :locked="locks.includes(slot)"
            @toggle-lock="prefs.toggle(slot, training)"
            :disabled="disabled"
            @update:model-value="save()"
          >
            <option v-if="slot === 'w' || (!training && slot === 'r')" value="">未裝備</option>
            <LoadoutEffectOptions
              :groups="attackEffectGroups"
              :query="attackSearch"
              :selected="form[slot]"
              :allowed="(id) => fitsAttackSlot(slot, id) && attackAllowed(id)"
              :unavailable="(id) => attackAlreadyEquipped(form, slot, id)"
            />
          </RandomLoadoutField>
        </div>
        <div class="scene-self-footer">
          <div class="scene-self-save">
            <div class="scene-self-actions">
              <UiButton
                label="隨機配招與進場"
                :disabled="
                  disabled ||
                  (attackSlots.every((slot) => locks.includes(slot)) && locks.includes('entrance'))
                "
                @click="randomize"
              />
              <UiButton
                label="隨機外觀"
                :disabled="disabled || !appearance?.canRandomize"
                @click="appearance?.randomize()"
              />
            </div>
            <StatusSlot
              :message="
                error || (loading ? '正在讀取自己的設定…' : saved ? '已套用配招與進場' : '')
              "
              :error="!!error"
              :persistent="loading || !!error"
            />
            <UiButton
              v-if="error"
              label="重試"
              :disabled="loading || pending || locked"
              @click="retry"
            />
          </div>
        </div>
      </UiPanel>

      <div class="scene-self-middle"
        ><UiPanel title="進場" density="compact" class="scene-self-entry">
          <div class="scene-self-entrance">
            <UiField v-model="entranceSearch" label="搜尋進場" :disabled="disabled" />
            <RandomLoadoutField
              label="進場特效"
              :selected-label="entranceEffects.find((e) => e.id === form.entrance)?.label"
              v-model="form.entrance"
              :locked="locks.includes('entrance')"
              @toggle-lock="prefs.toggle('entrance', training)"
              :disabled="disabled"
              @update:model-value="save()"
            >
              <LoadoutEffectOptions
                :groups="entranceEffectGroups"
                :query="entranceSearch"
                :selected="form.entrance"
                :allowed="entranceAllowed"
              />
            </RandomLoadoutField>
          </div>
        </UiPanel>
        <slot name="boss-control"
      /></div>
      <UiPanel title="角色外觀" density="compact" class="scene-self-appearance">
        <SceneSelfAppearance
          ref="appearance"
          :disabled="disabled"
          :locks="locks"
          @toggle-lock="prefs.toggle($event, training)"
        />
      </UiPanel>
    </div>
  </div>
</template>
<style scoped>
.scene-self-settings,
.scene-self-main,
.scene-self-fields,
.scene-self-middle,
.scene-self-entrance {
  display: grid;
  gap: var(--stitch-space-20);
}
.scene-self-settings {
  container-type: inline-size;
}
.scene-self-appearance {
  container: scene-self-appearance / inline-size;
}
.scene-self-attacks {
  container: scene-self-attacks / inline-size;
}
.scene-self-entry {
  container: scene-self-entry / inline-size;
}
.scene-self-fields,
.scene-self-footer {
  align-items: start;
}
.scene-self-middle {
  align-content: start;
}
.scene-self-footer,
.scene-self-save {
  display: grid;
  min-inline-size: 0;
  gap: var(--stitch-space-12);
}
.scene-self-save {
  justify-items: start;
}
.scene-self-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-start;
  gap: var(--stitch-space-16);
}
@container (min-width: 630px) {
  .scene-self-main {
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    align-items: start;
  }
  .scene-self-appearance {
    grid-column: 1 / -1;
  }
}
@container (min-width: 960px) {
  .scene-self-main {
    grid-template-columns: minmax(0, 5fr) minmax(0, 2.75fr) minmax(0, 4.5fr);
  }
  .scene-self-appearance {
    grid-column: auto;
  }
}
@container scene-self-attacks (min-width: 21rem) {
  .scene-self-fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container scene-self-entry (min-width: 26rem) {
  .scene-self-entrance {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
  }
}
</style>
