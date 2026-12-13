<script setup lang="ts">
import { onBeforeUnmount, onMounted, useId } from 'vue';
import RoomWaitingAction from './RoomWaitingAction.vue';
import RoomWaitingCover from './RoomWaitingCover.vue';
import type { GameType } from '../contracts/room';
import '../styles/room-waiting-template.scss';
defineProps<{
  type: GameType;
  title: string;
  description: string;
  heroTitle?: string;
  heroDescription?: string;
  facts: readonly { label: string; value: string }[];
  notice?: string;
  flow?: boolean;
  quickAction?: { href: string; label: string };
}>();
const heading = useId();
onMounted(() => {
  document.documentElement.classList.add('has-room-waiting-template');
  document.body.classList.add('has-room-waiting-template');
});
onBeforeUnmount(() => {
  if (!document.querySelector('.vue-room-waiting-template')) {
    document.documentElement.classList.remove('has-room-waiting-template');
    document.body.classList.remove('has-room-waiting-template');
  }
});
</script>
<template>
  <section
    class="vue-room-waiting-template"
    :class="{ 'is-flow': flow, 'has-mode-picker': $slots['mode-picker'] }"
    :data-waiting-game="type"
    :aria-labelledby="heading"
  >
    <RoomWaitingAction :action="quickAction" />
    <div v-if="$slots['mode-picker']" class="vue-waiting-mode-picker"
      ><slot name="mode-picker"
    /></div>
    <header class="vue-waiting-hero">
      <div class="vue-waiting-art"><RoomWaitingCover :type="type" /></div>
      <div class="vue-waiting-hero-copy"
        ><h1 :id="heading">{{ heroTitle || title }}</h1
        ><p>{{ heroDescription || description }}</p
        ><slot name="hero-actions"
      /></div>
    </header>
    <div class="vue-waiting-lower">
      <section class="vue-waiting-summary" aria-label="房間摘要"
        ><h2>{{ heroTitle && heroTitle !== title ? title : '房間摘要' }}</h2
        ><p v-if="heroDescription && heroDescription !== description">{{ description }}</p>
        <dl
          ><div v-for="fact in facts" :key="fact.label"
            ><dt>{{ fact.label }}</dt
            ><dd>{{ fact.value }}</dd></div
          ></dl
        >
        <slot name="summary-extra" /><p v-if="notice" class="vue-waiting-notice">{{ notice }}</p>
      </section>
      <section class="vue-waiting-settings" aria-label="遊戲設定"
        ><h2>房間設定</h2
        ><div v-if="$slots.settings" class="vue-waiting-settings-extra"
          ><slot name="settings" /></div
        ><div :id="'room-waiting-settings-' + type" class="vue-waiting-settings-target"></div
        ><slot name="settings-after"
      /></section>
    </div>
  </section>
</template>
