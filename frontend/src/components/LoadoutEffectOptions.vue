<script setup lang="ts">
import { computed } from 'vue';
import {
  loadoutVersionLabel,
  matchesEffectName,
  type EffectVersion,
} from '../services/effect-variants';

const props = defineProps<{
  groups: readonly { original: EffectVersion; versions: readonly EffectVersion[] }[];
  selected: string;
  query?: string;
  allowed?: (id: string) => boolean;
  unavailable?: (id: string) => boolean;
  cosmeticNames?: boolean;
}>();

const visible = computed(() =>
  props.groups
    .map(({ original, versions }) => {
      const title = props.cosmeticNames ? original.label.split('・')[0] : original.label;
      return {
        original: { ...original, label: title },
        versions: versions.filter(
          ({ id, label }) =>
            (props.allowed?.(id) ?? true) &&
            matchesEffectName(props.query ?? '', label, id, props.selected),
        ),
      };
    })
    .filter(({ versions }) => versions.length),
);
</script>

<template>
  <optgroup v-for="{ original, versions } in visible" :key="original.id" :label="original.label">
    <option
      v-for="version in versions"
      :key="version.id"
      :value="version.id"
      :disabled="unavailable?.(version.id)"
      >{{ loadoutVersionLabel(version, original) }}</option
    >
  </optgroup>
</template>
