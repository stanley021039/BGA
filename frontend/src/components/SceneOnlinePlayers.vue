<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { sceneInputBlocked } from '../services/scene-controls';
import UiDialog from './UiDialog.vue';
import UiList from './UiList.vue';
import UiListRow from './UiListRow.vue';
import UiNotice from './UiNotice.vue';

const props = defineProps<{
  enabled: boolean;
  stage: HTMLElement | null;
  players: { id: string; name: string }[];
  selfId?: string;
}>();
const dialog = ref<InstanceType<typeof UiDialog> | null>(null);
let holdingTab = false;

function openRoster(event: KeyboardEvent) {
  if (event.key !== 'Tab') return;
  if (holdingTab) {
    event.preventDefault();
    return;
  }
  if (
    !props.enabled ||
    event.shiftKey ||
    event.ctrlKey ||
    event.altKey ||
    event.metaKey ||
    event.isComposing ||
    event.repeat ||
    event.defaultPrevented ||
    sceneInputBlocked()
  )
    return;
  const focus = document.activeElement;
  if (focus !== props.stage && focus !== document.body && focus !== document.documentElement)
    return;
  if (!dialog.value) return;
  event.preventDefault();
  holdingTab = true;
  void dialog.value.open(props.stage || undefined);
}
function closeRoster() {
  if (!holdingTab) return;
  holdingTab = false;
  dialog.value?.close();
}
function releaseTab(event: KeyboardEvent) {
  if (event.key === 'Tab') closeRoster();
}
function onVisibilityChange() {
  if (document.hidden) closeRoster();
}
watch(
  () => props.enabled,
  (enabled) => {
    if (!enabled) closeRoster();
  },
);
onMounted(() => {
  document.addEventListener('keydown', openRoster);
  document.addEventListener('keyup', releaseTab);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('blur', closeRoster);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', openRoster);
  document.removeEventListener('keyup', releaseTab);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  window.removeEventListener('blur', closeRoster);
});
</script>

<template>
  <UiDialog ref="dialog" title="線上玩家" compact>
    <UiList v-if="players.length" as="ul">
      <UiListRow v-for="player in players" :key="player.id" as="li" :active="player.id === selfId">
        {{ player.name }}{{ player.id === selfId ? '（你）' : '' }}
      </UiListRow>
    </UiList>
    <UiNotice v-else message="目前沒有其他線上玩家。" persistent />
  </UiDialog>
</template>
