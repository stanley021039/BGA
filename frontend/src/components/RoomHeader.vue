<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoomStore } from '../stores/room';
import RoomInvite from './RoomInvite.vue';
import RoomGameSwitcher from './RoomGameSwitcher.vue';
import SpectatorRoster from './SpectatorRoster.vue';
import UiButton from './UiButton.vue';
import UiPopover from './UiPopover.vue';
import StatusSlot from './StatusSlot.vue';
import '../styles/room-header.scss';
const props = defineProps<{ title: string; focused: boolean; observerCode?: string }>();
const emit = defineEmits<{ integrated: [value: boolean] }>();
const room = useRoomStore(),
  ready = ref(false),
  navigation = ref<InstanceType<typeof UiPopover> | null>(null),
  notice = ref('');
const integrated = computed(() => ready.value && !props.focused);
const code = computed(() => props.observerCode ?? room.code);
let timer: ReturnType<typeof setTimeout> | null = null,
  disposed = false;
watch(integrated, (value) => emit('integrated', value), { immediate: true });
watch(
  () => room.scope,
  () => {
    notice.value = '';
    navigation.value?.close(false);
  },
);
onMounted(async () => {
  await nextTick();
  if (!disposed) ready.value = !!document.getElementById('vue-room-header-portal');
});
onBeforeUnmount(() => {
  disposed = true;
  if (timer) clearTimeout(timer);
  emit('integrated', false);
});
async function copyCode() {
  const scope = room.scope,
    value = code.value;
  try {
    if (!navigator.clipboard) throw Error();
    await navigator.clipboard.writeText(value);
    if (!disposed && scope === room.scope) notice.value = '房間代碼已複製。';
  } catch {
    if (!disposed && scope === room.scope)
      notice.value = '無法自動複製，請選取房間代碼 ' + value + '。';
  }
  if (disposed || scope !== room.scope) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    notice.value = '';
  }, 5000);
}
</script>
<template>
  <Teleport to="#vue-room-header-portal" :disabled="!integrated">
    <nav
      class="vue-room-topbar"
      :class="{ 'is-local': !integrated }"
      :aria-label="title + '房間操作'"
    >
      <div class="vue-room-topbar-context"
        ><UiButton
          class="vue-room-code-button"
          :label="'複製房間代碼 ' + code"
          :caption="'房間 ' + code"
          @click="copyCode" /><RoomInvite v-if="!observerCode" /><SpectatorRoster
          v-if="room.snapshot?.viewerNames"
          :key="room.code"
          :names="room.snapshot.viewerNames"
      /></div>
      <div v-if="$slots.navigation" class="vue-room-topbar-navigation"
        ><slot name="navigation"
      /></div>
      <div class="vue-room-topbar-actions"
        ><RoomGameSwitcher v-if="!observerCode" /><div
          v-if="$slots['game-actions']"
          class="vue-room-game-actions"
          ><slot name="game-actions" /></div
        ><UiButton
          variant="secondary"
          icon="settings"
          caption="更多"
          label="更多房間功能與導覽"
          class="vue-room-nav-more"
          aria-haspopup="dialog"
          :aria-expanded="!!navigation?.visible"
          aria-controls="vue-room-navigation"
          @click="navigation?.open($event.currentTarget as HTMLElement)" /><slot
      /></div>
      <div class="vue-room-code-feedback"><StatusSlot :message="notice" /></div>
    </nav>
  </Teleport>
  <UiPopover id="vue-room-navigation" ref="navigation" title="更多功能" keep-mounted
    ><div v-if="$slots.more" class="vue-room-more-actions" @click="navigation?.close(false)"
      ><slot name="more" /></div
    ><nav class="vue-room-navigation-menu" aria-label="房間導覽"
      ><a href="/">遊戲大廳</a><a href="/draw-words">你畫我猜題庫</a
      ><a href="/community?tab=questions">同頻俱樂部題庫</a><a href="/gifts">送禮達人題庫</a
      ><a href="/community?tab=issues">留言板</a></nav
    ></UiPopover
  >
</template>
