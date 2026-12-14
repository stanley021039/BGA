<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import { useRoomStore } from '../stores/room';
import { useRequests } from '../composables/requests';
import { gamePath } from '../contracts/room';
import { record, text } from '../services/validation';
import UiButton from './UiButton.vue';
import UiDialog from './UiDialog.vue';
import StatusSlot from './StatusSlot.vue';
import { useInvitationsStore } from '../stores/invitations';
import { useSessionStore } from '../stores/session';
import PlayerAvatar from './PlayerAvatar.vue';
import UiTabs from './UiTabs.vue';
const props = defineProps<{ arenaRoomId?: string; arenaRoomName?: string }>();
const room = useRoomStore(),
  requests = useRequests(),
  dialog = ref<InstanceType<typeof UiDialog> | null>(null),
  origin = ref(location.origin),
  notice = ref('');
const invites = useInvitationsStore(),
  session = useSessionStore(),
  opened = ref(false);
const tab = ref('online'),
  prefix = useId();
const arenaMode = computed(() => props.arenaRoomId !== undefined);
const targetCode = computed(() => (arenaMode.value ? props.arenaRoomId || '' : room.code));
const targetKind = computed((): 'arena' | 'room' => (arenaMode.value ? 'arena' : 'room'));
const targetScope = computed(() =>
  arenaMode.value ? 'arena:' + targetCode.value : 'room:' + room.scope,
);
let owned: { code: string; kind: 'arena' | 'room' } | null = null;
const link = computed(() =>
  arenaMode.value
    ? origin.value + '/arena?room=' + encodeURIComponent(targetCode.value)
    : origin.value + '/' + gamePath(room.type) + '/' + room.code,
);
void requests
  .request('/api/info')
  .then((value) => {
    const preferred = text(record(value).preferred);
    if (preferred) {
      const url = new URL(preferred);
      if (['https:', 'http:'].includes(url.protocol)) origin.value = url.origin;
    }
  })
  .catch(() => {
    /* Current origin remains a usable invitation. */
  });
async function online(scope: string) {
  if (!session.user)
    try {
      await session.refresh();
    } catch {
      if (opened.value && scope === targetScope.value)
        notice.value = '線上邀請暫時無法載入，可重新整理或手動複製連結。';
      return;
    }
  if (opened.value && scope === targetScope.value && session.user && owned)
    invites.openSender(owned.code, owned.kind);
}
function reload() {
  if (!invites.senderOpen || !session.user) void online(targetScope.value);
  else void invites.loadCandidates();
}
async function open(source: HTMLElement) {
  const scope = targetScope.value;
  opened.value = true;
  owned = { code: targetCode.value, kind: targetKind.value };
  if (arenaMode.value) tab.value = 'online';
  notice.value = '';
  await dialog.value?.open(source);
  void online(scope);
  if (!arenaMode.value) await copyLink();
}
async function copyLink() {
  const scope = targetScope.value,
    url = link.value;
  try {
    const copy = navigator.clipboard?.writeText(url);
    if (!copy) throw Error();
    await copy;
    if (opened.value && scope === targetScope.value) notice.value = '邀請連結已複製。';
  } catch {
    if (opened.value && scope === targetScope.value)
      notice.value = '可選取下方連結，手動複製給朋友。';
  }
}
function close() {
  opened.value = false;
  if (owned && invites.senderCode === owned.code && (invites.senderKind || 'room') === owned.kind)
    invites.closeSender();
  owned = null;
}
watch(
  () => [targetScope.value, arenaMode.value ? false : room.terminal],
  () => {
    close();
    dialog.value?.close();
  },
);
watch(
  () => [invites.senderOpen, invites.senderCode, invites.senderKind],
  () => {
    if (
      opened.value &&
      owned &&
      invites.senderOpen &&
      (invites.senderCode !== owned.code || invites.senderKind !== owned.kind)
    ) {
      owned = null;
      opened.value = false;
      dialog.value?.close();
    }
  },
);
onBeforeUnmount(close);
</script>
<template>
  <UiButton
    variant="secondary"
    class="vue-room-invite-trigger"
    icon="invite"
    :caption="arenaMode ? '邀請玩家' : '邀請朋友'"
    :label="arenaMode ? '邀請玩家' : '邀請朋友加入這桌'"
    :disabled="arenaMode ? !targetCode : !room.seat"
    @click="open($event.currentTarget as HTMLElement)"
  />
  <UiDialog
    ref="dialog"
    :title="arenaMode ? '邀請競技場玩家' : '邀請朋友'"
    compact
    @closing="close"
    teleport
  >
    <UiTabs
      v-model="tab"
      :items="[
        { id: 'online', label: arenaMode ? '線上玩家' : '線上朋友' },
        { id: 'link', label: '邀請連結' },
      ]"
      label="邀請方式"
      :id-prefix="prefix + '-tab'"
      :panel-prefix="prefix + '-panel'"
    />
    <StatusSlot :message="notice" />
    <div
      v-show="tab === 'online'"
      :id="prefix + '-panel-online'"
      role="tabpanel"
      :aria-labelledby="prefix + '-tab-online'"
      class="vue-room-invite-panel"
    >
      <StatusSlot
        persistent
        :message="invites.candidateLoading ? '正在取得線上朋友…' : invites.candidateMessage"
        :error="invites.candidateFailed"
      />
      <div class="vue-invitation-list"
        ><article v-for="person in invites.users" :key="person.id"
          ><PlayerAvatar :name="person.name" :avatar="person.avatar" /><strong>{{
            person.name
          }}</strong
          ><UiButton
            icon="invite"
            :label="person.pending ? '已邀請' : '邀請'"
            :disabled="person.pending || !invites.canInvite"
            :pending="invites.sending.has(person.id)"
            @click="invites.send(person)" /></article
      ></div>
      <UiButton
        icon="refresh"
        :label="arenaMode ? '重新取得線上玩家' : '重新取得線上朋友'"
        :disabled="invites.candidateLoading"
        @click="reload"
      />
    </div>
    <div
      v-show="tab === 'link'"
      :id="prefix + '-panel-link'"
      role="tabpanel"
      :aria-labelledby="prefix + '-tab-link'"
      class="vue-room-invite-panel"
      ><label
        >{{ arenaMode ? '競技場邀請連結' : '這桌的邀請連結'
        }}<input
          :value="link"
          readonly
          @focus="($event.target as HTMLInputElement).select()" /></label
      ><UiButton label="複製邀請連結" @click="copyLink" /><p v-if="arenaMode"
        >邀請玩家加入「{{ arenaRoomName || '競技場' }}」，對方確認後可選隊或觀戰。</p
      ><p v-else>朋友登入後可直接加入；房間代碼為 {{ room.code }}。</p></div
    >
  </UiDialog>
</template>
