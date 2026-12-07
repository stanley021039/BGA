'use strict';
const { CRUEL_QUESTIONS } = require('./majority-cruel-catalog'),
  clone = (v) => JSON.parse(JSON.stringify(v));
const modes = new Set(['teams', 'individual']),
  scoring = new Set(['majority', 'minority']);
const teamPlayerCounts = [4, 6, 8];
const methods = {
  isCruel() {
    return this.options.mode === 'cruel';
  },
  testBotCount() {
    if (!this.isCruel() || this.options.cruelRules !== 'teams') return 1;
    if (!['waiting', 'finished'].includes(this.phase)) return 0;
    const count = this.activePlayers().length;
    return (teamPlayerCounts.find((size) => size > count) ?? count) - count;
  },
  cruelOrder() {
    const ids = this.activePlayers().map((p) => p.id);
    return [
      ...(this.pairOrder || []).filter((id) => ids.includes(id)),
      ...ids.filter((id) => !(this.pairOrder || []).includes(id)),
    ];
  },
  setupCruelTeams() {
    const ids = this.cruelOrder();
    return Array.from({ length: Math.ceil(ids.length / 2) }, (_, i) => ({
      id: 'team-' + (i + 1),
      name: '第 ' + (i + 1) + ' 隊',
      members: ids.slice(2 * i, 2 * i + 2),
      score: 0,
    }));
  },
  pairCruel(id, { playerId, partnerId }) {
    if (
      id !== this.host ||
      !['waiting', 'finished'].includes(this.phase) ||
      !this.isCruel() ||
      this.options.cruelRules !== 'teams'
    )
      throw Error('只能由房主在開局前調整隊伍');
    const order = this.cruelOrder(),
      a = order.indexOf(playerId),
      b = order.indexOf(partnerId);
    if (a < 0 || b < 0 || a === b || (a ^ 1) >= order.length)
      throw Error('請先讓兩位不同的隊員到齊');
    [order[a ^ 1], order[b]] = [order[b], order[a ^ 1]];
    this.pairOrder = order;
    this.event('teams', '房主已調整隊伍');
  },
  validateCruelStart() {
    const n = this.activePlayers().length;
    if (this.options.cruelRules === 'teams' && !teamPlayerCounts.includes(n))
      throw Error('雙人隊需要 4、6 或 8 人');
    if (this.options.cruelRules === 'individual' && (n < 1 || n > 12))
      throw Error('個人玩法需要 1 至 12 人');
  },
  initCruel() {
    this.roundLimit = 10;
    this.cruelSeats = this.activePlayers().map((p) => p.id);
    this.cruelTeams = this.options.cruelRules === 'teams' ? this.setupCruelTeams() : [];
    this.cruelSkipped = {};
    this.cruelDeck = [];
  },
  nextCruelQuestion() {
    const pool = CRUEL_QUESTIONS.filter((q) => !this.cruelDeck.includes(q.id));
    if (!pool.length) throw Error('圖片題庫已用完');
    this.question = clone(pool[this.rng(pool.length)]);
    this.cruelDeck.push(this.question.id);
    this.topic = 'cruel';
    this.questionType = 'two';
    this.candidates = [];
    this.phase = 'answering';
    this.deadline = Date.now() + 120000;
    this.event('ask', '圖片題已公開，請秘密選 A 或 B');
  },
  replaceCruel(id, data) {
    if (this.phase !== 'answering' || !this.participantIds.includes(id))
      throw Error('這題無法更換');
    if (data.questionId !== this.question.id) throw Error('題目已更新，請重新選擇');
    if (Date.now() >= this.deadline) {
      this.close('timeout');
      throw Error('作答時間已結束');
    }
    if (this.cruelSkipped[id]) throw Error('本局換題機會已用完');
    if (Object.keys(this.answers).length) throw Error('有人交卷後不能換題');
    this.cruelSkipped[id] = true;
    this.nextCruelQuestion();
    this.event('replace', this.player(id).name + ' 使用一次換題');
  },
  scoreCruel() {
    if (this.phase !== 'answering') throw Error('本題已結算');
    const gains = Object.fromEntries(this.players.map((p) => [p.id, 0])),
      teamGains = {},
      teamMode = this.options.cruelRules === 'teams',
      solo = this.participantIds.length === 1;
    if (teamMode) {
      for (const t of this.cruelTeams) {
        const [a, b] = t.members,
          ok =
            Object.hasOwn(this.answers, a) &&
            Object.hasOwn(this.answers, b) &&
            this.answers[a] === this.answers[b];
        teamGains[t.id] = ok ? 1 : 0;
        if (ok) {
          t.score++;
          for (const id of t.members) {
            this.player(id).score = t.score;
            gains[id] = 1;
          }
        }
      }
    } else if (!solo) {
      const counts = this.groups.map((g) => g.count),
        n = this.options.cruelScoring === 'minority' ? Math.min(...counts) : Math.max(...counts),
        leaders = this.groups.filter((g) => g.count === n),
        win =
          leaders.length === 1 &&
          (this.options.cruelScoring !== 'minority' || this.groups.length === 2)
            ? leaders[0]
            : null;
      for (const g of this.groups) {
        g.winner = g === win;
        if (g.winner)
          for (const id of g.playerIds) {
            gains[id] = 1;
            this.player(id).score++;
          }
      }
    }
    this.phase = 'reveal';
    this.deadline = null;
    this.result = {
      points: solo ? 0 : 1,
      presenterPenalty: 0,
      round: this.round,
      groups: clone(this.groups),
      answers: clone(this.answers),
      gains,
      teamGains,
      missingIds: this.participantIds.filter((id) => !Object.hasOwn(this.answers, id)),
      reason: this.closedReason,
      cruel: true,
      solo,
    };
    this.event(
      'reveal',
      teamMode ? '隊友同答各得 1 分' : solo ? '已記錄你的選擇' : '已按開局規則計分，平票不加分',
    );
    this.completeAchievementUnit('rules_completed');
  },
  finishCruel() {
    const team = this.options.cruelRules === 'teams',
      solo = this.cruelSeats.length === 1,
      list = team
        ? this.cruelTeams
        : this.activePlayers().filter((p) => this.cruelSeats.includes(p.id)),
      high = Math.max(0, ...list.map((p) => p.score)),
      leaders = list.filter((p) => p.score === high);
    this.winner = solo
      ? { ids: [], score: 0, reason: '完成十題，看看你的選擇回顧' }
      : {
          ids: team ? leaders.flatMap((t) => t.members) : leaders.map((p) => p.id),
          score: high,
          teamIds: team ? leaders.map((t) => t.id) : [],
        };
  },
  cruelView(id) {
    if (!this.isCruel()) return null;
    return {
      rules: this.options.cruelRules,
      scoring: this.options.cruelScoring,
      teams:
        this.options.cruelRules !== 'teams'
          ? []
          : this.phase === 'waiting'
            ? this.setupCruelTeams()
            : clone(this.cruelTeams || []),
      skipRemaining: !this.cruelSkipped?.[id],
      canReplace:
        this.phase === 'answering' &&
        this.participantIds.includes(id) &&
        !this.cruelSkipped?.[id] &&
        !Object.keys(this.answers).length,
      questionId: this.question?.id || null,
      solo: this.participantIds.length === 1,
      recap: this.phase === 'finished' ? clone(this.results || []) : [],
    };
  },
};
module.exports = { methods, modes, scoring };
