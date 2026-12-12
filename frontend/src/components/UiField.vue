<script setup lang="ts">
import { computed, useAttrs, useId, type StyleValue } from 'vue';
import UiIcon from './UiIcon.vue';
// A labelled input, select (dropdown) or textarea (Figma 03 C07 「按鈕與表單」).
// class/style belong to the label; the remaining attributes belong to the control.
defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{
    label: string;
    labelHidden?: boolean;
    prominentLabel?: boolean;
    control?: 'input' | 'select' | 'textarea';
    options?: readonly { value: string | number; label: string; disabled?: boolean }[];
    hint?: string;
    error?: string;
    reserveMessage?: boolean;
    selectedLabel?: string;
    compactSelect?: boolean;
    id?: string;
  }>(),
  { control: 'input', reserveMessage: undefined },
);
const [model, modifiers] = defineModel<string | number | null | undefined, 'number' | 'trim'>({
  set(value) {
    if (modifiers.trim && typeof value === 'string') return value.trim();
    if (modifiers.number && typeof value === 'string' && value.trim() !== '') {
      const number = Number(value);
      return Number.isNaN(number) ? value : number;
    }
    return value;
  },
});
const attrs = useAttrs(),
  generatedId = useId();
const fieldId = computed(() => props.id || generatedId),
  messageId = computed(() => fieldId.value + '-message');
const hasMessageSlot = computed(
  () => props.reserveMessage ?? (props.hint !== undefined || props.error !== undefined),
);
const controlAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs;
  const describedBy = [rest['aria-describedby'], props.hint || props.error ? messageId.value : '']
    .filter(Boolean)
    .join(' ');
  return {
    ...rest,
    id: fieldId.value,
    class: 'ui-field-control',
    'aria-describedby': describedBy || undefined,
    'aria-invalid': props.error ? ('true' as const) : undefined,
  };
});
</script>
<template>
  <label
    class="ui-field"
    :class="attrs.class"
    :style="attrs.style as StyleValue"
    :for="fieldId"
    :data-control="control"
    :data-invalid="error ? '' : undefined"
    ><span
      class="ui-field-label"
      :class="{ 'ui-sr-only': labelHidden }"
      :data-prominent="prominentLabel || undefined"
      >{{ label }}</span
    ><span v-if="control === 'select' && selectedLabel !== undefined" class="ui-field-select-wrap">
      <span
        class="ui-field-control ui-field-select-display"
        :class="{ 'ui-field-select-compact': compactSelect }"
        aria-hidden="true"
      >
        <span class="ui-field-select-label">
          <template v-if="compactSelect">
            <span
              v-for="(line, index) in selectedLabel.split('\n')"
              :key="index"
              class="ui-field-select-line"
              :style="{ '--select-label-length': Math.max(1, Array.from(line).length) }"
              >{{ line }}</span
            >
          </template>
          <template v-else>{{ selectedLabel }}</template>
        </span>
        <UiIcon v-if="!compactSelect" name="next" class="ui-field-select-chevron" />
      </span>
      <select v-model="model" v-bind="controlAttrs" class="ui-field-select-native"
        ><slot
          ><option
            v-for="option in options"
            :key="option.value"
            :value="option.value"
            :disabled="option.disabled"
            >{{ option.label }}</option
          ></slot
        ></select
      > </span
    ><select v-else-if="control === 'select'" v-model="model" v-bind="controlAttrs"
      ><slot
        ><option
          v-for="option in options"
          :key="option.value"
          :value="option.value"
          :disabled="option.disabled"
          >{{ option.label }}</option
        ></slot
      ></select
    ><textarea v-else-if="control === 'textarea'" v-model="model" v-bind="controlAttrs" /><input
      v-else
      v-model="model"
      v-bind="controlAttrs"
    /><span
      v-if="hasMessageSlot"
      class="ui-field-message-slot"
      :tabindex="hint || error ? 0 : undefined"
      :role="hint || error ? 'region' : undefined"
      :aria-label="hint || error ? label + '的欄位說明' : undefined"
      ><span
        v-if="hint || error"
        :id="messageId"
        class="ui-field-message"
        :role="error ? 'alert' : undefined"
        >{{ error || hint }}</span
      ></span
    ></label
  >
</template>

<style scoped>
.ui-field {
  position: relative;
}
:root body .ui-field,
:root body .ui-field-label {
  font-family: var(--stitch-font-family);
  font-size: var(--stitch-text-label);
  line-height: var(--stitch-line-height-body);
}
:root body .ui-field-control {
  font-size: var(--stitch-text-input);
  line-height: var(--stitch-line-height-body);
}
:root body .ui-field-label[data-prominent] {
  font-size: var(--stitch-text-section);
}
.ui-field-message-slot {
  box-sizing: border-box;
  display: block;
  inline-size: 100%;
  min-inline-size: 0;
  block-size: var(--stitch-field-message-height);
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-gutter: stable;
  font-size: var(--stitch-text-hint);
  line-height: var(--stitch-line-height-body);
}
.ui-field-select-wrap {
  position: relative;
  display: block;
  min-inline-size: 0;
}
:root body .ui-field-select-display {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--stitch-space-8);
  white-space: normal;
}
.ui-field-select-label {
  min-inline-size: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
:root body .ui-field-select-compact {
  padding-inline: var(--stitch-space-8);
}
.ui-field-select-compact .ui-field-select-label {
  flex: 1 1 0;
  container-type: inline-size;
}
.ui-field-select-line {
  display: block;
  font-size: clamp(
    var(--stitch-text-hint),
    calc(100cqi / var(--select-label-length)),
    var(--stitch-text-input)
  );
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ui-field-select-chevron {
  flex: none;
  transform: rotate(90deg);
}
:root body .ui-field-select-native {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  opacity: 0;
  cursor: pointer;
}
.ui-field-select-wrap:has(select:focus-visible) .ui-field-select-display {
  outline: var(--stitch-focus-ring);
  outline-offset: var(--stitch-focus-offset);
}
.ui-field-select-wrap:has(select:disabled) .ui-field-select-display {
  background: var(--stitch-surface-subtle);
  color: var(--stitch-muted);
}
.ui-field[data-invalid] .ui-field-select-display {
  border-color: var(--stitch-danger-line);
  background: var(--stitch-danger-bg);
}
.ui-field-message-slot:focus-visible {
  outline: var(--stitch-focus-ring);
  outline-offset: var(--stitch-focus-offset);
}
.ui-field-message-slot > .ui-field-message {
  display: block;
  min-inline-size: 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
@media (max-width: 760px) {
  .ui-field-message-slot {
    block-size: var(--stitch-field-message-height-mobile);
  }
}
</style>
