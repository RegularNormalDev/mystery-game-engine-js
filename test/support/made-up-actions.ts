// Made-up action kinds, so the cases of match, sub-turn and main-turn do not
// depend on a real action (prototype/deliverable5/interaction3).
import type {
  ChainedActionKind,
  MainActionKind,
} from "../../src/action/action.ts";
import type { Partition } from "../../src/item/item-collection.ts";
import type { Status } from "../../src/shared/player-status.ts";
import { ActionOrigin, InvalidMove } from "../../src/action/action.ts";
import { pickOneOf } from "../../src/randomness/randomness.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";

export { InvalidMove };

/** Its own error, more specific, like InvalidGuess: it follows the contract of InvalidMove. */
export class InvalidReply extends InvalidMove {
  constructor(move: unknown) {
    super(
      "this reply is not allowed",
      `this reply is not allowed: got ${JSON.stringify(move)}`,
    );
    this.name = "InvalidReply";
  }
}

function acceptOneOf<Move>(
  allowed: readonly Move[],
  move: unknown,
  Refused: new (move: unknown) => InvalidMove = RefusedMove,
): Move {
  const accepted = allowed.find((each) => each === move);
  if (accepted === undefined) {
    throw new Refused(move);
  }
  return accepted;
}

/** What a made-up main kind raises for a move it does not allow. */
class RefusedMove extends InvalidMove {
  constructor(move: unknown) {
    super(
      "this move is not allowed",
      `this move is not allowed: got ${JSON.stringify(move)}`,
    );
  }
}

/** The first of these moves with AlwaysLowest, and the next random state. */
const randomOneOf =
  <Move>(moves: readonly Move[]): MainActionKind<Move>["randomMainMove"] =>
  (_partition, randomState) =>
    pickOneOf(moves, randomState);

const seenByEveryone = <Outcome>(outcome: Outcome): Outcome => outcome;

/** Chained: `a`, `b` and `end`, which ends the sub turn. Position 4 can only submit `a`. */
export const Reply: ChainedActionKind<string, string> = Object.freeze({
  name: "Reply",
  origin: ActionOrigin.Chained,
  requires: null,
  allowedMoves: (_partition: Partition, position: number) =>
    position === 4 ? ["a"] : ["a", "b", "end"],
  acceptChainedMove: (
    partition: Partition,
    position: number,
    mainMove: string,
    move: unknown,
  ) =>
    acceptOneOf(
      Reply.allowedMoves(partition, position, mainMove),
      move,
      InvalidReply,
    ),
  endsSubTurn: (move: string) => move === "end",
});

type Declaration = "win" | "lose" | "stay";
const declarations: readonly Declaration[] = ["win", "lose", "stay"];
const statusOfDeclare: Readonly<Record<Declaration, Status>> = {
  win: PlayerStatus.Winner,
  lose: PlayerStatus.Eliminated,
  stay: PlayerStatus.Active,
};

/** Main, requires nothing: `win`, `lose` or `stay`, and the outcome is the same word. */
export const Declare: MainActionKind<Declaration, Declaration> = Object.freeze<
  MainActionKind<Declaration, Declaration>
>({
  name: "Declare",
  origin: ActionOrigin.Main,
  requires: null,
  canEndMatch: true,
  randomMainMove: randomOneOf<Declaration>(["stay", "win", "lose"]),
  acceptMainMove: (_partition, move) => acceptOneOf(declarations, move),
  outcomeOf: (_partition, _action, move) => move,
  statusAfter: (outcome) => statusOfDeclare[outcome],
  outcomeSeenBy: seenByEveryone,
});

/** Main, requires `Reply`: only `m`, and the outcome is the moves of the others, in order. */
export const Ask: MainActionKind<string, readonly unknown[]> = Object.freeze<
  MainActionKind<string, readonly unknown[]>
>({
  name: "Ask",
  origin: ActionOrigin.Main,
  requires: Reply,
  canEndMatch: false,
  randomMainMove: randomOneOf(["m"]),
  acceptMainMove: (_partition, move) => acceptOneOf(["m"], move),
  outcomeOf: (_partition, _action, _move, _required, moves) =>
    moves.map((done) => done.move),
  statusAfter: () => PlayerStatus.Active,
  outcomeSeenBy: seenByEveryone,
});

/** Main, requires `Reply`: only `m`; `win` if someone submitted `end`, and `lose` if not. */
export const Dare: MainActionKind<string, "win" | "lose"> = Object.freeze<
  MainActionKind<string, "win" | "lose">
>({
  name: "Dare",
  origin: ActionOrigin.Main,
  requires: Reply,
  canEndMatch: true,
  randomMainMove: randomOneOf(["m"]),
  acceptMainMove: (_partition, move) => acceptOneOf(["m"], move),
  outcomeOf: (_partition, _action, _move, _required, moves) =>
    moves.some((done) => done.move === "end") ? "win" : "lose",
  statusAfter: (outcome) =>
    outcome === "win" ? PlayerStatus.Winner : PlayerStatus.Eliminated,
  outcomeSeenBy: seenByEveryone,
});
