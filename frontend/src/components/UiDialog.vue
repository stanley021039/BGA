<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId } from 'vue';
import UiButton from './UiButton.vue';
defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{
    title: string;
    titleHidden?: boolean;
    compact?: boolean;
    wide?: boolean;
    outlineColor?: string;
    fullViewport?: boolean;
    dismissible?: boolean;
    restoreFocus?: boolean;
    teleport?: boolean;
  }>(),
  { dismissible: true, restoreFocus: true, teleport: false },
);
const emit = defineEmits<{ closing: []; closed: [] }>();
const dialog = ref<HTMLDialogElement | null>(null),
  visible = ref(false),
  headingId = useId();
let trigger: HTMLElement | null = null;
async function open(source?: HTMLElement) {
  if (dialog.value?.open) return;
  trigger =
    source || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  visible.value = true;
  dialog.value?.showModal();
  await nextTick();
  if (!dialog.value?.open) return;
  const selected = dialog.value.querySelector<HTMLElement>('[aria-pressed="true"]');
  (selected || dialog.value).focus({ preventScroll: true });
}
function close() {
  if (dialog.value?.open) {
    emit('closing');
    dialog.value.close();
  }
}
function cancel(event: Event) {
  if (!props.dismissible) event.preventDefault();
  else emit('closing');
}
function closed() {
  if (dialog.value?.open) return;
  visible.value = false;
  if (props.restoreFocus && trigger?.isConnected) trigger.focus();
  emit('closed');
}
onBeforeUnmount(close);
defineExpose({ open, close });
</script>
<template>
  <Teleport to="body" :disabled="!teleport">
    <dialog
      ref="dialog"
      v-bind="$attrs"
      tabindex="-1"
      data-ui-owner="vue"
      autofocus
      class="vue-dialog ui-dialog vue-stitch-dialog"
      :class="{
        'vue-dialog-compact': compact,
        'vue-dialog-wide': wide,
        'vue-dialog-full-viewport': fullViewport,
      }"
      :style="outlineColor ? { borderColor: outlineColor } : undefined"
      :aria-labelledby="headingId"
      @cancel="cancel"
      @close="closed"
    >
      <header class="vue-dialog-header" :class="{ 'is-title-hidden': titleHidden }"
        ><h2 :id="headingId" :class="{ 'ui-sr-only': titleHidden }">{{ title }}</h2
        ><slot name="header-actions" /><slot name="close"
          ><UiButton
            icon="close"
            icon-only
            :caption="titleHidden ? undefined : '關閉'"
            :label="'關閉' + title"
            :disabled="!dismissible"
            @click="close" /></slot
      ></header>
      <slot name="before-content" />
      <div v-if="visible" class="vue-dialog-content"><slot /></div>
    </dialog>
  </Teleport>
</template>
<style scoped>
.vue-dialog[open] {
  pointer-events: auto;
  visibility: visible;
  white-space: normal;
}
.vue-dialog-header.is-title-hidden {
  justify-content: flex-end;
}
</style>
