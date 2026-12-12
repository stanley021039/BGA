'use strict';
const { randomUUID } = require('node:crypto');
const { normalize } = require('../games/party-base');
const { WORD_GROUPS, WORD_THEME_INDEX } = require('../games/codenames-catalog');
const { TEAM_ROLES } = require('../games/codenames');

// Fair practice AI: reads ONLY room.view(player.id).
// - As Spymaster: uses its own legal key card to pick a real semantic theme clue.
// - As Operative: NEVER sees hidden roles; matches clue to public categories or guesses safely,
//   and passes once guessesMade reaches the clue count.

function isLegalClue(word, board) {
  const normClue = normalize(word);
  if (!normClue || /\s/.test(word)) return false;
  for (const card of board) {
    if (card.revealed) continue;
    const normWord = normalize(card.word);
    if (normClue === normWord || normClue.includes(normWord) || normWord.includes(normClue)) {
      return false;
    }
  }
  return true;
}

module.exports = {
  maxPlayers: 10,
  plan(room, player) {
    const s = room.view(player.id);
    const team = s.myTeam;
    if (team < 0 || s.turnTeam !== team || s.interrupted) return null;

    const input = { roundId: s.roundId, turn: s.turn, requestId: randomUUID() };
    const op = (action, data = {}) => ({
      actor: player.id,
      action,
      input: { ...input, ...data },
      run: (r) => r.act(player.id, action, { ...input, ...data }),
    });

    if (s.phase === 'clue' && s.isSpymaster) {
      const ownRole = TEAM_ROLES[team];
      const ownCards = s.board.filter((c) => !c.revealed && c.role === ownRole);
      if (!ownCards.length) return null;

      // Group own unrevealed cards by semantic theme
      const buckets = new Map();
      for (const card of ownCards) {
        const gi = WORD_THEME_INDEX.get(card.word);
        if (gi === undefined) continue;
        buckets.set(gi, (buckets.get(gi) || 0) + 1);
      }
      const ranked = [...buckets.entries()].sort((a, b) => b[1] - a[1]);
      const usedWords = new Set((s.clueHistory || []).map((c) => normalize(c.word)));

      for (const [gi, count] of ranked) {
        const group = WORD_GROUPS[gi];
        for (const candidate of group.clues) {
          if (usedWords.has(normalize(candidate))) continue;
          if (isLegalClue(candidate, s.board)) {
            return op('clue', { word: candidate, count: Math.min(3, count) });
          }
        }
      }
      // Fallback legal single-word clues
      for (const fallback of ['線索', '聯想', '代號', '秘密', '計畫', '任務', '行動', '暗語']) {
        if (!usedWords.has(normalize(fallback)) && isLegalClue(fallback, s.board)) {
          return op('clue', { word: fallback, count: 1 });
        }
      }
      return op('clue', { word: '指令' + s.turn, count: 1 });
    }

    if (s.phase === 'guess' && !s.isSpymaster && s.currentClue) {
      // Only the first non-spymaster operative bot acts to avoid duplicate race guesses
      const operatives = (s.teams[team]?.members || []).filter((id) => id !== s.spymasters[team]);
      const actingBot = operatives.find((id) => room.player(id)?.bot);
      if (actingBot && actingBot !== player.id) return null;

      const clueCount =
        s.currentClue.count === 'unlimited' ? 2 : Math.max(1, Number(s.currentClue.count) || 1);
      if (s.guessesMade >= clueCount) {
        return op('pass');
      }

      const unrevealed = s.board.filter((c) => !c.revealed);
      if (!unrevealed.length) return op('pass');

      // Match clue word against public WORD_GROUPS clues (using only public info!)
      const normClue = normalize(s.currentClue.word);
      const matchedGroupIdx = WORD_GROUPS.findIndex((g) =>
        g.clues.some((c) => normalize(c) === normClue),
      );
      if (matchedGroupIdx >= 0) {
        const themed = unrevealed.filter((c) => WORD_THEME_INDEX.get(c.word) === matchedGroupIdx);
        if (themed.length) {
          return op('guess', { index: themed[0].index });
        }
      }
      return op('guess', { index: unrevealed[0].index });
    }

    return null;
  },
};
