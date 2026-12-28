// Spec: prototype/deliverable4/interaction5/turn/sub-turn
// The other players do a chained action, one at a time, until a move ends it
// or everyone has acted. It is the same for every chained action: the kind
// says which moves are allowed and which end it (D80). It receives its order
// (D81), and knows no action by name.
import {
  MoveSubmitter,
  automaticMove,
  moveSubmitter,
} from "../action/action.js";

/** @typedef {import("../action/action.js").Action} Action */
/** @typedef {import("../action/action.js").PlayerMove} PlayerMove */
/** @typedef {import("../item/item-collection.ts").Partition} Partition */
/** @typedef {import("../randomness/randomness.ts").RandomState} RandomState */
/**
 * @template T
 * @typedef {import("../randomness/randomness.ts").RandomChoice<T>} RandomChoice
 */
/**
 * @typedef {object} SubTurn
 * @property {Action} mainAction The action that requires the others.
 * @property {unknown} mainMove Its move, such as the items of a guess.
 * @property {Action[]} required A chained action for each player who may have
 *   to act, in order.
 * @property {PlayerMove[]} moves One for each player who has acted, in order.
 */

/**
 * Starts the sub turn of a main action.
 *
 * @example
 * startSubTurn(guessAction, [5, 7], requiredActions(guessAction, [2, 3, 1]));
 *
 * @param {Action} mainAction
 * @param {unknown} mainMove Copied.
 * @param {Action[]} required From requiredActions; at least one.
 * @returns {SubTurn}
 * @throws {Error} When nobody has to act.
 */
export function startSubTurn(mainAction, mainMove, required) {
  if (required.length === 0) {
    throw new Error(
      "a sub turn needs somebody to act: expected at least one required action, got none",
    );
  }
  const copied = structuredClone(mainMove);
  return { mainAction, mainMove: copied, required, moves: [] };
}

/**
 * Over at a move that ends it, or after the last player.
 *
 * @example
 * isSubTurnOver(startSubTurn(guessAction, [5, 7], required)); // false
 *
 * @param {SubTurn} subTurn
 * @returns {boolean}
 */
export function isSubTurnOver(subTurn) {
  const last = subTurn.moves.at(-1);
  if (last === undefined) {
    return false;
  }
  const chainedKind = subTurn.mainAction.kind.requires;
  return (
    chainedKind.endsSubTurn(last.move) ||
    subTurn.moves.length === subTurn.required.length
  );
}

/**
 * The chained action that has to be done now.
 *
 * @example
 * currentAction(subTurn).actorPosition; // 2
 *
 * @param {SubTurn} subTurn Not over.
 * @returns {Action}
 * @throws {Error} When the sub turn is over.
 */
export function currentAction(subTurn) {
  assertNotOver(subTurn);
  return subTurn.required[subTurn.moves.length];
}

/**
 * The position of the player who must act now.
 *
 * @example
 * currentActor(subTurn); // 2 when position 1 has just guessed
 *
 * @param {SubTurn} subTurn Not over.
 * @returns {number}
 * @throws {Error} When the sub turn is over.
 */
export function currentActor(subTurn) {
  return currentAction(subTurn).actorPosition;
}

/**
 * The move of the current actor. It gives a new sub turn, and the one passed
 * in stays as it was.
 *
 * @example
 * subTurn = playChainedAction(subTurn, partition, { type: "Skip" });
 *
 * @param {SubTurn} subTurn Not changed.
 * @param {Partition} partition
 * @param {unknown} move
 * @returns {SubTurn} A new sub turn.
 * @throws {Error} When the sub turn is over.
 * @throws {Error} The error of the chained action for a move it does not
 *   allow, such as InvalidResponse. Then there is no new sub turn.
 */
export function playChainedAction(subTurn, partition, move) {
  const { kind, actorPosition } = currentAction(subTurn);
  const { mainMove } = subTurn;
  const accepted = kind.acceptChainedMove(
    partition,
    actorPosition,
    mainMove,
    move,
  );
  const done = { position: actorPosition, move: accepted };
  return { ...subTurn, moves: [...subTurn.moves, done] };
}

/**
 * What the current actor can submit. `match` shows it only to that player
 * (D105).
 *
 * @example
 * allowedChainedMoves(subTurn, partition); // ["Skip"] when 2 holds nothing guessed
 *
 * @param {SubTurn} subTurn Not over.
 * @param {Partition} partition
 * @returns {unknown[]}
 * @throws {Error} When the sub turn is over: nobody has to act.
 */
export function allowedChainedMoves(subTurn, partition) {
  const { kind, actorPosition } = currentAction(subTurn);
  return kind.allowedMoves(partition, actorPosition, subTurn.mainMove);
}

/**
 * One allowed move of the current actor, for a player who does not choose:
 * a bot, an eliminated player, or one whose time ran out. The sub turn does
 * not change.
 *
 * @example
 * randomChainedMove(subTurn, partition, AlwaysLowest).chosen;
 *
 * @param {SubTurn} subTurn
 * @param {Partition} partition
 * @param {RandomState} randomState
 * @returns {RandomChoice<unknown>} The move, and the next random state.
 * @throws {Error} When the sub turn is over.
 */
export function randomChainedMove(subTurn, partition, randomState) {
  return automaticMove(allowedChainedMoves(subTurn, partition), randomState);
}

/**
 * The engine acts at once for eliminated players, until a player who is still
 * in the match must act, or the sub turn is over. Each move uses the random
 * state that the one before returned. The sub turn does not keep it: the
 * match does.
 *
 * @example
 * playForEliminated(subTurn, partition, [2], match.randomState).chosen;
 *
 * @param {SubTurn} subTurn Not changed.
 * @param {Partition} partition
 * @param {number[]} eliminated The positions of those players.
 * @param {RandomState} randomState
 * @returns {RandomChoice<SubTurn>} The same sub turn and random state when
 *   the engine chose nothing, or new ones.
 */
export function playForEliminated(subTurn, partition, eliminated, randomState) {
  let current = { chosen: subTurn, randomState };
  while (!isSubTurnOver(current.chosen)) {
    const isEliminated = eliminated.includes(currentActor(current.chosen));
    if (moveSubmitter(isEliminated) === MoveSubmitter.Actor) {
      return current;
    }
    current = playRandomChainedMove(current, partition);
  }
  return current;
}

/**
 * The engine picks the move of the current actor, and plays it.
 *
 * @param {RandomChoice<SubTurn>} current
 * @param {Partition} partition
 * @returns {RandomChoice<SubTurn>}
 */
function playRandomChainedMove(current, partition) {
  const move = randomChainedMove(
    current.chosen,
    partition,
    current.randomState,
  );
  const nextSubTurn = playChainedAction(current.chosen, partition, move.chosen);
  return { chosen: nextSubTurn, randomState: move.randomState };
}

/** @param {SubTurn} subTurn */
function assertNotOver(subTurn) {
  if (!isSubTurnOver(subTurn)) {
    return;
  }
  const received = JSON.stringify(subTurn.moves);
  throw new Error(
    `the sub turn is already over: expected a sub turn with a player to act, got ${received}`,
  );
}
