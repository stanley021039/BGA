<script setup lang="ts">
import RoomWaitingTemplate from '../../components/RoomWaitingTemplate.vue';
import DrawingModePicker from '../../components/DrawingModePicker.vue';
import UiLink from '../../components/UiLink.vue';
defineProps<{ observer?: boolean }>();
</script>
<template>
  <RoomWaitingTemplate
    type="minimal"
    title="極簡畫家"
    hero-title="線條已備，等你作畫。"
    description="3–8 人 · 只畫直線與封閉圓"
    :facts="[
      { label: '圖形工具', value: '直線、封閉圓' },
      { label: '筆畫上限', value: '40 筆' },
      { label: '猜圖順序', value: '少筆畫 → 多筆畫' },
    ]"
    notice="朋友集結中"
    ><template #mode-picker><DrawingModePicker v-if="!observer" /></template
    ><template #settings
      ><p>本遊戲使用固定規則，無需調整。</p
      ><UiLink href="/rules?game=minimal" label="查看極簡畫家規則" /></template
  ></RoomWaitingTemplate>
</template>
