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
    <UiField
      :label="label"
      :selected-label="selectedLabel"
      :model-value="model"
      :disabled="disabled"
      control="select"
      @update:model-value="model = String($event ?? '')"
      ><slot
    /></UiField>
    <UiButton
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
  align-items: end;
  gap: var(--stitch-space-8);
  min-width: 0;
}
</style>
