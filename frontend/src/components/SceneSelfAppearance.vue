<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  cosmetics,
  cosmeticSlots,
  readSceneCosmetics,
  type SceneCosmetics,
} from '../contracts/scene-cosmetics';
import { readGachaState } from '../contracts/gacha';
import { readSettings, readCharacterOptions, type Character } from '../contracts/profile';
import { requestJson } from '../services/http';
import {
  groupEffectVariants,
  loadoutSelectionLabel,
  matchesEffectName,
} from '../services/effect-variants';
import { useLobbyStore } from '../stores/lobby';
import StatusSlot from './StatusSlot.vue';
import UiButton from './UiButton.vue';
import UiField from './UiField.vue';
import RandomLoadoutField from './RandomLoadoutField.vue';
import type { RandomLock } from '../stores/random-locks';
import LoadoutEffectOptions from './LoadoutEffectOptions.vue';

const props = defineProps<{ disabled?: boolean; locks: RandomLock[] }>();
const emit = defineEmits<{ toggleLock: [field: RandomLock] }>();
const lobby = useLobbyStore();
const slots = ['mount', 'tombstone', 'trail', 'title', 'name', 'outfit'] as const;
type Slot = (typeof slots)[number];
const groups = new Map(
  slots
    .filter((slot) => slot !== 'title' && slot !== 'name')
    .map((slot) => [
      slot as Slot,
      groupEffectVariants(
        cosmetics.filter(
          (item) => item.slot === slot && (slot !== 'outfit' || item.art === 'back-wings'),
        ),
      ),
    ]),
);
const cosmeticGroups = (slot: Slot) => groups.get(slot);
function cosmeticLabel(slot: Slot) {
  const id = selected.value[slot] || '';
  const fallback = options.value.get(slot)?.find((entry) => entry.value === id)?.label || '未裝備';
  return loadoutSelectionLabel(cosmeticGroups(slot) ?? [], id, fallback, true);
}
const selected = ref<SceneCosmetics>({});
const owned = ref(new Set<string>());
const characters = ref<Character[]>([]);
const characterId = ref('');
const search = ref('');
const loading = ref(true);
const pending = ref(false);
const message = ref('');
const failed = ref(false);
const controller = new AbortController();
const busy = computed(() => props.disabled || loading.value || pending.value);
const characterOptions = computed(() =>
  characters.value.map(({ id, name }) => ({ value: id, label: name })),
);
const filteredCharacters = computed(() =>
  characterOptions.value.filter(({ value, label }) =>
    matchesEffectName(search.value, label, value, characterId.value),
  ),
);
const options = computed(
  () =>
    new Map(
      slots.map((slot) => [
        slot,
        [
          { label: '未裝備', value: '' },
          ...cosmetics
            .filter((item) => item.slot === slot && (item.starter || owned.value.has(item.id)))
            .filter((item) => slot !== 'outfit' || item.art === 'back-wings')
            .filter((item) => !item.characterId || item.characterId === characterId.value)
            .map(({ id, label }) => ({ value: id, label })),
        ],
      ]),
    ),
);
const signal = controller.signal;
function searchOptions(slot: Slot) {
  return (options.value.get(slot) || []).filter(
    ({ value, label }) =>
      !value || matchesEffectName(search.value, label, value, selected.value[slot] || ''),
  );
}

async function load() {
  loading.value = true;
  failed.value = false;
  message.value = '';
  try {
    const [data, equipped, settings, choices] = await Promise.all([
      requestJson('/api/gacha', { signal }),
      requestJson('/api/profile/scene-cosmetics', { signal }),
      requestJson('/api/profile/settings', { signal }),
      requestJson('/api/profile/options', { signal }),
    ]);
    if (signal.aborted) return;
    owned.value = new Set(
      readGachaState(data)
        .items.filter((item) => item.kind === 'cosmetics' && item.owned)
        .map((item) => item.id),
    );
    selected.value = readSceneCosmetics(equipped);
    characterId.value = readSettings(settings).appearance.characterId;
    characters.value = readCharacterOptions(choices).characters;
  } catch (error) {
    if (!signal.aborted) {
      failed.value = true;
      message.value = error instanceof Error ? error.message : '無法讀取角色外觀';
    }
  } finally {
    loading.value = false;
  }
}
async function updateAppearance(save: () => Promise<void>) {
  if (busy.value) return;
  pending.value = true;
  failed.value = false;
  message.value = '';
  try {
    await save();
    if (signal.aborted) return;
    await lobby.sync();
    if (!signal.aborted) message.value = '已套用';
  } catch (error) {
    if (!signal.aborted) {
      failed.value = true;
      message.value = error instanceof Error ? error.message : '無法套用外觀';
    }
  } finally {
    pending.value = false;
  }
}
function equip(slot: Slot, value: string) {
  if (
    selected.value[slot] === value ||
    !options.value.get(slot)?.some((item) => item.value === value)
  )
    return;
  void updateAppearance(async () => {
    const data = await requestJson('/api/profile/scene-cosmetics', {
      method: 'POST',
      body: { slot, id: value || null },
      signal,
    });
    if (!signal.aborted) selected.value = readSceneCosmetics(data);
  });
}
const characterModel = computed({ get: () => characterId.value, set: chooseCharacter });
function chooseCharacter(id: string) {
  if (!id || id === characterId.value || !characters.value.some((entry) => entry.id === id)) return;
  void updateAppearance(() => saveCharacter(id));
}
async function saveCharacter(id: string) {
  await requestJson('/api/profile/appearance', {
    method: 'POST',
    body: { version: 5, characterId: id, expression: 'neutral' },
    signal,
  });
  if (!signal.aborted) {
    characterId.value = id;
    window.dispatchEvent(new Event('profile-updated'));
  }
}

const appearanceFields = ['character', ...slots] as const;
const canRandomize = computed(
  () =>
    !busy.value &&
    characters.value.length > 0 &&
    appearanceFields.some((field) => !props.locks.includes(field)),
);
function pickDifferent(choices: string[], current: string) {
  const alternatives = choices.filter((id) => id !== current);
  return alternatives[Math.floor(Math.random() * alternatives.length)] ?? current;
}
function randomize() {
  if (!canRandomize.value) return;
  void updateAppearance(async () => {
    if (!props.locks.includes('character')) {
      const lockedItems = slots
        .filter((slot) => props.locks.includes(slot))
        .map((slot) => cosmetics.find(({ id }) => id === selected.value[slot])?.characterId)
        .filter(Boolean);
      const choices = characters.value.filter(({ id }) =>
        lockedItems.every((owner) => owner === id),
      );
      const next = pickDifferent(
        choices.map(({ id }) => id),
        characterId.value,
      );
      if (next !== characterId.value) await saveCharacter(next);
    }
    for (const slot of slots) {
      if (signal.aborted || props.locks.includes(slot)) continue;
      const previous = selected.value[slot] || '';
      const ids = (options.value.get(slot) || []).map(({ value }) => value).filter(Boolean);
      const id = pickDifferent(ids, ids.includes(previous) ? previous : '') || null;
      if (id === (previous || null)) continue;
      const data = await requestJson('/api/profile/scene-cosmetics', {
        method: 'POST',
        body: { slot, id },
        signal,
      });
      if (!signal.aborted) selected.value = readSceneCosmetics(data);
    }
  });
}
defineExpose({ randomize, canRandomize });
onMounted(load);
onBeforeUnmount(() => controller.abort());
</script>

<template>
  <UiField v-model="search" label="搜尋角色外觀" :disabled="busy" />
  <div class="scene-self-cosmetics">
    <RandomLoadoutField
      label="遊戲角色"
      v-model="characterModel"
      :selected-label="characterOptions.find((entry) => entry.value === characterId)?.label"
      :locked="locks.includes('character')"
      :disabled="busy || !characterOptions.length"
      @toggle-lock="emit('toggleLock', 'character')"
    >
      <option v-for="option in filteredCharacters" :key="option.value" :value="option.value">{{
        option.label
      }}</option>
    </RandomLoadoutField>
    <RandomLoadoutField
      v-for="slot in slots"
      :key="slot"
      :label="cosmeticSlots[slot]"
      :model-value="selected[slot] || ''"
      :selected-label="cosmeticLabel(slot)"
      :disabled="busy || !characters.length"
      :locked="locks.includes(slot)"
      @toggle-lock="emit('toggleLock', slot)"
      @update:model-value="equip(slot, String($event ?? ''))"
    >
      <template v-if="cosmeticGroups(slot)">
        <option value="">未裝備</option>
        <LoadoutEffectOptions
          :groups="cosmeticGroups(slot) ?? []"
          :query="search"
          :selected="selected[slot] || ''"
          :allowed="(id) => options.get(slot)?.some((item) => item.value === id) ?? false"
          cosmetic-names
        />
      </template>
      <option
        v-else
        v-for="option in searchOptions(slot)"
        :key="option.value"
        :value="option.value"
      >
        {{ option.label }}
      </option>
    </RandomLoadoutField>
  </div>
  <StatusSlot
    :message="message || (loading ? '正在讀取角色外觀…' : '')"
    :error="failed"
    :persistent="failed || loading"
  />
  <UiButton v-if="failed && !characters.length" label="重新讀取外觀" @click="load" />
</template>

<style scoped>
.scene-self-cosmetics {
  display: grid;
  align-items: start;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--stitch-space-12);
}
@container scene-self-appearance (min-width: 18rem) {
  .scene-self-cosmetics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container scene-self-appearance (min-width: 26rem) {
  .scene-self-cosmetics {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
