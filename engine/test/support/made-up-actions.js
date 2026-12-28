// Made-up action kinds, so the cases of match, sub-turn and main-turn do not
// depend on a real action (prototype/deliverable4/interaction5).
import { ActionOrigin, InvalidMove } from "../../src/action/action.js";
import { pickOneOf } from "../../src/randomness/randomness.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";

export { InvalidMove };

/** Its own error, more specific, like InvalidGuess: it follows the contract of InvalidMove. */
export class InvalidReply extends InvalidMove {
  /** @param {unknown} move */
  constructor(move) {
    super(
      "this reply is not allowed",
      `this reply is not allowed: got ${JSON.stringify(move)}`,
    );
    this.name = "InvalidReply";
  }
}

/**
 * @param {unknown[]} allowed
 * @param {unknown} move
 * @param {new (move: unknown) => InvalidMove} [Refused]
 */
function acceptOneOf(allowed, move, Refused = RefusedMove) {
  if (!allowed.includes(move)) {
    throw new Refused(move);
  }
  return move;
}

/** What a made-up main kind raises for a move it does not allow. */
class RefusedMove extends InvalidMove {
  /** @param {unknown} move */
  constructor(move) {
    super(
      "this move is not allowed",
      `this move is not allowed: got ${JSON.stringify(move)}`,
    );
  }
}

/** The first of these moves with AlwaysLowest, and the next random state. */
const randomOneOf = (moves) => (partition, randomState) =>
  pickOneOf(moves, randomState);

const seenByEveryone = (outcome) => outcome;

/** Chained: `a`, `b` and `end`, which ends the sub turn. Position 4 can only submit `a`. */
export const Reply = Object.freeze({
  origin: ActionOrigin.Chained,
  requires: null,
  allowedMoves: (partition, position) =>
    position === 4 ? ["a"] : ["a", "b", "end"],
  acceptChainedMove: (partition, position, mainMove, move) =>
    acceptOneOf(
      Reply.allowedMoves(partition, position, mainMove),
      move,
      InvalidReply,
    ),
  endsSubTurn: (move) => move === "end",
});

const statusOfDeclare = {
  win: PlayerStatus.Winner,
  lose: PlayerStatus.Eliminated,
  stay: PlayerStatus.Active,
};

/** Main, requires nothing: `win`, `lose` or `stay`, and the outcome is the same word. */
export const Declare = Object.freeze({
  origin: ActionOrigin.Main,
  requires: null,
  canEndMatch: true,
  randomMainMove: randomOneOf(["stay", "win", "lose"]),
  acceptMainMove: (partition, move) =>
    acceptOneOf(["win", "lose", "stay"], move),
  outcomeOf: (partition, action, move) => move,
  statusAfter: (outcome) => statusOfDeclare[outcome],
  outcomeSeenBy: seenByEveryone,
});

/** Main, requires `Reply`: only `m`, and the outcome is the moves of the others, in order. */
export const Ask = Object.freeze({
  origin: ActionOrigin.Main,
  requires: Reply,
  canEndMatch: false,
  randomMainMove: randomOneOf(["m"]),
  acceptMainMove: (partition, move) => acceptOneOf(["m"], move),
  outcomeOf: (partition, action, move, required, moves) =>
    moves.map((done) => done.move),
  statusAfter: () => PlayerStatus.Active,
  outcomeSeenBy: seenByEveryone,
});

/** Main, requires `Reply`: only `m`; `win` if someone submitted `end`, and `lose` if not. */
export const Dare = Object.freeze({
  origin: ActionOrigin.Main,
  requires: Reply,
  canEndMatch: true,
  randomMainMove: randomOneOf(["m"]),
  acceptMainMove: (partition, move) => acceptOneOf(["m"], move),
  outcomeOf: (partition, action, move, required, moves) =>
    moves.some((done) => done.move === "end") ? "win" : "lose",
  statusAfter: (outcome) =>
    outcome === "win" ? PlayerStatus.Winner : PlayerStatus.Eliminated,
  outcomeSeenBy: seenByEveryone,
});
