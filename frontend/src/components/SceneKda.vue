<script setup lang="ts">
import UiBadge from './UiBadge.vue';
import UiIcon from './UiIcon.vue';
import { computed } from 'vue';
import rules from '../../../public/shared/scene-rules.json';
import type { LobbyVisitor } from '../contracts/lobby';
const props = defineProps<{
  value?: { kills: number; deaths: number; assists: number };
  self?: LobbyVisitor;
  connected: boolean;
  skillOnly?: boolean;
  pickupTime?: number;
}>();
const status = computed(() => props.self?.combatStatus);
const number = (value?: number) => Math.round(value || 0).toLocaleString();
type Indicator = {
  icon: string;
  label: string;
  tone: 'primary' | 'success' | 'info' | 'neutral' | 'danger';
};
const speed = computed<Indicator | null>(() => {
  const { slowMs = 0, hasteMs = 0 } = props.self || {};
  const duration = slowMs || hasteMs;
  if (!props.connected || !props.self?.health || duration <= 0) return null;
  const slowed = slowMs > 0;
  const factor = slowed
    ? (props.self?.slowMultiplier ?? rules.frost.speedMultiplier)
    : rules.bladeHaste.speedMultiplier;
  const percent = Math.round((factor - 1) * 100);
  return {
    icon: slowed ? 'frost' : 'haste',
    label:
      (slowed ? '移動減速 ' : '劍氣加速 +') +
      percent +
      '%，剩餘 ' +
      (Math.ceil(duration / 100) / 10).toFixed(1) +
      ' 秒',
    tone: slowed ? 'info' : 'success',
  };
});
const permanent = computed<Indicator[]>(() =>
  !props.skillOnly &&
  props.connected &&
  props.self?.health &&
  status.value &&
  (status.value.authorBonus || (props.self.bossBlessingMs || 0) > 0)
    ? statBoosts(status.value)
    : [],
);
function statBoosts(state: NonNullable<LobbyVisitor['combatStatus']>): Indicator[] {
  const boosts: Indicator[] = [];
  if ((props.self?.bossBlessingMs || 0) > 0) {
    boosts.push(
      {
        icon: 'attack-up',
        tone: 'primary',
        label: '獵王祝福 · 傷害 +10% · 移速 +8%',
      },
      {
        icon: 'haste',
        tone: 'success',
        label: '瞬移耗能 −50% · ' + Math.ceil((props.self?.bossBlessingMs || 0) / 1000) + '秒',
      },
    );
  }
  const temporary = state.guanyin ? 1.1 : 1;
  const percent = (factor: number) => Math.round((factor - 1) * 1000) / 10;
  const hp = (state.authorBonus ? 1.5 : 1) * temporary,
    attack = (state.authorBonus ? 1.15 : 1) * temporary;
  if (hp > 1)
    boosts.push({ icon: 'health-up', label: '生命上限 +' + percent(hp) + '%', tone: 'primary' });
  if (attack > 1)
    boosts.push({ icon: 'attack-up', label: '攻擊 +' + percent(attack) + '%', tone: 'primary' });
  if (hp > 1)
    boosts.push({ icon: 'regen-up', label: '回復 +' + percent(hp) + '%', tone: 'success' });
  if (state.authorBonus) {
    boosts.push({
      icon: 'regen-up',
      label: '回能 +' + percent(rules.authorBonus.energyMultiplier) + '%',
      tone: 'success',
    });
    boosts.push({
      icon: 'haste',
      label: '移速 +' + percent(rules.authorBonus.speedMultiplier) + '%',
      tone: 'success',
    });
  }
  return boosts;
}
const newAilments = computed<Indicator[]>(() => {
  const state = status.value;
  const items: Indicator[] = [];
  if (!props.connected || !props.self?.health) return items;
  if (props.self.summon?.effect === 'susanoo_orange' && props.self.summon.remainingMs > 0)
    items.push({ icon: 'shield', label: '八咫鏡 · 減傷20%', tone: 'info' });
  if (state?.amaterasuMs)
    items.push({
      icon: 'scene-damage',
      label: '天照灼傷 · ' + Math.ceil(state.amaterasuMs / 1000) + '秒',
      tone: 'danger',
    });
  const descriptions: Record<string, { icon: string; label: string }> = {
    armor: { icon: 'attack-up', label: '裂甲：受到Boss傷害 +' },
    healing: { icon: 'healing', label: '回復抑制：回血 −' },
    recovery: { icon: 'regen-up', label: '回能抑制：回能 −' },
    dimension: { icon: 'lock', label: '次元印記：異瞳命中額外扣3能量' },
    stone: { icon: 'paralysis', label: '石化蓄積：留意末段石化光' },
  };
  for (const ailment of props.self?.bossAilments || []) {
    const info = descriptions[ailment.type];
    if (info)
      items.push({
        icon: info.icon,
        label:
          info.label +
          (['armor', 'healing', 'recovery'].includes(ailment.type) ? ailment.percent + '%' : ''),
        tone: 'danger',
      });
  }
  if (state?.paralysisMs)
    items.push({
      icon: 'paralysis',
      label:
        '麻痺：' + (Math.ceil(state.paralysisMs / 100) / 10).toFixed(1) + ' 秒內無法移動或瞬移',
      tone: 'danger',
    });
  if (state?.teleportBlockedMs && !state.sealedMs)
    items.push({
      icon: 'lock',
      label:
        '光柱封鎖：' + (Math.ceil(state.teleportBlockedMs / 100) / 10).toFixed(1) + ' 秒內不能瞬移',
      tone: 'danger',
    });
  if (state?.ordinaryDotMs)
    items.push({
      icon: 'scene-damage',
      label: '持續傷害：剩餘 ' + (Math.ceil(state.ordinaryDotMs / 100) / 10).toFixed(1) + ' 秒',
      tone: 'danger',
    });
  if (speed.value) items.push(speed.value);
  return items;
});
const temporary = computed<Indicator[]>(() => {
  if (props.skillOnly) return newAilments.value;
  if (!props.connected) return [{ icon: 'refresh', label: '連線中，等待更新', tone: 'neutral' }];
  if (!props.self?.health) return [{ icon: 'timer', label: '重生中', tone: 'neutral' }];
  const state = status.value;
  if (!state) return [{ icon: 'refresh', label: '狀態同步中', tone: 'neutral' }];
  const items = state.authorBonus ? [] : statBoosts(state);
  if (state.sealedMs && state.sealedMs > 0)
    items.push({
      icon: 'lock',
      label: '封印：' + (Math.ceil(state.sealedMs / 100) / 10).toFixed(1) + ' 秒內不能攻擊或瞬移',
      tone: 'danger',
    });
  if (state.shield !== 'none' || state.excalibur) {
    const multiplier = state.shield === 'residual' ? 0.5 : 1;
    const minimum = state.shield === 'none' ? 0 : (state.authorBonus ? 40 : 30) * multiplier,
      maximum = state.shield === 'none' ? 0 : (state.authorBonus ? 50 : 40) * multiplier;
    const guard = state.excalibur ? 0.8 : 1;
    const lo = Math.round((1 - (1 - minimum / 100) * guard) * 1000) / 10,
      hi = Math.round((1 - (1 - maximum / 100) * guard) * 1000) / 10;
    items.push({
      icon: 'shield',
      label:
        '減傷 ' +
        lo +
        (hi === lo ? '' : '–' + hi) +
        '%' +
        (state.shield === 'residual' ? '（護盾半幅）' : ''),
      tone: 'info',
    });
  }
  if (state.regenBlockedMs && state.regenBlockedMs > 0)
    items.push({
      icon: 'healing',
      label: '燃燒：' + (Math.ceil(state.regenBlockedMs / 100) / 10).toFixed(1) + ' 秒內無法回復',
      tone: 'danger',
    });
  else if (state.regenerating)
    items.push({
      icon: 'healing',
      label: '回復中，每秒 +' + number(state.regenPerSecond) + ' HP',
      tone: 'success',
    });
  else if (props.self.health < (props.self.maxHealth || 0) && state.regenWaitMs > 0)
    items.push({
      icon: 'timer',
      label: '等待回復 ' + (Math.ceil(state.regenWaitMs / 100) / 10).toFixed(1) + ' 秒',
      tone: 'neutral',
    });
  return [...items, ...newAilments.value];
});
const pickupStatuses = computed(() => {
  const now = props.pickupTime;
  const effects = props.self?.pickupEffects;
  if (props.skillOnly || !props.connected || !props.self?.health || !effects || !now) return [];
  const timed = [
    { id: 'speed', icon: 'haste', tone: 'success', label: '加速鞋', until: effects.speedUntil },
    { id: 'shield', icon: 'shield', tone: 'info', label: '護盾球', until: effects.shieldUntil },
    {
      id: 'sword',
      icon: 'attack-up',
      tone: 'primary',
      label: '攻擊之劍',
      until: effects.attackUntil ?? 0,
    },
  ] as const;
  const last = effects.last;
  const instant = last?.kind === 'health' || last?.kind === 'energy' ? last : null;
  return [
    ...timed
      .filter(({ until }) => until > now)
      .map(({ id, icon, tone, label, until }) => {
        const seconds = Math.ceil((until - now) / 1000);
        return { id, icon, tone, label: label + '剩餘 ' + seconds + ' 秒', text: seconds + ' 秒' };
      }),
    ...(instant && instant.until > now
      ? [
          {
            id: instant.kind,
            icon: instant.kind === 'health' ? 'health-up' : 'regen-up',
            tone: 'success' as const,
            label: instant.kind === 'health' ? '已拾取補血包' : '已拾取能量晶石',
            text: instant.kind === 'health' ? '補血包' : '能量晶石',
          },
        ]
      : []),
  ];
});
const groups = computed(() => [
  { label: '永久加成', items: permanent.value },
  { label: '即時效果', items: temporary.value },
]);
</script>
<template>
  <div class="scene-stats">
    <div
      v-if="!skillOnly"
      class="scene-kda"
      role="group"
      aria-label="目前大廳戰績"
      :aria-busy="!connected"
    >
      <UiBadge :aria-label="'擊倒 ' + (value?.kills ?? 0)" title="本次大廳擊倒"
        >K {{ value?.kills ?? 0 }}</UiBadge
      >
      <UiBadge :aria-label="'死亡 ' + (value?.deaths ?? 0)" title="本次大廳死亡"
        >D {{ value?.deaths ?? 0 }}</UiBadge
      >
      <UiBadge
        :aria-label="'助攻 ' + (value?.assists ?? 0)"
        title="本次大廳助攻：倒地前10秒內造成傷害"
        >A {{ value?.assists ?? 0 }}</UiBadge
      >
      <span v-if="!connected">連線中</span>
    </div>
    <div v-if="self?.maxHealth" class="scene-self-status" role="group" aria-label="自己的戰鬥狀態">
      <div class="scene-bonuses" role="group" tabindex="0" aria-label="增益與回復狀態，可左右捲動">
        <div
          v-for="group in groups"
          v-show="
            group.items.length ||
            (group.label === '即時效果' &&
              (pickupStatuses.length || (connected && status?.guardEnergy)))
          "
          :key="group.label"
          class="scene-effect-group"
          role="group"
          :aria-label="group.label"
        >
          <UiBadge
            v-for="item in group.items"
            :key="item.icon"
            :tone="item.tone"
            :title="item.label"
            :aria-label="item.label"
            :data-status="item.icon"
            data-ui-hint
            role="img"
            tabindex="0"
            ><UiIcon :name="item.icon"
          /></UiBadge>
          <template v-if="group.label === '即時效果'">
            <UiBadge
              v-for="pickup in pickupStatuses"
              :key="'pickup-' + pickup.id"
              :tone="pickup.tone"
              :title="pickup.label"
              :aria-label="pickup.label"
              :data-pickup-status="pickup.id"
              nowrap
              data-ui-hint
              tabindex="0"
              role="img"
              ><UiIcon :name="pickup.icon" />{{ pickup.text }}</UiBadge
            >
          </template>
          <UiBadge
            v-if="group.label === '即時效果' && connected && status?.guardEnergy"
            tone="info"
            role="status"
            >格擋 +{{ status.guardEnergy }} 能量</UiBadge
          >
        </div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.scene-stats {
  display: grid;
  gap: var(--stitch-space-8);
  max-inline-size: min(48rem, calc(100vw - var(--stitch-space-32)));
  font-variant-numeric: tabular-nums;
}
.scene-self-status {
  display: grid;
  justify-items: stretch;
  gap: var(--stitch-space-8);
}
.scene-bonuses {
  display: flex;
  flex-wrap: nowrap;
  min-inline-size: 0;
  max-inline-size: 100%;
  overflow-x: auto;
  gap: var(--stitch-space-8);
  min-block-size: var(--stitch-space-24);
  align-items: center;
}
.scene-effect-group {
  display: flex;
  flex-wrap: nowrap;
  flex: none;
  align-items: center;
  gap: var(--stitch-space-8);
}
.scene-effect-group:last-child {
  margin-inline-start: auto;
  justify-content: flex-end;
}
.scene-kda {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--stitch-space-8);
  align-items: center;
  font-variant-numeric: tabular-nums;
}
</style>
