// Made-up turn types, so the cases of turn do not depend on a real one
// (prototype/deliverable4/interaction3/turn/turn).
import { GuessAction } from "../../src/action/guess/guess.js";
import { loseMainTurn, playMainAction } from "../../src/turn/main-turn.js";
import { InvalidMove } from "./made-up-actions.js";

/**
 * Everyone must act in each main turn, in any order. Its match has two more
 * fields: `waiting`, who must act, and `moves`, the moves kept so far.
 */
export const Together = Object.freeze({
  positionsToAct: (match) => match.waiting,
  playMove: (match, partition, position, move) => {
    if (move === "bad") {
      throw new InvalidMove(move);
    }
    return {
      ...match,
      waiting: match.waiting.filter((waiting) => waiting !== position),
      moves: [...match.moves, { position, move }],
    };
  },
  playOutOfTime: (match) => ({ ...match, waiting: [] }),
  nextTurn: (match) => {
    if (match.waiting.length > 0) {
      return match;
    }
    const everyone = match.players.map((player) => player.position);
    return { ...match, waiting: everyone };
  },
});

/**
 * Player 2's guess waits in the match, as `waitingGuess`. What comes next, and
 * a time that ran out, play it. With 3 players, 3 and then 1 respond to it.
 */
export const Waiting = Object.freeze({
  positionsToAct: (match) => [match.currentPosition],
  playMove: (match, partition, position, chosen, randomInteger) =>
    playMainAction(match, partition, chosen, [2, 3, 1], randomInteger),
  playOutOfTime: (match) => loseMainTurn(match),
  nextTurn: (match, partition, randomInteger) => {
    if (match.waitingGuess === null) {
      return match;
    }
    const chosen = { kind: GuessAction, move: match.waitingGuess };
    const atGuesser = { ...match, currentPosition: 2, waitingGuess: null };
    return playMainAction(
      atGuesser,
      partition,
      chosen,
      [3, 1, 2],
      randomInteger,
    );
  },
});
