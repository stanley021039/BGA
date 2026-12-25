<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import UiDialog from '../../components/UiDialog.vue';
import UiHoverInfo from '../../components/UiHoverInfo.vue';
import { useAthleteStore } from '../../stores/second-wind';
import type { AthleteSnapshot } from '../../contracts/second-wind';
import { usePartyActionsStore } from '../../stores/party-actions';
import { useRoomStore } from '../../stores/room';
import UiPanel from '../../components/UiPanel.vue';
import UiStatistic from '../../components/UiStatistic.vue';
import UiDie from '../../components/UiDie.vue';
import { dieKind, isAthleteDie, useAthleteDice } from './useAthleteDice';
import { useAthleteTrack } from './useAthleteTrack';
import UiButton from '../../components/UiButton.vue';
import UiBadge from '../../components/UiBadge.vue';
import UiChoiceCard from '../../components/UiChoiceCard.vue';
import UiNotice from '../../components/UiNotice.vue';
import UiHeading from '../../components/UiHeading.vue';
import UiList from '../../components/UiList.vue';
import UiListRow from '../../components/UiListRow.vue';
import AthleteArt from './AthleteArt.vue';
import AthleteTurnOrder from './AthleteTurnOrder.vue';
import { athleteArt, trackArt, trackPoint } from './art';
const props = defineProps<{ observer?: AthleteSnapshot }>();
const live = props.observer ? null : useAthleteStore();
const actions = props.observer
  ? { notice: '', pending: false, canRetry: false, retrySame() {} }
  : usePartyActionsStore();
const room = useRoomStore();
const athlete = computed(
  () =>
    live ?? {
      state: props.observer!,
      game: props.observer!.game,
      ready: false,
      act: (_action: string, _data?: Record<string, unknown>): boolean => false,
      start: (): boolean => false,
    },
);
const game = computed(() => athlete.value.game!);
const sceneRoot = ref<HTMLElement | null>(null);
const dice = computed(() => game.value.events.filter(isAthleteDie).slice(-6));
const scope = () => `${room.scope}:${athlete.value.state?.roundId}:${game.value.race || 0}`;
const connected = () => !!props.observer || (room.connected && !room.connecting);
const serverNow = () => athlete.value.state?.serverNow ?? Date.now();
const { visibleDice, visiblePowers, visibleResult } = useAthleteDice(
  sceneRoot,
  game,
  scope,
  connected,
  serverNow,
);
const trackRacers = useAthleteTrack(game, scope, connected, serverNow);
const dieLabels = {
  initiative: '先手骰',
  main: '移動骰',
  reroll: '作廢重擲',
  ability: '能力骰',
};
const playerColors = [
  ['--stitch-primary', '--stitch-on-primary'],
  ['--stitch-info-ink', '--stitch-surface'],
  ['--stitch-success-ink', '--stitch-surface'],
  ['--stitch-artwork-swatch-c4b5fd', '--stitch-artwork-preview-bg'],
  ['--stitch-danger-ink', '--stitch-surface'],
  ['--stitch-warning-ink', '--stitch-surface'],
];
function playerColor(id: string) {
  const color = playerColors[game.value.players.indexOf(id)];
  return color
    ? {
        '--athlete-player-color': `var(${color[0]})`,
        '--athlete-player-pip': `var(${color[1]})`,
      }
    : undefined;
}
const me = computed(() => athlete.value.state?.me || '');
const cards = computed(() => Object.fromEntries(game.value.catalog.map((c) => [c.id, c])));
const playerById = computed(
  () => new Map(athlete.value.state?.players.map((player) => [player.id, player])),
);
// Seats that left after the match keep the name they played under.
const name = (id: string) =>
  playerById.value.get(id)?.name ||
  game.value.names?.find((player) => player.id === id)?.name ||
  '已離席玩家';
const cardName = (id: string) => cards.value[id]?.name || id;
const podium = computed(() => {
  const ranking = visibleResult.value?.ranking || [];
  return [1, 2, 3].map((rank) => {
    const official = ranking.find((entry) => entry.rank === rank);
    if (official)
      return { rank, description: name(official.playerId) + ' · ' + cardName(official.racerId) };
    const active = (game.value.racers || []).filter(
      (racer) => !racer.finished && !racer.eliminated,
    );
    if (rank === 3 && ranking.length === 2 && active.length) {
      const front = Math.max(...active.map((racer) => racer.position));
      const closest = active.filter((racer) => racer.position === front);
      return {
        rank,
        description:
          closest
            .map((racer) => name(racer.playerId) + ' · ' + cardName(racer.racerId))
            .join('、') + '（依結束位置）',
      };
    }
    return { rank, description: '未產生' };
  });
});
const racersOpen = ref(false);
const raceVisible = computed(() =>
  ['racing', 'race-result', 'finished'].includes(game.value.phase),
);
const racersFor = (id: string) =>
  raceVisible.value ? game.value.racers?.filter((r) => r.playerId === id) || [] : [];
const phaseNotice = computed(() =>
  rolloff.value
    ? game.value.rolls?.[me.value]
      ? '本人已擲骰，等待其他玩家。'
      : '請擲骰決定先手順序。'
    : picking.value
      ? canPick.value
        ? '輪到你招募角色。'
        : `等待 ${name(game.value.turnId || '')} 招募角色。`
      : choosing.value
        ? game.value.selectedIds.includes(me.value)
          ? '角色已鎖定；其他玩家的選角仍保密。'
          : '選擇本場出賽角色，鎖定後本場不能更換。'
        : '',
);
const twistDialog = ref<InstanceType<typeof UiDialog> | null>(null);
// The server retains the preceding race's cards during secret selection.
// Those cards must not mark the new race as already shown.
const twistCount = computed(() =>
  ['racing', 'race-result', 'finished'].includes(game.value.phase)
    ? game.value.twistCards?.length || 0
    : 0,
);
const twistScope = computed(
  () => `${athlete.value.state?.code}:${athlete.value.state?.roundId}:${game.value.race}`,
);
let twistAutoShown = twistCount.value > 0;
watch(
  () => [twistScope.value, twistCount.value] as const,
  ([scope, count], [previousScope]) => {
    if (scope !== previousScope) {
      twistAutoShown = count > 0;
      twistDialog.value?.close();
      // Fast consecutive remote actions may skip the empty new-race snapshot.
      // A live new race in this game still announces its first observed Twist.
      const session = scope.slice(0, scope.lastIndexOf(':'));
      const previousSession = previousScope.slice(0, previousScope.lastIndexOf(':'));
      if (count > 0 && session === previousSession) void twistDialog.value?.open();
    } else if (count > 0 && !twistAutoShown) {
      twistAutoShown = true;
      void twistDialog.value?.open();
    }
  },
  { flush: 'post' },
);
const turnPlayers = computed(() => {
  const ids = picking.value
    ? [...new Set(game.value.draftOrder || game.value.players)]
    : (() => {
        const at = game.value.players.indexOf(game.value.first || game.value.players[0]);
        return [...game.value.players.slice(at), ...game.value.players.slice(0, at)];
      })();
  return ids.map((id) => ({ id, name: name(id) }));
});
const teamsOpen = ref(true);
watch(
  () => athlete.value.state?.code,
  () => {
    teamsOpen.value = true;
    racersOpen.value = false;
  },
);
const track = computed(() => game.value.trackId || 'twisty-twirl');
const picking = computed(() => game.value.phase === 'drafting');
const choosing = computed(() => game.value.phase === 'choosing');
const canPick = computed(
  () =>
    athlete.value.ready &&
    (picking.value
      ? game.value.turnId === me.value
      : choosing.value && !game.value.selectedIds.includes(me.value)),
);
const offered = computed(() =>
  picking.value ? game.value.market || [] : game.value.teams[me.value] || [],
);
const rolloff = computed(() => ['draft-rolloff', 'race-rolloff'].includes(game.value.phase));
const board = computed(() =>
  Array.from({ length: 31 }, (_, position) => ({
    position,
    racers: (trackRacers.value || game.value.racers || []).filter(
      (r) => !r.eliminated && r.position === position,
    ),
  })),
);
function portal(position: number) {
  const pairs = [
    [4, 6],
    [8, 12],
    [11, 15],
    [17, 22],
    [20, 23],
    [24, 28],
  ].map((p) => (game.value.direction === -1 ? p.map((n) => 30 - n) : p));
  return pairs.find((p) => p.includes(position))?.find((n) => n !== position);
}
function pick(racerId: string) {
  athlete.value.act(picking.value ? 'draft' : 'select', { racerId });
}
const eventBody = (e: (typeof game.value.events)[number]) =>
  e.text ||
  (e.type === 'rolloff-die'
    ? name(e.playerId || '') + ' 擲出 ' + e.value
    : e.type === 'draft-picked'
      ? name(e.playerId || '') + ' 招募 ' + cardName(e.racerId || '')
      : e.type === 'selection-locked'
        ? name(e.playerId || '') + ' 已鎖定角色'
        : e.type);
const eventText = eventBody;
</script>
<template>
  <div ref="sceneRoot" class="athlete-scene">
    <UiPanel
      v-if="visibleDice.length || visiblePowers.length || visibleResult"
      as="div"
      tone="raised"
      density="compact"
      class="athlete-dice-popup"
    >
      <div v-if="visibleDice.length" class="athlete-dice-popup-rolls" aria-hidden="true">
        <div v-for="die in visibleDice" :key="die.id" class="athlete-dice-popup-item">
          <UiDie
            :value="die.value"
            :kind="dieKind(die)"
            :style="playerColor(die.playerId)"
            :data-athlete-die-popup="die.id"
            large
          />
          <strong>{{ name(die.playerId) }}</strong>
          <span>{{ dieLabels[dieKind(die)] }} · {{ die.value }} 點</span>
        </div>
      </div>
      <div v-if="visibleResult" class="athlete-power-popup" role="status">
        <strong>第 {{ visibleResult.race }} 場結果</strong>
        <div v-for="entry in podium" :key="entry.rank">
          <UiBadge
            :label="`第 ${entry.rank} 名`"
            :tone="entry.rank === 1 ? 'primary' : 'neutral'"
          />
          <span>{{ entry.description }}</span>
        </div>
      </div>
      <div v-if="visiblePowers.length" class="athlete-power-popup" role="status">
        <div v-for="power in visiblePowers" :key="power.id">
          <UiBadge label="能力觸發" tone="primary" />
          <strong>{{ power.text }}</strong>
        </div>
      </div>
    </UiPanel>
    <UiNotice
      :message="actions.notice"
      :error="!!actions.notice && !actions.pending"
      persistent
      density="action"
    >
      <template #actions
        ><UiButton v-if="actions.canRetry" label="重試同一操作" @click="actions.retrySame()"
      /></template>
    </UiNotice>
    <UiNotice v-if="phaseNotice" :message="phaseNotice" persistent />
    <UiPanel v-if="rolloff" title="擲骰決定先手">
      <template #title-after
        ><UiHoverInfo title="先手擲骰規則" help-only
          ><template #info
            ><p>最高不重複點數先行；沒有單獨點數時全員重擲。</p></template
          ></UiHoverInfo
        ></template
      >
      <div class="athlete-rolloff"
        ><UiPanel
          v-for="id in game.players"
          :key="id"
          class="athlete-roll-player"
          :title="name(id)"
          :heading-level="3"
          density="compact"
          ><UiStatistic
            :label="game.rolls?.[id] ? '擲骰結果' : '等待擲骰'"
            :value="game.rolls?.[id] || '—'"
            suffix="點"
          />
          <div class="athlete-roll-button"
            ><UiButton
              v-if="id === me"
              variant="primary"
              label="擲骰"
              :disabled="!athlete.ready || !!game.rolls?.[me]"
              @click="athlete.act('roll')"
          /></div> </UiPanel
      ></div>
    </UiPanel>
    <UiPanel
      v-if="picking || choosing"
      :title="
        picking
          ? `第 ${game.draftRound} 輪蛇形選秀`
          : game.race
            ? `第 ${game.race} 場：秘密選角`
            : '秘密選角'
      "
    >
      <template v-if="picking" #title-after
        ><AthleteTurnOrder :players="turnPlayers" :active="game.turnId" snake
      /></template>
      <div class="athlete-card-grid">
        <UiPanel
          v-for="id in offered"
          :key="id"
          :title="cardName(id)"
          :heading-level="3"
          density="compact"
          class="athlete-offer"
        >
          <UiChoiceCard
            :label="cardName(id)"
            :disabled="!canPick"
            readable-disabled
            image-only
            :selected="game.ownSelection === id"
            @click="pick(id)"
          >
            <AthleteArt
              class="athlete-draft-art"
              :src="athleteArt(id, 'card')"
              :alt="cardName(id) + ' 英文原版角色卡'"
              :width="272"
              :height="380"
              trim-card
            />
          </UiChoiceCard>
          <p>{{ cards[id]?.summary }}</p>
          <details
            ><summary>完整能力說明</summary><p>{{ cards[id]?.notes }}</p></details
          >
        </UiPanel>
      </div>
    </UiPanel>
    <div v-if="raceVisible && game.racers?.length" class="athlete-race-stage">
      <div class="athlete-race-main">
        <UiPanel
          class="athlete-race-track"
          density="compact"
          :title="game.trackId === 'twisty-twirl' ? '曲折賽道' : '漩渦賽道'"
        >
          <template #title-after
            ><AthleteTurnOrder
              :players="turnPlayers"
              :active="game.phase === 'racing' ? game.pending?.playerId || game.turnId : null"
          /></template>
          <template #actions
            ><UiButton
              :label="
                track === 'whirly-world'
                  ? '查看漩渦規則'
                  : twistCount
                    ? '查看已觸發twist'
                    : '尚未觸發twist'
              "
              @click="twistDialog?.open()"
          /></template>
          <div class="athlete-track" role="group" aria-label="完整賽道">
            <AthleteArt
              :src="trackArt(track)"
              :srcset="`${trackArt(track, 800)} 800w, ${trackArt(track)} 1600w`"
              sizes="(max-width: 760px) 100vw, 85vw"
              :alt="
                track === 'twisty-twirl'
                  ? 'Twisty Twirl 原版賽道，順時針由左上起跑'
                  : 'Whirly World 原版漩渦賽道，順時針由左上起跑'
              "
              :width="2688"
              :height="830"
              eager
            />
            <template v-for="cell in board" :key="cell.position">
              <div
                v-if="cell.racers.length || game.coins?.includes(cell.position)"
                class="athlete-track-cell"
                :style="trackPoint(cell.position, game.direction)"
                :aria-label="`${cell.position} 格：${cell.racers.map((r) => cardName(r.racerId) + ' · ' + name(r.playerId)).join('、')}`"
              >
                <div class="athlete-track-pieces">
                  <UiHoverInfo
                    v-if="cell.racers.length > 2"
                    class="athlete-stack-trigger"
                    :title="`第${cell.position}格（${cell.racers.length}位）`"
                    :show-help="false"
                    interactive
                    ><UiButton
                      :label="`查看同格 ${cell.racers.length} 位角色`"
                      :caption="String(cell.racers.length)"
                    />
                    <template #info
                      ><div class="athlete-stack-grid">
                        <UiHoverInfo
                          v-for="r in cell.racers"
                          :key="r.id"
                          :title="`${name(r.playerId)} · ${cardName(r.racerId)} · 第 ${cell.position} 格${r.tripped ? ' · 絆倒' : ''}`"
                          :show-help="false"
                        >
                          <UiChoiceCard
                            :label="`查看 ${cardName(r.racerId)} · ${name(r.playerId)}`"
                            image-only
                            action
                          >
                            <AthleteArt
                              :class="{ 'athlete-tripped': r.tripped }"
                              :src="athleteArt(r.transformed ? 'weremouth' : r.racerId)"
                              :alt="r.transformed ? 'W.E.R.E.M.O.U.T.H.' : cardName(r.racerId)"
                              :width="96"
                              :height="70"
                            />
                          </UiChoiceCard>
                          <template #info
                            ><p>{{ cards[r.racerId]?.summary }}</p
                            ><p>{{ cards[r.racerId]?.notes }}</p></template
                          >
                        </UiHoverInfo>
                      </div></template
                    >
                  </UiHoverInfo>
                  <template v-else>
                    <UiHoverInfo
                      v-for="r in cell.racers"
                      :key="r.id"
                      class="athlete-piece"
                      :title="`${name(r.playerId)} · ${cardName(r.racerId)} · 第 ${cell.position} 格${r.tripped ? ' · 絆倒' : ''}`"
                      :show-help="false"
                      tabindex="0"
                    >
                      <AthleteArt
                        class="athlete-piece-art"
                        :class="{ 'athlete-tripped': r.tripped }"
                        :src="athleteArt(r.transformed ? 'weremouth' : r.racerId)"
                        :alt="r.transformed ? 'W.E.R.E.M.O.U.T.H.' : cardName(r.racerId)"
                        :width="96"
                        :height="70"
                        :style="playerColor(r.playerId)"
                        track-marker
                        eager
                      />
                      <template #info
                        ><p>{{ cards[r.racerId]?.summary }}</p
                        ><p>{{ cards[r.racerId]?.notes }}</p></template
                      >
                    </UiHoverInfo>
                  </template>
                </div>
                <UiBadge v-if="game.coins?.includes(cell.position)" label="金幣" tone="primary" />
              </div>
            </template>
            <div
              v-if="game.monster !== null && game.monster !== undefined"
              class="athlete-track-cell"
              :style="trackPoint(game.monster, game.direction)"
            >
              <AthleteArt
                :src="athleteArt('weremouth')"
                alt="追擊中的 W.E.R.E.M.O.U.T.H."
                :width="96"
                :height="93"
                eager
              />
              <UiBadge label="追擊者" tone="danger" />
            </div>
          </div>
          <div class="athlete-track-key"
            ><UiBadge :label="game.direction === -1 ? '逆向競速 ←' : '順向競速 →'" tone="info" />
          </div>
          <div v-if="track === 'whirly-world'" class="athlete-track-key" aria-label="目前漩渦出口">
            <UiBadge
              v-for="position in [4, 8, 11, 17, 20, 24].map((n) =>
                game.direction === -1 ? 30 - n : n,
              )"
              :key="position"
              :label="`${position} ↔ ${portal(position)}`"
              tone="info"
            />
          </div>
          <p v-if="game.monster !== null && game.monster !== undefined"
            >W.E.R.E.M.O.U.T.H.：{{ game.monster }} 格</p
          >
        </UiPanel>
      </div>
      <aside class="athlete-race-side" aria-label="本場操作與骰子">
        <UiPanel
          class="athlete-race-control"
          v-if="raceVisible && game.racers?.length && game.phase === 'racing'"
          tone="raised"
          density="compact"
          :title="
            game.pending
              ? game.pending.playerId === me
                ? '請選擇能力效果'
                : '等待 ' + name(game.pending.playerId) + ' 選擇能力'
              : game.turnId === me
                ? '輪到您的行動！'
                : '等待 ' + name(game.turnId || '') + ' 行動'
          "
        >
          <div class="athlete-action-slot"
            ><UiButton
              v-if="!game.pending"
              variant="primary"
              label="開始角色回合"
              :disabled="!athlete.ready || game.turnId !== me"
              @click="athlete.act('roll')" /><template v-if="game.pending"
              ><UiHeading :level="3" kind="prompt" label="待處理的能力">{{
                game.pending.title
              }}</UiHeading
              ><div class="athlete-actions"
                ><UiButton
                  v-for="option in game.pending.options"
                  :key="option.value"
                  :label="option.label"
                  :disabled="!athlete.ready || game.pending.playerId !== me"
                  @click="
                    athlete.act('choice', { choiceId: game.pending.id, value: option.value })
                  " /></div></template
          ></div>
        </UiPanel>
        <UiPanel v-if="dice.length" title="最近擲骰" density="compact">
          <UiList as="ol" class="athlete-dice-list">
            <UiListRow v-for="die in dice" :key="die.id" as="li">
              <UiDie
                :value="die.value"
                :kind="dieKind(die)"
                :style="playerColor(die.playerId)"
                :data-athlete-die="die.id"
              />
              <span
                >{{ name(die.playerId) }}・{{ die.value }} 點{{
                  die.type === 'reroll' ? '（作廢重擲）' : ''
                }}</span
              >
            </UiListRow>
          </UiList>
        </UiPanel>
      </aside>
    </div>
    <UiPanel v-else-if="dice.length" title="最近擲骰" density="compact">
      <UiList as="ol" class="athlete-dice-list">
        <UiListRow v-for="die in dice" :key="die.id" as="li">
          <UiDie
            :value="die.value"
            :kind="dieKind(die)"
            :style="playerColor(die.playerId)"
            :data-athlete-die="die.id"
          />
          <span
            >{{ name(die.playerId) }}・{{ die.value }} 點{{
              die.type === 'reroll' ? '（作廢重擲）' : ''
            }}</span
          >
        </UiListRow>
      </UiList>
    </UiPanel>
    <UiPanel
      v-if="game.phase === 'race-result' || game.phase === 'finished'"
      :title="game.phase === 'finished' ? '四場總結算' : '本場結算'"
    >
      <p v-if="game.phase === 'finished'">獲勝：{{ game.winners?.map(name).join('、') }}</p>
      <div v-for="result in game.results" :key="result.race"
        ><UiHeading>第 {{ result.race }} 場</UiHeading><p>{{ result.reason }}</p
        ><div v-for="rank in result.ranking" :key="rank.rank" class="athlete-racer-row">
          <AthleteArt
            class="athlete-racer-art"
            :src="athleteArt(rank.racerId)"
            :alt="cardName(rank.racerId)"
            :width="96"
            :height="70"
          />
          <p
            ><UiBadge
              :label="`第 ${rank.rank} 名`"
              :tone="rank.rank === 1 ? 'primary' : 'neutral'"
            />
            {{ name(rank.playerId) }} · {{ cardName(rank.racerId) }} · 名次分 +{{ rank.points }}</p
          >
        </div></div
      >
      <template v-if="game.phase === 'race-result'"
        ><p>下一場由 {{ name(game.first || '') }} 先行。</p
        ><UiButton
          label="開始下一場選角"
          variant="primary"
          :disabled="!athlete.ready || game.first !== me"
          @click="athlete.act('next-race')"
      /></template>
      <div v-else id="athlete-restart-settings"
        ><UiButton v-if="!observer && room.host" label="再玩一局" @click="athlete.start()"
      /></div>
    </UiPanel>
    <UiPanel title="積分與隊伍">
      <template #title-after
        ><UiHoverInfo title="四場名次積分" help-only
          ><template #info>
            <table class="athlete-awards"
              ><thead
                ><tr
                  ><th scope="col">場次</th><th scope="col">冠軍</th><th scope="col">亞軍</th></tr
                ></thead
              ><tbody
                ><tr v-for="(award, index) in game.awards" :key="index"
                  ><th scope="row">第 {{ index + 1 }} 場</th><td>{{ award[0] }}</td
                  ><td>{{ award[1] }}</td></tr
                ></tbody
              ></table
            >
          </template></UiHoverInfo
        ></template
      >
      <template #actions
        ><UiButton
          :label="teamsOpen ? '收合積分與隊伍' : '展開積分與隊伍'"
          :caption="teamsOpen ? '收合' : '展開'"
          :aria-expanded="teamsOpen"
          :aria-controls="
            game.players
              .map((id) => 'athlete-team-' + id)
              .concat('athlete-scores')
              .join(' ')
          "
          @click="teamsOpen = !teamsOpen"
      /></template>
      <div id="athlete-scores" v-show="teamsOpen" class="athlete-scores">
        <UiPanel
          v-for="id in game.players"
          :key="id"
          class="athlete-player-group"
          :title="name(id)"
          :description="`備選跑者名冊（${game.teams[id]?.length || 0} 位）`"
          :heading-level="3"
          density="compact"
        >
          <template #title-after
            ><UiBadge v-if="id === me" label="本人" tone="primary" nowrap
          /></template>
          <template #actions
            ><UiStatistic label="積分" :value="game.scores?.[id] || 0" suffix="分"
          /></template>
          <div :id="'athlete-team-' + id" v-show="teamsOpen" class="athlete-team">
            <UiHoverInfo
              v-for="racerId in game.teams[id] || []"
              :key="racerId"
              class="athlete-team-member"
              :title="cardName(racerId) + ' · ' + name(id)"
              :show-help="false"
              tabindex="0"
            >
              <UiPanel tone="subtle" density="compact"
                ><AthleteArt
                  :src="athleteArt(racerId)"
                  :alt="cardName(racerId)"
                  :width="96"
                  :height="70"
                /><span>{{ cardName(racerId) }}</span></UiPanel
              >
              <template #info
                ><p>{{ cards[racerId]?.summary }}</p
                ><p>{{ cards[racerId]?.notes }}</p></template
              >
            </UiHoverInfo>
          </div>
          <p v-if="!game.teams[id]?.length">{{
            picking || game.phase === 'draft-rolloff' ? '等待招募角色' : '全部角色已出賽'
          }}</p>
          <p v-for="racer in racersFor(id)" :key="racer.id"
            >出賽：{{ cardName(racer.racerId) }} · {{ racer.position }} 格<span
              v-if="racer.eliminated"
            >
              · 已淘汰</span
            ><span v-else-if="racer.finished"> · 已完賽</span></p
          >
          <UiBadge v-if="choosing" :label="game.selectedIds.includes(id) ? '已鎖定' : '選角中'" />
        </UiPanel>
      </div>
    </UiPanel>
    <UiPanel v-if="raceVisible && game.racers?.length" title="本場角色與能力">
      <template #actions
        ><UiButton
          :label="racersOpen ? '收合本場角色與能力' : '展開本場角色與能力'"
          :caption="racersOpen ? '收合' : '展開'"
          :aria-expanded="racersOpen"
          aria-controls="athlete-racer-details"
          @click="racersOpen = !racersOpen"
      /></template>
      <div id="athlete-racer-details" v-show="racersOpen"
        ><UiList
          ><UiListRow v-for="r in game.racers" :key="r.id"
            ><div class="athlete-racer-row"
              ><AthleteArt
                class="athlete-racer-art"
                :src="athleteArt(r.transformed ? 'weremouth' : r.racerId)"
                :alt="cardName(r.racerId)"
                :width="96"
                :height="70"
              /><div
                ><strong>{{ cardName(r.racerId) }} · {{ name(r.playerId) }}</strong
                ><UiBadge
                  :label="
                    r.eliminated
                      ? '淘汰'
                      : r.finished
                        ? '完賽'
                        : `${r.position} 格${r.tripped ? ' · 絆倒' : ''}`
                  "
                /><p>{{ cards[r.racerId]?.summary }}</p
                ><div v-for="power in r.copiedPowers" :key="power"
                  ><strong>額外能力：{{ cardName(power) }}</strong
                  ><p>{{ cards[power]?.summary }}</p
                  ><p>{{ cards[power]?.notes }}</p></div
                ><p v-if="r.transformed">已變身 W.E.R.E.M.O.U.T.H.</p
                ><p>{{ cards[r.racerId]?.notes }}</p></div
              ></div
            ></UiListRow
          ></UiList
        ></div
      ></UiPanel
    >
    <!-- Whirly World never triggers a Twist, so its dialog only explains the vortexes. -->
    <UiDialog ref="twistDialog" :title="track === 'whirly-world' ? '漩渦規則' : '本場 Twist'">
      <template v-if="track === 'twisty-twirl'"
        ><p>本場第一次跨越中央 Twist 圖示時觸發一張 Twist 卡；後續經過不再觸發。</p
        ><p>觸發進度：14 格。</p></template
      >
      <template v-else
        ><p>停在漩渦入口時，依賽道配對傳送至另一端；不是僅經過就觸發。</p
        ><p
          >目前漩渦配對：{{
            [4, 8, 11, 17, 20, 24]
              .map((n) => (game.direction === -1 ? 30 - n : n))
              .map((n) => `${n} ↔ ${portal(n)}`)
              .join('、')
          }}。</p
        ></template
      >
      <p
        >{{
          game.direction === -1 ? '目前為 Mirror World 逆向競速。' : '目前為順向競速。'
        }}手機可左右捲動查看完整賽道。</p
      >
      <template v-if="track !== 'whirly-world'"
        ><UiHeading :level="3">已觸發的 Twist</UiHeading>
        <div v-if="game.twistCards?.length" class="athlete-twists"
          ><div v-for="card in game.twistCards" :key="card.id"
            ><p>{{ card.summary }}</p
            ><AthleteArt
              :src="athleteArt(card.id, 'twist')"
              alt="本場已觸發的原版 Twist 卡"
              :width="428"
              :height="236" /></div></div
        ><p v-else>尚未觸發 Twist。</p></template
      >
    </UiDialog>
    <UiPanel title="賽況紀錄"
      ><p v-if="!game.events.length">尚無賽況紀錄。</p
      ><UiList v-else class="athlete-events"
        ><UiListRow v-for="event in [...game.events].reverse()" :key="event.id">{{
          eventText(event)
        }}</UiListRow></UiList
      ></UiPanel
    >
  </div>
</template>
<style scoped>
.athlete-scene {
  display: grid;
  gap: var(--stitch-gap-section);
  min-width: 0;
}
.athlete-scene > .ui-notice-slot:not([data-visible]) {
  display: none;
}
.athlete-scores {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: var(--stitch-gap-controls);
}
.athlete-player-group,
.athlete-roll-player {
  display: grid;
  align-content: start;
  justify-items: start;
  gap: var(--stitch-gap-label);
  min-width: 0;
}
.athlete-score-owner {
  display: flex;
  align-items: center;
  gap: var(--stitch-gap-label);
}
.athlete-rolloff {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
  gap: var(--stitch-gap-controls);
}
.athlete-roll-button {
  min-height: var(--stitch-control-height);
}
.athlete-awards {
  width: 100%;
  text-align: center;
}
.athlete-awards th,
.athlete-awards td {
  padding: var(--stitch-space-8);
}
.athlete-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  gap: var(--stitch-gap-controls);
}
.athlete-card-grid > .athlete-offer {
  width: min(100%, 22rem);
  justify-self: center;
}
.athlete-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--stitch-gap-controls);
}
.athlete-action-slot {
  min-height: var(--stitch-control-height);
  display: grid;
  align-content: start;
  gap: var(--stitch-gap-controls);
}
.athlete-draft-art {
  max-inline-size: 8.5rem;
  align-self: center;
}
.athlete-dice-popup {
  position: fixed;
  z-index: 10;
  inset-block-start: 22%;
  inset-inline-start: 50%;
  translate: -50% 0;
  display: grid;
  gap: var(--stitch-space-12);
  inline-size: max-content;
  max-inline-size: calc(100dvw - var(--stitch-space-32));
  pointer-events: none;
}
.athlete-dice-popup-rolls {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--stitch-space-12);
}
.athlete-power-popup > div {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--stitch-space-8);
}
.athlete-dice-popup-item {
  display: grid;
  justify-items: center;
  gap: var(--stitch-space-4);
  min-inline-size: 0;
  max-inline-size: 8rem;
  overflow-wrap: anywhere;
}
.athlete-team {
  display: grid;
  width: 100%;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--stitch-gap-label);
}
.athlete-team-member {
  display: grid;
  align-content: start;
  width: 100%;
  overflow-wrap: anywhere;
  font-size: var(--stitch-text-hint);
}
.athlete-track {
  position: relative;
  width: 100%;
  container-type: inline-size;
  aspect-ratio: 2688 / 830;
}
.athlete-track-cell {
  position: absolute;
  width: 5.5%;
  transform: translate(-50%, -50%);
  display: grid;
  justify-items: center;
}
.athlete-track-pieces {
  display: flex;
  align-items: start;
  justify-content: center;
  gap: var(--stitch-space-4);
}
.athlete-piece {
  display: grid;
  justify-items: center;
}
.athlete-piece-art {
  inline-size: clamp(1.5rem, 4.2cqi, 3rem);
}
.athlete-track-pieces:has(> .athlete-piece + .athlete-piece) .athlete-piece-art {
  inline-size: clamp(1.25rem, 2.8cqi, 2.25rem);
}
.athlete-stack-trigger {
  min-width: var(--stitch-control-height);
  width: max-content;
}
.athlete-stack-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(4rem, 1fr));
  gap: var(--stitch-gap-label);
}
.athlete-tripped {
  transform: rotate(-25deg);
}
.athlete-track-key {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--stitch-gap-label);
}
.athlete-racer-row {
  display: flex;
  align-items: center;
  gap: var(--stitch-gap-controls);
  min-width: 0;
}
.athlete-racer-row > div {
  min-width: 0;
  overflow-wrap: anywhere;
}
.athlete-racer-art {
  width: 5rem;
  flex: 0 0 5rem;
}
.athlete-twists {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  gap: var(--stitch-gap-controls);
}
.athlete-twists > div {
  max-width: 27rem;
}
.athlete-events {
  overflow-wrap: anywhere;
  max-height: 20rem;
  overflow: auto;
}
@media (max-width: 700px) {
  .athlete-card-grid {
    grid-template-columns: 1fr;
  }
}
.athlete-offer {
  display: grid;
  gap: var(--stitch-gap-controls);
  align-content: start;
  justify-items: stretch;
}
.athlete-offer > .ui-choice-card {
  justify-self: center;
  width: min(100%, 8.5rem);
}
.athlete-team-member .athlete-art {
  width: 4.5rem;
  height: 4.5rem;
  max-width: 100%;
  margin-inline: auto;
}
.athlete-team-member span {
  overflow-wrap: anywhere;
}
.athlete-team-member .ui-panel {
  display: grid;
  gap: var(--stitch-space-8);
  height: 100%;
  box-sizing: border-box;
}
.athlete-racer-row {
  align-items: start;
}
.athlete-player-group {
  justify-items: stretch;
}
.athlete-scene p {
  margin: 0;
}
.athlete-dice-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
}
.athlete-race-stage,
.athlete-race-side {
  display: grid;
  gap: var(--stitch-gap-section);
  align-items: start;
  min-width: 0;
}
.athlete-race-main {
  min-width: 0;
}
.athlete-race-side:empty {
  display: none;
}
@media (min-width: 1181px) {
  .athlete-race-side {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    align-items: stretch;
  }
}
</style>
