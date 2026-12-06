<script setup lang="ts">
import RoomWaitingTemplate from '../../components/RoomWaitingTemplate.vue';
import { useRoomStore } from '../../stores/room';
defineProps<{ roster: string }>();
const room = useRoomStore();
</script>

<template>
  <RoomWaitingTemplate
    type="second-wind"
    title="運動員 Second Wind"
    :quick-action="
      room.gameManager ? { href: '#room-waiting-start-second-wind', label: '前往開局' } : undefined
    "
    description="招募四名選手，秘密安排出賽順序，利用能力搶下四場比賽的積分。"
    :facts="[
      { label: '人數', value: '3–6 人' },
      { label: '角色', value: roster },
      { label: '賽程', value: 'Twisty／Whirly 各兩場' },
    ]"
  />
</template>
