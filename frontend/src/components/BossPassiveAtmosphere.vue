<script setup lang="ts">
import { computed } from 'vue';
import abilities from '../../../public/shared/boss-abilities.json';
const props = defineProps<{ boss: string }>();
const paint = computed(() => abilities.find((a) => a.boss === props.boss));
</script>
<template>
  <svg
    v-if="paint && ['colossal', 'steel-behemoth', 'gyo'].includes(boss)"
    class="boss-passive-atmosphere"
    viewBox="0 0 256 256"
    aria-hidden="true"
  >
    <g data-boss-passive-air>
      <g v-if="boss === 'colossal'" :fill="paint.accent" fill-opacity=".3">
        <path
          d="M84 111C74 97 87 83 82 73C78 62 84 55 90 51C82 68 99 73 91 88C86 98 91 106 94 114Z"
        />
        <path
          d="M126 93C113 80 126 71 120 57C113 44 123 35 131 29C122 44 139 51 132 64C127 75 133 84 138 93Z"
        />
        <path
          d="M158 112C173 98 161 87 170 76C179 65 173 57 168 52C185 60 187 73 178 85C172 94 177 103 169 116Z"
        />
      </g>
      <g v-else-if="boss === 'steel-behemoth'" :fill="paint.accent" fill-opacity=".75">
        <path d="M103 109l-7-10l3 11Z" />
        <path d="M116 106l2-12l-5 10Z" />
        <path d="M149 112l9-8l-6 12Z" />
        <path d="M137 104l-1-11l4 10Z" />
      </g>
      <g v-else :fill="paint.color" fill-opacity=".6">
        <path d="M105 142q-1 5-3 8q-3 5 1 7q5 1 4-5Z" />
        <path d="M137 151q-2 4-2 7q0 5 4 4q4-2 1-6Z" />
        <path d="M159 142q-3 5-2 8q2 4 5 1q2-3-1-5Z" />
      </g>
    </g>
  </svg>
</template>
<style scoped>
.boss-passive-atmosphere {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  pointer-events: none;
}
</style>
