import { readRoomSnapshot, type RoomSnapshot } from './room';
import { array, number, record, text } from '../services/validation';
const boolean = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback);
const integer = (v: unknown, fallback = 0): number => Math.trunc(number(v, fallback));

export type CodenamesRole = 'red' | 'blue' | 'bystander' | 'assassin';
export type CodenamesPhase = 'waiting' | 'clue' | 'guess' | 'finished';
export type CodenamesClueCount = number | 'unlimited';

export interface CodenamesTeam {
  members: string[];
  name: string;
  spymaster: string | null;
}

export interface CodenamesMark {
  id: string;
  name: string;
}

export interface CodenamesCard {
  index: number;
  word: string;
  revealed: boolean;
  revealedBy: number | null;
  role: CodenamesRole | null;
  marks: CodenamesMark[];
}

export interface CodenamesGuessRecord {
  index: number;
  word: string;
  role: CodenamesRole;
  byId: string;
  byName: string;
}

export interface CodenamesClue {
  turn: number;
  team: number;
  spymasterId: string;
  spymasterName: string;
  word: string;
  count: CodenamesClueCount;
  guesses: CodenamesGuessRecord[];
}

export interface CodenamesWinner {
  teams: number[];
  names: string[];
  reason: string;
  reasonCode: string;
}

export interface CodenamesSnapshot extends RoomSnapshot {
  type: 'codenames';
  phase: CodenamesPhase;
  round: number;
  roundId: string;
  teams: CodenamesTeam[];
  myTeam: number;
  isSpymaster: boolean;
  spymasters: (string | null)[];
  startingTeam: number;
  turnTeam: number;
  turn: number;
  remaining: [number, number];
  board: CodenamesCard[];
  currentClue: CodenamesClue | null;
  guessesRemaining: number | null;
  guessesMade: number;
  clueHistory: CodenamesClue[];
  interrupted: boolean;
  winner: CodenamesWinner | null;
}

const VALID_ROLES = new Set<string>(['red', 'blue', 'bystander', 'assassin']);

function readRole(value: unknown): CodenamesRole | null {
  return typeof value === 'string' && VALID_ROLES.has(value) ? (value as CodenamesRole) : null;
}

function readClueCount(value: unknown): CodenamesClueCount {
  if (value === 'unlimited') return 'unlimited';
  return Math.max(0, Math.min(9, integer(value, 1)));
}

function readClue(value: unknown): CodenamesClue | null {
  if (!value || typeof value !== 'object') return null;
  const r = record(value);
  const word = text(r.word);
  if (!word) return null;
  return {
    turn: integer(r.turn, 0),
    team: integer(r.team, 0),
    spymasterId: text(r.spymasterId),
    spymasterName: text(r.spymasterName),
    word,
    count: readClueCount(r.count),
    guesses: array(r.guesses).map((g) => {
      const gr = record(g);
      return {
        index: integer(gr.index, 0),
        word: text(gr.word),
        role: readRole(gr.role) || 'bystander',
        byId: text(gr.byId),
        byName: text(gr.byName),
      };
    }),
  };
}

export function readCodenamesSnapshot(value: unknown): CodenamesSnapshot {
  const base = readRoomSnapshot(value);
  const r = record(value);
  const teams = array(r.teams).map((entry, idx) => {
    const tr = record(entry);
    return {
      members: array(tr.members)
        .map((m) => text(m))
        .filter(Boolean),
      name: text(tr.name) || (idx === 0 ? '紅隊' : '藍隊'),
      spymaster: tr.spymaster ? text(tr.spymaster) : null,
    };
  });
  const spymasters = array(r.spymasters).map((id) => (id ? text(id) : null));
  const remArr = array(r.remaining);
  const remaining: [number, number] = [integer(remArr[0], 0), integer(remArr[1], 0)];
  const board = array(r.board).map((entry, idx) => {
    const cr = record(entry);
    return {
      index: integer(cr.index, idx),
      word: text(cr.word),
      revealed: boolean(cr.revealed, false),
      revealedBy: cr.revealedBy === 0 || cr.revealedBy === 1 ? cr.revealedBy : null,
      role: readRole(cr.role),
      marks: array(cr.marks).map((m) => {
        const mr = record(m);
        return { id: text(mr.id), name: text(mr.name) };
      }),
    };
  });
  const rawWinner = r.winner && typeof r.winner === 'object' ? record(r.winner) : null;
  const winner: CodenamesWinner | null = rawWinner
    ? {
        teams: array(rawWinner.teams).map((t) => integer(t, 0)),
        names: array(rawWinner.names).map((n) => text(n)),
        reason: text(rawWinner.reason),
        reasonCode: text(rawWinner.reasonCode),
      }
    : null;
  const phaseRaw = text(r.phase, 'waiting');
  const phase: CodenamesPhase =
    phaseRaw === 'clue' || phaseRaw === 'guess' || phaseRaw === 'finished' ? phaseRaw : 'waiting';
  return {
    ...base,
    type: 'codenames',
    phase,
    round: integer(r.round, 0),
    roundId: text(r.roundId),
    teams,
    myTeam: integer(r.myTeam, -1),
    isSpymaster: boolean(r.isSpymaster, false),
    spymasters,
    startingTeam: integer(r.startingTeam, 0),
    turnTeam: integer(r.turnTeam, 0),
    turn: integer(r.turn, 0),
    remaining,
    board,
    currentClue: readClue(r.currentClue),
    guessesRemaining:
      r.guessesRemaining === null || r.guessesRemaining === undefined
        ? null
        : integer(r.guessesRemaining, 0),
    guessesMade: integer(r.guessesMade, 0),
    clueHistory: array(r.clueHistory)
      .map(readClue)
      .filter((c): c is CodenamesClue => c !== null),
    interrupted: boolean(r.interrupted, false),
    winner,
  };
}
