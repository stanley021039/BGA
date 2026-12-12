<script setup lang="ts">
import { ref, useId } from 'vue';
import UiButton from './UiButton.vue';
import UiDialog from './UiDialog.vue';
import UiTabs from './UiTabs.vue';
import UiPanel from './UiPanel.vue';
import UiField from './UiField.vue';
import FrameChoices from './FrameChoices.vue';
import SceneBotPanel from './SceneBotPanel.vue';
import SceneBossPanel from './SceneBossPanel.vue';
import SceneSelfPanel from './SceneSelfPanel.vue';
import SceneBossControl from './SceneBossControl.vue';
const emit = defineEmits<{
  trainingSettings: [settings: { q: string; w: string; e: string; r: string; entrance: string }];
}>();
withDefaults(
  defineProps<{ botsLocked?: boolean; variant?: 'secondary' | 'ghost'; caption?: string }>(),
  {
    variant: 'secondary',
  },
);
const dialog = ref<InstanceType<typeof UiDialog> | null>(null);
const opened = ref(false),
  tab = ref('self');
const mediaSearch = ref('');
const prefix = 'scene-npc-' + useId();
const training =
  location.pathname === '/arena' && new URLSearchParams(location.search).has('training');
const arena = location.pathname === '/arena' && !training;
const tabs = [
  { id: 'self', label: '個人化' },
  { id: 'bots', label: '機器人', count: arena ? '固定主動攻擊' : '最多5隻' },
  { id: 'bosses', label: 'Boss', count: arena || training ? '最多1隻' : '最多5隻' },
  { id: 'media', label: '播放器' },
];
function open() {
  opened.value = true;
  dialog.value?.open();
}
</script>
<template>
  <UiButton
    label="個人化／機器人／Boss"
    :caption="caption"
    icon="users"
    :variant="variant"
    @click="open"
  />
  <UiDialog ref="dialog" title="個人化／機器人／Boss" wide @closed="opened = false">
    <template #before-content>
      <UiTabs
        v-if="opened"
        class="scene-npc-tabs"
        v-model="tab"
        :items="tabs"
        label="角色設定類型"
        :id-prefix="prefix"
        :panel-prefix="prefix + '-panel'"
      />
    </template>
    <div v-if="opened" class="scene-npc-controls">
      <div
        v-show="tab === 'self'"
        :id="prefix + '-panel-self'"
        role="tabpanel"
        :aria-labelledby="prefix + '-self'"
      >
        <SceneSelfPanel
          v-if="tab === 'self'"
          :locked="botsLocked"
          @training-settings="emit('trainingSettings', $event)"
        >
          <template v-if="!arena" #boss-control>
            <SceneBossControl :locked="botsLocked" />
          </template>
        </SceneSelfPanel>
      </div>
      <div
        v-show="tab === 'bots'"
        :id="prefix + '-panel-bots'"
        role="tabpanel"
        :aria-labelledby="prefix + '-bots'"
      >
        <SceneBotPanel :locked="botsLocked" @preview="dialog?.close()" />
      </div>
      <div
        v-show="tab === 'bosses'"
        :id="prefix + '-panel-bosses'"
        role="tabpanel"
        :aria-labelledby="prefix + '-bosses'"
      >
        <SceneBossPanel />
      </div>
      <div
        v-if="tab === 'media'"
        :id="prefix + '-panel-media'"
        role="tabpanel"
        :aria-labelledby="prefix + '-media'"
      >
        <UiPanel title="播放器外觀" density="compact">
          <UiField v-model="mediaSearch" label="搜尋播放器外觀" />
          <FrameChoices kind="media" :query="mediaSearch" />
        </UiPanel>
      </div>
    </div>
  </UiDialog>
</template>
<style scoped>
.scene-npc-controls {
  display: grid;
  gap: var(--stitch-space-20);
}
.scene-npc-tabs {
  flex-shrink: 0;
}
</style>
