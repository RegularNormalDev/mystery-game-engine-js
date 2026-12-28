// Spec: prototype/deliverable4/interaction5/match
// The players and the finished turns of a match, when it is over, and what each
// player may know of it. It knows no action by name: each kind says what the
// others may see (D82), and main-turn decides what a move does.
import { ActionOrigin } from "../action/action.js";
import { Hidden } from "../shared/hidden.js";
import { SubsetKind, findSubset } from "../item/item-collection.js";
import { PlayerStatus } from "../shared/player-status.js";
import { randomOrderOf } from "../randomness/randomness.js";
import { allowedChainedMoves, currentActor } from "../turn/sub-turn.js";
import { copyOf } from "../shared/copy.js";

/** @typedef {import("../action/action.js").Action} Action */
/** @typedef {import("../action/action.js").ActionKind} ActionKind */
/** @typedef {import("../item/item-collection.js").Item} Item */
/** @typedef {import("../item/item-collection.js").Partition} Partition */
/** @typedef {import("../randomness/randomness.js").RandomState} RandomState */
/** @typedef {import("../shared/player-status.js").Status} Status */
/** @typedef {import("../turn/sub-turn.js").SubTurn} SubTurn */
/** @typedef {{ position: number, status: Status }} Player */
/**
 * Only the player who must act in the open sub turn sees what they can
 * submit: the list can tell what they hold.
 *
 * @param {MatchState} match
 * @param {Partition} partition
 * @param {number} viewerPosition
 * @returns {unknown[] | null}
 */
function allowedMovesSeenBy(match, partition, viewerPosition) {
  if (
    match.subTurn === null ||
    currentActor(match.subTurn) !== viewerPosition
  ) {
    return null;
  }
  return copyOf(allowedChainedMoves(match.subTurn, partition));
}

/**
 * @typedef {object} PlayedTurn
 * @property {number} position Whose main turn it was.
 * @property {Action | null} action Null when the time ran out.
 * @property {unknown} move Null when the time ran out.
 * @property {unknown} outcome What the kind of the action gives, or OutOfTime.
 */
/**
 * A match at one moment: its players, whose turn it is, the open sub turn,
 * the finished turns and the random state. It never changes: a move gives the
 * next one, and that is what "returns a new match" means in every module. The
 * record is MatchState, not Match, because a match is all of it, from the
 * start to the winner (D120); the functions and the value keep the name match.
 *
 * @typedef {object} MatchState
 * @property {ActionKind[]} mainActions The main kinds of this match.
 * @property {Player[]} players In position order, from 1 to N.
 * @property {number} currentPosition Whose main turn is played now.
 * @property {SubTurn | null} subTurn The open sub turn.
 * @property {PlayedTurn[]} playedTurns Every finished main turn, in order.
 * @property {RandomState} randomState Where the next random choice comes
 *   from. A rule that makes one returns a new match with the next random
 *   state (D112). No view has it, not even when the match is over: with it, a
 *   player could work out every set, and what a bot will do next.
 */
/**
 * @typedef {object} PlayerView
 * @property {number} position
 * @property {Item[]} playerSet
 * @property {Item[]} globalItemSet
 * @property {number} finalAnswerSetSize
 * @property {Player[]} players
 * @property {number} currentPosition
 * @property {ActionKind[]} mainActions The available ones.
 * @property {SubTurnView | null} subTurn The open sub turn, as everyone sees it.
 * @property {unknown[] | null} allowedMoves What this player can submit in the
 *   open sub turn, or null when they do not have to act in it (D105).
 * @property {PlayedTurn[]} playedTurns
 * @property {Item[] | "Hidden"} finalAnswerSet Hidden until there is a winner.
 */
/**
 * What everyone may know of an open sub turn (D94). What the players
 * submitted is not here: the outcome says it, once the main turn is finished.
 *
 * @typedef {object} SubTurnView
 * @property {Action} mainAction
 * @property {unknown} mainMove
 * @property {number[]} actedPositions Who has acted, in order.
 * @property {number} currentActor Who must act now.
 */

/** The outcome of a main turn that was lost because the time ran out. */
export const OutOfTime = "OutOfTime";

/** Whether the players left after an elimination decide the match. */
export const RemainingPlayersOutcome = Object.freeze({
  Won: "Won",
  Undecided: "Undecided",
});

/**
 * A random position for each player, in the order in which they joined, so
 * nobody is more likely to play first (D69).
 *
 * @example
 * drawPositions(3, AlwaysHighest).chosen; // [3, 1, 2]
 *
 * @param {number} playerCount At least 2.
 * @param {RandomState} randomState
 * @returns {import("../randomness/randomness.js").RandomChoice<number[]>}
 * @throws {Error} With fewer than 2 players.
 */
export function drawPositions(playerCount, randomState) {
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
 * startMatch(3, [GuessAction, FinalAnswerAction], 5).currentPosition; // 1
 *
 * @param {number} playerCount At least 2.
 * @param {ActionKind[]} mainActions At least one, each of origin Main.
 * @param {RandomState} randomState
 * @returns {MatchState}
 * @throws {Error} With fewer than 2 players, or without main actions.
 */
export function startMatch(playerCount, mainActions, randomState) {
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
 * isMatchOver(startMatch(3, mainActions, 5)); // false
 *
 * @param {MatchState} match
 * @returns {boolean}
 */
export function isMatchOver(match) {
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
 * @param {number} remainingPlayerCount At least 1.
 * @returns {"Won" | "Undecided"}
 * @throws {Error} With no player remaining, which a match never reaches.
 */
export function outcomeForRemainingPlayers(remainingPlayerCount) {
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
 * playerAt(startMatch(3, mainActions, 5), 2).status; // "Active"
 *
 * @param {MatchState} match
 * @param {number} position
 * @returns {Player}
 */
export function playerAt(match, position) {
  return match.players[position - 1];
}

/**
 * The player whose main turn it is. While a sub turn is open, it is the one
 * who did the main action.
 *
 * @example
 * currentPlayer(startMatch(3, mainActions, 5)).position; // 1
 *
 * @param {MatchState} match
 * @returns {Player}
 */
export function currentPlayer(match) {
  return playerAt(match, match.currentPosition);
}

/**
 * The same match, where the player at this position has this status.
 *
 * @example
 * matchWithStatus(match, 2, "Eliminated").players[1].status; // "Eliminated"
 *
 * @param {MatchState} match Not changed.
 * @param {number} position
 * @param {Status} status
 * @returns {MatchState} A new match.
 */
export function matchWithStatus(match, position, status) {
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
 * @param {MatchState} match Not changed.
 * @param {Action | null} action Null when the time ran out.
 * @param {unknown} move Copied. Null when the time ran out.
 * @param {unknown} outcome
 * @returns {MatchState} A new match.
 */
export function matchWithPlayedTurn(match, action, move, outcome) {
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
 * matchSeenBy(startMatch(3, mainActions, 5), partition, 1).finalAnswerSet; // "Hidden"
 *
 * @param {MatchState} match
 * @param {Partition} partition
 * @param {number} viewerPosition
 * @returns {PlayerView}
 * @throws {Error} When the viewer has no Player Set.
 */
export function matchSeenBy(match, partition, viewerPosition) {
  const playerSet = findSubset(partition, SubsetKind.PlayerSet, viewerPosition);
  assertViewer(playerSet, viewerPosition);
  return {
    position: viewerPosition,
    playerSet: [...playerSet.items],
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
 * availableMainActions(startMatch(3, [GuessAction], 5)); // [GuessAction]
 *
 * @param {MatchState} match
 * @returns {ActionKind[]}
 */
export function availableMainActions(match) {
  return match.mainActions;
}

/**
 * @param {MatchState} match
 * @param {Partition} partition
 * @returns {{ finalAnswerSetSize: number, finalAnswerSet: Item[] | "Hidden" }}
 *   The set is Hidden until there is a winner; its size is always known.
 */
function finalAnswerSetSeenByAll(match, partition) {
  const { items } = findSubset(partition, SubsetKind.FinalAnswerSet);
  return {
    finalAnswerSetSize: items.length,
    finalAnswerSet: isMatchOver(match) ? [...items] : Hidden,
  };
}

/**
 * The same for every player.
 *
 * @param {SubTurn | null} subTurn
 * @returns {SubTurnView | null}
 */
function visibleSubTurn(subTurn) {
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
 *
 * @param {PlayedTurn} turn
 * @param {number} viewerPosition
 * @returns {PlayedTurn}
 */
export function playedTurnSeenBy(turn, viewerPosition) {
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

/** @param {number} playerCount */
function assertPlayerCount(playerCount) {
  if (playerCount < 2) {
    throw new Error(
      `at least 2 players are needed: expected a count of 2 or more, got ${playerCount}`,
    );
  }
}

/** @param {ActionKind[]} mainActions */
function assertMainActions(mainActions) {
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

/**
 * @param {object | null} playerSet
 * @param {number} viewerPosition
 */
function assertViewer(playerSet, viewerPosition) {
  if (playerSet === null) {
    throw new Error(
      `the viewer has no Player Set: expected a player of this match, got position ${viewerPosition}`,
    );
  }
}
