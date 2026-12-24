<script setup lang="ts">
import { computed } from 'vue';
import { useRoomStore } from '../../stores/room';
import { useBluffStore } from '../../stores/bluff';
import UiCheckbox from '../../components/UiCheckbox.vue';
import UiButton from '../../components/UiButton.vue';
import UiField from '../../components/UiField.vue';
import StatusSlot from '../../components/StatusSlot.vue';
const room = useRoomStore(),
  bluff = useBluffStore(),
  state = computed(() => bluff.state);
</script>
<template>
  <details class="vue-bluff-settings-details" open
    ><summary
      >{{ state?.options.mode === 'picture' ? '圖片題' : '文字題' }} · 難度
      {{ state?.options.levels.join('／') }} 級 · 看身分
      {{ state?.options.roleSeconds }} 秒</summary
    ><div class="vue-bluff-settings"
      ><p>設定供房主或管理者在開局前調整，修改後自動儲存。</p
      ><UiField
        control="select"
        label="題目模式"
        aria-label="題目模式"
        v-model="bluff.draft.mode"
        :disabled="!bluff.editable || room.busy"
        @change="bluff.queue()"
        ><option value="text">文字題</option><option value="picture">圖片題</option></UiField
      ><fieldset :disabled="!bluff.editable || room.busy"
        ><legend>題目難度（至少一種）</legend
        ><UiCheckbox
          v-for="level in bluff.draft.mode === 'picture' ? [2, 3] : [1, 2, 3]"
          :key="level"
          v-model="bluff.draft.levels"
          variant="prominent"
          :value="level"
          :label="bluff.draft.mode === 'picture' ? (level === 2 ? '普通' : '困難') : level + ' 級'"
          @change="bluff.queue()" /></fieldset
      ><UiField
        control="select"
        label="看身分時間"
        aria-label="看身分時間"
        v-model.number="bluff.draft.roleSeconds"
        :disabled="!bluff.editable || room.busy"
        @change="bluff.queue()"
        ><option v-for="seconds in [10, 30, 60]" :key="seconds" :value="seconds"
          >{{ seconds }} 秒</option
        ></UiField
      ><StatusSlot
        :message="bluff.settingsPending ? '正在儲存設定…' : bluff.settingsError || ''"
        :error="!!bluff.settingsError" /><UiButton
        v-if="bluff.settingsError && bluff.editable"
        icon="refresh"
        label="重試儲存設定"
        :disabled="room.busy"
        @click="bluff.queue()" /></div
  ></details>
</template>
