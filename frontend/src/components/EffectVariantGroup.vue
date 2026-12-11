<script setup lang="ts" generic="T extends EffectVersion">
import { computed, ref } from 'vue';
import { effectVersionLabel, type EffectVersion } from '../services/effect-variants';
import UiField from './UiField.vue';

const props = defineProps<{
  original: T;
  versions: readonly T[];
  preferred: readonly string[];
  allowed: (id: string) => boolean;
  versionLabel?: (effect: T) => string;
}>();
const emit = defineEmits<{ preview: [id: string] }>();
defineSlots<{ default(props: { effect: T }): unknown; actions?(props: { effect: T }): unknown }>();
const picked = ref('');
const ownedVersions = computed(() => props.versions.filter((effect) => props.allowed(effect.id)));
const selected = computed(() => {
  const find = (id: string) => ownedVersions.value.find((effect) => effect.id === id);
  return (
    find(picked.value) ??
    props.preferred.map(find).find(Boolean) ??
    ownedVersions.value[0] ??
    props.original
  );
});
function label(effect: T) {
  if (props.versionLabel) return props.versionLabel(effect);
  return effectVersionLabel(effect, props.original);
}
function change(id: string | number | null | undefined) {
  if (typeof id !== 'string' || !ownedVersions.value.some((effect) => effect.id === id)) return;
  picked.value = id;
  emit('preview', id);
}
</script>

<template>
  <div class="effect-variant-group">
    <slot :effect="selected" />
    <UiField
      v-if="versions.length > 1"
      control="select"
      :label="original.label + '版本'"
      label-hidden
      :model-value="selected.id"
      :selected-label="label(selected)"
      :disabled="!ownedVersions.length"
      @update:model-value="change"
    >
      <option
        v-for="effect in versions"
        :key="effect.id"
        :value="effect.id"
        :disabled="!allowed(effect.id)"
      >
        {{ label(effect) }}
      </option>
    </UiField>
    <slot name="actions" :effect="selected" />
  </div>
</template>

<style scoped>
.effect-variant-group {
  display: grid;
  grid-template-rows: 1fr;
  grid-auto-rows: auto;
  gap: var(--stitch-gap-label);
  min-inline-size: 0;
}
</style>
