// Reads the items and responses a user types.
import { ResponseType } from "mystery-game-engine";
import type {
  ChosenAction,
  Item,
  MainActionKind,
  Response,
} from "mystery-game-engine";

import { splitLine } from "../command-line/arguments.ts";

/**
 * @example
 * readItems("3, 1 9"); // [3, 1, 9]
 *
 * @param line Separated by spaces or commas.
 * @returns Null when a word is not a whole number.
 */
export function readItems(line: string): readonly number[] | null {
  const words = splitLine(line.replaceAll(",", " "));
  if (!words.every((word) => /^-?\d+$/.test(word))) {
    return null;
  }
  return words.map(Number);
}

/**
 * @example
 * readResponse("3"); // { type: "Show", item: 3 }
 *
 * @returns Null when it is neither an
 *   item nor "skip".
 */
export function readResponse(line: string): Response | null {
  const word = line.trim().toLowerCase();
  if (word === "skip") {
    return { type: ResponseType.Skip };
  }
  if (!/^-?\d+$/.test(word)) {
    return null;
  }
  return { type: ResponseType.Show, item: Number(word) };
}

/**
 * Reads the items of a main action, as the move the engine expects.
 *
 * @example
 * mainMoveReader(GuessAction)("1 2"); // { kind: GuessAction, move: [1, 2] }
 *
 * @returns Its result is null when the line is not whole numbers.
 */
export function mainMoveReader(
  kind: MainActionKind,
): (line: string) => ChosenAction | null {
  return (line) => {
    const move = readItems(line);
    return move === null ? null : { kind, move };
  };
}

/**
 * The items of a move the engine accepted. It gives every move back as it
 * got it, and the moves of the main actions are lists of items.
 *
 * @example
 * itemsOf(turn.move); // [1, 4]
 *
 * @throws {TypeError} When it is not a list.
 */
export function itemsOf(move: unknown): readonly Item[] {
  if (!Array.isArray(move)) {
    const received = JSON.stringify(move);
    throw new TypeError(
      `the move has no items: expected a list, got ${received}`,
    );
  }
  return move;
}
