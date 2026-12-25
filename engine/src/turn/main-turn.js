// Spec: prototype/deliverable4/interaction2/turn/main-turn
// Plays one main action of any kind: checks its move, waits for its sub turn
// if it has one, and applies its outcome to the match. It knows no action by
// name: each kind says how its move is checked, what it leads to and what it
// does to its player (D82). It does not decide who must act or who is next.
import { requiredActions, startMainAction } from "../action/action.js";
import {
  OutOfTime,
  RemainingPlayersOutcome,
  currentPlayer,
  isMatchOver,
  matchWithPlayedTurn,
  matchWithStatus,
  outcomeForRemainingPlayers,
} from "../match/match.js";
import { PlayerStatus } from "../shared/player-status.js";
import {
  isSubTurnOver,
  playChainedAction,
  playForEliminated,
  startSubTurn,
} from "./sub-turn.js";

/** @typedef {import("../action/action.js").Action} Action */
/** @typedef {import("../action/action.js").ActionKind} ActionKind */
/** @typedef {import("../action/action.js").PlayerMove} PlayerMove */
/** @typedef {import("../match/match.js").Match} Match */
/** @typedef {import("../shared/item-collection.js").Partition} Partition */
/** @typedef {import("../shared/randomness.js").RandomInteger} RandomInteger */
/** @typedef {import("../shared/player-status.js").Status} Status */
/**
 * @typedef {object} ChosenAction
 * @property {ActionKind} kind The main action a player picks on their turn.
 * @property {unknown} move
 */

/** A pick that is not one of the available main actions. It changes nothing. */
export class InvalidMainAction extends Error {
  /**
   * @example
   * new InvalidMainAction("this main action is not available", kind);
   *
   * @param {string} reason
   * @param {ActionKind} kind
   */
  constructor(reason, kind) {
    const received = JSON.stringify({ origin: kind?.origin });
    super(`${reason}: expected a main action of the match, got ${received}`);
    this.name = "InvalidMainAction";
    this.reason = reason;
  }
}

/**
 * What the current player can pick. Today every main action of the match; a
 * later condition can leave one out, and the main turn stays the same (D70).
 *
 * @example
 * availableMainActions(startMatch(3, [GuessAction])); // [GuessAction]
 *
 * @param {Match} match
 * @returns {ActionKind[]}
 */
export function availableMainActions(match) {
  return match.mainActions;
}

/**
 * Plays the main action that the current player picked. With a sub turn, the
 * main turn then waits; the engine acts at once for eliminated players.
 *
 * @example
 * playMainAction(match, partition, { kind: GuessAction, move: [5, 7] }, [2, 3, 1], randomInteger);
 *
 * @param {Match} match Not changed.
 * @param {Partition} partition
 * @param {ChosenAction} chosen
 * @param {number[]} positions Every player, in the order in which they act if
 *   the action requires it. The turn type gives it.
 * @param {RandomInteger} randomInteger
 * @returns {Match} A new match.
 * @throws {Error} When the match is over or waits for a sub turn.
 * @throws {InvalidMainAction} For a kind that is not available.
 * @throws {Error} The error of the action for a move it does not allow. Then
 *   there is no new match.
 */
export function playMainAction(
  match,
  partition,
  chosen,
  positions,
  randomInteger,
) {
  assertMainTurnCanBePlayed(match);
  const action = startChosenAction(match, chosen.kind);
  const move = action.kind.acceptMainMove(partition, chosen.move);
  const required = requiredActions(action, positions);
  if (required.length === 0) {
    return finishMainTurn(match, partition, action, move, [], []);
  }
  const subTurn = startSubTurn(action, move, required);
  return continueMainTurn({ ...match, subTurn }, partition, randomInteger);
}

/**
 * The time of the current player ran out: they lose that turn, and nothing
 * else happens to them (D72). They did nothing, so no action starts.
 *
 * @example
 * loseMainTurn(match).playedTurns.at(-1).outcome; // "OutOfTime"
 *
 * @param {Match} match Not changed.
 * @returns {Match} A new match.
 * @throws {Error} When the match is over or waits for a sub turn: then the
 *   time that runs is the one of its current actor.
 */
export function loseMainTurn(match) {
  assertMainTurnCanBePlayed(match);
  return matchWithPlayedTurn(match, null, null, OutOfTime);
}

/**
 * The move of the player who must act in the sub turn.
 *
 * @example
 * playSubTurnMove(match, partition, { type: "Skip" }, randomInteger);
 *
 * @param {Match} match Not changed. Its sub turn is open.
 * @param {Partition} partition
 * @param {unknown} move
 * @param {RandomInteger} randomInteger
 * @returns {Match} A new match.
 * @throws {Error} When no sub turn is open.
 * @throws {Error} The error of the chained action for a move it does not
 *   allow. Then there is no new match.
 */
export function playSubTurnMove(match, partition, move, randomInteger) {
  assertSubTurnOpen(match);
  const subTurn = playChainedAction(match.subTurn, partition, move);
  return continueMainTurn({ ...match, subTurn }, partition, randomInteger);
}

/**
 * When a sub turn starts, and after each move in it: the engine acts for the
 * eliminated players, and the main turn is finished when the sub turn is over.
 *
 * @example
 * continueMainTurn(match, partition, randomInteger).subTurn;
 *
 * @param {Match} match Not changed. Its sub turn is open.
 * @param {Partition} partition
 * @param {RandomInteger} randomInteger
 * @returns {Match} A new match.
 */
export function continueMainTurn(match, partition, randomInteger) {
  const subTurn = playForEliminated(
    match.subTurn,
    partition,
    eliminatedPositions(match),
    randomInteger,
  );
  if (!isSubTurnOver(subTurn)) {
    return { ...match, subTurn };
  }
  return closeSubTurn(match, partition, subTurn);
}

/**
 * The sub turn is over: the main turn is finished with its moves.
 *
 * @param {Match} match Not changed.
 * @param {Partition} partition
 * @param {import("./sub-turn.js").SubTurn} subTurn A finished one.
 * @returns {Match} A new match, with no open sub turn.
 */
function closeSubTurn(match, partition, subTurn) {
  const { mainAction, mainMove, required, moves } = subTurn;
  const closed = { ...match, subTurn: null };
  return finishMainTurn(
    closed,
    partition,
    mainAction,
    mainMove,
    required,
    moves,
  );
}

/**
 * @param {Match} match
 * @returns {number[]} The positions of the eliminated players.
 */
function eliminatedPositions(match) {
  return match.players
    .filter((player) => player.status === PlayerStatus.Eliminated)
    .map((player) => player.position);
}

/**
 * @param {Match} match
 * @param {ActionKind} kind
 * @returns {Action}
 * @throws {InvalidMainAction} For a kind that is not available.
 */
function startChosenAction(match, kind) {
  if (!availableMainActions(match).includes(kind)) {
    throw new InvalidMainAction("this main action is not available", kind);
  }
  const player = currentPlayer(match);
  const isEliminated = player.status === PlayerStatus.Eliminated;
  return startMainAction(kind, player.position, isEliminated);
}

/**
 * The kind gives the outcome and the status of its player after it.
 *
 * @param {Match} match Not changed. No sub turn is open.
 * @param {Partition} partition
 * @param {Action} action
 * @param {unknown} move
 * @param {Action[]} required Empty without a sub turn.
 * @param {PlayerMove[]} moves Empty without a sub turn.
 * @returns {Match} A new match.
 */
function finishMainTurn(match, partition, action, move, required, moves) {
  const { kind } = action;
  const outcome = kind.outcomeOf(partition, action, move, required, moves);
  const afterTurn = matchWithPlayedTurn(match, action, move, outcome);
  return applyStatus(afterTurn, kind.statusAfter(outcome));
}

/**
 * The status of the current player after their main action. After an
 * elimination, the only Active player left wins at once (D85).
 *
 * @param {Match} match Not changed.
 * @param {Status} status
 * @returns {Match} A new match.
 */
function applyStatus(match, status) {
  const afterStatus = matchWithStatus(match, match.currentPosition, status);
  if (status !== PlayerStatus.Eliminated) {
    return afterStatus;
  }
  // Never empty, and no Winner exists here.
  const active = afterStatus.players.filter(
    (player) => player.status === PlayerStatus.Active,
  );
  if (
    outcomeForRemainingPlayers(active.length) !== RemainingPlayersOutcome.Won
  ) {
    return afterStatus;
  }
  return matchWithStatus(afterStatus, active[0].position, PlayerStatus.Winner);
}

/** @param {Match} match */
function assertMainTurnCanBePlayed(match) {
  if (isMatchOver(match)) {
    const received = JSON.stringify(match.players);
    throw new Error(
      `the match is already over: expected a match with no Winner, got ${received}`,
    );
  }
  if (match.subTurn !== null) {
    const received = JSON.stringify(match.subTurn.mainMove);
    throw new Error(
      `the main turn waits for its sub turn: expected no open sub turn, got one for ${received}`,
    );
  }
}

/** @param {Match} match */
function assertSubTurnOpen(match) {
  if (match.subTurn === null) {
    throw new Error(
      "there is no open sub turn: expected a match whose sub turn is open, got none",
    );
  }
}
