'use strict';
const { randomUUID } = require('node:crypto');
const { PartyRoom, fail, clone, text, normalize } = require('./party-base');
const { WORDS } = require('./codenames-catalog');

const TEAM_NAMES = Object.freeze(['紅隊', '藍隊']);
const TEAM_ROLES = Object.freeze(['red', 'blue']);
const BOARD_SIZE = 25;
const MAX_TEAM_MEMBERS = 5;

function parseClueCount(raw) {
  if (raw === 'unlimited' || raw === -1 || raw === '∞') return 'unlimited';
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 9) {
    fail('INVALID_CLUE_COUNT', '提示數量必須為 0–9 或無限（∞）', 400);
  }
  return n;
}

function validateClueWord(rawWord, board) {
  const trimmed = text(rawWord, 20);
  if (!trimmed) fail('INVALID_CLUE', '請輸入一個線索詞', 400);
  if (/\s/.test(trimmed)) fail('INVALID_CLUE', '線索只能是一個單詞，不能包含空白', 400);
  const normClue = normalize(trimmed);
  if (!normClue) fail('INVALID_CLUE', '線索必須包含有效文字', 400);
  for (const card of board) {
    if (card.revealed) continue;
    const normWord = normalize(card.word);
    if (!normWord) continue;
    if (normClue === normWord || normClue.includes(normWord) || normWord.includes(normClue)) {
      fail('ILLEGAL_CLUE', `線索不可與未翻開的版面詞「${card.word}」相同或互相包含`, 400);
    }
  }
  return trimmed;
}

class CodenamesRoom extends PartyRoom {
  constructor(code, name, rng, now) {
    super('codenames', code, name, 10, 4, rng, now);
    this.teams = [{ members: [] }, { members: [] }];
    this.spymasters = [null, null];
    this.startingTeam = 0;
    this.turnTeam = 0;
    this.turn = 0;
    this.board = [];
    this.currentClue = null;
    this.guessesRemaining = 0;
    this.guessesMade = 0;
    this.marks = {};
    this.clueHistory = [];
    this.turnLog = [];
    this.roundLimit = 0;
    this.deadline = null;
  }

  teamOf(id) {
    return this.teams.findIndex((t) => t.members.includes(id));
  }

  isSpymaster(id) {
    const t = this.teamOf(id);
    return t >= 0 && this.spymasters[t] === id;
  }

  testBotCount() {
    const needed = this.teams.reduce(
      (total, team) => total + Math.max(0, 2 - team.members.filter((id) => this.player(id)).length),
      0,
    );
    return Math.max(1, needed);
  }

  add(name, bot = false) {
    const p = super.add(name, bot);
    this.assignTeam(p);
    return p;
  }

  pruneTeams() {
    this.teams.forEach((t, ti) => {
      t.members = t.members.filter((id) => this.player(id));
      if (this.spymasters[ti] && !t.members.includes(this.spymasters[ti])) {
        this.spymasters[ti] = null;
      }
    });
  }

  assignTeam(p) {
    this.pruneTeams();
    const existing = this.teamOf(p.id);
    if (existing >= 0 && this.teams[existing].members.length <= MAX_TEAM_MEMBERS) return;
    this.teams.forEach((t) => (t.members = t.members.filter((id) => id !== p.id)));
    const counts = this.teams.map((t) => t.members.length);
    const target = counts[0] <= counts[1] ? 0 : 1;
    this.teams[target].members.push(p.id);
  }

  assign(id, team) {
    if (!['waiting', 'finished'].includes(this.phase)) fail('MATCH_STARTED', '開局後不能換隊');
    if (![0, 1].includes(team)) fail('INVALID_TEAM', '請選擇紅隊或藍隊', 400);
    this.pruneTeams();
    const current = this.teamOf(id);
    if (current === team) return;
    if (this.teams[team].members.length >= MAX_TEAM_MEMBERS) {
      fail('TEAM_FULL', `每隊最多 ${MAX_TEAM_MEMBERS} 人`);
    }
    if (current >= 0 && this.spymasters[current] === id) this.spymasters[current] = null;
    this.teams.forEach((t) => (t.members = t.members.filter((n) => n !== id)));
    this.teams[team].members.push(id);
    this.event('team', this.player(id).name + ' 加入' + TEAM_NAMES[team]);
  }

  setSpymaster(id, want) {
    if (!['waiting', 'finished'].includes(this.phase)) fail('MATCH_STARTED', '開局後不能更換隊長');
    this.pruneTeams();
    const team = this.teamOf(id);
    if (team < 0) fail('NO_TEAM', '請先加入隊伍');
    if (want) {
      this.spymasters[team] = id;
      this.event('role', this.player(id).name + ' 擔任' + TEAM_NAMES[team] + '隊長');
    } else if (this.spymasters[team] === id) {
      this.spymasters[team] = null;
      this.event('role', this.player(id).name + ' 卸任' + TEAM_NAMES[team] + '隊長');
    }
  }

  shuffleTeams() {
    if (!['waiting', 'finished'].includes(this.phase)) fail('MATCH_STARTED', '開局後不能重新分隊');
    const active = this.players.filter((p) => !p.kicked);
    const pool = active.map((p) => p.id);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = this.index(i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.teams = [{ members: [] }, { members: [] }];
    this.spymasters = [null, null];
    pool.forEach((id, i) => {
      this.teams[i % 2].members.push(id);
    });
    this.event('team', '已隨機重新分配紅藍兩隊。');
  }

  index(n) {
    const x = this.rng(n);
    if (!Number.isInteger(x) || x < 0 || x >= n) throw Error('無效抽樣');
    return x;
  }

  remainingCounts() {
    let red = 0;
    let blue = 0;
    for (const card of this.board) {
      if (card.revealed) continue;
      if (card.role === 'red') red++;
      else if (card.role === 'blue') blue++;
    }
    return [red, blue];
  }

  start() {
    if (!['waiting', 'finished'].includes(this.phase)) fail('MATCH_STARTED', '遊戲已開始');
    this.pruneTeams();
    const members = this.teams.map((t) => t.members.filter((id) => this.player(id)));
    if (members.some((m) => m.length < 2 || m.length > MAX_TEAM_MEMBERS)) {
      fail('NEED_TEAMS', `需要紅藍兩隊，每隊 2–${MAX_TEAM_MEMBERS} 人`, 400);
    }

    // Ensure both teams have a Spymaster (prefer chosen player, else first non-bot or first member)
    const spymasters = members.map((m, ti) => {
      if (this.spymasters[ti] && m.includes(this.spymasters[ti])) return this.spymasters[ti];
      const human = m.find((id) => !this.player(id)?.bot);
      return human || m[0];
    });

    // Draw 25 unique words from the 400-word bank
    const wordPool = [...WORDS];
    const pickedWords = [];
    for (let i = 0; i < BOARD_SIZE; i++) {
      pickedWords.push(wordPool.splice(this.index(wordPool.length), 1)[0]);
    }

    // Official Codenames Key Card: 9 starting team, 8 second team, 7 bystanders, 1 assassin
    const startingTeam = this.index(2);
    const secondTeam = 1 - startingTeam;
    const rolePool = [
      ...Array(9).fill(TEAM_ROLES[startingTeam]),
      ...Array(8).fill(TEAM_ROLES[secondTeam]),
      ...Array(7).fill('bystander'),
      'assassin',
    ];
    for (let i = rolePool.length - 1; i > 0; i--) {
      const j = this.index(i + 1);
      [rolePool[i], rolePool[j]] = [rolePool[j], rolePool[i]];
    }

    this.prepare();
    this.round = 1;
    this.roundId = randomUUID();
    this.teams = members.map((m) => ({ members: m }));
    this.spymasters = spymasters;
    this.startingTeam = startingTeam;
    this.turnTeam = startingTeam;
    this.turn = 1;
    this.board = pickedWords.map((word, index) => ({
      index,
      word,
      role: rolePool[index],
      revealed: false,
      revealedBy: null,
      revealedTurn: null,
    }));
    this.currentClue = null;
    this.guessesRemaining = 0;
    this.guessesMade = 0;
    this.marks = {};
    this.clueHistory = [];
    this.turnLog = [];
    this.phase = 'clue';
    this.event(
      'start',
      `機密代號開局！${TEAM_NAMES[startingTeam]}先攻（需找 9 名特務，${TEAM_NAMES[secondTeam]}需找 8 名）。`,
    );
  }

  advanceTurn(note) {
    this.turnTeam = 1 - this.turnTeam;
    this.turn++;
    this.round = Math.ceil(this.turn / 2);
    this.currentClue = null;
    this.guessesRemaining = 0;
    this.guessesMade = 0;
    this.marks = {};
    this.phase = 'clue';
    if (note) this.event('turn', note);
  }

  end(winnerTeam, reasonCode, detail) {
    this.phase = 'finished';
    this.marks = {};
    const reasons = {
      agents: '全數特務已接應完成',
      opponent_agents: '對手協助翻出最後一名己方特務',
      assassin: '對手誤觸殺手卡，立即出局',
    };
    const reason = reasons[reasonCode] || detail || '對局結束';
    this.winner = {
      teams: [winnerTeam],
      names: [TEAM_NAMES[winnerTeam]],
      reason,
      reasonCode,
    };
    const remaining = this.remainingCounts();
    this.players.forEach((p) => {
      const t = this.teamOf(p.id);
      p.score = t === winnerTeam ? 1 : 0;
    });
    this.results.push({
      winnerTeam,
      winnerName: TEAM_NAMES[winnerTeam],
      reason,
      remaining,
      turns: this.turn,
    });
    this.event('finish', `${detail ? detail + ' ' : ''}${TEAM_NAMES[winnerTeam]}獲勝！`);
  }

  act(id, action, data = {}) {
    return this.command(id, action, data, () => {
      if (action === 'team') {
        this.assign(id, Number(data.team));
        return;
      }
      if (action === 'role') {
        this.setSpymaster(id, Boolean(data.spymaster));
        return;
      }
      if (action === 'shuffle') {
        if (this.host !== id && !this.managerIds?.has(id)) {
          fail('HOST_ONLY', '只有房主或管理員可隨機分隊', 403);
        }
        this.shuffleTeams();
        return;
      }

      if (data.turn !== undefined && Number(data.turn) !== this.turn) {
        fail('STALE_TURN', '回合已推進，請重新查看最新盤面');
      }

      const team = this.teamOf(id);
      if (team < 0) fail('NO_TEAM', '你尚未加入隊伍', 403);

      if (action === 'clue') {
        if (this.phase !== 'clue') fail('INVALID_PHASE', '現在不是隊長出題階段');
        if (team !== this.turnTeam)
          fail('NOT_YOUR_TURN', `現在輪到${TEAM_NAMES[this.turnTeam]}出題`, 403);
        if (this.spymasters[team] !== id) {
          fail('SPYMASTER_ONLY', '只有本回合的隊長可以送出線索', 403);
        }
        const word = validateClueWord(data.word, this.board);
        const count = parseClueCount(data.count);
        const clueEntry = {
          turn: this.turn,
          team,
          spymasterId: id,
          spymasterName: this.player(id)?.name || '',
          word,
          count,
          guesses: [],
        };
        this.currentClue = clueEntry;
        this.clueHistory.push(clueEntry);
        this.guessesRemaining = count === 0 || count === 'unlimited' ? null : count + 1;
        this.guessesMade = 0;
        this.marks = {};
        this.phase = 'guess';
        const countLabel = count === 'unlimited' ? '∞' : String(count);
        this.event('clue', `${TEAM_NAMES[team]}隊長給出線索：「${word} ${countLabel}」`);
        return;
      }

      if (action === 'mark') {
        if (this.phase !== 'guess') fail('INVALID_PHASE', '現在不是隊員指認階段');
        if (team !== this.turnTeam)
          fail('NOT_YOUR_TURN', `現在輪到${TEAM_NAMES[this.turnTeam]}指認`, 403);
        if (this.spymasters[team] === id) {
          fail('OPERATIVE_ONLY', '隊長在猜詞階段不可標記或提示卡片', 403);
        }
        const idx = Number(data.index);
        if (!Number.isInteger(idx) || idx < 0 || idx >= BOARD_SIZE) {
          fail('INVALID_CARD', '卡片編號無效', 400);
        }
        if (this.board[idx].revealed) fail('ALREADY_REVEALED', '這張詞彙卡已經翻開');
        const list = Array.isArray(this.marks[idx]) ? this.marks[idx].slice() : [];
        const pos = list.indexOf(id);
        if (pos >= 0) list.splice(pos, 1);
        else list.push(id);
        if (list.length) this.marks[idx] = list;
        else delete this.marks[idx];
        return;
      }

      if (action === 'guess') {
        if (this.phase !== 'guess') fail('INVALID_PHASE', '現在不是隊員指認階段');
        if (team !== this.turnTeam)
          fail('NOT_YOUR_TURN', `現在輪到${TEAM_NAMES[this.turnTeam]}指認`, 403);
        if (this.spymasters[team] === id) {
          fail('OPERATIVE_ONLY', '隊長不能親自翻開詞彙卡，請交給隊員指認', 403);
        }
        const idx = Number(data.index);
        if (!Number.isInteger(idx) || idx < 0 || idx >= BOARD_SIZE) {
          fail('INVALID_CARD', '卡片編號無效', 400);
        }
        const card = this.board[idx];
        if (card.revealed) fail('ALREADY_REVEALED', '這張詞彙卡已經翻開');

        card.revealed = true;
        card.revealedBy = team;
        card.revealedTurn = this.turn;
        delete this.marks[idx];
        this.guessesMade++;

        const actorName = this.player(id)?.name || '';
        const guessRecord = {
          index: idx,
          word: card.word,
          role: card.role,
          byId: id,
          byName: actorName,
        };
        if (this.currentClue) this.currentClue.guesses.push(guessRecord);
        this.turnLog.push({ turn: this.turn, team, ...guessRecord });

        const ownRole = TEAM_ROLES[team];
        const oppTeam = 1 - team;
        const oppRole = TEAM_ROLES[oppTeam];
        const remaining = this.remainingCounts();

        if (card.role === 'assassin') {
          this.end(
            oppTeam,
            'assassin',
            `${TEAM_NAMES[team]}翻開了「${card.word}」，竟然是殺手卡！`,
          );
          return;
        }

        if (card.role === ownRole) {
          if (remaining[team] === 0) {
            this.end(
              team,
              'agents',
              `${TEAM_NAMES[team]}翻開「${card.word}」，成功找齊所有己方特務！`,
            );
            return;
          }
          if (this.guessesRemaining !== null) {
            this.guessesRemaining--;
            if (this.guessesRemaining <= 0) {
              this.advanceTurn(
                `${TEAM_NAMES[team]}答對「${card.word}」並用完本回合全部猜測次數（含 +1 額外機會），換${TEAM_NAMES[oppTeam]}出題。`,
              );
              return;
            }
          }
          this.event(
            'guess',
            `${TEAM_NAMES[team]}答對了「${card.word}」（己方特務）！可繼續指認或結束回合。`,
          );
          return;
        }

        if (card.role === oppRole) {
          if (remaining[oppTeam] === 0) {
            this.end(
              oppTeam,
              'opponent_agents',
              `${TEAM_NAMES[team]}誤翻了「${card.word}」，幫${TEAM_NAMES[oppTeam]}找齊最後一名特務！`,
            );
            return;
          }
          this.advanceTurn(
            `${TEAM_NAMES[team]}誤翻了「${card.word}」（${TEAM_NAMES[oppTeam]}特務），回合立即結束，換${TEAM_NAMES[oppTeam]}出題。`,
          );
          return;
        }

        // Bystander
        this.advanceTurn(
          `${TEAM_NAMES[team]}翻開了「${card.word}」（無辜路人），回合結束，換${TEAM_NAMES[oppTeam]}出題。`,
        );
        return;
      }

      if (action === 'pass') {
        if (this.phase !== 'guess') fail('INVALID_PHASE', '現在不是隊員指認階段');
        if (team !== this.turnTeam)
          fail('NOT_YOUR_TURN', `現在輪到${TEAM_NAMES[this.turnTeam]}`, 403);
        if (this.spymasters[team] === id) {
          fail('OPERATIVE_ONLY', '只有隊員可以宣告結束猜詞回合', 403);
        }
        if (this.guessesMade < 1) {
          fail('MUST_GUESS_FIRST', '依原版規則，每回合至少須指認一張詞彙卡才能結束回合', 400);
        }
        const oppTeam = 1 - team;
        this.advanceTurn(
          `${TEAM_NAMES[team]}見好就收，主動結束本回合，換${TEAM_NAMES[oppTeam]}出題。`,
        );
        return;
      }

      fail('UNKNOWN_ACTION', '未知操作', 400);
    });
  }

  publicBoard(canSeeKey) {
    return this.board.map((card) => ({
      index: card.index,
      word: card.word,
      revealed: card.revealed,
      revealedBy: card.revealedBy,
      role: card.revealed || canSeeKey ? card.role : null,
      marks:
        !card.revealed && Array.isArray(this.marks[card.index])
          ? this.marks[card.index].map((pid) => ({
              id: pid,
              name: this.player(pid)?.name || '',
            }))
          : [],
    }));
  }

  view(id) {
    this.pruneTeams();
    const base = this.baseView(id);
    const team = this.teamOf(id);
    const finished = this.phase === 'finished' && !this.interrupted;
    const isSpymaster = team >= 0 && this.spymasters[team] === id;
    const canSeeKey = finished || (this.phase !== 'waiting' && isSpymaster);
    return clone({
      ...base,
      teams: this.teams.map((t, i) => ({
        members: t.members.slice(),
        name: TEAM_NAMES[i],
        spymaster: this.spymasters[i],
      })),
      myTeam: team,
      isSpymaster,
      spymasters: this.spymasters.slice(),
      startingTeam: this.startingTeam,
      turnTeam: this.turnTeam,
      turn: this.turn,
      remaining: this.remainingCounts(),
      board: this.publicBoard(canSeeKey),
      currentClue: this.currentClue,
      guessesRemaining: this.guessesRemaining,
      guessesMade: this.guessesMade,
      clueHistory: this.clueHistory,
      maxPlayers: 10,
    });
  }
}

module.exports = {
  CodenamesRoom,
  TEAM_NAMES,
  TEAM_ROLES,
  BOARD_SIZE,
  validateClueWord,
  parseClueCount,
};
