<script setup lang="ts">
import UiButton from './UiButton.vue';
import UiField from './UiField.vue';

defineProps<{
  label: string;
  selectedLabel?: string;
  disabled?: boolean;
  locked?: boolean;
}>();
const model = defineModel<string>({ required: true });
const emit = defineEmits<{ toggleLock: [] }>();
</script>

<template>
  <div class="random-loadout-field">
    <span class="random-loadout-label" aria-hidden="true">{{ label }}</span>
    <UiField
      class="random-loadout-select"
      label-hidden
      compact-select
      :label="label"
      :selected-label="selectedLabel"
      :title="selectedLabel"
      :model-value="model"
      :disabled="disabled"
      control="select"
      @update:model-value="model = String($event ?? '')"
      ><slot
    /></UiField>
    <UiButton
      class="random-loadout-lock"
      icon="lock"
      icon-only
      :label="'隨機時鎖定' + label"
      :aria-pressed="!!locked"
      :variant="locked ? 'primary' : 'ghost'"
      :disabled="disabled"
      @click="emit('toggleLock')"
    />
  </div>
</template>

<style scoped>
.random-loadout-field {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  column-gap: var(--stitch-space-8);
  min-width: 0;
}
.random-loadout-label {
  grid-column: 1;
  grid-row: 1;
  font-size: var(--stitch-text-label);
}
.random-loadout-lock {
  grid-column: 2;
  grid-row: 1;
  justify-self: end;
}
.random-loadout-select {
  grid-column: 1 / -1;
  grid-row: 2;
}
</style>
