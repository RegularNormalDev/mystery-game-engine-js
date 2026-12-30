// Spec: prototype/deliverable5/interaction3/turn/main-turn
// Plays one main action of any kind: checks its move, waits for its sub turn
// if it has one, and applies its outcome to the match. It knows no action by
// name: each kind says how its move is checked, what it leads to and what it
// does to its player (D82). It does not decide who must act or who is next.
import {
  InvalidMove,
  requiredActions,
  startMainAction,
} from "../action/action.ts";
import {
  RemainingPlayersOutcome,
  availableMainActions,
  currentPlayer,
  isMatchOver,
  matchWithPlayedTurn,
  matchWithStatus,
  outcomeForRemainingPlayers,
} from "../match/match.ts";
import { PlayerStatus } from "../shared/player-status.ts";
import {
  isSubTurnOver,
  playChainedAction,
  playForEliminated,
  startSubTurn,
} from "./sub-turn.ts";
import { entryAt } from "../shared/entry-at.ts";
import type {
  ActionKind,
  ChainedAction,
  MainAction,
  MainActionKind,
  PlayerMove,
} from "../action/action.ts";
import type { Partition } from "../item/item-collection.ts";
import type { LostTurnOutcome, MatchState } from "../match/match.ts";
import type { Status } from "../shared/player-status.ts";
import type { SubTurn } from "./sub-turn.ts";

/** The main action a player picks on their turn, and its move. */
export type ChosenAction = {
  readonly kind: MainActionKind;
  readonly move: unknown;
};

/** A pick that is not one of the available main actions. It changes nothing. */
export class InvalidMainAction extends InvalidMove {
  /**
   * @example
   * new InvalidMainAction("this main action is not available", kind);
   */
  constructor(reason: string, kind: ActionKind | undefined) {
    const received = JSON.stringify({ origin: kind?.origin });
    super(
      reason,
      `${reason}: expected a main action of the match, got ${received}`,
    );
    this.name = "InvalidMainAction";
  }
}

/**
 * Plays the main action that the current player picked. With a sub turn, the
 * main turn then waits; the engine acts at once for eliminated players.
 *
 * @example
 * playMainAction(match, partition, { kind: GuessAction, move: [5, 7] }, [2, 3, 1]);
 *
 * @param match Not changed.
 * @param positions Every player, in the order in which they act if
 *   the action requires it. The turn type gives it.
 * @returns A new match.
 * @throws {Error} When the match is over or waits for a sub turn.
 * @throws {InvalidMainAction} For a kind that is not available.
 * @throws {Error} The error of the action for a move it does not allow. Then
 *   there is no new match.
 */
export function playMainAction(
  match: MatchState,
  partition: Partition,
  chosen: ChosenAction,
  positions: readonly number[],
): MatchState {
  assertMainTurnCanBePlayed(match);
  const action = startChosenAction(match, chosen.kind);
  const move = action.kind.acceptMainMove(partition, chosen.move);
  const required = requiredActions(action, positions);
  if (required.length === 0) {
    return finishMainTurn(match, partition, action, move, [], []);
  }
  const subTurn = startSubTurn(action, move, required);
  return continueMainTurn({ ...match, subTurn }, partition);
}

/**
 * The current player does not play: they lose that turn, and nothing else
 * happens to them (D72). They did nothing, so no action starts. The outcome
 * says why.
 *
 * @example
 * loseMainTurn(match, OutOfTime).playedTurns.at(-1).outcome; // "OutOfTime"
 *
 * @param match Not changed.
 * @returns A new match.
 * @throws {Error} When the match is over or waits for a sub turn: then the
 *   current actor must act.
 */
export function loseMainTurn(
  match: MatchState,
  outcome: LostTurnOutcome,
): MatchState {
  assertMainTurnCanBePlayed(match);
  return matchWithPlayedTurn(match, null, null, outcome);
}

/**
 * The move of the player who must act in the sub turn.
 *
 * @example
 * playSubTurnMove(match, partition, { type: "Skip" });
 *
 * @param match Not changed. Its sub turn is open.
 * @returns A new match.
 * @throws {Error} When no sub turn is open.
 * @throws {Error} The error of the chained action for a move it does not
 *   allow. Then there is no new match.
 */
export function playSubTurnMove(
  match: MatchState,
  partition: Partition,
  move: unknown,
): MatchState {
  const subTurn = playChainedAction(openSubTurn(match), partition, move);
  return continueMainTurn({ ...match, subTurn }, partition);
}

/**
 * When a sub turn starts, and after each move in it: the engine acts for the
 * eliminated players, and the main turn is finished when the sub turn is over.
 *
 * @example
 * continueMainTurn(match, partition).subTurn;
 *
 * Those moves of the engine use the random state of the match, and the new
 * match has the next one.
 *
 * @param match Not changed. Its sub turn is open.
 * @returns A new match.
 */
export function continueMainTurn(
  match: MatchState,
  partition: Partition,
): MatchState {
  const played = playForEliminated(
    openSubTurn(match),
    partition,
    eliminatedPositions(match),
    match.randomState,
  );
  const subTurn = played.chosen;
  const afterChoices = { ...match, randomState: played.randomState };
  if (!isSubTurnOver(subTurn)) {
    return { ...afterChoices, subTurn };
  }
  return closeSubTurn(afterChoices, partition, subTurn);
}

/**
 * The sub turn is over: the main turn is finished with its moves.
 *
 * @param match Not changed.
 * @param subTurn A finished one.
 * @returns A new match, with no open sub turn.
 */
function closeSubTurn(
  match: MatchState,
  partition: Partition,
  subTurn: SubTurn,
): MatchState {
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

/** @returns The positions of the eliminated players. */
function eliminatedPositions(match: MatchState): readonly number[] {
  return match.players
    .filter((player) => player.status === PlayerStatus.Eliminated)
    .map((player) => player.position);
}

/** @throws {InvalidMainAction} For a kind that is not available. */
function startChosenAction(
  match: MatchState,
  kind: MainActionKind,
): MainAction {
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
 * @param match Not changed. No sub turn is open.
 * @param required Empty without a sub turn.
 * @param moves Empty without a sub turn.
 * @returns A new match.
 */
function finishMainTurn(
  match: MatchState,
  partition: Partition,
  action: MainAction,
  move: unknown,
  required: readonly ChainedAction[],
  moves: readonly PlayerMove[],
): MatchState {
  const { kind } = action;
  const outcome = kind.outcomeOf(partition, action, move, required, moves);
  const afterTurn = matchWithPlayedTurn(match, action, move, outcome);
  return applyStatus(afterTurn, kind.statusAfter(outcome));
}

/**
 * The status of the current player after their main action. After an
 * elimination, the only Active player left wins at once (D85).
 *
 * @param match Not changed.
 * @returns A new match.
 */
function applyStatus(match: MatchState, status: Status): MatchState {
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
  return matchWithStatus(
    afterStatus,
    entryAt(active, 0).position,
    PlayerStatus.Winner,
  );
}

function assertMainTurnCanBePlayed(match: MatchState): void {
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

/** The sub turn that the main turn waits for. */
function openSubTurn(match: MatchState): SubTurn {
  if (match.subTurn === null) {
    throw new Error(
      "there is no open sub turn: expected a match whose sub turn is open, got none",
    );
  }
  return match.subTurn;
}
