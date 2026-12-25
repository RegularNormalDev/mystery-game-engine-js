// Matches of guesses and Final Answers for the in-match cases of guess,
// final-answer and match.
import { FinalAnswerAction } from "../../src/action/final-answer/final-answer.js";
import { GuessAction } from "../../src/action/guess/guess.js";
import { matchWithStatus, startMatch } from "../../src/match/match.js";
import { PlayerStatus } from "../../src/shared/player-status.js";
import { playMainAction, playSubTurnMove } from "../../src/turn/main-turn.js";
import {
  SequentialMainTurn,
  positionsAfter,
} from "../../src/turn/sequential-main-turn.js";
import { positionsToAct, submitMove } from "../../src/turn/turn.js";
import { lowest } from "./random-integers.js";

export const mainActions = [GuessAction, FinalAnswerAction];
export const guessOf = (move) => ({ kind: GuessAction, move });
export const answerOf = (move) => ({ kind: FinalAnswerAction, move });

/** A match of guesses and Final Answers where these positions are eliminated. */
export function matchWith(playerCount, ...eliminated) {
  return eliminated.reduce(
    (match, position) =>
      matchWithStatus(match, position, PlayerStatus.Eliminated),
    startMatch(playerCount, mainActions),
  );
}

/** Through main-turn: the current player does this main action, and the others respond in the order after them. */
export function playMain(match, partition, chosen, randomInteger = lowest) {
  const positions = positionsAfter(match.currentPosition, match.players.length);
  return playMainAction(match, partition, chosen, positions, randomInteger);
}

/** Through main-turn: each response is played on the match the one before returned. */
export function respond(match, partition, ...responses) {
  return responses.reduce(
    (current, response) =>
      playSubTurnMove(current, partition, response, lowest),
    match,
  );
}

/** Through turn, with SequentialMainTurn: the move of whoever must act now. */
export function submit(match, partition, move, randomInteger = lowest) {
  const [position] = positionsToAct(SequentialMainTurn, match);
  return submitMove(
    SequentialMainTurn,
    match,
    partition,
    position,
    move,
    randomInteger,
  );
}

/** Through turn: each move is played on the match the one before returned. */
export function submitAll(match, partition, ...moves) {
  return moves.reduce(
    (current, move) => submit(current, partition, move),
    match,
  );
}
