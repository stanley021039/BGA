<script setup lang="ts">
import { computed } from 'vue';
import UiBadge from './UiBadge.vue';
import UiLink from './UiLink.vue';
import UiPanel from './UiPanel.vue';
import { gameRules, type RuleGame } from '../content/game-rules';
const props = defineProps<{ game: RuleGame; headingLevel?: 2 | 3 }>();
const rule = computed(() => gameRules[props.game]);
const parts = (text: string) => text.split('**');
</script>

<template>
  <article class="game-rule-guide" :aria-label="rule.title + '規則'">
    <UiPanel :heading-level="headingLevel" title="遊戲目標" density="compact">
      <template #title-after><UiBadge :label="rule.seats" /></template>
      <p
        ><template v-for="(part, index) in parts(rule.goal)" :key="index"
          ><strong v-if="index % 2">{{ part }}</strong
          ><template v-else>{{ part }}</template></template
        ></p
      >
    </UiPanel>
    <UiPanel :heading-level="headingLevel" title="怎麼玩" density="compact">
      <ol>
        <li v-for="step in rule.steps" :key="step"
          ><template v-for="(part, index) in parts(step)" :key="index"
            ><strong v-if="index % 2">{{ part }}</strong
            ><template v-else>{{ part }}</template></template
          ></li
        >
      </ol>
    </UiPanel>
    <UiPanel
      :heading-level="headingLevel"
      :title="game === 'lounge' ? '活動方式' : '結算與勝負'"
      density="compact"
    >
      <p
        ><template v-for="(part, index) in parts(rule.result)" :key="index"
          ><strong v-if="index % 2">{{ part }}</strong
          ><template v-else>{{ part }}</template></template
        ></p
      >
    </UiPanel>
    <UiPanel v-if="rule.notes?.length" as="div" density="compact">
      <details class="game-rule-notes">
        <summary>補充規則</summary>
        <ul>
          <li v-for="note in rule.notes" :key="note"
            ><template v-for="(part, index) in parts(note)" :key="index"
              ><strong v-if="index % 2">{{ part }}</strong
              ><template v-else>{{ part }}</template></template
            ></li
          >
        </ul>
      </details>
    </UiPanel>
    <UiLink
      v-if="rule.source"
      :href="rule.source.href"
      :label="rule.source.label"
      target="_blank"
      rel="noopener noreferrer"
    />
  </article>
</template>

<style scoped>
.game-rule-guide {
  display: grid;
  gap: var(--stitch-gap-controls);
  min-inline-size: 0;
  overflow-wrap: anywhere;
}
.game-rule-guide p,
.game-rule-guide ul,
.game-rule-guide ol {
  margin: 0;
}
.game-rule-guide ul,
.game-rule-guide ol {
  display: grid;
  gap: var(--stitch-space-8);
  padding-inline-start: var(--stitch-space-24);
}
.game-rule-guide strong {
  color: var(--stitch-link);
  font-weight: var(--stitch-weight-title);
}
.game-rule-notes summary {
  cursor: pointer;
  font-weight: var(--stitch-weight-title);
}
.game-rule-notes[open] summary {
  margin-block-end: var(--stitch-gap-controls);
}
</style>
