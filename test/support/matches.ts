// Matches of guesses and Final Answers for the in-match cases of guess,
// final-answer and match.
import assert from "node:assert/strict";

import { copyOf } from "../../src/shared/copy.ts";
import { FinalAnswerAction } from "../../src/action/final-answer.ts";
import { GuessAction } from "../../src/action/guess.ts";
import { matchWithStatus, startMatch } from "../../src/match/match.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import { playMainAction, playSubTurnMove } from "../../src/turn/main-turn.ts";
import {
  SequentialMainTurn,
  positionsAfter,
} from "../../src/turn/sequential-main-turn.ts";
import { positionsToAct, submitMove } from "../../src/turn/turn.ts";
import { entryAt } from "../../src/shared/entry-at.ts";
import type { Item, Partition } from "../../src/item/item-collection.ts";
import type { MatchState } from "../../src/match/match.ts";
import type { RandomState } from "../../src/randomness/randomness.ts";
import type { ChosenAction } from "../../src/turn/main-turn.ts";
import { AlwaysLowest } from "./random-states.ts";

export const mainActions = [GuessAction, FinalAnswerAction];
export const guessOf = (move: readonly Item[]): ChosenAction => ({
  kind: GuessAction,
  move,
});
export const answerOf = (move: readonly Item[]): ChosenAction => ({
  kind: FinalAnswerAction,
  move,
});

/** A match of guesses and Final Answers where these positions are eliminated. */
export function matchWith(
  playerCount: number,
  ...eliminated: readonly number[]
): MatchState {
  return eliminated.reduce(
    (match, position) =>
      matchWithStatus(match, position, PlayerStatus.Eliminated),
    startMatch(playerCount, mainActions, AlwaysLowest),
  );
}

/** The same match, with this random state for its next random choice. */
export const withRandomState = (
  match: MatchState,
  randomState: RandomState,
): MatchState => ({
  ...match,
  randomState,
});

/**
 * Through main-turn: the current player does this main action, and the others respond in the order after them.
 */
export function playMain(
  match: MatchState,
  partition: Partition,
  chosen: ChosenAction,
): MatchState {
  const positions = positionsAfter(match.currentPosition, match.players.length);
  return playMainAction(match, partition, chosen, positions);
}

/** Through main-turn: each response is played on the match the one before returned. */
export function respond(
  match: MatchState,
  partition: Partition,
  ...responses: readonly unknown[]
): MatchState {
  return responses.reduce<MatchState>(
    (current, response) => playSubTurnMove(current, partition, response),
    match,
  );
}

/** Through turn, with SequentialMainTurn: the move of whoever must act now. */
export function submit(
  match: MatchState,
  partition: Partition,
  move: unknown,
): MatchState {
  const position = entryAt(positionsToAct(SequentialMainTurn, match), 0);
  return submitMove(SequentialMainTurn, match, partition, position, move);
}

/** Through turn: each move is played on the match the one before returned. */
export function submitAll(
  match: MatchState,
  partition: Partition,
  ...moves: readonly unknown[]
): MatchState {
  return moves.reduce<MatchState>(
    (current, move) => submit(current, partition, move),
    match,
  );
}

/** Calls `change` on `match`, checks that `match` did not change, and returns the result. */
export function unchangedBy(
  match: MatchState,
  change: (given: MatchState) => MatchState,
): MatchState {
  const before = copyOf(match);
  const after = change(match);
  assert.deepEqual(match, before);
  return after;
}
