<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoomStore } from '../../stores/room';
import { useCodenamesStore } from '../../stores/codenames';
import type { CodenamesCard, CodenamesRole, CodenamesSnapshot } from '../../contracts/codenames';
import UiBadge from '../../components/UiBadge.vue';
import UiButton from '../../components/UiButton.vue';
import UiField from '../../components/UiField.vue';
import UiHeading from '../../components/UiHeading.vue';
import UiPanel from '../../components/UiPanel.vue';
import '../../styles/codenames.scss';

const props = defineProps<{ observer?: CodenamesSnapshot; focus?: string }>();
const room = useRoomStore();
const game = props.observer ? null : useCodenamesStore();

const s = computed(() => {
  if (!props.observer) return game!.state!;
  const team = props.observer.teams.findIndex((entry) => entry.members.includes(props.focus || ''));
  return { ...props.observer, myTeam: team, isSpymaster: false };
});

const clueWord = ref('');
const clueCount = ref('2');
const pendingCardIndex = ref<number | null>(null);

const turnKey = computed(() =>
  [room.scope, s.value?.roundId, s.value?.turn, s.value?.phase].join(':'),
);
watch(turnKey, () => {
  clueWord.value = '';
  clueCount.value = '2';
  pendingCardIndex.value = null;
});

const active = computed(
  () => !props.observer && !!s.value && !room.busy && room.connected && !s.value.interrupted,
);
const isSetup = computed(() => !!s.value && ['waiting', 'finished'].includes(s.value.phase));
const isMyTurn = computed(
  () => !!s.value && !props.observer && s.value.myTeam >= 0 && s.value.turnTeam === s.value.myTeam,
);
const canSubmitClue = computed(
  () => active.value && s.value.phase === 'clue' && isMyTurn.value && s.value.isSpymaster,
);
const canOperate = computed(
  () => active.value && s.value.phase === 'guess' && isMyTurn.value && !s.value.isSpymaster,
);
const canPass = computed(() => canOperate.value && (s.value?.guessesMade || 0) >= 1);

const pendingCard = computed(() =>
  pendingCardIndex.value !== null ? s.value?.board[pendingCardIndex.value] || null : null,
);

const clueWordClean = computed(() => clueWord.value.trim());
const clueValidationError = computed(() => {
  const w = clueWordClean.value;
  if (!w) return '';
  if (/\s/.test(w)) return '線索只能是一個單詞，不可含空白。';
  const norm = w.toLowerCase();
  const hit = s.value?.board.find((card) => {
    if (card.revealed) return false;
    const nw = card.word.toLowerCase();
    return norm === nw || norm.includes(nw) || nw.includes(norm);
  });
  if (hit) return `線索不可與未翻開詞彙「${hit.word}」相同或互相包含。`;
  return '';
});

function playerName(id: string) {
  return s.value?.players.find((p) => p.id === id)?.name || '特務';
}

function teamMembers(teamIdx: number) {
  const members = s.value?.teams[teamIdx]?.members || [];
  return members.map((id) => ({
    id,
    name: playerName(id),
    isSpymaster: s.value?.spymasters[teamIdx] === id,
    isMe: id === s.value?.me,
  }));
}

function roleLabel(role: CodenamesRole | null) {
  if (role === 'red') return '紅隊特務';
  if (role === 'blue') return '藍隊特務';
  if (role === 'bystander') return '無辜路人';
  if (role === 'assassin') return '☠️ 殺手';
  return '';
}

function formatCount(count: number | 'unlimited') {
  return count === 'unlimited' ? '∞' : String(count);
}

function canTouchCard(card: CodenamesCard) {
  return canOperate.value && !card.revealed;
}

function onSelectCard(card: CodenamesCard) {
  if (!canTouchCard(card)) return;
  pendingCardIndex.value = pendingCardIndex.value === card.index ? null : card.index;
}

async function submitClue() {
  if (!canSubmitClue.value || !clueWordClean.value || clueValidationError.value) return;
  const count = clueCount.value === 'unlimited' ? 'unlimited' : Number(clueCount.value);
  await game?.act('clue', { word: clueWordClean.value, count });
}

async function toggleMark(index: number) {
  if (!canOperate.value) return;
  await game?.act('mark', { index });
}

async function confirmGuess(index: number) {
  if (!canOperate.value) return;
  pendingCardIndex.value = null;
  await game?.act('guess', { index });
}

async function passTurn() {
  if (!canPass.value) return;
  pendingCardIndex.value = null;
  await game?.act('pass');
}
</script>

<template>
  <div class="codenames-scene" :data-phase="s.phase">
    <!-- Setup / Waiting Team & Spymaster Selection -->
    <section v-if="isSetup" class="codenames-setup" aria-label="紅藍分隊與指定隊長">
      <div v-if="s.phase === 'finished' && s.winner" class="codenames-banner-wrap">
        <UiPanel class="codenames-victory-panel" :data-winner-team="s.winner.teams[0]">
          <UiHeading :level="3"> 🏆 {{ s.winner.names.join('、') }}獲勝！ </UiHeading>
          <p class="codenames-banner-sub">{{ s.winner.reason }}</p>
        </UiPanel>
      </div>

      <div class="codenames-teams-grid">
        <UiPanel
          v-for="teamIdx in [0, 1]"
          :key="teamIdx"
          class="codenames-team-card"
          :data-team="teamIdx === 0 ? 'red' : 'blue'"
        >
          <div class="codenames-team-head">
            <UiHeading :level="3">
              {{ teamIdx === 0 ? '🔴 紅隊' : '🔵 藍隊' }}
            </UiHeading>
            <UiBadge :tone="teamIdx === 0 ? 'danger' : 'info'">
              {{ teamMembers(teamIdx).length }}／5 人
            </UiBadge>
          </div>
          <ul class="codenames-roster">
            <li v-for="m in teamMembers(teamIdx)" :key="m.id" class="codenames-roster-item">
              <span>{{ m.name }}{{ m.isMe ? '（你）' : '' }}</span>
              <UiBadge v-if="m.isSpymaster" tone="warning">🕵️ 隊長</UiBadge>
              <UiBadge v-else tone="neutral">隊員</UiBadge>
            </li>
            <li v-if="!teamMembers(teamIdx).length" class="codenames-roster-empty">
              尚未有成員加入
            </li>
          </ul>
          <div v-if="!observer" class="codenames-team-actions">
            <UiButton
              v-if="s.myTeam !== teamIdx"
              :disabled="!active || teamMembers(teamIdx).length >= 5"
              :caption="teamIdx === 0 ? '加入紅隊' : '加入藍隊'"
              :label="teamIdx === 0 ? '加入紅隊' : '加入藍隊'"
              @click="game?.act('team', { team: teamIdx })"
            />
            <template v-else>
              <UiButton
                v-if="!s.isSpymaster"
                variant="primary"
                :disabled="!active"
                caption="🕵️ 擔任隊長"
                label="擔任本隊隊長"
                @click="game?.act('role', { spymaster: true })"
              />
              <UiButton
                v-else
                :disabled="!active"
                caption="卸任隊長"
                label="卸任本隊隊長"
                @click="game?.act('role', { spymaster: false })"
              />
            </template>
          </div>
        </UiPanel>
      </div>

      <div v-if="!observer && room.gameManager" class="codenames-setup-tools">
        <UiButton
          :disabled="!active"
          caption="🔀 隨機分隊"
          label="將房間所有成員隨機平分至紅藍兩隊"
          @click="game?.act('shuffle')"
        />
      </div>
    </section>

    <!-- Active Match & Finished Board Review -->
    <template v-if="s.board.length > 0">
      <!-- Scoreboard & Turn Status -->
      <UiPanel class="codenames-status-bar">
        <div class="codenames-scores">
          <div
            class="codenames-score-pill"
            data-team="red"
            :data-active="s.phase !== 'finished' && s.turnTeam === 0 ? 'true' : undefined"
          >
            <span class="codenames-score-label">🔴 紅隊剩餘</span>
            <strong class="codenames-score-num">{{ s.remaining[0] }}</strong>
          </div>
          <div class="codenames-turn-meta">
            <UiBadge :tone="s.turnTeam === 0 ? 'danger' : 'info'">
              {{
                s.phase === 'finished'
                  ? '對局已結束（公開完整密鑰卡）'
                  : `第 ${s.turn} 回合 · ${s.teams[s.turnTeam]?.name || ''}${
                      s.phase === 'clue' ? '隊長出題中' : '隊員指認中'
                    }`
              }}
            </UiBadge>
            <UiBadge
              v-if="!observer && s.myTeam >= 0"
              :tone="s.isSpymaster ? 'warning' : 'neutral'"
            >
              {{
                s.isSpymaster
                  ? `🕵️ 你是${s.teams[s.myTeam]?.name}隊長（可見密鑰卡）`
                  : `🔎 你是${s.teams[s.myTeam]?.name}隊員`
              }}
            </UiBadge>
            <UiBadge v-else-if="observer" tone="neutral">👁️ 觀戰視角（隱藏密鑰）</UiBadge>
          </div>
          <div
            class="codenames-score-pill"
            data-team="blue"
            :data-active="s.phase !== 'finished' && s.turnTeam === 1 ? 'true' : undefined"
          >
            <span class="codenames-score-label">🔵 藍隊剩餘</span>
            <strong class="codenames-score-num">{{ s.remaining[1] }}</strong>
          </div>
        </div>

        <!-- Current Clue Display during Guess Phase -->
        <div v-if="s.phase === 'guess' && s.currentClue" class="codenames-active-clue">
          <span class="codenames-clue-label">
            {{ s.teams[s.currentClue.team]?.name }}隊長線索：
          </span>
          <strong class="codenames-clue-word">{{ s.currentClue.word }}</strong>
          <UiBadge :tone="s.currentClue.team === 0 ? 'danger' : 'info'">
            {{ formatCount(s.currentClue.count) }}
          </UiBadge>
          <span class="codenames-clue-quota">
            已猜 {{ s.guessesMade }} 次 ·
            {{
              s.guessesRemaining === null
                ? '不限猜測次數（至少須猜 1 張）'
                : `還可猜 ${s.guessesRemaining} 次（含 +1 額外機會）`
            }}
          </span>
          <UiButton
            v-if="canOperate"
            :disabled="!canPass"
            caption="結束本回合"
            label="結束本回合並換對方出題"
            @click="passTurn"
          />
        </div>

        <!-- Spymaster Clue Composer -->
        <form v-if="canSubmitClue" class="codenames-clue-form" @submit.prevent="submitClue">
          <UiField
            v-model="clueWord"
            class="codenames-clue-input"
            label="線索單詞（不可含空白或未翻開版面詞）"
            maxlength="20"
            placeholder="例如：星際"
            :error="clueValidationError || undefined"
            :disabled="!active"
          />
          <UiField
            v-model="clueCount"
            class="codenames-clue-count"
            label="關聯張數"
            control="select"
            :disabled="!active"
          >
            <option value="1">1 張（最多猜 2 次）</option>
            <option value="2">2 張（最多猜 3 次）</option>
            <option value="3">3 張（最多猜 4 次）</option>
            <option value="4">4 張（最多猜 5 次）</option>
            <option value="5">5 張（最多猜 6 次）</option>
            <option value="6">6 張（最多猜 7 次）</option>
            <option value="7">7 張（最多猜 8 次）</option>
            <option value="8">8 張（最多猜 9 次）</option>
            <option value="9">9 張（最多猜 10 次）</option>
            <option value="0">0（排除提示・不限次數）</option>
            <option value="unlimited">∞（無限次・追補線索）</option>
          </UiField>
          <UiButton
            variant="primary"
            type="submit"
            :disabled="!active || !clueWordClean || !!clueValidationError"
            caption="送出線索"
            label="送出本回合線索"
          />
        </form>

        <!-- Operative Selected-Card Confirmation Bar -->
        <div
          v-if="canOperate && pendingCard && !pendingCard.revealed"
          class="codenames-confirm-bar"
        >
          <span>
            已選取詞彙卡：<strong>「{{ pendingCard.word }}」</strong>
          </span>
          <div class="codenames-confirm-actions">
            <UiButton
              variant="primary"
              :disabled="!active"
              caption="👆 確認指認翻開"
              :label="`確認指認並翻開「${pendingCard.word}」`"
              @click="confirmGuess(pendingCard.index)"
            />
            <UiButton
              :disabled="!active"
              caption="🔖 標記／取消討論"
              :label="`標記「${pendingCard.word}」供隊友討論`"
              @click="toggleMark(pendingCard.index)"
            />
            <UiButton caption="取消選取" label="取消目前選取" @click="pendingCardIndex = null" />
          </div>
        </div>
      </UiPanel>

      <!-- 5x5 Agent Word Board -->
      <section class="codenames-board" aria-label="機密代號 5×5 詞彙盤面">
        <div
          v-for="card in s.board"
          :key="card.index"
          class="codenames-card"
          :class="{
            'is-revealed': card.revealed,
            'is-clickable': canTouchCard(card),
            'is-selected': pendingCardIndex === card.index && !card.revealed,
            'is-key-visible': !card.revealed && !!card.role,
          }"
          :data-role="card.role || 'hidden'"
          :role="canTouchCard(card) ? 'button' : undefined"
          :tabindex="canTouchCard(card) ? 0 : undefined"
          :aria-pressed="canTouchCard(card) ? pendingCardIndex === card.index : undefined"
          :aria-label="
            card.word +
            (card.revealed && card.role
              ? `（已翻開：${roleLabel(card.role)}）`
              : card.role
                ? `（密鑰：${roleLabel(card.role)}）`
                : '（未翻開）')
          "
          @click="onSelectCard(card)"
          @keydown.enter.prevent="onSelectCard(card)"
          @keydown.space.prevent="onSelectCard(card)"
        >
          <span v-if="card.role" class="codenames-card-tag">
            {{ roleLabel(card.role) }}
          </span>
          <span class="codenames-card-word">{{ card.word }}</span>
          <div v-if="!card.revealed && card.marks.length" class="codenames-card-marks">
            <span v-for="m in card.marks" :key="m.id" class="codenames-mark-chip">
              🔖 {{ m.name }}
            </span>
          </div>
        </div>
      </section>

      <!-- Clue & Guess History -->
      <UiPanel v-if="s.clueHistory.length" class="codenames-history">
        <UiHeading :level="3">📜 行動紀錄</UiHeading>
        <ol class="codenames-history-list">
          <li
            v-for="entry in [...s.clueHistory].reverse()"
            :key="entry.turn"
            class="codenames-history-item"
          >
            <UiBadge :tone="entry.team === 0 ? 'danger' : 'info'">
              第 {{ entry.turn }} 回合 · {{ s.teams[entry.team]?.name }}
            </UiBadge>
            <strong>「{{ entry.word }} {{ formatCount(entry.count) }}」</strong>
            <span class="codenames-history-guesses">
              <template v-if="entry.guesses.length">
                →
                <span
                  v-for="(g, gi) in entry.guesses"
                  :key="gi"
                  class="codenames-history-chip"
                  :data-role="g.role"
                >
                  {{ g.word }}（{{ roleLabel(g.role) }}）
                </span>
              </template>
              <template v-else>（指認中…）</template>
            </span>
          </li>
        </ol>
      </UiPanel>
    </template>
  </div>
</template>
