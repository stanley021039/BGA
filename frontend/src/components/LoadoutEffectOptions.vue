<script setup lang="ts">
import { computed } from 'vue';
import {
  loadoutGroupTitle,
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
      const title = loadoutGroupTitle(original, props.cosmeticNames);
      return {
        original: { ...original, label: title },
        versions: versions.filter(
          (version) =>
            (props.allowed?.(version.id) ?? true) &&
            (matchesEffectName(props.query ?? '', version.label, version.id, props.selected) ||
              matchesEffectName(
                props.query ?? '',
                loadoutVersionLabel(version, { ...original, label: title }),
                version.id,
                props.selected,
              )),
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
      >{{
        version.id === original.id ? '原版' : '（' + loadoutVersionLabel(version, original) + '）'
      }}</option
    >
  </optgroup>
</template>
