// Made-up turn types, so the cases of turn do not depend on a real one
// (prototype/deliverable5/interaction4/turn/turn).
import { GuessAction } from "../../src/action/guess.ts";
import { loseMainTurn, playMainAction } from "../../src/turn/main-turn.ts";
import { InvalidMove } from "./made-up-actions.ts";
import type { Item, Partition } from "../../src/item/item-collection.ts";
import type { PlayerMove } from "../../src/action/action.ts";
import type { LostTurnOutcome, MatchState } from "../../src/match/match.ts";
import type { TurnType } from "../../src/turn/turn.ts";
import type { ChosenAction } from "../../src/turn/main-turn.ts";

export type TogetherMatch = MatchState & {
  readonly waiting: readonly number[];
  readonly moves: readonly PlayerMove[];
  readonly lost: LostTurnOutcome | null;
};
export type WaitingMatch = MatchState & {
  readonly waitingGuess: readonly Item[] | null;
};

/**
 * Everyone must act in each main turn, in any order. Its match has three more
 * fields: `waiting`, who must act, `moves`, the moves kept so far, and `lost`,
 * why the last lost turn was lost.
 */
export const Together: TurnType = Object.freeze({
  name: "Together",
  positionsToAct: (match: TogetherMatch) => match.waiting,
  playMove: (
    match: TogetherMatch,
    _partition: Partition,
    position: number,
    move: unknown,
  ) => {
    if (move === "bad") {
      throw new InvalidMove(move);
    }
    return {
      ...match,
      waiting: match.waiting.filter((waiting) => waiting !== position),
      moves: [...match.moves, { position, move }],
    };
  },
  playLostTurn: (
    match: TogetherMatch,
    _partition: Partition,
    outcome: LostTurnOutcome,
  ) => ({ ...match, waiting: [], lost: outcome }),
  nextTurn: (match: TogetherMatch) => {
    if (match.waiting.length > 0) {
      return match;
    }
    const everyone = match.players.map((player) => player.position);
    return { ...match, waiting: everyone };
  },
});

/**
 * Player 2's guess waits in the match, as `waitingGuess`. What comes next, and
 * a lost turn, play it. With 3 players, 3 and then 1 respond to it.
 */
export const Waiting: TurnType = Object.freeze({
  name: "Waiting",
  positionsToAct: (match: WaitingMatch) => [match.currentPosition],
  playMove: (
    match: WaitingMatch,
    partition: Partition,
    _position: number,
    chosen: ChosenAction,
  ) => playMainAction(match, partition, chosen, [2, 3, 1]),
  playLostTurn: (
    match: WaitingMatch,
    _partition: Partition,
    outcome: LostTurnOutcome,
  ) => loseMainTurn(match, outcome),
  nextTurn: (match: WaitingMatch, partition: Partition) => {
    if (match.waitingGuess === null) {
      return match;
    }
    const chosen = { kind: GuessAction, move: match.waitingGuess };
    const atGuesser = { ...match, currentPosition: 2, waitingGuess: null };
    return playMainAction(atGuesser, partition, chosen, [3, 1, 2]);
  },
});
