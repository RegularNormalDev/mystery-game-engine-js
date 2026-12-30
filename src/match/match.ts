// Spec: prototype/deliverable5/interaction4/match
// The players and the finished turns of a match, when it is over, and what each
// player may know of it. It knows no action by name: each kind says what the
// others may see (D82), and main-turn decides what a move does.
import { ActionOrigin } from "../action/action.ts";
import { Hidden } from "../shared/hidden.ts";
import {
  SubsetKind,
  finalAnswerSetOf,
  findSubset,
} from "../item/item-collection.ts";
import { PlayerStatus } from "../shared/player-status.ts";
import { randomOrderOf } from "../randomness/randomness.ts";
import { allowedChainedMoves, currentActor } from "../turn/sub-turn.ts";
import { copyOf } from "../shared/copy.ts";
import { entryAt } from "../shared/entry-at.ts";
import type { MainAction, MainActionKind } from "../action/action.ts";
import type { Item, Partition } from "../item/item-collection.ts";
import type { RandomChoice, RandomState } from "../randomness/randomness.ts";
import type { Status } from "../shared/player-status.ts";
import type { SubTurn } from "../turn/sub-turn.ts";

export type Player = { readonly position: number; readonly status: Status };

export type PlayedTurn = {
  /** Whose main turn it was. */
  readonly position: number;
  /** Null when the turn was lost. */
  readonly action: MainAction | null;
  /** Null when the turn was lost. */
  readonly move: unknown;
  /** What the kind of the action gives, or a LostTurnOutcome. */
  readonly outcome: unknown;
};

/**
 * A match at one moment: its players, whose turn it is, the open sub turn,
 * the finished turns and the random state. It never changes: a move gives the
 * next one, and that is what "returns a new match" means in every module. The
 * record is MatchState, not Match, because a match is all of it, from the
 * start to the winner (D120); the functions and the value keep the name match.
 */
export type MatchState = {
  /** The main kinds of this match. */
  readonly mainActions: readonly MainActionKind[];
  /** In position order, from 1 to N. */
  readonly players: readonly Player[];
  /** Whose main turn is played now. */
  readonly currentPosition: number;
  /** The open sub turn. */
  readonly subTurn: SubTurn | null;
  /** Every finished main turn, in order. */
  readonly playedTurns: readonly PlayedTurn[];
  /**
   * Where the next random choice comes from. A rule that makes one returns a
   * new match with the next random state (D112). No view has it, not even when
   * the match is over: with it, a player could work out every set, and what a
   * bot will do next.
   */
  readonly randomState: RandomState;
};

export type PlayerView = {
  readonly position: number;
  readonly playerSet: readonly Item[];
  readonly globalItemSet: readonly Item[];
  readonly finalAnswerSetSize: number;
  readonly players: readonly Player[];
  readonly currentPosition: number;
  /** The available ones. */
  readonly mainActions: readonly MainActionKind[];
  /** The open sub turn, as everyone sees it. */
  readonly subTurn: SubTurnView | null;
  /**
   * What this player can submit in the open sub turn, or null when they do not
   * have to act in it (D105).
   */
  readonly allowedMoves: readonly unknown[] | null;
  readonly playedTurns: readonly PlayedTurn[];
  /** Hidden until there is a winner. */
  readonly finalAnswerSet: readonly Item[] | typeof Hidden;
};

/**
 * What everyone may know of an open sub turn (D94). What the players
 * submitted is not here: the outcome says it, once the main turn is finished.
 */
export type SubTurnView = {
  readonly mainAction: MainAction;
  readonly mainMove: unknown;
  /** Who has acted, in order. */
  readonly actedPositions: readonly number[];
  /** Who must act now. */
  readonly currentActor: number;
};

/** The outcome of a main turn that was lost because the time ran out. */
export const OutOfTime = "OutOfTime" as const;
/**
 * The outcome of a main turn that was lost because its player was away. It is
 * not OutOfTime: a game with no time limit has away players too (D143).
 */
export const Away = "Away" as const;
/** Why a main turn was lost. */
export type LostTurnOutcome = typeof OutOfTime | typeof Away;

/** Whether the players left after an elimination decide the match. */
export const RemainingPlayersOutcome = Object.freeze({
  Won: "Won",
  Undecided: "Undecided",
} as const);

/**
 * A random position for each player, in the order in which they joined, so
 * nobody is more likely to play first (D69).
 *
 * @example
 * drawPositions(3, AlwaysHighest).chosen; // [3, 1, 2]
 *
 * @param playerCount At least 2.
 * @throws {Error} With fewer than 2 players.
 */
export function drawPositions(
  playerCount: number,
  randomState: RandomState,
): RandomChoice<readonly number[]> {
  assertPlayerCount(playerCount);
  const positions = Array.from({ length: playerCount }, (_, i) => i + 1);
  return randomOrderOf(positions, randomState);
}

/**
 * Starts a match: every player active and position 1 to play. It has these
 * main actions, and no others (D83), and the random state of its next random
 * choice.
 *
 * @example
 * startMatch(3, [GuessAction, FinalAnswerAction], AlwaysLowest).currentPosition; // 1
 *
 * @param playerCount At least 2.
 * @param mainActions At least one, each of origin Main.
 * @throws {Error} With fewer than 2 players, or without main actions.
 */
export function startMatch(
  playerCount: number,
  mainActions: readonly MainActionKind[],
  randomState: RandomState,
): MatchState {
  assertPlayerCount(playerCount);
  assertMainActions(mainActions);
  const players = Array.from({ length: playerCount }, (_, index) => ({
    position: index + 1,
    status: PlayerStatus.Active,
  }));
  return {
    mainActions: [...mainActions],
    players,
    currentPosition: 1,
    subTurn: null,
    playedTurns: [],
    randomState,
  };
}

/**
 * A match is over exactly when its one winner exists.
 *
 * @example
 * isMatchOver(startMatch(3, mainActions, AlwaysLowest)); // false
 */
export function isMatchOver(match: MatchState): boolean {
  return match.players.some((player) => player.status === PlayerStatus.Winner);
}

/**
 * The automatic win, right after an elimination: the last player remaining
 * needs no action (D85). It is a rule of the match, because any main action
 * could eliminate a player.
 *
 * @example
 * outcomeForRemainingPlayers(1); // "Won"
 *
 * @param remainingPlayerCount At least 1.
 * @throws {Error} With no player remaining, which a match never reaches.
 */
export function outcomeForRemainingPlayers(
  remainingPlayerCount: number,
): (typeof RemainingPlayersOutcome)[keyof typeof RemainingPlayersOutcome] {
  if (remainingPlayerCount < 1) {
    throw new Error(
      `the remaining count must be at least 1: expected 1 or more players, got ${remainingPlayerCount}`,
    );
  }
  if (remainingPlayerCount === 1) {
    return RemainingPlayersOutcome.Won;
  }
  return RemainingPlayersOutcome.Undecided;
}

/**
 * @example
 * playerAt(startMatch(3, mainActions, AlwaysLowest), 2).status; // "Active"
 */
export function playerAt(match: MatchState, position: number): Player {
  return entryAt(match.players, position - 1);
}

/**
 * The player whose main turn it is. While a sub turn is open, it is the one
 * who did the main action.
 *
 * @example
 * currentPlayer(startMatch(3, mainActions, AlwaysLowest)).position; // 1
 */
export function currentPlayer(match: MatchState): Player {
  return playerAt(match, match.currentPosition);
}

/**
 * The same match, where the player at this position has this status.
 *
 * @example
 * matchWithStatus(match, 2, "Eliminated").players[1].status; // "Eliminated"
 *
 * @param match Not changed.
 * @returns A new match.
 */
export function matchWithStatus(
  match: MatchState,
  position: number,
  status: Status,
): MatchState {
  const players = match.players.map((player) =>
    player.position === position ? { ...player, status } : player,
  );
  return { ...match, players };
}

/**
 * The same match, with one more finished turn, of the current player.
 *
 * @example
 * matchWithPlayedTurn(match, null, null, OutOfTime).playedTurns.length; // 1
 *
 * @param match Not changed.
 * @param action Null when the turn was lost.
 * @param move Copied. Null when the turn was lost.
 * @returns A new match.
 */
export function matchWithPlayedTurn(
  match: MatchState,
  action: MainAction | null,
  move: unknown,
  outcome: unknown,
): MatchState {
  const turn = {
    position: match.currentPosition,
    action,
    move: structuredClone(move),
    outcome,
  };
  return { ...match, playedTurns: [...match.playedTurns, turn] };
}

/**
 * What one player may know of the match. It holds only copies, so nobody can
 * change the match through it.
 *
 * @example
 * matchSeenBy(startMatch(3, mainActions, AlwaysLowest), partition, 1).finalAnswerSet; // "Hidden"
 *
 * @throws {Error} When the viewer has no Player Set.
 */
export function matchSeenBy(
  match: MatchState,
  partition: Partition,
  viewerPosition: number,
): PlayerView {
  return {
    position: viewerPosition,
    playerSet: playerSetOf(partition, viewerPosition),
    globalItemSet: [...partition.globalItemSet],
    ...finalAnswerSetSeenByAll(match, partition),
    players: structuredClone(match.players),
    currentPosition: match.currentPosition,
    // The kinds are shared: they are frozen values, and hold functions.
    mainActions: [...availableMainActions(match)],
    subTurn: visibleSubTurn(match.subTurn),
    allowedMoves: allowedMovesSeenBy(match, partition, viewerPosition),
    playedTurns: match.playedTurns.map((turn) =>
      playedTurnSeenBy(turn, viewerPosition),
    ),
  };
}

/**
 * What the main turn can pick: today every main action of the match. A later
 * condition can leave one out, and the main turn stays the same (D70).
 *
 * @example
 * availableMainActions(startMatch(3, [GuessAction], AlwaysLowest)); // [GuessAction]
 */
export function availableMainActions(
  match: MatchState,
): readonly MainActionKind[] {
  return match.mainActions;
}

/**
 * @returns The set is Hidden until there is a winner; its size is always known.
 */
function finalAnswerSetSeenByAll(
  match: MatchState,
  partition: Partition,
): {
  readonly finalAnswerSetSize: number;
  readonly finalAnswerSet: readonly Item[] | typeof Hidden;
} {
  const { items } = finalAnswerSetOf(partition);
  return {
    finalAnswerSetSize: items.length,
    finalAnswerSet: isMatchOver(match) ? [...items] : Hidden,
  };
}

/** The same for every player. */
function visibleSubTurn(subTurn: SubTurn | null): SubTurnView | null {
  if (subTurn === null) {
    return null;
  }
  return {
    mainAction: copyOf(subTurn.mainAction),
    mainMove: structuredClone(subTurn.mainMove),
    actedPositions: subTurn.moves.map((done) => done.position),
    currentActor: currentActor(subTurn),
  };
}

/**
 * A copy of one finished turn, as this player may see it. The kind of its
 * action hides what they may not know; everyone sees a lost turn.
 *
 * @example
 * playedTurnSeenBy(match.playedTurns[0], 2).outcome;
 */
export function playedTurnSeenBy(
  turn: PlayedTurn,
  viewerPosition: number,
): PlayedTurn {
  const { action } = turn;
  const outcome = structuredClone(turn.outcome);
  return {
    position: turn.position,
    // The kind is shared: it is a frozen value, and holds functions.
    action: action === null ? null : { ...action },
    move: structuredClone(turn.move),
    outcome:
      action === null
        ? outcome
        : action.kind.outcomeSeenBy(outcome, viewerPosition),
  };
}

function assertPlayerCount(playerCount: number): void {
  if (playerCount < 2) {
    throw new Error(
      `at least 2 players are needed: expected a count of 2 or more, got ${playerCount}`,
    );
  }
}

function assertMainActions(mainActions: readonly MainActionKind[]): void {
  if (mainActions.length === 0) {
    throw new Error(
      "a match needs at least one main action: expected a list of main action kinds, got none",
    );
  }
  const origins = mainActions.map((kind) => kind.origin);
  if (origins.some((origin) => origin !== ActionOrigin.Main)) {
    throw new Error(
      `every main action must have origin Main: expected Main for each, got ${JSON.stringify(origins)}`,
    );
  }
}

/** @throws {Error} When the viewer has no Player Set. */
function playerSetOf(
  partition: Partition,
  viewerPosition: number,
): readonly Item[] {
  const playerSet = findSubset(partition, SubsetKind.PlayerSet, viewerPosition);
  if (playerSet === null) {
    throw new Error(
      `the viewer has no Player Set: expected a player of this match, got position ${viewerPosition}`,
    );
  }
  return [...playerSet.items];
}

/**
 * Only the player who must act in the open sub turn sees what they can
 * submit: the list can tell what they hold.
 */
function allowedMovesSeenBy(
  match: MatchState,
  partition: Partition,
  viewerPosition: number,
): readonly unknown[] | null {
  if (
    match.subTurn === null ||
    currentActor(match.subTurn) !== viewerPosition
  ) {
    return null;
  }
  return copyOf(allowedChainedMoves(match.subTurn, partition));
}
